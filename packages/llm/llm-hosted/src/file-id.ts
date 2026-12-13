/** Hosted Files API identifiers. @module orbit-llm-hosted/file-id */

import type { Branded } from '@orbit/brand'

/** Opaque identifier returned by the Hosted Files API. */
export type HostedFileId = Branded<'HostedFileId'>

/**
 * Brand a provider-returned file identifier after wire validation.
 * @param id - non-empty Files API identifier.
 * @returns the same string with its provider identity attached at type level.
 */
export function HostedFileId(id: string): HostedFileId {
  return id as HostedFileId
}

/** Non-secret digest identifying one endpoint and API-key file namespace. */
export type HostedFileScope = Branded<'HostedFileScope'>

/**
 * Brand a locally derived namespace digest.
 * @param scope - SHA-256 digest of endpoint and API key.
 * @returns the same string with namespace identity attached at type level.
 */
export function HostedFileScope(scope: string): HostedFileScope {
  return scope as HostedFileScope
}
