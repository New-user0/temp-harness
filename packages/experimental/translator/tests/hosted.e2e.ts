/** Explicitly enabled billed Flash smoke through the actual native official provider. */
import type { ModuleLoaderV2 } from '@orbit/cordis-plugin-loader'
import { boot } from '@orbit/app-boot'
import LlmRuntime from '@orbit/llm'
import { type SessionId } from '@orbit/session'
import SessionStore from '@orbit/session-store'
import * as JsonlPersistence from '@orbit/session-persistence-jsonl'
import * as Official from '@orbit/llm-hosted-api-key'
import HostedAuth from '@orbit/hosted-auth'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import Translator from '../src/index.ts'
import { brandString } from '@orbit/brand'
import { createLiveSession, MemorySessionDataService } from '@orbit/agent-loop-testkit'

const enabled = process.env.ORBIT_HARNESS_TRANSLATION_HOSTED_LIVE === '1' && (process.env.HOSTED_API_KEY?.length ?? 0) > 0

it.skipIf(!enabled)('translates a small independent billed query with exact Flash and thinking off', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orbit-paid-translation-live-'))
  const previousHome = process.env.ORBIT_HARNESS_HOME
  process.env.ORBIT_HARNESS_HOME = root
  let close: (() => Promise<void>) | undefined
  try {
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, JSON.stringify([
      { id: 'llm', name: '@orbit/llm' },
      { id: 'sessions', name: '@orbit/session-store' },
      { id: 'storage', name: '@orbit/session-persistence-jsonl', config: { root: join(root, 'sessions'), compression: 'none' } },
      { id: 'hosted-auth', name: '@orbit/hosted-auth' },
      { id: 'official-live-owner', name: '@orbit/llm-hosted-api-key' },
      { id: 'translator', name: '@orbit/experimental-translator', config: { hostedMaxOutputTokens: 128 } },
    ]))
    const modules = new Map<string, unknown>([
      ['@orbit/llm', LlmRuntime], ['@orbit/session-store', SessionStore],
      ['@orbit/session-persistence-jsonl', JsonlPersistence],
      ['@orbit/hosted-auth', HostedAuth],
      ['@orbit/llm-hosted-api-key', Official], ['@orbit/experimental-translator', Translator],
    ])
    const ctx = await boot('paid-translation-live', configPath, [], (host) => {
      const source: ModuleLoaderV2 = {
        version: 'v2', loadCache: new Map(),
        async import(specifier) {
          if (!modules.has(specifier)) throw new Error(`Unexpected live fixture import: ${specifier}`)
          return modules.get(specifier)
        },
        register(): never { throw new Error('Unexpected module hook registration') },
        getOrCreateModuleJob(): never { throw new Error('Unexpected module job creation') },
        resolveSync(): never { throw new Error('Unexpected synchronous module resolution') },
        load(): never { throw new Error('Unexpected module load') },
      }
      host.loader.internal = source
    })
    close = async () => { await ctx.fiber.dispose() }
    await ctx.plugin(MemorySessionDataService)
    const session = await createLiveSession(ctx, { id: brandString<SessionId>('paid-live-translation'), meta: { cwd: root } })
    await using _writer = await ctx.sessionPersistence.create(session.header)
    expect(await ctx.translator.availableProviders()).toContain('hosted-official')
    const result = await ctx.translator.translate(ctx.translator.resolve({ provider: 'hosted-official', text: 'Hello world.',
      targetLanguage: 'zh', sourceLanguage: 'en', sessionId: session.id }))
    expect(result).toMatch(/\p{Script=Han}/u)
    expect(session.deriveMessages()).toEqual([])
    await using reader = await ctx.sessionPersistence.open(session.id, 'read')
    const events = (await reader.read()).events
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({ type: 'plugin:translator/request', ignorable: true,
      data: { provider: 'hosted-official', metadata: { modelRequest: { config: {
        provider: 'hosted-official', model: 'hosted-flash', reasoningEffort: 'off', maxTokens: 128,
      } } } },
    })
    expect(events[1]).toMatchObject({ type: 'plugin:translator/result', ignorable: true, data: { requestSeq: 0, text: result } })
  } finally {
    await close?.()
    if (previousHome === undefined) Reflect.deleteProperty(process.env, 'ORBIT_HARNESS_HOME')
    else process.env.ORBIT_HARNESS_HOME = previousHome
    await rm(root, { recursive: true, force: true })
  }
})
