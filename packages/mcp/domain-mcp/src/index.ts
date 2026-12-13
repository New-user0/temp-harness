/** One approved search tool per domain source. */
import type { Context } from '@orbit/cordis'
import { sources } from '@orbit/domain-orchestrator/sources'
import { OrbitError } from '@orbit/llm'
import z from '@orbit/schemastery'
import { read, credentials } from './search.ts'

/** Cordis plugin identifier. */
export const name = 'domain-mcp'

/** The orchestrator owns source registration and cancellation. */
export const inject = ['domainSources']

const environmentName = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Deployment-owned source, endpoint, read tool and credential references. */
export const Config = z.object({
  source: z.union([...sources]).required(),
  endpoint: z.string().required(),
  tool: z.string().required().pattern(/^[A-Za-z0-9_.-]{1,128}$/),
  tokenEnv: z.string().required().pattern(environmentName),
  allowedUsersEnv: z.string().required().pattern(environmentName),
  userKeyEnv: z.string().pattern(environmentName).default('ORBIT_ENTERPRISE_USER_KEY'),
  maxResponseBytes: z.number().step(1).min(1).max(16777216).default(1048576),
})

/** Validated connector options. */
export type Config = ReturnType<typeof Config>

/**
 * Bind one read-only tool to a source in a single authenticated worker.
 * @param ctx - Context providing the domain registry.
 * @param config - Host-approved endpoint and access policy.
 */
export function apply(ctx: Context, config: Config): void {
  const url = URL.parse(config.endpoint)
  if (!url || url.protocol !== 'https:' || url.username || url.password || /[?#]/.test(config.endpoint)) {
    throw new OrbitError('Expected an HTTPS MCP endpoint without credentials, query or fragment', 'DOMAIN_MCP_ENDPOINT')
  }
  credentials(config)
  ctx.effect(() => ctx.domainSources.register(config.source, ({ agent, query, signal, limit }) =>
    read(config, url, { query, signal, limit }, agent.session.header.origin !== 'subagent')))
}
