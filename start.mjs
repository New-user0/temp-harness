import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// The portal forks this entry again with an IPC channel for each session.
// Workers inherit their validated settings and per-account home from the parent.
if (!process.send) {
  const args = process.argv.slice(2)
  const local = args[0] === '--local'
  // Mode selection is a launcher decision. Configuration files cannot enable local auth.
  process.env.ORBIT_LOCAL_MODE = local ? '1' : '0'
  if (args[0] === '--demo') {
    process.argv.splice(2, 1)
    const demoHome = process.env.ORBIT_DEMO_HOME
    for (const key of Object.keys(process.env)) {
      if (/^(ORBIT_|TACHYON_)/i.test(key)) delete process.env[key]
    }
    process.env.ORBIT_ENTERPRISE_DEMO = '1'
    process.env.ORBIT_HARNESS_HOME = resolve(demoHome || '.runtime/demo')
    console.log('Orbit local demo. Mock identities and replies only.')
  } else if (!args.includes('--help') && !args.includes('-h')) {
    const { settings } = await import('./check-env.mjs')
    if (process.exitCode) process.exit(process.exitCode)
    // Preflight has installed the CA. Workers only need the absolute path.
    delete process.env.TACHYON_CERT_B64
    delete process.env.DDA_TACHYON__CERT_B64
    for (const key of ['ORBIT_CONFIG_DIR', 'ORBIT_KNOWLEDGE_CONTEXT', 'ORBIT_TACHYON_MODELS', 'ORBIT_TACHYON_ROUTES']) {
      if (settings[key] !== undefined) process.env[key] = settings[key]
    }
    for (const [key, value] of Object.entries(settings)) {
      if (/^(TACHYON_|ORBIT_TACHYON_)/.test(key)) process.env[key] = value
    }
    if (local) {
      process.argv.splice(2, 1)
      // Only import application settings. The standalone process does not use
      // the user's global profile, shell overrides or enterprise portal login.
      for (const [key, value] of Object.entries(settings)) {
        if (/^(TACHYON_|ORBIT_|[A-Z0-9_]+_MCP_)/.test(key)) process.env[key] = value
      }
      process.env.ORBIT_HARNESS_HOME = resolve(settings.ORBIT_LOCAL_HOME || '.runtime/local')
      process.env.ORBIT_HOST = '127.0.0.1'
      console.log('Orbit local mode. Tachyon and local conversation storage.')
    }
    process.env.ORBIT_ENTERPRISE_DEMO = '0'
  }

  if (!existsSync(resolve(import.meta.dirname, 'workspace/apps/cli/lib/bin.js'))) {
    const pnpm = process.env.npm_execpath
    if (!pnpm) throw new Error('Run pnpm build before starting directly with Node.')
    console.log('Building Orbit for the first start...')
    if (/\.[cm]?js$/i.test(pnpm)) {
      execFileSync(process.execPath, [pnpm, 'run', 'build'], { cwd: import.meta.dirname, stdio: 'inherit' })
    } else {
      execFileSync(pnpm, ['run', 'build'], { cwd: import.meta.dirname, stdio: 'inherit' })
    }
  }
  if (local || process.env.ORBIT_ENTERPRISE_DEMO === '1') await import('./demo/build.mjs')
}
await import('./workspace/apps/cli/lib/bin.js')
