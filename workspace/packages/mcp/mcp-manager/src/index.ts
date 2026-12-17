/** Worker-scoped HTTP server manager. Connections are short lived and never cross account boundaries. */
import type { Context } from '@orbit/cordis'
import { request, type Invocation } from '@orbit/mcp-client'
import { GraphReader } from './graph.ts'
import { loadServers, type ManagedServer } from './settings.ts'
export { loadServers, readConfig, type ManagedServer } from './settings.ts'

function refuse(): never { throw new Error('MCP tool or source is unavailable') }

export function searchArguments(server: ManagedServer, query: string, limit: number): Invocation {
  const tool = server.searchTool
  if (!tool || !query.trim() || query.length > 1024 || !Number.isInteger(limit) || limit < 1 || limit > 20) refuse()
  if (server.adapter === 'evidence') return { tool, args: { query, limit } }
  switch (server.name) {
    case 'neo4j': return { tool, args: { search_term: query, limit } }
    case 'confluence': return { tool, args: { query, limit: String(limit) } }
    case 'github': return { tool, args: { query, per_page: String(limit) } }
    case 'jira': {
      const escaped = query.replace(/["\\\r\n]/g, ' ')
      return { tool, args: { projectKey: server.projectKey, jql: 'project = "' + server.projectKey + '" AND text ~ "' + escaped + '"' } }
    }
    case 'erwin': return { tool, args: { search_term: query, page: 1, per_page: limit } }
    case 'mongodb':
    case 'mongodb-dda':
      return { tool, args: { collection: server.collection, filter: { [server.matchField!]: query }, limit } }
    default: return refuse()
  }
}

function approvedArgs(server: ManagedServer, call: Invocation) {
  if (server.adapter !== 'native' || !server.allowTools.includes(call.tool)) refuse()
  // JQL and database predicates are built by the search adapter, never by an LLM.
  if (call.tool === 'find' || (server.name === 'jira' && call.tool === 'search_issues')) refuse()
  const args = { ...call.args }
  if (Object.keys(args).some(key => /^(database|uri|connection_string|headers|token|pwd|username|password|__proto__|prototype|constructor)$/i.test(key))) refuse()
  if (server.collection && 'collection' in args && args.collection !== server.collection) refuse()
  if (server.name === 'jira' && call.tool === 'get_issue' && server.projectKey
    && !String(args.issueKey).startsWith(server.projectKey + '-')) refuse()
  if (call.tool === 'search_and_fetch_confluence' || call.tool === 'cql_search') args.limit = '5'
  else if (['match_nodes', 'match_relationships', 'search', 'get_neighbors'].includes(call.tool)) args.limit = 10
  else if (server.name === 'github') args.per_page = '5'
  return { tool: call.tool, args }
}

export class McpManager {
  private readonly graph = new GraphReader()
  private readonly servers: ManagedServer[]
  private readonly ctx: Context
  private readonly local: boolean

  constructor(ctx: Context, dir: string, local: boolean) {
    this.ctx = ctx
    this.local = local
    this.servers = loadServers(dir, local, process.env)
  }

  authorized() {
    const key = process.env.ORBIT_ENTERPRISE_USER_KEY
    return this.servers.filter(server => this.local || (key && server.users?.includes(key)))
  }

  private server(name: string) {
    return this.authorized().find(server => server.name === name) ?? refuse()
  }

  private async read(server: ManagedServer, call: Invocation, signal: AbortSignal) {
    const fetch = async (input: Invocation) => {
      const result = await request(this.ctx, server, signal, input)
      if (result.kind !== 'result') refuse()
      return result.value
    }
    return server.graph ? this.graph.read(server.graph, call, fetch) : fetch(call)
  }

  async search(name: string, query: string, limit: number, signal: AbortSignal) {
    const server = this.server(name)
    return this.read(server, searchArguments(server, query, limit), signal)
  }

  async tools(name: string, signal: AbortSignal) {
    const server = this.server(name)
    if (server.adapter !== 'native') refuse()
    const reply = await request(this.ctx, server, signal)
    if (reply.kind !== 'tools') refuse()
    return reply.tools.filter(t => t.name !== 'find' && !(name === 'jira' && t.name === 'search_issues'))
  }

  async invoke(name: string, call: Invocation, signal: AbortSignal) {
    const server = this.server(name)
    return this.read(server, approvedArgs(server, call), signal)
  }
}
