/** Wire tests for application credentials and normalized Orbit streaming. */
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Response } from 'undici'
import type { fetch } from 'undici'
import { createLaunchEnvironmentSnapshot } from '@orbit/launch-environment'
import { Config } from '../src/index.ts'
import { TachyonAdapter } from '../src/adapter.ts'
import { resolveConfig } from '../src/config.ts'
import { Routes } from '../src/routing.ts'
import { Gateway } from '../src/gateway.ts'
import type { GenerateOptions } from '@orbit/llm'

async function collect<T>(stream: AsyncIterable<T>): Promise<T[]> {
  const chunks = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}

const settings = {
  baseURL: 'https://tachyon.example/v1',
  tokenURL: 'https://auth.example/token',
  usecaseId: 'unit',
  models: [{ id: 'one', contextWindow: 128000, maxTokens: 8096 }],
}
const question: GenerateOptions = {
  provider: 'tachyon', model: 'auto', messages: [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }],
}

const grant = () => Response.json({ access_token: 'temporary', expires_in: '300' })
const answer = () => Response.json({ choices: [{ message: { content: 'hi' }, finish_reason: 'stop' }] })
const pools: Gateway[] = []
function connect(transport: typeof fetch, options = Config(settings)): TachyonAdapter {
  const config = resolveConfig(options, createLaunchEnvironmentSnapshot([]))
  const gateway = new Gateway(config, transport)
  pools.push(gateway)
  return new TachyonAdapter(config, gateway)
}
beforeEach(() => {
  vi.stubEnv('TACHYON_CONSUMER_KEY', 'client')
  vi.stubEnv('TACHYON_CONSUMER_SECRET', 'secret-for-test')
  vi.stubEnv('TACHYON_API_KEY', 'test-api-key')
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(pools.splice(0).map(pool => pool.close()))
})

const routing = {
  ...settings,
  models: [
    ...settings.models,
    { id: 'two', contextWindow: 64000, maxTokens: 2048 },
    { id: 'reader', contextWindow: 32000, maxTokens: 1024, tools: false },
  ],
  routes: { primary: ['one', 'two'], review: ['two'], fast: ['reader'], summary: ['two', 'one'] },
}

describe('Tachyon', () => {
  it('uses explicit endpoints before the process and user settings, excluding project files', () => {
    const environment = createLaunchEnvironmentSnapshot([
      { source: 'project-env', values: { TACHYON_APIGEE_URL: 'https://project.example', TACHYON_CHAT_COMPLETION_BASE_URL: 'https://project.example' } },
      { source: 'user-env', values: { TACHYON_APIGEE_URL: 'https://user.example/token', TACHYON_CHAT_COMPLETION_BASE_URL: 'https://user.example/v1' } },
      { source: 'process', values: { TACHYON_CHAT_COMPLETION_BASE_URL: 'https://operator.example/v1' } },
    ])
    const options = Config({ usecaseId: settings.usecaseId, models: settings.models })
    expect(resolveConfig(options, environment)).toMatchObject({
      tokenURL: 'https://user.example/token', baseURL: 'https://operator.example/v1',
    })
    expect(resolveConfig(Config(settings), environment)).toMatchObject(settings)
    expect(() => resolveConfig(Config({ ...settings, baseURL: '' }), environment)).toThrow('HTTPS')
  })

  it('rejects either endpoint if only the project supplies it', () => {
    const environment = createLaunchEnvironmentSnapshot([
      { source: 'project-env', values: { TACHYON_APIGEE_URL: settings.tokenURL, TACHYON_CHAT_COMPLETION_BASE_URL: settings.baseURL } },
    ])
    const options = { usecaseId: settings.usecaseId, models: settings.models }
    expect(() => resolveConfig(Config({ ...options, tokenURL: settings.tokenURL }), environment)).toThrow('baseURL')
    expect(() => resolveConfig(Config({ ...options, baseURL: settings.baseURL }), environment)).toThrow('tokenURL')
  })

  it.each([false, true])('selects an isolated TLS pool only for a custom authority (%s)', async (custom) => {
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(grant()).mockResolvedValueOnce(answer())
    const certPath = custom ? fileURLToPath(new URL('../package.json', import.meta.url)) : ''
    const adapter = connect(send, Config({ ...settings, certPath }))
    await collect(adapter.stream(question))
    expect(send).toHaveBeenCalledTimes(2)
    const pool = send.mock.calls[0]?.[1]?.dispatcher
    expect(send.mock.calls[1]?.[1]?.dispatcher).toBe(pool)
    if (custom) expect(pool).toBeDefined()
    else expect(pool).toBeUndefined()
  })

  it('checks compaction against every summary fallback and leaves room for conversation input', () => {
    expect(() => new Routes(Config({ ...routing, summaryTokens: 2048 }))).not.toThrow()
    expect(() => new Routes(Config({ ...routing, summaryTokens: 2049 }))).toThrow('summary budget')
    expect(() => new Routes(Config({ ...settings, summaryTokens: 512,
      models: [{ id: 'tiny', contextWindow: 1536, maxTokens: 1024 }],
    }))).toThrow('summary budget')
  })

  it('uses configurable automatic, review and summary chains with a shared safe window', async () => {
    const routes = new Routes(Config(routing))
    expect(routes.candidates({ ...question, purpose: 'compaction' }).models.map(m => m.id)).toEqual(['two', 'one'])
    expect(routes.candidates({ ...question, purpose: 'title' }).models.map(m => m.id)).toEqual(['reader'])
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(grant()).mockImplementation(async () => answer())
    const adapter = connect(send, Config(routing))
    expect(await adapter.resolveModel('tachyon', 'auto')).toMatchObject({ context: { contextWindow: 32000 }, defaultMaxTokens: 1024 })
    expect((await adapter.listModels('tachyon')).map(m => m.id)).toContain('review')
    const review = await collect(adapter.stream({ ...question, model: 'review' }))
    expect(review.at(-1)).toMatchObject({ replayState: { response: { tier: 'review', model: 'two' } } })
    expect(send.mock.calls[1]?.[1]?.body).toContain('"model":"two"')
  })

  it('handles TAC006 before HTTP classification and cools the failed model for that tier', async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(grant())
      .mockResolvedValueOnce(new Response('TAC006', { status: 400 }))
      .mockImplementation(async () => answer())
    const adapter = connect(send, Config(routing))
    for (let i = 0; i < 2; i++) {
      const response = await collect(adapter.stream(question))
      expect(response.at(-1)).toMatchObject({ replayState: { response: { tier: 'primary', model: 'two' } } })
    }
    expect(send).toHaveBeenCalledTimes(4)
    expect(send.mock.calls[1]?.[1]?.body).toContain('"model":"one"')
    expect(send.mock.calls[3]?.[1]?.body).toContain('"model":"two"')
  })

  it('filters incompatible routes and rejects unknown or duplicated destinations during configuration', async () => {
    const send = vi.fn<typeof fetch>()
    const adapter = connect(send, Config(routing))
    await expect(collect(adapter.stream({ ...question, model: 'fast', tools: [
      { name: 'lookup', description: 'Look up', parameters: {} },
    ] }))).rejects.toMatchObject({ code: 'MODEL_UNSUPPORTED' })
    expect(send).not.toHaveBeenCalled()
    for (const invalid of [['invalid'], ['one', 'one'], []]) {
      expect(() => connect(send, Config({ ...routing, routes: { primary: invalid } }))).toThrow('approved models')
    }
  })

  it('does not switch after partial output, authentication failures, or a safety refusal', async () => {
    const partial = 'data: {"choices":[{"delta":{"content":"partial"}}]}\\n\\n'
    for (const response of [
      new Response('refused', { status: 424 }),
      new Response('denied', { status: 403 }),
      new Response(partial, { headers: { 'content-type': 'text/event-stream' } }),
    ]) {
      const send = vi.fn<typeof fetch>().mockResolvedValueOnce(grant()).mockResolvedValueOnce(response)
      await expect(collect(connect(send, Config(routing)).stream(question))).rejects.toThrow()
      expect(send).toHaveBeenCalledTimes(2)
    }
  })

  it('bounds fallback and keeps separate capacity for long work', async () => {
    const config = Config({ ...routing, maxAttempts: 1, maxConcurrent: 1 })
    const routes = new Routes(config)
    const release = routes.reserve('fast')
    expect(() => routes.reserve('primary')).toThrow('concurrency')
    routes.reserve('long')()
    release()
    routes.reserve('primary')()
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(grant()).mockResolvedValueOnce(new Response('', { status: 503 }))
    await expect(collect(connect(send, config).stream(question))).rejects.toMatchObject({ code: 'SERVER' })
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('shares grants across concurrent calls and keeps credentials on their intended origin', async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(grant())
      .mockImplementation(async () => answer())
    const adapter = connect(send)
    const results = await Promise.all([question, question].map(q => collect(adapter.stream(q))))
    expect(results[0]?.at(-1)).toMatchObject({ type: 'finish', reason: { kind: 'stop' } })
    expect(send).toHaveBeenCalledTimes(3)
    const [token, first] = send.mock.calls
    expect(token?.[0]).toBe(settings.tokenURL)
    expect(token?.[1]?.headers).toHaveProperty('user-agent')
    expect(token?.[1]?.headers).toHaveProperty('authorization', expect.stringMatching(/^Basic /u))
    expect(first?.[1]?.headers).toHaveProperty('user-agent')
    expect(first?.[0]).toBe(settings.baseURL + '/chat/completions')
    expect(first?.[1]).toMatchObject({ redirect: 'error', headers: {
      authorization: 'Bearer temporary', 'x-api-key': 'test-api-key', 'x-usecase-id': 'unit',
    } })
    expect(first?.[1]?.body).toContain('"model":"one"')
    expect(first?.[1]?.body).not.toContain('secret-for-test')
  })

  it('renews a rejected token once and stops at the second rejection', async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async url =>
      url === settings.tokenURL ? grant() : new Response('sensitive upstream detail', { status: 401 }))
    await expect(collect(connect(send).stream(question))).rejects.toMatchObject({
      code: 'AUTH', message: 'Tachyon rejected the request (HTTP 401).',
    })
    expect(send).toHaveBeenCalledTimes(4)
  })

  it('assembles fragmented tool calls, preserving argument JSON and disjoint cache counts', async () => {
    const packets = [
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'A', function: { name: 'lookup', arguments: '{' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '}' } }] }, finish_reason: 'tool_calls' }] },
      { choices: [], usage: { prompt_tokens: 4, completion_tokens: 3, prompt_tokens_details: { cached_tokens: 1 } } },
    ]
    const text = packets.map(value => 'data: ' + JSON.stringify(value) + '\n\n').join('') + 'data: [DONE]\n\n'
    const send = vi.fn<typeof fetch>().mockResolvedValueOnce(grant())
      .mockResolvedValueOnce(new Response(text, { headers: { 'content-type': 'text/event-stream' } }))
    const chunks = await collect(connect(send).stream({
      ...question, tools: [{ name: 'lookup', description: 'Look up', parameters: { type: 'object' } }],
    }))
    expect(chunks).toContainEqual({ type: 'block-end', index: 0, block: { type: 'tool-call', id: 'A', name: 'lookup', arguments: '{}' } })
    expect(chunks).toContainEqual({ type: 'usage', usage: { inputTokens: 3, outputTokens: 3, cacheReadTokens: 1, totalTokens: 7 } })
    expect(chunks.at(-1)).toMatchObject({ type: 'finish', reason: { kind: 'tool-calls' } })
  })

  it('rejects untrusted endpoint protocols and missing credentials before network activity', async () => {
    const send = vi.fn<typeof fetch>()
    expect(() => connect(send, Config({ ...settings, tokenURL: 'http://auth.example' }))).toThrow('HTTPS')
    vi.stubEnv('TACHYON_API_KEY', '')
    await expect(collect(connect(send).stream(question))).rejects.toMatchObject({ code: 'MISSING_CREDENTIAL' })
    expect(send).not.toHaveBeenCalled()
  })

  it('honors cancellation without dispatch', async () => {
    const send = vi.fn<typeof fetch>()
    const adapter = connect(send)
    await expect(collect(adapter.stream({ ...question, signal: AbortSignal.abort() }))).rejects.toMatchObject({ code: 'ABORTED' })
    expect(send).not.toHaveBeenCalled()
  })
})
