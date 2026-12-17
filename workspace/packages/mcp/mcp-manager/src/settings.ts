/** Server-owned JSON. This module can run in Node before building the workspace. */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'

const graph = ['search', 'get_schema', 'list_labels', 'list_relationship_types', 'label_schema',
  'relationship_schema', 'get_relationship_patterns', 'match_nodes', 'match_relationships', 'get_neighbors']
const catalog: Record<string, string[]> = {
  neo4j: graph,
  confluence: ['search_and_fetch_confluence', 'cql_search'],
  github: ['search_code', 'search_repositories', 'search_commits', 'search_issues', 'search_pull_requests'],
  jira: ['get_issue', 'search_issues', 'list_fields'],
  erwin: ['explore_systems', 'explore_environments', 'explore_tables', 'explore_columns', 'get_lineage'],
  mongodb: ['collection_schema', 'collection_indexes', 'list_collections', 'find'],
  'mongodb-dda': ['collection_schema', 'collection_indexes', 'list_collections', 'find'],
  gcp: [], autosys: [],
}
const searchTools: Record<string, string[]> = {
  neo4j: ['search'], confluence: ['search_and_fetch_confluence'],
  github: catalog.github!, jira: ['search_issues'], erwin: ['explore_systems'],
  mongodb: ['find'], 'mongodb-dda': ['find'],
}
const name = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)
const key = z.string().regex(/^[a-f0-9]{64}$/)
const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,95}$/)
const property = z.string().trim().min(1).max(96)
  .refine(v => !/^(?:__proto__|constructor|prototype)$/i.test(v))
const graphPolicy = z.strictObject({
  fields: z.record(identifier, z.array(property).min(1).max(48)),
  paths: z.array(z.tuple([identifier, identifier, identifier])).max(512),
}).refine(({ fields, paths }) => Object.keys(fields).length > 0 &&
  paths.every(([from, , to]) => Object.hasOwn(fields, from) && Object.hasOwn(fields, to)))
export type GraphPolicy = z.infer<typeof graphPolicy>

const entry = z.strictObject({
  graph: graphPolicy.optional(),
  enabled: z.boolean().default(true),
  type: z.enum(['http', 'streamable-http']).default('http'),
  url: z.string().max(2048),
  headers: z.strictObject({ Authorization: z.string() }).optional(),
  users: z.array(key).min(1).optional(),
  allowTools: z.array(name).min(1).max(40),
  searchTool: name.optional(),
  projectKey: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,63}$/).optional(),
  collection: name.optional(),
  matchField: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/).optional(),
  timeoutMs: z.number().int().min(100).max(120000).default(15000),
  // Use only with an existing Orbit-compatible {query, limit} evidence endpoint.
  adapter: z.enum(['native', 'evidence']).default('native'),
})
const document = z.strictObject({ mcpServers: z.record(z.string(), entry) })

export function readConfig(dir: string, filename: string): unknown {
  const path = resolve(dir, filename)
  if (!existsSync(path)) return undefined
  try {
    const body = readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
    if (body.length > 131072) throw new Error()
    return JSON.parse(body)
  } catch { throw new Error('Check ' + filename + ' (valid JSON, maximum 128 KiB)') }
}

export function loadServers(dir: string, local: boolean, env: NodeJS.ProcessEnv) {
  const doc = readConfig(dir, 'mcp.json')
  const parsed = document.safeParse(doc === undefined ? { mcpServers: {} } : doc)
  if (!parsed.success) throw new Error('Invalid mcp.json field ' + parsed.error.issues[0]?.path.join('.'))
  const list: (z.infer<typeof entry> & { name: string; requireHint: boolean; authorization?: string | undefined })[] = []
  for (const id of Object.keys(parsed.data.mcpServers)) {
    if (!Object.hasOwn(catalog, id)) throw new Error('Unsupported MCP domain in mcp.json')
  }
  for (const id of Object.keys(catalog)) {
    const label = id.toUpperCase().replaceAll('-', '_')
    const prefix = 'ORBIT_MCP_' + label + '_'
    let row = parsed.data.mcpServers[id]
    const legacy = !row && !local && ['URL', 'TOOL', 'USERS', 'TOKEN'].some(k => env[prefix + k])
    if (legacy) {
      const tool = env[prefix + 'TOOL']
      const parsedRow = entry.safeParse({
        url: env[prefix + 'URL'], allowTools: [tool], searchTool: tool, adapter: 'evidence',
        headers: { Authorization: 'Bearer ${credential:' + prefix + 'TOKEN}' },
        users: env[prefix + 'USERS']?.split(',').map(v => v.trim()),
      })
      if (!parsedRow.success) throw new Error('Incomplete or invalid legacy settings for ' + id)
      row = parsedRow.data
    }
    if (!row?.enabled) continue
    const problem = (message: string): never => { throw new Error('MCP ' + id + ' - ' + message) }
    const endpoint = URL.parse(row.url)
    const loopback = endpoint && ['127.0.0.1', '[::1]', 'localhost'].includes(endpoint.hostname)
    if (!endpoint || endpoint.username || endpoint.password || /[?#]/.test(row.url) || endpoint.hostname.endsWith('.invalid')
      || (endpoint.protocol !== 'https:' && !(local && loopback && endpoint.protocol === 'http:'))) {
      problem('use an HTTPS URL, or HTTP on loopback in local mode')
    }
    if (local && row.users) problem('user-restricted connections require the enterprise portal')
    if (!local && !row.users?.length) problem('supply the allowed user keys')
    const authorization = row.headers?.Authorization
    if (!authorization && !(local && loopback)) problem('a bearer credential reference is required')
    if (authorization) {
      const ref = /^Bearer \$\{credential:([A-Z0-9_]+)\}$/.exec(authorization)?.[1]
      if (!ref || ![label + '_MCP_TOKEN', prefix + 'TOKEN'].includes(ref)) problem('use a domain-specific credential reference')
      if (!/^[A-Za-z0-9._~+/-]+=*$/.test(env[ref!] ?? '')) problem('supply ' + ref)
    }
    if (row.searchTool && !row.allowTools.includes(row.searchTool)) problem('searchTool must be in allowTools')
    if (row.graph && (id !== 'neo4j' || row.adapter !== 'native' || !row.allowTools.includes('search')
      || row.allowTools.some(tool => !['search', 'get_neighbors'].includes(tool)))) {
      problem('graph filtering supports native search and optional get_neighbors only')
    }
    if (row.adapter === 'native') {
      if (row.allowTools.some(tool => !catalog[id]!.includes(tool))) problem('unsupported or unsafe tool')
      if (row.searchTool && !searchTools[id]?.includes(row.searchTool)) problem('unsupported search tool')
      if (id === 'jira' && row.allowTools.some(t => ['get_issue', 'search_issues'].includes(t)) && !row.projectKey) problem('provide projectKey')
      if (row.projectKey === 'REPLACE' || row.collection === 'replace_collection' || row.matchField === 'replace_field')
        problem('replace the sample project or collection settings')
      if (row.allowTools.includes('find') && !(row.collection && row.matchField)) problem('provide collection and matchField')
    } else if (row.allowTools.length !== 1 || !row.searchTool) problem('choose a single read-only evidence search tool')
    list.push({ ...row, name: id, authorization, requireHint: row.adapter === 'evidence' })
  }
  return list
}
export type ManagedServer = ReturnType<typeof loadServers>[number]

/** Optional, operator-curated terminology. Never read MCP credentials into model context. */
export function knowledgeContext(dir: string) {
  const value = readConfig(dir, 'knowledge.json')
  if (value === undefined) return ''
  const notes = z.array(z.string().trim().min(1).max(512)).max(40).optional()
  const parsed = z.strictObject({
    glossary: notes, entities: notes, relationships: notes, authority: notes,
  }).safeParse(value)
  if (!parsed.success) throw new Error('Check knowledge.json. Use lists of short definitions and source guidance.')
  const text = JSON.stringify(parsed.data)
  if (text.length > 8000) throw new Error('Keep knowledge.json within 8000 characters')
  return text
}
