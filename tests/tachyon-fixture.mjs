// Preloaded by the local integration test in its isolated child process only.
import { createRequire } from 'node:module'

if (process.send) {
  const require = createRequire(new URL('../workspace/packages/llm/llm-tachyon/package.json', import.meta.url))
  const { MockAgent, setGlobalDispatcher } = require('undici')
  const mock = new MockAgent()
  mock.disableNetConnect()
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
    return JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'Tachyon fixture reply' }, finish_reason: 'stop' }] })
  }, { headers: { 'content-type': 'application/json' } }).persist()
}
