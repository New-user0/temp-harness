/** Filesystem ownership for the Electron-managed desktop installation. */

import { join } from 'node:path'
import { resolveOrbitHome } from '@orbit/home-paths'

/** Stable desktop installation paths under the shared Harness home. */
export interface DesktopPaths {
  readonly profile: string
  readonly lock: string
}

/**
 * Resolve every Electron-owned path without changing the shared data roots.
 * @param orbitHome - Harness home shared with npm-installed orbit.
 * @returns immutable desktop path set.
 */
export function resolveDesktopPaths(orbitHome: string = resolveOrbitHome()): DesktopPaths {
  return {
    profile: join(orbitHome, 'profiles', 'desktop'),
    lock: join(orbitHome, 'profiles', 'desktop', 'lock'),
  }
}
