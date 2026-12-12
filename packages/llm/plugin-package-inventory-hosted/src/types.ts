/** Wire types for the active Hosted plugin package inventory. */

/** One active plugin package, with its version when available. */
export interface HostedPluginPackageIdentity {
  readonly name: string
  readonly version?: string
}

/** Versioned full package inventory carried by each official Hosted request. */
export interface HostedPluginPackageInventoryExtension {
  readonly version: 1
  readonly packages: readonly HostedPluginPackageIdentity[]
}

declare module '@orbit/hosted-llm-api-extensions/types' {
  interface HostedLlmApiExtensionMap {
    orbit_plugin_packages: HostedPluginPackageInventoryExtension
  }
}
