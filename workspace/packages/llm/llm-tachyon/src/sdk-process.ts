/** Plain Node module also used by preflight before the TypeScript build. */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export function sdkProcess(values: NodeJS.ProcessEnv) {
  const env: NodeJS.ProcessEnv = {}
  // Explicitly exclude portal, MCP, database and unrelated provider credentials.
  for (const [key, value] of Object.entries(process.env)) {
    if (/^(PATH|SystemRoot|windir|TEMP|TMP|TMPDIR|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|LANG|LC_ALL|VIRTUAL_ENV|LD_LIBRARY_PATH|NO_PROXY|HTTPS_PROXY)$/i.test(key)) {
      env[key] = value
    }
  }
  for (const key of ['APIGEE_URL', 'CHAT_COMPLETION_BASE_URL', 'CONSUMER_KEY', 'CONSUMER_SECRET',
    'API_KEY', 'USECASE_ID', 'CERT_PATH', 'CERT_B64']) {
    const value = values['TACHYON_' + key]
    if (value) env['TACHYON_' + key] = value
  }
  env.TACHYON_USE_API_GATEWAY = 'true'
  if (values.TACHYON_SUBMISSION_BASE_URL) {
    env.SUBMISSION_RESPONSE_URL = values.TACHYON_SUBMISSION_BASE_URL
    env.INTERVAL_BETWEEN_SUBMISSION_CALLS = '5'
    env.SUBMISSION_RESPONSE_TIMEOUT = '800'
  }
  return {
    executable: values.ORBIT_TACHYON_PYTHON || (process.platform === 'win32' ? 'python' : 'python3'),
    args: ['-I', '-X', 'utf8', '-u', fileURLToPath(new URL('../sdk_worker.py', import.meta.url))],
    env,
  }
}

export function checkSdk(values: NodeJS.ProcessEnv) {
  const { executable, args, env } = sdkProcess(values)
  const check = spawnSync(executable, [...args, '--check'], { env, timeout: 30000, windowsHide: true, stdio: 'ignore' })
  switch (check.status) {
    case 0: return
    case 10: return 'The Tachyon SDK requires Python 3.12 or later.'
    case 11: return 'Install tachyon-sdk[langchain-client]==3.0.601 in the selected Python environment.'
    case 12: return 'Check TACHYON_CERT_PATH or TACHYON_CERT_B64. Supply a readable CA bundle.'
    default: return 'Cannot start the Tachyon SDK. Check the Python environment and ORBIT_TACHYON_PYTHON.'
  }
}
