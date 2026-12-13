/** Application-scoped, single-flight OAuth client for an HTTPS gateway. */
import { readFileSync } from 'node:fs'
import { Agent, fetch } from 'undici'
import type { Response } from 'undici'
import { attributionHeaders, LlmError } from '@orbit/llm'
import { z } from 'zod'
import type { ResolvedConfig } from './config.ts'

const grant = z.object({
  access_token: z.string().regex(/^[^\s\p{Cc}]+$/u),
  expires_in: z.coerce.number().positive().optional(),
})

function credential(ref: string): string {
  const value = process.env[ref]?.trim()
  if (!value) throw new LlmError('Missing environment credential: ' + ref, 'MISSING_CREDENTIAL')
  return value
}

/** A shared refresh continues if one waiting conversation is cancelled. */
async function waitForGrant(request: Promise<string>, signal: AbortSignal): Promise<string> {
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
  private readonly client?: Agent
  private readonly closed = new AbortController()
  private token?: { value: string; renewAt: number } | undefined
  private pending: Promise<string> | undefined
  private readonly send: typeof fetch

  constructor(config: ResolvedConfig, transport: typeof fetch = fetch) {
    this.config = config
    if (config.certPath) {
      // proxy-exempt: only this gateway trusts the configured private certificate authority.
      const client = new Agent({ connect: { ca: readFileSync(config.certPath) } })
      this.client = client
      // proxy-exempt: both grant and chat requests must use this mount's private TLS pool.
      this.send = (url, options) => transport(url, { ...options, dispatcher: client })
    } else {
      this.send = transport
    }
  }

  /** Stop outstanding network work and close the TLS pool. */
  async close(): Promise<void> {
    this.closed.abort()
    await this.client?.destroy()
    if (this.pending) await Promise.allSettled([this.pending])
    this.token = undefined
  }

  private async renew(): Promise<string> {
    const config = this.config
    const id = credential(config.consumerKeyEnv)
    const secret = credential(config.consumerSecretEnv)
    const form = new URLSearchParams({ grant_type: 'client_credentials' })
    const headers = { ...attributionHeaders(), 'content-type': 'application/x-www-form-urlencoded' } as Record<string, string>
    if (config.tokenAuth === 'basic') {
      headers.authorization = 'Basic ' + Buffer.from(id + ':' + secret).toString('base64')
    } else {
      form.set('client_id', id)
      form.set('client_secret', secret)
    }
    const started = Date.now()
    const signal = AbortSignal.any([this.closed.signal, AbortSignal.timeout(config.tokenTimeoutMs)])
    try {
      const response = await this.send(config.tokenURL, {
        method: 'POST', headers, body: form.toString(), redirect: 'error', signal,
      })
      if (!response.ok) {
        await response.body?.cancel()
        throw new LlmError('The Tachyon access grant was refused.', 'AUTH', { status: response.status })
      }
      const parsed = grant.safeParse(await response.json())
      if (!parsed.success) throw new LlmError('The Tachyon access grant is invalid.', 'AUTH')
      const value = parsed.data.access_token
      // A missing lifetime permits one request and no timed cache entry.
      const ttl = (parsed.data.expires_in ?? 0) * 1000
      this.token = { value, renewAt: started + ttl - Math.min(ttl / 2, config.refreshMarginMs) }
      return value
    } catch (error) {
      if (error instanceof LlmError) throw error
      throw new LlmError('Cannot obtain a Tachyon access grant. Check the gateway and CA.', 'AUTH')
    }
  }

  private access(signal: AbortSignal): Promise<string> {
    signal.throwIfAborted()
    if (this.token && this.token.renewAt > Date.now()) return Promise.resolve(this.token.value)
    this.pending ??= this.renew().finally(() => { this.pending = undefined })
    return waitForGrant(this.pending, signal)
  }

  /**
   * Retry once on a rejected grant before any model output is consumed.
   * @param body - OpenAI-compatible completion request.
   * @param signal - Caller cancellation and request deadline.
   * @returns Response with the live stream, owned by the caller.
   */
  async request(body: object, signal: AbortSignal): Promise<Response> {
    const config = this.config
    const key = credential(config.apiKeyEnv)
    const combined = AbortSignal.any([signal, this.closed.signal])
    for (let attempt = 0; ; attempt++) {
      const token = await this.access(combined)
      const response = await this.send(config.baseURL.replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST', redirect: 'error', signal: combined,
        headers: {
          ...attributionHeaders(),
          'content-type': 'application/json',
          [config.usecaseHeader]: config.usecaseId,
          [config.apiKeyHeader]: key,
          authorization: 'Bearer ' + token,
        },
        body: JSON.stringify(body),
      })
      if (response.status !== 401) return response
      if (this.token?.value === token) this.token = undefined
      if (attempt === 1) return response
      await response.body?.cancel()
    }
  }
}
