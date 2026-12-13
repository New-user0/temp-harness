import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AGENTS_HOME_DIR_NAME,
  DEFAULT_AGENTS_HOME_DISPLAY,
  DEFAULT_ORBIT_HARNESS_HOME_DISPLAY,
  ORBIT_HARNESS_HOME_DIR_NAME,
  agentsHomeDisplay,
  canonicalizeWatchPath,
  defaultAgentsHome,
  defaultOrbitHome,
  orbitCachePath,
  orbitHomeDisplay,
  orbitHomePath,
  orbitPath,
  expandHomePath,
  resolveAgentsHome,
  resolveOrbitHome,
} from '@orbit/home-paths'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('orbit path helpers', () => {
  it('owns the shared default ORBIT_HARNESS home directory name', () => {
    expect(ORBIT_HARNESS_HOME_DIR_NAME).toBe('.orbit-harness')
    expect(DEFAULT_ORBIT_HARNESS_HOME_DISPLAY).toBe('~/.orbit-harness')
    expect(defaultOrbitHome()).toBe(join(homedir(), '.orbit-harness'))
  })

  it('expands tilde paths without changing non-tilde paths', () => {
    expect(expandHomePath('~')).toBe(homedir())
    expect(expandHomePath('~/.orbit-harness')).toBe(join(homedir(), '.orbit-harness'))
    expect(expandHomePath('~\\.orbit-harness')).toBe(join(homedir(), '.orbit-harness'))
    expect(expandHomePath('/tmp/.orbit-harness')).toBe('/tmp/.orbit-harness')
    expect(expandHomePath('~other/.orbit-harness')).toBe('~other/.orbit-harness')
  })

  it('resolves explicit path before ORBIT_HARNESS_HOME and the default', () => {
    const envHome = join(homedir(), 'env-orbit')

    expect(resolveOrbitHome('/tmp/explicit-orbit', { ORBIT_HARNESS_HOME: '~/env-orbit' })).toBe(resolve('/tmp/explicit-orbit'))
    expect(resolveOrbitHome(undefined, { ORBIT_HARNESS_HOME: '~/env-orbit' })).toBe(envHome)
    expect(resolveOrbitHome(undefined, {})).toBe(defaultOrbitHome())
  })

  it('treats an empty or whitespace-only ORBIT_HARNESS_HOME as unset', () => {
    expect(resolveOrbitHome(undefined, { ORBIT_HARNESS_HOME: '' })).toBe(defaultOrbitHome())
    expect(resolveOrbitHome(undefined, { ORBIT_HARNESS_HOME: '   ' })).toBe(defaultOrbitHome())
  })

  it('joins child segments onto the resolved ORBIT_HARNESS_HOME', () => {
    vi.stubEnv('ORBIT_HARNESS_HOME', '~/env-orbit')
    expect(orbitHomePath()).toBe(join(homedir(), 'env-orbit'))
    expect(orbitHomePath('storages', 'cache')).toBe(join(homedir(), 'env-orbit', 'storages', 'cache'))
  })

  it('labels a resolved home by whether it is the default root', () => {
    expect(orbitHomeDisplay(resolve(defaultOrbitHome()))).toBe('~/.orbit-harness')
    expect(orbitHomeDisplay('/some/other/root')).toBe('$ORBIT_HARNESS_HOME')
  })

  it('owns the shared default agents home directory name', () => {
    expect(AGENTS_HOME_DIR_NAME).toBe('.orbit-harness/agents')
    expect(DEFAULT_AGENTS_HOME_DISPLAY).toBe('~/.orbit-harness/agents')
    expect(defaultAgentsHome()).toBe(join(homedir(), '.orbit-harness/agents'))
  })

  it('resolves an explicit agents home before ORBIT_HARNESS_AGENTS_HOME and the default', () => {
    const envHome = join(homedir(), 'env-agents')

    expect(resolveAgentsHome('/tmp/explicit-agents', { ORBIT_HARNESS_AGENTS_HOME: '~/env-agents' })).toBe(resolve('/tmp/explicit-agents'))
    expect(resolveAgentsHome(undefined, { ORBIT_HARNESS_AGENTS_HOME: '~/env-agents' })).toBe(envHome)
    expect(resolveAgentsHome(undefined, {})).toBe(defaultAgentsHome())
  })

  it('treats an empty or whitespace-only ORBIT_HARNESS_AGENTS_HOME as unset', () => {
    expect(resolveAgentsHome(undefined, { ORBIT_HARNESS_AGENTS_HOME: '' })).toBe(defaultAgentsHome())
    expect(resolveAgentsHome(undefined, { ORBIT_HARNESS_AGENTS_HOME: '   ' })).toBe(defaultAgentsHome())
  })

  it('labels a resolved agents home by whether it is the default root', () => {
    expect(agentsHomeDisplay(resolve(defaultAgentsHome()))).toBe('~/.orbit-harness/agents')
    expect(agentsHomeDisplay('/some/other/root')).toBe('$ORBIT_HARNESS_AGENTS_HOME')
  })

  it.each([
    [undefined, join(homedir(), '.orbit-harness')],
    ['', join(homedir(), '.orbit-harness')],
    ['   ', join(homedir(), '.orbit-harness')],
    ['~/env-orbit', join(homedir(), 'env-orbit')],
    ['./relative-orbit', resolve('./relative-orbit')],
  ] as const)('resolves cache paths with ORBIT_HARNESS_HOME=%j', (home, expectedHome) => {
    vi.stubEnv('ORBIT_HARNESS_HOME', home)
    try {
      expect(orbitCachePath()).toBe(join(expectedHome, 'cache'))
      expect(orbitCachePath('models', 'index.json')).toBe(join(expectedHome, 'cache', 'models', 'index.json'))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('resolves configured cache homes before the environment', () => {
    vi.stubEnv('ORBIT_HARNESS_HOME', '~/env-orbit')
    try {
      expect(orbitCachePath({ orbitHome: '~/explicit-orbit' })).toBe(join(homedir(), 'explicit-orbit', 'cache'))
      expect(orbitCachePath({ orbitHome: './explicit-orbit' }, 'attachments', 'request-images'))
        .toBe(resolve('./explicit-orbit/cache/attachments/request-images'))
      expect(orbitCachePath({}, 'attachments')).toBe(join(homedir(), 'env-orbit', 'cache', 'attachments'))
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it.each([
    [undefined, join(homedir(), '.orbit-harness')],
    ['', join(homedir(), '.orbit-harness')],
    ['~/env-orbit', join(homedir(), 'env-orbit')],
    ['./relative-orbit', resolve('./relative-orbit')],
  ] as const)('resolves category paths with ORBIT_HARNESS_HOME=%j', (home, expectedHome) => {
    vi.stubEnv('ORBIT_HARNESS_HOME', home)
    for (const category of ['config', 'data', 'state', 'cache', 'backup'] as const) {
      expect(orbitPath(category)).toBe(join(expectedHome, category))
      expect(orbitPath(category, 'owner', 'file.json')).toBe(join(expectedHome, category, 'owner', 'file.json'))
    }
  })

  it('resolves a configured category home before the environment', () => {
    vi.stubEnv('ORBIT_HARNESS_HOME', '~/env-orbit')
    expect(orbitPath({ category: 'state', orbitHome: '~/explicit-orbit' }, 'logs')).toBe(join(homedir(), 'explicit-orbit', 'state', 'logs'))
    expect(orbitPath({ category: 'data', orbitHome: undefined })).toBe(join(homedir(), 'env-orbit', 'data'))
  })

  it('canonicalizes a watcher ancestor while preserving a missing suffix', async () => {
    const root = await mkdtemp(join(tmpdir(), 'orbit-watch-path-'))
    const target = join(root, 'target')
    const alias = join(root, 'alias')
    try {
      await mkdir(target)
      await symlink(target, alias, process.platform === 'win32' ? 'junction' : 'dir')
      await expect(canonicalizeWatchPath(alias)).resolves.toBe(await realpath(target))
      await expect(canonicalizeWatchPath(join(alias, 'later', 'config.yml'))).resolves.toBe(
        join(await realpath(target), 'later', 'config.yml'),
      )
      const file = join(root, 'file')
      await writeFile(file, 'not a directory')
      await expect(canonicalizeWatchPath(join(file, 'child'))).rejects.toMatchObject({ code: 'ENOTDIR' })
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
