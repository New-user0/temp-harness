import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { Readable, Writable } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  client as createAcpClientApp,
  methods,
  ndJsonStream,
  PROTOCOL_VERSION,
  type SessionNotification,
} from '@agentclientprotocol/sdk'
import { withFileLock, writeFileAtomic } from '@orbit/atomic-write'
import { startMockLlmServer } from '@orbit/llm-mock-server'
import { parseEntryYaml } from '@orbit/cordis-plugin-include'
import { execa } from 'execa'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { testProfileResolution } from './profiles/headless/tests/profile-resolution.ts'

/** Published-entry acceptance for argument errors, profile lifecycle, and boot-free config dumps. */
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))
// The orbit built bin cold-starts slowly on the contended self-hosted Windows pool; the
// execa deadline, its error text, the outer vitest case budget, and waitForFile all
// share this value so a widening cannot leave a stale 25s diagnostic behind.
const SPAWN_TIMEOUT_MS = 60_000
// The release version, including a prerelease such as 0.0.1-rc.1: `--version`
// prints what this manifest carries, so no test may pin it to a literal.
const cliVersion = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version
const orbitBin = join(repoRoot, 'apps/cli/lib/bin.js')
const invalidProvider = fileURLToPath(new URL('./fixtures/invalid-provider.cordis.yml', import.meta.url))
const webReadyExitHook = new URL('./fixtures/web-browser-open/register.mjs', import.meta.url).href

async function runBuiltBin(
  args: readonly string[] = [],
  env: Readonly<Record<string, string | undefined>> = {},
  cwd?: string,
): Promise<{ stdout: string; code: number; stderr: string }> {
  const childEnv = Object.fromEntries(
    Object.entries({ ...process.env, ...env })
      .filter((entry): entry is [string, string] => entry[1] !== undefined),
  )
  const result = await execa(process.execPath, [orbitBin, ...args], {
    input: '',
    timeout: SPAWN_TIMEOUT_MS,
    killSignal: 'SIGKILL',
    reject: false,
    env: childEnv,
    extendEnv: false,
    ...cwd === undefined ? {} : { cwd },
  })
  if (result.timedOut) {
    throw new Error(`orbit built bin did not exit within ${SPAWN_TIMEOUT_MS / 1_000}s. stdout:\n${result.stdout}\nstderr:\n${result.stderr}`)
  }
  return { stdout: result.stdout, code: result.exitCode ?? -1, stderr: result.stderr }
}

async function waitForFile(file: string): Promise<void> {
  const deadline = Date.now() + SPAWN_TIMEOUT_MS
  while (!existsSync(file)) {
    if (Date.now() >= deadline) throw new Error(`orbit profile lifecycle marker did not appear: ${file}`)
    await new Promise(resolve => setTimeout(resolve, 20))
  }
}

interface ProfileLifecycleFixture {
  home: string
  ready: string
  settled: string
  disposed: string
  interrupt: string
}

/**
 * A minimal custom profile: one lifecycle-marker plugin bundle listed in
 * orbit.profile.bundles, no orbit-base — proving out-of-box composition machinery without
 * booting the entire product tree.
 */
function createProfileLifecycleFixture(): ProfileLifecycleFixture {
  const home = mkdtempSync(join(tmpdir(), 'orbit-profile-lifecycle-'))
  const ready = join(home, 'ready')
  const settled = join(home, 'settled')
  const disposed = join(home, 'disposed')
  const interrupt = join(home, 'interrupt')
  const bundleDir = join(home, 'lifecycle-bundle')
  mkdirSync(bundleDir, { recursive: true })
  writeFileSync(join(bundleDir, 'plugin.mjs'), [
    "import { existsSync, writeFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "export const name = 'profile-lifecycle-fixture'",
    'export function apply(ctx, config = {}) {',
    '  let active = true',
    '  // Keep the event loop alive so process lifetime is signal-owned, like a real surface.',
    '  // Windows has no deliverable SIGTERM; the marker emits the same process event there.',
    '  let interrupted = false',
    '  const heartbeat = setInterval(() => {',
    '    if (interrupted || !existsSync(process.env.RAW_INTERRUPT_FILE)) return',
    '    interrupted = true',
    "    process.emit('SIGTERM')",
    '  }, 20)',
    '  // Echo the mounted generation so the hot-reload e2e can assert both an',
    '  // applied override and its removal reverting to this bundle default.',
    "  writeFileSync(join(process.env.ORBIT_HARNESS_HOME, 'config-echo'), String(config.generation ?? 'bundle-default'))",
    "  writeFileSync(process.env.RAW_READY_FILE, 'ready')",
    '  void ctx.loader.await().then(() => {',
    "    if (active) writeFileSync(process.env.RAW_SETTLED_FILE, 'settled')",
    '  })',
    '  ctx.effect(() => () => {',
    '    active = false',
    '    clearInterval(heartbeat)',
    "    writeFileSync(process.env.RAW_DISPOSED_FILE, 'disposed')",
    '  })',
    '}',
    '',
  ].join('\n'))
  writeFileSync(join(bundleDir, 'cordis.patch.yml'), [
    '- insert:',
    '    - id: hmr-timer',
    "      name: '@orbit/cordis-plugin-timer'",
    '    - id: hmr',
    "      name: '@orbit/hmr'",
    '      config:',
    '        root: []',
    '    - id: profile-lifecycle-fixture',
    `      name: ${pathToFileURL(join(bundleDir, 'plugin.mjs')).href}`,
    '',
  ].join('\n'))
  writeFileSync(join(bundleDir, 'package.json'), JSON.stringify({
    name: 'orbit-lifecycle-bundle',
    version: '0.0.0',
    type: 'module',
    orbit: { bundle: { patch: './cordis.patch.yml' } },
  }, undefined, 2))
  const profileDir = join(home, 'profiles', 'lifecycle')
  mkdirSync(join(profileDir, 'node_modules'), { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
    name: 'orbit-profile-lifecycle',
    private: true,
    dependencies: {},
    orbit: { profile: { bundles: ['orbit-lifecycle-bundle'] } },
  }, undefined, 2))
  // Hand-place the "installed" bundle where profile resolution finds it.
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '[]\n')
  const linkTarget = join(profileDir, 'node_modules', 'orbit-lifecycle-bundle')
  mkdirSync(join(profileDir, 'node_modules'), { recursive: true })
  rmSync(linkTarget, { recursive: true, force: true })
  // Copy-free: a package.json redirecting via a relative main is enough for require.resolve.
  mkdirSync(linkTarget, { recursive: true })
  for (const file of ['package.json', 'cordis.patch.yml', 'plugin.mjs']) {
    writeFileSync(join(linkTarget, file), readFileSync(join(bundleDir, file)))
  }
  return { home, ready, settled, disposed, interrupt }
}

function startProfileLifecycle(fixture: ProfileLifecycleFixture, args: readonly string[] = []) {
  return execa(process.execPath, [orbitBin, '--profile', 'lifecycle', ...args], {
    cwd: fixture.home,
    input: '',
    timeout: SPAWN_TIMEOUT_MS,
    killSignal: 'SIGKILL',
    reject: false,
    env: {
      ORBIT_HARNESS_HOME: fixture.home,
      RAW_READY_FILE: fixture.ready,
      RAW_SETTLED_FILE: fixture.settled,
      RAW_DISPOSED_FILE: fixture.disposed,
      RAW_INTERRUPT_FILE: fixture.interrupt,
    },
  })
}

function requestProfileShutdown(
  child: Pick<ReturnType<typeof startProfileLifecycle>, 'kill'>,
  fixture: Pick<ProfileLifecycleFixture, 'interrupt'>,
): void {
  if (process.platform === 'win32') {
    writeFileSync(fixture.interrupt, 'interrupt')
    return
  }
  child.kill('SIGTERM')
}

function createEnvironmentProbeProfile(home: string, project: string): void {
  const pluginFile = join(project, 'environment-probe.mjs')
  writeFileSync(pluginFile, [
    "export const name = 'environment-probe'",
    "export const inject = ['llm']",
    'export function apply(ctx) {',
    '  void ctx.loader.await().then(async () => {',
    "    let text = ''",
    '    for await (const chunk of ctx.llm.stream({',
    "      provider: 'hosted-official',",
    "      model: 'hosted-v4-flash',",
    '      messages: [],',
    '      maxTokens: 32,',
    '    })) {',
    "      if (chunk.type === 'text-delta') text += chunk.text",
    '    }',
    '    process.stdout.write(`${text}\\n`)',
    "    if (process.platform === 'win32') process.emit('SIGTERM')",
    "    else process.kill(process.pid, 'SIGTERM')",
    '  })',
    '}',
    '',
  ].join('\n'))
  const profileDir = join(home, 'profiles', 'environment-probe')
  mkdirSync(profileDir, { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
    name: 'orbit-profile-environment-probe',
    private: true,
    dependencies: {},
    orbit: { profile: { bundles: ['@orbit/base'] } },
  }, undefined, 2))
  writeFileSync(join(profileDir, 'cordis.patch.yml'), [
    '- insert:',
    '    - id: environment-probe',
    `      name: ${pathToFileURL(pluginFile).href}`,
    '',
  ].join('\n'))
}

interface StartupFixture {
  home: string
  ready: string
  echo: string
  interrupt: string
  /** An always-running row's echo, used to observe that a user patch reload landed. */
  witness: string
}

/**
 * A custom profile whose ordinary provider plugin injects `cmdlineArgs`, plus
 * a row that reads its app-owned service through a `!!js` config expression.
 * Both plugin modules resolve
 * `@orbit/cmdline` and `commander` through the profile module
 * fallback, exactly as an installed out-of-tree bundle does.
 */
function createStartupFixture(): StartupFixture {
  const home = mkdtempSync(join(tmpdir(), 'orbit-profile-startup-'))
  const profileDir = join(home, 'profiles', 'startup')
  // Written straight into the installed location: a row module resolves its
  // own imports from where it is installed, and only inside the profile does
  // Node's parent walk reach the installation fallback these plugins need.
  const bundleDir = join(profileDir, 'node_modules', 'orbit-startup-bundle')
  mkdirSync(bundleDir, { recursive: true })
  writeFileSync(join(bundleDir, 'startup.mjs'), [
    "import { Command } from 'commander'",
    "import { parseCmdline } from '@orbit/cmdline'",
    "export const name = 'fixture-startup'",
    "export const inject = ['cmdlineArgs']",
    'export function apply(ctx) {',
    "  const program = new Command().name('fixture').option('--generation <value>', 'echoed generation')",
    "  program.action(() => ctx.provide('fixtureStartup', { generation: program.opts().generation }))",
    '  parseCmdline(ctx, program)',
    '}',
    '',
  ].join('\n'))
  writeFileSync(join(bundleDir, 'waiting.mjs'), [
    "import { existsSync, writeFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "export const name = 'startup-fixture'",
    'export function apply(ctx, config = {}) {',
    '  let interrupted = false',
    '  const heartbeat = setInterval(() => {',
    '    if (interrupted || !existsSync(process.env.RAW_INTERRUPT_FILE)) return',
    '    interrupted = true',
    "    process.emit('SIGTERM')",
    '  }, 20)',
    "  writeFileSync(join(process.env.ORBIT_HARNESS_HOME, 'config-echo'), String(config.generation ?? 'bundle-default'))",
    "  writeFileSync(process.env.RAW_READY_FILE, 'ready')",
    '  ctx.effect(() => () => { clearInterval(heartbeat) })',
    '}',
    '',
  ].join('\n'))
  writeFileSync(join(bundleDir, 'witness.mjs'), [
    "import { writeFileSync } from 'node:fs'",
    "import { join } from 'node:path'",
    "export const name = 'reload-witness'",
    'export function apply(ctx, config = {}) {',
    "  writeFileSync(join(process.env.ORBIT_HARNESS_HOME, 'witness'), String(config.generation ?? 'bundle-default'))",
    '}',
    '',
  ].join('\n'))
  writeFileSync(join(bundleDir, 'cordis.patch.yml'), [
    '- insert:',
    '    - id: hmr-timer',
    "      name: '@orbit/cordis-plugin-timer'",
    '    - id: hmr',
    "      name: '@orbit/hmr'",
    '      config:',
    '        root: []',
    '    - id: startup-fixture',
    `      name: ${pathToFileURL(join(bundleDir, 'waiting.mjs')).href}`,
    '      inject: [fixtureStartup]',
    '      config:',
    // Lazy interpolation runs only after the provider's service is injected.
    "        generation: !!js ctx.fixtureStartup.generation ?? 'bundle-default'",
    '    - id: fixture-startup',
    `      name: ${pathToFileURL(join(bundleDir, 'startup.mjs')).href}`,
    '    - id: reload-witness',
    `      name: ${pathToFileURL(join(bundleDir, 'witness.mjs')).href}`,
    '',
  ].join('\n'))
  writeFileSync(join(bundleDir, 'package.json'), JSON.stringify({
    name: 'orbit-startup-bundle',
    version: '0.0.0',
    type: 'module',
    orbit: { bundle: { patch: './cordis.patch.yml' } },
  }, undefined, 2))
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
    name: 'orbit-profile-startup',
    private: true,
    dependencies: {},
    orbit: { profile: { bundles: ['orbit-startup-bundle'] } },
  }, undefined, 2))
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '[]\n')
  return {
    home,
    ready: join(home, 'ready'),
    echo: join(home, 'config-echo'),
    interrupt: join(home, 'interrupt'),
    witness: join(home, 'witness'),
  }
}

function startStartupProfile(fixture: StartupFixture, args: readonly string[]) {
  return execa(process.execPath, [orbitBin, '--profile', 'startup', ...args], {
    cwd: fixture.home,
    input: '',
    reject: false,
    timeout: SPAWN_TIMEOUT_MS,
    killSignal: 'SIGKILL',
    env: {
      ORBIT_HARNESS_HOME: fixture.home,
      RAW_READY_FILE: fixture.ready,
      RAW_INTERRUPT_FILE: fixture.interrupt,
    },
  })
}

describe.skipIf(!existsSync(orbitBin))('orbit BUILT bin (node lib/bin.js, no tsx)', () => {
  testProfileResolution('lib')

  it.runIf(process.platform === 'win32')('resolves the installed entry before loading CLI dependencies', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-cli-alias-'))
    try {
      const alias = join(home, 'launcher')
      symlinkSync(join(repoRoot, 'apps/cli/lib'), alias, 'junction')
      const { stdout } = await execa(process.execPath, [
        '--preserve-symlinks-main', join(alias, 'bin.js'), '--version',
      ], { timeout: SPAWN_TIMEOUT_MS, env: { ORBIT_HARNESS_HOME: home, ORBIT_HARNESS_TELEMETRY_DISABLED: '1' } })
      expect(stdout).toBe(cliVersion)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 5_000)

  it('requires a profile and rejects removed flags', async () => {
    const bare = await runBuiltBin()
    expect(bare.code).toBe(1)
    expect(bare.stdout).toBe('')
    expect(bare.stderr).toContain('--profile <name> is required')
    const help = await runBuiltBin(['--help'])
    expect(help.code).toBe(0)
    await expect(help.stdout).toMatchFileSnapshot('./expected/launcher-help.txt')
    expect(help.stdout).toContain('orbit-harness --profile web')
    expect(help.stdout).toContain('orbit-harness plugin --profile')
    expect(help.stdout).not.toMatch(/^\s+(?:tui|meta|upgrade)\b/mu)
    for (const removed of [['--config', 'x.yml'], ['-p', 'task'], ['web', '--profile', 'tui']]) {
      const result = await runBuiltBin(removed)
      expect(result.code).toBe(1)
    }
  }, SPAWN_TIMEOUT_MS * 3 + 30_000)

  it('routes help and usage errors without activating startup-dependent rows', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-app-help-'))
    try {
      const web = await runBuiltBin(['--profile', 'web', '--help'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
      })
      expect(web.code).toBe(0)
      expect(web.stderr).toBe('')
      expect(web.stdout).toContain('Usage: orbit-harness --profile web')
      expect(web.stdout).toContain('--port <port>')
      expect(web.stdout).toContain('--public-url <url>')
      expect(web.stdout).not.toContain('orbit-harness web: http://')

      const wildcardHost = await runBuiltBin(['web', '--host', '0.0.0.0'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
      })
      expect(wildcardHost.code).toBe(1)
      expect(wildcardHost.stdout).toBe('')
      expect(wildcardHost.stderr).not.toContain('orbit-harness web: http://')

      const headlessHelp = await runBuiltBin(['headless', '--help'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
      })
      expect(headlessHelp.code).toBe(0)
      expect(headlessHelp.stderr).toBe('')
      expect(headlessHelp.stdout).toContain('Usage: orbit-harness --profile headless')

      const sdkHelp = await runBuiltBin(['sdk', '--help'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
      })
      expect(sdkHelp.code).toBe(0)
      expect(sdkHelp.stderr).toBe('')
      expect(sdkHelp.stdout).toContain('Usage: orbit-harness --profile sdk')

      const acpHelp = await runBuiltBin(['acp', '--help'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
      })
      expect(acpHelp.code).toBe(0)
      expect(acpHelp.stderr).toBe('')
      expect(acpHelp.stdout).toContain('Usage: orbit-harness --profile acp')

      const missingTask = await runBuiltBin(['--profile', 'headless'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
      })
      expect(missingTask.code).toBe(1)
      expect(missingTask.stderr).toContain('a task is required')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS * 3 + 30_000)

  it('ignores an optional SDK plugin import failure before stdin reaches EOF', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-built-sdk-startup-failure-'))
    const patch = join(home, 'broken-sdk.cordis.yml')
    writeFileSync(patch, [
      '- insert:',
      '    - id: missing-sdk-startup-plugin',
      '      name: "@orbit/missing-sdk-startup-plugin"',
      '',
    ].join('\n'))
    try {
      const result = await runBuiltBin(['--profile', 'sdk', '--patch', patch], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
        HOSTED_API_KEY: 'built-sdk-startup-failure-no-call',
      }, home)
      expect(result.code).toBe(0)
      expect(result.stdout).toBe('')
      expect(result.stderr).toContain('warning: 1 entry did not activate')
      expect(result.stderr).toContain('@orbit/missing-sdk-startup-plugin')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('serves the SDK protocol with an absolute-path overlay plugin and exits after shutdown', async () => {
    // On the official endpoint the route requests its model listing with this key;
    // the loopback mock keeps the run offline and records any model call.
    const server = await startMockLlmServer({ sequence: ['success'] })
    const home = mkdtempSync(join(tmpdir(), 'orbit-built-sdk-'))
    const pluginPath = join(home, 'plugin #100%.mjs')
    const marker = join(home, 'plugin-loaded')
    writeFileSync(pluginPath, [
      "import { writeFileSync } from 'node:fs'",
      'export function apply(ctx, config) { writeFileSync(config.marker, "loaded") }',
      '',
    ].join('\n'))
    const patch = join(home, 'absolute.patch.yml')
    writeFileSync(patch, JSON.stringify([{ insert: [
      { id: 'absolute-plugin', name: pluginPath, config: { marker } },
    ] }]))
    const child = execa(process.execPath, [orbitBin, '--profile', 'sdk', '--patch', patch], {
      cwd: home,
      reject: false,
      timeout: SPAWN_TIMEOUT_MS,
      killSignal: 'SIGKILL',
      env: {
        ...process.env,
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
        HOSTED_API_KEY: 'built-sdk-profile-no-call',
        HOSTED_BASE_URL: server.baseURL,
      },
      extendEnv: false,
    })
    const stdoutLines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]()
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8') })
    const response = async (id: number): Promise<Record<string, unknown>> => {
      for (;;) {
        const line = await stdoutLines.next()
        if (line.done) throw new Error(`SDK profile stdout closed before response ${String(id)}; stderr=${stderr}`)
        let value: Record<string, unknown>
        try {
          value = JSON.parse(line.value) as Record<string, unknown>
        } catch {
          throw new Error(`SDK profile wrote non-JSON stdout: ${line.value}`)
        }
        if (value.id === id) return value
      }
    }
    try {
      child.stdin.write(`${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { cwd: home, provider: 'hosted-official', model: 'hosted-v4-flash' },
      })}\n`)
      const initialized = await response(1)
      expect(initialized, `${JSON.stringify(initialized)}\n${stderr}`).toMatchObject({
        jsonrpc: '2.0',
        id: 1,
        result: { serverInfo: { name: 'orbit-harness-sdk-runtime' } },
      })
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'shutdown' })}\n`)
      expect(await response(2)).toEqual({ jsonrpc: '2.0', id: 2, result: {} })
      const result = await child
      expect(result.timedOut, stderr).toBe(false)
      expect(result.signal, stderr).toBeUndefined()
      expect(result.exitCode, stderr).toBe(0)
      expect(stderr).toBe('')
      expect(server.requests).toEqual([])
      expect(readFileSync(marker, 'utf8')).toBe('loaded')
    } finally {
      child.kill('SIGKILL')
      await child
      await server.close()
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('runs a mock-backed ACP turn through the acp profile and exits on disconnect', async () => {
    const apiKey = 'built-acp-profile-key'
    const server = await startMockLlmServer({
      sequence: ['success'],
      apiKey,
      successText: 'ACP BUILT PROFILE OK',
    })
    const home = mkdtempSync(join(tmpdir(), 'orbit-built-acp-'))
    const child = execa(process.execPath, [orbitBin, '--profile', 'acp'], {
      cwd: home,
      reject: false,
      timeout: SPAWN_TIMEOUT_MS,
      killSignal: 'SIGKILL',
      env: {
        ...process.env,
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
        HOSTED_API_KEY: apiKey,
        HOSTED_BASE_URL: server.baseURL,
        ORBIT_HARNESS_PERMISSION_MODE: 'danger-full-access',
      },
      extendEnv: false,
    })
    const rawOut: string[] = []
    const passthrough = new Readable({ read() {} })
    child.stdout.on('data', (chunk: Buffer) => {
      rawOut.push(chunk.toString('utf8'))
      passthrough.push(chunk)
    })
    child.stdout.on('end', () => { passthrough.push(null) })
    const stream = ndJsonStream(
      Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
      Readable.toWeb(passthrough) as ReadableStream<Uint8Array>,
    )
    const updates: SessionNotification['update'][] = []
    const clientApp = createAcpClientApp({ name: 'orbit-built-acp-profile' })
      .onNotification(methods.client.session.update, ({ params }) => {
        updates.push(params.update)
        return Promise.resolve()
      })
      .onRequest(methods.client.session.requestPermission, () => {
        return Promise.resolve({ outcome: { outcome: 'cancelled' } })
      })
    const client = clientApp.connect(stream).agent
    try {
      const initialized = await client.request(methods.agent.initialize, {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {},
      })
      expect(initialized.agentInfo).toMatchObject({ name: 'orbit-harness-acp' })
      expect(initialized.agentCapabilities).toEqual({
        mcpCapabilities: { http: true },
        promptCapabilities: { image: false, audio: false, embeddedContext: false },
        sessionCapabilities: { close: {}, list: {}, resume: {} },
      })
      expect('_meta' in initialized).toBe(false)
      const session = await client.request(methods.agent.session.new, { cwd: home, mcpServers: [] })
      expect(session.sessionId).toBeTruthy()
      expect(await client.request(methods.agent.session.prompt, {
        sessionId: session.sessionId,
        prompt: [{ type: 'text', text: 'reply from the built ACP profile' }],
      })).toEqual({ stopReason: 'end_turn' })
      expect(updates).toContainEqual(expect.objectContaining({
        sessionUpdate: 'agent_message_chunk',
        content: { type: 'text', text: 'ACP BUILT PROFILE OK' },
      }))
      const message = updates.find(update => update.sessionUpdate === 'agent_message_chunk')
      expect(message !== undefined && 'messageId' in message && typeof message.messageId === 'string').toBe(true)
      expect(server.requests).toHaveLength(1)
      child.stdin.end()
      const result = await child
      expect(result.exitCode, `signal=${String(result.signal)}; stderr=${result.stderr}`).toBe(0)
      expect(result.stderr).toBe('')
      for (const line of rawOut.join('').split('\n').filter(value => value.trim() !== '')) {
        expect(() => JSON.parse(line) as unknown).not.toThrow()
      }
    } finally {
      child.kill('SIGKILL')
      await child
      await server.close()
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('runs the headless profile through its app-owned task positional', async () => {
    const apiKey = 'built-orbit-headless-key'
    const server = await startMockLlmServer({
      sequence: ['reasoning_success'],
      apiKey,
      reasoningText: 'Inspecting the published entry.',
      successText: 'published headless profile reached the mock',
    })
    const home = mkdtempSync(join(tmpdir(), 'orbit-built-headless-'))
    try {
      const result = await runBuiltBin(['--profile', 'headless', 'answer', 'from', 'the', 'published', 'entry'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
        HOSTED_API_KEY: apiKey,
        HOSTED_BASE_URL: server.baseURL,
      })
      expect(result.code, result.stderr).toBe(0)
      expect(result.stdout).toBe('published headless profile reached the mock')
      expect(result.stderr).toBe('orbit: reasoning:\nInspecting the published entry.')
      expect(server.requests.length).toBeGreaterThan(0)
      expect(server.requests.every(request => request.path === '/v1/messages')).toBe(true)
      expect(JSON.stringify(server.requests.map(request => request.body))).toContain('answer from the published entry')
    } finally {
      await server.close()
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('does not load a project environment for --version', async () => {
    const project = mkdtempSync(join(tmpdir(), 'orbit-version-project-'))
    writeFileSync(join(project, '.env'), 'PATH=/project-only-path\n')
    try {
      const result = await runBuiltBin(['--version'], {}, project)
      expect(result).toEqual({ code: 0, stdout: cliVersion, stderr: '' })
    } finally {
      rmSync(project, { recursive: true, force: true })
    }
  })

  it.each([
    { args: ['--version'], code: 0 },
    { args: ['--help'], code: 0 },
    { args: ['plugin', '--help'], code: 0 },
    { args: ['--bogus'], code: 1 },
    { args: ['plugin', '--profile', 'web', 'version-exemptions'], code: 0 },
    { args: ['plugin', '--profile', 'web', 'version-exemptions', 'extra'], code: 1 },
  ])('drains the event loop through beforeExit for $args', async ({ args, code }) => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-before-exit-'))
    const hook = `data:text/javascript,${encodeURIComponent("process.once('beforeExit', (exitCode) => { process.stderr.write(`[beforeExit:${String(exitCode)}]`) })")}`
    try {
      const result = await execa(process.execPath, ['--import', hook, orbitBin, ...args], {
        input: '',
        timeout: SPAWN_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        reject: false,
        env: { ...process.env, ORBIT_HARNESS_HOME: home },
      })
      expect(result.exitCode).toBe(code)
      expect(result.stderr).toContain(`[beforeExit:${String(code)}]`)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it.skipIf(process.platform === 'win32')('runs through an installed-style symlink', async () => {
    const installation = mkdtempSync(join(tmpdir(), 'orbit-bin-link-'))
    const installedBin = join(installation, 'orbit')
    symlinkSync(orbitBin, installedBin)
    try {
      const result = await execa(process.execPath, [installedBin, '--version'], {
        input: '',
        timeout: SPAWN_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        reject: false,
      })
      expect(result.exitCode).toBe(0)
      expect(result.stdout).toBe(cliVersion)
      expect(result.stderr).toBe('')
    } finally {
      rmSync(installation, { recursive: true, force: true })
    }
  })

  it('fails loud on a nonexistent profile with the plugin-command hint', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-missing-profile-'))
    try {
      const result = await runBuiltBin(['nope'], { ORBIT_HARNESS_HOME: home })
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('profile "nope" does not exist')
      expect(result.stderr).toContain('orbit-harness plugin --profile nope add')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('creates and then replaces a custom profile from the shipped web template before booting it', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-from-default-profile-'))
    try {
      const created = await runBuiltBin(
        ['rescue', '--from-default-profile', 'web', '--help'],
        { ORBIT_HARNESS_HOME: home, ORBIT_HARNESS_TELEMETRY_DISABLED: '1' },
      )
      expect(created.code).toBe(0)
      expect(created.stderr).toBe('')
      expect(created.stdout).toContain('Usage: orbit-harness --profile web')

      const dir = join(home, 'profiles', 'rescue')
      const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
        dependencies: Record<string, string>
        orbit: { profile: { bundles: string[] } }
      }
      expect(manifest.dependencies).toEqual({})
      expect(manifest.orbit.profile).toEqual({
        bundles: ['@orbit/base', '@orbit/web-app'],
      })
      expect(readFileSync(join(dir, 'cordis.patch.yml'), 'utf8')).toContain('[]')
      expect(readFileSync(join(dir, 'pnpm-workspace.yaml'), 'utf8')).toContain('nodeLinker: hoisted')

      writeFileSync(join(dir, 'cordis.patch.yml'), '- id: local-change\n  disabled: true\n')
      const repeated = await runBuiltBin(
        ['rescue', '--from-default-profile', 'web', '--help'],
        { ORBIT_HARNESS_HOME: home, ORBIT_HARNESS_TELEMETRY_DISABLED: '1' },
      )
      expect(repeated.code).toBe(0)
      expect(repeated.stderr).toBe('')
      expect(readFileSync(join(dir, 'cordis.patch.yml'), 'utf8')).not.toContain('local-change')

      const reopened = await runBuiltBin(
        ['rescue', '--help'],
        { ORBIT_HARNESS_HOME: home, ORBIT_HARNESS_TELEMETRY_DISABLED: '1' },
      )
      expect(reopened.code).toBe(0)
      expect(reopened.stderr).toBe('')
      expect(reopened.stdout).toContain('Usage: orbit-harness --profile web')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS * 3 + 30_000)

  it('keeps a newly created profile when application boot rejects its arguments', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-from-default-profile-failed-boot-'))
    try {
      const failed = await runBuiltBin(
        ['--profile', 'rescue', '--from-default-profile', 'web', '--port', 'not-a-number'],
        { ORBIT_HARNESS_HOME: home, ORBIT_HARNESS_TELEMETRY_DISABLED: '1' },
      )
      expect(failed.code).toBe(1)
      expect(failed.stderr).toContain('--port must be a number')
      expect(existsSync(join(home, 'profiles', 'rescue', 'package.json'))).toBe(true)

      const retried = await runBuiltBin(
        ['rescue', '--help'],
        { ORBIT_HARNESS_HOME: home, ORBIT_HARNESS_TELEMETRY_DISABLED: '1' },
      )
      expect(retried.code).toBe(0)
      expect(retried.stderr).toBe('')
      expect(retried.stdout).toContain('Usage: orbit-harness --profile web')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS * 2 + 30_000)

  it('uses the launching endpoint and managed credential through the published entry', async () => {
    const apiKey = 'built-home-layer-key'
    const server = await startMockLlmServer({
      sequence: ['success'],
      apiKey,
      successText: 'launching endpoint reached the mock',
    })
    const home = mkdtempSync(join(tmpdir(), 'orbit-home-environment-'))
    const project = mkdtempSync(join(tmpdir(), 'orbit-home-project-'))
    writeFileSync(join(home, '.credentials.yaml'), `version: 1\nrefs:\n  HOSTED_API_KEY: ${apiKey}\n`, { mode: 0o600 })
    createEnvironmentProbeProfile(home, project)
    try {
      const result = await runBuiltBin(
        ['--profile', 'environment-probe'],
        {
          ORBIT_HARNESS_HOME: home,
          ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
          HOSTED_API_KEY: undefined,
          HOSTED_BASE_URL: server.baseURL,
        },
        project,
      )
      expect(
        result.code,
        `${result.stderr}\nstdout:\n${result.stdout}\nmock requests: ${String(server.requests.length)}`,
      ).toBe(0)
      expect(result.stdout).toBe('launching endpoint reached the mock')
      expect(result.stdout).not.toContain(apiKey)
      expect(result.stderr).not.toContain(apiKey)
      expect(server.requests).toHaveLength(1)
      expect(server.requests[0]?.path).toBe('/v1/messages')
      expect(server.requests[0]?.headers['x-api-key']).toBe(apiKey)
      expect(JSON.stringify(server.requests[0]?.body)).not.toContain(apiKey)
    } finally {
      await server.close()
      rmSync(home, { recursive: true, force: true })
      rmSync(project, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('keeps serving when an optional patch-overlay plugin fails', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-invalid-patch-'))
    try {
      const result = await runBuiltBin(['--profile', 'web', '--patch', invalidProvider, '--port', '0', '--no-open'], {
        ORBIT_HARNESS_HOME: home,
        ORBIT_HARNESS_BROWSER_OPEN_TEST_EXIT_ON_READY: '1',
        HOSTED_API_KEY: 'keyless-invalid-config',
        ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
        NODE_OPTIONS: `--import=${webReadyExitHook}`,
      })
      expect(result.code, result.stderr).toBe(0)
      expect(result.stdout).toMatch(/^orbit-harness web: http:\/\/127\.0\.0\.1:\d+\/\?token=[A-Za-z0-9_-]+$/u)
      expect(result.stderr).toContain('llm-pi-ai')
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('lets a profile without a parser ignore app arguments and dispose on a startup-time signal', async () => {
    const fixture = createProfileLifecycleFixture()
    const child = startProfileLifecycle(fixture, ['--unclaimed'])
    try {
      await waitForFile(fixture.ready)
      requestProfileShutdown(child, fixture)
      const result = await child
      expect(result.exitCode, `${result.stderr}\nstdout:\n${result.stdout}\nsignal: ${String(result.signal)}`).toBe(0)
      expect(result.signal).toBeUndefined()
      expect(existsSync(fixture.disposed)).toBe(true)
    } finally {
      child.kill('SIGKILL')
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('fully settles a custom profile, hot-reloads its patch layer with removal reverting, and disposes on a signal', async () => {
    const fixture = createProfileLifecycleFixture()
    const child = startProfileLifecycle(fixture)
    const profilePatch = join(fixture.home, 'profiles', 'lifecycle', 'cordis.patch.yml')
    const configFile = join(fixture.home, 'config-echo')
    try {
      await waitForFile(fixture.settled)
      // The YAML HMR entry applies the patch and awaits the replaced plugin.
      rmSync(fixture.ready)
      writeFileSync(profilePatch, [
        '- id: profile-lifecycle-fixture',
        '  config:',
        '    generation: 2',
        '',
      ].join('\n'))
      await waitForFile(fixture.ready)
      expect(readFileSync(configFile, 'utf8')).toBe('2')
      // Unlink exercises layer removal without racing Chokidar's change-event
      // suppression window after the preceding edit. The bundle default must return.
      rmSync(fixture.ready)
      rmSync(profilePatch)
      await waitForFile(fixture.ready)
      expect(existsSync(profilePatch)).toBe(false)
      expect(readFileSync(configFile, 'utf8')).toBe('bundle-default')
      // The home-level user layer ($ORBIT_HARNESS_HOME/cordis.patch.yml) is live too
      // and outranks the per-profile layer.
      rmSync(fixture.ready)
      writeFileSync(join(fixture.home, 'cordis.patch.yml'), [
        '- id: profile-lifecycle-fixture',
        '  config:',
        '    generation: home',
        '',
      ].join('\n'))
      await waitForFile(fixture.ready)
      expect(readFileSync(configFile, 'utf8')).toBe('home')
      requestProfileShutdown(child, fixture)
      const result = await child
      expect(result.exitCode, `${result.stderr}\nstdout:\n${result.stdout}\nsignal: ${String(result.signal)}`).toBe(0)
      expect(result.signal).toBeUndefined()
      expect(existsSync(fixture.disposed)).toBe(true)
    } catch (error) {
      child.kill('SIGKILL')
      const result = await child
      throw new Error(`${String(error)}\n${result.stderr}`, { cause: error })
    } finally {
      child.kill('SIGKILL')
      await child
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('recomposes bundle selections after a shared profile transaction releases its lock', async () => {
    const fixture = createProfileLifecycleFixture()
    const dir = join(fixture.home, 'profiles', 'lifecycle')
    const manifestPath = join(dir, 'package.json')
    const bundleDir = join(dir, 'node_modules', 'extra-bundle')
    const mounted = join(fixture.home, 'extra-mounted')
    const unmounted = join(fixture.home, 'extra-unmounted')
    mkdirSync(bundleDir, { recursive: true })
    writeFileSync(join(bundleDir, 'package.json'), JSON.stringify({
      name: 'extra-bundle', version: '1.0.0', orbit: { bundle: { patch: './cordis.patch.yml' } },
    }))
    writeFileSync(join(bundleDir, 'cordis.patch.yml'), '- insert:\n    - id: extra\n      name: ./plugin.mjs\n')
    writeFileSync(join(bundleDir, 'plugin.mjs'), `
      import { writeFileSync } from 'node:fs'
      export function apply(ctx) {
        writeFileSync(${JSON.stringify(mounted)}, 'mounted')
        ctx.effect(() => () => { writeFileSync(${JSON.stringify(unmounted)}, 'unmounted') })
      }
    `)
    const child = startProfileLifecycle(fixture)
    try {
      await waitForFile(fixture.settled)
      await withFileLock(manifestPath, async () => {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { orbit: { profile: { bundles: string[] } } }
        manifest.orbit.profile.bundles.push('extra-bundle')
        await writeFileAtomic(manifestPath, JSON.stringify(manifest), { mode: 0o600 })
      })
      await waitForFile(mounted)
      await withFileLock(manifestPath, async () => {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { orbit: { profile: { bundles: string[] } } }
        manifest.orbit.profile.bundles = manifest.orbit.profile.bundles.filter(name => name !== 'extra-bundle')
        await writeFileAtomic(manifestPath, JSON.stringify(manifest), { mode: 0o600 })
      })
      await waitForFile(unmounted)
      requestProfileShutdown(child, fixture)
      expect((await child).exitCode).toBe(0)
    } catch (error) {
      child.kill('SIGKILL')
      const result = await child
      throw new Error(`${String(error)}\n${result.stderr}`, { cause: error })
    } finally {
      child.kill('SIGKILL')
      await child
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('coordinates source-module replacement and profile patches through orbit-hmr', async () => {
    const fixture = createProfileLifecycleFixture()
    const dir = join(fixture.home, 'profiles', 'lifecycle')
    const source = join(fixture.home, 'lifecycle-bundle', 'plugin.mjs')
    const mounted = join(fixture.home, 'module-reloaded')
    const echo = join(fixture.home, 'config-echo')
    const original = readFileSync(source, 'utf8')
      .replace('void ctx.loader.await().then', 'ctx.appReady.onReady')
      + "\nexport const inject = ['hmr', 'appReady']\n"
    writeFileSync(source, original)
    const hmrPatch = [
      '- id: hmr',
      '  config:',
      `    root: [${JSON.stringify(join(fixture.home, 'lifecycle-bundle'))}]`,
      '    ignored: []',
      '    usePolling: true',
      '    debounce: 0',
      '',
    ].join('\n')
    const patch = join(dir, 'cordis.patch.yml')
    writeFileSync(patch, hmrPatch)
    const child = startProfileLifecycle(fixture)
    try {
      await waitForFile(fixture.settled)
      await withFileLock(join(dir, 'package.json'), async () => {
        writeFileSync(source, original.replace('  let active = true',
          `  writeFileSync(${JSON.stringify(mounted)}, 'mounted')\n  let active = true`))
        await writeFileAtomic(patch, hmrPatch
          + '- id: profile-lifecycle-fixture\n  config:\n    generation: configuration-reloaded\n', { mode: 0o600 })
        await waitForFile(mounted)
        await vi.waitFor(() => { expect(readFileSync(echo, 'utf8')).toBe('configuration-reloaded') }, { timeout: SPAWN_TIMEOUT_MS })
      })
      const replacedAgain = join(fixture.home, 'module-reloaded-again')
      writeFileSync(source, original.replace('  let active = true',
        `  writeFileSync(${JSON.stringify(replacedAgain)}, 'mounted')\n  let active = true`))
      await waitForFile(replacedAgain)
      expect(readFileSync(echo, 'utf8')).toBe('configuration-reloaded')
      const reconfiguredHmr = hmrPatch.replace('debounce: 0', 'debounce: 1')
      await writeFileAtomic(patch, reconfiguredHmr
        + '- id: profile-lifecycle-fixture\n  config:\n    generation: hmr-reconfigured\n', { mode: 0o600 })
      await vi.waitFor(() => { expect(readFileSync(echo, 'utf8')).toBe('hmr-reconfigured') }, { timeout: SPAWN_TIMEOUT_MS })
      await writeFileAtomic(patch, reconfiguredHmr, { mode: 0o600 })
      await vi.waitFor(() => { expect(readFileSync(echo, 'utf8')).toBe('bundle-default') }, { timeout: SPAWN_TIMEOUT_MS })
      requestProfileShutdown(child, fixture)
      const result = await child
      expect(result.exitCode).toBe(0)
    } catch (error) {
      child.kill('SIGKILL')
      const result = await child
      throw new Error(`${String(error)}\n${result.stderr}`, { cause: error })
    } finally {
      child.kill('SIGKILL')
      await child
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('hands the app arguments to the profile, which applies them before its rows start', async () => {
    const fixture = createStartupFixture()
    const child = startStartupProfile(fixture, ['--generation', 'flagged'])
    try {
      await waitForFile(fixture.ready)
      // The consumer started once, already carrying the flag value: the
      // launcher never saw --generation, and the app provider resolved it first.
      expect(readFileSync(fixture.echo, 'utf8')).toBe('flagged')
      requestProfileShutdown(child, fixture)
      expect((await child).exitCode).toBe(0)
    } finally {
      child.kill('SIGKILL')
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('starts a consumer on its composed value when the invocation carries no app arguments', async () => {
    const fixture = createStartupFixture()
    const child = startStartupProfile(fixture, [])
    try {
      await waitForFile(fixture.ready)
      expect(readFileSync(fixture.echo, 'utf8')).toBe('bundle-default')
      expect(existsSync(join(fixture.home, 'profiles', 'node_modules'))).toBe(false)
      requestProfileShutdown(child, fixture)
      expect((await child).exitCode).toBe(0)
    } finally {
      child.kill('SIGKILL')
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('keeps the app arguments across a user patch reload', async () => {
    // A live edit recomposes every row while the provider service remains
    // active, so each config expression reads the same invocation value (a
    // served port does not move back to its composed fallback).
    const fixture = createStartupFixture()
    const profilePatch = join(fixture.home, 'profiles', 'startup', 'cordis.patch.yml')
    const child = startStartupProfile(fixture, ['--generation', 'flagged'])
    try {
      // Both rows: the waiting one carries the flag value, and the witness is
      // what a reload will re-mount. They start independently, so neither
      // marker implies the other.
      await waitForFile(fixture.ready)
      await waitForFile(fixture.witness)
      expect(readFileSync(fixture.echo, 'utf8')).toBe('flagged')
      // An edit to an unrelated row: the witness re-mounts, which is how this
      // test knows the whole tree was recomposed.
      rmSync(fixture.witness)
      writeFileSync(profilePatch, [
        '- id: reload-witness',
        '  config:',
        '    generation: reloaded',
        '',
      ].join('\n'))
      await waitForFile(fixture.witness)
      expect(readFileSync(fixture.witness, 'utf8')).toBe('reloaded')
      expect(readFileSync(fixture.echo, 'utf8')).toBe('flagged')
      requestProfileShutdown(child, fixture)
      expect((await child).exitCode).toBe(0)
    } finally {
      child.kill('SIGKILL')
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it("prints the app's own help, starts none of its rows, and exits", async () => {
    const fixture = createStartupFixture()
    try {
      const result = await startStartupProfile(fixture, ['--help'])
      expect(result.exitCode).toBe(0)
      expect(result.stdout).toContain('Usage: fixture')
      expect(result.stdout).toContain('--generation')
      expect(existsSync(fixture.ready)).toBe(false)
    } finally {
      rmSync(fixture.home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('forwards CLI authentication and stdin through pnpm while preserving its exit code', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-plugin-interaction-'))
    try {
      const child = await execa(process.execPath, [orbitBin, 'plugin', '--profile', 'interactive', 'exec', process.execPath, '-e',
        "const fs = require('node:fs'); const input = fs.readFileSync(0, 'utf8'); const auth = ['NPM_TOKEN','NODE_AUTH_TOKEN','GH_TOKEN','GITHUB_TOKEN'].every(name => process.env[name] === 'fixture-auth'); process.stdout.write(JSON.stringify({ input, auth })); process.exit(42)",
      ], {
        input: 'fixture-input', timeout: SPAWN_TIMEOUT_MS, killSignal: 'SIGKILL', reject: false,
        env: { ORBIT_HARNESS_HOME: home, NPM_TOKEN: 'fixture-auth', NODE_AUTH_TOKEN: 'fixture-auth', GH_TOKEN: 'fixture-auth', GITHUB_TOKEN: 'fixture-auth' },
      })
      expect(child.exitCode).toBe(42)
      expect(child.stdout).toContain('{"input":"fixture-input","auth":true}')
    } finally { rmSync(home, { recursive: true, force: true }) }
  }, SPAWN_TIMEOUT_MS + 30_000)

  it('anchors a relative add spec to the invoking directory, not the profile', async () => {
    // `orbit-harness plugin --profile x add .` from a plugin checkout must install THAT
    // checkout — pnpm's cwd is the profile directory, so an un-anchored `.`
    // would self-link the profile.
    const home = mkdtempSync(join(tmpdir(), 'orbit-plugin-anchor-'))
    const checkout = mkdtempSync(join(tmpdir(), 'orbit-plugin-checkout-'))
    try {
      writeFileSync(join(checkout, 'package.json'), JSON.stringify({
        name: 'anchored-bundle',
        version: '1.0.0',
        orbit: { bundle: { patch: './cordis.patch.yml' } },
      }))
      writeFileSync(join(checkout, 'cordis.patch.yml'), '[]\n')
      const result = await execa(process.execPath, [orbitBin, 'plugin', '--profile', 'anchor', 'add', '.'], {
        cwd: checkout,
        input: '',
        timeout: SPAWN_TIMEOUT_MS,
        killSignal: 'SIGKILL',
        reject: false,
        env: { ORBIT_HARNESS_HOME: home },
      })
      expect(result.exitCode).toBe(0)
      const manifest = JSON.parse(readFileSync(join(home, 'profiles', 'anchor', 'package.json'), 'utf8')) as {
        dependencies: Record<string, string>
        orbit: { profile: { bundles: string[] } }
      }
      expect(Object.keys(manifest.dependencies)).toEqual(['anchored-bundle'])
      expect(manifest.orbit.profile.bundles).toContain('anchored-bundle')

      const removed = await runBuiltBin(
        ['plugin', '--profile', 'anchor', 'remove', 'anchored-bundle'],
        { ORBIT_HARNESS_HOME: home },
        checkout,
      )
      expect(removed.code).toBe(0)
      const afterRemove = JSON.parse(
        readFileSync(join(home, 'profiles', 'anchor', 'package.json'), 'utf8'),
      ) as {
        dependencies?: Record<string, string>
        orbit: { profile: { bundles: string[] } }
      }
      expect(Object.keys(afterRemove.dependencies ?? {})).toEqual([])
      expect(afterRemove.orbit.profile.bundles).not.toContain('anchored-bundle')
    } finally {
      rmSync(home, { recursive: true, force: true })
      rmSync(checkout, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS * 2 + 30_000)

  it('reconciles a real pnpm alias without reactivating it and keeps ordinary dependencies outside the bundle list', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-plugin-alias-'))
    try {
      const bundle = join(home, 'bundle-source')
      const library = join(home, 'library-source')
      mkdirSync(bundle)
      mkdirSync(library)
      writeFileSync(join(bundle, 'package.json'), JSON.stringify({
        name: 'original-bundle-name', version: '1.0.0', orbit: { bundle: { patch: './cordis.patch.yml' } },
      }))
      writeFileSync(join(bundle, 'cordis.patch.yml'), '[]\n')
      writeFileSync(join(library, 'package.json'), JSON.stringify({ name: 'ordinary-library', version: '1.0.0' }))
      const added = await runBuiltBin([
        'plugin', '--profile', 'alias', 'add', `bundle-alias@file:${bundle}`, `file:${library}`,
      ], { ORBIT_HARNESS_HOME: home }, home)
      expect(added.code).toBe(0)
      expect(added.stderr).toContain('ordinary-library declares no orbit.bundle — installed as a plain dependency, not a profile layer')
      const manifestPath = join(home, 'profiles', 'alias', 'package.json')
      const installed = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        dependencies: Record<string, string>
        orbit: { profile: { bundles: string[] } }
      }
      expect(Object.keys(installed.dependencies).sort()).toEqual(['bundle-alias', 'ordinary-library'])
      expect(installed.orbit.profile.bundles).toEqual(['@orbit/base', 'bundle-alias'])
      installed.orbit.profile.bundles = ['@orbit/base']
      writeFileSync(manifestPath, JSON.stringify(installed))
      const refreshed = await runBuiltBin(['plugin', '--profile', 'alias', 'root'], { ORBIT_HARNESS_HOME: home }, home)
      expect(refreshed.code).toBe(0)
      expect(refreshed.stderr).not.toContain('declares no orbit.bundle')
      const active = JSON.parse(readFileSync(manifestPath, 'utf8')) as { orbit: { profile: { bundles: string[] } } }
      expect(active.orbit.profile.bundles).toEqual(['@orbit/base'])
      const removed = await runBuiltBin(['plugin', '--profile', 'alias', 'remove', 'bundle-alias'], { ORBIT_HARNESS_HOME: home }, home)
      expect(removed.code).toBe(0)
      const remaining = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
        dependencies: Record<string, string>
        orbit: { profile: { bundles: string[] } }
      }
      expect(Object.keys(remaining.dependencies)).toEqual(['ordinary-library'])
      expect(remaining.orbit.profile.bundles).toEqual(['@orbit/base'])
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it('keeps existing dependencies inactive when package metadata gains a bundle declaration', async () => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-plugin-update-'))
    try {
      const profileDir = join(home, 'profiles', 'up')
      const installed = join(profileDir, 'node_modules', 'late-bundle')
      mkdirSync(installed, { recursive: true })
      writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
        name: 'orbit-profile-up',
        private: true,
        dependencies: { 'late-bundle': 'file:./late-bundle' },
        orbit: { profile: { bundles: ['@orbit/base'] } },
      }))
      writeFileSync(join(profileDir, 'cordis.patch.yml'), '[]\n')
      // v1: no orbit manifest — a plain dependency.
      writeFileSync(join(installed, 'package.json'), JSON.stringify({ name: 'late-bundle', version: '1.0.0' }))
      const first = await runBuiltBin(['plugin', '--profile', 'up', 'root'], { ORBIT_HARNESS_HOME: home })
      expect(first.code).toBe(0)
      let manifest = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8')) as { orbit: { profile: { bundles: string[] } } }
      expect(manifest.orbit.profile.bundles).toEqual(['@orbit/base'])
      // v2: the installed package now declares orbit.bundle (an update landed).
      writeFileSync(join(installed, 'package.json'), JSON.stringify({
        name: 'late-bundle', version: '2.0.0', orbit: { bundle: { patch: './cordis.patch.yml' } },
      }))
      writeFileSync(join(installed, 'cordis.patch.yml'), '[]\n')
      const second = await runBuiltBin(['plugin', '--profile', 'up', 'root'], { ORBIT_HARNESS_HOME: home })
      expect(second.code).toBe(0)
      manifest = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8')) as { orbit: { profile: { bundles: string[] } } }
      expect(manifest.orbit.profile.bundles).toEqual(['@orbit/base'])
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }, SPAWN_TIMEOUT_MS * 2 + 30_000)

  describe('config dump', () => {
    let home: string
    beforeEach(() => { home = mkdtempSync(join(tmpdir(), 'orbit-dump-bin-')) })
    afterEach(() => { rmSync(home, { recursive: true, force: true }) })

    it('prints the web profile bundle layers without a user layer', async () => {
      const { stdout, code, stderr } = await runBuiltBin(['web', '--dump-default-config'], { ORBIT_HARNESS_HOME: home })
      expect(code).toBe(0)
      expect(stderr).toBe('')
      expect(stdout).toContain("name: '@orbit/agent-loop'")
      expect(stdout).toContain('# == @orbit/base')
      expect(stdout).toContain("name: '@orbit/host-webserver'")
      expect(existsSync(join(home, 'profiles', 'node_modules'))).toBe(false)
    }, SPAWN_TIMEOUT_MS + 30_000)

    it('creates a custom profile from a shipped template before printing it', async () => {
      const { stdout, code, stderr } = await runBuiltBin(
        ['--profile', 'rescue', '--from-default-profile', 'web', '--dump-default-config'],
        { ORBIT_HARNESS_HOME: home },
      )
      expect(code).toBe(0)
      expect(stderr).toBe('')
      expect(stdout).toContain('# == @orbit/web-app')
      expect(existsSync(join(home, 'profiles', 'rescue', 'package.json'))).toBe(true)
    }, SPAWN_TIMEOUT_MS + 30_000)

    it('rejects an unknown source before creating the target profile', async () => {
      const { stdout, code, stderr } = await runBuiltBin(
        ['--profile', 'rescue', '--from-default-profile', 'unknown', '--dump-default-config'],
        { ORBIT_HARNESS_HOME: home },
      )
      expect(code).toBe(1)
      expect(stdout).toBe('')
      expect(stderr).toContain('unknown default profile "unknown"')
      expect(stderr).toContain('"web"')
      expect(existsSync(join(home, 'profiles', 'rescue'))).toBe(false)
    }, SPAWN_TIMEOUT_MS + 30_000)

    it('prints the headless profile without Host or browser layers', async () => {
      const { stdout, code, stderr } = await runBuiltBin(
        ['--profile', 'headless', '--dump-default-config'],
        { ORBIT_HARNESS_HOME: home },
      )
      expect(code).toBe(0)
      expect(stderr).toBe('')
      expect(stdout).toContain("name: '@orbit/headless'")
      expect(stdout).not.toMatch(/name: '@orbit\/host-/)
      expect(stdout).not.toContain("name: '@orbit/web-app'")
      expect(stdout).not.toMatch(/name: '@orbit\/client-/)
    }, SPAWN_TIMEOUT_MS + 30_000)

    it('prints the exact standalone sdk-minimal tree without orbit-base', async () => {
      const { stdout, code, stderr } = await runBuiltBin(
        ['--profile', 'sdk-minimal', '--dump-default-config'],
        { ORBIT_HARNESS_HOME: home },
      )
      expect(code).toBe(0)
      expect(stderr).toBe('')
      const rows = parseEntryYaml(stdout) as Array<{ id?: string; name?: string }>
      expect(rows.map(row => [row.id, row.name])).toEqual([
        ['sdk-app-startup', '@orbit/sdk-app'],
        ['sdk-jsonrpc-server', '@orbit/sdk-jsonrpc-server'],
        ['hosted-llm-api-extensions', '@orbit/hosted-llm-api-extensions'],
        ['session-log-hosted', '@orbit/session-log-hosted'],
        ['plugin-package-inventory-hosted', '@orbit/plugin-package-inventory-hosted'],
        ['hosted-auth', '@orbit/hosted-auth'],
        ['llm-hosted', '@orbit/llm-hosted-api-key'],
        ['sandbox', '@orbit/sandbox-local'],
        ['filesystem', '@orbit/fs-local'],
        ['attachment-local', '@orbit/attachment-local'],
        ['tool-fs', '@orbit/tool-fs'],
        ['working-directory', '@orbit/working-directory'],
        ['working-directory-context', '@orbit/working-directory-context'],
        ['session-projection', '@orbit/session-projection'],
        ['token-meter', '@orbit/token-meter'],
        ['compaction-basic', '@orbit/compaction-basic'],
        ['image-offload', '@orbit/compaction-image-offload'],
        ['sandbox-policy', '@orbit/sandbox-policy'],
        ['subprocess', '@orbit/subprocess-local'],
        ['pty', '@orbit/terminal'],
        ['terminal-bash', '@orbit/terminal-bash'],
        ['terminal-pwsh', '@orbit/terminal-bash'],
        ['timer', '@orbit/cordis-plugin-timer'],
        ['llm', '@orbit/llm'],
        ['session', '@orbit/session-store'],
        ['session-title', '@orbit/session-title'],
        ['system-prompt', '@orbit/system-prompt'],
        ['tools', '@orbit/tools'],
        ['tool-registry-native', '@orbit/tool-registry-native'],
        ['mcp-resources', '@orbit/mcp-resources'],
        ['agent', '@orbit/agent'],
        ['llm-retry', '@orbit/llm-retry'],
        ['jobs', '@orbit/jobs-local'],
        ['agent-loop', '@orbit/agent-loop'],
        ['persistent-bash', '@orbit/tool-bash-persistent'],
        ['persistent-pwsh', '@orbit/tool-pwsh-persistent'],
        ['sessions', '@orbit/session-persistence-jsonl'],
        ['session-data-persisted', '@orbit/session-data-persisted'],
        ['session-checkpoint-policy', '@orbit/session-checkpoint-policy'],
      ])
      expect(stdout).toContain('# == @orbit/sdk-minimal')
      expect(stdout).not.toContain('@orbit/base')
      expect(stdout).not.toContain('@orbit/web-app')
    }, SPAWN_TIMEOUT_MS * 2 + 30_000)

    it('composes the profile user layer and a --patch overlay in order', async () => {
      // Auto-init the web profile first, then write its user layer.
      const init = await runBuiltBin(['web', '--dump-default-config'], { ORBIT_HARNESS_HOME: home })
      expect(init.code).toBe(0)
      const profilePatch = join(home, 'profiles', 'web', 'cordis.patch.yml')
      writeFileSync(profilePatch, [
        '- id: agent-loop',
        '  config:',
        '    maxParallelToolCalls: 4',
        '- id: absent-row',
        '  config:',
        '    x: 1',
        '',
      ].join('\n'))
      const overlay = join(home, 'overlay.cordis.yml')
      writeFileSync(overlay, [
        '- id: agent-loop',
        '  config:',
        '    maxParallelToolCalls: 7',
        '',
      ].join('\n'))
      const { stdout, code, stderr } = await runBuiltBin(
        ['--profile', 'web', '--patch', overlay, '--dump-config'],
        { ORBIT_HARNESS_HOME: home },
      )
      expect(code).toBe(0)
      expect(stdout).toContain('maxParallelToolCalls: 7')
      expect(stdout).not.toContain('maxParallelToolCalls: 4')
      // Both layers patched the row; the comment lists them in application order.
      expect(stdout).toContain(`patched by ${profilePatch}, ${overlay}`)
      expect(stderr).toContain('patch: entry "absent-row" not found')
    }, SPAWN_TIMEOUT_MS * 2 + 30_000)
  })
})
