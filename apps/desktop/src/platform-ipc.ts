/** Shared names for the desktop Platform bridge. */
/** Private desktop channels; the Platform renderer receives bootstrap and locale updates. */
export const PLATFORM_IPC = {
  bootstrap: 'orbit-platform:bootstrap',
  localeChanged: 'orbit-platform:locale-changed',
  open: 'orbit-platform:open',
  bounds: 'orbit-platform:bounds',
  close: 'orbit-platform:close',
} as const

/** Resolved Platform language; Desktop resolves the system preference before sending it. */
export type PlatformLocale = 'en_US' | 'zh_CN'
