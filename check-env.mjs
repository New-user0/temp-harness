/** Run from an Orbit checkout. Default checks never contact a service. */
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

import { parseEnv } from 'node:util'
import { configureModels, tachyonSettings } from './tachyon-settings.mjs'
import { prepareGatewayCA } from './workspace/packages/llm/llm-tachyon/src/certificate.ts'
import { loadServers, knowledgeContext, readConfig } from './workspace/packages/mcp/mcp-manager/src/settings.ts'

// Validate before starting any workers. Never print credential values.
const local = process.argv[2] === '--local'
const file = local ? process.env.ORBIT_LOCAL_ENV_FILE || '.env.local' : '.env'
export const settings = tachyonSettings(existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}, process.env)
const e = settings
const issues = []
e.ORBIT_CONFIG_DIR = resolve(e.ORBIT_CONFIG_DIR || 'config')
const active = []
function required(key) {
  if (!e[key]?.trim()) issues.push('Supply ' + key)
  return e[key]?.trim() || ''
}
function url(key, origin = false, query = false) {
  const raw = required(key)
  if (!raw) return
  const value = URL.parse(raw)
  if (!value || value.protocol !== 'https:' || value.username || value.password || value.hash ||
      (!query && /[?#]/.test(raw)) || (origin && value.origin !== raw) || value.hostname.endsWith('.invalid')) {
    issues.push('Check HTTPS setting ' + key + (origin ? ' (origin only)' : ''))
  }
}
function json(key, fallback) {
  if (!e[key]) return fallback
  try { return JSON.parse(e[key]) } catch { issues.push('Invalid JSON in ' + key); return fallback }
}
function whole(value) { return Number.isSafeInteger(value) && value >= 1 && value <= 2147483647 }
function check() {
  if (e.ORBIT_ENTERPRISE_DEMO !== undefined || e.ORBIT_ENTERPRISE_USER_KEY !== undefined)
    issues.push('Unset ORBIT_ENTERPRISE_DEMO and ORBIT_ENTERPRISE_USER_KEY for real mode')
  if (e.ORBIT_PORT !== undefined && (!whole(Number(e.ORBIT_PORT)) || +e.ORBIT_PORT > 65535))
    issues.push('Set ORBIT_PORT to a port between 1 and 65535')
  if (e.ORBIT_HOST !== undefined && !e.ORBIT_HOST.trim()) issues.push('Supply ORBIT_HOST or omit it for loopback')
  if (!local) {
    url('ORBIT_PORTAL_ORIGIN', true)
    url('ORBIT_PING_USERINFO_URL', false, true)
    const uri = required('ORBIT_MONGO_URI')
    if (uri && !/^mongodb(?:\+srv)?:\/\/[^ ]+$/u.test(uri)) issues.push('Invalid MongoDB URI prefix or spaces')
  }
  url('TACHYON_APIGEE_URL')
  url('TACHYON_CHAT_COMPLETION_BASE_URL')
  if (/\/chat\/completions\/?$/i.test(e.TACHYON_CHAT_COMPLETION_BASE_URL)) issues.push('Remove /chat/completions from the base URL')
  for (const key of ['TACHYON_CONSUMER_KEY','TACHYON_CONSUMER_SECRET','TACHYON_API_KEY','TACHYON_USECASE_ID']) required(key)
  if (e.TACHYON_USE_API_GATEWAY.toLowerCase() !== 'true') issues.push('Real Tachyon requires TACHYON_USE_API_GATEWAY=true')
  if (e.TACHYON_TOKEN_AUTH && e.TACHYON_TOKEN_AUTH !== 'basic') issues.push('Remove TACHYON_TOKEN_AUTH. Apigee uses Basic client authentication.')
  if (!e.TACHYON_CERT_PATH?.trim() && !e.TACHYON_CERT_B64?.trim() && e.TACHYON_TRANSPORT !== 'http') {
    required('TACHYON_CERT_PATH')
  } else {
    try {
      if (e.TACHYON_CERT_PATH?.trim()) e.TACHYON_CERT_PATH = resolve(e.TACHYON_CERT_PATH)
      prepareGatewayCA(e.TACHYON_CERT_PATH, e.TACHYON_CERT_B64)
      delete e.TACHYON_CERT_B64
      delete e.DDA_TACHYON__CERT_B64
    } catch (error) { issues.push(error.message) }
  }
  if (e.TACHYON_SUBMISSION_BASE_URL) {
    url('TACHYON_SUBMISSION_BASE_URL')
    if (!e.TACHYON_SUBMISSION_BASE_URL.endsWith('/')) issues.push('End TACHYON_SUBMISSION_BASE_URL with a slash')
  }
  for (const key of ['TACHYON_APIGEE_TIMEOUT', 'TACHYON_APIGEE_REFRESH_AHEAD']) {
    if (e[key] !== undefined && !(key.endsWith('_AHEAD') && e[key] === '0') && !whole(Number(e[key]) * 1000))
      issues.push('Check seconds for ' + key)
  }
  if (/[^\x20-\x7e]/.test((e.TACHYON_CLIENT_ID || '') + (e.TACHYON_USECASE_ID || '')))
    issues.push('Check the Tachyon use case and client ID')
  if (e.NODE_EXTRA_CA_CERTS && !existsSync(e.NODE_EXTRA_CA_CERTS)) issues.push('Missing file for NODE_EXTRA_CA_CERTS')
  for (const key of ['ORBIT_TACHYON_PRIMARY_TIMEOUT_S','ORBIT_TACHYON_FAST_TIMEOUT_S']) {
    if (!whole(Number(e[key]) * 1000)) issues.push('Check timeout in seconds for ' + key)
  }
  for (const key of ['ORBIT_TACHYON_ATTEMPTS','ORBIT_TACHYON_CONCURRENCY']) {
    if (!whole(Number(e[key]))) issues.push('Use a positive integer for ' + key)
  }
  if (!(+e.ORBIT_TACHYON_TEMPERATURE >= 0 && +e.ORBIT_TACHYON_TEMPERATURE <= 2))
    issues.push('Tachyon temperature must be between 0 and 2')
  for (const key of ['ORBIT_DOMAIN_PARALLELISM','ORBIT_SUMMARY_TOKENS','ORBIT_MAX_CONNECTIONS','ORBIT_AUTH_TIMEOUT_MS','ORBIT_AUTH_REFRESH_MS','ORBIT_IDLE_MS','ORBIT_MAX_FRAME_BYTES']) {
    if (e[key] !== undefined && !whole(Number(e[key]))) issues.push('Use a positive integer for ' + key)
  }
  if (+e.ORBIT_DOMAIN_PARALLELISM > 8) issues.push('ORBIT_DOMAIN_PARALLELISM is limited to eight')
  const threshold = Number(e.ORBIT_COMPACT_THRESHOLD || 0.8)
  const retain = Number(e.ORBIT_COMPACT_RETAIN || 0.16)
  if (!(retain >= 0 && retain < threshold && threshold <= 1)) issues.push('Check compaction ratios. Use 0.8 and 0.16 to start.')
  try {
    configureModels(e, readConfig(e.ORBIT_CONFIG_DIR, 'models.json'))
    e.ORBIT_KNOWLEDGE_CONTEXT = knowledgeContext(e.ORBIT_CONFIG_DIR)
    active.push(...loadServers(e.ORBIT_CONFIG_DIR, local, e).map(server => server.name))
  } catch (error) { issues.push(error.message) }
  const models = json('ORBIT_TACHYON_MODELS', [])
  const routes = json('ORBIT_TACHYON_ROUTES', {})
  const ids = new Map()
  const tiers = ['primary','fast','summary','review','long']
  if (!Array.isArray(models) || !models.length) issues.push('Supply a nonempty ORBIT_TACHYON_MODELS array')
  else for (const [index,m] of models.entries()) {
    if (typeof m?.id !== 'string' || !m.id.trim() || ['auto','approved-a','approved-b',...tiers].includes(m.id) ||
        ids.has(m.id) || !whole(m.contextWindow) || !whole(m.maxTokens) || m.contextWindow <= m.maxTokens ||
        (m.maxTokensField !== undefined && !['max_tokens','max_completion_tokens'].includes(m.maxTokensField)) ||
        ['tools','streaming'].some(k => m[k] !== undefined && typeof m[k] !== 'boolean')) {
      issues.push('Replace sample IDs and check capabilities and limits for model ' + (index + 1))
    } else ids.set(m.id,m)
  }
  if (!routes || typeof routes !== 'object' || Array.isArray(routes)) issues.push('Routes must be a JSON object')
  else if (ids.size) {
    for (const [tier,list] of Object.entries(routes)) {
      if (!tiers.includes(tier) || !Array.isArray(list) || !list.length || list.length !== new Set(list).size || list.some(k => !ids.has(k)))
        issues.push('Check route names, duplicate IDs and model references')
    }
    if (!issues.length) {
      const chain = name => (routes[name] ?? routes.primary ?? [...ids.keys()]).map(id => ids.get(id))
      if (!chain('primary').some(m => m.tools !== false)) issues.push('The primary route needs tool support for investigations')
      const n = Number(e.ORBIT_SUMMARY_TOKENS || 2048)
      const all = [...chain('primary'), ...chain('summary'), ...chain('fast')]
      if (chain('summary').some(m => m.maxTokens < n) || n + Math.min(...all.map(m => m.maxTokens)) >= Math.min(...all.map(m => m.contextWindow))) issues.push('Summary budget exceeds model capacity')
    }
  }
  if (!issues.length) console.log((local ? 'Local' : 'Enterprise') + ' settings passed. Models ' + ids.size + '. Configured sources ' + (active.join(', ') || 'none') + '.')
}
async function checkMongo() {
  const require = createRequire(resolve('workspace/packages/session/session-persistence-mongo/package.json'))
  const { MongoClient } = require('mongodb')
  const client = new MongoClient(e.ORBIT_MONGO_URI, { serverSelectionTimeoutMS: 10000 })
  try {
    const db = client.db(e.ORBIT_MONGO_DATABASE || 'orbit')
    const info = await db.command({hello:1})
    if ((!info.setName && info.msg !== 'isdbgrid') || !info.isWritablePrimary) throw new Error('Topology')
    await db.command({ping:1})
    console.log('MongoDB responded. Transaction-capable topology detected. No writes tested.')
  } finally { await client.close() }
}
if (import.meta.main && process.argv[2] === '--user-key') {
  url('ORBIT_PING_USERINFO_URL', false, true)
  if (!issues.length) {
    const input = createInterface({input:stdin,output:stdout})
    try {
      const user = (await input.question('Verified cssamaccountname (case sensitive): ')).trim()
      if (!user) issues.push('A verified account is required')
      else console.log(createHash('sha256').update(JSON.stringify([e.ORBIT_PING_USERINFO_URL,user])).digest('hex'))
    } finally { input.close() }
  }
} else {
  check()
  if (import.meta.main && !issues.length && process.argv[2] === '--mongo') {
    try { await checkMongo() } catch { issues.push('MongoDB check failed. Check the installed driver, URI, access, CA, network and replica set.') }
  }
}
if (issues.length) {
  for (const message of new Set(issues)) console.error('- ' + message)
  console.error('See SETUP.md. Use .env.local.example for pnpm local and .env.example for pnpm start.')
  process.exitCode = 1
}
