/** Native Apigee grant and Tachyon chat transport, scoped to one Orbit worker. */
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { Agent, fetch, Response } from 'undici'
import { APP_IDENTITY, attributionHeaders, LlmError } from '@orbit/llm'
import { z } from 'zod'
import { prepareGatewayCA } from './certificate.ts'
import type { ResolvedConfig } from './config.ts'

const grant = z.object({
  access_token: z.string().regex(/^[\x21-\x7e]+$/),
  expires_in: z.unknown().optional(),
})
const ticket = z.object({ submission_id: z.union([z.string().min(1), z.number().int().nonnegative()]) })
const job = z.object({ status: z.string().min(1), error: z.unknown().optional(), result: z.unknown().optional() })
type Token = { value: string; renewAt: number; expiresAt: number }

function credential(env: NodeJS.ProcessEnv, ref: string): string {
  const value = env[ref]?.trim()
  if (!value) throw new LlmError('Missing environment credential: ' + ref, 'MISSING_CREDENTIAL')
  return value
}

/** One cancelled caller must not cancel the shared grant for other callers. */
async function waitForGrant(request: Promise<Token>, signal: AbortSignal): Promise<Token> {
  signal.throwIfAborted()
  let cancel!: () => void
  const aborted = new Promise<never>((_, reject) => {
    cancel = () => { reject(new LlmError('Access grant wait cancelled.', 'ABORTED')) }
    signal.addEventListener('abort', cancel, { once: true })
  })
  try {
    return await Promise.race([request, aborted])
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}

/** The TLS pool and temporary grant belong to this plugin mount. */
export class Gateway {
  private readonly config: ResolvedConfig
  private readonly env: NodeJS.ProcessEnv
  private readonly client?: Agent
  private readonly closed = new AbortController()
  private token?: Token | undefined
  private pending: Promise<Token> | undefined
  private readonly send: typeof fetch

  constructor(config: ResolvedConfig, transport: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env) {
    this.config = config
    this.env = env
    const ca = prepareGatewayCA(config.certPath, env.TACHYON_CERT_B64)
    if (ca) {
      // Only this gateway trusts the configured private CA, including for poll requests.
      const client = new Agent({ connect: { ca } })
      this.client = client
      this.send = (url, options) => transport(url, { ...options, dispatcher: client })
    } else this.send = transport
  }

  async close(): Promise<void> {
    this.closed.abort()
    await this.client?.destroy()
    if (this.pending) await Promise.allSettled([this.pending])
    this.token = undefined
  }

  private async renew(): Promise<Token> {
    const config = this.config
    const id = credential(this.env, config.consumerKeyEnv)
    const secret = credential(this.env, config.consumerSecretEnv)
    const started = Date.now()
    const signal = AbortSignal.any([this.closed.signal, AbortSignal.timeout(config.tokenTimeoutMs)])
    try {
      const response = await this.send(config.tokenURL, {
        method: 'POST', redirect: 'error', signal,
        headers: {
          ...attributionHeaders(),
          'content-type': 'application/x-www-form-urlencoded',
          authorization: 'Basic ' + Buffer.from(id + ':' + secret, 'utf8').toString('base64'),
        },
        body: 'grant_type=client_credentials',
      })
      if (response.status !== 200) {
        await response.body?.cancel()
        throw new LlmError('The Tachyon access grant was refused.', 'AUTH', { status: response.status })
      }
      const parsed = grant.safeParse(await response.json())
      if (!parsed.success) throw new LlmError('The Tachyon access grant is invalid.', 'AUTH')
      const raw = parsed.data.expires_in
      const seconds = typeof raw === 'string' || typeof raw === 'number' ? Number(raw) : 0
      const lifetime = Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 2700
      const expiresAt = started + lifetime * 1000
      const ahead = config.refreshMarginMs < lifetime * 1000
        ? config.refreshMarginMs : Math.max(1, Math.floor(lifetime / 10)) * 1000
      if (Date.now() >= expiresAt) throw new LlmError('The Tachyon access grant has expired.', 'AUTH')
      this.token = { value: parsed.data.access_token, expiresAt, renewAt: expiresAt - ahead }
      return this.token
    } catch (error) {
      if (error instanceof LlmError) throw error
      throw new LlmError('Cannot obtain a Tachyon access grant. Check the gateway and CA.', 'AUTH')
    }
  }

  private async access(signal: AbortSignal): Promise<Token> {
    signal.throwIfAborted()
    const current = this.token
    const now = Date.now()
    if (current && now < current.renewAt) return current
    // Refresh in the background while the old token is still valid. Expired callers wait.
    this.pending ??= this.renew().finally(() => { this.pending = undefined })
    if (current && now < current.expiresAt) {
      void this.pending.catch(() => {})
      return current
    }
    return waitForGrant(this.pending, signal)
  }

  private async authorized(url: string, signal: AbortSignal, correlation: string, body?: string): Promise<Response> {
    const config = this.config
    const key = credential(this.env, config.apiKeyEnv)
    const client = config.clientId || 'orbit-' + config.usecaseId + '_node'
    for (let attempt = 0; ; attempt++) {
      const token = await this.access(signal)
      const response = await this.send(url, {
        method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal,
        headers: {
          ...attributionHeaders(),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          'x-request-id': randomUUID(),
          'x-correlation-id': correlation,
          'x-wf-request-date': new Date().toISOString(),
          'x-wf-api-key': key,
          'x-wf-usecase-id': config.usecaseId,
          'x-wf-client-id': client,
          'x-wf-client-type': 'OrbitTachyonClient',
          'x-wf-client-version': APP_IDENTITY.version,
          from: client,
          authorization: 'Bearer ' + token.value,
        },
        ...(body === undefined ? {} : { body }),
      })
      if (response.status !== 401) return response
      if (this.token === token) this.token = undefined
      if (attempt === 1) return response
      await response.body?.cancel()
    }
  }

  private async poll(url: string, signal: AbortSignal, correlation: string): Promise<Response> {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(this.config.pollTimeoutMs)])
    for (;;) {
      const response = await this.authorized(url, deadline, correlation)
      if (response.status === 401 || response.status === 403 || response.status === 424) return response
      if (response.status === 200 || response.status === 201) {
        const parsed = job.safeParse(await response.json())
        if (!parsed.success) throw new LlmError('Invalid Tachyon job status.', 'INVALID_RESPONSE')
        const { status, result, error } = parsed.data
        if (error || ['FAILED', 'ERROR', 'CANCELLED', 'CANCELED'].includes(status)) {
          if (/\bTAC01[012]\b/.test(JSON.stringify(error ?? ''))) {
            throw new LlmError('Tachyon refused this job.', 'CONTENT_REFUSED')
          }
          throw new LlmError('Tachyon could not complete the submitted job.', 'INVALID_RESPONSE')
        }
        if (status === 'DONE') {
          if (!result || typeof result !== 'object') throw new LlmError('Missing Tachyon job result.', 'INVALID_RESPONSE')
          return Response.json(result)
        }
      } else {
        await response.body?.cancel()
        if (![408, 429, 502, 503, 504].includes(response.status)) {
          throw new LlmError('Tachyon job lookup failed.', 'INVALID_RESPONSE', { status: response.status })
        }
      }
      await delay(this.config.pollIntervalMs, undefined, { signal: deadline })
    }
  }

  /** Once a job is accepted, repeat only status reads. Never re-submit a potentially billable job. */
  async request(body: object, signal: AbortSignal, tier: string): Promise<Response> {
    const combined = AbortSignal.any([signal, this.closed.signal])
    const correlation = randomUUID()
    const url = this.config.baseURL.replace(/\/+$/, '') + '/chat/completions'
    const submission = tier === 'long' && this.config.submissionURL
    if (!submission) return this.authorized(url, combined, correlation, JSON.stringify(body))
    const queued = { ...body, stream: false, stream_options: undefined, enqueue: true }
    try {
      // If the POST connection drops before the receipt reaches us, acceptance is unknown.
      const response = await this.authorized(url, combined, correlation, JSON.stringify(queued))
      if (!response.ok) return response
      const data = await response.json()
      if (data && typeof data === 'object' && 'choices' in data && !('submission_id' in data)) return Response.json(data)
      const parsed = ticket.safeParse(data)
      if (!parsed.success) throw new LlmError('Invalid Tachyon job receipt.', 'INVALID_RESPONSE')
      const id = String(parsed.data.submission_id)
      if (id === '.' || id === '..') throw new LlmError('Invalid Tachyon job ID.', 'INVALID_RESPONSE')
      return await this.poll(submission + encodeURIComponent(id), combined, correlation)
    } catch (error) {
      if (error instanceof LlmError) throw error
      throw new LlmError('Tachyon job status is unknown. Check the submission before retrying.', 'INVALID_RESPONSE')
    }
  }
}
