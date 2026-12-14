import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

// The portal forks this entry again with an IPC channel for each session.
// Workers inherit their validated settings and per-account home from the parent.
if (!process.send) {
  const args = process.argv.slice(2)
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
    await import('./check-env.mjs')
    if (process.exitCode) process.exit(process.exitCode)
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
  if (process.env.ORBIT_ENTERPRISE_DEMO === '1') await import('./demo/build.mjs')
}
await import('./workspace/apps/cli/lib/bin.js')
