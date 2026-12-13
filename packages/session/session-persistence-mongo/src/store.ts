/** Owner-partitioned MongoDB Session documents and fenced append transactions. @module */
import { randomUUID } from 'node:crypto'
import type { Context } from '@orbit/cordis'
import { OrbitError } from '@orbit/error'
import { SessionLogOffset, type SessionHeader, type SessionEvent, type SessionId } from '@orbit/session'
import {
  SessionPersistence, SessionPersistenceRevision, SessionAlreadyExistsError, SessionAlreadyOwnedError,
  SessionOwnershipLostError, SessionPersistenceNotFoundError, SessionPersistenceCorruptionError,
  assertContiguous, assertStoredId, assertVersion, materializeAppendBatch, materializeCreateHeader,
  validateStoredEvents, type SessionAccess, type SessionPersistenceCreateOptions,
  type SessionPersistenceSnapshot, type SessionPersistenceOpenOptions,
} from '@orbit/session-persistence'
import { Binary, MongoServerError, type Db } from 'mongodb'
import type { Config } from './index.ts'
import { MongoHandle } from './handle.ts'

interface RecordKey {
  owner: string
  id: SessionId
}

interface Entry extends RecordKey {
  header: string
  inherited: SessionLogOffset
  count: number
  writer?: string
  expires?: Date
}

interface EventChunk extends RecordKey {
  seq: number
  part: number
  data: Binary
}

// Stay below MongoDB's 16 MiB document limit even for multi-byte tool outputs.
const CHUNK_BYTES = 8 * 1024 * 1024

function chunks(key: RecordKey, events: readonly SessionEvent[]): EventChunk[] {
  const result: EventChunk[] = []
  for (const event of events) {
    const bytes = Buffer.from(JSON.stringify(event))
    for (let start = 0; start < bytes.length; start += CHUNK_BYTES) {
      result.push({ ...key, seq: event.seq, part: start / CHUNK_BYTES, data: new Binary(bytes.subarray(start, start + CHUNK_BYTES)) })
    }
  }
  return result
}

function decode(row: Entry): SessionHeader {
  const header = JSON.parse(row.header) as SessionHeader
  assertStoredId(row.id, header)
  assertVersion(header)
  SessionLogOffset(row.count)
  SessionLogOffset(row.inherited)
  if (typeof header.isSeeded !== 'boolean' || (!header.isSeeded && row.inherited !== 0)) {
    throw new OrbitError('Invalid MongoDB Session seed metadata', 'MONGO_INVALID_SEED')
  }
  return Object.freeze(materializeCreateHeader(header))
}

function snapshot(header: SessionHeader, count: number): SessionPersistenceSnapshot {
  return { header, revision: SessionPersistenceRevision(String(count)), eventCount: count, formatStatus: 'current' }
}

async function sweep(tasks: Promise<void>[]): Promise<void> {
  const settled = await Promise.allSettled(tasks)
  const errors = settled.filter(result => result.status === 'rejected').map((result): unknown => result.reason)
  if (errors.length) throw /* plain-error: The service contract aggregates all handle failures. */ new AggregateError(errors, 'MongoDB Session persistence failed')
}

/** One provider per trusted user runtime. MongoDB server time decides lease expiry. */
export class MongoBackend extends SessionPersistence {
  /** Provider settings shared by handles for batch scheduling and lease renewal. */
  readonly config: Config
  private readonly db: Db
  private readonly owner: string
  private readonly records
  private readonly events
  private readonly writers = new Map<SessionId, MongoHandle>()
  private readonly handles = new Set<MongoHandle>()
  private readonly claims = new Set<SessionId>()

  constructor(ctx: Context, db: Db, owner: string, config: Config) {
    super(ctx)
    this.owner = owner
    this.db = db
    this.config = config
    this.records = db.collection<Entry>('orbit_sessions')
    this.events = db.collection<EventChunk>('orbit_session_events')
    ctx.on('session/event', (session, event) => this.writers.get(session.id)?.publish(event))
    ctx.on('session/flush', session => this.writers.get(session.id)?.flush())
    ctx.on('session/disposed', (session) => {
      void this.writers.get(session.id)?.close().catch((error: unknown) => { this.warn('final drain', session.id, error) })
    })
  }

  /** Close all handles before the connection pool.
   * @returns resolves when all outstanding writes and lease releases settle.
   */
  async shutdown(): Promise<void> {
    await sweep([...this.handles].map(handle => handle.close()))
  }

  /** Report failures without exposing driver messages or event payloads.
   * @param action - operation being attempted.
   * @param id - affected Session.
   * @param error - background failure.
   */
  warn(action: string, id: SessionId, error: unknown): void {
    this.ctx.logger.warn('MongoDB ' + action + ' for session "' + id + '" failed: ' + (error instanceof Error ? error.name : 'storage failure'))
  }

  private key(id: SessionId): RecordKey {
    return { owner: this.owner, id }
  }

  private track(handle: MongoHandle): MongoHandle {
    this.handles.add(handle)
    if (handle.access === 'write') {
      this.writers.set(handle.id, handle)
      if (handle.durable) handle.keepAlive()
    }
    return handle
  }

  private pending(id: SessionId): MongoHandle | undefined {
    const handle = this.writers.get(id)
    return handle?.durable ? undefined : handle
  }

  async create(header: SessionHeader, options?: SessionPersistenceCreateOptions): Promise<MongoHandle> {
    options?.signal?.throwIfAborted()
    const copy = Object.freeze(materializeCreateHeader(header))
    assertVersion(copy)
    const id = copy.id
    const cut = SessionLogOffset(options?.inheritedEventCount ?? 0)
    if (copy.isSeeded ? options?.inheritedEventCount === undefined : cut !== 0) {
      throw new OrbitError('Session inherited count must match the seeded header', 'MONGO_INVALID_SEED')
    }
    const initial = options?.parentSource ? materializeAppendBatch(options.parentSource.events) : undefined
    if (this.writers.has(id) || this.claims.has(id)) throw new SessionAlreadyExistsError(id)
    this.claims.add(id)
    try {
      if (await this.records.findOne(this.key(id))) throw new SessionAlreadyExistsError(id)
      options?.signal?.throwIfAborted()
      const handle = this.track(new MongoHandle(this, copy, cut, 'write', randomUUID(), 0, false))
      try {
        if (initial) await handle.append(initial, options)
        return handle
      } catch (error: unknown) {
        await handle.close()
        throw error
      }
    } finally {
      this.claims.delete(id)
    }
  }

  async open(id: SessionId, access: SessionAccess, options?: SessionPersistenceOpenOptions): Promise<MongoHandle> {
    options?.signal?.throwIfAborted()
    const write = access === 'write'
    if (write && (this.writers.has(id) || this.claims.has(id))) throw new SessionAlreadyOwnedError(id)
    const pending = this.pending(id)
    if (pending) return this.track(new MongoHandle(this, pending.header, pending.inheritedEventCount, 'read', '', 0, false))
    if (write) this.claims.add(id)
    const token = randomUUID()
    try {
      const key = this.key(id)
      const row = write
        ? await this.records.findOneAndUpdate({ ...key, $or: [{ writer: { $exists: false } }, { $expr: { $lte: ['$expires', '$$NOW'] } }] },
          this.extend(token), { returnDocument: 'after' })
        : await this.records.findOne(key)
      if (!row) {
        if (write && await this.records.findOne(key)) throw new SessionAlreadyOwnedError(id)
        throw new SessionPersistenceNotFoundError(id)
      }
      try {
        const header = decode(row)
        if (write) await this.readEvents(header, 0, row.count)
        options?.signal?.throwIfAborted()
        return this.track(new MongoHandle(this, header, row.inherited, access, token, row.count, true))
      } catch (error: unknown) {
        if (write) await this.unlock(id, token)
        throw error
      }
    } finally {
      if (write) this.claims.delete(id)
    }
  }

  private extend(token: string) {
    return [{ $set: { writer: token, expires: { $add: ['$$NOW', this.config.leaseMs] } } }]
  }

  private held(handle: MongoHandle) {
    return { ...this.key(handle.id), writer: handle.token, $expr: { $gt: ['$expires', '$$NOW'] } }
  }

  /** Renew only the original live lease.
   * @param handle - current writer.
   * @returns resolves unless ownership has been lost.
   */
  async renew(handle: MongoHandle): Promise<void> {
    const result = await this.records.updateOne(this.held(handle), this.extend(handle.token))
    if (!result.matchedCount) throw new SessionOwnershipLostError(handle.id)
  }

  private async unlock(id: SessionId, token: string): Promise<void> {
    await this.records.updateOne({ ...this.key(id), writer: token }, { $unset: { writer: '', expires: '' } })
  }

  /** Release the writer without disturbing any new owner.
   * @param handle - closing handle.
   * @returns resolves after release.
   */
  async release(handle: MongoHandle): Promise<void> {
    try {
      if (handle.access === 'write' && handle.durable) await this.unlock(handle.id, handle.token)
    } finally {
      if (this.writers.get(handle.id) === handle) this.writers.delete(handle.id)
      this.handles.delete(handle)
    }
  }

  /** Commit rows and the cursor in one transaction, including initial materialization.
   * @param header - immutable Session header.
   * @param handle - fenced writer.
   * @param batch - ordered validated batch.
   * @returns resolves after majority acknowledgement.
   */
  async persistBatch(header: SessionHeader, handle: MongoHandle, batch: readonly SessionEvent[]): Promise<void> {
    const key = this.key(handle.id)
    const documents = chunks(key, batch)
    await this.db.client.withSession(async (session) => {
      await session.withTransaction(async () => {
        if (!handle.durable) {
          try {
            await this.records.insertOne({
              ...key, header: JSON.stringify(header), inherited: handle.inheritedEventCount, count: 0, writer: handle.token,
            }, { session })
          } catch (error: unknown) {
            if (error instanceof MongoServerError && error.code === 11000) throw new SessionAlreadyExistsError(handle.id)
            throw error
          }
        }
        const filter = handle.durable ? this.held(handle) : { ...key, writer: handle.token }
        const result = await this.records.updateOne({ ...filter, count: handle.count },
          [...this.extend(handle.token), { $set: { count: handle.count + batch.length } }], { session })
        if (!result.matchedCount) throw new SessionOwnershipLostError(handle.id)
        if (documents.length) await this.events.insertMany(documents, { session })
      }, { writeConcern: { w: 'majority' } })
    })
  }

  /** Validate one contiguous range of the committed log.
   * @param header - owning Session.
   * @param offset - first event number.
   * @param length - maximum number of events.
   * @returns detached array of frozen events.
   */
  async readEvents(header: SessionHeader, offset: number, length: number): Promise<SessionEvent[]> {
    const key = this.key(header.id)
    const row = await this.records.findOne(key)
    if (!row) {
      if (this.pending(header.id)) return []
      throw new SessionPersistenceNotFoundError(header.id)
    }
    const end = Math.min(SessionLogOffset(row.count), offset + length)
    if (offset >= end) return []
    const cursor = this.events.find({ ...key, seq: { $gte: offset, $lt: end } }).sort({ seq: 1, part: 1 })
    const events: SessionEvent[] = []
    let parts: Uint8Array[] = []
    const finish = () => {
      if (!parts.length) return
      events.push(JSON.parse(Buffer.concat(parts).toString('utf8')) as SessionEvent)
      parts = []
    }
    try {
      for await (const chunk of cursor) {
        if (chunk.part === 0) finish()
        if (chunk.seq !== offset + events.length || chunk.part !== parts.length) {
          throw new OrbitError('Non-contiguous event chunk', 'MONGO_INVALID_CHUNK')
        }
        parts.push(chunk.data.buffer)
      }
      finish()
      if (events.length !== end - offset) throw new OrbitError('Missing stored event', 'MONGO_MISSING_EVENT')
      assertContiguous(header.id, events, offset)
    } catch (cause: unknown) {
      throw new SessionPersistenceCorruptionError('Unable to read MongoDB Session event range', { cause })
    }
    return validateStoredEvents(header, events)
  }

  async stat(id: SessionId, options?: SessionPersistenceOpenOptions): Promise<SessionPersistenceSnapshot | undefined> {
    options?.signal?.throwIfAborted()
    const row = await this.records.findOne(this.key(id))
    if (row) return snapshot(decode(row), row.count)
    const handle = this.pending(id)
    return handle && snapshot(handle.header, 0)
  }

  async list(options?: SessionPersistenceOpenOptions): Promise<readonly SessionPersistenceSnapshot[]> {
    options?.signal?.throwIfAborted()
    const snapshots = new Map<SessionId, SessionPersistenceSnapshot>()
    for (const handle of this.writers.values()) if (!handle.durable) snapshots.set(handle.id, snapshot(handle.header, 0))
    for await (const row of this.records.find({ owner: this.owner })) {
      options?.signal?.throwIfAborted()
      snapshots.set(row.id, snapshot(decode(row), row.count))
    }
    return [...snapshots.values()]
  }

  async flush(): Promise<void> {
    await sweep([...this.writers.values()].map(handle => handle.closing ?? handle.flush()))
  }
}
