/** Portal entry point. The identity token stays in this process. */
import { OrbitError } from '@orbit/error'
import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fork } from 'node:child_process'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { once } from 'node:events'
import { Command } from 'commander'
import { WebSocket, WebSocketServer } from 'ws'
import type { Context } from '@orbit/cordis'
import { parseCmdline } from '@orbit/cmdline'
import { authenticate } from './ping.ts'
import type { IdentityConfig } from './ping.ts'

export const name = 'portal-auth'
export const inject = ['cmdlineArgs']

interface Settings extends IdentityConfig {
  origin: string
  limit: number
  idleMs: number
  refreshMs: number
  maxFrameBytes: number
}

function count(value: string | undefined, fallback: number): number {
  const n = value === undefined ? fallback : Number(value)
  if (!Number.isSafeInteger(n) || n <= 0 || n > 2147483647) throw new OrbitError('Invalid portal limit', 'PORTAL_CONFIG')
  return n
}

function settings(host: string, port: number): Settings {
  const env = process.env
  const demo = env.ORBIT_ENTERPRISE_DEMO === '1'
  const local = env.ORBIT_LOCAL_MODE === '1'
  const standalone = local || demo
  if (standalone && (host !== '127.0.0.1' || port > 65535)) {
    throw new OrbitError('Standalone mode requires 127.0.0.1 and a valid port', 'PORTAL_CONFIG')
  }
  const origin = standalone ? 'http://127.0.0.1:' + String(port) : env.ORBIT_PORTAL_ORIGIN ?? ''
  const userinfoURL = env.ORBIT_PING_USERINFO_URL ?? ''
  const url = new URL(origin)
  if (url.origin !== origin || (!standalone && (url.protocol !== 'https:' || new URL(userinfoURL).protocol !== 'https:'))) {
    throw new OrbitError('Configure an exact HTTPS portal origin and HTTPS identity endpoint', 'PORTAL_CONFIG')
  }
  return {
    origin, demo, localToken: local ? randomBytes(32).toString('hex') : undefined, userinfoURL, scope: env.ORBIT_PING_SCOPE ?? 'openid',
    limit: count(env.ORBIT_MAX_CONNECTIONS, 16),
    timeoutMs: count(env.ORBIT_AUTH_TIMEOUT_MS, 10000),
    refreshMs: count(env.ORBIT_AUTH_REFRESH_MS, 60000),
    idleMs: count(env.ORBIT_IDLE_MS, 900000),
    maxFrameBytes: count(env.ORBIT_MAX_FRAME_BYTES, 131072),
  }
}

function parseToken(raw: string): string {
  const data: unknown = JSON.parse(raw)
  if (data && typeof data === 'object' && 'type' in data && data.type === 'auth'
    && 'token' in data && typeof data.token === 'string') return data.token
  throw new OrbitError('Expected portal authorization', 'PORTAL_AUTH_REQUIRED')
}

function worker(key: string) {
  const entry = process.argv[1]
  if (!entry) throw new OrbitError('Missing application entry point', 'PORTAL_ENTRY')
  const home = resolve(process.env.ORBIT_HARNESS_HOME ?? join(homedir(), '.orbit-harness'))
  return fork(entry, ['--profile', 'enterprise-session'], {
    env: {
      ...process.env,
      ORBIT_HARNESS_HOME: join(home, 'portal-users', key),
      ORBIT_ENTERPRISE_USER_KEY: key,
    },
    execArgv: entry.endsWith('.ts') ? ['--import', 'tsx/esm'] : [],
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
  })
}

function connect(socket: WebSocket, config: Settings): Promise<void> {
  const abort = new AbortController()
  const { signal } = abort
  let state: 'new' | 'verifying' | 'starting' | 'ready' = 'new'
  let child: ReturnType<typeof worker> | undefined
  let refresh: ReturnType<typeof setTimeout> | undefined
  const handshake = setTimeout(() => { socket.close(4401) }, config.timeoutMs)
  const idle = setTimeout(() => { socket.close(4408) }, config.idleMs)
  const authorize = async (token: string): Promise<void> => {
    const identity = await authenticate(config, token, signal)
    if (signal.aborted || socket.readyState !== WebSocket.OPEN) return
    clearTimeout(handshake)
    state = 'starting'
    const runtime = worker(identity.key)
    child = runtime
    const verify = async (): Promise<void> => {
      const current = await authenticate(config, token, signal)
      if (current.key !== identity.key) throw new OrbitError('Identity changed', 'PORTAL_IDENTITY_CHANGED')
      if (!signal.aborted) schedule()
    }
    function schedule(): void {
      refresh = setTimeout(() => { void verify().catch(() => { socket.close(4401) }) }, config.refreshMs)
    }
    schedule()
    runtime.once('error', () => { socket.close(1011) })
    runtime.once('exit', () => { socket.close(1011) })
    runtime.on('message', (frame: unknown) => {
      if (socket.readyState !== WebSocket.OPEN) return
      if (socket.bufferedAmount > config.maxFrameBytes * 32) {
        socket.close(1013)
        return
      }
      idle.refresh()
      if (frame === 'ready') {
        state = 'ready'
        socket.send(JSON.stringify({ type: 'ready', user: identity.display }))
      } else socket.send(JSON.stringify(frame))
    })
  }
  socket.on('error', () => { socket.terminate() })
  socket.on('message', (raw, binary) => {
    if (binary || !Buffer.isBuffer(raw) || socket.readyState !== WebSocket.OPEN) {
      socket.close(1003)
      return
    }
    idle.refresh()
    try {
      if (state === 'new') {
        state = 'verifying'
        void authorize(parseToken(raw.toString('utf8'))).catch(() => { socket.close(4401) })
      } else if (state === 'ready' && child?.connected) {
        const msg: unknown = JSON.parse(raw.toString('utf8'))
        if (!msg || typeof msg !== 'object' || !('type' in msg) || msg.type === 'auth') {
          socket.close(4400)
          return
        }
        if (!child.send(msg, (error) => { if (error) socket.close(1011) })) socket.close(1013)
      } else socket.close(4401)
    } catch {
      // Invalid frames and closed IPC channels both terminate the connection.
      socket.close(4400)
    }
  })
  return new Promise<void>((settled) => {
    socket.once('close', () => {
      abort.abort()
      clearTimeout(handshake)
      clearTimeout(idle)
      clearTimeout(refresh)
      if (!child || child.exitCode !== null || child.signalCode !== null) {
        settled()
        return
      }
      const runtime = child
      const kill = setTimeout(() => runtime.kill('SIGKILL'), config.timeoutMs)
      runtime.once('close', () => { clearTimeout(kill); settled() })
      if (runtime.connected) runtime.disconnect()
    })
  })
}

async function listen(ctx: Context, host: string, port: number): Promise<void> {
  const config = settings(host, port)
  const active = new Set<Promise<void>>()
  const sockets = new WebSocketServer({ noServer: true, maxPayload: config.maxFrameBytes, perMessageDeflate: false })
  const standalone = Boolean(config.localToken || config.demo)
  const assets = standalone ? new Map([
    ['/', ['text/html', config.localToken ? 'demo/local.html' : 'demo/index.html']],
    ['/portal.js', ['text/javascript', '.runtime/browser/portal.js']],
    ['/style.css', ['text/css', 'workspace/packages/client/portal/src/style.css']],
    ['/theme.css', ['text/css', 'workspace/packages/client/portal/src/theme.css']],
  ]) : undefined
  const server = createServer((req, res) => {
    const asset = req.method === 'GET' && req.headers.host === '127.0.0.1:' + port && assets?.get(req.url ?? '')
    if (asset) {
      try {
        const body = readFileSync(asset[1]!)
        const data = req.url === '/' && config.localToken
          ? body.toString().replace('__SESSION__', config.localToken) : body
        res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws://127.0.0.1:" + port + "; frame-ancestors 'none'; base-uri 'none'")
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.writeHead(200, { 'Content-Type': asset[0]! + '; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(data)
      } catch {
        res.writeHead(500).end()
      }
      return
    }
    const healthy = req.method === 'GET' && req.url === '/healthz'
    res.writeHead(healthy ? 200 : 404, { 'Cache-Control': 'no-store' })
    res.end(healthy ? 'ok' : '')
  })
  server.on('upgrade', (req, stream, head) => {
    if ((standalone && req.headers.host !== '127.0.0.1:' + port) || req.url !== '/socket' || req.headers.origin !== config.origin || active.size >= config.limit) {
      stream.destroy()
      return
    }
    sockets.handleUpgrade(req, stream, head, (socket) => {
      const task = connect(socket, config)
      active.add(task)
      void task.finally(() => active.delete(task))
    })
  })
  ctx.effect(() => async () => {
    const closed = new Promise<void>(done => server.close(() => { done() }))
    for (const socket of sockets.clients) socket.terminate()
    sockets.close()
    await Promise.all([closed, ...active])
  })
  server.listen(port, host)
  await once(server, 'listening')
  if (standalone) console.log('Open ' + config.origin + '/ in your browser.')
  console.log('Orbit listening on ' + host + ':' + String(port) + ' (GET /healthz, WebSocket /socket)')
}

/**
 * Start a portal listener for the enterprise profile.
 * @param ctx - Application context with launcher-owned arguments.
 */
export function apply(ctx: Context): Promise<void> | undefined {
  let startup: Promise<void> | undefined
  const command = new Command('orbit-enterprise')
    .option('--host <address>', 'Listener address', process.env.ORBIT_HOST ?? '127.0.0.1')
    .option('--port <port>', 'Listener port', process.env.ORBIT_PORT ?? '8080')
    .action(({ host, port }: { host: string; port: string }) => {
      startup = listen(ctx, host, count(port, 8080))
    })
  parseCmdline(ctx, command)
  return startup
}
