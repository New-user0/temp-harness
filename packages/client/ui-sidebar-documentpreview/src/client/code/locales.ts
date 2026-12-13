/** Locale-owned code renderer name and CodeBlock controls. */
import type {} from '@orbit/client-ui-slots/client'

declare module '@orbit/client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Code document implementation name and copy controls. */
    sidebarCodePreview: keyof typeof en
  }
}

/** English dictionary with the same keys. */
export const en = {
  title: 'Code',
  copy: 'Copy',
  copied: 'Copied',
}
