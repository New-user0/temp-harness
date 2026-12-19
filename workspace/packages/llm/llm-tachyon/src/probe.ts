/** Run a synthetic prompt through the same adapter, pinned to one physical model per call. */
import { createLaunchEnvironmentSnapshot } from '@orbit/launch-environment'
import { LlmError } from '@orbit/llm'
import { Config, resolveConfig } from './config.ts'
import { Gateway } from './gateway.ts'
import { TachyonAdapter } from './adapter.ts'

export async function* probeTachyon(env: Record<string, string>, all: boolean) {
  const snapshot = createLaunchEnvironmentSnapshot([{ source: 'process', values: env }])
  const config = resolveConfig(Config({
    models: JSON.parse(env.ORBIT_TACHYON_MODELS || '[]'),
    routes: JSON.parse(env.ORBIT_TACHYON_ROUTES || '{}'),
    usecaseId: env.TACHYON_USECASE_ID || '',
    certPath: env.TACHYON_CERT_PATH || '',
    clientId: env.TACHYON_CLIENT_ID || '',
    tokenTimeoutMs: Number(env.TACHYON_APIGEE_TIMEOUT || 60) * 1000,
    refreshMarginMs: Number(env.TACHYON_APIGEE_REFRESH_AHEAD || 300) * 1000,
    timeoutMs: Number(env.ORBIT_TACHYON_PRIMARY_TIMEOUT_S) * 1000,
    temperature: Number(env.ORBIT_TACHYON_TEMPERATURE),
  }), snapshot)
  const gateway = new Gateway(config, undefined, env)
  try {
    const adapter = new TachyonAdapter(config, gateway)
    const primary = config.routes.primary?.[0] ?? config.models[0]?.id
    for (const model of config.models) {
      if (!all && model.id !== primary) continue
      try {
        const stream = adapter.stream({
          provider: 'tachyon', model: model.id, maxTokens: Math.min(64, model.maxTokens),
          messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with the single word OK.' }] }],
        })
        let received = false
        for await (const chunk of stream) if (chunk.type === 'text-delta' && chunk.text.trim()) received = true
        yield { id: model.id, status: received ? 'OK' : 'EMPTY_RESPONSE' }
      } catch (error) {
        const status = error instanceof LlmError ? error.code : 'UNKNOWN'
        yield { id: model.id, status }
        if (status === 'AUTH' || status === 'MISSING_CREDENTIAL') return
      }
    }
  } finally {
    await gateway.close()
  }
}
