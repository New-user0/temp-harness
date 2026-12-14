import { createLaunchEnvironmentSnapshot } from '@orbit/launch-environment'
import { loadLayeredEnv } from '@orbit/app-boot'
import { runProfile } from './profile-boot.ts'

const args = process.argv.slice(2)
const profile = args[0] === '--profile' ? args.splice(0, 2)[1] : 'enterprise'
if (profile !== 'enterprise' && !(profile === 'enterprise-session' && process.send)) {
  throw new Error('Only the enterprise profile and its IPC session worker are available.')
}
// Demo mode must never load credentials or domain tools from .env files.
const environment = process.env.ORBIT_ENTERPRISE_DEMO === '1'
  ? createLaunchEnvironmentSnapshot([{ source: 'process', values: { ...process.env } as Record<string, string> }])
  : loadLayeredEnv('orbit')
await runProfile({ profile, args, environment, patchFiles: [] })
