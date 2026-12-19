// Preloaded by the local integration test in its isolated child process only.
import { createRequire } from 'node:module'

if (process.send || process.argv[1]?.endsWith('check-tachyon.mjs')) {
  const require = createRequire(new URL('../workspace/packages/llm/llm-tachyon/package.json', import.meta.url))
  const undici = require('undici')
  const { MockAgent, setGlobalDispatcher, fetch } = undici
  const mock = new MockAgent()
  mock.disableNetConnect()
  mock.enableNetConnect(/^127\.0\.0\.1:/)
  setGlobalDispatcher(mock)
  // The native client uses a private CA dispatcher. Redirect only the test gateway to the mock.
  undici.fetch = (url, init) => fetch(url, String(url).startsWith('https://gateway.example.test/')
    ? { ...init, dispatcher: mock } : init)
  const gateway = mock.get('https://gateway.example.test')
  let primaryFailed = false
  gateway.intercept({ path: '/token', method: 'POST' }).reply(({ headers, body }) => {
    if (headers.authorization !== 'Basic ' + Buffer.from('fixture-key:fixture-secret').toString('base64') ||
        body !== 'grant_type=client_credentials') return { statusCode: 401, data: 'fixture-secret' }
    return { statusCode: 200, data: { access_token: 'fixture-access', expires_in: '1800' } }
  }).persist()
  if (process.send) {
    gateway.intercept({
      path: '/v1/chat/completions', method: 'POST',
      body: body => JSON.parse(body).model === 'claude-opus-4-5@20251101',
    }).reply(400, () => { primaryFailed = true; return '{"error":{"code":"TAC006"}}' }).persist()
  }
  gateway.intercept({
    path: '/v1/chat/completions', method: 'POST',
    headers: { authorization: 'Bearer fixture-access', 'x-wf-api-key': 'fixture-key', 'x-wf-usecase-id': 'fixture-case' },
  }).reply(200, ({ body }) => {
    const data = JSON.parse(body)
    if (!data.max_tokens || data.max_completion_tokens) throw new Error('Wrong token field')
    if (process.send && data.model === 'claude-4-5-sonnet@20250929' && !primaryFailed) throw new Error('Wrong fallback order')
    if (body.includes('fixture-graph')) throw new Error('Exposed MCP token')
    const turn = data.messages.findLastIndex(m => m.role === 'user')
    const input = JSON.stringify(data.messages[turn])
    const results = data.messages.slice(turn + 1).filter(m => m.role === 'tool')
    let content = process.send && !primaryFailed ? 'Expected a primary failure' : 'Tachyon fixture reply'
    if (input.includes('GraphTest')) {
      const steps = [
        ['investigate', { query: 'Inventory', sources: ['neo4j', 'jira'] }],
        ['mcp_search', { source: 'neo4j', keyword: 'schema' }],
        ['mcp_call', { source: 'neo4j', tool: 'get_schema', argumentsJson: '{}' }],
      ]
      const step = steps[results.length]
      if (step && data.tools?.some(t => t.function.name === step[0])) {
        return JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{
          id: 'call_' + results.length, type: 'function', function: { name: step[0], arguments: JSON.stringify(step[1]) },
        }] }, finish_reason: 'tool_calls' }] })
      }
      const output = JSON.stringify(results)
      const expected = ['FixtureData', '2019-06-01', 'unavailable', 'get_schema', 'Inventory']
      content = expected.every(value => output.includes(value)) && !output.includes('delete_node')
        ? 'Graph evidence checked' : 'Missing graph evidence ' + output.slice(0, 900)
    }
    return JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })
  }, { headers: { 'content-type': 'application/json' } }).persist()
}
