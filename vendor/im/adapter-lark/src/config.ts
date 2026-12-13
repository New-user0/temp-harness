/**
 * Configuration of the Lark / Feishu adapter.
 *
 * One product, two API hosts: `platform` selects the host and is also what the bot reports as its `platform`
 * (`id` is `lark:<appId>` while `platform` reports the configured `feishu` or `lark` and the adapter name is `lark`).
 *
 * `cardStreaming` decides whether the card mode edits its card message in place while states stream; `false` buffers
 * the states and sends one final `PATCH`, so a stream that needs a driver falls back to the `post` mode. Both modes are
 * always built, and core resolves one per message from what the message needs. Every mode is built from this
 * configuration, so a mode's operation table already reflects `callbacks` / `cardStreaming` and core never has to
 * consult those flags.
 *
 * The long-connection limits of the WS client live in `config.ws`, next to the core retry policy; the inbound ACK and
 * fragment rules that read them are in `ws.ts`.
 *
 * @module @orbit/cordis-plugin-im-adapter-lark/config
 */

import z from '@orbit/schemastery'
import { WsClientConfig } from '@orbit/cordis-plugin-im-core'

/** OpenAPI hosts of the two products, with the trailing slash route resolution relies on. */
export const DEFAULT_BASE_URLS = {
  feishu: 'https://open.feishu.cn/open-apis/',
  lark: 'https://open.larksuite.com/open-apis/',
} as const

/** `feishu` (open.feishu.cn) or `lark` (open.larksuite.com): the same platform behind two hosts. */
export type LarkPlatform = keyof typeof DEFAULT_BASE_URLS

/**
 * Long-connection settings (`ws`).
 *
 * The retry policy is the core one (`WsClientConfig`), restated here so one `ws` object configures the whole
 * connection. The frame limits bound what a single socket may buffer before the adapter refuses work: complete
 * frames, fragments of one message, partial messages being reassembled, and events admitted but not yet accepted by
 * the intake gate.
 */
export interface LarkWsConfig extends WsClientConfig {
  /** Largest accepted frame, in bytes. */
  maxFrameBytes: number
  /** Largest number of fragments one message may be split into. */
  maxFrameParts: number
  /** Partial messages the reassembly cache keeps before refusing new ones. */
  maxPendingFrames: number
  /** Events admitted but not yet accepted by intake; exceeding it closes the socket (backpressure). */
  maxPendingEvents: number
  /** Lifetime of a partial message, in milliseconds. */
  frameTimeoutMs: number
  /** Longest wait (ms) for a gateway `pong` after a `ping` before the socket is treated as dead and reconnected. */
  pongTimeoutMs: number
}

export const WsConfig: z<LarkWsConfig> = z.object({
  retryTimes: z.natural().description('Retry limit for the initial connection.').default(6),
  retryInterval: z.natural().role('ms').description('Time between initial connection attempts.').default(5 * 1000),
  retryLazy: z.natural().role('ms').description('Time before retrying a closed connection.').default(60 * 1000),
  maxFrameBytes: z.natural().min(1).default(1024 * 1024).description('Maximum bytes in a single connection frame.'),
  maxFrameParts: z.natural().min(1).default(128).description('Maximum frames per message.'),
  maxPendingFrames: z.natural().min(1).default(64).description('Maximum messages to reassemble at once.'),
  maxPendingEvents: z.natural().min(1).default(64).description('Maximum received events awaiting storage.'),
  frameTimeoutMs: z.natural().min(1).role('ms').default(30_000).description('Time limit for reassembling incomplete messages.'),
  pongTimeoutMs: z.natural().min(1).role('ms').default(30_000).description('Time to wait for the gateway pong after a heartbeat.'),
}).description('Connection settings')

/** Adapter configuration. */
export interface LarkConfig {
  /** `feishu` or `lark`: selects the OpenAPI host and the platform the bot reports. */
  platform: LarkPlatform
  /** Application (bot) id; also the `lark:<appId>` bot id. */
  appId: string
  /** Application secret, used only to obtain the tenant access token. */
  appSecret: string
  /** Override for the OpenAPI root; by default {@link DEFAULT_BASE_URLS}[`platform`]. */
  baseUrl?: string
  /** Edit the card message in place as states stream; `false` buffers them and sends one final `PATCH`. */
  cardStreaming: boolean
  /** Accept `card.action.trigger` over the long connection, i.e. interactive card buttons work. */
  callbacks: boolean
  /**
   * Longest wait (ms, from arrival) for a listener's `button.respond()` before a card callback is answered `{}`; the
   * platform discards an answer later than 3 s. Intake settling earlier answers at once.
   */
  callbackAnswerMs: number
  /** Declares `@all` mentions unless this is explicitly `false`, which renders an @all mention as text instead. */
  allowAtAll?: boolean
  /** Long-connection limits and retry policy. */
  ws: LarkWsConfig
}

export const Config: z<LarkConfig> = z.object({
  platform: z.union(['feishu', 'lark'] as const).default('feishu').description('Use feishu or lark.'),
  appId: z.string().required().description('Bot application ID.'),
  appSecret: z.string().role('secret').required().description('Bot application secret.'),
  baseUrl: z.string().role('url').description('OpenAPI base URL. Defaults to the selected platform.'),
  cardStreaming: z.boolean().default(true).description('Update one card as its state changes. Disable to buffer changes and send one final PATCH.'),
  callbacks: z.boolean().default(true).description('Receive card.action.trigger callbacks.'),
  callbackAnswerMs: z.natural().max(2_500).role('ms').default(1_500)
    .description('Time to wait for a listener response before sending an empty acknowledgment. The platform requires a reply within three seconds.'),
  allowAtAll: z.boolean().description('Enable @all mentions. Disable to render them as plain text.'),
  ws: WsConfig,
}).description('Feishu and Lark adapter settings')

/**
 * OpenAPI root actually used, ending in `/`.
 *
 * @param config - adapter configuration (or the platform/baseUrl pair).
 * @returns the base URL every route is resolved against.
 */
export function resolveBaseUrl(config: Pick<LarkConfig, 'platform' | 'baseUrl'>): string {
  return (config.baseUrl ?? DEFAULT_BASE_URLS[config.platform]).replace(/\/?$/, '/')
}
