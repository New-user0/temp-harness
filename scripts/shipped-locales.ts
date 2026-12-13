/** English UI dictionaries and package metadata ship with Orbit. */
export const SHIPPED_LOCALE_IDS = ['en'] as const

/**
 * Detect invisible characters that must not enter locale resources.
 * @param text - Raw resource or localized text.
 * @returns Whether the text contains a zero-width space or byte-order mark.
 */
export function hasInvisibleLocaleCharacters(text: string): boolean {
  return /[\u200b\ufeff]/u.test(text)
}
