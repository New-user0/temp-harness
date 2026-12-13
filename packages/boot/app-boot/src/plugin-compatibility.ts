/** Evaluate plugin orbit requirements (`engines.orbit`, else orbit peers) without importing plugin code. */

import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import semver from 'semver'

// The vendor and native packages share Orbit's scope but follow separate version sequences.
const independentPeers = new Set([
  '@orbit/cordis', '@orbit/cordis-element', '@orbit/cordis-fetch-file', '@orbit/cordis-plugin-group',
  '@orbit/cordis-plugin-hmr', '@orbit/cordis-plugin-http', '@orbit/cordis-plugin-include', '@orbit/cordis-plugin-loader',
  '@orbit/cordis-plugin-logger-console', '@orbit/cordis-plugin-timer', '@orbit/cordis-plugin-im-core',
  '@orbit/cordis-plugin-im-adapter-lark', '@orbit/cordis-plugin-im-adapter-qq', '@orbit/cordis-plugin-im-adapter-telegram',
  '@orbit/cordis-plugin-im-markdown', '@orbit/cosmokit', '@orbit/libreoffice-kit', '@orbit/satori-element', '@orbit/schemastery',
  '@orbit/node-addon-system-workspace', '@orbit/node-addon-system', '@orbit/node-addon-system-darwin-arm64',
  '@orbit/node-addon-system-darwin-x64', '@orbit/node-addon-system-linux-arm64', '@orbit/node-addon-system-linux-x64',
])

/** Unmet orbit requirements and the exact plugin/runtime exemption decision. */
export interface PluginCompatibility {
  name: string
  version: string
  runtimeVersion: string
  /** Only requirements the running orbit-harness version does not satisfy: `engines.orbit`, or orbit peer package names. */
  requirements: Record<string, string>
  exempted: boolean
}

function objectOf(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${field} must be an object`)
  }
  return value as Record<string, unknown>
}

function runtimeVersionOf(value: unknown): string {
  if (typeof value !== 'string' || semver.valid(value) === null) {
    throw new Error(`Invalid orbit runtime version: ${JSON.stringify(value)}; expected a semantic version`)
  }
  return value
}

function identityField(manifest: Record<string, unknown>, field: 'name' | 'version'): string {
  const value = Object.hasOwn(manifest, field) ? manifest[field] : undefined
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Plugin manifest ${field} must be a non-empty string when orbit requirements are unmet`)
  }
  return value
}

/**
 * Read this app-boot package's version in both source and bundled installations.
 * @returns the validated runtime semantic version, preserving its exact spelling.
 * @throws if package.json cannot be read or its version is missing or invalid.
 */
export function getOrbitRuntimeVersion(): string {
  // The executable's virtual filesystem intercepts string paths, not URL arguments.
  const filename = fileURLToPath(new URL('../package.json', import.meta.url))
  const manifest = objectOf(JSON.parse(fs.readFileSync(filename, 'utf8')), 'app-boot package.json')
  return runtimeVersionOf(Object.hasOwn(manifest, 'version') ? manifest.version : undefined)
}

function satisfies(runtimeVersion: string, range: string): boolean {
  return range.trim() !== '' && semver.satisfies(runtimeVersion, range, { includePrerelease: true })
}

function unmetRequirements(fields: Record<string, unknown>, runtimeVersion: string): Record<string, string> {
  const engines = Object.hasOwn(fields, 'engines') ? objectOf(fields.engines, 'Plugin manifest engines') : {}
  if (Object.hasOwn(engines, 'orbit')) {
    const range = engines.orbit
    if (typeof range !== 'string') throw new Error('Plugin manifest engines.orbit must be a string')
    return satisfies(runtimeVersion, range) ? {} : { 'engines.orbit': range }
  }
  if (!Object.hasOwn(fields, 'peerDependencies')) return {}
  const dependencies = objectOf(fields.peerDependencies, 'Plugin manifest peerDependencies')
  const unmet: Record<string, string> = {}
  for (const [name, range] of Object.entries(dependencies)) {
    if (typeof range !== 'string') {
      throw new Error(`Plugin manifest peerDependencies[${JSON.stringify(name)}] must be a string`)
    }
    if (!name.startsWith('@orbit/') || independentPeers.has(name)) continue
    const requirement = ['workspace:^', 'workspace:~', 'workspace:*'].includes(range) ? runtimeVersion : range
    if (!satisfies(runtimeVersion, requirement)) unmet[name] = range
  }
  return unmet
}

/**
 * Check the plugin's orbit requirements against the runtime. An own `engines.orbit` range decides alone and
 * peerDependencies are ignored; otherwise every peer on the Orbit release version must match.
 * Prereleases participate in ranges. For peers only, workspace:^, workspace:~, and workspace:* refer to
 * the current runtime; other empty or invalid ranges, including any workspace: `engines.orbit`, are unmet.
 * @param manifest - parsed plugin package.json; inherited fields are ignored.
 * @param exemptions - exact plugin name@version keys mapped to exact runtime versions.
 * @param runtimeVersion - running orbit-harness version, defaulting to this app-boot package.
 * @returns unmet requirements and exemption status, or undefined when every requirement is met.
 * @throws for malformed manifest engines or peer fields, invalid runtime versions, or missing identity on a mismatch.
 */
export function evaluatePluginCompatibility(
  manifest: object,
  exemptions: Readonly<Record<string, readonly string[]>> = {},
  runtimeVersion = getOrbitRuntimeVersion(),
): PluginCompatibility | undefined {
  runtimeVersionOf(runtimeVersion)
  const fields = objectOf(manifest, 'Plugin manifest')
  const requirements = unmetRequirements(fields, runtimeVersion)
  if (Object.keys(requirements).length === 0) return undefined
  const name = identityField(fields, 'name')
  const version = identityField(fields, 'version')
  const key = `${name}@${version}`
  const exemptedVersions = Object.hasOwn(exemptions, key) ? exemptions[key] : undefined
  const exempted = exemptedVersions?.includes(runtimeVersion) === true
  return { name, version, runtimeVersion, requirements, exempted }
}

/**
 * Describe unmet requirements, their risk, and the exact-version remedy.
 * Surfaces with their own grant mechanism or locale render the structured result themselves.
 * @param issue - incompatible plugin/runtime result, including exempted mismatches.
 * @returns an English diagnostic for logs and stderr.
 */
export function pluginCompatibilityWarning(issue: PluginCompatibility): string {
  const key = `${issue.name}@${issue.version}`
  return `Plugin ${key} is incompatible with orbit ${issue.runtimeVersion}: requirements ${JSON.stringify(issue.requirements)}. `
    + 'Running it may cause crashes or data loss. '
    + 'Update the plugin or install a plugin version compatible with this orbit runtime. '
    + `To accept this risk explicitly, grant the exact-version exemption for ${key} on orbit ${issue.runtimeVersion} with \`orbit-harness plugin allow-version\` or the plugin manager, then retry the installation or restart orbit. `
    + `Exact-version exemption: ${issue.exempted ? 'active' : 'not active'}.`
}
