import { once } from 'node:events'
import { createServer } from 'node:http'

// Exercise HTTP initialization, pagination, missing annotations and native graph results.
export async function graphFixture(t) {
  const calls = []
  const server = createServer(async (req, res) => {
    if (req.url !== '/mcp' || req.headers.authorization !== 'Bearer fixture-graph') {
      return res.writeHead(403).end()
    }
    if (req.method !== 'POST') return res.writeHead(405).end()
    let body = ''
    for await (const chunk of req) body += chunk
    const { method, params, id } = JSON.parse(body)
    if (id == null) return res.writeHead(202).end()
    let result
    if (method === 'initialize') {
      result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} },
        serverInfo: { name: 'local-graph', version: '1' } }
    } else if (method === 'tools/list') {
      const blank = { type: 'object', properties: {}, additionalProperties: false }
      result = params?.cursor === 'next'
        ? { tools: [
          { name: 'search', inputSchema: { type: 'object', properties: {
            search_term: { type: 'string' }, limit: { type: 'integer' },
          }, required: ['search_term'], additionalProperties: false } },
          { name: 'get_schema', inputSchema: blank },
          { name: 'get_neighbors', inputSchema: { type: 'object', properties: {
            element_id: { type: 'string' }, limit: { type: 'integer' },
          }, required: ['element_id'], additionalProperties: false } },
        ] }
        : { tools: [{ name: 'delete_node', inputSchema: blank }], nextCursor: 'next' }
    } else if (method === 'tools/call') {
      calls.push(params)
      const rows = params.name === 'get_schema' ? { labels: ['Inventory'] }
        : params.name === 'get_neighbors' ? [
          { direction: 'outgoing', rel_type: 'USES', neighbor_labels: ['Store'], neighbor_id: 's1',
            neighbor_props: { id: 'store-a', note: 'excluded' } },
          { direction: 'incoming', rel_type: 'USES', neighbor_labels: ['Store'], neighbor_id: 's2',
            neighbor_props: { id: 'excluded' } },
          { direction: 'outgoing', rel_type: 'WRITES', neighbor_labels: ['Store'], neighbor_id: 's3',
            neighbor_props: { id: 'excluded' } },
        ]
        : params.arguments.search_term === 'catalog' ? [
          { labels: ['Product'], elementId: 'p1', props: { id: 'item-a', note: 'excluded', name: 'a@example.test' } },
          { labels: ['Product', 'Archive'], elementId: 'p2', props: { id: 'excluded' } },
          { labels: ['Product'], elementId: 'p3', properties: { id: 'excluded', note: 'catalog' }, matched_properties: ['note'] },
          { labels: ['Archive'], elementId: 'p4', properties: { id: 'excluded' } },
          { labels: ['Product'], elementId: 'p5', properties: { id: 'item-b', name: { nested: 'excluded' } } },
        ]
        : params.arguments.search_term === 'empty' ? []
        : [{ elementId: 'sample', properties: { name: 'FixtureData', updatedAt: '2019-06-01T00:00:00Z' } }]
      result = { content: [{ type: 'text', text: JSON.stringify(rows) }] }
    } else return res.writeHead(400).end()
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ jsonrpc: '2.0', id, result }))
  }).listen(0, '127.0.0.1')
  t.after(() => server.close())
  await once(server, 'listening')
  return { calls, config: { mcpServers: { neo4j: {
    url: 'http://127.0.0.1:' + server.address().port + '/mcp',
    headers: { Authorization: 'Bearer ${credential:NEO4J_MCP_TOKEN}' },
    allowTools: ['search', 'get_schema'], searchTool: 'search',
  } } } }
}
