// Preloaded by the local integration test in its isolated child process only.
import { createRequire } from 'node:module'

if (process.send) {
  const require = createRequire(new URL('../workspace/packages/llm/llm-tachyon/package.json', import.meta.url))
  const { MockAgent, setGlobalDispatcher } = require('undici')
  const mock = new MockAgent()
  mock.disableNetConnect()
  mock.enableNetConnect(/^127\.0\.0\.1:/)
  setGlobalDispatcher(mock)
  const gateway = mock.get('https://gateway.example.test')
  gateway.intercept({ path: '/token', method: 'POST' })
    .reply(200, { access_token: 'fixture-access', expires_in: 1800 }).persist()
  gateway.intercept({
    path: '/v1/chat/completions', method: 'POST',
    headers: { authorization: 'Bearer fixture-access', 'x-api-key': 'fixture-key' },
  }).reply(200, ({ body }) => {
    const data = JSON.parse(body)
    if (data.model !== 'fixture-model') throw new Error('Wrong routed model')
    if (body.includes('fixture-graph')) throw new Error('Exposed MCP token')
    const turn = data.messages.findLastIndex(m => m.role === 'user')
    const input = JSON.stringify(data.messages[turn])
    const results = data.messages.slice(turn + 1).filter(m => m.role === 'tool')
    let content = 'Tachyon fixture reply'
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
