/** Platform-neutral assembly of generated Host Remote contributions. */

import type { Context } from '@orbit/cordis'
import productAnalyticsRemote from '@orbit/client-product-analytics/remote'
export type {} from '@orbit/client-product-analytics/remote'
import agentPresetsRemote from '@orbit/agent-preset-registry/remote'
import userQuestionsRemote from '@orbit/user-questions/remote'
import commandsRemote from '@orbit/commands/remote'
import agentTeamsRemote from '@orbit/agent-team/remote'
export type {} from '@orbit/agent-team/remote'
import accountRemote from '@orbit/hosted-account/remote'
import settingsControllerRemote from '@orbit/api-settings-controller/remote'
import officeKitRemote from '@orbit/office-kit/remote'
import goalsRemote from '@orbit/goal/remote'
import scheduleRemote from '@orbit/schedule/remote'
import llmRemote from '@orbit/llm/remote'
import dynamicRemote from '@orbit/cordis-host-runner/remote'
import pluginManagerRemote from '@orbit/plugin-manager/remote'
import mcpManagerRemote from '@orbit/mcp-manager/remote'
import toolResultsRemote from '@orbit/client-ui-trajectory/remote'
import pluginRegistryProbeRemote from '@orbit/client-ui-plugin-manager/remote'
import connectorAccountsRemote from '@orbit/client-ui-connector-account/remote'
import pluginMarketRemote from '@orbit/plugin-market/remote'
import actionCardsRemote from '@orbit/action-cards/remote'
import pluginRecommendationsRemote from '@orbit/plugin-recommendations/remote'
import pluginInventoryRemote from '@orbit/host-plugin-inventory/remote'
import messageFeedbackRemote from '@orbit/message-feedback/remote'
import permissionPresetsRemote from '@orbit/permission-presets/remote'
import sessionFeedbackRemote from '@orbit/command-feedback/remote'
import fileUploadsRemote from '@orbit/client-file-upload/remote'
import fileReferencesRemote from '@orbit/file-reference/remote'
import sessionReferencesRemote from '@orbit/session-reference/remote'
import subagentsRemote from '@orbit/subagent/remote'
import sessionStatusRemote from '@orbit/client-ui-session-status/remote'
export type {} from '@orbit/client-ui-session-status/remote'
import sessionRemote from '@orbit/api-session-controller/remote'
import jobRemote from '@orbit/api-job-controller/remote'
import workspaceRemote from '@orbit/api-workspace-controller/remote'
import terminalRemote from '@orbit/api-terminal-controller/remote'
import workspaceFilesRemote from '@orbit/api-workspace-files/remote'
import webRemote from '@orbit/web/remote'
import type { ClientRemote } from '@orbit/api-gateway/client'

export type { ClientRemote } from '@orbit/api-gateway/client'
export type {
  BundleDetail, BundleInfo, BundleRowInfo, ChangeResult, IncompatiblePlugin, InspectOptions, InstallBundleOptions, InstallSpecKind,
  ManagementError, PackageResult,
  PluginChange, PluginEntryId, PluginInfo, PluginInspectProblem, PluginInstallCancellation, PluginInstallFailureKind,
  PluginInstallLogChunk, PluginInstallProgress, PluginInstallRequestId, PluginRegistries, PluginSpecInspection,
  PluginUpdateProgress, PluginUpdateResult, PluginUpdateStep, PluginVersion, PluginVersionList, RegistryAttempt,
  ReadOnlyReason, Registry, RestartReason,
} from '@orbit/plugin-manager/types'
export type { McpManagedServerStatus, McpManagedServerView } from '@orbit/mcp-manager/types'
export type {} from '@orbit/plugin-manager/remote'
export type {} from '@orbit/mcp-manager/remote'
export type {} from '@orbit/client-ui-plugin-manager/remote'
export type {} from '@orbit/client-ui-connector-account/remote'
export type {} from '@orbit/client-ui-trajectory/remote'
export type {} from '@orbit/plugin-market/remote'
export type {} from '@orbit/action-cards/remote'
export type {} from '@orbit/plugin-recommendations/remote'
export type {
  MarketCompatibility, MarketIndexSummary, MarketInstallation, MarketInstallationStatus, MarketListingEntry, MarketListingVersion,
  MarketQuery, MarketSearchResult, MarketSort, PluginDetail, PluginDetailDocumentId, PluginDetailOrigin,
} from '@orbit/plugin-market/types'
export type { PluginInventorySnapshot } from '@orbit/host-plugin-inventory/types'
export type {} from '@orbit/agent-preset-registry/remote'
export type {} from '@orbit/user-questions/remote'
export type {} from '@orbit/commands/remote'
export type {} from '@orbit/web/remote'
export type {} from '@orbit/api-settings-controller/remote'
export type {} from '@orbit/hosted-account/remote'
export type {} from '@orbit/goal/remote'
export type {} from '@orbit/schedule/remote'
export type {} from '@orbit/office-kit/remote'
export type {} from '@orbit/llm/remote'
export type {} from '@orbit/host-plugin-inventory/remote'
export type {} from '@orbit/message-feedback/remote'
export type {} from '@orbit/permission-presets/remote'
export type {} from '@orbit/command-feedback/remote'
export type {} from '@orbit/client-file-upload/remote'
export type {} from '@orbit/file-reference/remote'
export type {} from '@orbit/session-reference/remote'
export type {} from '@orbit/subagent/remote'
export type * from '@orbit/subagent/client'
export type {} from '@orbit/api-session-controller/remote'
export type * from '@orbit/api-session-controller/types'
export type {} from '@orbit/api-job-controller/remote'
export type * from '@orbit/api-job-controller/types'
export type {} from '@orbit/api-workspace-controller/remote'
export type * from '@orbit/api-workspace-controller/types'
export type {} from '@orbit/api-workspace-files/remote'
export type * from '@orbit/api-workspace-files/types'
export type {} from '@orbit/api-terminal-controller/remote'
export type * from '@orbit/api-terminal-controller/types'
// The forwarded-event allowlist's selection seat: without it in the consumer's
// compilation face `TypertRemoteEvent` is `never` and every `$on` call fails.
export type { ApiRemoteForwardedEvent } from '../types.ts'
// The owner packages' client-safe `./types` exports supply the `Events`
// signatures `$on` hands to a listener, so a consumer reads the very
// declaration the Host emits rather than a flattened restatement of it.
export type {} from '@orbit/commands/types'
export type {} from '@orbit/web/types'
export type {} from '@orbit/cordis-host-runner/types'
export type {} from '@orbit/credentials/types'
export type {} from '@orbit/llm/types'
export type {} from '@orbit/agent-preset-registry/types'
export type {} from '@orbit/permission-presets/types'
export type {} from '@orbit/settings/types'
export type {} from '@orbit/user-approval/types'
export type {} from '@orbit/user-questions/types'
export type {} from '@orbit/api-session-controller/types'

/**
 * The carrier's Client-facing types, re-exported so a business package names one
 * assembly package instead of both this facade and the Connection plugin. Type-only:
 * the carrier's runtime values stay behind their own module edge.
 */
export type {
  ConnectionHandle, ConnectionSinks, ContentBlock,
  MessageId,
  RpcId, RpcRequest, RpcResponse, RpcResult, SessionId,
  StreamChunk,
} from '@orbit/client-connection/client'
export type {} from '@orbit/api-gateway/client'
export type {} from '@orbit/cordis-host-runner/remote'

// The payload vocabulary of the selected namespaces, re-exported so a Client
// contribution can name what it sends and receives without importing a Host
// package: this assembly is the one place both planes legitimately meet.
export type {
  ApprovalRequestId,
  CordisHalfState,
  CordisDynamicPackageId,
  CordisDynamicPluginId,
  CordisDynamicPluginRunId,
  CordisDynamicRunMode,
  CordisInspectMethodManifest,
  CordisInspectPlatform,
  CordisInspectProviderManifest,
  CordisInspectProviderView,
  CordisInspectQueryRequest,
  CordisInspectQueryResolution,
  CordisInspectQueryResolved,
  CordisInspectRequestId,
  CordisInspectResolveAck,
  CordisRunDiagnostic,
  CordisRunStatus,
  DynamicCordisClientSource,
  DynamicCordisHostHalfResult,
  DynamicCordisInventoryRow,
  DynamicCordisInvokeResult,
  DynamicCordisPackage,
  DynamicCordisRequestResolved,
  DynamicCordisResolveAck,
  DynamicCordisRetracted,
  DynamicCordisRunRequest,
  DynamicCordisRunResolution,
  DynamicCordisRunAttempt,
  DynamicCordisRunResponse,
  DynamicCordisStopResponse,
  DynamicCordisUndefineReceipt,
  RequestRunOutcome,
} from '@orbit/cordis-host-runner/types'
// Credential state vocabulary for the credentials namespace (values never ride it).
export type { CredentialInfo } from '@orbit/credentials/types'
// Redacted namespace vocabulary for the settings namespace (secrets never ride
// it). It travels with its seam, whose `./types` the Client face already reads.
export type {
  SettingsDescribeValue, SettingsNamespaceView, SettingsPathOpView, SettingsSecretView,
} from '@orbit/settings/types'
// Provider registry and discovery vocabulary for the llm namespace.
export type {
  LlmConfigurableProvider, LlmDiscoveredModel,
  LlmModelDiscoveryRequest, LlmNativeAuth, LlmProviderInfo,
} from '@orbit/llm/types'
// Reference-discovery result vocabulary for the fileReferences and
// sessionReferenceResolver namespaces.
export type { FileReferenceCandidate } from '@orbit/file-reference/types'
export type { SessionReferenceMentionCandidate } from '@orbit/session-reference/types'

// The Remote failure vocabulary, re-exported so business packages keep naming
// this assembly alone. Types only: a value export would make spec imports load
// this module's owner /remote artifacts; specs take RemoteError from
// orbit-client-test-runtime instead.
export type {
  RemoteErrorCode, RemoteErrorDetailsMap, RemoteFailure, RemoteResult,
} from '@orbit/typert-protocol'
export type { RemoteHostFacts } from '@orbit/api-gateway/client'

declare module '@orbit/cordis' {
  interface Context {
    /** Generated Remote namespaces selected by this Client assembly. */
    remote: ClientRemote
  }
}

/** Required service: the typed Client Remote contribution mount. */
export const inject = ['remote']

/**
 * Mount the Host capabilities explicitly selected for this Client assembly.
 * @param ctx - Client Cordis root carrying the typed API service.
 * @returns disposer after every selected Remote namespace is ready.
 */
export async function apply(ctx: Context): Promise<() => Promise<void>> {
  const disposers: Array<() => Promise<void>> = []
  try {
    for (const contribution of [
      productAnalyticsRemote, agentPresetsRemote, commandsRemote, agentTeamsRemote, settingsControllerRemote, accountRemote,
      goalsRemote, llmRemote, dynamicRemote, scheduleRemote,
      pluginInventoryRemote, pluginManagerRemote, mcpManagerRemote, pluginMarketRemote, pluginRegistryProbeRemote,
      connectorAccountsRemote,
      toolResultsRemote,
      messageFeedbackRemote, sessionFeedbackRemote,
      fileUploadsRemote, fileReferencesRemote, sessionReferencesRemote,
      permissionPresetsRemote, subagentsRemote, sessionRemote, sessionStatusRemote, jobRemote,
      workspaceRemote, workspaceFilesRemote, terminalRemote,
      officeKitRemote, userQuestionsRemote, webRemote, actionCardsRemote, pluginRecommendationsRemote,
    ]) {
      disposers.push(await ctx.remote.$mount(contribution))
    }
  } catch (error) {
    for (const dispose of disposers.reverse()) await dispose()
    throw error
  }
  // Unwound in reverse mount order, so a namespace never outlives one mounted
  // after it.
  return async () => {
    for (const dispose of disposers.reverse()) await dispose()
  }
}
