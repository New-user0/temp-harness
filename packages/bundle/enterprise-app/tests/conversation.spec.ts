/** Exercise the worker through its private IPC lifecycle and Cordis events. */
import { Context } from '@orbit/cordis'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { apply } from '../src/index.ts'

const channel = await vi.hoisted(async () => {
  const { EventEmitter } = await import('node:events')
  return Object.assign(new EventEmitter(), {
    env: { ...process.env },
    connected: true,
    send: vi.fn<(frame: unknown) => boolean>(() => true),
  })
})

vi.mock('node:process', async original => ({
  ...await original<typeof import('node:process')>(),
  default: channel,
}))

const id = 'f707545a-c743-4b4c-980a-fa11012fb161'
const other = 'efd0f6db-90fc-440b-8ad1-8602a8546ec3'
const child = 'a8c4e921-deb2-4eed-ac43-8dd566592cc8'
const absent = 'df042820-c41f-477f-b818-e041e12d9457'
const evidence = { source: 'github', title: 'Build', url: 'https://example.org/build' }
const selection = { provider: 'mock', model: 'test' }
const text = (value: string) => ({ type: 'text', text: value })
const assistant = (...content: object[]) => ({ type: 'assistant/message', data: { message: { content } } })
const message = (frame: object) => channel.emit('message', frame)

beforeEach(() => {
  channel.connected = true
  channel.env.ORBIT_ENTERPRISE_USER_KEY = 'f'.repeat(64)
  channel.send.mockClear()
})

afterEach(() => { channel.removeAllListeners() })

async function worker(options: { load?: () => Promise<void>; events?: object[]; cached?: boolean } = {}) {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  const exit = vi.fn()
  ctx.provide('appExit', exit)
  if (options.load) ctx.provide('loader', { await: options.load })
  const close = vi.fn(async () => {})
  const flush = vi.fn(async () => {})
  const rows = [
    { header: { id, createdAt: 1 } }, { header: { id: other, createdAt: 2 } },
    { header: { id: 'internal', createdAt: 3 } },
    { header: { id: child, createdAt: 4, origin: { parentId: id } } },
  ]
  const stat = vi.fn(async (key: string) => rows.find(row => row.header.id === key))
  const read = vi.fn(async () => ({ events: options.events ?? [] }))
  const list = vi.fn(async () => rows)
  ctx.provide('sessionPersistence', { list, stat, open: async () => ({ read, close }), flush })
  ctx.provide('agentDefaultModel', { currentSelection: () => selection })
  const save = vi.fn(async () => {})
  ctx.provide('sessions', { flush: save })
  const agent = {
    ctx, id, session: { id },
    whenIdle: vi.fn(async (): Promise<void> => {}),
    followup: vi.fn<(request: object) => void>(),
    cancel: vi.fn(),
  }
  const mount = async ({ setup }: { setup: (scope: Context) => void }) => {
    setup(ctx)
    return { agent }
  }
  const create = vi.fn(mount)
  const resume = vi.fn(mount)
  ctx.provide('agents', { create, resume, get: () => options.cached ? agent : undefined })
  const fiber = await ctx.plugin({ apply })
  return { ctx, fiber, exit, agent, save, flush, create, resume, read, close }
}

it('requires a broker-issued identity and an application lifecycle', async () => {
  const ctx = new Context()
  try {
    delete channel.env.ORBIT_ENTERPRISE_USER_KEY
    expect(() => { apply(ctx) }).toThrow('portal broker')
    channel.env.ORBIT_ENTERPRISE_USER_KEY = 'user'
    expect(() => { apply(ctx) }).toThrow('portal broker')
    channel.env.ORBIT_ENTERPRISE_USER_KEY = '2'.repeat(64)
    expect(() => { apply(ctx) }).toThrow('lifecycle')
  } finally {
    await ctx.fiber.dispose()
  }
})

it('signals readiness after loading, then detaches IPC and flushes on shutdown', async () => {
  const load = Promise.withResolvers<undefined>()
  const { fiber, exit, flush } = await worker({ load: () => load.promise })
  expect(channel.send).not.toHaveBeenCalled()
  load.resolve(undefined)
  await vi.waitFor(() => { expect(channel.send).toHaveBeenCalledWith('ready') })
  channel.emit('disconnect')
  expect(exit).toHaveBeenCalledWith(0)
  await fiber.dispose()
  expect(flush).toHaveBeenCalledOnce()
  expect(channel.listenerCount('message')).toBe(0)
})

it('requests failure exit when plugin startup rejects', async () => {
  const { exit } = await worker({ load: () => Promise.reject(new Error('failed startup')) })
  await vi.waitFor(() => { expect(exit).toHaveBeenCalledWith(1) })
  expect(channel.send).not.toHaveBeenCalled()
})

it('rejects unknown requests, and sends nothing on a disconnected channel', async () => {
  await worker()
  message({ type: 'send', text: '   ' })
  expect(channel.send).toHaveBeenCalledWith({ type: 'error', code: 'INVALID_REQUEST' })
  channel.connected = false
  message({ type: 'unexpected' })
  expect(channel.send).toHaveBeenCalledOnce()
})

it('lists only top-level UUID sessions in most recent order and refuses overlapping work', async () => {
  await worker()
  message({ type: 'list' })
  message({ type: 'open', id })
  expect(channel.send).toHaveBeenCalledWith({ type: 'error', code: 'BUSY' })
  await vi.waitFor(() => {
    expect(channel.send).toHaveBeenCalledWith({
      type: 'sessions', items: [{ id: other, createdAt: 2 }, { id, createdAt: 1 }],
    })
  })
})

it.each([{ kind: 'absent', id: absent }, { kind: 'child', id: child }])('keeps $kind sessions inaccessible', async (row) => {
  const { read } = await worker()
  message({ type: 'open', id: row.id })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenCalledWith({ type: 'error', code: 'NOT_FOUND' }) })
  expect(read).not.toHaveBeenCalled()
})

it('attaches only matching successful investigation citations and resets evidence at the next question', async () => {
  const calls = ['success', 'failure', 'spill', 'invalid'].map(key => ({ type: 'tool-call', id: key, name: 'investigate' }))
  const result = (toolCallId: string, body: string, isError = false) => ({
    type: 'tool/result', data: { message: { toolCallId, content: [text(body)], isError } },
  })
  const payload = JSON.stringify([{ evidence: [{ ...evidence, excerpt: 'hidden' }] }])
  const user = { type: 'user/message', data: { content: [text('Check')] } }
  const { close } = await worker({ events: [
    user, assistant(...calls, { type: 'tool-call', name: 'other', id: 'other' }),
    result('success', payload), result('failure', payload, true), result('spill', 'saved elsewhere'),
    result('invalid', '{}'), result('other', payload), assistant(text('Ready')), user, assistant(text('Next')),
  ] })
  message({ type: 'open', id })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenCalledWith({
    type: 'history', id, messages: [
      { role: 'user', text: 'Check' }, { role: 'assistant', text: 'Ready', evidence: [evidence] },
      { role: 'user', text: 'Check' }, { role: 'assistant', text: 'Next' },
    ],
  }) })
  expect(close).toHaveBeenCalledOnce()
})

it('closes failed history reads and hides internal diagnostics', async () => {
  const { read, close } = await worker()
  read.mockRejectedValueOnce(new Error('private storage detail'))
  message({ type: 'open', id })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenCalledWith({ type: 'error', code: 'SESSION_FAILED' }) })
  expect(close).toHaveBeenCalledOnce()
})

it('streams only the selected agent, publishes the final answer after saving, and releases subscriptions', async () => {
  const { ctx, agent, resume, save } = await worker()
  const progress = { sessionId: id, source: 'github', status: 'searching' }
  const event = (name: string, value: object) => { ctx.events.emit(name, value) }
  const delta = { type: 'chunk', chunk: { type: 'text-delta', text: 'Live' } }
  agent.followup.mockImplementation(() => {
    event('domain/progress', { ...progress, sessionId: other })
    event('domain/evidence', { sessionId: other, evidence })
    event('domain/progress', progress)
    event('domain/evidence', { sessionId: id, evidence })
    event('agent/assistant-stream', { agent: { id: other }, frame: delta })
    for (const frame of [{ type: 'start' }, delta, { type: 'end' }]) event('agent/assistant-stream', { agent, frame })
    ctx.events.emit('session/event', agent.session, assistant(text('Final')))
    ctx.events.emit('session/event', { id: other }, assistant(text('Foreign')))
    ctx.events.emit('session/event', agent.session, { type: 'turn/end', data: { reason: { kind: 'stop' } } })
  })
  message({ type: 'send', id, text: '  Hello  ' })
  await vi.waitFor(() => { expect(save).toHaveBeenCalledWith(agent.session) })
  expect(resume).toHaveBeenCalledWith(expect.objectContaining({ resumeSessionId: id, agentOptions: selection }))
  expect(agent.followup).toHaveBeenCalledWith(expect.objectContaining({ content: [text('Hello')] }))
  event('domain/progress', progress)
  expect(channel.send.mock.calls.flat()).toEqual([
    { type: 'start', id }, { type: 'progress', text: 'github · searching' }, { type: 'evidence', items: [evidence] },
    { type: 'delta', text: 'Live' }, { type: 'done', id, text: 'Final' },
  ])
})

it('allocates a new session and reports a missing reply', async () => {
  const { create } = await worker()
  message({ type: 'send', text: 'Hello' })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenLastCalledWith({ type: 'error', code: 'EMPTY_RESPONSE' }) })
  expect(create).toHaveBeenCalledOnce()
  expect(channel.send.mock.calls[0]?.[0]).toMatchObject({ type: 'start' })
})

it('reports the agent error code without resuming an already active agent', async () => {
  const { agent, resume, ctx } = await worker({ cached: true })
  agent.followup.mockImplementation(() => {
    ctx.events.emit('session/event', agent.session, { type: 'turn/end', data: { reason: { kind: 'error', error: { code: 'LIMIT' } } } })
  })
  message({ type: 'send', id, text: 'Hello' })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenLastCalledWith({ type: 'error', code: 'LIMIT' }) })
  expect(resume).not.toHaveBeenCalled()
})

it('cancels before admission without submitting a follow-up', async () => {
  const { agent } = await worker()
  message({ type: 'send', text: 'Hello' })
  message({ type: 'cancel' })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenCalledWith({ type: 'error', code: 'CANCELLED' }) })
  expect(agent.followup).not.toHaveBeenCalled()
})

it('cancels an admitted turn and waits for persistence', async () => {
  const { agent, save } = await worker()
  agent.followup.mockImplementation(() => { message({ type: 'cancel' }) })
  message({ type: 'send', text: 'Hello' })
  await vi.waitFor(() => { expect(channel.send).toHaveBeenLastCalledWith({ type: 'error', code: 'CANCELLED' }) })
  expect(agent.cancel).toHaveBeenCalledWith({ kind: 'user' })
  expect(save).toHaveBeenCalledWith(agent.session)
})
