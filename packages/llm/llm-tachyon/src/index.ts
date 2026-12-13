/** Tachyon provider, available only when explicitly mounted by a profile. */
import type { Context } from '@orbit/cordis'
import { LlmAdapter, LlmError, resolveRetryPolicy } from '@orbit/llm'
import type { GenerateOptions, LlmResolvedModelInfo, StreamChunk } from '@orbit/llm'
import type { Response } from 'undici'
import { validate } from './config.ts'
import type { Config, Model } from './config.ts'
import { Gateway } from './gateway.ts'
import { Routes } from './routing.ts'
import { decode, payload } from './wire.ts'

export { Config } from './config.ts'
export const name = 'llm-tachyon'
export const inject = ['llm']

async function refusal(response: Response): Promise<LlmError> {
  const status = response.status
  const message = 'Tachyon rejected the request (HTTP ' + String(status) + ').'
  const body = await response.text()
  if (status === 401 || status === 403) return new LlmError(message, 'AUTH', { status })
  if (status === 424 || /\bTAC01[012]\b/u.test(body)) return new LlmError(message, 'CONTENT_REFUSED', { status })
  if (status === 429) {
    const retry = response.headers.get('retry-after')
    let delay = 0
    if (retry) delay = /^\d+$/u.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - Date.now()
    const providerRetryAfterMs = Number.isFinite(delay) && delay > 0 ? delay : undefined
    return new LlmError(message, 'RATE_LIMIT', { status, ...providerRetryAfterMs && { providerRetryAfterMs } })
  }
  if (status === 408) return new LlmError(message, 'TIMEOUT', { status })
  if (/\bTAC006\b/u.test(body) || [502, 503, 504].includes(status)) return new LlmError(message, 'SERVER', { status })
  if (/context_length_exceeded/u.test(body)) return new LlmError(message, 'CONTEXT_WINDOW_EXCEEDED', { status })
  return new LlmError(message, `HTTP_${status}`, { status })
}

/** Adapter with deployment-scoped credentials and an explicit model catalog. */
export class TachyonAdapter extends LlmAdapter {
  private readonly config: Config
  private readonly routes: Routes
  private readonly gateway: Gateway

  constructor(config: Config, gateway: Gateway) {
    super()
    validate(config)
    this.routes = new Routes(config)
    this.config = config
    this.gateway = gateway
  }

  override providerRetryPolicy() {
    return resolveRetryPolicy({ mode: 'normal', maxRetries: 0 }, 'tachyon')
  }

  override resolveModel(provider: string, id: string): Promise<LlmResolvedModelInfo> {
    const model = this.routes.capacity(id)
    return Promise.resolve({
      id, name: id, provider, inputModalities: ['text'],
      context: { contextWindow: model.contextWindow }, defaultMaxTokens: model.maxTokens,
    })
  }

  override listModels(provider: string): Promise<LlmResolvedModelInfo[]> {
    return Promise.all(this.routes.ids().map(id => this.resolveModel(provider, id)))
  }

  override async *stream(options: GenerateOptions): AsyncGenerator<StreamChunk> {
    if (options.signal?.aborted) throw new LlmError('Tachyon request cancelled.', 'ABORTED')
    const { tier, models } = this.routes.candidates(options)
    const release = this.routes.reserve(tier)
    try {
      for (const [i, model] of models.entries()) {
        let started = false
        try {
          for await (const chunk of this.attempt(options, model, tier)) {
            started = true
            if (chunk.type === 'finish') {
              yield { ...chunk, replayState: { response: { model: model.id, tier } } }
            } else yield chunk
          }
          return
        } catch (error) {
          if (!(error instanceof LlmError) || !['SERVER', 'RATE_LIMIT', 'TIMEOUT', 'TRANSPORT'].includes(error.code)) throw error
          this.routes.cool(tier, model.id, error.failure.providerRetryAfterMs)
          if (started || i === models.length - 1 || options.signal?.aborted) throw error
        }
      }
    } finally {
      release()
    }
  }

  private async *attempt(options: GenerateOptions, model: Model, tier: string): AsyncGenerator<StreamChunk> {
    const timeout = AbortSignal.timeout(tier === 'long' ? this.config.longTimeoutMs : this.config.timeoutMs)
    const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout
    try {
      const response = await this.gateway.request(payload(options, model), signal)
      if (!response.ok) throw await refusal(response)
      yield* decode(response, this.config.maxEventChars)
    } catch (error) {
      if (options.signal?.aborted) throw new LlmError('Tachyon request cancelled.', 'ABORTED')
      if (timeout.aborted) throw new LlmError('Tachyon request timed out.', 'TIMEOUT')
      if (error instanceof LlmError) throw error
      if (error instanceof SyntaxError) throw new LlmError('Malformed Tachyon response.', 'INVALID_RESPONSE')
      throw new LlmError('Cannot reach the Tachyon gateway.', 'TRANSPORT')
    }
  }
}

/**
 * Register the application-scoped adapter and release its network resources on unload.
 * @param ctx - Plugin context with the LLM service.
 * @param config - Validated gateway configuration.
 */
export function apply(ctx: Context, config: Config): void {
  validate(config)
  const gateway = new Gateway(config)
  ctx.effect(() => () => gateway.close(), 'Tachyon network pool')
  ctx.effect(() => ctx.llm.registerAdapter(['tachyon'], new TachyonAdapter(config, gateway)), 'Tachyon model route')
}
