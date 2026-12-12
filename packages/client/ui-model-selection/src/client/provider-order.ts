/** Shared provider display order for the composer and command model pickers. */

/**
 * Preserve the configured provider order in both model pickers.
 * @param groups - Provider groups in catalog order.
 * @returns a copy in catalog order.
 */
export function orderModelProviders<T extends { readonly id: string }>(groups: readonly T[]): T[] {
  return [...groups]
}
