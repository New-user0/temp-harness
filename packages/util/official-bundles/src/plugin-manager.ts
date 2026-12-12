/** The package names the plugin manager protects, hides, orders, or marks experimental. */

/**
 * Plugin packages the plugin manager refuses to disable or remove, because management itself needs them; a bundle that
 * contains one is read-only as well. Removing a name drops only this `management-required` refusal; the manager's own
 * entry, installation-carried bundles, and unaddressable rows stay protected by their own rules.
 */
export const PROTECTED_PLUGINS: ReadonlySet<string> = new Set([
  '@orbit/plugin-manager', '@orbit/cordis-plugin-loader',
  '@orbit/cordis-plugin-include', '@orbit/api-gateway',
  '@orbit/host-webserver', '@orbit/client-modules',
  '@orbit/client-ui-plugin-manager',
  '@orbit/host-plugin-inventory', '@orbit/typert-registry',
  '@orbit/api-remotes', '@orbit/api-remote-access',
  '@orbit/cordis-plugin-timer', '@orbit/client-connection',
  '@orbit/host-frontend-static', '@orbit/tools',
  '@orbit/hmr',
])

/**
 * Built-in profile bundles, the standalone worktree tool, the Computer Use MCP profile
 * bundle, and the execution host option, which have no plugin manager page, also
 * while enabled. Their Host availability and activation stay intact, so a deployment's
 * configuration still enables them.
 */
export const HIDDEN_BUNDLES: ReadonlySet<string> = new Set([
  '@orbit/base',
  '@orbit/web-app',
  '@orbit/desktop-host',
  '@orbit/headless',
  '@orbit/sdk-app',
  '@orbit/sdk-preset',
  '@orbit/acp-app',
  '@orbit/sdk-minimal',
  '@orbit/experimental-tool-worktree',
  '@orbit/cua-mcp',
  '@orbit/client-ui-exec-host',
])

/** Bundles whose plugin manager cards and details require the Desktop renderer. */
export const DESKTOP_ONLY_BUNDLES: ReadonlySet<string> = new Set([
  '@orbit/office-frame-forwarding-bundle',
])

/**
 * The optional bundles the plugin manager's main and More lists rank first, in this order. {@link MORE_BUNDLES}, not
 * this list, decides whether a bundle appears on the main list.
 */
export const EXTENSION_BUNDLES: readonly string[] = [
  '@orbit/cua-bundle',
  '@orbit/experimental-voice-input-bundle',
  '@orbit/read-aloud-bundle',
  '@orbit/experimental-plugin-market-bundle',
]

/**
 * The optional bundles the plugin manager's main list leaves out until the profile enables them; its More list,
 * which includes every eligible bundle, ranks them last in this order.
 */
export const MORE_BUNDLES: readonly string[] = [
  '@orbit/experimental-inspector-profile',
  '@orbit/experimental-auto-review',
  '@orbit/timeline',
  '@orbit/experimental-terminal-bundle',
  '@orbit/experimental-cot-translation-bundle',
  '@orbit/experimental-session-search',
  '@orbit/experimental-session-titles-bundle',
  '@orbit/experimental-badge-skill-bundle',
  '@orbit/experimental-ralph-bundle',
  '@orbit/office-frame-forwarding-bundle',
  '@orbit/session-auto-resume',
  '@orbit/subagent-codex',
  '@orbit/subagent-claude-code',
]

/** Official bundles the plugin manager marks with the Experimental badge. */
export const EXPERIMENTAL_BUNDLES: ReadonlySet<string> = new Set([
  '@orbit/cua-bundle',
  '@orbit/cua-mcp',
  '@orbit/timeline',
  '@orbit/experimental-terminal-bundle',
  '@orbit/experimental-voice-input-bundle',
  '@orbit/read-aloud-bundle',
  '@orbit/experimental-auto-review',
  '@orbit/experimental-inspector-profile',
  '@orbit/experimental-forge-bundle',
  '@orbit/experimental-tool-worktree',
  '@orbit/experimental-cot-translation-bundle',
  '@orbit/experimental-session-search',
  '@orbit/experimental-session-titles-bundle',
  '@orbit/experimental-badge-skill-bundle',
  '@orbit/experimental-ralph-bundle',
  '@orbit/experimental-plugin-market-bundle',
  '@orbit/experimental-liveshare',
  '@orbit/session-auto-resume',
  '@orbit/client-ui-connectors',
  '@orbit/client-ui-exec-host',
  '@orbit/office-frame-forwarding-bundle',
])
