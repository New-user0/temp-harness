import { executeToolFixture } from '@orbit/tool-testkit'
import * as NativeToolRegistry from '@orbit/tool-registry-native'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createDetachedSession, unsupportedModel, provideWorkingDirectoryFixture, unsupportedInbox } from '@orbit/agent-loop-testkit'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@orbit/cordis'
import Loader from '@orbit/cordis-plugin-loader'
import Include from '@orbit/cordis-plugin-include'
import { brandString } from '@orbit/brand'
import type { ToolCallId } from '@orbit/llm'
import { type SessionId } from '@orbit/session'
import AgentRegistry from '@orbit/agent'
import type { Agent } from '@orbit/agent'
import SystemPrompt from '@orbit/system-prompt'
import ToolRuntime from '@orbit/tools'
import TerminalSessionService from '@orbit/terminal'
import SandboxProvider from '@orbit/sandbox'
import type { ConfinedArgv, SandboxPolicy } from '@orbit/sandbox'
import SandboxPolicyService from '@orbit/sandbox-policy'
import PersistedSessionDataService from '@orbit/session-data-persisted'
import SessionProjectionRegistry from '@orbit/session-projection'
import LocalSubprocessRuntime from '@orbit/subprocess-local'
import * as TerminalLocal from '@orbit/terminal-bash'
import * as ToolPty from '@orbit/tool-terminal'

let root: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

class PassthroughSandbox extends SandboxProvider {
  async confine(argv: readonly string[], _policy: SandboxPolicy): Promise<ConfinedArgv> {
    return { argv: [...argv], enforcement: 'full', denialSignatures: [], runnerFailureRules: [] }
  }
}

async function agent(ctx: Context): Promise<Agent> {
  const scope = ctx.plugin(() => {})
  const id = brandString<SessionId>('pty-loader-agent')
  const session = await createDetachedSession(ctx, { id })
  const value: Agent = {
    id, options: {}, session, model: unsupportedModel(),
    inbox: unsupportedInbox(),
    status: 'idle',
    ctx: scope.ctx,
    send: () => {},
    followup: () => {}, steer: () => {}, inject: () => {}, cancel() {},
    runMaintenance: job => job(new AbortController().signal),
    whenIdle: () => Promise.resolve(),
  }
  await ctx.agents.register(value)
  return value
}

function resultText(result: { content: { type: string; text?: string }[] }): string {
  return result.content.filter(block => block.type === 'text').map(block => block.text).join('')
}

const suite = process.platform === 'linux' || process.platform === 'darwin' ? describe : describe.skip

suite('terminal real Loader composition through cordis.yml', () => {
  it('boots cordis.yml and preserves shell state across real tool calls', async () => {
    root = await mkdtemp(join(tmpdir(), 'orbit-pty-loader-'))
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@orbit/agent'",
      "- name: '@orbit/system-prompt'",
      "- name: '@orbit/tools'",
      "- name: '@orbit/tool-registry-native'",
      "- name: '@orbit/terminal'",
      "- name: '@orbit/test-sandbox'",
      "- name: '@orbit/session-data-persisted'",
      "- name: '@orbit/session-projection'",
      "- name: '@orbit/sandbox-policy'",
      '  config:',
      '    mode: danger-full-access',
      `    workspaceRoot: ${JSON.stringify(root)}`,
      "- name: '@orbit/subprocess-local'",
      "- name: '@orbit/terminal-bash'",
      '  config:',
      '    pollIntervalMs: 10',
      '    exactProbeAfterMs: 20',
      '    idleSilenceMs: 250',
      '    handoffGraceMs: 250',
      '    timeoutMs: 2000',
      '    disposeGraceMs: 500',
      "- name: '@orbit/tool-terminal'",
      '',
    ].join('\n'))

    context = new Context()

    provideWorkingDirectoryFixture(context)
    context.baseUrl = pathToFileURL(root).href + '/'
    await context.plugin(Loader)
    context.loader.builtins.include = Include
    const modules = new Map<string, unknown>([
      ['@orbit/agent', AgentRegistry],
      ['@orbit/system-prompt', SystemPrompt],
      ['@orbit/tools', ToolRuntime],
      ['@orbit/tool-registry-native', NativeToolRegistry],
      ['@orbit/terminal', TerminalSessionService],
      ['@orbit/test-sandbox', PassthroughSandbox],
      ['@orbit/session-data-persisted', PersistedSessionDataService],
      ['@orbit/session-projection', SessionProjectionRegistry],
      ['@orbit/sandbox-policy', SandboxPolicyService],
      ['@orbit/subprocess-local', LocalSubprocessRuntime],
      ['@orbit/terminal-bash', TerminalLocal],
      ['@orbit/tool-terminal', ToolPty],
    ])
    context.loader.internal = {
      version: 'v2',
      async import(specifier: string) {
        if (!modules.has(specifier)) throw new Error(`unexpected Loader import: ${specifier}`)
        return modules.get(specifier)
      },
    } as unknown as NonNullable<typeof context.loader.internal>
    await context.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await context.loader.await()

    const owner = await agent(context)
    const signal = new AbortController().signal
    const spawn = await executeToolFixture(context, {
      signal, callId: brandString<ToolCallId>('spawn'), name: 'terminal_open', arguments: { type: 'shell', name: 'main', cwd: root }, agent: owner,
    })
    expect(resultText(spawn)).toContain('started terminal session pty-1 (main)')

    await executeToolFixture(context, {
      signal, callId: brandString<ToolCallId>('state'), name: 'terminal_send', arguments: { sessionId: 'pty-1', text: 'export KEEP=loader; cd /' }, agent: owner,
    })
    const read = await executeToolFixture(context, {
      signal, callId: brandString<ToolCallId>('read'), name: 'terminal_send', arguments: { sessionId: 'pty-1', text: 'printf "cwd=%s keep=%s\\n" "$PWD" "$KEEP"' }, agent: owner,
    })
    expect(resultText(read)).toContain('cwd=/ keep=loader')
    expect(context.terminals.list(owner)).toHaveLength(1)
  }, 15_000)
})
