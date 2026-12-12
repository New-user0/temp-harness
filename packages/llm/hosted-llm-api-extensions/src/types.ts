/** Provider-specific JSON, header, and contribution types for Hosted request extensions. */

/** Lossless JSON value accepted by the Hosted request body. */
export type HostedLlmApiJson =
  | null
  | boolean
  | number
  | string
  | HostedLlmApiJson[]
  | { [key: string]: HostedLlmApiJson }

/**
 * Merge-extensible table of top-level Hosted request extension fields.
 * Contributor packages declaration-merge the field they own.
 */
export interface HostedLlmApiExtensionMap {}

/**
 * Merge-extensible table of Orbit request headers and their values.
 * Contributor packages declaration-merge each `x-orbit-harness-` header they own.
 */
export interface HostedLlmApiHeaderMap {}

/** Request identity visible to header and field providers. */
export interface HostedLlmApiHeaderRequest {
  /** Session identity carried by the model request, when present. */
  readonly sessionId?: string
  /** Auxiliary request classification, when present. */
  readonly purpose?: string
}

/** Exact serialized request facts visible to extension providers. */
export interface HostedLlmApiExtensionRequest extends HostedLlmApiHeaderRequest {
  /** Parsed hostname of the outgoing Messages request. */
  readonly hostname: string
  /** Base Hosted request body before extension fields are merged. */
  readonly body: Readonly<Record<string, HostedLlmApiJson>>
  /** Cancellation for request preparation; providers must stop promptly after abort. */
  readonly signal: AbortSignal
}

/** One prepared field value and its optional post-2xx commit. */
export interface PreparedHostedLlmApiExtension<T extends HostedLlmApiJson> {
  /** Detached value merged under the provider's registered field. */
  readonly value: T
  /** Commit state that depends on confirmed provider acceptance. */
  accept?(): void | Promise<void>
}

/** Provider registered under one key of {@link HostedLlmApiExtensionMap}. */
export interface HostedLlmApiExtensionProvider<T extends HostedLlmApiJson> {
  /**
   * Prepare one field for an exact serialized request.
   * @param request - immutable base request facts.
   * @returns the prepared field, or `undefined` when this request has no value for it.
   */
  prepare(
    request: HostedLlmApiExtensionRequest,
  ): PreparedHostedLlmApiExtension<T> | undefined | Promise<PreparedHostedLlmApiExtension<T> | undefined>
}

/** Provider registered under one key of {@link HostedLlmApiHeaderMap}. */
export interface HostedLlmApiHeaderProvider<T extends string> {
  /**
   * Compute this header synchronously for one model request.
   * @param request - request identity and auxiliary purpose.
   * @returns the header value, or `undefined` when this request has no value for it.
   */
  value(request: HostedLlmApiHeaderRequest): T | undefined
}

/** All fields prepared for one request plus their joint acceptance transaction. */
export interface PreparedHostedLlmApiExtensions {
  /** Detached top-level fields to merge into the base request. */
  readonly fields: Readonly<Partial<HostedLlmApiExtensionMap>>
  /**
   * Commit every captured provider after HTTP 2xx. Repeated calls join the same settlement.
   * @returns fulfillment after every commit succeeds.
   */
  accept(): Promise<void>
}
