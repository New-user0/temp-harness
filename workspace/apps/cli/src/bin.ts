import { createLaunchEnvironmentSnapshot } from '@orbit/launch-environment'
import { loadLayeredEnv } from '@orbit/app-boot'
import { runProfile } from './profile-boot.ts'

const args = process.argv.slice(2)
const profile = args[0] === '--profile' ? args.splice(0, 2)[1] : 'enterprise'
if (profile !== 'enterprise' && !(profile === 'enterprise-session' && process.send)) {
  throw new Error('Only the enterprise profile and its IPC session worker are available.')
}
// Local settings are validated at entry. Never merge another home into a standalone session.
const environment = process.env.ORBIT_ENTERPRISE_DEMO === '1' || process.env.ORBIT_LOCAL_MODE === '1'
  ? createLaunchEnvironmentSnapshot([{ source: 'process', values: { ...process.env } as Record<string, string> }])
  : loadLayeredEnv('orbit')
await runProfile({ profile, args, environment, patchFiles: [] })
