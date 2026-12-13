/** Broker lifecycle with deterministic transport, process and time boundaries. */
import { EventEmitter } from 'node:events'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { Context } from '@orbit/cordis'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apply } from '../src/index.ts'

class Socket extends EventEmitter {
  readyState = 1
  bufferedAmount = 0
  readonly sent: unknown[] = []
  readonly destroy = vi.fn()
  readonly close = vi.fn((code = 1000) => {
    if (this.readyState === 3) return
    this.readyState = 3
    this.emit('close', code)
  })
  readonly terminate = vi.fn(() => { this.close(1006) })
  send(raw: string) { this.sent.push(JSON.parse(raw)) }
  receive(frame: unknown) { this.emit('message', Buffer.from(JSON.stringify(frame)), false) }
}

class Runtime extends EventEmitter {
  connected = true
  exitCode: number | null = null
  signalCode: string | null = null
  readonly send = vi.fn((_frame: object, callback: (err: Error | null) => void) => {
    callback(null)
    return true
  })
  readonly disconnect = vi.fn(() => {
    this.connected = false
    this.emit('close')
  })
  readonly kill = vi.fn((signal: string) => {
    this.signalCode = signal
    this.emit('close')
  })
}

class Listener extends EventEmitter {
  readonly listen = vi.fn(() => { queueMicrotask(() => this.emit('listening')) })
  readonly close = vi.fn((done: () => void) => { done() })
}

const origin = 'http://127.0.0.1:8080'
const home = resolve('private-home')
const argv = process.argv
const clients = new Set<Socket>()
let listener: Listener
let runtime: Runtime
let ctx: Context
const fork = vi.fn((_entry: string, _args: string[], _options: { env: NodeJS.ProcessEnv }) => runtime)
const closeSockets = vi.fn()

vi.mock('node:child_process', async original => ({
  ...await original<typeof import('node:child_process')>(),
  fork: (...args: Parameters<typeof fork>) => fork(...args),
}))

vi.mock('node:http', async original => ({
  ...await original<typeof import('node:http')>(),
  createServer: (handler: (req: object, res: object) => void) => listener.on('request', handler),
}))

vi.mock('ws', () => ({
  WebSocket: { OPEN: 1 },
  WebSocketServer: class {
    clients = clients
    close = closeSockets
    handleUpgrade(_request: object, socket: Socket, _head: Buffer, accept: (socket: Socket) => void) {
      clients.add(socket)
      socket.once('close', () => clients.delete(socket))
      accept(socket)
    }
  },
}))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  for (const key of ['ORBIT_PORTAL_ORIGIN', 'ORBIT_PING_USERINFO_URL', 'ORBIT_PING_SCOPE', 'ORBIT_MAX_CONNECTIONS',
    'ORBIT_AUTH_TIMEOUT_MS', 'ORBIT_AUTH_REFRESH_MS', 'ORBIT_IDLE_MS', 'ORBIT_MAX_FRAME_BYTES']) vi.stubEnv(key, undefined)
  vi.stubEnv('ORBIT_ENTERPRISE_DEMO', '1')
  vi.stubEnv('ORBIT_HARNESS_HOME', home)
  process.argv = [process.execPath, 'orbit.ts']
  ctx = new Context()
  ctx.provide('appExit', vi.fn())
  listener = new Listener()
  runtime = new Runtime()
  fork.mockClear()
  closeSockets.mockClear()
})

afterEach(async () => {
  try {
    await ctx.fiber.dispose()
    expect(clients.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    process.argv = argv
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  }
})

function start(...args: string[]) {
  ctx.provide('cmdlineArgs', { get: () => args })
  return apply(ctx)
}

function connect(from = origin, url = '/socket') {
  const socket = new Socket()
  listener.emit('upgrade', { url, headers: { origin: from } }, socket, Buffer.alloc(0))
  return socket
}

async function authorize(socket = connect(), token = 'demo-one') {
  socket.receive({ type: 'auth', token })
  await vi.advanceTimersByTimeAsync(0)
  return socket
}

async function ready() {
  await start()
  const socket = await authorize()
  runtime.emit('message', 'ready')
  return socket
}

function realIdentity() {
  vi.stubEnv('ORBIT_ENTERPRISE_DEMO', '0')
  vi.stubEnv('ORBIT_PORTAL_ORIGIN', 'https://portal.example.org')
  vi.stubEnv('ORBIT_PING_USERINFO_URL', 'https://identity.example.org')
  const request = vi.fn(async () => Response.json({ cssamaccountname: 'employee' }))
  vi.stubGlobal('fetch', request)
  return request
}

it.each(['0', '2.5', '2147483648'])('rejects an invalid listener limit %s before binding', async (limit) => {
  vi.stubEnv('ORBIT_MAX_CONNECTIONS', limit)
  await expect(start()).rejects.toThrow('Invalid portal limit')
  expect(listener.listen).not.toHaveBeenCalled()
})

it('rejects a demo bound outside loopback', async () => {
  await expect(start('--host', '0.0.0.0')).rejects.toThrow('loopback listener')
})

it('refuses a remote demo origin', async () => {
  vi.stubEnv('ORBIT_PORTAL_ORIGIN', 'https://portal.example.org')
  await expect(start()).rejects.toThrow('loopback portal')
})

it.each([
  ['https://portal.example.org/path', 'https://identity.example.org'],
  ['http://portal.example.org', 'https://identity.example.org'],
  ['https://portal.example.org', 'http://identity.example.org'],
])('requires a secure exact origin and secure verification endpoint %s %s', async (site, endpoint) => {
  vi.stubEnv('ORBIT_ENTERPRISE_DEMO', '0')
  vi.stubEnv('ORBIT_PORTAL_ORIGIN', site)
  vi.stubEnv('ORBIT_PING_USERINFO_URL', endpoint)
  await expect(start()).rejects.toThrow('HTTPS')
})

it('refuses a production launch without an origin', async () => {
  vi.stubEnv('ORBIT_ENTERPRISE_DEMO', '0')
  await expect(start()).rejects.toThrow()
  expect(listener.listen).not.toHaveBeenCalled()
})

it('serves only GET healthz without caching and restricts upgrades by path, origin and capacity', async () => {
  vi.stubEnv('ORBIT_MAX_CONNECTIONS', '1')
  await start()
  expect(listener.listen).toHaveBeenCalledWith(8080, '127.0.0.1')
  for (const [method, url, status] of [['GET', '/healthz', 200], ['GET', '/', 404], ['POST', '/healthz', 404]]) {
    const res = { writeHead: vi.fn(), end: vi.fn() }
    listener.emit('request', { method, url }, res)
    expect(res.writeHead).toHaveBeenCalledWith(status, { 'Cache-Control': 'no-store' })
    expect(res.end).toHaveBeenCalledWith(status === 200 ? 'ok' : '')
  }
  expect(connect(origin, '/healthz').destroy).toHaveBeenCalledOnce()
  expect(connect('https://elsewhere.example.org').destroy).toHaveBeenCalledOnce()
  const first = connect()
  expect(connect().destroy).toHaveBeenCalledOnce()
  first.close()
  await vi.advanceTimersByTimeAsync(0)
  expect(connect().destroy).not.toHaveBeenCalled()
})

it('places the verified account in its own worker home and relays only post-ready traffic', async () => {
  const socket = await ready()
  const key = fork.mock.calls[0]?.[2].env.ORBIT_ENTERPRISE_USER_KEY
  expect(key).toMatch(/^[a-f0-9]{64}$/u)
  expect(fork.mock.calls[0]?.slice(0, 2)).toEqual(['orbit.ts', ['--profile', 'enterprise-session']])
  expect(fork.mock.calls[0]?.[2]).toMatchObject({
    env: { ORBIT_HARNESS_HOME: join(home, 'portal-users', String(key)) },
    execArgv: ['--import', 'tsx/esm'], stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  })
  expect(runtime.send).not.toHaveBeenCalled()
  socket.receive({ type: 'list' })
  expect(runtime.send.mock.calls[0]?.[0]).toEqual({ type: 'list' })
  runtime.emit('message', { type: 'sessions', items: [] })
  expect(socket.sent).toEqual([{ type: 'ready', user: 'demo-one' }, { type: 'sessions', items: [] }])
  await ctx.fiber.dispose()
  expect(socket.terminate).toHaveBeenCalledOnce()
  expect(listener.close).toHaveBeenCalledOnce()
  expect(closeSockets).toHaveBeenCalledOnce()
  expect(runtime.disconnect).toHaveBeenCalledOnce()
  runtime.emit('message', 'ready')
  expect(socket.sent).toHaveLength(2)
})

it('launches a built worker from the default home without a TypeScript loader', async () => {
  process.argv = [process.execPath, 'orbit.js']
  vi.stubEnv('ORBIT_HARNESS_HOME', undefined)
  await ready()
  const options = fork.mock.calls[0]?.[2]
  expect(options).toMatchObject({ execArgv: [] })
  expect(options?.env.ORBIT_HARNESS_HOME).toBe(join(homedir(), '.orbit-harness', 'portal-users', String(options?.env.ORBIT_ENTERPRISE_USER_KEY)))
})

it('does not launch a worker when the entry point is missing', async () => {
  process.argv = [process.execPath]
  await start()
  const socket = await authorize()
  expect(socket.close).toHaveBeenCalledWith(4401)
  expect(fork).not.toHaveBeenCalled()
})

it('distinguishes a malformed first frame, failed identity and a premature second request', async () => {
  await start()
  const invalid = connect()
  invalid.receive({ type: 'list' })
  expect(invalid.close).toHaveBeenCalledWith(4400)
  const denied = await authorize(connect(), 'unknown')
  expect(denied.close).toHaveBeenCalledWith(4401)
  const early = connect()
  early.receive({ type: 'auth', token: 'demo-one' })
  early.receive({ type: 'list' })
  await vi.advanceTimersByTimeAsync(0)
  expect(early.close).toHaveBeenCalledWith(4401)
  expect(fork).not.toHaveBeenCalled()
})

it('rejects binary, fragmented and closed-socket input and terminates on a transport error', async () => {
  await start()
  const binary = connect()
  binary.emit('message', Buffer.alloc(0), true)
  expect(binary.close).toHaveBeenCalledWith(1003)
  const fragmented = connect()
  fragmented.emit('message', [Buffer.alloc(0)], false)
  expect(fragmented.close).toHaveBeenCalledWith(1003)
  const broken = connect()
  broken.emit('error', new Error('broken'))
  expect(broken.terminate).toHaveBeenCalledOnce()
  broken.receive({ type: 'list' })
  expect(broken.close).toHaveBeenCalledWith(1003)
})

it.each([null, 'bad', {}, { type: 'auth', token: 'other' }])('rejects malformed or repeated identity messages %o', async (frame) => {
  const socket = await ready()
  socket.receive(frame)
  expect(socket.close).toHaveBeenCalledWith(4400)
  expect(runtime.send).not.toHaveBeenCalled()
})

it('bounds handshake time separately from inactivity after authentication', async () => {
  vi.stubEnv('ORBIT_AUTH_TIMEOUT_MS', '50')
  vi.stubEnv('ORBIT_IDLE_MS', '100')
  await start()
  const pending = connect()
  const active = await authorize()
  await vi.advanceTimersByTimeAsync(50)
  expect(pending.close).toHaveBeenCalledWith(4401)
  expect(active.close).not.toHaveBeenCalled()
  runtime.emit('message', 'ready')
  await vi.advanceTimersByTimeAsync(99)
  expect(active.close).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(active.close).toHaveBeenCalledWith(4408)
})

it('refreshes the same principal and disconnects on an account change', async () => {
  const request = realIdentity()
  vi.stubEnv('ORBIT_AUTH_REFRESH_MS', '25')
  await start()
  const socket = await authorize(connect('https://portal.example.org'), 'credential')
  await vi.advanceTimersByTimeAsync(25)
  expect(request).toHaveBeenCalledTimes(2)
  expect(socket.close).not.toHaveBeenCalled()
  request.mockResolvedValueOnce(Response.json({ cssamaccountname: 'someone-else' }))
  await vi.advanceTimersByTimeAsync(25)
  expect(socket.close).toHaveBeenCalledWith(4401)
  expect(runtime.disconnect).toHaveBeenCalledOnce()
})

it('abandons a refresh completed after the connection closed', async () => {
  const request = realIdentity()
  await start()
  const socket = await authorize(connect('https://portal.example.org'))
  const refresh = Promise.withResolvers<Response>()
  request.mockReturnValueOnce(refresh.promise)
  await vi.advanceTimersByTimeAsync(60000)
  socket.close()
  refresh.resolve(Response.json({ cssamaccountname: 'employee' }))
  await vi.advanceTimersByTimeAsync(60000)
  expect(request).toHaveBeenCalledTimes(2)
  expect(fork).toHaveBeenCalledOnce()
})

it('disconnects a slow browser before relaying another response', async () => {
  vi.stubEnv('ORBIT_MAX_FRAME_BYTES', '100')
  const socket = await ready()
  socket.bufferedAmount = 3201
  runtime.emit('message', { type: 'list' })
  expect(socket.close).toHaveBeenCalledWith(1013)
  expect(socket.sent).toHaveLength(1)
})

it('refuses more traffic on a backpressured IPC channel', async () => {
  const socket = await ready()
  runtime.send.mockReturnValueOnce(false)
  socket.receive({ type: 'list' })
  expect(socket.close).toHaveBeenCalledWith(1013)
})

it('closes on a failed IPC write', async () => {
  const socket = await ready()
  runtime.send.mockImplementationOnce((_frame, done) => { done(new Error('broken pipe')); return true })
  socket.receive({ type: 'list' })
  expect(socket.close).toHaveBeenCalledWith(1011)
})

it('closes on worker error and disconnects the live process', async () => {
  const socket = await ready()
  runtime.emit('error', new Error('worker unavailable'))
  expect(socket.close).toHaveBeenCalledWith(1011)
  expect(runtime.disconnect).toHaveBeenCalledOnce()
})

it('does not disconnect a worker that already exited', async () => {
  const socket = await ready()
  runtime.exitCode = 1
  runtime.emit('exit', 1)
  expect(socket.close).toHaveBeenCalledWith(1011)
  expect(runtime.disconnect).not.toHaveBeenCalled()
})

it('terminates a worker that remains alive after its IPC channel disconnects', async () => {
  const socket = await ready()
  runtime.connected = false
  socket.receive({ type: 'list' })
  expect(socket.close).toHaveBeenCalledWith(4401)
  expect(runtime.disconnect).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(10000)
  expect(runtime.kill).toHaveBeenCalledWith('SIGKILL')
})
