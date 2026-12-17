import { readFileSync } from 'node:fs'

// Only map the fields used by this integration. Do not import the other app's environment.
const fields = ['APIGEE_URL', 'CHAT_COMPLETION_BASE_URL', 'USECASE_ID', 'API_KEY',
  'CONSUMER_KEY', 'CONSUMER_SECRET', 'CERT_PATH', 'CERT_B64', 'USE_API_GATEWAY', 'SUBMISSION_BASE_URL']

export function tachyonSettings(file, env) {
  const values = { ...file, ...env }
  for (const suffix of fields) {
    const name = 'TACHYON_' + suffix
    const alias = 'DDA_TACHYON__' + suffix
    const value = env[name] || env[alias] || file[name] || file[alias]
    if (value !== undefined) values[name] = value
  }
  // Existing direct HTTP installations remain compatible. New templates select the SDK explicitly.
  values.TACHYON_TRANSPORT ||= fields.some(s => values['DDA_TACHYON__' + s]) ? 'sdk' : 'http'
  values.TACHYON_USE_API_GATEWAY ||= 'true'
  values.ORBIT_TACHYON_ATTEMPTS ||= values.DDA_LLM__MAX_MODELS_PER_CALL || '2'
  values.ORBIT_TACHYON_PRIMARY_TIMEOUT_S ||= values.DDA_LLM__PRIMARY_TIMEOUT_S || '120'
  values.ORBIT_TACHYON_FAST_TIMEOUT_S ||= values.DDA_LLM__FAST_TIMEOUT_S || '30'
  values.ORBIT_TACHYON_TEMPERATURE ||= values.DDA_LLM__TEMPERATURE || '0.3'
  values.ORBIT_TACHYON_CONCURRENCY ||= values.DDA_LLM__MAX_CONCURRENT || '4'
  return values
}

export function configureModels(e, config) {
  if (config !== undefined && (!config || !Array.isArray(config.models)
    || Object.keys(config).some(k => !['models', 'routes'].includes(k)))) {
    throw new Error('Check models.json. Supply models and optional routes.')
  }
  const hasSelection = ['PRIMARY','FAST','REVIEW'].some(tier =>
    e['DDA_LLM__' + tier + '_MODEL'] || e['DDA_LLM__' + tier + '_FALLBACK_MODELS'])
  if (hasSelection && !e.ORBIT_TACHYON_MODELS && !e.ORBIT_TACHYON_ROUTES) {
    const catalog = JSON.parse(readFileSync(new URL('./config/model-capabilities.json', import.meta.url), 'utf8'))
    function chain(tier) {
      const first = e['DDA_LLM__' + tier + '_MODEL']?.trim()
      let rest
      try { rest = JSON.parse(e['DDA_LLM__' + tier + '_FALLBACK_MODELS'] || '[]') }
      catch { throw new Error('Invalid JSON for ' + tier + ' fallbacks') }
      if (!Array.isArray(rest) || rest.some(v => typeof v !== 'string' || !v.trim()) || (!first && rest.length))
        throw new Error('Check the ' + tier + ' model and fallback array')
      if (first) return [first, ...rest]
      if (tier === 'REVIEW') return undefined
      return config?.routes?.[tier.toLowerCase()]
    }
    const primary = chain('PRIMARY')
    const fast = chain('FAST')
    if (!primary?.length || !fast?.length) throw new Error('Supply both primary and fast model selections')
    const review = chain('REVIEW') ?? primary
    const ids = [...new Set([...primary, ...fast, ...review])]
    const models = ids.map(id => {
      const configured = config?.models.find(m => m?.id === id)
      if (configured) return configured
      if (!Object.hasOwn(catalog, id)) throw new Error('Add the selected model and its verified limits to models.json')
      return { id, ...catalog[id], streaming: false, tools: true }
    })
    const limits = new Map(models.map(m => [m.id, m.maxTokens]))
    const long = [...new Set([...primary, ...fast])].sort((a, b) => limits.get(b) - limits.get(a))
    e.ORBIT_TACHYON_MODELS = JSON.stringify(models)
    e.ORBIT_TACHYON_ROUTES = JSON.stringify({ primary, fast, review, summary: fast, long })
  } else if (config) {
    e.ORBIT_TACHYON_MODELS ??= JSON.stringify(config.models)
    if (config.routes !== undefined) e.ORBIT_TACHYON_ROUTES ??= JSON.stringify(config.routes)
  }
}
