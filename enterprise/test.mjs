import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { createHeadlessEditor } from '@lexical/headless'
import { $getRoot, $createParagraphNode, $createTextNode } from 'lexical'

const manifest = async dir => JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))

test('retained dependencies resolve to the private Orbit packages', async () => {
  const lock = await readFile('pnpm-lock.yaml', 'utf8')
  assert.doesNotMatch(lock, /\.tgz\b|file:archives|@mtcute\/|@fuman\//)
  for (const dir of ['.', ...await readdir('packages').then(names => names.map(name => join('packages', name)))]) {
    const pkg = await manifest(dir)
    if (dir !== '.') {
      assert.equal(pkg.name, '@orbit/' + dir.slice('packages/'.length))
      assert.equal(pkg.private, true)
      assert.equal(pkg.orbitUpstream.version, pkg.version)
      assert.match(pkg.orbitUpstream.integrity, /^sha512-/)
    }
    for (const [alias, spec] of Object.entries({ ...pkg.devDependencies, ...pkg.dependencies })) {
      if (!spec.startsWith('workspace:@orbit/')) continue
      const target = await realpath(join(dir, 'node_modules', alias))
      const local = await manifest(target)
      assert.equal(local.orbitUpstream.name, alias)
      assert.equal(spec, 'workspace:' + local.name + '@*')
    }
  }
  const panzoom = await import('./packages/panzoom/dist/panzoom.es.js')
  assert.equal(typeof panzoom.default, 'function')
})

test('the local editor packages use one Lexical instance', () => {
  const editor = createHeadlessEditor()
  editor.update(() => {
    $getRoot().append($createParagraphNode().append($createTextNode('Orbit')))
  }, { discrete: true })
  assert.equal(editor.getEditorState().read(() => $getRoot().getTextContent()), 'Orbit')
})

async function connect(origin, token, signal) {
  const socket = new WebSocket(origin.replace('http:', 'ws:') + '/socket', { origin })
  const reader = new ReadableStream({
    start(controller) {
      socket.on('message', data => controller.enqueue(JSON.parse(data.toString())))
      socket.once('close', code => controller.error(new Error('Socket closed with ' + code)))
      socket.on('error', error => controller.error(error))
    },
  }).getReader()
  signal.addEventListener('abort', () => socket.terminate(), { once: true })
  await once(socket, 'open', { signal })
  const send = frame => socket.send(JSON.stringify(frame))
  const next = async () => (await reader.read()).value
  send({ type: 'auth', token })
  assert.equal((await next()).type, 'ready')
  return { send, next }
}

test('compiled portal launches a worker, streams a reply and isolates accounts', async () => {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  probe.close()
  await once(probe, 'close')
  const origin = 'http://127.0.0.1:' + port
  const home = await mkdtemp(join(tmpdir(), 'orbit-enterprise-'))
  const app = spawn(process.execPath, ['workspace/apps/cli/lib/bin.js', '--port', String(port)], {
    env: { ...process.env, ORBIT_HARNESS_HOME: home, ORBIT_ENTERPRISE_DEMO: '1', ORBIT_PORTAL_ORIGIN: origin },
    stdio: 'inherit',
  })
  const closed = once(app, 'close')
  const lifetime = new AbortController()
  const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(60_000)])
  try {
    while (app.exitCode === null) {
      const response = await fetch(origin + '/healthz', { signal }).catch(() => undefined)
      if (response?.ok) break
      await delay(100, undefined, { signal })
    }
    assert.equal(app.exitCode, null)
    const user = await connect(origin, 'demo-one', signal)
    user.send({ type: 'send', text: 'Hello Orbit' })
    const { type, id } = await user.next()
    assert.equal(type, 'start')
    let text = ''
    let frame = await user.next()
    while (frame.type === 'delta') {
      text += frame.text
      frame = await user.next()
    }
    assert.equal(frame.type, 'done')
    assert.equal(text, 'This is a mock model reply.')
    user.send({ type: 'open', id })
    assert.equal((await user.next()).messages.at(-1).text, text)
    const other = await connect(origin, 'demo-two', signal)
    other.send({ type: 'open', id })
    assert.deepEqual(await other.next(), { type: 'error', code: 'NOT_FOUND' })
  } finally {
    lifetime.abort()
    app.kill()
    await closed
    await rm(home, { recursive: true, force: true, maxRetries: 5 })
  }
})
