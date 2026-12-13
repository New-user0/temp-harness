/** MCP resource and server-manager ownership across the resolved shipped profile templates. */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { composeEntries, loadProfile } from '@orbit/app-boot'
import { PROFILE_TEMPLATES } from '@orbit/official-bundles'

const installAnchor = fileURLToPath(new URL('../package.json', import.meta.url))
const resourcePackage = '@orbit/mcp-resources'

describe('shipped MCP resource composition', () => {
  it.each(Object.keys(PROFILE_TEMPLATES))('%s uses the resource consumer from its base layer without a server', (name) => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-profile-mcp-'))
    try {
      const profile = loadProfile('orbit', name, installAnchor, home)
      const warnings: string[] = []
      const rows = composeEntries([
        ...profile.layers.map(layer => layer.patches),
        profile.patches,
      ], message => warnings.push(message))

      const managed = name === 'enterprise' || name === 'enterprise-session'
      const consumers = managed ? [] : [{ id: 'mcp-resources', name: resourcePackage }]
      expect(rows.filter(row => row.name === resourcePackage)).toEqual(consumers)
      expect(rows.filter(row => row.name === '@orbit/mcp-client')).toEqual([])
      expect(warnings).toEqual([])

      const owners = profile.layers.filter((layer) => {
        const manifest = JSON.parse(readFileSync(join(layer.packageDir, 'package.json'), 'utf8')) as {
          dependencies?: Record<string, string>
        }
        return manifest.dependencies?.[resourcePackage] !== undefined
      })
      const owner = name === 'sdk-minimal' ? '@orbit/sdk-minimal' : '@orbit/base'
      expect(owners.map(layer => layer.packageName)).toEqual(managed ? [] : [owner])
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })

  it.each(Object.keys(PROFILE_TEMPLATES))('%s mounts the server manager only with the Web and SDK applications', (name) => {
    const home = mkdtempSync(join(tmpdir(), 'orbit-profile-mcp-'))
    try {
      const profile = loadProfile('orbit', name, installAnchor, home)
      const rows = composeEntries([...profile.layers.map(layer => layer.patches), profile.patches])
      // `sdk-preset` layers its bundle over the SDK application, which mounts the manager.
      const application = profile.layers.some(layer => layer.packageName === '@orbit/web-app'
        || layer.packageName === '@orbit/sdk-app')
      expect(application).toBe(name === 'web' || name === 'sdk' || name === 'sdk-preset')
      expect(rows.filter(row => row.name === '@orbit/mcp-manager')).toEqual(application
        ? [{ id: 'mcp-manager', name: '@orbit/mcp-manager', inject: ['credentials'] }]
        : [])
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})
