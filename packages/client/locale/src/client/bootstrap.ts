/** Legacy initialization fields accepted by existing desktop hosts. */
export interface LocaleBootstrap {
  readonly languages: readonly string[]
  readonly preference: string | null
}

/** Optional native bridge for announcing the interface language. */
export interface LocaleBridge {
  /** Publish the English interface language. @param locale - Active language id. */
  onChange(locale: string): void
}
