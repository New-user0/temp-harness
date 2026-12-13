/** Per-request authorization and bounded Streamable HTTP MCP transport. */
import { Client, type FetchLike, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { passageSchema, type Passage, type Search } from '@orbit/domain-orchestrator/sources'
import { OrbitError } from '@orbit/llm'
import { z } from 'zod'
import type { Config } from './index.ts'

/**
 * Resolve access policy in the current worker, including runtime rotations.
 * @param config - Environment variable references supplied by deployment.
 * @returns The bearer token and permitted worker identities.
 */
export function credentials(config: Config): { token: string; allowed: string[] } {
  const token = process.env[config.tokenEnv]
  const allowed = process.env[config.allowedUsersEnv]?.split(',').map(key => key.trim())
  if (!token || !/^[A-Za-z0-9._~+/-]+=*$/.test(token) || !allowed?.every(key => /^[a-f0-9]{64}$/.test(key))) {
    throw new OrbitError('Invalid MCP credential or user allowlist configuration', 'DOMAIN_MCP_POLICY')
  }
  return { token, allowed }
}

/**
 * Restrict every MCP transport request, including session cleanup, to the approved endpoint.
 * @param endpoint - Validated destination for the registered source.
 * @param token - Bearer credential for this read.
 * @param parent - Caller cancellation signal.
 * @param maxBytes - Maximum response body length.
 * @returns A transport fetch function that rejects redirects and limits streamed bytes.
 * @internal
 */
export function boundedFetch(endpoint: URL, token: string, parent: AbortSignal, maxBytes: number): FetchLike {
  return async (url, init) => {
    if (new URL(url).href !== endpoint.href) throw new OrbitError('Unexpected MCP endpoint', 'DOMAIN_MCP_ENDPOINT')
    const headers = new Headers(init?.headers)
    headers.set('authorization', 'Bearer ' + token)
    const signal = init?.signal ? AbortSignal.any([parent, init.signal]) : parent
    signal.throwIfAborted()
    const response = await fetch(endpoint, { ...init, headers, signal, redirect: 'error', credentials: 'omit' })
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel()
      throw new OrbitError('MCP redirects are disabled', 'DOMAIN_MCP_REDIRECT')
    }
    if (!response.body) return response
    let remaining = maxBytes
    const body = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        remaining -= chunk.byteLength
        if (remaining < 0) throw new OrbitError('MCP response too large', 'DOMAIN_MCP_SIZE')
        controller.enqueue(chunk)
      },
    }))
    return new Response(body, { status: response.status, headers: response.headers })
  }
}

/**
 * Read one validated page from the configured tool. Server messages stay private.
 * @param config - Worker policy and tool selection.
 * @param endpoint - Validated HTTPS endpoint.
 * @param request - Bounded query and cancellation signal from the orchestrator.
 * @param primary - Whether the caller is the worker's primary agent.
 * @returns Authorized passages in the server's order.
 */
export async function read(
  config: Config,
  endpoint: URL,
  request: Omit<Parameters<Search>[0], 'agent'>,
  primary: boolean,
): Promise<Passage[]> {
  const { signal, query, limit } = request
  signal.throwIfAborted()
  const { token, allowed } = credentials(config)
  const user = process.env[config.userKeyEnv]
  if (!primary || !user || !allowed.includes(user)) {
    throw new OrbitError('MCP access denied', 'DOMAIN_MCP_DENIED')
  }
  const client = new Client({ name: 'orbit-domain-mcp', version: '1.0.0' }, {
    capabilities: {}, versionNegotiation: { mode: 'auto' },
  })
  const transport = new StreamableHTTPClientTransport(endpoint, {
    fetch: boundedFetch(endpoint, token, signal, config.maxResponseBytes),
  })
  try {
    try {
      await client.connect(transport, { signal })
      const { tools } = await client.listTools(undefined, { signal })
      const matching = tools.filter(tool => tool.name === config.tool)
      const hints = matching[0]?.annotations
      if (matching.length !== 1 || hints?.readOnlyHint !== true || hints.destructiveHint === true) {
        throw new OrbitError('Missing approved read-only tool', 'DOMAIN_MCP_TOOL')
      }
      const result = await client.callTool({ name: config.tool, arguments: { query, limit } }, { signal })
      const checked = z.object({ items: z.array(passageSchema).max(limit) }).safeParse(result.structuredContent)
      if (result.isError || !checked.success) throw new OrbitError('Invalid MCP evidence', 'DOMAIN_MCP_EVIDENCE')
      return checked.data.items
    } finally {
      try {
        if (transport.sessionId && !signal.aborted) await transport.terminateSession()
      } finally {
        await client.close()
      }
    }
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof OrbitError) throw error
    throw new OrbitError('MCP search failed', 'DOMAIN_MCP_FAILED')
  }
}
