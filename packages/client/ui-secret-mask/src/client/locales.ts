/** `secretMask` dictionaries for the per-credential reveal control. */

import type {} from '@orbit/client-ui-slots/client'

/** Dictionary namespace owned by this plugin. */
export const NS = 'secretMask'

/** The secretMask namespace key union. */
export type SecretMaskKey = keyof typeof en

declare module '@orbit/client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Accessible names of the control that reveals one masked credential. */
    secretMask: SecretMaskKey
  }
}

/** English copy. */
export const en = {
  'secret.reveal': 'Show secret',
  'secret.hide': 'Hide secret',
} satisfies Record<string, string>
