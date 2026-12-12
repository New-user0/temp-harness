/** Browser half: the import row in General settings and its Remote calls. */
import type { Context } from '@orbit/cordis'
import remote from '@orbit/hosted-chat-import/remote'
import { mountImport } from './mount.ts'
import type { HostedChatImportKey } from './locales.ts'

export { inject } from './mount.ts'
export type { HostedChatImportInjected, HostedChatImportOutcome, ImportSessionsRowProps } from './ImportSessions.tsx'
export type { HostedChatImportKey } from './locales.ts'

declare module '@orbit/client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Hosted chat export import row and dialog copy. */
    hostedChatImport: HostedChatImportKey
  }
}

/**
 * Mount the import row and its Remote methods.
 * @param ctx - browser plugin context.
 * @returns disposer joining UI and Remote withdrawal.
 */
export async function apply(ctx: Context): Promise<() => Promise<void>> {
  return await mountImport(ctx, remote)
}
