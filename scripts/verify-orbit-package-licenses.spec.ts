import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { inspectOrbitPackageLicenses } from './verify-orbit-package-licenses.ts'

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function writeManifest(root: string, file: string, manifest: Record<string, unknown>): void {
  const path = join(root, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`)
}

function createWorkspace(): string {
  const root = mkdtempSync(join(tmpdir(), 'orbit-package-licenses-'))
  roots.push(root)
  writeManifest(root, 'package.json', {
    name: '@orbit/root',
    license: 'MIT',
    workspaces: ['apps/*', 'packages/*/*', 'vendor/*', 'vendor/im/*', 'native/system', 'native/system/packages/*', 'website'],
  })
  return root
}

describe('ORBIT_HARNESS package license gate', () => {
  it('checks root, unhyphenated CLI, and orbit-prefixed package names while ignoring other families', () => {
    const root = createWorkspace()
    writeManifest(root, 'apps/cli/package.json', { name: '@orbit/cli', license: 'MIT' })
    writeManifest(root, 'packages/core/agent/package.json', {
      name: '@orbit/agent',
      license: 'BSD-3-Clause',
    })
    writeManifest(root, 'vendor/cordis/package.json', {
      name: '@orbit/cordis',
      license: 'BSD-3-Clause',
    })

    expect(inspectOrbitPackageLicenses(root)).toEqual({
      packageCount: 3,
      failures: [
        'packages/core/agent/package.json: @orbit/agent must declare "license": "MIT"; found "BSD-3-Clause".',
      ],
    })
  })

  it('keeps independently licensed packages separate from private Orbit workspaces', () => {
    const root = createWorkspace()
    writeManifest(root, 'native/system/package.json', { name: '@orbit/native-root', license: 'BSD-3-Clause' })
    writeManifest(root, 'native/system/packages/entry/package.json', { name: '@orbit/native', license: 'BSD-3-Clause' })
    writeManifest(root, 'vendor/im/adapter/package.json', { name: '@orbit/adapter', license: 'MPL-2.0' })
    writeManifest(root, 'website/package.json', { name: '@orbit/website', private: true })
    expect(inspectOrbitPackageLicenses(root)).toEqual({
      packageCount: 2,
      failures: ['website/package.json: @orbit/website must declare "license": "MIT"; found undefined.'],
    })
  })

  it('rejects a missing license declaration', () => {
    const root = createWorkspace()
    writeManifest(root, 'packages/core/agent/package.json', { name: '@orbit/agent' })

    expect(inspectOrbitPackageLicenses(root).failures).toEqual([
      'packages/core/agent/package.json: @orbit/agent must declare "license": "MIT"; found undefined.',
    ])
  })
})
