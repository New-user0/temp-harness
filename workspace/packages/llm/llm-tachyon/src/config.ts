/** Connection and capability settings for Tachyon chat completions. */
import type { LaunchEnvironmentSnapshot } from '@orbit/launch-environment'
import { LlmError } from '@orbit/llm'
import z from '@orbit/schemastery'

/** Route aliases accepted by the Orbit model picker. */
export const tiers = ['primary', 'fast', 'review', 'long', 'summary'] as const

const positive = () => z.number().step(1).min(1).max(2_147_483_647)
const header = () => z.string().pattern(/^[a-zA-Z][a-zA-Z0-9-]*$/)
const env = () => z.string().pattern(/^[A-Za-z_][A-Za-z0-9_]*$/)
const optionalEndpoint = (): z<string | undefined> => z.string()

/** Gateway inputs. Credentials are names of process environment variables. */
export const Config = z.object({
  transport: z.union(['http', 'sdk'] as const).default('http'),
  tokenURL: optionalEndpoint(),
  baseURL: optionalEndpoint(),
  usecaseId: z.string().required(),
  apiKeyHeader: header().default('x-api-key'),
  usecaseHeader: header().default('x-usecase-id'),
  apiKeyEnv: env().default('TACHYON_API_KEY'),
  consumerKeyEnv: env().default('TACHYON_CONSUMER_KEY'),
  consumerSecretEnv: env().default('TACHYON_CONSUMER_SECRET'),
  tokenAuth: z.union(['basic', 'body'] as const).default('basic'),
  certPath: z.string().default(''),
  timeoutMs: positive().default(120_000),
  fastTimeoutMs: positive().default(30_000),
  temperature: z.number().min(0).max(2).default(0.3),
  tokenTimeoutMs: positive().default(10_000),
  refreshMarginMs: positive().default(30_000),
  maxEventChars: positive().default(4_194_304),
  summaryTokens: z.natural().default(0),
  maxAttempts: positive().default(2),
  cooldownMs: positive().default(30_000),
  maxConcurrent: positive().default(4),
  longMaxConcurrent: positive().default(2),
  longTimeoutMs: positive().default(900_000),
  routes: z.dict(z.array(z.string())).default({}),
  models: z.array(z.object({
    id: z.string().required(),
    contextWindow: positive().required(),
    maxTokens: positive().required(),
    tools: z.boolean().default(true),
    streaming: z.boolean().default(true),
    maxTokensField: z.union(['max_completion_tokens', 'max_tokens'] as const).default('max_completion_tokens'),
  })).required(),
})

/** Parsed connection settings with schema defaults applied. */
export type Config = ReturnType<typeof Config>
/** Gateway settings with both HTTPS destinations resolved at mount time. */
export type ResolvedConfig = Config & { tokenURL: string; baseURL: string }
/** One approved upstream model. */
export type Model = Config['models'][number]

function endpoint(value: string | undefined, name: string): string {
  if (value === undefined) throw new LlmError(`Configure a Tachyon ${name} before starting the profile.`, 'INVALID_CONFIG')
  const url = URL.parse(value)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) {
    throw new LlmError(`Set ${name} to an HTTPS URL without credentials, fragments or queries.`, 'INVALID_CONFIG')
  }
  return value
}

/**
 * Resolve explicit destinations before operator-controlled launch settings. A project file cannot redirect a grant.
 * @param config - Parsed plugin settings.
 * @param environment - The current launch's immutable environment layers.
 * @returns Validated gateway settings with both HTTPS destinations.
 */
export function resolveConfig(config: Config, environment: LaunchEnvironmentSnapshot): ResolvedConfig {
  const trusted = ['process', 'user-env'] as const
  const baseURL = endpoint(config.baseURL ?? environment.getFrom('TACHYON_CHAT_COMPLETION_BASE_URL', trusted)?.value, 'baseURL')
  const tokenURL = endpoint(config.tokenURL ?? environment.getFrom('TACHYON_APIGEE_URL', trusted)?.value, 'tokenURL')
  const keys = [config.apiKeyHeader.toLowerCase(), config.usecaseHeader.toLowerCase()]
  const reserved = ['host', 'cookie', 'authorization', 'content-type', 'user-agent', 'content-length', 'transfer-encoding', 'connection']
  if (keys[0] === keys[1] || keys.some(key => reserved.includes(key)) || !config.usecaseId.trim()) {
    throw new LlmError('Configure a use case and distinct, non-reserved Tachyon headers.', 'INVALID_CONFIG')
  }
  const ids = new Set<string>()
  if (!config.models.length) throw new LlmError('Configure at least one Tachyon model.', 'INVALID_CONFIG')
  for (const model of config.models) {
    if (!model.id.trim() || ['auto', ...tiers].includes(model.id) || ids.has(model.id) || model.maxTokens >= model.contextWindow) {
      throw new LlmError('Tachyon requires unique model IDs and output limits below the context window.', 'INVALID_CONFIG')
    }
    ids.add(model.id)
  }
  for (const [tier, chain] of Object.entries(config.routes)) {
    const known = tiers.some(candidate => candidate === tier)
    if (!known || !chain.length || new Set(chain).size !== chain.length || chain.some(id => !ids.has(id))) {
      throw new LlmError('Configure a nonempty list of unique, approved models for ' + tier + '.', 'INVALID_CONFIG')
    }
  }
  return { ...config, tokenURL, baseURL }
}
