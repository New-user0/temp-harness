/** The standalone SDK-minimal bundle's complete declared Cordis tree. */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseEntryYaml } from '@orbit/cordis-plugin-include'

function packageName(specifier: string): string {
  return specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]!
}

describe('orbit-sdk-minimal bundle', () => {
  it('declares one standalone allowlisted tree with every row dependency', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const manifest = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>
      orbit?: { bundle?: { patch?: string } }
    }
    expect(manifest.orbit?.bundle?.patch).toBe('./cordis.patch.yml')
    const patches = parseEntryYaml(readFileSync(resolve(root, manifest.orbit!.bundle!.patch!), 'utf8')) as Array<{ insert?: Array<{ id?: string; inject?: string[]; name?: string; config?: Record<string, unknown>; disabled?: unknown }> }>
    expect(patches).toHaveLength(1)
    const rows = patches[0]?.insert ?? []
    expect(rows.map(row => [row.id, row.name])).toEqual([
      ['sdk-app-startup', '@orbit/sdk-app'],
      ['sdk-jsonrpc-server', '@orbit/sdk-jsonrpc-server'],
      ['hosted-llm-api-extensions', '@orbit/hosted-llm-api-extensions'],
      ['session-log-hosted', '@orbit/session-log-hosted'],
      ['plugin-package-inventory-hosted', '@orbit/plugin-package-inventory-hosted'],
      ['hosted-auth', '@orbit/hosted-auth'],
      ['llm-hosted', '@orbit/llm-hosted-api-key'],
      ['sandbox', '@orbit/sandbox-local'],
      ['filesystem', '@orbit/fs-local'],
      ['attachment-local', '@orbit/attachment-local'],
      ['tool-fs', '@orbit/tool-fs'],
      ['working-directory', '@orbit/working-directory'],
      ['working-directory-context', '@orbit/working-directory-context'],
      ['session-projection', '@orbit/session-projection'],
      ['token-meter', '@orbit/token-meter'],
      ['compaction-basic', '@orbit/compaction-basic'],
      ['image-offload', '@orbit/compaction-image-offload'],
      ['sandbox-policy', '@orbit/sandbox-policy'],
      ['subprocess', '@orbit/subprocess-local'],
      ['pty', '@orbit/terminal'],
      ['terminal-bash', '@orbit/terminal-bash'],
      ['terminal-pwsh', '@orbit/terminal-bash'],
      ['timer', '@orbit/cordis-plugin-timer'],
      ['llm', '@orbit/llm'],
      ['session', '@orbit/session-store'],
      ['session-title', '@orbit/session-title'],
      ['system-prompt', '@orbit/system-prompt'],
      ['tools', '@orbit/tools'],
      ['tool-registry-native', '@orbit/tool-registry-native'],
      ['mcp-resources', '@orbit/mcp-resources'],
      ['agent', '@orbit/agent'],
      ['llm-retry', '@orbit/llm-retry'],
      ['jobs', '@orbit/jobs-local'],
      ['agent-loop', '@orbit/agent-loop'],
      ['persistent-bash', '@orbit/tool-bash-persistent'],
      ['persistent-pwsh', '@orbit/tool-pwsh-persistent'],
      ['sessions', '@orbit/session-persistence-jsonl'],
      ['session-data-persisted', '@orbit/session-data-persisted'],
      ['session-checkpoint-policy', '@orbit/session-checkpoint-policy'],
    ])
    expect(rows.find(row => row.id === 'sdk-app-startup')?.config).toEqual({ profile: 'sdk-minimal' })
    expect(rows.find(row => row.id === 'sdk-jsonrpc-server')).toMatchObject({
      inject: ['sdkAppStartup', 'loader'],
      config: { maxTokensAsSuccess: false },
    })
    expect(rows.find(row => row.id === 'llm-hosted')?.config).toEqual({
      apiKeyEnv: 'HOSTED_API_KEY',
      defaultContextWindow: { __jsExpr: 'Number(process.env.ORBIT_HARNESS_CONTEXT_WINDOW ?? 1000000)' },
      streamIdleTimeoutMs: 172800000,
    })
    expect(rows.find(row => row.id === 'system-prompt')?.config).toEqual({
      includeHarnessIdentity: false,
      includeRuntimeContext: false,
      personaPrefix: { __jsExpr: "process.env.ORBIT_HARNESS_SYSTEM_PROMPT ?? 'You are a helpful software engineer assistant.'" },
    })
    expect(rows.find(row => row.id === 'agent-loop')?.config).toBeUndefined()
    expect(rows.find(row => row.id === 'tool-fs')?.config).toEqual({ read: false, readImage: true, write: false, edit: false })
    expect(rows.find(row => row.id === 'compaction-basic')?.config).toBeUndefined()
    expect(rows.find(row => row.id === 'terminal-bash')).toMatchObject({
      disabled: { __jsExpr: "process.platform === 'win32'" },
    })
    expect(rows.find(row => row.id === 'terminal-pwsh')).toMatchObject({
      disabled: { __jsExpr: "process.platform !== 'win32'" },
      config: { shellDialect: 'pwsh', timeoutMs: 300000 },
    })
    expect(Object.keys(manifest.dependencies ?? {}).sort()).toEqual(
      [...new Set(rows.map(row => row.name).filter((name): name is string => name !== undefined).map(packageName))].sort(),
    )
  })
})
