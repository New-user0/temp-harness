/** Owner-scoped MongoDB row storage for domain records. @module */
import type { Context } from '@orbit/cordis'
import type {} from '@orbit/session-persistence-mongo'
import {
  StorageError, UNIT_NAME_RE, storageBackendServiceKey,
  type KvFacet, type KvUnit, type KvUnitDescriptor, type StorageBackend,
} from '@orbit/storage'
import { MongoError, type ClientSession, type Db } from 'mongodb'

/** Cordis plugin name. */
export const name = 'storage-mongo'

/** Storage and trusted user connection providers. */
export const inject = ['storage', 'orbitMongo']

interface Row {
  owner: string
  unit: string
  table: string
  key: string
  value: string
  revision?: number
}

function rows(db: Db) {
  return db.collection<Row>('orbit_kv')
}

function malformed(unit: string) {
  return new StorageError('malformed-medium', `Invalid MongoDB storage unit '${unit}'`)
}

function decode(row: Row): unknown {
  if (typeof row.value !== 'string' || typeof row.key !== 'string') throw malformed(row.unit)
  try {
    return JSON.parse(row.value)
  } catch (cause) {
    throw new StorageError('malformed-medium', `Invalid JSON in MongoDB unit '${row.unit}'`, { cause })
  }
}

function openUnit(db: Db, owner: string, descriptor: KvUnitDescriptor, release: () => void) {
  const { name: unit, tables, version } = descriptor
  const scope = { owner, unit }
  // Declared table names cannot be empty. Reserve the empty table for unit metadata.
  const stamp = { ...scope, table: '', key: '' }
  const records = rows(db)
  const pending = new Set<Promise<unknown>>()
  let closing: Promise<void> | undefined
  let failure: StorageError | undefined

  async function check(session: ClientSession) {
    const row = await records.findOne(stamp, { session })
    if (!row) {
      if (await records.findOne(scope, { session, projection: { _id: 1 } })) throw malformed(unit)
      return
    }
    const actual = decode(row)
    if (typeof actual !== 'number' || !Number.isSafeInteger(actual) || actual < 0) throw malformed(unit)
    if (actual !== version && !descriptor.compatibleVersions?.includes(actual)) {
      throw new StorageError('version-mismatch', `Unit '${unit}' uses version ${actual}, expected ${version}`)
    }
  }

  async function execute<T>(action: (session: ClientSession) => Promise<T>): Promise<T> {
    if (closing) throw new StorageError('closed', `Unit '${unit}' is closed`)
    if (failure) throw failure
    const operation = db.client.withSession(session =>
      session.withTransaction(() => action(session), { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } }))
    pending.add(operation)
    try {
      return await operation
    } catch (cause) {
      if (cause instanceof MongoError && cause.hasErrorLabel('UnknownTransactionCommitResult')) {
        failure = new StorageError('unknown-state', `Reopen '${unit}' to inspect the unconfirmed write`, { cause })
        throw failure
      }
      throw cause
    } finally {
      pending.delete(operation)
    }
  }

  function mutate(table: string, change: (session: ClientSession) => Promise<boolean>) {
    return execute(async (session) => {
      if (table ? !tables.includes(table) : !descriptor.hasGlobal) throw malformed(unit)
      await check(session)
      if (await change(session)) {
        // Even a same-version write must conflict with a concurrent schema upgrade.
        await records.updateOne(stamp, {
          $set: { value: JSON.stringify(version) }, $inc: { revision: 1 },
        }, { session, upsert: true })
      }
    })
  }

  function put(table: string, key: string, value: unknown) {
    return mutate(table, async (session) => {
      const slot = { ...scope, table, key }
      await records.replaceOne(slot, { ...slot, value: JSON.stringify(value) }, { session, upsert: true })
      return true
    })
  }

  function remove(table: string, keys: readonly string[]) {
    return mutate(table, async (session) => {
      const result = await records.deleteMany({ ...scope, table, key: { $in: keys } }, { session })
      return result.deletedCount !== 0
    })
  }

  const handle: KvUnit = {
    loadAll: () => execute(async (session) => {
      await check(session)
      const result: Record<string, Record<string, unknown>> = Object.fromEntries(
        tables.map(table => [table, Object.create(null)]),
      )
      let global: unknown = null
      for await (const row of records.find(scope, { session })) {
        if (row.table === '' && row.key === '') continue
        if (row.table === '' && row.key === 'global' && descriptor.hasGlobal) global = decode(row)
        else {
          const table = result[row.table]
          if (!table || !tables.includes(row.table)) throw malformed(unit)
          table[row.key] = decode(row)
        }
      }
      return { tables: result, global }
    }),
    async putRecord(table, key, value) {
      if (!table) throw malformed(unit)
      await put(table, key, value)
    },
    setGlobal: value => put('', 'global', value),
    deleteRecord: (table, key) => handle.deleteRecords(table, [key]),
    async deleteRecords(table, keys) {
      if (!table) throw malformed(unit)
      await remove(table, keys)
    },
    close: () => closing ??= Promise.allSettled([...pending]).then(release),
  }
  return { handle, check: () => execute(check) }
}

/** One live handle per unit within this runtime. The MongoDB plugin owns the connection. */
class MongoStorage implements StorageBackend {
  private closed = false
  private readonly active = new Map<string, KvUnit>()

  private readonly mongo: Context['orbitMongo']

  constructor(mongo: Context['orbitMongo']) {
    this.mongo = mongo
  }

  private assertOpen() {
    if (this.closed) throw new StorageError('closed', 'MongoDB backend is closed')
  }

  readonly kv: KvFacet = {
    open: async (descriptor) => {
      this.assertOpen()
      if (![descriptor.name, ...descriptor.tables].every(key => UNIT_NAME_RE.test(key))) throw malformed(descriptor.name)
      if (this.active.has(descriptor.name)) throw new StorageError('duplicate-mount', `Unit '${descriptor.name}' is open`)
      const { handle, check } = openUnit(this.mongo.db, this.mongo.owner, descriptor, () => {
        this.active.delete(descriptor.name)
      })
      this.active.set(descriptor.name, handle)
      try {
        await check()
        this.assertOpen()
        return handle
      } catch (error) {
        await handle.close()
        throw error
      }
    },
  }

  async close(): Promise<void> {
    this.closed = true
    await Promise.all([...this.active.values()].map(unit => unit.close()))
  }
}

/**
 * Register the MongoDB backend after creating its owner-scoped unique index.
 * @param ctx - Storage hub and authenticated MongoDB connection.
 * @returns Resolves once storage domains can mount the backend.
 */
export async function apply(ctx: Context): Promise<void> {
  await rows(ctx.orbitMongo.db).createIndex({ owner: 1, unit: 1, table: 1, key: 1 }, { unique: true }, {})
  const backend = new MongoStorage(ctx.orbitMongo)
  ctx.effect(() => {
    const unregister = ctx.storage.backend.register('mongo', backend)
    return async () => {
      unregister()
      await backend.close()
    }
  })
  ctx.provide(storageBackendServiceKey('mongo'), backend)
}
