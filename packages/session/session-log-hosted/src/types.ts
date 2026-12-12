/** Wire types for lossless incremental Hosted session-log upload. */

import type { SessionEvent, SessionId, SurfaceEventType } from '@orbit/session'
import type { JsonValue } from '@orbit/util-values'

/** Request identity inspected before preparing a Session-log contribution. */
export interface SessionLogUploadRequest {
  /** Live Session whose canonical log would be contributed. */
  readonly sessionId: SessionId
  /** Auxiliary request classification; absent for ordinary conversation requests. */
  readonly purpose?: string
}

/**
 * Synchronous, side-effect-free upload exclusion owned by its registering plugin.
 * @param request - request identity; the predicate must not mutate it.
 * @returns `true` to omit the log field and acceptance callback, or `false` to keep checking eligibility.
 */
export type SessionLogUploadExclusion = (request: SessionLogUploadRequest) => boolean

/** Session header fields serialized as raw JSON primitives on the external request wire. */
export interface HostedSessionLogWireHeader {
  readonly version: number
  readonly id: string
  readonly createdAt: number
  readonly cwd?: string
  readonly parentSession?: string
  /** Exact inherited prefix length; absent for an unseeded Session. */
  readonly seedLength?: number
  readonly origin?: 'subagent' | 'side' | 'rewind'
  readonly delegationDepth?: number
  readonly agentPreset?: string
}

/** Raw-number surface mutation serialized on the external request wire. */
export type HostedSessionLogWireSurfaceOp =
  | 'append'
  | { readonly op: 'replace'; readonly startSeq: number; readonly endSeq: number }

/**
 * One canonical event translated to raw JSON primitives for upload. Surface
 * events require an operation; system, user, and tool events may cite sources.
 * Assistant provider metadata is embedded in its data; log-only events carry neither field.
 */
export type HostedSessionLogWireEvent = {
  [K in SessionEvent['type']]: {
    readonly type: K
    readonly seq: number
    readonly time: number
    readonly data: JsonValue
    readonly ignorable?: true
  } & (K extends SurfaceEventType ? {
    readonly surfaceOp: HostedSessionLogWireSurfaceOp
  } & (K extends 'assistant/message' ? {
    readonly sourceEventSeqs?: never
  } : {
    readonly sourceEventSeqs?: readonly number[]
  }) : {
    readonly surfaceOp?: never
    readonly sourceEventSeqs?: never
  })
}[SessionEvent['type']] | {
  /** Unrecognized ignorable records retain opaque metadata without surface semantics. */
  readonly type: string
  readonly seq: number
  readonly time: number
  readonly data: JsonValue
  readonly ignorable: true
  readonly surfaceOp?: JsonValue
  readonly sourceEventSeqs?: JsonValue
}

/** Host facts the sending installation reports on its requests. */
export interface HostedSessionLogWireEnvironment {
  /** Launching application version, the same value the request's `User-Agent` carries. */
  readonly appVersion: string
  /** `macos`, `windows`, or the raw Node platform name. */
  readonly osName: string
  /** Windows `major.minor.build.UBR` (fallback `win32 <release>`) or `<platform> <release>`; omitted if unavailable. */
  readonly osVersion?: string
  /** Windows `major.minor.build.UBR` or macOS product version; omitted if unavailable or unsupported. */
  readonly osVersionFull?: string
  /** Windows `CurrentBuildNumber` or macOS `sw_vers` build; omitted if unavailable or unsupported. */
  readonly osBuild?: string
  /** Native system architecture, independent of process emulation; omitted where no system source reports it. */
  readonly osArch?: string
  /** Architecture of the running binary. */
  readonly appArch: string
  /** Actual shell implementation behind the executor executable. */
  readonly shellImpl?: 'gnu-bash' | 'zsh' | 'dash' | 'busybox-ash' | 'fish' | 'mksh' | 'pwsh-5' | 'pwsh-6' | 'pwsh-7' | 'other'
  /** Version reported by that shell executable. */
  readonly shellVersion?: string
  /** Session-resolved sandbox mode for shell execution. */
  readonly sandboxMode?: 'read-only' | 'workspace-write' | 'danger-full-access'
  /** Selected confinement runner for a confined sandbox mode. */
  readonly sandboxRunner?: 'bwrap' | 'landlock' | 'seatbelt' | 'windows-acl'
  /** Enforcement completeness of the selected runner. */
  readonly sandboxEnforcement?: 'full' | 'partial'
}

/** Versioned incremental session-log field carried by an official Hosted request. */
export interface HostedSessionLogExtension {
  readonly version: 1
  /** Session format generation represented by this suffix. */
  readonly sessionFormatVersion: number
  readonly session: HostedSessionLogWireHeader
  /** Host facts for the sending installation, in the product-analytics field names. */
  readonly environment: HostedSessionLogWireEnvironment
  /** Highest sequence durably recorded as accepted before this request, or `-1`. */
  readonly afterSeq: number
  /** Highest sequence represented by {@link events}. */
  readonly throughSeq: number
  /** Complete canonical event envelopes for every sequence from `afterSeq + 1` through `throughSeq`. */
  readonly events: readonly HostedSessionLogWireEvent[]
}

declare module '@orbit/hosted-llm-api-extensions/types' {
  interface HostedLlmApiExtensionMap {
    orbit_session_log: HostedSessionLogExtension
  }

  interface HostedLlmApiHeaderMap {
    /** Sent when the requesting Session has `origin: subagent`. */
    'x-orbit-harness-session-type': 'subagent'
    /** Direct creator recorded by the requesting subagent Session, including for nested subagents. */
    'x-orbit-harness-subagent-parent-session-id': string
  }
}

declare module '@orbit/session/types' {
  interface SessionEventMap {
    /** Records that the configured endpoint accepted one delivery through `throughSeq`. */
    'session-log-hosted/delivery-accepted': {
      /** Session identity the accepted delivery carried; inherited fork markers retain the parent's id. */
      sessionId: import('@orbit/session/types').SessionId
      /** Accepted Session format generation; absence identifies version 0. */
      sessionFormatVersion?: number
      /** Last canonical event included in the accepted request. */
      throughSeq: import('@orbit/session/types').SessionSeq
    }
  }
}
