import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context, LoggerLevel } from '@orbit/cordis'
import HostedLlmApiExtensionRegistry from '../src/index.ts'

declare module '@orbit/hosted-llm-api-extensions/types' {
  interface HostedLlmApiExtensionMap {
    test_alpha: { readonly value: string }
    test_beta: readonly number[]
  }

  interface HostedLlmApiHeaderMap {
    'x-orbit-harness-test-alpha': string
    'x-orbit-harness-test-beta': 'beta'
    'x-orbit-harness-test-gamma': string
  }
}

const contexts: Context[] = []
const endpoint = { hostname: 'unconfigured.invalid', signal: new AbortController().signal }

afterEach(async () => {
  await Promise.all(contexts.splice(0).map(ctx => ctx.fiber.dispose()))
})

async function harness(): Promise<Context> {
  const ctx = new Context()
  contexts.push(ctx)
  await ctx.plugin(HostedLlmApiExtensionRegistry)
  return ctx
}

describe('HostedLlmApiExtensionRegistry', () => {
  it('prepares detached fields and accepts every provider exactly once', async () => {
    const ctx = await harness()
    const first = vi.fn()
    const second = vi.fn()
    const mutable = { value: 'original' }
    ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => ({
        value: mutable,
        accept: first,
      }),
    })
    ctx.hostedLlmApiExtensions.register('test_beta', {
      prepare: async request => ({
        value: [request.body.messages === undefined ? 0 : 1],
        accept: async () => { second() },
      }),
    })

    const prepared = await ctx.hostedLlmApiExtensions.prepare({ body: { messages: [] }, ...endpoint, sessionId: 's' })
    mutable.value = 'changed'
    expect(prepared.fields).toEqual({ test_alpha: { value: 'original' }, test_beta: [1] })
    expect(Object.isFrozen(prepared.fields)).toBe(true)
    expect(Object.isFrozen(prepared.fields.test_alpha)).toBe(true)

    await Promise.all([prepared.accept(), prepared.accept()])
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('preserves the prepared result as an acceptance method receiver', async () => {
    const ctx = await harness()
    const result = {
      value: { value: 'receiver' },
      accepted: 0,
      accept(): void {
        this.accepted += 1
      },
    }
    ctx.hostedLlmApiExtensions.register('test_alpha', { prepare: () => result })

    const prepared = await ctx.hostedLlmApiExtensions.prepare({ body: {}, ...endpoint })
    await prepared.accept()
    expect(result.accepted).toBe(1)
  })

  it('rejects duplicate fields and releases ownership with the registering fiber', async () => {
    const ctx = await harness()
    const owner = ctx.extend()
    const dispose = owner.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => ({ value: { value: 'one' } }),
    })
    expect(() => ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => ({ value: { value: 'two' } }),
    })).toThrow(/already registered/)

    await dispose()
    ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => ({ value: { value: 'replacement' } }),
    })
    await expect(ctx.hostedLlmApiExtensions.prepare({ body: {}, ...endpoint }))
      .resolves.toMatchObject({ fields: { test_alpha: { value: 'replacement' } } })
  })

  it('settles every acceptance callback before reporting one or several failures', async () => {
    const ctx = await harness()
    const later = vi.fn()
    ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => ({
        value: { value: 'x' },
        accept: () => { throw new Error('alpha failed') },
      }),
    })
    ctx.hostedLlmApiExtensions.register('test_beta', {
      prepare: () => ({
        value: [2],
        accept: () => { later(); throw new Error('beta failed') },
      }),
    })
    const prepared = await ctx.hostedLlmApiExtensions.prepare({ body: {}, ...endpoint })
    await expect(prepared.accept()).rejects.toMatchObject({
      errors: [expect.objectContaining({ message: 'alpha failed' }), expect.objectContaining({ message: 'beta failed' })],
    })
    expect(later).toHaveBeenCalledOnce()
  })

  it('reports a single acceptance failure verbatim and omits an undefined contribution', async () => {
    const ctx = await harness()
    const failure = new Error('single failure')
    ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => ({ value: { value: 'x' }, accept: () => { throw failure } }),
    })
    ctx.hostedLlmApiExtensions.register('test_beta', { prepare: () => undefined })
    const prepared = await ctx.hostedLlmApiExtensions.prepare({ body: {}, ...endpoint })
    expect(prepared.fields).toEqual({ test_alpha: { value: 'x' } })
    await expect(prepared.accept()).rejects.toBe(failure)
  })

  it('rejects invalid field names and omits a failing field, warning once', async () => {
    const ctx = await harness()
    const warnings: unknown[][] = []
    ctx.logger.exporter({ levels: { default: LoggerLevel.WARN }, export: (message) => { if (message.type === 'warn') warnings.push(message.args) } })
    expect(() => ctx.hostedLlmApiExtensions.register('' as 'test_alpha', {
      prepare: () => ({ value: { value: 'x' } }),
    })).toThrow(/non-blank trimmed/)
    const failure = new Error('prepare failed')
    const accept = vi.fn()
    ctx.hostedLlmApiExtensions.register('test_alpha', { prepare: () => { throw failure } })
    ctx.hostedLlmApiExtensions.register('test_beta', { prepare: () => ({ value: [1], accept }) })
    for (let request = 0; request < 2; request++) {
      const prepared = await ctx.hostedLlmApiExtensions.prepare({ body: {}, ...endpoint })
      expect(prepared.fields).toEqual({ test_beta: [1] })
      await prepared.accept()
    }
    expect(accept).toHaveBeenCalledTimes(2)
    expect(warnings).toEqual([[
      'hosted-llm-api-extensions: omitting field "test_alpha" from this request because its preparation failed: %o',
      failure,
    ]])
  })

  it('stops waiting for a provider that ignores request cancellation', async () => {
    const ctx = await harness()
    const controller = new AbortController()
    const started = Promise.withResolvers<undefined>()
    ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: () => {
        started.resolve(undefined)
        return new Promise(() => {})
      },
    })

    const pending = ctx.hostedLlmApiExtensions.prepare({
      body: {},
      ...endpoint, signal: controller.signal,
    })
    await started.promise
    controller.abort(new Error('cancelled during extension preparation'))
    await expect(pending).rejects.toBe(controller.signal.reason)
  }, 500)

  it('does not log a provider failure caused by request cancellation', async () => {
    const ctx = await harness()
    const warnings: unknown[][] = []
    ctx.logger.exporter({ levels: { default: LoggerLevel.WARN }, export: (message) => { if (message.type === 'warn') warnings.push(message.args) } })
    const controller = new AbortController()
    ctx.hostedLlmApiExtensions.register('test_alpha', {
      prepare: (request) => {
        controller.abort(new Error('cancelled'))
        request.signal.throwIfAborted()
        return undefined
      },
    })
    await expect(ctx.hostedLlmApiExtensions.prepare({ body: {}, ...endpoint, signal: controller.signal }))
      .rejects.toBe(controller.signal.reason)
    expect(warnings).toEqual([])
  })
})

describe('HostedLlmApiExtensionRegistry headers', () => {
  it('computes registered headers per request and releases ownership with the registering fiber', async () => {
    const ctx = await harness()
    const owner = ctx.extend()
    const dispose = owner.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-alpha', { value: request => request.sessionId })
    ctx.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-beta', {
      value: request => request.purpose === 'compaction' ? 'beta' : undefined,
    })
    expect(() => ctx.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-alpha', { value: () => 'two' }))
      .toThrow(/already registered/)

    const headers = ctx.hostedLlmApiExtensions.headers({ sessionId: 'session 1', purpose: 'compaction' })
    expect(headers).toEqual({ 'x-orbit-harness-test-alpha': 'session 1', 'x-orbit-harness-test-beta': 'beta' })
    expect(Object.isFrozen(headers)).toBe(true)
    expect(ctx.hostedLlmApiExtensions.headers({})).toEqual({})

    await dispose()
    ctx.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-alpha', { value: () => 'replacement' })
    expect(ctx.hostedLlmApiExtensions.headers({ sessionId: 'session 1' })).toEqual({ 'x-orbit-harness-test-alpha': 'replacement' })
  })

  it.each([
    'x-orbit-session-type', 'x-orbit-auth-token', 'x-orbit-harness-', 'X-Hosted-Harness-Test',
    'x-orbit-harness-test-', 'x-orbit-harness-test--alpha', 'x-orbit-harness-test_alpha',
  ])('rejects the malformed header name %j', async (name) => {
    const ctx = await harness()
    expect(() => ctx.hostedLlmApiExtensions.registerHeader(name as 'x-orbit-harness-test-alpha', { value: () => 'x' }))
      .toThrow(/must be a lowercase x-orbit-harness- name/)
  })

  it.each([
    'x-orbit-harness-user-id', 'x-orbit-harness-session-id', 'x-orbit-harness-compact',
  ])('reserves the built-in header %s at registration', async (name) => {
    const ctx = await harness()
    expect(() => ctx.hostedLlmApiExtensions.registerHeader(name as 'x-orbit-harness-test-alpha', { value: () => 'x' }))
      .toThrow(/reserved by the adapter/)
  })

  it('omits a failing header or a value HTTP cannot carry verbatim, warning once per header', async () => {
    const ctx = await harness()
    const warnings: unknown[][] = []
    ctx.logger.exporter({ levels: { default: LoggerLevel.WARN }, export: (message) => { if (message.type === 'warn') warnings.push(message.args) } })
    const failure = new Error('header failed')
    ctx.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-alpha', { value: () => { throw failure } })
    ctx.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-beta', { value: () => 'beta' })
    ctx.hostedLlmApiExtensions.registerHeader('x-orbit-harness-test-gamma', { value: request => request.sessionId })
    for (const sessionId of ['', ' leading', 'trailing\t', 'a\r\nb', 'nul\u0000', '€', '£']) {
      expect(ctx.hostedLlmApiExtensions.headers({ sessionId })).toEqual({ 'x-orbit-harness-test-beta': 'beta' })
    }
    expect(ctx.hostedLlmApiExtensions.headers({ sessionId: 'inner space\tand tab' }))
      .toEqual({ 'x-orbit-harness-test-beta': 'beta', 'x-orbit-harness-test-gamma': 'inner space\tand tab' })
    expect(warnings).toEqual([
      ['hosted-llm-api-extensions: omitting header "x-orbit-harness-test-alpha" from this request because its provider failed: %o', failure],
      ['hosted-llm-api-extensions: omitting header "x-orbit-harness-test-gamma" from this request because its value cannot be sent verbatim as an HTTP field value'],
    ])
  })
})
