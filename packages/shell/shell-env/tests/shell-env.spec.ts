/**
 * Registry tests for `@orbit/shell-env`: built-in facts, contributor
 * ownership and validation, collection ordering, effect-scoped disposal, and
 * the explicit disposer contract.
 */

import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@orbit/cordis'
import type { ToolCallId } from '@orbit/llm'
import type { Agent } from '@orbit/agent'
import { SESSION_FORMAT_VERSION } from '@orbit/session'
import type { ToolExecution } from '@orbit/tools'
import { ShellEnvRegistry } from '@orbit/shell-env'
import * as BashEnvPlugin from '@orbit/shell-env'
import { brandString } from '@orbit/brand'

const testToolSignal = new AbortController().signal

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

function execution(sessionId?: string): ToolExecution {
  return {
    signal: testToolSignal,
    token: Symbol('bash-env-test') as ToolExecution['token'],
    callId: brandString<ToolCallId>('bash-env-call'),
    rootCallId: brandString<ToolCallId>('bash-env-call'),
    name: 'bash',
    arguments: { command: 'true' },
    ...(sessionId === undefined
      ? {}
      : {
        agent: {
          session: {
            header: { version: SESSION_FORMAT_VERSION, id: sessionId, createdAt: 0, isSeeded: false },
          },
        } as unknown as Agent,
      }),
  }
}

describe('ShellEnvRegistry', () => {
  it('collects unconditional shell facts and the current agent session id', () => {
    const ctx = new Context()
    const registry = new ShellEnvRegistry(ctx, { orbitHome: './test-orbit-home' })

    expect(registry.collect(execution())).toEqual({
      ORBIT_HARNESS_HOME: resolve('./test-orbit-home'),
      ORBIT_HARNESS_NODE_EXECUTABLE: process.execPath,
      ORBIT_HARNESS_SHELL: '1',
    })
    expect(registry.collect(execution('session-a'))).toEqual({
      ORBIT_HARNESS_HOME: resolve('./test-orbit-home'),
      ORBIT_HARNESS_NODE_EXECUTABLE: process.execPath,
      ORBIT_HARNESS_SESSION_ID: 'session-a',
      ORBIT_HARNESS_SHELL: '1',
    })
  })

  it('omits the Node executable inside a single-executable application', () => {
    vi.spyOn(process, 'getBuiltinModule').mockReturnValue({ isSea: () => true })
    expect(new ShellEnvRegistry(new Context()).collect(execution())).not.toHaveProperty('ORBIT_HARNESS_NODE_EXECUTABLE')
  })

  it('keeps the Node executable where the runtime answers no single-executable module', () => {
    vi.spyOn(process, 'getBuiltinModule').mockReturnValue(undefined)
    expect(new ShellEnvRegistry(new Context()).collect(execution()).ORBIT_HARNESS_NODE_EXECUTABLE).toBe(process.execPath)
  })

  it('collects the launcher-provided profile name, directory, and installation directory when a profile context exists', () => {
    const ctx = new Context()
    ctx.provide('profileContext', {
      name: 'web', dir: '/profiles/web', patchPath: '/profiles/web/cordis.patch.yml', installAnchor: '/orbit/package.json',
      cwd: '/work', home: '/home', startedBundles: [], overlayPaths: [], telemetryDisabledEnv: undefined,
    })
    const registry = new ShellEnvRegistry(ctx, { orbitHome: './test-orbit-home' })
    expect(registry.collect(execution())).toMatchObject({
      ORBIT_HARNESS_INSTALL_DIR: '/orbit', ORBIT_HARNESS_PROFILE: 'web', ORBIT_HARNESS_PROFILE_DIR: '/profiles/web',
    })
    for (const key of ['ORBIT_HARNESS_PROFILE', 'ORBIT_HARNESS_INSTALL_DIR', 'ORBIT_HARNESS_NODE_EXECUTABLE']) {
      expect(() => registry.register({
        name: `${key}-claimer`,
        variables: { [key]: { description: 'Reserved key.' } },
        resolve: () => ({}),
      })).toThrow(new RegExp(`reserved key "${key}"`))
    }
  })

  it('resolves ORBIT_HARNESS_HOME from the ambient override or the user-home default', () => {
    vi.stubEnv('ORBIT_HARNESS_HOME', './ambient-orbit-home')
    const fromEnvironment = new ShellEnvRegistry(new Context())
    expect(fromEnvironment.collect(execution()).ORBIT_HARNESS_HOME).toBe(resolve('./ambient-orbit-home'))

    vi.stubEnv('ORBIT_HARNESS_HOME', undefined)
    const fromDefault = new ShellEnvRegistry(new Context())
    expect(fromDefault.collect(execution()).ORBIT_HARNESS_HOME).toBe(join(homedir(), '.orbit-harness'))
  })

  it('collects declared contributor variables and omits unavailable values', () => {
    const ctx = new Context()
    const registry = new ShellEnvRegistry(ctx, { orbitHome: './test-orbit-home' })
    registry.register({
      name: 'optional-session-fact',
      variables: {
        ORBIT_HARNESS_SESSION_OPTIONAL: { description: 'Optional session-scoped test fact.' },
      },
      resolve: exec => exec.agent === undefined ? {} : { ORBIT_HARNESS_SESSION_OPTIONAL: exec.agent.session.header.id },
    })
    registry.register({
      name: 'always-available-fact',
      variables: {
        ORBIT_HARNESS_ALWAYS_AVAILABLE: { description: 'Always-available test fact.' },
      },
      resolve: () => ({ ORBIT_HARNESS_ALWAYS_AVAILABLE: 'yes' }),
    })

    expect(registry.collect(execution())).not.toHaveProperty('ORBIT_HARNESS_SESSION_OPTIONAL')
    expect(registry.collect(execution()).ORBIT_HARNESS_ALWAYS_AVAILABLE).toBe('yes')
    expect(registry.collect(execution('session-b')).ORBIT_HARNESS_SESSION_OPTIONAL).toBe('session-b')
    expect(registry.list()).toEqual([
      {
        contributor: 'always-available-fact',
        description: 'Always-available test fact.',
        key: 'ORBIT_HARNESS_ALWAYS_AVAILABLE',
      },
      {
        contributor: 'optional-session-fact',
        description: 'Optional session-scoped test fact.',
        key: 'ORBIT_HARNESS_SESSION_OPTIONAL',
      },
    ])
  })

  it('rejects duplicate variable ownership at registration time', () => {
    const ctx = new Context()
    const registry = new ShellEnvRegistry(ctx, { orbitHome: './test-orbit-home' })
    registry.register({
      name: 'first',
      variables: { ORBIT_HARNESS_SHARED: { description: 'First owner.' } },
      resolve: () => ({ ORBIT_HARNESS_SHARED: 'first' }),
    })

    expect(() => registry.register({
      name: 'second',
      variables: { ORBIT_HARNESS_SHARED: { description: 'Second owner.' } },
      resolve: () => ({ ORBIT_HARNESS_SHARED: 'second' }),
    })).toThrow(/ORBIT_HARNESS_SHARED.*first.*second|ORBIT_HARNESS_SHARED.*second.*first/)
  })

  it('rejects duplicate contributor names and malformed declarations', () => {
    const registry = new ShellEnvRegistry(new Context(), { orbitHome: './test-orbit-home' })
    registry.register({
      name: 'declared',
      variables: { ORBIT_HARNESS_DECLARED: { description: 'Declared fact.' } },
      resolve: () => ({}),
    })

    expect(() => registry.register({
      name: 'declared',
      variables: { ORBIT_HARNESS_ANOTHER: { description: 'Another fact.' } },
      resolve: () => ({}),
    })).toThrow(/already registered/)
    expect(() => registry.register({
      name: ' ',
      variables: { ORBIT_HARNESS_BLANK_NAME: { description: 'Blank owner.' } },
      resolve: () => ({}),
    })).toThrow(/name must be non-empty/)
    const variables: Record<string, { description: string }> = { orbit_invalid: { description: 'Invalid key.' } }
    expect(() => registry.register({
      name: 'invalid-key',
      variables,
      resolve: () => ({}),
    })).toThrow(/invalid key/)
    expect(() => registry.register({
      name: 'reserved-key',
      variables: { ORBIT_HARNESS_HOME: { description: 'Reserved key.' } },
      resolve: () => ({}),
    })).toThrow(/reserved key/)
    expect(() => registry.register({
      name: 'blank-description',
      variables: { ORBIT_HARNESS_BLANK_DESCRIPTION: { description: ' ' } },
      resolve: () => ({}),
    })).toThrow(/must describe/)
  })

  it('rejects undeclared variables returned by a contributor', () => {
    const ctx = new Context()
    const registry = new ShellEnvRegistry(ctx, { orbitHome: './test-orbit-home' })
    registry.register({
      name: 'drifted-provider',
      variables: { ORBIT_HARNESS_DECLARED: { description: 'Declared fact.' } },
      resolve: () => ({ ORBIT_HARNESS_UNDECLARED: 'bad' }),
    })

    expect(() => registry.collect(execution())).toThrow(/drifted-provider.*ORBIT_HARNESS_UNDECLARED/)
    expect(() => registry.collect(execution())).toThrow(expect.objectContaining({ name: 'ShellEnvError', code: 'SHELL_ENV_CONTRIBUTION_INVALID' }))
  })

  it('rejects non-string values returned by a contributor', () => {
    const registry = new ShellEnvRegistry(new Context(), { orbitHome: './test-orbit-home' })
    const values: Record<string, string> = {}
    Reflect.set(values, 'ORBIT_HARNESS_STRING', 42)
    registry.register({
      name: 'wrong-value-type',
      variables: { ORBIT_HARNESS_STRING: { description: 'String fact.' } },
      resolve: () => values,
    })

    expect(() => registry.collect(execution())).toThrow(/wrong-value-type.*non-string.*ORBIT_HARNESS_STRING/)
    expect(() => registry.collect(execution())).toThrow(expect.objectContaining({ name: 'ShellEnvError', code: 'SHELL_ENV_CONTRIBUTION_INVALID' }))
  })

  it('removes an effect-scoped contributor when its plugin is disposed', async () => {
    const ctx = new Context()
    const registry = new ShellEnvRegistry(ctx, { orbitHome: './test-orbit-home' })
    const fiber = await ctx.plugin({
      inject: ['shellEnv'],
      apply(inner: Context) {
        inner.shellEnv.register({
          name: 'temporary',
          variables: { ORBIT_HARNESS_TEMPORARY: { description: 'Temporary fact.' } },
          resolve: () => ({ ORBIT_HARNESS_TEMPORARY: 'present' }),
        })
      },
    })

    expect(registry.collect(execution()).ORBIT_HARNESS_TEMPORARY).toBe('present')
    await fiber.dispose()
    expect(registry.collect(execution())).not.toHaveProperty('ORBIT_HARNESS_TEMPORARY')
  })

  it('returns an explicit contributor disposer', () => {
    const registry = new ShellEnvRegistry(new Context(), { orbitHome: './test-orbit-home' })
    const dispose = registry.register({
      name: 'explicit-disposal',
      variables: { ORBIT_HARNESS_EXPLICIT_DISPOSAL: { description: 'Explicitly disposed fact.' } },
      resolve: () => ({ ORBIT_HARNESS_EXPLICIT_DISPOSAL: 'present' }),
    })

    expect(registry.collect(execution()).ORBIT_HARNESS_EXPLICIT_DISPOSAL).toBe('present')
    dispose()
    expect(registry.collect(execution())).not.toHaveProperty('ORBIT_HARNESS_EXPLICIT_DISPOSAL')
  })

  it('the plugin registers the service with no contributors on load', async () => {
    const ctx = new Context()
    await ctx.plugin(BashEnvPlugin)
    expect(ctx.shellEnv).toBeInstanceOf(ShellEnvRegistry)
    expect(ctx.shellEnv.list()).toEqual([])
  })
})
