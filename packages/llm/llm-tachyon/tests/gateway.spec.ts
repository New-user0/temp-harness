/** Wire tests for application credentials and normalized Orbit streaming. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Response } from 'undici'
import type { fetch } from 'undici'
import { Config, TachyonAdapter } from '../src/index.ts'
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
function connect(transport: typeof fetch, config = Config(settings)): TachyonAdapter {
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

describe('Tachyon', () => {
  it('shares grants across concurrent calls and keeps credentials on their intended origin', async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(grant())
      .mockImplementation(async () => answer())
    const adapter = connect(send)
    const results = await Promise.all([question, question].map(q => collect(adapter.stream(q))))
    expect(results[0]?.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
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
    expect(chunks.at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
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
