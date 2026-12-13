/** Orbit, its vendored dependencies and its native packages share an npm scope and have separate versions. */

import { globSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const independentPackages = new Set(globSync([
  'vendor/*/package.json',
  'vendor/im/*/package.json',
  'native/system/package.json',
  'native/system/packages/*/package.json',
], { cwd: root }).map(path => (JSON.parse(readFileSync(resolve(root, path.replaceAll('\\', '/')), 'utf8')) as { name: string }).name))

/**
 * @param dir - Repository-relative package directory with forward slashes.
 * @returns Whether the vendor or native workspace owns the package version and license.
 */
export function isIndependentPackageDirectory(dir: string): boolean {
  return dir.startsWith('vendor/') || dir === 'native/system' || dir.startsWith('native/system/packages/')
}

/**
 * Identify packages that follow the Orbit release version, including private members.
 * @param name - Scoped npm name without a version or subpath.
 * @param independent - Names owned by the vendor and native workspaces.
 * @returns Whether the package belongs to the shared Orbit version sequence.
 */
export function isOrbitPackage(name: string, independent: ReadonlySet<string> = independentPackages): boolean {
  return name.startsWith('@orbit/') && !independent.has(name)
}

/**
 * The portal exports React source directly to its host application and has no Cordis entry.
 * @param dir - Repository-relative package directory with forward slashes.
 * @param name - Manifest name.
 * @returns Whether the manifest owns the private portal source entry.
 */
export function isPrivatePortalPackage(dir: string, name: string | undefined): boolean {
  return dir === 'packages/client/portal' && name === '@orbit/client-portal'
}
