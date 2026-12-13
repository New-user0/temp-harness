import { execFile } from 'node:child_process'
import { copyFile, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { preflightDesktopPublishLocal } from '@orbit/desktop-publisher/preflight-desktop-publish-local.mjs'

it('checks the retained preset before approval and the approved preset before upload without opening credentials', async () => {
  const root = await mkdtemp(join(tmpdir(), 'publish-preflight-'))
  try {
    const configRoot = join(root, 'packaging')
    const releases = join(root, 'custom-releases')
    const manifest = join(releases, '42', '2')
    await mkdir(manifest, { recursive: true })
    await writeFile(join(manifest, 'manifest.json'), JSON.stringify({ source: { preset: 'test' } }))
    const env = { ORBIT_HARNESS_PACKAGING_CONFIG_DIR: configRoot, ORBIT_HARNESS_DESKTOP_RELEASES_DIR: releases,
      DESKTOP_PACKAGE_SELECTION: JSON.stringify({ run: { id: 42, run_attempt: 2 } }) }
    await expect(preflightDesktopPublishLocal(env)).rejects.toThrow(`publication configuration is missing, unreadable or invalid JSON: ${join(configRoot, 'publishing', 'test.json')}`)
    await mkdir(join(configRoot, 'publishing'), { recursive: true })
    await writeFile(join(configRoot, 'publishing', 'test.json'), JSON.stringify({ credentialsFile: join(root, 'absent-secret.json') }))
    await expect(preflightDesktopPublishLocal(env)).resolves.toBeUndefined()
    const approved = { ...env, DESKTOP_PUBLISH_ROUTE: JSON.stringify({ preset: 'production' }) }
    await expect(preflightDesktopPublishLocal(approved)).rejects.toThrow('production.json')
    await writeFile(join(configRoot, 'publishing', 'production.json'), '{secret-invalid-json')
    await expect(preflightDesktopPublishLocal(approved)).rejects.toThrow('invalid JSON')
    await writeFile(join(configRoot, 'publishing', 'production.json'), '[]')
    await expect(preflightDesktopPublishLocal(approved)).rejects.toThrow('must be a JSON object')
    await writeFile(join(configRoot, 'publishing', 'production.json'), '{}')
    await expect(preflightDesktopPublishLocal(approved)).resolves.toBeUndefined()
    await expect(preflightDesktopPublishLocal({ ...approved, DESKTOP_PUBLISH_ROUTE: '{"preset":"../test"}' })).rejects.toThrow('preset must be')
    await expect(preflightDesktopPublishLocal({ ...env, DESKTOP_PACKAGE_SELECTION: '{"run":{"id":"../42","run_attempt":2}}' })).rejects.toThrow('positive run ID')
    await expect(preflightDesktopPublishLocal({ ...env, ORBIT_HARNESS_DESKTOP_RELEASES_DIR: '' })).rejects.toThrow('retained package manifest')
    await expect(preflightDesktopPublishLocal({ ...env, ORBIT_HARNESS_PACKAGING_CONFIG_DIR: 'relative' })).rejects.toThrow('absolute machine')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('runs both retained and approved preflights without installed dependencies', async () => {
  const root = await mkdtemp(join(tmpdir(), 'publish-local-cli-'))
  try {
    const script = join(root, 'preflight.mjs')
    await copyFile(new URL('../../desktop-publisher/src/preflight-desktop-publish-local.mjs', import.meta.url), script)
    await mkdir(join(root, 'releases', '42', '2'), { recursive: true })
    await writeFile(join(root, 'releases', '42', '2', 'manifest.json'), JSON.stringify({ source: { preset: 'test' } }))
    const config = join(root, 'config')
    await mkdir(join(config, 'publishing'), { recursive: true })
    await writeFile(join(config, 'publishing', 'test.json'), '{}')
    const env = {
      ORBIT_HARNESS_PACKAGING_CONFIG_DIR: config,
      DESKTOP_PACKAGE_SELECTION: JSON.stringify({ run: { id: 42, run_attempt: 2 } }),
    }
    const run = promisify(execFile)
    await run(process.execPath, [script], { cwd: root, env })
    const approved = { ...env, DESKTOP_PUBLISH_ROUTE: JSON.stringify({ preset: 'production' }) }
    await expect(run(process.execPath, [script], { cwd: root, env: approved })).rejects.toThrow('production.json')
    await writeFile(join(config, 'publishing', 'production.json'), '{}')
    await run(process.execPath, [script], { cwd: root, env: approved })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('rejects missing website preparation outputs before reading local configuration', async () => {
  await expect(preflightDesktopPublishLocal({ ORBIT_HARNESS_PACKAGING_CONFIG_DIR: tmpdir(), DESKTOP_PUBLISH_ROUTE: '' }))
    .rejects.toThrow('selected package must identify a positive run ID and attempt')
})
