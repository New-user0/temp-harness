/** Experimental package identities, publication policy, and npm names. */

/**
 * Experimental packages whose npm names omit the experimental prefix, by directory. Every new experimental package
 * belongs here so that promotion keeps its name; isolation checks and plugin-record ownership recognize an unprefixed
 * experimental name only through this map.
 */
export const EXPERIMENTAL_PACKAGE_NAME_EXCEPTIONS: Readonly<Record<string, string>> = {
  'packages/experimental/exec-host-local': '@orbit/exec-host-local',
  'packages/experimental/exec-host-ssh-config': '@orbit/exec-host-ssh-config',
  'packages/experimental/exec-host': '@orbit/exec-host',
  'packages/experimental/exec-host-ssh': '@orbit/exec-host-ssh',
  'packages/experimental/tool-exec-host': '@orbit/tool-exec-host',
  'packages/experimental/app-cast': '@orbit/app-cast',
  'packages/experimental/cua': '@orbit/cua',
  'packages/experimental/cua-animations': '@orbit/cua-animations',
  'packages/experimental/cua-bundle': '@orbit/cua-bundle',
  'packages/experimental/cua-macos': '@orbit/cua-macos',
  'packages/experimental/cua-mcp': '@orbit/cua-mcp',
  'packages/experimental/cua-windows': '@orbit/cua-windows',
  'packages/experimental/timeline': '@orbit/timeline',
  'packages/experimental/frame-forwarding': '@orbit/frame-forwarding',
  'packages/experimental/client-ui-office-frame-forwarding': '@orbit/client-ui-office-frame-forwarding',
  'packages/experimental/office-frame-forwarding-bundle': '@orbit/office-frame-forwarding-bundle',
  'packages/experimental/tool-session-query': '@orbit/tool-session-query',
  'packages/experimental/session-title-all-prompts-llm': '@orbit/session-title-all-prompts-llm',
  'packages/experimental/tool-terminal': '@orbit/tool-terminal',
  'packages/experimental/terminal-panel': '@orbit/terminal-panel',
  'packages/experimental/tool-ralph': '@orbit/tool-ralph',
  'packages/experimental/skill-badge': '@orbit/skill-badge',
  'packages/experimental/hook-protocol': '@orbit/hook-protocol',
  'packages/experimental/hooks-claude-code': '@orbit/hooks-claude-code',
  'packages/experimental/hooks-codex': '@orbit/hooks-codex',
  'packages/experimental/webhook': '@orbit/webhook',
  'packages/experimental/webhook-github': '@orbit/webhook-github',
  'packages/experimental/forge-gitlab': '@orbit/forge-gitlab',
  'packages/experimental/session-auto-resume': '@orbit/session-auto-resume',
  'packages/experimental/im': '@orbit/im',
  'packages/experimental/im-connector': '@orbit/im-connector',
  'packages/experimental/im-connector-lark': '@orbit/im-connector-lark',
  'packages/experimental/im-connector-qq': '@orbit/im-connector-qq',
  'packages/experimental/client-ui-im-connector': '@orbit/client-ui-im-connector',
  'packages/experimental/im-bundle': '@orbit/im-bundle',
  'packages/experimental/im-session-commands': '@orbit/im-session-commands',
  'packages/experimental/im-telegram-store': '@orbit/im-telegram-store',
  'packages/experimental/speech-to-text-hosted': '@orbit/speech-to-text-hosted',
  'packages/experimental/sandbox-policy-git': '@orbit/sandbox-policy-git',
  'packages/experimental/client-ui-connectors': '@orbit/client-ui-connectors',
  'packages/experimental/client-ui-exec-host': '@orbit/client-ui-exec-host',
  'packages/experimental/text-to-speech': '@orbit/text-to-speech',
  'packages/experimental/text-to-speech-hosted': '@orbit/text-to-speech-hosted',
  'packages/experimental/read-aloud': '@orbit/read-aloud',
  'packages/experimental/client-ui-read-aloud': '@orbit/client-ui-read-aloud',
  'packages/experimental/read-aloud-bundle': '@orbit/read-aloud-bundle',
  'packages/experimental/client-ui-sidechat': '@orbit/client-ui-sidechat',
  'packages/experimental/client-ui-slot-inspector': '@orbit/client-ui-slot-inspector',
} satisfies Record<`packages/experimental/${string}`, `@orbit/${string}`>

/** Legacy npm namespace, allowed only in `LEGACY_PREFIXED_EXPERIMENTAL_PACKAGE_DIRECTORIES`. */
export const EXPERIMENTAL_PACKAGE_NAME_PREFIX = '@orbit/experimental-'

/** Existing experimental packages that keep the legacy prefix until a rename; this list must not grow. */
export const LEGACY_PREFIXED_EXPERIMENTAL_PACKAGE_DIRECTORIES: readonly string[] = [
  'packages/experimental/api-speech-to-text',
  'packages/experimental/auto-review',
  'packages/experimental/badge-skill-bundle',
  'packages/experimental/browser-use-chrome-devtools-mcp',
  'packages/experimental/browser-use-playwright-mcp',
  'packages/experimental/browser-use-runtime',
  'packages/experimental/browser-use-stagehand-native',
  'packages/experimental/claude-code-mods',
  'packages/experimental/client-ui-claude-code-mods',
  'packages/experimental/client-ui-cot-translation',
  'packages/experimental/client-ui-forge',
  'packages/experimental/client-ui-stats',
  'packages/experimental/client-ui-voice-input',
  'packages/experimental/computer-use-cua-driver-mcp',
  'packages/experimental/computer-use-cua-driver-native',
  'packages/experimental/cot-translation-bundle',
  'packages/experimental/forge',
  'packages/experimental/forge-bundle',
  'packages/experimental/forge-github',
  'packages/experimental/forge-session',
  'packages/experimental/inspector',
  'packages/experimental/inspector-profile',
  'packages/experimental/liveshare',
  'packages/experimental/liveshare-protocol',
  'packages/experimental/plugin-market-bundle',
  'packages/experimental/ralph-bundle',
  'packages/experimental/session-inspector',
  'packages/experimental/session-search',
  'packages/experimental/session-titles-bundle',
  'packages/experimental/speech-to-text',
  'packages/experimental/speech-to-text-sensevoice',
  'packages/experimental/subagent-oar',
  'packages/experimental/terminal-bundle',
  'packages/experimental/tool-subagent-oar',
  'packages/experimental/tool-worktree',
  'packages/experimental/translator',
  'packages/experimental/voice-input-bundle',
  'packages/experimental/webworker-packer',
  'packages/experimental/webworker-runtime',
  'packages/experimental/worktree',
]
const unprefixedNames = new Set(Object.values(EXPERIMENTAL_PACKAGE_NAME_EXCEPTIONS))

/**
 * Identify an experimental npm package independently of its installed directory.
 * @param name - complete npm package name, without a version or subpath.
 * @returns Whether the name uses the legacy prefix or appears in `EXPERIMENTAL_PACKAGE_NAME_EXCEPTIONS`.
 */
export function isExperimentalPackageName(name: string): boolean {
  return name.startsWith(EXPERIMENTAL_PACKAGE_NAME_PREFIX) || unprefixedNames.has(name)
}

/**
 * Find experimental identities in module ids, paths, subpaths, or npm alias specifications.
 * @param reference - package reference or bundler/runtime module identifier.
 * @returns Whether a delimited package name identifies an experimental capability.
 */
export function hasExperimentalPackageReference(reference: string): boolean {
  const normalized = reference.replaceAll('\\', '/')
  return [...normalized.matchAll(/(?:^|[/:\u0000])(@orbit\/[^/@?#:\s]+)(?=$|[/@?#:])/g)]
    .some(([, name]) => name !== undefined && isExperimentalPackageName(name))
}

/**
 * Derive the package-owned plugin record namespace without changing persisted names.
 * @param name - complete experimental npm package name.
 * @returns Capability suffix, or undefined for a non-experimental name.
 */
export function experimentalPackageRecordNamespace(name: string): string | undefined {
  if (!isExperimentalPackageName(name)) return undefined
  return name.slice(name.startsWith(EXPERIMENTAL_PACKAGE_NAME_PREFIX) ? EXPERIMENTAL_PACKAGE_NAME_PREFIX.length : '@orbit/'.length)
}

/** Experimental packages excluded from public releases and npm baselines. */
export const PRIVATE_EXPERIMENTAL_PACKAGE_DIRECTORIES: readonly string[] = [
  'packages/experimental/speech-to-text-hosted',
  'packages/experimental/text-to-speech-hosted',
]

/**
 * Whether an experimental package publishes under the default-public policy.
 * @param directory - repository-relative package directory.
 * @param privateDirectories - experimental directories excluded from publication.
 * @returns Whether the package publishes with the orbit family.
 */
export function isPublicExperimentalPackageDirectory(
  directory: string,
  privateDirectories: readonly string[] = PRIVATE_EXPERIMENTAL_PACKAGE_DIRECTORIES,
): boolean {
  return /^packages\/experimental\/[^/]+$/.test(directory)
    && !privateDirectories.includes(directory)
}
