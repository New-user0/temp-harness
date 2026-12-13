import { Context } from '@orbit/cordis'
import { mountAgentLoopTestDependencies, mountAgentLoopTestHarness } from '@orbit/agent-loop-testkit'
import { DomainSources } from '@orbit/domain-orchestrator/sources'
import { SessionId } from '@orbit/session'
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { apply, Config } from '../src/index.ts'
import { boundedFetch, read } from '../src/search.ts'

const config = Config({
  source: 'jira',
  endpoint: 'https://example.invalid/mcp',
  tool: 'search',
  tokenEnv: 'TEST_DOMAIN_TOKEN',
  allowedUsersEnv: 'TEST_DOMAIN_USERS',
})
const endpoint = new URL(config.endpoint)
const worker = '1'.repeat(64)
const passage = { title: 'Release', url: 'https://example.invalid/release', excerpt: 'Current release' }
const request = { query: 'release', limit: 1, signal: new AbortController().signal }

beforeEach(() => {
  vi.stubEnv(config.userKeyEnv, worker)
  vi.stubEnv(config.tokenEnv, 'fixture')
  vi.stubEnv(config.allowedUsersEnv, worker)
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function fixture(items: unknown[] = [passage], readOnlyHint = true) {
  const calls: object[] = []
  const handler = createMcpHandler(() => {
    const mcp = new McpServer({ name: 'fixture', version: '1.0.0' }, { capabilities: { tools: {} } })
    mcp.registerTool('search', {
      annotations: { readOnlyHint, destructiveHint: false },
      inputSchema: z.object({ query: z.string(), limit: z.number() }),
    }, async (args) => {
      calls.push(args)
      return { content: [], structuredContent: { items } }
    })
    return mcp
  })
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const message = new Request(input, init)
    expect(message.url).toBe(config.endpoint)
    expect(message.redirect).toBe('error')
    expect(message.credentials).toBe('omit')
    expect(message.headers.get('authorization')).toBe('Bearer fixture')
    return handler.fetch(message)
  })
  return calls
}

it('reserves one source and releases it on disposal', async () => {
  const ctx = new Context()
  const sources = new DomainSources()
  ctx.provide('domainSources', sources)
  try {
    await mountAgentLoopTestDependencies(ctx)
    const harness = await mountAgentLoopTestHarness(ctx)
    const agent = await harness.create(SessionId('domain-worker'))
    const calls = fixture()
    apply(ctx, config)
    expect(() => sources.register('jira', async () => [])).toThrow('Duplicate')
    await expect(sources.read('jira', { ...request, agent }, 100)).resolves.toEqual([{ ...passage, source: 'jira' }])
    expect(calls).toEqual([{ query: request.query, limit: request.limit }])
  } finally {
    await ctx.fiber.dispose()
  }
  sources.register('jira', async () => [])()
})

it('keeps credentials on the pinned endpoint and accepts an empty HTTP response without transport options', async () => {
  const send = boundedFetch(endpoint, 'fixture', request.signal, 100)
  await expect(send('https://other.example.invalid/mcp')).rejects.toMatchObject({ code: 'DOMAIN_MCP_ENDPOINT' })
  expect(fetch).not.toHaveBeenCalled()
  const empty = new Response(null, { status: 204 })
  vi.mocked(fetch).mockResolvedValueOnce(empty)
  await expect(send(endpoint.href)).resolves.toBe(empty)
  expect(fetch).toHaveBeenCalledWith(endpoint, expect.objectContaining({ signal: request.signal }))
})

it('terminates an established transport session even if the server refuses the query', async () => {
  const requests: Request[] = []
  vi.mocked(fetch).mockImplementation(async (input, init) => {
    const message = new Request(input, init)
    requests.push(message)
    if (message.method === 'DELETE') return new Response(null, { status: 204 })
    if (message.method !== 'POST') return new Response(null, { status: 405 })
    const { method, id } = z.object({ method: z.string(), id: z.union([z.string(), z.number()]).optional() }).parse(await message.json())
    if (method === 'server/discover') {
      return Response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
    }
    if (method === 'notifications/initialized') return new Response(null, { status: 202 })
    if (method !== 'initialize') return new Response(null, { status: 403 })
    return Response.json({ jsonrpc: '2.0', id, result: {
      protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'fixture', version: '1.0.0' },
    } }, { headers: { 'mcp-session-id': 'worker-session' } })
  })
  await expect(read(config, endpoint, request, true)).rejects.toMatchObject({ code: 'DOMAIN_MCP_FAILED' })
  const closed = requests.at(-1)
  expect(closed?.method).toBe('DELETE')
  expect(closed?.headers.get('mcp-session-id')).toBe('worker-session')
  expect(closed?.headers.get('authorization')).toBe('Bearer fixture')
})

it.each(['http://example.invalid', 'https://x:y@example.invalid', 'https://example.invalid/?token', 'https://example.invalid/#ref', 'bad'])(
  'rejects an unsafe MCP endpoint %s before registration', async (url) => {
    const ctx = new Context()
    try {
      expect(() => { apply(ctx, { ...config, endpoint: url }) }).toThrow('HTTPS')
      expect(fetch).not.toHaveBeenCalled()
    } finally {
      await ctx.fiber.dispose()
    }
  },
)

it('calls only the approved search and projects validated results', async () => {
  const calls = fixture([{ ...passage, private: 'ignored' }])
  await expect(read(config, endpoint, request, true)).resolves.toEqual([passage])
  expect(calls).toEqual([{ query: request.query, limit: request.limit }])
})

it('does not call unapproved or mutating tools', async () => {
  const calls = fixture([passage], false)
  await expect(read(config, endpoint, request, true)).rejects.toThrow('read-only')
  await expect(read({ ...config, tool: 'other' }, endpoint, request, true)).rejects.toThrow('read-only')
  expect(calls).toEqual([])
})

it.each([
  { rows: [passage, passage] },
  { rows: [{ ...passage, url: 'https://example.invalid/?secret' }] },
  { rows: [{ ...passage, updatedAt: 'unknown' }] },
])('rejects excessive or invalid evidence', async ({ rows }) => {
  fixture(rows)
  await expect(read(config, endpoint, request, true)).rejects.toThrow('Invalid MCP evidence')
})

it('bounds transport bytes before accepting evidence', async () => {
  const calls = fixture()
  await expect(read({ ...config, maxResponseBytes: 1 }, endpoint, request, true)).rejects.toThrow()
  expect(calls).toEqual([])
})

it('rejects unapproved users, malformed policy, missing identity and child agents before transport', async () => {
  await expect(read(config, endpoint, request, false)).rejects.toThrow('denied')
  vi.stubEnv(config.userKeyEnv, '2'.repeat(64))
  await expect(read(config, endpoint, request, true)).rejects.toThrow('denied')
  vi.stubEnv(config.userKeyEnv, undefined)
  await expect(read(config, endpoint, request, true)).rejects.toThrow('denied')
  vi.stubEnv(config.allowedUsersEnv, '*')
  await expect(read(config, endpoint, request, true)).rejects.toThrow('configuration')
  vi.stubEnv(config.allowedUsersEnv, worker)
  vi.stubEnv(config.tokenEnv, undefined)
  await expect(read(config, endpoint, request, true)).rejects.toThrow('configuration')
  expect(fetch).not.toHaveBeenCalled()
})

it('propagates cancellation to transport and preserves the caller reason', async () => {
  const started = Promise.withResolvers<AbortSignal>()
  vi.mocked(fetch).mockImplementation(async (_input, init) => {
    const signal = init?.signal
    if (!signal) throw new Error('Missing signal')
    started.resolve(signal)
    return new Promise<Response>((_resolve, reject) => {
      signal.addEventListener('abort', () => { reject(new Error('Fetch aborted')) }, { once: true })
    })
  })
  const controller = new AbortController()
  const result = read(config, endpoint, { ...request, signal: controller.signal }, true)
  const signal = await started.promise
  const reason = new Error('Cancelled')
  controller.abort(reason)
  await expect(result).rejects.toBe(reason)
  expect(signal.aborted).toBe(true)
})

it('rejects a redirect response without issuing a second request', async () => {
  vi.mocked(fetch).mockImplementation(async () => Response.redirect('https://other.example.invalid/mcp', 307))
  await expect(read(config, endpoint, request, true)).rejects.toThrow()
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('does not propagate credential-bearing diagnostics from the server', async () => {
  vi.mocked(fetch).mockRejectedValue(new Error('Bearer fixture'))
  await expect(read(config, endpoint, request, true)).rejects.toThrow(/^MCP search failed$/)
})
