import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { c as tar } from 'tar'
import { runtimeNpmArchive } from './build-exe-for-python-sdk-archive.ts'
import { downloadRuntimeNpmPackage } from './primary-runtime/prepare.ts'

const temporaryDirectories: string[] = []

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'orbit-runtime-archive-'))
  temporaryDirectories.push(root)
  return root
}

it('downloads pinned npm packages without resolving or executing package scripts', async () => {
  const root = await fixture()
  const destination = join(root, 'package-files')
  const source = join(root, 'package')
  await mkdir(source)
  await writeFile(join(source, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.0.0', scripts: { install: 'must-not-run' } }))
  await writeFile(join(source, 'worker.js'), 'worker')
  const archive = join(root, 'package.tgz')
  await tar({ file: archive, cwd: root, gzip: true }, ['package'])
  const bytes = await readFile(archive)
  const checksum = createHash('sha512').update(bytes).digest()
  const cache = join(root, 'archives')
  await mkdir(cache)
  await writeFile(join(cache, checksum.toString('hex')), bytes)
  const artifact = { name: 'fixture', version: '1.0.0',
    url: 'https://unused.invalid/fixture.tgz', integrity: `sha512-${checksum.toString('base64')}` }
  await downloadRuntimeNpmPackage(artifact, destination, cache)
  expect(await readFile(join(destination, 'worker.js'), 'utf8')).toBe('worker')
  await expect(downloadRuntimeNpmPackage({ ...artifact, version: '2.0.0' }, destination, cache))
    .rejects.toThrow('package identity mismatch')
  await writeFile(join(cache, checksum.toString('hex')), 'corrupted archive')
  await expect(downloadRuntimeNpmPackage(artifact, destination, cache)).rejects.toThrow('checksum mismatch')
})

it('takes npm integrity from the workspace lock without querying registry metadata', async () => {
  const root = await fixture()
  const lockfile = join(root, 'pnpm-lock.yaml')
  const integrity = `sha512-${Buffer.alloc(64, 7).toString('base64')}`
  await writeFile(lockfile, JSON.stringify({ packages: { '@scope/fixture@1.2.3': { resolution: { integrity } } } }))
  expect(await runtimeNpmArchive('@scope/fixture', '1.2.3', lockfile)).toEqual({
    name: '@scope/fixture', version: '1.2.3', integrity,
    url: 'https://registry.npmjs.org/@scope/fixture/-/fixture-1.2.3.tgz',
  })
  await expect(runtimeNpmArchive('@scope/fixture', '1.2.4', lockfile)).rejects.toThrow('missing SHA-512 integrity')
  await writeFile(lockfile, JSON.stringify({ packages: { '@scope/fixture@1.2.3': { resolution: { integrity: 'sha256-invalid' } } } }))
  await expect(runtimeNpmArchive('@scope/fixture', '1.2.3', lockfile)).rejects.toThrow('missing SHA-512 integrity')
})
