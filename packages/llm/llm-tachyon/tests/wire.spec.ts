/** Keyless Chat Completions wire cases using the gateway's Response implementation. */
import { AttachmentId } from '@orbit/attachment'
import { createAssistantMessage, createDeveloperMessage, createToolResultMessage, ToolCallId } from '@orbit/llm'
import { Response } from 'undici'
import { expect, it, vi } from 'vitest'
import { Config } from '../src/config.ts'
import { decode, payload } from '../src/wire.ts'
import { collect } from './chunks.ts'

const model = Config({
  usecaseId: 'test', models: [{ id: 'one', contextWindow: 512, maxTokens: 128, maxTokensField: 'max_tokens', streaming: false }],
}).models[0]!

const question = { provider: 'tachyon', model: model.id }

it('serializes calls and results with their identities and omits private reasoning and tool update blocks', () => {
  const id = ToolCallId('lookup-1')
  const call = { type: 'tool-call', id, name: 'lookup', arguments: '{}' } as const
  const body = payload({
    ...question, system: 'Be concise.', maxTokens: 50,
    messages: [
      createDeveloperMessage({ source: { kind: 'tool-registry' }, content: [
        { type: 'tool-addition', toolName: 'lookup' }, { type: 'tool-removal', toolName: 'other' },
      ] }),
      createAssistantMessage({ source: question, content: [{ type: 'reasoning', text: 'private' }, call] }),
      createToolResultMessage({ callId: id, isError: false, content: [{ type: 'text', text: 'found' }] }),
      createAssistantMessage({ source: question, content: [
        { type: 'text', text: 'Check again.' }, { ...call, id: ToolCallId('lookup-2') },
      ] }),
    ],
  }, model)
  expect(body).toMatchObject({
    stream: false, max_tokens: 50, stream_options: undefined,
    messages: [
      { role: 'system', content: 'Be concise.' },
      { role: 'developer', content: '' },
      { role: 'assistant', content: null, tool_calls: [{ id, function: { name: 'lookup', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: id, content: 'found' },
      { role: 'assistant', content: 'Check again.', tool_calls: [{ id: 'lookup-2' }] },
    ],
  })
  expect(JSON.stringify(body)).not.toContain('private')
})

it('rejects a raw file until the host projects it to a text handle', () => {
  const attachment = { name: 'notes.txt', bytes: 1, attachmentId: AttachmentId('a'.repeat(64)) }
  expect(() => payload({ ...question, messages: [{ role: 'user', content: [{ type: 'file', attachment }] }] }, model))
    .toThrow(expect.objectContaining({ code: 'UNSUPPORTED_CONTENT' }))
})

const sse = (data: string) => new Response(data, { headers: { 'content-type': 'text/event-stream' } })
const event = (data: object) => 'data: ' + JSON.stringify(data) + '\n\n'
const call = { id: 'A', function: { name: 'lookup', arguments: '{}' } }

it('streams text, records usage without cache details and reports an output cap', async () => {
  const response = sse('field: ignored\n' + event({ choices: [{ delta: { content: 'one' } }] })
    + event({ choices: [{ delta: { content: ' two' }, finish_reason: 'length' }] })
    + event({ choices: [], usage: { prompt_tokens: 4, completion_tokens: 2 } }))
  const chunks = await collect(decode(response, 1024))
  expect(chunks.slice(-3)).toEqual([
    { type: 'block-end', index: 0, block: { type: 'text', text: 'one two' } },
    { type: 'usage', usage: { inputTokens: 4, outputTokens: 2, cacheReadTokens: 0, totalTokens: 6 } },
    { type: 'finish', reason: { kind: 'max-tokens' } },
  ])
})

it('keeps parallel JSON tool calls after accompanying text in response order', async () => {
  const response = Response.json({ choices: [{
    message: { content: 'Checking', tool_calls: [call, { ...call, id: 'B' }] }, finish_reason: 'tool_calls',
  }] })
  const chunks = await collect(decode(response, 1024))
  expect(chunks.filter(chunk => chunk.type === 'block-end')).toMatchObject([
    { index: 0, block: { type: 'text', text: 'Checking' } },
    { index: 1, block: { id: 'A' } },
    { index: 2, block: { id: 'B' } },
  ])
})

it.each([
  ['absent body', () => new Response(null)],
  ['invalid frame', () => Response.json({ choices: 'invalid' })],
  ['oversized complete event', () => sse(event({ choices: [{ delta: { content: 'a'.repeat(2048) } }] }))],
  ['oversized pending event', () => sse('data: ' + 'a'.repeat(2048))],
  ['content after finish', () => sse(event({ choices: [{ finish_reason: 'stop' }] }) + event({ choices: [{ delta: { content: 'late' } }] }))],
  ['calls without a tool finish', () => Response.json({ choices: [{ message: { tool_calls: [call] }, finish_reason: 'stop' }] })],
  ['duplicate call IDs', () => Response.json({ choices: [{ message: { tool_calls: [call, call] }, finish_reason: 'tool_calls' }] })],
  ['conflicting call fragments', () => sse(event({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'A', function: { name: 'lookup' } }] } }] })
    + event({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'B', function: { arguments: '{}' } }] } }] }))],
  ['non-object arguments', () => Response.json({ choices: [{
    message: { tool_calls: [{ id: 'A', function: { name: 'lookup', arguments: '[]' } }] }, finish_reason: 'tool_calls',
  }] })],
  ['impossible cache count', () => Response.json({
    choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 1, completion_tokens: 1, prompt_tokens_details: { cached_tokens: 2 } },
  })],
] as const)('rejects %s', async (_name, response) => {
  await expect(collect(decode(response(), 1024))).rejects.toMatchObject({ code: 'MALFORMED_RESPONSE' })
})

it('requires a byte stream before decoding SSE text', async () => {
  const response = sse(event({ choices: [{ delta: { content: 'data' }, finish_reason: 'stop' }] }))
  const textStream = response.textStream()
  vi.spyOn(response, 'body', 'get').mockReturnValue(textStream)
  await expect(collect(decode(response, 1024))).rejects.toMatchObject({ code: 'MALFORMED_RESPONSE' })
})

it.each([
  [{ message: { refusal: 'policy' }, finish_reason: 'stop' }, 'CONTENT_REFUSED'],
  [{ finish_reason: 'content_filter' }, 'CONTENT_REFUSED'],
  [{ message: {}, finish_reason: 'stop' }, 'EMPTY_RESPONSE'],
  [{ message: { tool_calls: [{ id: 'A', function: { name: 'lookup', arguments: '{' } }] }, finish_reason: 'tool_calls' }, 'INVALID_TOOL_ARGUMENTS'],
] as const)('classifies rejected or incomplete responses', async (choice, code) => {
  await expect(collect(decode(Response.json({ choices: [choice] }), 1024))).rejects.toMatchObject({ code })
})
