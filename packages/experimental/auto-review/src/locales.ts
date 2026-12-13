/** Locale-owned approval text; reviewer reasons remain verbatim. */

/** English approval messages. */
export const en = {
  denied: 'Auto review denied this call.',
  deniedWithReason: (reason: string): string => `Auto review denied this call: ${reason}`,
}

/**
 * Keep the reviewer's reason verbatim in the English message.
 * @param reason - optional reviewer explanation.
 * @returns text for the Client's localized-text resolver.
 */
export function deniedDisplayReason(reason?: string): Record<'en', string> {
  return { en: reason === undefined ? en.denied : en.deniedWithReason(reason) }
}
