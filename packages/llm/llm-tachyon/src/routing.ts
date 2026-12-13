/** Route metadata and per-mount health, shared only by calls to this provider. */
import { LlmError } from '@orbit/llm'
import type { GenerateOptions } from '@orbit/llm'
import { tiers } from './config.ts'
import type { Config, Model } from './config.ts'

/** Priority-ordered, pre-approved chains. A concrete model ID pins a single model. */
export class Routes {
  private readonly catalog = new Map<string, readonly Model[]>()
  private readonly cooldown = new Map<string, Map<string, number>>()
  private readonly config: Config
  private active = 0
  private activeLong = 0

  constructor(config: Config) {
    this.config = config
    const byId = new Map(config.models.map(m => [m.id, m]))
    for (const tier of tiers) {
      const configured = config.routes[tier] ?? config.routes.primary
      const models = configured ? configured.map((id) => {
        const model = byId.get(id)
        if (!model) throw new LlmError('Tachyon route names an unconfigured model.', 'INVALID_CONFIG')
        return model
      }) : config.models
      this.catalog.set(tier, models)
    }
    for (const model of config.models) this.catalog.set(model.id, [model])
    if (config.summaryTokens > 0) {
      const budget = this.capacity('auto')
      if (config.summaryTokens > this.capacity('summary').maxTokens
        || config.summaryTokens + budget.maxTokens >= budget.contextWindow) {
        throw new LlmError('Reduce the summary budget or select a larger context and output limit.', 'INVALID_CONFIG')
      }
    }
  }

  /**
   * List the model selectors available to callers.
   * @returns The automatic selector, logical routes and approved physical model IDs.
   */
  ids(): string[] {
    return ['auto', ...this.catalog.keys()]
  }

  private chain(id: string): readonly Model[] {
    const models = this.catalog.get(id)
    if (!models) throw new LlmError('Unknown Tachyon model.', 'UNKNOWN_MODEL')
    return models
  }

  /**
   * Advertise a budget safe for every eligible fallback before compaction or tool selection.
   * @param id - Logical tier or pinned model ID.
   * @returns Minimum capacity and response cap for that route.
   */
  capacity(id: string): Pick<Model, 'contextWindow' | 'maxTokens'> {
    const rows = id === 'auto'
      ? [...this.chain('primary'), ...this.chain('fast'), ...this.chain('summary')]
      : this.chain(id)
    return {
      contextWindow: Math.min(...rows.map(m => m.contextWindow)),
      maxTokens: Math.min(...rows.map(m => m.maxTokens)),
    }
  }

  /**
   * Resolve the eligible models once, keeping failures local to the active tier.
   * @param options - Assembled request and purpose.
   * @returns A bounded chain in current health order.
   */
  candidates(options: GenerateOptions<string>): { tier: string; models: Model[] } {
    let tier = options.model
    if (tier === 'auto') {
      tier = options.purpose ? 'fast' : 'primary'
      if (options.purpose === 'compaction') tier = 'summary'
    }
    const usesTools = Boolean(options.tools?.length) || options.messages.some(message =>
      message.role === 'tool' || message.content.some(block => block.type === 'tool-call'))
    const models = this.chain(tier).filter(model =>
      (!usesTools || model.tools) && model.maxTokens >= (options.maxTokens ?? 0))
    if (!models.length) throw new LlmError('No Tachyon model supports these tools and output size.', 'MODEL_UNSUPPORTED')
    const now = Date.now()
    const deadlines = this.cooldown.get(tier)
    const healthy = models.filter(m => (deadlines?.get(m.id) ?? 0) <= now)
    if (!healthy.length) throw new LlmError('All models for this route are cooling down.', 'SERVER')
    return { tier, models: healthy.slice(0, this.config.maxAttempts) }
  }

  /**
   * Delay future dispatches on this tier until the model has had time to recover.
   * @param tier - Resolved tier or pinned model.
   * @param model - Failed destination ID.
   * @param delay - Minimum delay requested by the upstream provider in milliseconds.
   */
  cool(tier: string, model: string, delay = 0): void {
    const map = this.cooldown.get(tier) ?? new Map<string, number>()
    map.set(model, Date.now() + Math.max(delay, this.config.cooldownMs))
    this.cooldown.set(tier, map)
  }

  /**
   * Bound long requests independently so they cannot starve interactive chats.
   * @param tier - Selected route.
   * @returns Release function owned by the requesting generator.
   */
  reserve(tier: string): () => void {
    const long = tier === 'long'
    const busy = long ? this.activeLong >= this.config.longMaxConcurrent : this.active >= this.config.maxConcurrent
    if (busy) throw new LlmError('Tachyon concurrency limit reached. Retry later.', 'RATE_LIMIT')
    if (long) this.activeLong++
    else this.active++
    return () => {
      if (long) this.activeLong--
      else this.active--
    }
  }
}
