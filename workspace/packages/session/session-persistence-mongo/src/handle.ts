/** Serializes live and explicit writes for one MongoDB Session handle. @module */
import { OrbitError } from '@orbit/error'
import type { SessionEvent, SessionHeader, SessionLogOffset } from '@orbit/session'
import {
  SessionHandleClosedError, SessionOwnershipLostError, SessionReadOnlyError,
  materializeAppendBatch, assertContiguous,
  type SessionAccess, type SessionHandle, type SessionHandleAppendOptions,
  type SessionHandleFlushOptions, type SessionHandleReadOptions, type SessionHandleReadResult,
} from '@orbit/session-persistence'
import type { MongoBackend } from './store.ts'

/** A writer token belongs to a single handle and is never reused after a lease failure. */
export class MongoHandle implements SessionHandle {
  readonly id
  readonly header: SessionHeader
  readonly inheritedEventCount: SessionLogOffset
  readonly access: SessionAccess
  /** Lease identity checked on every writer update, renewal and release. */
  readonly token: string
  private readonly store: MongoBackend
  private pending: SessionEvent[] = []
  private timer?: NodeJS.Timeout | undefined
  private heartbeat?: NodeJS.Timeout | undefined
  private paused = false
  private lost = false
  private chain = Promise.resolve()
  /** Shared result of draining pending writes and releasing the handle. */
  closing?: Promise<void>
  /** Committed event count at open or after this handle's last successful append. */
  count: number
  /** Whether the handle has observed a committed Session header. */
  durable: boolean

  constructor(store: MongoBackend, header: SessionHeader, inherited: SessionLogOffset,
    access: SessionAccess, token: string, count: number, durable: boolean) {
    this.store = store
    this.id = header.id
    this.header = header
    this.inheritedEventCount = inherited
    this.access = access
    this.token = token
    this.count = count
    this.durable = durable
  }

  /** Keep idle writers alive until close or the first failed renewal. */
  keepAlive(): void {
    if (this.closing || this.lost) return
    this.heartbeat = setTimeout(() => {
      void this.enqueue(async () => {
        try { await this.store.renew(this) }
        catch (error: unknown) {
          this.lost = true
          this.store.warn('lease renewal', this.id, error)
          return
        }
        this.keepAlive()
      })
    }, Math.floor(this.store.config.leaseMs / 3)).unref()
  }

  /** Admit a live event from the active session.
   * @param event - the frozen event already published to the log.
   */
  publish(event: SessionEvent): void {
    this.pending.push(event)
    if (this.closing || this.paused || this.timer) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      void this.enqueue(() => this.drain()).catch((error: unknown) => {
        this.store.warn('background write', this.id, error)
      })
    }, this.store.config.batchMs).unref()
  }

  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.chain.then(work)
    this.chain = result.then(() => undefined, () => undefined)
    return result
  }

  private writable(operation: string): void {
    if (this.access !== 'write') throw new SessionReadOnlyError(this.id, operation)
    if (this.lost) throw new SessionOwnershipLostError(this.id)
  }

  private async commit(batch: readonly SessionEvent[]): Promise<void> {
    this.writable('append')
    assertContiguous(this.id, batch, this.count)
    await this.store.persistBatch(this.header, this, batch)
    this.count += batch.length
    if (!this.durable) {
      this.durable = true
      this.keepAlive()
    }
  }

  private async drain(): Promise<void> {
    while (this.pending.length) {
      clearTimeout(this.timer)
      this.timer = undefined
      const batch = this.pending.slice()
      this.paused = true
      await this.commit(batch)
      this.pending.splice(0, batch.length)
      this.paused = false
    }
  }

  async read(offset = 0, length = Number.MAX_SAFE_INTEGER, options?: SessionHandleReadOptions): Promise<SessionHandleReadResult> {
    if (this.closing) throw new SessionHandleClosedError(this.id, 'read')
    for (const value of [offset, length]) {
      if (!Number.isSafeInteger(value) || value < 0) {
        throw /* plain-error: Shared read API requires a TypeError for invalid offsets. */ new TypeError('read offset and length must be non-negative safe integers')
      }
    }
    return this.enqueue(async () => {
      options?.signal?.throwIfAborted()
      const events = await this.store.readEvents(this.header, offset, length)
      options?.signal?.throwIfAborted()
      return { eventState: 'detached', events }
    })
  }

  async append(events: readonly SessionEvent[], options?: SessionHandleAppendOptions): Promise<void> {
    if (this.closing) throw new SessionHandleClosedError(this.id, 'append')
    this.writable('append')
    options?.signal?.throwIfAborted()
    const batch = materializeAppendBatch(events)
    return this.enqueue(async () => {
      options?.signal?.throwIfAborted()
      await this.drain()
      await this.commit(batch)
    })
  }

  async flush(options?: SessionHandleFlushOptions): Promise<void> {
    if (this.closing) throw new SessionHandleClosedError(this.id, 'flush')
    this.writable('flush')
    return this.enqueue(async () => {
      options?.signal?.throwIfAborted()
      await this.drain()
      if (!this.durable) await this.commit([])
      else await this.store.renew(this)
    })
  }

  close(): Promise<void> {
    clearTimeout(this.heartbeat)
    clearTimeout(this.timer)
    return this.closing ??= this.enqueue(async () => {
      const failures: unknown[] = []
      try { await this.drain() } catch (error: unknown) {
        failures.push(error instanceof Error ? error : new OrbitError(String(error), 'MONGO_DRAIN_FAILED'))
      }
      try { await this.store.release(this) } catch (error: unknown) { failures.push(error) }
      if (failures.length === 1) throw failures[0]
      if (failures.length) throw /* plain-error: Retains independent drain and lease-release failures. */ new AggregateError(failures)
    })
  }

  [Symbol.asyncDispose](): Promise<void> {
    return this.close()
  }
}
