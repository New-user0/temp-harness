import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rootCertificates } from 'node:tls'
import { Config } from '../workspace/packages/llm/llm-tachyon/src/config.ts'
import { Gateway } from '../workspace/packages/llm/llm-tachyon/src/gateway.ts'
import { TachyonAdapter } from '../workspace/packages/llm/llm-tachyon/src/adapter.ts'

const env = {
  TACHYON_CONSUMER_KEY: 'consumer', TACHYON_CONSUMER_SECRET: 'secret', TACHYON_API_KEY: 'api-key',
  TACHYON_CERT_B64: Buffer.from(rootCertificates[0]).toString('base64'),
}
const prompt = { provider: 'tachyon', model: 'primary', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }
const answer = { choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }
const success = () => Response.json(answer)

function setup(t, send, overrides = {}) {
  const home = mkdtempSync(join(tmpdir(), 'orbit-native-ca-'))
  t.after(() => rmSync(home, { recursive: true, force: true, maxRetries: 3 }))
  const config = Config({
    certPath: join(home, 'ca.pem'),
    tokenURL: 'https://auth.example.test/grant', baseURL: 'https://chat.example.test/v1/',
    usecaseId: 'test-case', pollIntervalMs: 1, pollTimeoutMs: 1000,
    models: ['claude-opus-4-7', 'model-2', 'model-3'].map(id => ({
      id, contextWindow: 10000, maxTokens: 4096, streaming: false, maxTokensField: 'max_tokens',
    })),
    ...overrides,
  })
  const gateway = new Gateway(config, send, env)
  t.after(() => gateway.close())
  assert.equal(readFileSync(config.certPath, 'utf8'), rootCertificates[0])
  return { gateway, adapter: new TachyonAdapter(config, gateway) }
}

test('native plugin uses one Basic grant and correct attribution for simultaneous requests', async t => {
  const calls = []
  const { gateway } = setup(t, async (url, init) => {
    calls.push({ url, ...init })
    return url.endsWith('/grant') ? Response.json({ access_token: 'access-token' }) : success()
  })
  const signal = new AbortController().signal
  await Promise.all([gateway.request({}, signal, 'primary'), gateway.request({}, signal, 'fast')])
  await gateway.request({}, signal, 'review')
  assert.equal(calls.length, 4)
  const [grant, ...chats] = calls
  assert.equal(grant.url, 'https://auth.example.test/grant')
  assert.equal(grant.method, 'POST')
  assert.equal(grant.headers.authorization, 'Basic ' + Buffer.from('consumer:secret').toString('base64'))
  assert.equal(grant.headers['content-type'], 'application/x-www-form-urlencoded')
  assert.equal(grant.body, 'grant_type=client_credentials')
  assert.ok(!grant.headers['x-wf-api-key'])
  assert.ok(grant.dispatcher)
  for (const chat of chats) {
    assert.equal(chat.dispatcher, grant.dispatcher)
    assert.equal(chat.url, 'https://chat.example.test/v1/chat/completions')
    assert.equal(chat.redirect, 'error')
    const h = chat.headers
    assert.equal(h.authorization, 'Bearer access-token')
    assert.equal(h['x-wf-api-key'], 'api-key')
    assert.equal(h['x-wf-usecase-id'], 'test-case')
    assert.equal(h['x-wf-client-id'], h.from)
    assert.equal(h['x-wf-client-type'], 'OrbitTachyonClient')
    assert.ok(h['x-wf-client-version'])
    assert.ok(Number.isFinite(Date.parse(h['x-wf-request-date'])))
    assert.match(h['x-request-id'], /^[\da-f-]{36}$/)
    assert.match(h['x-correlation-id'], /^[\da-f-]{36}$/)
    assert.doesNotMatch(JSON.stringify(h), /secret|consumer/)
  }
  assert.equal(new Set(chats.map(c => c.headers['x-request-id'])).size, 3)
  assert.equal(new Set(chats.map(c => c.headers['x-correlation-id'])).size, 3)
})

test('rejected grants are renewed once, then stop without switching models or leaking upstream data', async t => {
  let grants = 0
  const sent = []
  const { adapter } = setup(t, async (url, init) => {
    if (url.endsWith('/grant')) return Response.json({ access_token: 'access' + ++grants, expires_in: '900' })
    sent.push([JSON.parse(init.body).model, init.headers.authorization])
    return new Response('TAC006 sensitive-gateway-content', { status: 401 })
  })
  await assert.rejects(Array.fromAsync(adapter.stream(prompt)), error => {
    assert.equal(error.code, 'AUTH')
    assert.doesNotMatch(error.message, /sensitive|TAC006/)
    return true
  })
  assert.deepEqual(sent, [['claude-opus-4-7', 'Bearer access1'], ['claude-opus-4-7', 'Bearer access2']])
})

test('a cancelled grant waiter leaves other requests running and the remaining lifetime triggers one refresh', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 100000 })
  const first = Promise.withResolvers()
  const next = Promise.withResolvers()
  const sent = []
  let grants = 0
  const { gateway } = setup(t, async (url, init) => {
    if (url.endsWith('/grant')) return ++grants === 1 ? first.promise : next.promise
    sent.push(init.headers.authorization)
    return success()
  })
  const cancel = new AbortController()
  const active = new AbortController().signal
  const pending = gateway.request({}, cancel.signal, 'primary')
  const other = gateway.request({}, active, 'primary')
  cancel.abort()
  await assert.rejects(pending, { code: 'ABORTED' })
  first.resolve(Response.json({ access_token: 'a', expires_in: '100' }))
  await other
  t.mock.timers.tick(89_000)
  await gateway.request({}, active, 'primary')
  assert.equal(grants, 1)
  t.mock.timers.tick(1000)
  await Promise.all([gateway.request({}, active, 'primary'), gateway.request({}, active, 'primary')])
  assert.equal(grants, 2)
  t.mock.timers.tick(10_000)
  const expired = gateway.request({}, active, 'primary')
  next.resolve(Response.json({ access_token: 'b', expires_in: 900 }))
  await expired
  assert.deepEqual(sent, ['Bearer a', 'Bearer a', 'Bearer a', 'Bearer a', 'Bearer b'])
})

test('a long completion polls the encoded receipt with one correlation ID, including a transient GET error', async t => {
  const calls = []
  const { adapter } = setup(t, async (url, init) => {
    if (url.endsWith('/grant')) return Response.json({ access_token: 'a' })
    calls.push({ url, ...init })
    if (init.method === 'POST') return Response.json({ submission_id: 'work/2?x' }, { status: 202 })
    if (calls.length === 2) return new Response('unavailable', { status: 503 })
    if (calls.length === 3) return Response.json({ status: 'RUNNING', error: null })
    return Response.json({ status: 'DONE', error: null, result: answer }, { status: 201 })
  }, { submissionURL: 'https://poll.example.test/jobs/', clientId: 'approved-orbit' })
  const result = await Array.fromAsync(adapter.stream({ ...prompt, model: 'long' }))
  assert.deepEqual(calls.map(c => c.method), ['POST', 'GET', 'GET', 'GET'])
  const body = JSON.parse(calls[0].body)
  assert.equal(body.enqueue, true)
  assert.equal(body.stream, false)
  assert.equal(body.temperature, undefined)
  assert.equal(calls[0].headers['x-wf-client-id'], 'approved-orbit')
  for (const call of calls.slice(1)) {
    assert.equal(call.url, 'https://poll.example.test/jobs/work%2F2%3Fx')
    assert.equal(call.body, undefined)
    assert.equal(call.headers['x-correlation-id'], calls[0].headers['x-correlation-id'])
    assert.equal(call.headers.authorization, 'Bearer a')
    assert.equal(call.headers['x-wf-api-key'], 'api-key')
  }
  assert.equal(new Set(calls.map(c => c.headers['x-request-id'])).size, calls.length)
  assert.equal(result.find(c => c.type === 'text-delta').text, 'ok')
})

test('an unresolved submission or refusal cannot cause a duplicate paid request', async t => {
  for (const code of ['lost', 'lost-receipt', 'refused', 'failed']) {
    let submissions = 0
    const { adapter } = setup(t, async (url, init) => {
      if (url.endsWith('/grant')) return Response.json({ access_token: 'a' })
      if (init.method === 'POST') {
        submissions++
        if (code === 'lost-receipt') throw new Error('receipt lost')
        return Response.json({ submission_id: 'work' })
      }
      if (code === 'lost') throw new Error('connection dropped')
      return Response.json({ status: 'FAILED', error: code === 'refused' ? 'TAC011' : 'internal' })
    }, { submissionURL: 'https://poll.example.test/jobs/' })
    await assert.rejects(Array.fromAsync(adapter.stream({ ...prompt, model: 'long' })),
      { code: code === 'refused' ? 'CONTENT_REFUSED' : 'INVALID_RESPONSE' })
    assert.equal(submissions, 1)
  }
})

test('tool metadata survives streamed deltas and is replayed only for the originating model and call', async t => {
  const extra = { google: { thought_signature: 'opaque-marker' } }
  const calls = []
  const { adapter } = setup(t, async (url, init) => {
    if (url.endsWith('/grant')) return Response.json({ access_token: 'a' })
    calls.push(JSON.parse(init.body))
    if (calls.length > 1) return success()
    const events = [
      { delta: { tool_calls: [{ index: 0, id: 'abc', function: { name: 'lookup', arguments: '{' } }] } },
      { delta: { tool_calls: [{ index: 0, function: { arguments: '}' } }] } },
      { delta: { tool_calls: [{ index: 0, extra_content: extra }] }, finish_reason: 'tool_calls' },
    ]
    const sse = events.map(choice => 'data: ' + JSON.stringify({ choices: [choice] }) + '\n\n').join('')
    return new Response(sse + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
  }, { models: ['model-1', 'model-2'].map(id => ({ id, contextWindow: 10000, maxTokens: 4096 })) })
  const result = await Array.fromAsync(adapter.stream(prompt))
  assert.equal(calls[0].stream_options.include_usage, true)
  const replayState = result.at(-1).replayState
  const block = result.find(c => c.type === 'block-end').block
  const messages = [...prompt.messages, { role: 'assistant', content: [block], source: { replayState } },
    { role: 'tool', content: [{ type: 'text', text: 'found' }], source: { callId: 'abc' } }]
  for (const model of ['model-1', 'model-2']) await Array.fromAsync(adapter.stream({ ...prompt, model, messages }))
  assert.deepEqual(calls[1].messages[1].tool_calls[0].extra_content, extra)
  assert.equal(calls[1].messages[2].tool_call_id, 'abc')
  assert.equal(calls[2].messages[1].tool_calls[0].extra_content, undefined)
})

test('structured completions surface text only and rate limits select the next eligible model', async t => {
  const seen = []
  const { adapter } = setup(t, async (url, init) => {
    if (url.endsWith('/grant')) return Response.json({ access_token: 'a' })
    const body = JSON.parse(init.body)
    seen.push([body.model, body.temperature])
    if (seen.length === 1) return new Response('limited', { status: 429, headers: { 'Retry-After': '60' } })
    return Response.json({ choices: [{ message: { content: [
      { type: 'other', text: 'excluded' }, { type: 'text', text: 'first' }, ' second',
    ] }, finish_reason: 'stop' }] })
  })
  const chunks = await Array.fromAsync(adapter.stream(prompt))
  assert.deepEqual(seen, [['claude-opus-4-7', undefined], ['model-2', 0.3]])
  assert.equal(chunks.find(c => c.type === 'text-delta').text, 'first second')
})
