/** HTTP-only adaptation of Orbit's MCP client. Do not expose remote tools globally. */
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { FetchLike, JsonSchemaType, Tool } from '@modelcontextprotocol/client'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/client/validators/ajv'
import type { Context } from '@orbit/cordis'
import { credentialRef, resolveCredentialRef } from '@orbit/credentials'
import { OrbitError } from '@orbit/error'
import { resolveTemplateString } from './templates.ts'

export interface Server {
  name: string
  url: string
  authorization?: string | undefined
  allowTools: string[]
  timeoutMs: number
  requireHint: boolean
}

export function boundedFetch(endpoint: URL, authorization: string | undefined, parent: AbortSignal, maxBytes: number): FetchLike {
  return async (url, init) => {
    if (new URL(url).href !== endpoint.href) throw new OrbitError('Unexpected MCP endpoint', 'DOMAIN_MCP_ENDPOINT')
    const headers = new Headers(init?.headers)
    headers.delete('authorization')
    if (authorization) headers.set('authorization', authorization)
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


function denied(): never {
  throw new OrbitError('Unapproved MCP operation', 'DOMAIN_MCP_TOOL')
}

// Use the paginated probe flow from Orbit's generic client. Check the current
// server declarations again before every call, including calls after discovery.
async function discover(client: Client, server: Server, signal: AbortSignal) {
  const approved = new Map<string, Tool>()
  let cursor: string | undefined
  for (let page = 0; page < 20; page++) {
    const result = await client.listTools(cursor ? { cursor } : undefined, { signal, cacheMode: 'refresh' })
    for (const tool of result.tools) {
      if (!server.allowTools.includes(tool.name)) continue
      const hints = tool.annotations
      if (approved.has(tool.name) || hints?.destructiveHint || hints?.readOnlyHint === false ||
        (server.requireHint && !hints?.readOnlyHint) || tool.execution?.taskSupport === 'required') denied()
      approved.set(tool.name, tool)
    }
    cursor = result.nextCursor
    if (!cursor) return approved
  }
  return denied()
}

export interface Invocation {
  tool: string
  args: Record<string, unknown>
}

export type Reply = { kind: 'tools'; tools: { name: string; inputSchema: Tool['inputSchema'] }[] }
  | { kind: 'result'; value: unknown }

/** Only names and input schemas leave discovery. Never put credentials in tool arguments. */
export async function request(ctx: Context, server: Server, parent: AbortSignal, call?: Invocation): Promise<Reply> {
  return run(server, parent, ref => resolveCredentialRef(ctx, credentialRef(ref)), call)
}

/** Probe metadata only. The local setup command does not boot the agent or the model. */
export async function probe(server: Server, env: NodeJS.ProcessEnv) {
  const response = await run(server, new AbortController().signal, async ref => env[ref])
  if (response.kind !== 'tools') denied()
  return response.tools.map(t => t.name)
}

async function run(server: Server, parent: AbortSignal,
  resolve: (ref: string) => Promise<string | undefined>, call?: Invocation): Promise<Reply> {
  if (call && !server.allowTools.includes(call.tool)) denied()
  const signal = AbortSignal.any([parent, AbortSignal.timeout(server.timeoutMs)])
  signal.throwIfAborted()
  const endpoint = new URL(server.url)
  const auth = server.authorization
    ? await resolveTemplateString(server.authorization, server.name, resolve)
    : undefined
  if (auth && !/^Bearer [A-Za-z0-9._~+/-]+=*$/.test(auth)) denied()
  const client = new Client({ name: 'orbit-mcp-client', version: '1.0.0' }, {
    capabilities: {}, versionNegotiation: { mode: 'auto' },
  })
  const transport = new StreamableHTTPClientTransport(endpoint, {
    fetch: boundedFetch(endpoint, auth, signal, 1048576),
  })
  try {
    await client.connect(transport, { signal })
    const approved = await discover(client, server, signal)
    if (!call) {
      const tools = [...approved.values()].map(({ name, inputSchema }) => ({ name, inputSchema }))
      if (auth && JSON.stringify(tools).includes(auth.slice(7))) denied()
      return { kind: 'tools', tools }
    }
    const tool = approved.get(call.tool)
    if (!tool) denied()
    const validate = new AjvJsonSchemaValidator().getValidator(tool.inputSchema as JsonSchemaType)
    if (!validate(call.args).valid) throw new OrbitError('Invalid MCP tool arguments', 'DOMAIN_MCP_ARGUMENTS')
    const result = await client.callTool({ name: tool.name, arguments: call.args }, {
      signal, timeout: server.timeoutMs, toolDefinition: tool,
    })
    if (result.isError) throw new OrbitError('MCP tool returned an error', 'DOMAIN_MCP_FAILED')
    const texts = result.content.filter(block => block.type === 'text').map(block => block.text)
    let value: unknown = result.structuredContent ?? (texts.length === 1 ? texts[0] : texts)
    if (typeof value === 'object' && value && 'result' in value && Object.keys(value).length === 1) value = value.result
    if (typeof value === 'string') {
      try { value = JSON.parse(value) } catch { /* A text result is valid MCP content. */ }
    }
    if (value && typeof value === 'object' && 'error' in value && value.error) {
      throw new OrbitError('MCP tool returned an error', 'DOMAIN_MCP_FAILED')
    }
    // An untrusted server might reflect the credential in an otherwise successful response.
    if (auth && JSON.stringify(value)?.includes(auth.slice(7))) denied()
    return { kind: 'result', value }
  } finally {
    try {
      if (transport.sessionId && !signal.aborted) await transport.terminateSession()
    } finally {
      await client.close()
    }
  }
}
