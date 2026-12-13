/** English file drag failure copy. */
export const en = { failed: 'Drag failed. Try again.' }

declare module '@orbit/client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** File transfer failure feedback. */
    fileDrag: keyof typeof en
  }
}
