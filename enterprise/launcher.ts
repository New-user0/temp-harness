import { loadLayeredEnv } from '@orbit/app-boot'
import { runProfile } from './profile-boot.ts'

const args = process.argv.slice(2)
const profile = args[0] === '--profile' ? args.splice(0, 2)[1] : 'enterprise'
if (profile !== 'enterprise' && !(profile === 'enterprise-session' && process.send)) {
  throw new Error('Only the enterprise profile and its IPC session worker are available.')
}
await runProfile({ profile, args, environment: loadLayeredEnv('orbit'), patchFiles: [] })
