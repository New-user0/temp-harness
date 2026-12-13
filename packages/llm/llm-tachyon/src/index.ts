/** Tachyon provider, available only when explicitly mounted by a profile. */
import type { Context } from '@orbit/cordis'
import { LlmAdapter, LlmError, resolveRetryPolicy } from '@orbit/llm'
import type { GenerateOptions, LlmResolvedModelInfo, StreamChunk } from '@orbit/llm'
import type { Response } from 'undici'
import { validate } from './config.ts'
import type { Config, Model } from './config.ts'
import { Gateway } from './gateway.ts'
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
  if (status === 429) return new LlmError(message, 'RATE_LIMIT', { status })
  if (status === 408) return new LlmError(message, 'TIMEOUT', { status })
  if (/\bTAC006\b/u.test(body) || [502, 503, 504].includes(status)) return new LlmError(message, 'SERVER', { status })
  if (/context_length_exceeded/u.test(body)) return new LlmError(message, 'CONTEXT_WINDOW_EXCEEDED', { status })
  return new LlmError(message, `HTTP_${status}`, { status })
}

/** Adapter with deployment-scoped credentials and an explicit model catalog. */
export class TachyonAdapter extends LlmAdapter {
  private readonly config: Config
  private readonly gateway: Gateway

  constructor(config: Config, gateway: Gateway) {
    super()
    validate(config)
    this.config = config
    this.gateway = gateway
  }

  override providerRetryPolicy() {
    return resolveRetryPolicy({ mode: 'normal', maxRetries: 0 }, 'tachyon')
  }

  private model(id: string): Model {
    const model = id === 'auto' ? this.config.models[0] : this.config.models.find(row => row.id === id)
    if (!model) throw new LlmError('Unknown Tachyon model.', 'UNKNOWN_MODEL')
    return model
  }

  override resolveModel(provider: string, id: string): Promise<LlmResolvedModelInfo> {
    const model = this.model(id)
    return Promise.resolve({
      id, name: id, provider, inputModalities: ['text'],
      context: { contextWindow: model.contextWindow }, defaultMaxTokens: model.maxTokens,
    })
  }

  override listModels(provider: string): Promise<LlmResolvedModelInfo[]> {
    return Promise.all(['auto', ...this.config.models.map(m => m.id)].map(id => this.resolveModel(provider, id)))
  }

  override async *stream(options: GenerateOptions): AsyncGenerator<StreamChunk> {
    const model = this.model(options.model)
    if (options.tools?.length && !model.tools) throw new LlmError('This model cannot use tools.', 'MODEL_UNSUPPORTED')
    if ((options.maxTokens ?? 0) > model.maxTokens) throw new LlmError('Output cap exceeds model limit.', 'INVALID_REQUEST')
    const timeout = AbortSignal.timeout(this.config.timeoutMs)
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
