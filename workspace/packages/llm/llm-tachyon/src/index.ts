/** Tachyon provider, available only when explicitly mounted by a profile. */
import type { Context } from '@orbit/cordis'
import { launchEnvironmentOf } from '@orbit/launch-environment'
import { TachyonAdapter } from './adapter.ts'
import { resolveConfig, type Config } from './config.ts'
import { Gateway } from './gateway.ts'
import { SdkGateway } from './sdk.ts'

export { Config } from './config.ts'
export const name = 'llm-tachyon'
export const inject = ['llm']

/**
 * Register the application-scoped adapter and release its network resources on unload.
 * @param ctx - Plugin context with the LLM service.
 * @param config - Gateway configuration, with explicit endpoints taking precedence over launch settings.
 */
export function apply(ctx: Context, config: Config): void {
  const resolved = resolveConfig(config, launchEnvironmentOf(ctx))
  const gateway = resolved.transport === 'sdk' ? new SdkGateway(resolved) : new Gateway(resolved)
  ctx.effect(() => () => gateway.close(), 'Tachyon network pool')
  ctx.effect(() => ctx.llm.registerAdapter(['tachyon'], new TachyonAdapter(resolved, gateway)), 'Tachyon model route')
}
