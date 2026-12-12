import { join } from 'node:path'
import { clearAmbientProxyEnv } from '../../../../../../scripts/test-proxy-environment.ts'

/** Isolate SDK profile processes from ambient profile, runtime and Node loader settings. */
export function profileEnvironment(root: string, baseUrl: string): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('ORBIT_HARNESS_')))
  Object.assign(env, {
    ORBIT_HARNESS_PERMISSION_MODE: 'danger-full-access', ORBIT_HARNESS_TELEMETRY_DISABLED: '1',
    ORBIT_HARNESS_AGENTS_HOME: join(root, 'agents'), ORBIT_HARNESS_PRIMARY_RUNTIME: '',
    HOSTED_API_KEY: 'keyless-profile-test', HOSTED_BASE_URL: baseUrl,
    NODE_OPTIONS: '', NODE_PATH: '',
  })
  clearAmbientProxyEnv(env)
  return env
}
