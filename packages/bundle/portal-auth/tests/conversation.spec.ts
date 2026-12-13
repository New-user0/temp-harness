/** Source-profile smoke with a real worker and disposable Session history. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { WebSocket } from 'ws'
import { expect, it } from 'vitest'
import { z } from 'zod'

async function freePort() {
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const address = probe.address()
  probe.close()
  await once(probe, 'close')
  if (!address || typeof address === 'string') throw new Error('Expected a loopback port')
  return address.port
}

const frame = z.object({
  type: z.string(), id: z.uuid().optional(), code: z.string().optional(),
  text: z.string().optional(), messages: z.array(z.object({ role: z.string(), text: z.string() })).optional(),
})

async function connect(origin: string, token: string, signal: AbortSignal) {
  const socket = new WebSocket(origin.replace('http:', 'ws:') + '/socket', { origin })
  const queue = new ReadableStream<string>({
    start(controller) {
      socket.on('message', (raw) => {
        if (Buffer.isBuffer(raw)) controller.enqueue(raw.toString('utf8'))
      })
      socket.once('close', () => { controller.close() })
      socket.once('error', () => { socket.terminate() })
    },
  }).getReader()
  const next = async () => {
    const item = await queue.read()
    if (item.done) throw new Error('Unexpected portal disconnect')
    return frame.parse(JSON.parse(item.value))
  }
  const send = (message: object) => { socket.send(JSON.stringify(message)) }
  signal.addEventListener('abort', () => { socket.terminate() }, { once: true })
  await once(socket, 'open', { signal })
  send({ type: 'auth', token })
  expect((await next()).type).toBe('ready')
  return { send, next, close: () => { socket.close() } }
}

it('streams a demo answer, reopens the saved turn and refuses a second account', async () => {
  const home = await mkdtemp(join(tmpdir(), 'orbit-portal-'))
  const port = await freePort()
  const origin = 'http://127.0.0.1:' + String(port)
  const lifetime = new AbortController()
  const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(90000)])
  const app = spawn(process.execPath, [
    '--import', 'tsx/esm', 'apps/cli/src/bin.ts', '--profile', 'enterprise', '--port', String(port),
  ], {
    cwd: fileURLToPath(new URL('../../../../', import.meta.url)),
    env: { ...process.env, ORBIT_HARNESS_HOME: home, ORBIT_ENTERPRISE_DEMO: '1', ORBIT_PORTAL_ORIGIN: origin },
    stdio: 'ignore',
  })
  const closed = once(app, 'close')
  try {
    while (app.exitCode === null) {
      const response = await fetch(origin + '/healthz', { signal }).catch(() => undefined)
      if (response?.ok) break
      await delay(100, undefined, { signal })
    }
    expect(app.exitCode).toBeNull()
    const first = await connect(origin, 'demo-one', signal)
    first.send({ type: 'send', text: 'Hello Orbit' })
    const start = await first.next()
    expect(start.type).toBe('start')
    const id = z.uuid().parse(start.id)
    let reply = await first.next()
    let streamed = ''
    while (reply.type === 'delta') {
      streamed += reply.text ?? ''
      reply = await first.next()
    }
    expect(reply).toMatchObject({ type: 'done', id, text: streamed })
    first.send({ type: 'open', id })
    expect((await first.next()).messages).toMatchInlineSnapshot(`
      [
        {
          "role": "user",
          "text": "Hello Orbit",
        },
        {
          "role": "assistant",
          "text": "This is a mock model reply.",
        },
      ]
    `)
    const second = await connect(origin, 'demo-two', signal)
    second.send({ type: 'open', id })
    expect(await second.next()).toEqual({ type: 'error', code: 'NOT_FOUND' })
    second.close()
    first.close()
  } finally {
    lifetime.abort()
    app.kill()
    await closed
    await rm(home, { recursive: true, force: true, maxRetries: 5 })
  }
}, 100000)
