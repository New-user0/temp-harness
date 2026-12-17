// Explicit opt-in live call. The prompt is synthetic and no MCP tools are supplied.
import { spawnSync } from 'node:child_process'
import { settings } from './check-env.mjs'
import { sdkProcess } from './workspace/packages/llm/llm-tachyon/src/sdk-process.ts'

if (process.exitCode) process.exit(process.exitCode)
if (settings.TACHYON_TRANSPORT !== 'sdk') {
  console.error('This check requires the Tachyon SDK transport.')
  process.exit(1)
}
const models = JSON.parse(settings.ORBIT_TACHYON_MODELS)
const routes = JSON.parse(settings.ORBIT_TACHYON_ROUTES || '{}')
const primary = routes.primary?.[0] ?? models[0].id
const ids = process.argv.includes('--all') ? models.map(model => model.id) : [primary]
const { executable, args, env } = sdkProcess(settings)
for (const id of ids) {
  const model = models.find(m => m.id === id)
  const timeout = Number(settings.ORBIT_TACHYON_PRIMARY_TIMEOUT_S)
  const body = {
    model: id, messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
    temperature: Number(settings.ORBIT_TACHYON_TEMPERATURE),
    [model.maxTokensField || 'max_completion_tokens']: Math.min(64, model.maxTokens),
  }
  const probe = spawnSync(executable, [...args, '--probe'], {
    env, encoding: 'utf8', timeout: Math.min(2147483647, timeout * 1000 + 15000), windowsHide: true,
    input: JSON.stringify({ body, timeout, tier: 'primary' }) + '\n',
  })
  const result = probe.status === 0 ? probe.stdout.trim() : 'SDK_ERROR'
  if (result === 'OK') console.log(id + ' returned a completion.')
  else {
    const safe = ['AUTH', 'SERVER', 'TIMEOUT', 'RATE_LIMIT', 'TRANSPORT', 'CONTENT_REFUSED', 'EMPTY_RESPONSE']
    console.error(id + ' failed (' + (safe.includes(result) ? result : 'SDK_ERROR') + ').')
    process.exitCode = 1
    if (result === 'AUTH') break
  }
}
