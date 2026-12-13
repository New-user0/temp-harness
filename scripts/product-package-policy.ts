/** Non-default package roles retained outside the experimental group. */

/** Product role that does not require a default runtime mount. */
export type ProductPackageCategory = 'optional' | 'sdk' | 'build' | 'test' | 'web-distribution' | 'declarations'

/** One explicitly maintained package role and its reason. */
export interface ProductPackagePolicy {
  /** Why this package remains outside the experimental group. */
  readonly reason: string
  /** The supported product role checked against its directory. */
  readonly category: ProductPackageCategory
}

/**
 * Exceptions to default runtime reachability, keyed by repository-relative package directory.
 * Optional integrations may be reached by an optional bundle without becoming default capabilities.
 */
export const PRODUCT_PACKAGE_POLICY: Readonly<Record<string, ProductPackagePolicy>> = {
  'packages/account/hosted-auth': { category: 'optional', reason: 'Selects credentials for deployments using Hosted APIs.' },
  'packages/account/hosted-chat-import': { category: 'optional', reason: 'Imports exported Hosted conversations into a chosen Workspace.' },
  'packages/client/portal': { category: 'optional', reason: 'A host React application embeds this private route and supplies its own authentication.' },
  'packages/client/ui-account-notifications': { category: 'optional', reason: 'Displays notifications for a configured account service.' },
  'packages/client/ui-settings-account': { category: 'optional', reason: 'Adds Hosted sign-in and billing controls to the settings page.' },
  'packages/client/ui-settings-web-search': { category: 'optional', reason: 'Exposes provider selection and billing for deployments with web search and fetch services.' },
  'packages/host/product-telemetry-otel': { category: 'optional', reason: 'Exports product usage events to a configured OpenTelemetry endpoint.' },
  'packages/llm/hosted-llm-api-extensions': { category: 'optional', reason: 'Registers additional request fields for the Hosted model adapter.' },
  'packages/llm/llm-hosted': { category: 'optional', reason: 'Provides the Hosted Messages API in deployments that enable Hosted models.' },
  'packages/llm/llm-hosted-account': { category: 'optional', reason: 'Discovers Hosted models using a signed-in account.' },
  'packages/llm/llm-hosted-api-key': { category: 'optional', reason: 'Discovers Hosted models using an API key.' },
  'packages/llm/plugin-package-inventory-hosted': { category: 'optional', reason: 'Attaches active plugin package metadata to Hosted model requests.' },
  'packages/session/session-log-hosted': { category: 'optional', reason: 'Adds incremental Session logs to Hosted model requests.' },
  'packages/session/session-telemetry': { category: 'optional', reason: 'Captures Session events for explicitly configured reporting backends.' },
  'packages/session/session-telemetry-otel': { category: 'optional', reason: 'Exports feedback-authorized Session logs through OpenTelemetry.' },
  'packages/telemetry/host-environment': { category: 'optional', reason: 'Supplies host and hardware details to telemetry exporters.' },
  'packages/web/web-hosted-api': { category: 'optional', reason: 'Exposes Hosted Search and Fetch APIs to deployments with Hosted credentials.' },
  'packages/web/web-search-hosted': { category: 'optional', reason: 'Adds server-side search to the Hosted Messages provider.' },
  'packages/boot/remote-config': { category: 'optional', reason: 'Configuration retrieval shipped through the private Desktop Host, outside default CLI and Web profiles.' },
  'packages/session-query/tool-session-list': { category: 'optional', reason: 'Explicitly grants model callers read access to runtime Workspace and Session metadata.' },
  'packages/host/authentication-desktop': { category: 'optional', reason: 'Mounted by the private Desktop Host with its parent-process credential, outside default Web profiles.' },
  'packages/core/agent-tool-presentation': { category: 'optional', reason: 'Deprecated selector retained for existing executor configurations.' },
  'packages/browser-use/browser-use': { category: 'optional', reason: 'Service definition used by explicitly selected browser providers.' },
  'packages/computer-use/computer-use': { category: 'optional', reason: 'Service definition used by explicitly selected computer providers.' },
  'packages/lsp/lsp': { category: 'optional', reason: 'Service definition for deployment-configured language servers.' },
  'packages/lsp/lsp-stdio': { category: 'optional', reason: 'Requires an explicit server list and language-server executables.' },
  'packages/lsp/tool-lsp': { category: 'optional', reason: 'Model tools selected together with a configured LSP provider.' },
  'packages/ssh/ssh': { category: 'optional', reason: 'Explicit remote connection and helper configuration.' },
  'packages/ssh/ssh-helper-runtime': { category: 'optional', reason: 'Private executable carrier for explicitly configured SSH connections.' },
  'packages/ssh/fs-ssh': { category: 'optional', reason: 'Remote filesystem provider selected in an SSH composition.' },
  'packages/ssh/sandbox-ssh': { category: 'optional', reason: 'Remote confinement provider selected in an SSH composition.' },
  'packages/ssh/subprocess-ssh': { category: 'optional', reason: 'Remote process provider selected in an SSH composition.' },
  'packages/session/tool-session-control': { category: 'optional', reason: 'Cross-Session messaging enabled explicitly on the disabled orbit-web-app row.' },
  'packages/storage/storage-sqlite': { category: 'optional', reason: 'Persistent storage requires an explicit database path and backend selection.' },
  'packages/session/session-persistence-sqlite': { category: 'optional', reason: 'Selected through global or profile Cordis patches; imports retained JSONL history on first open.' },
  'packages/subagent/subagent-acp': { category: 'optional', reason: 'Requires a configured external ACP agent command.' },
  'packages/subagent/subagent-claude-code': { category: 'optional', reason: 'Separately installed native Claude Code agent integration.' },
  'packages/subagent/subagent-codex': { category: 'optional', reason: 'Separately installed native Codex agent integration.' },
  'packages/subagent/subagent-orbit-sdk': { category: 'optional', reason: 'Requires an explicitly configured external ORBIT_HARNESS home.' },
  'packages/connector/linear': { category: 'optional', reason: 'Separately installed app plugin that requires the user to authorize a Linear account.' },
  'packages/connector/notion': { category: 'optional', reason: 'Separately installed app plugin that requires the user to authorize a Notion account.' },
  'packages/connector/tencent-docs': { category: 'optional', reason: 'Separately installed app plugin that requires the user to authorize a Tencent Docs account.' },
  'packages/connector/wecom': { category: 'optional', reason: 'Separately installed app plugin that requires wecom-cli and a user-authorized WeCom bot.' },
  'packages/connector/dingtalk': { category: 'optional', reason: 'Separately installed app plugin that downloads dws and requires a DingTalk account in an organization with CLI access.' },
  'packages/context/tmux-context': { category: 'optional', reason: 'Context contribution requiring a tmux pane.' },
  'packages/fs/tool-str-replace-editor': { category: 'optional', reason: 'Explicit alternative to the default filesystem editing tools.' },
  'packages/connector/feishu': { category: 'optional', reason: 'Separately installed app plugin: the Feishu CLI, its skills, and the account operations of a user-authorized Feishu account.' },
  'packages/connector/tencent-meeting': { category: 'optional', reason: 'Separately installed app plugin that requires tmeet and a user-authorized Tencent Meeting account.' },
  'packages/fs/fs-observation-policy': { category: 'optional', reason: 'Read-before-mutation guard that a deployment enables on the disabled orbit-base row.' },
  'packages/sdk/client': { category: 'sdk', reason: 'Published TypeScript embedding client runs in the consumer process.' },
  'packages/typert/generator': { category: 'build', reason: 'Build-time generation of type metadata.' },
  'packages/test-support/agent-loop-testkit': { category: 'test', reason: 'Published agent-loop test harness.' },
  'packages/test-support/tool-testkit': { category: 'test', reason: 'Shared tool definition and execution fixtures for tests and benchmarks.' },
  'packages/test-support/client-runtime': { category: 'test', reason: 'Published browser plugin test harness.' },
  'packages/test-support/llm-mock-server': { category: 'test', reason: 'Published model-provider test server.' },
  'packages/test-support/llm-replay': { category: 'test', reason: 'Published recorded-model replay harness.' },
  'packages/test-support/loader-smoke': { category: 'test', reason: 'Published plugin Loader smoke-test harness.' },
  'packages/test-support/remote-mock': { category: 'test', reason: 'Published typed Remote test proxies.' },
  'packages/test-support/session-snapshot': { category: 'test', reason: 'Published Session snapshot replay harness.' },
  'packages/client/web': { category: 'web-distribution', reason: 'Browser boot kernel bundled into the Web distribution.' },
  'packages/client/ui-dockkit': { category: 'web-distribution', reason: 'Dock layout package composed into the Web distribution.' },
  'packages/util/package-manifest': { category: 'declarations', reason: 'Shared package metadata declarations have no runtime mount.' },
  'packages/client/config': { category: 'declarations', reason: 'Types of browser-synced plugin configuration; Client Modules implements them and plugins import them type-only.' },
}
