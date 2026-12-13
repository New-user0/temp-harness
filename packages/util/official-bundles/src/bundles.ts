/** The bundle package names the orbit installation selects, offers, installs on demand, or retires. */

/** Installation-owned defaults used when a shipped profile is first opened. */
export interface ProfileTemplate {
  /** Ordered bundle layer list. */
  bundles: readonly string[]
}

/** The shipped profile templates auto-initialized on first use, by name. */
export const PROFILE_TEMPLATES: Record<string, ProfileTemplate> = {
  acp: {
    bundles: ['@orbit/base', '@orbit/acp-app'],
  },
  web: {
    bundles: ['@orbit/base', '@orbit/web-app'],
  },
  enterprise: {
    bundles: ['@orbit/portal-auth'],
  },
  'enterprise-session': {
    bundles: ['@orbit/enterprise-app'],
  },
  headless: {
    bundles: ['@orbit/base', '@orbit/headless'],
  },
  sdk: {
    bundles: ['@orbit/base', '@orbit/sdk-app'],
  },
  'sdk-preset': {
    bundles: ['@orbit/base', '@orbit/sdk-app', '@orbit/sdk-preset'],
  },
  'sdk-minimal': {
    bundles: ['@orbit/sdk-minimal'],
  },
}

/**
 * Installation-owned bundle tuples that an earlier release wrote into a shipped profile; app-boot replaces an exact
 * match with the {@link PROFILE_TEMPLATES} entry of the same name and leaves every other list untouched.
 */
export const INSTALLATION_OWNED_PROFILE_TUPLES: Readonly<Record<string, readonly string[]>> = {
  headless: ['@orbit/base', '@orbit/web-app', '@orbit/headless'],
}

/** Bundles an earlier release shipped and the installation no longer carries; app-boot removes them from profiles. */
export const RETIRED_BUNDLES: ReadonlySet<string> = new Set([
  // The Web composition mounts Schedule itself
  // ([upgrade guide](../../../../docs/upgrade-guide/v0.2.0-rc.2/schedule-bundle-retired/guide.md)).
  '@orbit/experimental-schedule-bundle',
  '@orbit/experimental-agent-team-profile',
  // The Web composition mounts personalized recommendations itself
  // ([upgrade guide](../../../../docs/upgrade-guide/v0.2.2-rc.5/personalized-recommendations-bundle-retired/guide.md)).
  '@orbit/personalized-recommendations',
  // The Web composition mounts the Hosted chat import row itself; the package stays installed as its plugin
  // ([upgrade guide](../../../../docs/upgrade-guide/v0.2.3-alpha.4/hosted-chat-import-bundle-retired/guide.md)).
  '@orbit/hosted-chat-import',
])

/** The bundle list a `orbit-harness plugin` init uses for a name with no shipped template. */
export const DEFAULT_PROFILE_BUNDLES: readonly string[] = ['@orbit/base']

/**
 * The bundles the orbit installation ships for a person to switch on: each a
 * runtime dependency of the installation that declares `orbit.bundle.patch`,
 * an `icon`, and `./locale/*.json` display metadata, selected by no shipped
 * template, and offered switched off by the plugin manager when listed
 * ([rationale](../../../../.agents/notes/implemented/process/2026-09-15-shipped-optional-bundles.md),
 * [admission](../../../../.agents/notes/implemented/architecture/2026-09-21-experimental-capabilities-as-optional-bundles.md)).
 */
export const OPTIONAL_BUNDLES: readonly string[] = [
  '@orbit/cua-bundle',
  '@orbit/cua-mcp',
  '@orbit/timeline',
  '@orbit/office-frame-forwarding-bundle',
  '@orbit/experimental-session-search',
  '@orbit/experimental-ralph-bundle',
  '@orbit/experimental-terminal-bundle',
  '@orbit/experimental-badge-skill-bundle',
  '@orbit/experimental-session-titles-bundle',
  '@orbit/experimental-voice-input-bundle',
  '@orbit/read-aloud-bundle',
  '@orbit/experimental-cot-translation-bundle',
  '@orbit/experimental-auto-review',
  '@orbit/experimental-inspector-profile',
  '@orbit/experimental-liveshare',
  '@orbit/experimental-plugin-market-bundle',
  '@orbit/experimental-tool-worktree',
  '@orbit/experimental-forge-bundle',
  '@orbit/session-auto-resume',
  '@orbit/client-ui-connectors',
  '@orbit/client-ui-exec-host',
]

/** Public ORBIT_HARNESS release members available through the ordinary on-demand bundle installer. */
export const ON_DEMAND_BUNDLES: readonly string[] = [
  '@orbit/subagent-claude-code',
  '@orbit/subagent-codex',
]

/**
 * The official connector bundles: public ORBIT_HARNESS release members published at the ORBIT_HARNESS version and installed separately.
 * The installation does not ship them, and the plugin manager does not list one until a profile installs it.
 * `OFFICIAL_CONNECTOR_CATALOG` embeds their metadata in this order.
 */
export const CONNECTOR_BUNDLES: readonly string[] = [
  '@orbit/feishu',
  '@orbit/wecom',
  '@orbit/dingtalk',
  '@orbit/tencent-meeting',
  '@orbit/notion',
  '@orbit/tencent-docs',
  '@orbit/linear',
]
