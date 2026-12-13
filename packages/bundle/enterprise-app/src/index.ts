/** Employee-scoped assistant operations for the enterprise profile's private IPC connection. */
import { OrbitError } from '@orbit/error'
import { randomUUID } from 'node:crypto'
import process from 'node:process'
import type { Context } from '@orbit/cordis'
import type {} from '@orbit/cmdline'
import type {} from '@orbit/cordis-plugin-loader'
import type {} from '@orbit/agent-default-model'
import type {} from '@orbit/domain-orchestrator'
import type {} from '@orbit/session-persistence'
import type {} from '@orbit/session-store'
import { installModelSelection, type Agent } from '@orbit/agent'
import { brandString } from '@orbit/brand'
import type { SessionId } from '@orbit/session'
import { createUserMessage } from '@orbit/llm'
import { extractTextContent } from '@orbit/llm/message'
import { passageSchema, sources } from '@orbit/domain-orchestrator/sources'
import { z } from 'zod'

export const name = 'enterprise-session'
export const inject = ['agentDefaultModel', 'agents', 'sessionPersistence', 'sessions', 'cmdlineArgs']

const id = z.uuid().transform(value => brandString<SessionId>(value))
const request = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('list') }),
  z.strictObject({ type: z.literal('open'), id }),
  z.strictObject({ type: z.literal('send'), id: id.optional(), text: z.string().trim().min(1).max(64000) }),
  z.strictObject({ type: z.literal('cancel') }),
])

function send(frame: object | string): void {
  if (process.connected) process.send?.(frame)
}

const citation = passageSchema.omit({ excerpt: true }).extend({ source: z.enum(sources) })
type Citation = z.infer<typeof citation>
const findings = z.array(z.object({ evidence: z.array(citation) }))

function citations(text: string): Citation[] {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // A saved large result can contain a spill locator instead of inline findings.
    return []
  }
  const parsed = findings.safeParse(value)
  return parsed.success ? parsed.data.flatMap(row => row.evidence) : []
}

async function history(ctx: Context, sessionId: SessionId) {
  const handle = await ctx.sessionPersistence.open(sessionId, 'read')
  try {
    const { events } = await handle.read()
    const messages: { role: 'user' | 'assistant'; text: string; evidence?: Citation[] }[] = []
    const investigations = new Set<string>()
    let evidence: Citation[] = []
    for (const event of events) {
      if (event.type === 'user/message') {
        evidence = []
        investigations.clear()
        messages.push({ role: 'user', text: extractTextContent(event.data.content) })
      } else if (event.type === 'assistant/message') {
        const text = extractTextContent(event.data.message.content)
        for (const block of event.data.message.content) {
          if (block.type === 'tool-call' && block.name === 'investigate') investigations.add(block.id)
        }
        if (text) messages.push({ role: 'assistant', text, ...evidence.length && { evidence: [...evidence] } })
      } else if (event.type === 'tool/result' && investigations.delete(event.data.message.toolCallId)
        && !event.data.message.isError) {
        evidence.push(...citations(extractTextContent(event.data.message.content)))
      }
    }
    return messages
  } finally {
    await handle.close()
  }
}

class Conversation {
  private current: Agent | undefined
  private cancelled = false
  private running: Promise<void> | undefined

  constructor(private readonly ctx: Context) {}

  receive = (raw: unknown): void => {
    const parsed = request.safeParse(raw)
    if (!parsed.success) {
      send({ type: 'error', code: 'INVALID_REQUEST' })
      return
    }
    if (parsed.data.type === 'cancel') {
      this.cancel()
      return
    }
    if (this.running) {
      send({ type: 'error', code: 'BUSY' })
      return
    }
    this.cancelled = false
    this.running = this.dispatch(parsed.data).catch(() => {
      send({ type: 'error', code: 'SESSION_FAILED' })
    }).finally(() => {
      this.current = undefined
      this.running = undefined
    })
  }

  private isCancelled(): boolean {
    return this.cancelled
  }

  private cancel(): void {
    this.cancelled = true
    this.current?.cancel({ kind: 'user' })
  }

  async dispose(): Promise<void> {
    process.off('message', this.receive)
    this.cancel()
    await this.running
    await this.ctx.sessionPersistence.flush()
  }

  private async dispatch(input: Exclude<z.output<typeof request>, { type: 'cancel' }>): Promise<void> {
    const ctx = this.ctx
    if (input.type === 'list') {
      const rows = await ctx.sessionPersistence.list()
      const items = rows.filter(row => !row.header.origin && id.safeParse(row.header.id).success)
        .map(({ header }) => ({ id: header.id, createdAt: header.createdAt }))
        .sort((a, b) => b.createdAt - a.createdAt)
      send({ type: 'sessions', items })
      return
    }
    if (input.id) {
      const row = await ctx.sessionPersistence.stat(input.id)
      if (!row || row.header.origin) {
        send({ type: 'error', code: 'NOT_FOUND' })
        return
      }
    }
    if (input.type === 'open') {
      send({ type: 'history', id: input.id, messages: await history(ctx, input.id) })
      return
    }
    const sessionId = input.id ?? brandString<SessionId>(randomUUID())
    const agentOptions = ctx.agentDefaultModel.currentSelection()
    const setup = (scope: Context): void => { installModelSelection(scope) }
    const agent = ctx.agents.get(sessionId) ?? (input.id
      ? await ctx.agents.resume({ resumeSessionId: sessionId, agentOptions, setup })
      : await ctx.agents.create({ sessionId, agentOptions, setup })).agent
    await agent.whenIdle()
    if (this.isCancelled()) {
      send({ type: 'error', code: 'CANCELLED' })
      return
    }
    this.current = agent
    send({ type: 'start', id: sessionId })
    let text = ''
    let failure: string | undefined
    const stop = agent.ctx.on('session/event', (session, event) => {
      if (session !== agent.session) return
      if (event.type === 'assistant/message') text = extractTextContent(event.data.message.content)
      if (event.type === 'turn/end' && event.data.reason.kind === 'error') failure = event.data.reason.error.code
    })
    const items: Citation[] = []
    const stopProgress = ctx.on('domain/progress', (event) => {
      if (event.sessionId === agent.id) send({ type: 'progress', text: event.source + ' · ' + event.status })
    })
    const stopEvidence = ctx.on('domain/evidence', (event) => {
      if (event.sessionId !== agent.id) return
      items.push(event.evidence)
      send({ type: 'evidence', items })
    })
    const stopStream = ctx.on('agent/assistant-stream', ({ agent: subject, frame }) => {
      if (agent === subject && frame.type !== 'start' && frame.type !== 'end' && frame.chunk.type === 'text-delta') {
        send({ type: 'delta', text: frame.chunk.text })
      }
    })
    try {
      agent.followup(createUserMessage({ content: [{ type: 'text', text: input.text }], source: { kind: 'user' } }))
      await agent.whenIdle()
      await ctx.sessions.flush(agent.session)
      if (this.isCancelled()) {
        send({ type: 'error', code: 'CANCELLED' })
        return
      }
      if (failure || !text) {
        send({ type: 'error', code: failure ?? 'EMPTY_RESPONSE' })
        return
      }
      send({ type: 'done', id: sessionId, text })
    } finally {
      stopProgress()
      stopEvidence()
      stopStream()
      stop()
    }
  }
}

/**
 * Attach a verified employee's message channel to a private agent registry.
 * @param ctx - Worker context with a single employee's session provider.
 */
export function apply(ctx: Context): void {
  if (!process.send || !/^[a-f0-9]{64}$/u.test(process.env.ORBIT_ENTERPRISE_USER_KEY ?? '')) {
    throw new OrbitError('The enterprise session profile requires the portal broker', 'PORTAL_BROKER_REQUIRED')
  }
  const exit = ctx.get('appExit')
  if (!exit) throw new OrbitError('Missing application lifecycle', 'PORTAL_LIFECYCLE')
  const convo = new Conversation(ctx)
  const close = (): void => { exit(0) }
  ctx.effect(() => {
    process.on('message', convo.receive)
    process.once('disconnect', close)
    return async () => {
      process.off('disconnect', close)
      await convo.dispose()
    }
  })
  void ctx.get('loader')?.await().then(() => { send('ready') }, () => { exit(1) })
}
