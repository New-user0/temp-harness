/** Release family discovery, publish order, tag naming, and the bump judgements. */

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { officialClientBuildEnvironment, writeClientBuildRecord } from '../client-build-environment.ts'
import { ON_DEMAND_BUNDLES } from '../../packages/util/official-bundles/src/bundles.ts'
import { releaseFamily, type ReleaseMember } from './families.ts'
import { compareVersions, nextVendorVersion, planPerPackage, planShared, reachesPayload } from './bump.ts'

/**
 * A release member standing in for a manifest on disk.
 * @param directory - repository-relative package directory.
 * @param name - package name.
 * @param manifest - manifest fields the subject reads.
 * @returns The member.
 */
function member(directory: string, name: string, manifest: Record<string, unknown> = {}): ReleaseMember {
  return { directory, name, version: '0.0.1', manifest }
}

const roots: string[] = []

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

function buildFixture(environment: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'orbit-release-build-'))
  roots.push(root)
  write(join(root, 'package.json'), `${JSON.stringify({ version: environment.ORBIT_HARNESS_CLIENT_VERSION ?? '0.0.1' })}\n`)
  write(join(root, 'apps/web/dist/index.html'), '<main></main>')
  write(join(root, 'packages/client/example/lib/client.js'), 'module.exports = {}\n')
  writeClientBuildRecord(root, environment)
  return root
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  vi.unstubAllEnvs()
})

describe('release families', () => {
  it('publishes all public experimental packages', () => {
    const members = releaseFamily('orbit').members(resolve(import.meta.dirname, '../..'))

    expect(members.find(member => member.name === '@orbit/llm-mock')?.directory).toBe('packages/llm/llm-mock')
    expect(members
      .filter(member => member.directory.startsWith('packages/experimental/'))
      .map(member => member.name)).toEqual([
      '@orbit/experimental-api-speech-to-text',
      '@orbit/app-cast',
      '@orbit/experimental-auto-review',
      '@orbit/experimental-badge-skill-bundle',
      '@orbit/experimental-browser-use-chrome-devtools-mcp',
      '@orbit/experimental-browser-use-playwright-mcp',
      '@orbit/experimental-browser-use-runtime',
      '@orbit/experimental-browser-use-stagehand-native',
      '@orbit/experimental-claude-code-mods',
      '@orbit/experimental-client-ui-claude-code-mods',
      '@orbit/client-ui-connectors',
      '@orbit/experimental-client-ui-cot-translation',
      '@orbit/client-ui-exec-host',
      '@orbit/experimental-client-ui-forge',
      '@orbit/client-ui-im-connector',
      '@orbit/client-ui-office-frame-forwarding',
      '@orbit/client-ui-read-aloud',
      '@orbit/client-ui-sidechat',
      '@orbit/client-ui-slot-inspector',
      '@orbit/experimental-client-ui-stats',
      '@orbit/experimental-client-ui-voice-input',
      '@orbit/experimental-computer-use-cua-driver-mcp',
      '@orbit/experimental-computer-use-cua-driver-native',
      '@orbit/experimental-cot-translation-bundle',
      '@orbit/cua-animations',
      '@orbit/cua-bundle',
      '@orbit/cua-macos',
      '@orbit/cua-mcp',
      '@orbit/cua-windows',
      '@orbit/cua',
      '@orbit/exec-host-local',
      '@orbit/exec-host-ssh-config',
      '@orbit/exec-host-ssh',
      '@orbit/exec-host',
      '@orbit/experimental-forge-bundle',
      '@orbit/experimental-forge-github',
      '@orbit/forge-gitlab',
      '@orbit/experimental-forge-session',
      '@orbit/experimental-forge',
      '@orbit/frame-forwarding',
      '@orbit/hook-protocol',
      '@orbit/hooks-claude-code',
      '@orbit/hooks-codex',
      '@orbit/im-bundle',
      '@orbit/im-connector-lark',
      '@orbit/im-connector-qq',
      '@orbit/im-connector',
      '@orbit/im-session-commands',
      '@orbit/im-telegram-store',
      '@orbit/im',
      '@orbit/experimental-inspector-profile',
      '@orbit/experimental-inspector',
      '@orbit/experimental-liveshare-protocol',
      '@orbit/experimental-liveshare',
      '@orbit/office-frame-forwarding-bundle',
      '@orbit/experimental-plugin-market-bundle',
      '@orbit/experimental-ralph-bundle',
      '@orbit/read-aloud-bundle',
      '@orbit/read-aloud',
      '@orbit/sandbox-policy-git',
      '@orbit/session-auto-resume',
      '@orbit/experimental-session-inspector',
      '@orbit/experimental-session-search',
      '@orbit/session-title-all-prompts-llm',
      '@orbit/experimental-session-titles-bundle',
      '@orbit/skill-badge',
      '@orbit/experimental-speech-to-text-sensevoice',
      '@orbit/experimental-speech-to-text',
      '@orbit/experimental-subagent-oar',
      '@orbit/experimental-terminal-bundle',
      '@orbit/terminal-panel',
      '@orbit/text-to-speech',
      '@orbit/timeline',
      '@orbit/tool-exec-host',
      '@orbit/tool-ralph',
      '@orbit/tool-session-query',
      '@orbit/experimental-tool-subagent-oar',
      '@orbit/tool-terminal',
      '@orbit/experimental-tool-worktree',
      '@orbit/experimental-translator',
      '@orbit/experimental-voice-input-bundle',
      '@orbit/webhook-github',
      '@orbit/webhook',
      '@orbit/experimental-webworker-packer',
      '@orbit/experimental-webworker-runtime',
      '@orbit/experimental-worktree',
    ])
  })

  it('excludes private applications from the publish set', () => {
    const root = mkdtempSync(join(tmpdir(), 'orbit-release-private-'))
    roots.push(root)
    write(join(root, 'apps/public/package.json'), '{"name":"@orbit/public","version":"0.0.1"}\n')
    write(join(root, 'apps/private/package.json'), '{"name":"@orbit/private","version":"0.0.1","private":true}\n')

    expect(releaseFamily('orbit').members(root).map(entry => entry.name)).toEqual(['@orbit/public'])
  })

  it('publishes unlisted experimental packages while retaining private exclusions', () => {
    const root = mkdtempSync(join(tmpdir(), 'orbit-release-experimental-'))
    roots.push(root)
    write(join(root, 'packages/experimental/prototype/package.json'), JSON.stringify({
      name: '@orbit/experimental-prototype',
      version: '0.0.1',
      publishConfig: { access: 'public' },
    }))
    write(join(root, 'packages/experimental/inspector/package.json'), JSON.stringify({
      name: '@orbit/experimental-inspector',
      version: '0.0.1',
      private: true,
    }))

    expect(releaseFamily('orbit').members(root).map(entry => entry.name)).toEqual([
      '@orbit/experimental-prototype',
    ])
  })

  it('bumps private orbit workspaces without adding release tags', () => {
    const root = mkdtempSync(join(tmpdir(), 'orbit-release-version-'))
    roots.push(root)
    write(join(root, 'package.json'), '{"version":"0.0.1"}\n')
    write(join(root, 'apps/desktop/package.json'), '{"version":"0.0.1","private":true}\n')
    write(join(root, 'packages/experimental/prototype/package.json'), '{"version":"0.0.1","private":true}\n')
    write(join(root, 'packages/core/unselected/package.json'), '{"version":"0.0.1"}\n')

    const orbit = releaseFamily('orbit')
    const published = member('packages/core/published', '@orbit/published')
    const { planned } = planShared(orbit, root, [published], '0.0.2')

    expect(planned.map(entry => ({ path: entry.manifestPath, tag: entry.tag }))).toEqual([
      { path: 'package.json', tag: undefined },
      { path: 'packages/core/published/package.json', tag: 'orbit-v0.0.2' },
      { path: 'apps/desktop/package.json', tag: undefined },
      { path: 'packages/experimental/prototype/package.json', tag: undefined },
    ])
  })

  it.each(['0.0.2-alpha.1', '0.0.2-canary.1', '0.0.2-rc.1'])(
    'accepts the explicit orbit prerelease version %s',
    (version) => {
      const root = mkdtempSync(join(tmpdir(), 'orbit-release-prerelease-'))
      roots.push(root)
      write(join(root, 'package.json'), '{"version":"0.0.1"}\n')

      const orbit = releaseFamily('orbit')
      const published = member('packages/core/published', '@orbit/published')
      const plan = planShared(orbit, root, [published], version)

      expect(plan.version).toBe(version)
      expect(plan.planned[1]?.tag).toBe(`orbit-v${version}`)
    },
  )

  it('names one tag for the whole orbit family and one per vendored package', () => {
    const orbit = releaseFamily('orbit')
    const vendor = releaseFamily('vendor')
    const cli = member('apps/cli', '@orbit/cli')
    const cordis = { ...member('vendor/cordis', '@orbit/cordis'), version: '4.0.1' }

    expect(orbit.tagFor(cli)).toBe('orbit-v0.0.1')
    expect(vendor.tagFor(cordis)).toBe('vendor-cordis-v4.0.1')
    // The prefix is constructed, not recovered from a tag: a version with a
    // hyphen would defeat any suffix-stripping.
    expect(vendor.tagPrefixFor({ ...cordis, version: '4.0.0-rc.7' })).toBe('vendor-cordis-v')
    expect(vendor.tagFor({ ...cordis, version: '4.0.0-rc.7' })).toBe('vendor-cordis-v4.0.0-rc.7')
  })

  it('assigns alpha and canary dist-tags only to orbit releases', () => {
    const orbit = releaseFamily('orbit')
    const vendor = releaseFamily('vendor')

    expect(orbit.distTagForVersion('0.0.2-alpha.1')).toBe('alpha')
    expect(orbit.distTagForVersion('0.0.2-canary.1')).toBe('canary')
    expect(orbit.distTagForVersion('0.0.2-rc.1')).toBe('next')
    expect(orbit.distTagForVersion('0.0.2')).toBeUndefined()
    expect(vendor.distTagForVersion('4.0.1-alpha.1')).toBe('next')
    expect(vendor.distTagForVersion('4.0.1-canary.1')).toBe('next')
  })

  it('rejects a family whose members disagree on the shared version', () => {
    const orbit = releaseFamily('orbit')
    const members = [member('apps/cli', '@orbit/cli'), { ...member('apps/web', '@orbit/web-frontend'), version: '0.0.2' }]

    expect(() => { orbit.verifyVersions(members) }).toThrow(/must share one version/)
    expect(() => { orbit.verifyVersions([members[0]!]) }).not.toThrow()
  })

  it('accepts independent vendored versions and rejects an unpublishable one', () => {
    const vendor = releaseFamily('vendor')
    const members = [
      { ...member('vendor/cordis', '@orbit/cordis'), version: '4.0.1' },
      { ...member('vendor/cosmokit', '@orbit/cosmokit'), version: '1.8.2' },
    ]

    expect(() => { vendor.verifyVersions(members) }).not.toThrow()
    expect(() => { vendor.verifyVersions([{ ...members[0]!, version: 'latest' }]) }).toThrow(/unpublishable version/)
  })

  it('requires a current official client build only for orbit artifacts', () => {
    const orbit = releaseFamily('orbit')
    const vendor = releaseFamily('vendor')
    const officialEnvironment = officialClientBuildEnvironment(resolve(import.meta.dirname, '../..'))
    vi.stubEnv('ORBIT_HARNESS_CLIENT_COMMIT_HASH', officialEnvironment.ORBIT_HARNESS_CLIENT_COMMIT_HASH)
    const official = buildFixture(officialEnvironment)
    const defaultBuild = buildFixture({})
    const missing = join(defaultBuild, 'missing')
    write(join(missing, 'package.json'), `${JSON.stringify({ version: officialEnvironment.ORBIT_HARNESS_CLIENT_VERSION })}\n`)

    expect(() => { orbit.verifyBuildArtifacts(official) }).not.toThrow()
    expect(() => { orbit.verifyBuildArtifacts(defaultBuild) }).toThrow(/ORBIT_HARNESS_CLIENT_TITLE/)
    expect(() => { orbit.verifyBuildArtifacts(missing) }).toThrow(/record.*missing/)
    expect(() => { vendor.verifyBuildArtifacts(missing) }).not.toThrow()

    write(join(official, 'packages/client/example/lib/client.js'), 'module.exports = { changed: true }\n')
    expect(() => { orbit.verifyBuildArtifacts(official) }).toThrow(/artifacts differ/)
  })

  it('publishes a dependency before its consumer, and orders ties by name', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/consumer', '@orbit/consumer', { dependencies: { '@orbit/library': 'workspace:^' } }),
      member('packages/a/library', '@orbit/library'),
      member('packages/a/zebra', '@orbit/zebra'),
    ]

    expect(orbit.publishOrder(members).order.map(entry => entry.name)).toEqual([
      '@orbit/library',
      '@orbit/consumer',
      '@orbit/zebra',
    ])
  })

  it('publishes on-demand catalog members before orbit without adding installed dependencies', () => {
    const orbit = member('apps/cli', '@orbit/cli')
    const providers = ON_DEMAND_BUNDLES.map(name => member(`packages/subagent/${name}`, name))
    const plan = releaseFamily('orbit').publishOrder([orbit, ...providers])
    expect(plan.order.map(entry => entry.name)).toEqual([...ON_DEMAND_BUNDLES.toSorted(), orbit.name])
    expect(orbit.manifest).toEqual({})
    expect(plan.droppedPeerEdges).toEqual([])
  })

  it('rejects an advertised provider missing from the public release family', () => {
    expect(() => releaseFamily('orbit').publishOrder([member('apps/cli', '@orbit/cli')]))
      .toThrow('Official catalog prerequisite')
  })

  it('keeps catalog prerequisites ahead of a orbit peer declaration', () => {
    const orbit = member('apps/cli', '@orbit/cli')
    const providers = ON_DEMAND_BUNDLES.map(name => member(`packages/subagent/${name}`, name, {
      peerDependencies: { '@orbit/cli': 'workspace:*' },
    }))
    const plan = releaseFamily('orbit').publishOrder([orbit, ...providers])
    expect(plan.order.map(entry => entry.name)).toEqual([...ON_DEMAND_BUNDLES.toSorted(), orbit.name])
    expect(plan.droppedPeerEdges).toEqual(ON_DEMAND_BUNDLES.toSorted().map(name => ({ consumer: name, peer: orbit.name })))
  })

  it.each(['dependencies', 'optionalDependencies', 'peerDependencies'])(
    'requires exact packed ORBIT_HARNESS %s while preserving external ranges', (section) => {
      const pkg = member('packages/example/provider', '@orbit/provider')
      const family = releaseFamily('orbit')
      const manifest = { name: pkg.name, version: pkg.version, [section]: { '@orbit/tools': pkg.version, external: '^4.0.0' } }
      expect(() => { family.validatePackedManifest(pkg, manifest) }).not.toThrow()
      for (const range of ['workspace:*', '^0.0.1', '~0.0.1', '0.0.2', '*']) {
        expect(() => { family.validatePackedManifest(pkg, { ...manifest, [section]: { '@orbit/tools': range } }) })
          .toThrow(`packed ${section}.@orbit/tools must equal`)
      }
    },
  )

  it('checks packed identities and preserves independent vendor versions', () => {
    const pkg = member('vendor/example', '@orbit/example')
    const family = releaseFamily('vendor')
    expect(() => { family.validatePackedManifest(pkg, { name: pkg.name, version: pkg.version, dependencies: { '@orbit/tools': '^4.0.0' } }) })
      .not.toThrow()
    expect(() => { family.validatePackedManifest(pkg, { name: '@orbit/other', version: pkg.version }) }).toThrow('packed identity')
    expect(() => { family.validatePackedManifest(pkg, { name: pkg.name, version: '0.0.2' }) }).toThrow('packed identity')
  })

  it('reports a runtime dependency cycle instead of emitting an arbitrary order', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/left', '@orbit/left', { dependencies: { '@orbit/right': 'workspace:^' } }),
      member('packages/a/right', '@orbit/right', { dependencies: { '@orbit/left': 'workspace:^' } }),
    ]

    expect(() => { orbit.publishOrder(members) }).toThrow(/dependency cycle/)
  })

  it('publishes a peer before its consumer', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/consumer', '@orbit/consumer', { peerDependencies: { '@orbit/zebra': 'workspace:^' } }),
      member('packages/a/zebra', '@orbit/zebra'),
    ]

    // Name order alone would place the consumer first; the peer edge moves it.
    expect(orbit.publishOrder(members).order.map(entry => entry.name)).toEqual([
      '@orbit/zebra',
      '@orbit/consumer',
    ])
  })

  it('orders around a peer cycle rather than refusing to publish, and reports the edge it dropped', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/left', '@orbit/left', { peerDependencies: { '@orbit/right': 'workspace:^' } }),
      member('packages/a/right', '@orbit/right', { peerDependencies: { '@orbit/left': 'workspace:^' } }),
    ]

    // Sibling packages declare each other as peers, and npm treats an unmet peer
    // as a warning, so this pair has to publish rather than fail the release.
    const plan = orbit.publishOrder(members)
    expect(plan.order.map(entry => entry.name)).toEqual([
      '@orbit/right',
      '@orbit/left',
    ])
    // One of the two edges has to give, and which one it is belongs in the log.
    expect(plan.droppedPeerEdges).toEqual([
      { consumer: '@orbit/right', peer: '@orbit/left' },
    ])
  })

  it('honours an install edge even when a peer cycle surrounds it', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/base', '@orbit/base', { peerDependencies: { '@orbit/consumer': 'workspace:^' } }),
      member('packages/a/consumer', '@orbit/consumer', {
        dependencies: { '@orbit/base': 'workspace:^' },
        peerDependencies: { '@orbit/base': 'workspace:^' },
      }),
    ]

    // The install edge is absolute: base publishes first, and the peer edge that
    // would reverse it is the one dropped.
    const plan = orbit.publishOrder(members)
    expect(plan.order.map(entry => entry.name)).toEqual([
      '@orbit/base',
      '@orbit/consumer',
    ])
    expect(plan.droppedPeerEdges).toEqual([
      { consumer: '@orbit/base', peer: '@orbit/consumer' },
    ])
  })

  it('refuses an order that would publish a consumer before a dependency it installs', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/alpha', '@orbit/alpha', { peerDependencies: { '@orbit/bravo': 'workspace:^' } }),
      member('packages/a/bravo', '@orbit/bravo', { peerDependencies: { '@orbit/charlie': 'workspace:^' } }),
      member('packages/a/charlie', '@orbit/charlie', { dependencies: { '@orbit/alpha': 'workspace:^' } }),
    ]

    // A cycle of two peer edges closed by one install edge: dropping a peer edge
    // would order this, and the traversal drops the install edge instead. That
    // order would publish charlie before the alpha it installs, so it is refused
    // here rather than published.
    expect(() => { orbit.publishOrder(members) }).toThrow(/no publish order honours @orbit\/charlie -> @orbit\/alpha/)
  })

  it('ignores devDependencies when ordering', () => {
    const orbit = releaseFamily('orbit')
    const members = [
      member('packages/a/alpha', '@orbit/alpha', { devDependencies: { '@orbit/zebra': 'workspace:^' } }),
      member('packages/a/zebra', '@orbit/zebra'),
    ]

    // A dev dependency is absent from the published package, so it must not move
    // the consumer behind it.
    expect(orbit.publishOrder(members).order.map(entry => entry.name)).toEqual([
      '@orbit/alpha',
      '@orbit/zebra',
    ])
  })

  it('accepts the harness payload and keeps upstream payloads for vendored packages', () => {
    const orbit = releaseFamily('orbit')
    const vendor = releaseFamily('vendor')
    const harness = member('packages/a/library', '@orbit/library')
    const vendored = member('vendor/cordis', '@orbit/cordis')

    expect(() => { orbit.validatePayload(harness, ['package/lib/index.js', 'package/lib/index.js.map', 'package/src/index.ts']) }).not.toThrow()
    expect(() => { vendor.validatePayload(vendored, ['package/lib/index.js', 'package/src/index.ts']) }).not.toThrow()
    expect(() => { vendor.validatePayload(vendored, []) }).toThrow(/empty tarball/)
  })

  it('requires the installed package payload the build stages', () => {
    const orbit = releaseFamily('orbit')
    const installed = member('apps/cli', '@orbit/cli')

    expect(() => { orbit.validatePayload(installed, ['package/lib/index.js', 'package/src/bin.ts']) })
      .toThrow(/@orbit\/cli packed no documentation/)
    expect(() => { orbit.validatePayload(installed, ['package/lib/index.js', 'package/docs/guide.md', 'package/src/bin.ts']) })
      .toThrow(/@orbit\/cli packed no upgrade guide index/)
    const docs = ['package/docs/guide.md', 'package/docs/upgrade-guide/README.md']
    expect(() => { orbit.validatePayload(installed, ['package/lib/index.js', ...docs]) })
      .toThrow(/@orbit\/cli packed no source/)
    expect(() => { orbit.validatePayload(installed, ['package/lib/index.js', ...docs, 'package/src/bin.ts']) })
      .not.toThrow()
  })

  it('requires a staged documentation tree only for the family that publishes it', () => {
    expect(releaseFamily('orbit').requiresStagedOrbitDocs).toBe(true)
    expect(releaseFamily('vendor').requiresStagedOrbitDocs).toBe(false)
  })

  it('drives the installed entry only for the family that publishes one', () => {
    expect(releaseFamily('orbit').installedEntry).toEqual({ packageName: '@orbit/cli', binPath: 'lib/bin.js' })
    expect(releaseFamily('vendor').installedEntry).toBeUndefined()
  })

  it('rejects an unknown family identifier', () => {
    expect(() => { releaseFamily('native') }).toThrow(/unknown release family/)
  })
})

describe('vendored version baseline', () => {
  it('drops an upstream prerelease segment and increments the patch', () => {
    expect(nextVendorVersion('4.0.0-rc.7', undefined)).toBe('4.0.1')
    expect(nextVendorVersion('1.0.0-rc.5', undefined)).toBe('1.0.1')
    expect(nextVendorVersion('1.8.1', undefined)).toBe('1.8.2')
  })

  it('increments from the last published version when a re-sync restored a lower one', () => {
    // Upstream moved rc.7 -> rc.8 after this repository published 4.0.1;
    // incrementing the manifest alone would name 4.0.1 a second time.
    expect(nextVendorVersion('4.0.0-rc.8', '4.0.1')).toBe('4.0.2')
    expect(nextVendorVersion('4.1.0', '4.0.1')).toBe('4.1.1')
  })

  it('appends a rehearsal prerelease without consuming its release numbers', () => {
    // A rehearsal burns 4.0.1-rc.1 and leaves 4.0.1 free, so the stable release
    // that follows takes those same numbers instead of skipping to 4.0.2.
    expect(nextVendorVersion('4.0.0-rc.7', undefined, 'rc.1')).toBe('4.0.1-rc.1')
    expect(nextVendorVersion('4.0.0-rc.7', '4.0.1-rc.1', 'rc.2')).toBe('4.0.1-rc.2')
    expect(nextVendorVersion('4.0.0-rc.7', '4.0.1-rc.1')).toBe('4.0.1')
    expect(nextVendorVersion('4.0.0-rc.7', '4.0.1')).toBe('4.0.2')
  })

  it('reads every member at the last Cordis release tag, not at its own tags', () => {
    const root = mkdtempSync(join(tmpdir(), 'orbit-release-vendor-'))
    roots.push(root)
    const git = (...args: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args])
    const manifest = (directory: string, name: string, version: string) => {
      write(join(root, directory, 'package.json'), `${JSON.stringify({ name, version })}\n`)
    }
    git('init', '-q')
    manifest('vendor/cordis', '@orbit/cordis', '4.2.0-alpha.1')
    manifest('vendor/cosmokit', '@orbit/cosmokit', '1.10.0-alpha.1')
    git('add', '-A')
    git('commit', '-q', '-m', 'release')
    // Only the Cordis tag marks the release; cosmokit's own newest tag is older.
    git('tag', 'vendor-cordis-v4.2.0-alpha.1')
    git('tag', 'vendor-cosmokit-v1.8.6-alpha.2')
    manifest('vendor/im/core', '@orbit/cordis-plugin-im-core', '5.0.0-alpha.0')
    git('add', '-A')
    git('commit', '-q', '-m', 'add im')

    const members = releaseFamily('vendor').members(root)
    const planned = planPerPackage(releaseFamily('vendor'), root, members, 'alpha.2')

    expect(planned.map(entry => [entry.label, entry.to])).toEqual([
      ['vendor/cordis', '4.2.0-alpha.2'],
      ['vendor/cosmokit', '1.10.0-alpha.2'],
      ['vendor/im/core', '5.0.1-alpha.2'],
    ])
  })
})

describe('version precedence', () => {
  it('orders alpha, canary, and release-candidate versions by semver precedence', () => {
    expect(compareVersions('4.0.1-alpha.1', '4.0.1-canary.1')).toBeLessThan(0)
    expect(compareVersions('4.0.1-canary.1', '4.0.1-rc.1')).toBeLessThan(0)
    expect(compareVersions('4.0.1-rc.1', '4.0.1')).toBeLessThan(0)
  })

  it('ranks a release above the prerelease it follows', () => {
    // git --sort=v:refname disagrees, placing 4.0.1-rc.1 above 4.0.1, which is
    // why the newest published version is chosen here rather than by git.
    expect(compareVersions('4.0.1', '4.0.1-rc.1')).toBeGreaterThan(0)
    expect(compareVersions('4.0.1-rc.1', '4.0.1')).toBeLessThan(0)
  })

  it('compares numeric prerelease fields numerically', () => {
    expect(compareVersions('4.0.1-rc.10', '4.0.1-rc.1')).toBeGreaterThan(0)
    expect(compareVersions('4.0.1-rc.2', '4.0.1-rc.10')).toBeLessThan(0)
  })

  it('ranks a numeric field below an alphanumeric one, and a shorter list below a longer', () => {
    expect(compareVersions('4.0.1-1', '4.0.1-alpha')).toBeLessThan(0)
    expect(compareVersions('4.0.1-rc', '4.0.1-rc.1')).toBeLessThan(0)
    expect(compareVersions('4.0.2', '4.0.1')).toBeGreaterThan(0)
    expect(compareVersions('4.0.1-rc.1', '4.0.1-rc.1')).toBe(0)
  })
})

describe('payload change judgement', () => {
  const sourceShipping = member('vendor/cosmokit', '@orbit/cosmokit', {
    files: ['lib/index.js', 'lib/types/**/*.d.ts', 'src'],
  })
  const buildOutputOnly = member('vendor/cordis', '@orbit/cordis', {
    files: ['lib/index.js', 'lib/types/**/*.d.ts', 'bin.js'],
  })

  it('counts the manifest and the files npm always publishes', () => {
    expect(reachesPayload(sourceShipping, 'vendor/cosmokit/package.json')).toBe(true)
    expect(reachesPayload(sourceShipping, 'vendor/cosmokit/README.md')).toBe(true)
    expect(reachesPayload(sourceShipping, 'vendor/cosmokit/src/index.ts')).toBe(true)
  })

  it('counts build inputs for a package whose payload is build output', () => {
    // cordis publishes lib/ only, and lib/ is not tracked: without this, a real
    // source change reads as "nothing changed" and the next publish fails on a
    // version whose bytes moved.
    expect(reachesPayload(buildOutputOnly, 'vendor/cordis/src/context.ts')).toBe(true)
    expect(reachesPayload(buildOutputOnly, 'vendor/cordis/tsconfig.json')).toBe(true)
  })

  it('ignores paths no tarball carries', () => {
    expect(reachesPayload(sourceShipping, 'vendor/cosmokit/tests/unit.spec.ts')).toBe(false)
    expect(reachesPayload(sourceShipping, 'vendor/cosmokit/CHANGELOG.md')).toBe(false)
    // The README pattern is deliberately loose: over-reporting a change costs one
    // unnecessary patch bump, while under-reporting fails the next publish on a
    // version whose bytes moved.
    expect(reachesPayload(sourceShipping, 'vendor/cosmokit/README.i18n.yaml')).toBe(true)
    expect(reachesPayload(member('packages/a/library', '@orbit/library', { files: ['lib/index.js'] }),
      'packages/a/library/tests/library.spec.ts')).toBe(false)
  })
})
