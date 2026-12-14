// Only the portal is public. The session worker requires a parent IPC channel.
export const PROFILE_TEMPLATES: Record<string, { bundles: string[] }> = {
  enterprise: { bundles: ['@orbit/portal-auth'] },
  'enterprise-session': { bundles: ['@orbit/enterprise-app'] },
}
export const INSTALLATION_OWNED_PROFILE_TUPLES: Readonly<Record<string, readonly string[]>> = {}
export const RETIRED_BUNDLES: ReadonlySet<string> = new Set()
