import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { configureModels, tachyonSettings } from '../tachyon-settings.mjs'

const config = JSON.parse(readFileSync('config/models.example.json', 'utf8'))

test('the default SDK configuration preserves the reference model chains and budgets', () => {
  const e = tachyonSettings({ TACHYON_TRANSPORT: 'sdk' }, {})
  configureModels(e, config)
  assert.equal(e.ORBIT_TACHYON_ATTEMPTS, '2')
  assert.equal(e.ORBIT_TACHYON_PRIMARY_TIMEOUT_S, '120')
  assert.equal(e.ORBIT_TACHYON_FAST_TIMEOUT_S, '30')
  assert.equal(e.ORBIT_TACHYON_TEMPERATURE, '0.3')
  const routes = JSON.parse(e.ORBIT_TACHYON_ROUTES)
  assert.deepEqual(routes.primary, ['claude-opus-4-5@20251101', 'claude-4-5-sonnet@20250929', 'grok-4.3'])
  assert.deepEqual(routes.fast, ['claude-haiku-4-5@20251001', 'claude-4-5-sonnet@20250929', 'gemini-2.5-flash'])
  assert.deepEqual(routes.summary, routes.fast)
  assert.deepEqual(routes.review, routes.primary)
  assert.deepEqual(routes.long.slice(0, 2), ['grok-4.3', 'gemini-2.5-flash'])
  assert.deepEqual(JSON.parse(e.ORBIT_TACHYON_MODELS).map(m => m.maxTokens), [64000, 64000, 128000, 64000, 65536])
})

test('reference overrides map approved fields, preserve limits and reject invalid model selections', () => {
  const e = tachyonSettings({ TACHYON_CONSUMER_KEY: 'from-file' }, {
    DDA_TACHYON__CONSUMER_KEY: 'from-env',
    DDA_LLM__PRIMARY_MODEL: 'gpt-5.4-mini',
    DDA_LLM__PRIMARY_FALLBACK_MODELS: '["grok-4.3"]',
    DDA_LLM__MAX_MODELS_PER_CALL: '3',
  })
  configureModels(e, config)
  assert.equal(e.TACHYON_TRANSPORT, 'sdk')
  assert.equal(e.TACHYON_CONSUMER_KEY, 'from-env')
  assert.equal(e.ORBIT_TACHYON_ATTEMPTS, '3')
  assert.deepEqual(JSON.parse(e.ORBIT_TACHYON_ROUTES).primary, ['gpt-5.4-mini', 'grok-4.3'])
  assert.deepEqual(JSON.parse(e.ORBIT_TACHYON_MODELS)[0], {
    id: 'gpt-5.4-mini', contextWindow: 400000, maxTokens: 128000,
    maxTokensField: 'max_completion_tokens', streaming: false, tools: true,
  })
  assert.throws(() => configureModels({ DDA_LLM__PRIMARY_MODEL: 'unknown-model' }, config), /verified limits/)
  assert.throws(() => configureModels({ DDA_LLM__FAST_FALLBACK_MODELS: '["grok-4.3"]' }, config), /FAST model/)
  assert.throws(() => configureModels({ DDA_LLM__FAST_FALLBACK_MODELS: 'invalid' }, config), /Invalid JSON/)
})
