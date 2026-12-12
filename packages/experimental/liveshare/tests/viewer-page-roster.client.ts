/**
 * Test-only client roster of the assembled viewer page.
 *
 * A served viewer page is the owner's own Web shell with the owner's client plugins; this roster is the
 * subset the viewer page specs need: the wire plugin, the Gateway, remote access, the Session/Workspace controllers,
 * Session status, the menu service, presentation plugins, and the Liveshare `./client` face, which mounts the viewer
 * surfaces when the carrier names a share. Every row is the package's own `/client` face registered as a module-table
 * factory. It must be imported only after {@link prepareViewerRemoteFaces} answered the generated
 * `/remote` faces these plugins import.
 *
 * @module @orbit/experimental-liveshare/tests/viewer-page-roster
 */

import * as apiGateway from '@orbit/api-gateway/client'
import * as apiRemoteAccess from '@orbit/api-remote-access/client'
import * as apiRemotes from '@orbit/api-remotes/client'
import * as apiSessionController from '@orbit/api-session-controller/client'
import * as apiWorkspaceController from '@orbit/api-workspace-controller/client'
import * as clientConnection from '@orbit/client-connection/client'
import * as clientFileUpload from '@orbit/client-file-upload/client'
import * as clientLocale from '@orbit/client-locale/client'
import * as clientModules from '@orbit/client-modules/client'
import * as clientResources from '@orbit/client-resources/client'
import * as clientShortcuts from '@orbit/client-shortcuts/client'
import * as uiAttachment from '@orbit/client-ui-attachment/client'
import * as uiChat from '@orbit/client-ui-chat/client'
import * as uiContextMenu from '@orbit/client-ui-context-menu/client'
import * as uiConversation from '@orbit/client-ui-conversation/client'
import * as uiDeliverables from '@orbit/client-ui-deliverables/client'
import * as uiFileDrag from '@orbit/client-ui-file-drag/client'
import * as uiLayout from '@orbit/client-ui-layout/client'
import * as uiRenderer from '@orbit/client-ui-renderer/client'
import * as uiResponsive from '@orbit/client-ui-responsive/client'
import * as uiSession from '@orbit/client-ui-session/client'
import * as uiSessionStatus from '@orbit/client-ui-session-status/client'
import * as uiSettings from '@orbit/client-ui-settings/client'
import * as uiSidebar from '@orbit/client-ui-sidebar/client'
import * as uiSidebarRight from '@orbit/client-ui-sidebar-right/client'
import * as uiTheme from '@orbit/client-ui-theme/client'
import * as uiTool from '@orbit/client-ui-tool/client'
import * as uiTrajectory from '@orbit/client-ui-trajectory/client'
import * as uiWorkspace from '@orbit/client-ui-workspace/client'
import * as typertRegistry from '@orbit/typert-registry/client'
import * as liveshare from '../src/client/index.ts'

/** One module-table row: the entry id the Loader creates, and that plugin's client exports. */
export interface ViewerPageRosterRow {
  readonly id: string
  readonly exports: Readonly<Record<string, unknown>>
}

/** Entry id of the module-system bootstrap whose exports the facade hands to the module system. */
export const VIEWER_PAGE_BOOTSTRAP_ID = '@orbit/client-modules'

/** The viewer page roster; Cordis composes these entries by service injection, so order is irrelevant. */
export const VIEWER_PAGE_ROSTER: readonly ViewerPageRosterRow[] = [
  { id: '@orbit/typert-registry', exports: typertRegistry },
  { id: '@orbit/experimental-liveshare', exports: liveshare },
  { id: VIEWER_PAGE_BOOTSTRAP_ID, exports: clientModules },
  { id: '@orbit/client-connection', exports: clientConnection },
  { id: '@orbit/api-gateway', exports: apiGateway },
  { id: '@orbit/api-remote-access', exports: apiRemoteAccess },
  { id: '@orbit/api-remotes', exports: apiRemotes },
  { id: '@orbit/api-session-controller', exports: apiSessionController },
  { id: '@orbit/api-workspace-controller', exports: apiWorkspaceController },
  { id: '@orbit/client-file-upload', exports: clientFileUpload },
  { id: '@orbit/client-locale', exports: clientLocale },
  { id: '@orbit/client-resources', exports: clientResources },
  { id: '@orbit/client-shortcuts', exports: clientShortcuts },
  { id: '@orbit/client-ui-renderer', exports: uiRenderer },
  { id: '@orbit/client-ui-theme', exports: uiTheme },
  { id: '@orbit/client-ui-settings', exports: uiSettings },
  { id: '@orbit/client-ui-layout', exports: uiLayout },
  { id: '@orbit/client-ui-responsive', exports: uiResponsive },
  { id: '@orbit/client-ui-session', exports: uiSession },
  { id: '@orbit/client-ui-session-status', exports: uiSessionStatus },
  { id: '@orbit/client-ui-sidebar', exports: uiSidebar },
  { id: '@orbit/client-ui-conversation', exports: uiConversation },
  { id: '@orbit/client-ui-chat', exports: uiChat },
  { id: '@orbit/client-ui-context-menu', exports: uiContextMenu },
  { id: '@orbit/client-ui-tool', exports: uiTool },
  { id: '@orbit/client-ui-attachment', exports: uiAttachment },
  { id: '@orbit/client-ui-file-drag', exports: uiFileDrag },
  { id: '@orbit/client-ui-sidebar-right', exports: uiSidebarRight },
  { id: '@orbit/client-ui-trajectory', exports: uiTrajectory },
  { id: '@orbit/client-ui-deliverables', exports: uiDeliverables },
  { id: '@orbit/client-ui-workspace', exports: uiWorkspace },
]
