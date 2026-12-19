/** Chat completions text, usage and parallel tool calls. */
import { createParser } from 'eventsource-parser'
import { z } from 'zod'
import type { Response } from 'undici'
import { LlmError, ToolCallId } from '@orbit/llm'
import type { GenerateOptions, RequestMessage, StreamChunk } from '@orbit/llm'
import type { Model } from './config.ts'

const replay = z.object({
  response: z.object({ model: z.string() }),
  blocks: z.array(z.object({ id: z.string(), extra: z.record(z.string(), z.unknown()) }).nullable()),
})

function message(row: RequestMessage, model: string): object {
  const state = row.role === 'assistant' ? replay.safeParse(row.source.replayState).data : undefined
  const metadata = state?.response.model === model ? state.blocks : undefined
  const calls = []
  const text = []
  for (const [position, block] of row.content.entries()) {
    switch (block.type) {
      case 'text': text.push(block.text); break
      case 'reasoning':
      case 'tool-addition':
      case 'tool-removal':
        // Tools are always sent in full. Private reasoning never crosses model routes.
        break
      case 'tool-call': {
        const entry = metadata?.[position]
        calls.push({
          id: block.id, type: 'function', function: { name: block.name, arguments: block.arguments },
          ...(entry?.id === block.id ? { extra_content: entry.extra } : {}),
        })
        break
      }
      default:
        throw new LlmError('Tachyon requires a text or tool projection for this content.', 'UNSUPPORTED_CONTENT')
    }
  }
  const content = text.join('')
  if (row.role === 'tool') return { role: 'tool', tool_call_id: row.source.callId, content }
  if (calls.length) return { role: 'assistant', content: content || null, tool_calls: calls }
  return { role: row.role, content }
}

// These Claude families reject sampling parameters, including an explicit zero.
function acceptsTemperature(id: string): boolean {
  const version = /(opus|sonnet)[.-]?(\d{1,2})(?!\d)(?:[.-](\d{1,2})(?!\d))?/i.exec(id.slice(id.lastIndexOf('/') + 1))
  if (!version) return true
  const major = Number(version[2])
  return major < 5 && !(version[1]?.toLowerCase() === 'opus' && major === 4 && Number(version[3]) >= 7)
}

/**
 * Serialize a single attempt using the native output cap for its destination.
 * @param request - Orbit message history and current tools.
 * @param model - Validated physical model.
 * @returns Chat completions request payload.
 */
export function payload(request: GenerateOptions, model: Model): object {
  const messages = request.messages.map(row => message(row, model.id))
  if (request.system) messages.unshift({ role: 'system', content: request.system })
  const tools = request.tools?.map(({ name, description, parameters }) => ({
    type: 'function', function: { name, description, parameters },
  }))
  return {
    model: model.id, messages, stream: model.streaming,
    stream_options: model.streaming ? { include_usage: true } : undefined,
    [model.maxTokensField]: request.maxTokens ?? model.maxTokens,
    tools: tools?.length ? tools : undefined, temperature: acceptsTemperature(model.id) ? request.temperature : undefined, stop: request.stop,
  }
}

const natural = z.number().int().nonnegative()
const contentPart = z.union([z.string(), z.object({ type: z.string(), text: z.string().nullish() })])
const part = z.object({
  content: z.union([z.string(), z.array(contentPart).transform(items => items.map(item =>
    typeof item === 'string' ? item : item.type === 'text' ? item.text ?? '' : ''
  ).join(''))]).nullish(),
  refusal: z.string().nullish(),
  tool_calls: z.array(z.object({
    index: natural.optional(),
    id: z.string().min(1).optional(),
    extra_content: z.record(z.string(), z.unknown()).nullish(),
    function: z.object({ name: z.string().optional(), arguments: z.string().optional() }).optional(),
  })).nullish(),
})
const frame = z.object({
  choices: z.array(z.object({
    delta: part.nullish(), message: part.nullish(), finish_reason: z.string().nullish(),
  })).max(1),
  usage: z.object({
    prompt_tokens: natural, completion_tokens: natural,
    prompt_tokens_details: z.object({ cached_tokens: natural.optional() }).nullish(),
  }).nullish(),
})

function invalid(): LlmError {
  return new LlmError('Incomplete or invalid Tachyon completion.', 'MALFORMED_RESPONSE')
}

async function* frames(response: Response, limit: number): AsyncGenerator {
  if (!response.body) throw invalid()
  if (!response.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) {
    yield await response.json()
    return
  }
  const queue: string[] = []
  const parser = createParser({
    maxBufferSize: limit,
    onEvent: (event) => { queue.push(event.data) },
    onError: (error) => { if (error.type === 'max-buffer-size-exceeded') throw invalid() },
  })
  const decoder = new TextDecoder('utf-8', { fatal: true })
  for await (const bytes of response.body) {
    if (!(bytes instanceof Uint8Array)) throw invalid()
    parser.feed(decoder.decode(bytes, { stream: true }))
    for (const data of queue) {
      if (data === '[DONE]') return
      if (data.length > limit) throw invalid()
      yield JSON.parse(data)
    }
    queue.length = 0
  }
}

/**
 * Keep tool calls pending until all arguments and the terminal finish have been validated.
 * @param response - Successful gateway response.
 * @param limit - In-memory SSE event limit.
 * @returns Raw Orbit stream chunks in provider order.
 */
export async function* decode(response: Response, limit: number): AsyncGenerator<StreamChunk> {
  let text = ''
  let finish: string | undefined
  let usage: z.infer<typeof frame>['usage']
  const tools = new Map<number, { id: string; name: string; args: string; extra?: Record<string, unknown> }>()
  for await (const raw of frames(response, limit)) {
    const result = frame.safeParse(raw)
    if (!result.success) throw invalid()
    usage = result.data.usage ?? usage
    const choice = result.data.choices[0]
    if (!choice) continue
    if (finish) throw invalid()
    const delta = choice.delta ?? choice.message
    if (delta?.refusal || choice.finish_reason === 'content_filter') {
      throw new LlmError('Tachyon refused this completion.', 'CONTENT_REFUSED')
    }
    if (delta?.content) {
      if (!text) yield { type: 'block-start', index: 0, blockType: 'text' }
      text += delta.content
      yield { type: 'text-delta', index: 0, text: delta.content }
    }
    for (const [i, call] of (delta?.tool_calls ?? []).entries()) {
      const index = call.index ?? i
      const item = tools.get(index) ?? { id: '', name: '', args: '' }
      if (item.id && call.id && item.id !== call.id) throw invalid()
      item.id = call.id ?? item.id
      item.name += call.function?.name ?? ''
      item.args += call.function?.arguments ?? ''
      if (call.extra_content) item.extra = { ...item.extra, ...call.extra_content }
      tools.set(index, item)
    }
    finish = choice.finish_reason ?? undefined
  }
  if (!finish || !['length', 'stop', 'tool_calls'].includes(finish)) throw invalid()
  if (finish === 'stop' && tools.size) finish = 'tool_calls'
  if ((finish === 'tool_calls') !== (tools.size > 0)) throw invalid()
  if (!text && !tools.size) throw new LlmError('Tachyon returned no content.', 'EMPTY_RESPONSE')
  if (text) yield { type: 'block-end', index: 0, block: { type: 'text', text } }
  let index = text ? 1 : 0
  const blocks: unknown[] = text ? [null] : []
  const seen = new Set<string>()
  for (const call of tools.values()) {
    if (!call.name || !call.id || seen.has(call.id)) throw invalid()
    seen.add(call.id)
    blocks.push(call.extra ? { id: call.id, extra: call.extra } : null)
    let parsed: unknown
    try {
      parsed = JSON.parse(call.args)
    } catch {
      throw new LlmError('Tachyon returned incomplete tool arguments.', 'INVALID_TOOL_ARGUMENTS')
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalid()
    const id = ToolCallId(call.id)
    yield { type: 'block-start', index, blockType: 'tool-call' }
    yield { type: 'tool-call-delta', index, id, name: call.name, argumentsDelta: call.args }
    yield { type: 'block-end', index, block: { type: 'tool-call', id, name: call.name, arguments: call.args } }
    index++
  }
  if (usage) {
    const cached = usage.prompt_tokens_details?.cached_tokens ?? 0
    if (cached > usage.prompt_tokens) throw invalid()
    yield { type: 'usage', usage: {
      inputTokens: usage.prompt_tokens - cached, cacheReadTokens: cached, outputTokens: usage.completion_tokens,
      totalTokens: usage.prompt_tokens + usage.completion_tokens,
    } }
  }
  if (finish === 'length') yield { type: 'finish', reason: { kind: 'max-tokens' } }
  else yield {
    type: 'finish', reason: { kind: tools.size ? 'tool-calls' : 'stop' },
    ...(blocks.some(Boolean) ? { replayState: { response: null, blocks } } : {}),
  }
}
