import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'
import { graphFixture } from './mcp-fixture.mjs'
import { McpManager, searchArguments, loadServers } from '../workspace/packages/mcp/mcp-manager/lib/index.js'
import { knowledgeContext } from '../workspace/packages/mcp/mcp-manager/src/settings.ts'

async function folder(t) {
  const path = await mkdtemp(join(tmpdir(), 'orbit-config-'))
  t.after(() => rm(path, { recursive: true, force: true, maxRetries: 5 }))
  return path
}

test('local discovery lists only allowed tools without calling them or booting Tachyon', async t => {
  const home = await folder(t)
  const { calls, config } = await graphFixture(t)
  await writeFile(join(home, 'mcp.json'), JSON.stringify(config))
  const env = { ...process.env, ORBIT_CONFIG_DIR: home, ORBIT_LOCAL_ENV_FILE: join(home, 'missing'),
    NEO4J_MCP_TOKEN: 'fixture-graph' }
  const { stdout, stderr } = await promisify(execFile)(process.execPath, ['check-mcp.mjs'], { env })
  assert.match(stdout, /neo4j approved tools search, get_schema/)
  assert.doesNotMatch(stdout + stderr, /delete_node|fixture-graph/)
  assert.deepEqual(calls, [])
})

test('six native search adapters constrain database queries and use the server argument types', async t => {
  const dir = await folder(t)
  const config = JSON.parse(await readFile('config/mcp.example.json', 'utf8'))
  const save = () => writeFile(join(dir, 'mcp.json'), JSON.stringify(config))
  await save()
  assert.deepEqual(loadServers(dir, true, {}), [])
  for (const row of Object.values(config.mcpServers)) {
    row.enabled = true
    delete row.headers
  }
  config.mcpServers.jira.projectKey = 'EXAMPLE'
  Object.assign(config.mcpServers.mongodb, { collection: 'services', matchField: 'code' })
  await save()
  const list = loadServers(dir, true, {})
  const args = Object.fromEntries(list.map(s => [s.name, searchArguments(s, 'Widget', 3).args]))
  assert.deepEqual(args, {
    neo4j: { search_term: 'Widget', limit: 3 },
    confluence: { query: 'Widget', limit: '3' },
    github: { query: 'Widget', per_page: '3' },
    jira: { projectKey: 'EXAMPLE', jql: 'project = "EXAMPLE" AND text ~ "Widget"' },
    erwin: { search_term: 'Widget', page: 1, per_page: 3 },
    mongodb: { collection: 'services', filter: { code: 'Widget' }, limit: 3 },
  })
  const manager = new McpManager({}, dir, true)
  for (const [source, tool] of [['neo4j', 'delete_node'], ['jira', 'search_issues'], ['mongodb', 'find']]) {
    await assert.rejects(manager.invoke(source, { tool, args: {} }, AbortSignal.timeout(100)), /unavailable/)
  }
  assert.equal(knowledgeContext(dir), '')
  await writeFile(join(dir, 'knowledge.json'), JSON.stringify({ glossary: ['An example term'] }))
  assert.match(knowledgeContext(dir), /example term/)
  await writeFile(join(dir, 'knowledge.json'), '{"token":"sensitive"}')
  assert.throws(() => knowledgeContext(dir), /knowledge.json/)
})

test('enterprise MCP access is explicit and legacy search endpoints retain read-only checks', async t => {
  const dir = await folder(t)
  const key = 'a'.repeat(64)
  const env = { ORBIT_MCP_NEO4J_URL: 'https://server.example.test/mcp', ORBIT_MCP_NEO4J_USERS: key,
    ORBIT_MCP_NEO4J_TOOL: 'lookup', ORBIT_MCP_NEO4J_TOKEN: 'fixture' }
  const [legacy] = loadServers(dir, false, env)
  assert.equal(legacy.requireHint, true)
  assert.deepEqual(searchArguments(legacy, 'Term', 2), { tool: 'lookup', args: { query: 'Term', limit: 2 } })
  const endpoint = { url: env.ORBIT_MCP_NEO4J_URL, users: [key], allowTools: ['search'],
    headers: { Authorization: 'Bearer ${credential:ORBIT_MCP_NEO4J_TOKEN}' } }
  const save = row => writeFile(join(dir, 'mcp.json'), JSON.stringify({ mcpServers: { neo4j: row } }))
  for (const patch of [{ users: undefined }, { allowTools: ['write'] }, { url: 'http://localhost/mcp' },
    { headers: { Authorization: 'Bearer literal' } }, { url: 'https://server.example.test/mcp?token=value' },
    { headers: { Authorization: 'Bearer ${credential:TACHYON_API_KEY}' } }]) {
    await save({ ...endpoint, ...patch })
    assert.throws(() => loadServers(dir, false, env), /MCP neo4j/)
  }
  await save(endpoint)
  assert.throws(() => loadServers(dir, true, env), /enterprise portal/)
  assert.throws(() => loadServers(dir, false, {}), /supply ORBIT_MCP_NEO4J_TOKEN/)
  const original = process.env
  try {
    process.env = { ...original, ...env, ORBIT_ENTERPRISE_USER_KEY: 'b'.repeat(64) }
    const manager = new McpManager({}, dir, false)
    assert.deepEqual(manager.authorized(), [])
    await assert.rejects(manager.tools('neo4j', AbortSignal.timeout(100)), /unavailable/)
    process.env.ORBIT_ENTERPRISE_USER_KEY = key
    assert.deepEqual(manager.authorized().map(row => row.name), ['neo4j'])
  } finally { process.env = original }
})

test('graph projection covers investigation, direct search and directional neighbor reads', async t => {
  const dir = await folder(t)
  const { config, calls } = await graphFixture(t)
  const graph = config.mcpServers.neo4j
  graph.allowTools = ['search', 'get_neighbors']
  graph.graph = { fields: { Product: ['id', 'name'], Store: ['id'] }, paths: [['Product', 'USES', 'Store']] }
  const save = () => writeFile(join(dir, 'mcp.json'), JSON.stringify(config))
  await save()
  const original = process.env.NEO4J_MCP_TOKEN
  process.env.NEO4J_MCP_TOKEN = 'fixture-graph'
  t.after(() => {
    if (original === undefined) delete process.env.NEO4J_MCP_TOKEN
    else process.env.NEO4J_MCP_TOKEN = original
  })
  const { stdout } = await promisify(execFile)(process.execPath, ['check-mcp.mjs', '--offline'], {
    env: { ...process.env, ORBIT_CONFIG_DIR: dir, ORBIT_LOCAL_ENV_FILE: join(dir, 'missing') },
  })
  assert.match(stdout, /Labels 2. Directed paths 1/)
  assert.deepEqual(calls, [])
  const ctx = { get: name => name === 'credentials' ? { resolve: async () => ({ value: 'fixture-graph' }) } : undefined }
  const manager = new McpManager(ctx, dir, true)
  const signal = AbortSignal.timeout(10_000)
  const rows = await manager.search('neo4j', 'catalog', 5, signal)
  const direct = await manager.invoke('neo4j', { tool: 'search', args: { search_term: 'catalog' } }, signal)
  for (const results of [rows, direct]) {
    assert.deepEqual(results.map(r => r.properties), [{ id: 'item-a' }, { id: 'item-b' }])
    assert.doesNotMatch(JSON.stringify(results), /excluded|@example|p1|p5/)
  }
  const hop = element_id => ({ tool: 'get_neighbors', args: { element_id } })
  const neighbors = await manager.invoke('neo4j', hop(rows[0].elementId), signal)
  assert.equal(calls.at(-1).arguments.element_id, 'p1')
  assert.equal(neighbors.length, 1)
  assert.equal(neighbors[0].direction, 'outgoing')
  assert.deepEqual(neighbors[0].properties, { id: 'store-a' })
  assert.doesNotMatch(JSON.stringify(neighbors), /excluded/)
  await assert.rejects(manager.invoke('neo4j', hop('p1'), signal))
  const other = new McpManager(ctx, dir, true)
  await assert.rejects(other.invoke('neo4j', hop(rows[0].elementId), signal))
  await assert.rejects(manager.invoke('neo4j', { tool: 'search', args: { label: 'Archive', search_term: 'catalog' } }, signal))
  assert.equal(calls.length, 3)
  assert.deepEqual(await manager.search('neo4j', 'empty', 3, signal), [])
  graph.allowTools.push('get_schema')
  await save()
  assert.throws(() => loadServers(dir, true, process.env), /graph filtering/)
  graph.allowTools.pop()
  graph.graph.paths = [['Product', 'USES', 'Unknown']]
  await save()
  assert.throws(() => loadServers(dir, true, process.env), /Invalid mcp.json/)
})
