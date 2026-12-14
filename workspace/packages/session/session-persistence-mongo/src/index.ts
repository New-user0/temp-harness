/** MongoDB session persistence scoped to one trusted runtime identity. @module */
import { Context } from '@orbit/cordis'
import { OrbitError } from '@orbit/error'
import z from '@orbit/schemastery'
import { MongoClient, type Db } from 'mongodb'
import { MongoBackend } from './store.ts'

/** Plugin label for the MongoDB Session provider. */
export const name = 'session-persistence-mongo'

/** The connection URI and verified owner are supplied by the host process. */
export const Config = z.object({
  uriEnv: z.string().default('ORBIT_MONGO_URI'),
  ownerEnv: z.string().default('ORBIT_ENTERPRISE_USER_KEY'),
  database: z.string().default('orbit'),
  leaseMs: z.natural().min(3000).max(2147483647).default(90000),
  batchMs: z.natural().min(1).max(2147483647).default(100),
  timeoutMs: z.natural().min(1).default(10000),
  maxPoolSize: z.natural().min(1).default(10),
})

/** Resolved provider settings. */
export type Config = ReturnType<typeof Config>

declare module '@orbit/cordis' {
  interface Context {
    /** Host-only connection shared by storage providers within one verified user runtime. */
    orbitMongo: { readonly db: Db; readonly owner: string }
  }
}

function required(key: string): string {
  const value = process.env[key]
  if (!value?.trim()) throw new OrbitError('MongoDB requires a connection URI and a verified user key', 'MONGO_CONFIG')
  return value
}

/**
 * Activate only after establishing the owner partition and storage indexes.
 * @param ctx - context owning this MongoDB provider.
 * @param config - storage namespace, deadlines and environment references.
 * @returns resolves when the service is ready for Session reads and writes.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const owner = required(config.ownerEnv)
  const uri = required(config.uriEnv)
  const client = new MongoClient(uri, {
    maxPoolSize: config.maxPoolSize, serverSelectionTimeoutMS: config.timeoutMs,
    connectTimeoutMS: config.timeoutMs, socketTimeoutMS: config.timeoutMs,
    readPreference: 'primary', writeConcern: { w: 'majority' },
  })
  let provider: MongoBackend | undefined = undefined
  ctx.effect(() => async () => {
    try { await provider?.shutdown() } finally { await client.close() }
  }, 'MongoDB client')
  const db = client.db(config.database)
  const hello = await db.command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    throw new OrbitError('MongoDB Session writes require a replica set or sharded cluster', 'MONGO_TRANSACTIONS_REQUIRED')
  }
  await db.collection('orbit_sessions').createIndex({ owner: 1, id: 1 }, { unique: true }, {})
  await db.collection('orbit_session_events').createIndex({ owner: 1, id: 1, seq: 1, part: 1 }, { unique: true }, {})
  provider = new MongoBackend(ctx, db, owner, config)
  ctx.provide('orbitMongo', Object.freeze({ db, owner }))
}
