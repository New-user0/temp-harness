import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import './tests/mcp.test.mjs'
import './tests/setup-local.test.mjs'
import './tests/tachyon-settings.test.mjs'
import { rootCertificates } from 'node:tls'
import './tests/tachyon-native.test.mjs'
import './tests/tachyon-certificate.test.mjs'
import { graphFixture } from './tests/mcp-fixture.mjs'
import { WebSocket } from 'ws'
import { createHeadlessEditor } from '@lexical/headless'
import { $getRoot, $createParagraphNode, $createTextNode } from 'lexical'

const manifest = async dir => JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))

test('provider headers contain only the product, version and optional profile', async () => {
  const { attributionHeaders, userAgent } = await import('./workspace/packages/llm/llm/lib/index.js')
  const { version } = await manifest('workspace/packages/llm/llm')
  const product = 'orbit-harness/' + version
  const suffix = process.env.ORBIT_HARNESS_USER_AGENT_SUFFIX
  assert.equal(attributionHeaders()['user-agent'], suffix ? product + ' ' + suffix : product)
  assert.equal(userAgent({ product: 'orbit', version }), 'orbit/' + version)
  assert.equal(userAgent({ product: 'orbit', version, suffix: 'orbit-profile/enterprise' }),
    'orbit/' + version + ' orbit-profile/enterprise')
})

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

async function unusedPort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const { port } = probe.address()
  probe.close()
  await once(probe, 'close')
  return port
}

async function ready(app, origin, signal) {
  while (app.exitCode === null) {
    const response = await fetch(origin + '/healthz', { signal }).catch(() => undefined)
    if (response?.ok) break
    await delay(100, undefined, { signal })
  }
  assert.equal(app.exitCode, null)
}

test('enterprise startup checks .env, respects the listener and keeps demo assets private', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'orbit-env-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ORBIT_|TACHYON_|DDA_TACHYON__|DDA_LLM__)/i.test(key)))
  env.ORBIT_HARNESS_HOME = join(cwd, 'home')
  const entry = resolve('start.mjs')
  const options = { cwd, env, encoding: 'utf8', timeout: 10_000 }
  try {
    const missing = spawnSync(process.execPath, [entry], options)
    assert.equal(missing.status, 1)
    assert.match(missing.stderr, /ORBIT_MONGO_URI/)
    const example = await readFile('.env.example', 'utf8')
    await writeFile(join(cwd, '.env'), example)
    const sample = spawnSync(process.execPath, [entry], options)
    assert.equal(sample.status, 1)
    assert.match(sample.stderr, /TACHYON_CERT_PATH/)
    const port = await unusedPort()
    const settings = example.replaceAll('.example.invalid', '.example.test')
      .replace('TACHYON_CERT_PATH=', 'TACHYON_CERT_PATH=certs/ca.pem\nTACHYON_CERT_B64=' + Buffer.from(rootCertificates[0]).toString('base64'))
      .replace('ORBIT_PORT=8080', 'ORBIT_PORT=' + port)
      .replace('ORBIT_MONGO_URI=', 'ORBIT_MONGO_URI=mongodb://127.0.0.1:27017/orbit_test')
      .replace(/^(TACHYON_[A-Z_]+)=$/gm, '$1=placeholder-only')
    const template = await readFile('config/models.example.json', 'utf8')
    await writeFile(join(cwd, 'models.json'), template)
    await writeFile(join(cwd, '.env'), settings + '\nORBIT_CONFIG_DIR=.\n')
    const valid = spawnSync(process.execPath, [resolve('check-env.mjs')], options)
    assert.equal(valid.status, 0, valid.stderr)
    const certPath = join(cwd, 'certs', 'ca.pem')
    assert.equal(await readFile(certPath, 'utf8'), rootCertificates[0])
    await rm(certPath)
    const app = spawn(process.execPath, [entry], { cwd, env, stdio: 'inherit' })
    const closed = once(app, 'close')
    try {
      const origin = 'http://127.0.0.1:' + port
      const signal = AbortSignal.timeout(30_000)
      await ready(app, origin, signal)
      assert.equal(await readFile(certPath, 'utf8'), rootCertificates[0])
      for (const path of ['/', '/portal.js', '/.env']) {
        assert.equal((await fetch(origin + path, { signal })).status, 404)
      }
    } finally {
      app.kill()
      await closed
    }
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 5 })
  }
})

test('compiled portal launches a worker, streams a reply and isolates accounts', async () => {
  const port = await unusedPort()
  const origin = 'http://127.0.0.1:' + port
  const home = await mkdtemp(join(tmpdir(), 'orbit-enterprise-'))
  const app = spawn(process.execPath, ['start.mjs', '--demo', '--port', String(port)], {
    env: { ...process.env, ORBIT_DEMO_HOME: home, ORBIT_PORTAL_ORIGIN: 'https://unrelated.example.invalid' },
    stdio: 'inherit',
  })
  const closed = once(app, 'close')
  const lifetime = new AbortController()
  const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(60_000)])
  try {
    await ready(app, origin, signal)
    const page = await fetch(origin, { signal })
    assert.equal(page.status, 200)
    assert.match(await page.text(), /Simulated replies/)
    for (const asset of ['portal.js', 'style.css', 'theme.css']) {
      const response = await fetch(origin + '/' + asset, { signal })
      assert.equal(response.status, 200)
      assert.ok((await response.text()).length > 0)
    }
    assert.equal((await fetch(origin + '/.env', { signal })).status, 404)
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

test('native Tachyon handles failed primary, tool calls and local history without SSO or MongoDB', async t => {
  const port = await unusedPort()
  const origin = 'http://127.0.0.1:' + port
  const home = await mkdtemp(join(tmpdir(), 'orbit-local-'))
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(ORBIT_|TACHYON_|DDA_TACHYON__|DDA_LLM__)/i.test(key)))
  env.ORBIT_CONFIG_DIR = home
  delete env.NEO4J_MCP_TOKEN
  const { calls, config } = await graphFixture(t)
  await writeFile(join(home, 'mcp.json'), JSON.stringify(config))
  env.ORBIT_LOCAL_HOME = home
  env.ORBIT_LOCAL_ENV_FILE = join(home, '.env.local')
  t.after(() => rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }))
  env.NODE_OPTIONS = '--import=' + new URL('./tests/tachyon-fixture.mjs', import.meta.url).href
  await writeFile(join(home, 'models.json'), await readFile('config/models.example.json'))
  const path = join(home, 'certs', 'test ca.pem')
  const cert = Buffer.from(rootCertificates[0]).toString('base64')
  await writeFile(env.ORBIT_LOCAL_ENV_FILE, [
    'DDA_TACHYON__APIGEE_URL=https://gateway.example.test/token',
    'DDA_TACHYON__CHAT_COMPLETION_BASE_URL=https://gateway.example.test/v1',
    'DDA_TACHYON__CONSUMER_KEY=fixture-key', 'DDA_TACHYON__CONSUMER_SECRET=fixture-secret',
    'DDA_TACHYON__API_KEY=fixture-key', 'DDA_TACHYON__USECASE_ID=fixture-case',
    'DDA_TACHYON__CERT_PATH=' + path, 'DDA_TACHYON__CERT_B64=' + cert, 'NEO4J_MCP_TOKEN=fixture-graph',
  ].join('\n'))
  const check = (extra, ...args) => spawnSync(process.execPath, args, {
    env: { ...env, ...extra }, encoding: 'utf8', timeout: 15_000,
  })
  const badCert = check({ TACHYON_CERT_B64: 'invalid!' }, 'check-env.mjs', '--local')
  assert.equal(badCert.status, 1)
  assert.match(badCert.stderr, /CA bundle/)
  assert.doesNotMatch(badCert.stderr, /invalid!/)
  await assert.rejects(readFile(path), { code: 'ENOENT' })
  const valid = check({}, 'check-env.mjs', '--local')
  assert.equal(valid.status, 0, valid.stderr)
  assert.ok(!(valid.stdout + valid.stderr).includes(cert))
  assert.equal(await readFile(path, 'utf8'), rootCertificates[0])
  const noGateway = check({ TACHYON_USE_API_GATEWAY: 'false' }, 'check-env.mjs', '--local')
  assert.equal(noGateway.status, 1)
  assert.match(noGateway.stderr, /TACHYON_USE_API_GATEWAY=true/)
  const probe = check({}, 'check-tachyon.mjs', '--local', '--all')
  assert.equal(probe.status, 0, probe.stderr)
  assert.equal(probe.stdout.match(/returned a completion/g)?.length, 5)
  const denied = check({ TACHYON_CONSUMER_KEY: 'rejected' }, 'check-tachyon.mjs', '--local', '--all')
  assert.equal(denied.status, 1)
  assert.equal(denied.stderr.match(/failed \(AUTH\)/g)?.length, 1, denied.stderr)
  assert.doesNotMatch(probe.stdout + probe.stderr + denied.stdout + denied.stderr, /fixture-secret|fixture-graph|fixture-access/)
  await rm(path)
  const app = spawn(process.execPath, ['start.mjs', '--local', '--port', String(port)], { env, stdio: 'inherit' })
  const closed = once(app, 'close')
  const lifetime = new AbortController()
  const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(45_000)])
  try {
    await ready(app, origin, signal)
    assert.equal(await readFile(path, 'utf8'), rootCertificates[0])
    const html = await (await fetch(origin, { signal })).text()
    assert.doesNotMatch(html, /demo-one|fixture-key|fixture-secret/)
    const token = html.match(/name="orbit-session" content="([a-f0-9]{64})"/)?.[1]
    assert.ok(token)
    await assert.rejects(connect(origin, 'demo-one', signal), /4401/)
    const user = await connect(origin, token, signal)
    user.send({ type: 'send', text: 'Hello' })
    const start = await user.next()
    assert.equal(start.type, 'start', JSON.stringify(start))
    let frame = await user.next()
    while (frame.type === 'delta') frame = await user.next()
    assert.equal(frame.type, 'done', JSON.stringify(frame))
    user.send({ type: 'open', id: start.id })
    assert.equal((await user.next()).messages.at(-1).text, 'Tachyon fixture reply')
    user.send({ type: 'send', text: 'GraphTest' })
    const graph = await user.next()
    assert.equal(graph.type, 'start', JSON.stringify(graph))
    do {
      frame = await user.next()
      assert.doesNotMatch(JSON.stringify(frame), /fixture-graph/)
    } while (!['done', 'error'].includes(frame.type))
    assert.equal(frame.type, 'done', JSON.stringify(frame))
    user.send({ type: 'open', id: graph.id })
    const reply = (await user.next()).messages.at(-1)
    assert.equal(reply.text, 'Graph evidence checked')
    assert.equal(reply.evidence[0].title, 'FixtureData')
    assert.match(reply.evidence[0].url, /^urn:orbit:neo4j:/)
    assert.deepEqual(calls.map(c => c.name), ['search', 'get_schema'])
    assert.equal(calls[0].arguments.search_term, 'Inventory')
  } finally {
    lifetime.abort()
    app.kill()
    await closed
  }
})
