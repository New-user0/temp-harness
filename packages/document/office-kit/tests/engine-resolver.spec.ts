/** The provider's actual Kit installation is the reference for engine package resolution. */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { discoverRuntime } from '@orbit/libreoffice-kit'
import { resolveKitModule } from '../src/locate.ts'
import { expect, it, onTestFinished, vi } from 'vitest'

it('rejects relative engine paths before searching installed packages', async () => {
  vi.stubEnv('ORBIT_HARNESS_OFFICE_ENGINE', './local-engine')
  onTestFinished(() => { vi.unstubAllEnvs() })
  await expect(discoverRuntime()).rejects.toThrow('absolute directory')
})

it('validates the supplied engine and its assets without executing the helper', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'orbit-office-test-'))
  onTestFinished(() => {
    vi.unstubAllEnvs()
    rmSync(directory, { recursive: true, force: true })
  })
  vi.stubEnv('ORBIT_HARNESS_OFFICE_ENGINE', directory)
  const target = `${process.platform}-${process.arch}${process.platform === 'linux' ? '-glibc' : ''}`
  const version = '0.2.4'
  writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: `@example/libreoffice-kit-${target}`, version }))
  const metadata = {
    schemaVersion: 1, version, status: 'built', platform: target,
    engine: { kind: 'native', executable: 'helper', programDirectory: 'program' },
  }
  const manifest = join(directory, 'prebuilds.json')
  writeFileSync(manifest, JSON.stringify({ ...metadata, platform: 'foreign' }))
  await expect(discoverRuntime()).rejects.toThrow('incompatible')
  writeFileSync(manifest, JSON.stringify(metadata))
  await expect(discoverRuntime()).rejects.toThrow('helper')
  mkdirSync(join(directory, 'program'))
  writeFileSync(join(directory, 'helper'), '', { mode: 0o755 })
  await expect(discoverRuntime()).resolves.toMatchObject({ backend: 'native' })
})

it('matches the consumer Kit installation for native and WASM engine manifests', () => {
  const kitEntry = import.meta.resolve('@orbit/libreoffice-kit')
  const fromKit = createRequire(kitEntry)
  const kit = resolveKitModule(() => import.meta.resolve('@orbit/libreoffice-kit'))
  if (kit.kind !== 'available') throw new Error('Expected the provider Kit installation')
  expect(kit.entry).toBe(kitEntry)
  const { resolveEnginePackage } = kit
  const outcome = (resolve: (name: string) => string, name: string): string => {
    try { return resolve(name) } catch (error) {
      if (error instanceof Error && 'code' in error) return String(error.code)
      throw error
    }
  }
  for (const name of ['@orbit/libreoffice-kit-wasm', `@orbit/libreoffice-kit-${process.platform}-${process.arch}`]) {
    const expected = outcome(name => fromKit.resolve(`${name}/package.json`), name)
    expect(outcome(resolveEnginePackage, name)).toBe(expected)
  }
})
