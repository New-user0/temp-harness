/**
 * TypeScript client SDK for the Orbit runtime: spawn the
 * same-version `orbit-harness --profile sdk` runtime as a subprocess and drive agent
 * turns over stdio JSON-RPC. `Orbit` is the high-level run API;
 * `OrbitClient` is the lower-level protocol client. A pure library — it
 * registers nothing on a Cordis context; named profiles and ordered patch
 * files customize the runtime process it spawns.
 *
 * @module @orbit/sdk-client
 */

export { Orbit, OrbitSession, validatedSessionEvent } from './api.ts'
export type { RunOptions } from './api.ts'
export {
  OrbitClient,
  RequestTimeoutError,
  SdkProtocolError,
  TransportClosedError,
} from './client.ts'
export type { NotificationSubscription } from './client.ts'
export { JsonRpcResponseError } from '@orbit/sdk-protocol'
export type {
  ContentBlock,
  SdkEncodedImageBlock,
  SdkPromptContentBlock,
  SdkUserQuestionAnswer,
  SdkUserQuestionResult,
  SdkUserQuestionRequest,
  OrbitOptions,
  OrbitClientOptions,
  HarnessNotification,
  NotificationFilter,
  RunResult,
} from './types.ts'
