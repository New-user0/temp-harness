/** Initial module manifests; owned Client libraries are compiled before shell assembly. */
import * as Cordis from '@orbit/cordis'
import * as Zod from 'zod'
import * as ClientStore from '@orbit/client-store'
import type { OrbitClientModuleManifest } from '@orbit/package-manifest'
import { STATIC_MODULE_MANIFEST_EXPORT, type PlatformModule } from './platform.ts'

/** Read the manifest a `staticLinked` library exports beside its ordinary exports. */
function compiledModule(id: string, namespace: object): OrbitClientModuleManifest {
  const manifest: unknown = Reflect.get(namespace, STATIC_MODULE_MANIFEST_EXPORT)
  if (typeof manifest !== 'object' || manifest === null
    || !('id' in manifest) || manifest.id !== id
    || !('factory' in manifest) || typeof manifest.factory !== 'function'
    || ('meta' in manifest && manifest.meta !== undefined && typeof manifest.meta !== 'function')) {
    throw new Error(`web boot: ${id} must be built with staticLinked before shell assembly`)
  }
  return manifest as OrbitClientModuleManifest
}

function platform(id: string, exports: Record<string, unknown>): OrbitClientModuleManifest {
  return { id, factory: () => exports }
}

/**
 * Supply the shell-linked identities and package-generated manifests through one protocol: Cordis, Zod, and the
 * `staticLinked` client-store. Every other `PLATFORM_MODULES` entry is answered by a Client row of the composition,
 * and the shell imports no React.
 * @returns Initial module registrations; JavaScript and metadata factories are not evaluated here.
 */
export function getStaticModules(): readonly OrbitClientModuleManifest[] {
  return Object.values({
    '@orbit/cordis': platform('@orbit/cordis', Cordis),
    'zod': platform('zod', Zod),
    '@orbit/client-store': compiledModule('@orbit/client-store', ClientStore),
  } satisfies Partial<Record<PlatformModule, OrbitClientModuleManifest>>)
}
