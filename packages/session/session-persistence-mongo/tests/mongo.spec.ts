/** MongoDB replica-set integration and the common Session provider suites. @module */
import { randomUUID } from 'node:crypto'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Collection, Db, MongoClient } from 'mongodb'
import { Context } from '@orbit/cordis'
import { SessionLogOffset } from '@orbit/session'
import SessionStore from '@orbit/session-store'
import { MemorySessionDataService } from '@orbit/agent-loop-testkit'
import { SessionAlreadyExistsError, SessionAlreadyOwnedError, SessionPersistenceCorruptionError, SessionOwnershipLostError, SessionPersistenceNotFoundError } from '@orbit/session-persistence'
import { meta, oneTurnLog, runPersistenceContract } from '../../session-persistence/tests/contract.ts'
import { runLiveWritePathContract } from '../../session-persistence/tests/live-write-contract.ts'
import { MongoHandle } from '../src/handle.ts'
import { MongoBackend } from '../src/store.ts'
import * as plugin from '../src/index.ts'

const uri = process.env.ORBIT_TEST_MONGO_URI

async function fixture() {
  if (!uri) throw new Error('A disposable replica set is required')
  const contexts: Context[] = []
  const client = new MongoClient(uri)
  const database = 'orbit_test_' + randomUUID().replaceAll('-', '')
  const db = client.db(database)
  onTestFinished(async () => {
    try {
      await Promise.all(contexts.map(ctx => ctx.fiber.dispose()))
    } finally {
      try { await db.dropDatabase() } finally { await client.close() }
    }
  })
  async function mount(owner = 'userA', leaseMs = 90000) {
    const ctx = new Context()
    contexts.push(ctx)
    await ctx.plugin(SessionStore)
    await ctx.plugin(MemorySessionDataService)
    vi.stubEnv('ORBIT_TEST_OWNER', owner)
    try {
      await ctx.plugin(plugin, { database, leaseMs, uriEnv: 'ORBIT_TEST_MONGO_URI', ownerEnv: 'ORBIT_TEST_OWNER' })
    } finally {
      vi.unstubAllEnvs()
    }
    return { ctx, persistence: ctx.sessionPersistence, dispose: () => ctx.fiber.dispose() }
  }
  return { db, mount }
}

it('refuses an unverified owner before opening any connection', async () => {
  const ctx = new Context()
  try {
    await expect(plugin.apply(ctx, plugin.Config({ ownerEnv: 'ORBIT_TEST_EMPTY_USER' }))).rejects.toMatchObject({ code: 'MONGO_CONFIG' })
  } finally {
    await ctx.fiber.dispose()
  }
})

describe.skipIf(!uri)('MongoDB replica set', () => {
  runPersistenceContract('mongo', async () => {
    const { mount } = await fixture()
    return { ...await mount(), reopen: () => mount() }
  })

  runLiveWritePathContract('mongo', 100, async () => {
    const { mount } = await fixture()
    return { ctx: (await mount()).ctx, remount: async () => (await mount()).ctx }
  })

  it('allows identical Session ids in disjoint verified owner partitions', async () => {
    const { mount } = await fixture()
    const a = (await mount()).persistence
    const b = (await mount('userB')).persistence
    const header = meta('shared-id')
    const writer = await a.create(header)
    await writer.append(oneTurnLog())
    expect(await b.list()).toEqual([])
    expect(await b.stat(header.id)).toBeUndefined()
    await expect(b.open(header.id, 'read')).rejects.toBeInstanceOf(SessionPersistenceNotFoundError)
    const other = await b.create(header)
    await other.flush()
    expect((await other.read()).events).toEqual([])
    expect((await writer.read()).events).toEqual(oneTurnLog())
  })

  it('fences a stale writer even when its lease expires before close', async () => {
    const { db, mount } = await fixture()
    const a = (await mount()).persistence
    const b = (await mount()).persistence
    const header = meta('expired')
    const original = await a.create(header)
    await original.flush()
    await expect(b.open(header.id, 'write')).rejects.toBeInstanceOf(SessionAlreadyOwnedError)
    await db.collection('orbit_sessions').updateOne({ id: header.id }, { $set: { expires: new Date(0) } })
    const current = await b.open(header.id, 'write')
    await expect(original.append(oneTurnLog())).rejects.toBeInstanceOf(SessionOwnershipLostError)
    await original.close()
    await current.append(oneTurnLog())
    expect((await current.read()).events).toEqual(oneTurnLog())
  })

  it('reassembles an event larger than a single MongoDB document', async () => {
    const { db, mount } = await fixture()
    const header = meta('large-event')
    const writer = await (await mount()).persistence.create(header)
    const log = oneTurnLog()
    const message = log[1]
    if (message?.type !== 'user/message') throw new Error('Expected a user message')
    const text = '\u20ac'.repeat(6000000)
    log[1] = { ...message, data: { ...message.data, content: [{ type: 'text' as const, text }] } }
    await writer.append(log)
    expect(await db.collection('orbit_session_events').countDocuments({ id: header.id, seq: 1 })).toBe(3)
    expect((await writer.read(1, 1)).events).toEqual([log[1]])
  })

  it('rejects a standalone deployment before installing transactional services', async () => {
    const { mount } = await fixture()
    const hello = vi.spyOn(Db.prototype, 'command').mockResolvedValueOnce({ isWritablePrimary: true })
    try {
      await expect(mount()).rejects.toThrow('require a replica set')
    } finally {
      hello.mockRestore()
    }
  })

  it('copies the complete parent history and releases a failed creation claim', async () => {
    const { mount } = await fixture()
    const { persistence } = await mount()
    const header = meta('copy')
    const events = oneTurnLog()
    const parentSource = { sessionId: meta('parent').id, endSeq: SessionLogOffset(events.length), events }
    await expect(persistence.create({ ...header, isSeeded: true })).rejects.toMatchObject({ code: 'MONGO_INVALID_SEED' })
    const failure = new Error('storage unavailable')
    const insert = vi.spyOn(Collection.prototype, 'insertOne').mockRejectedValueOnce(failure)
    try {
      await expect(persistence.create(header, { parentSource })).rejects.toBe(failure)
    } finally {
      insert.mockRestore()
    }
    const writer = await persistence.create(header, { parentSource })
    expect((await writer.read()).events).toEqual(events)
  })

  it('reports an independent writer materializing the same pending Session', async () => {
    const { mount } = await fixture()
    const header = meta('collision')
    const first = await (await mount()).persistence.create(header)
    const second = await (await mount()).persistence.create(header)
    await first.flush()
    await expect(second.flush()).rejects.toBeInstanceOf(SessionAlreadyExistsError)
  })

  it('refuses corrupt seed metadata and incomplete chunks without leaving the writer locked', async () => {
    const { db, mount } = await fixture()
    const { persistence } = await mount()
    const header = meta('damaged')
    const writer = await persistence.create(header)
    await writer.append(oneTurnLog())
    await writer.close()
    const key = { id: header.id }
    const records = db.collection('orbit_sessions')
    await records.updateOne(key, { $set: { inherited: 1 } })
    await expect(persistence.open(header.id, 'read')).rejects.toMatchObject({ code: 'MONGO_INVALID_SEED' })
    await records.updateOne(key, { $set: { inherited: 0 } })
    const reader = await persistence.open(header.id, 'read')
    await db.collection('orbit_session_events').updateOne({ ...key, seq: 0 }, { $set: { part: 2 } })
    await expect(persistence.open(header.id, 'write')).rejects.toBeInstanceOf(SessionPersistenceCorruptionError)
    expect(await records.findOne(key)).not.toHaveProperty('writer')
    await db.collection('orbit_session_events').deleteMany(key)
    await expect(reader.read()).rejects.toMatchObject({ cause: { code: 'MONGO_MISSING_EVENT' } })
    await records.deleteOne(key)
    await expect(reader.read()).rejects.toBeInstanceOf(SessionPersistenceNotFoundError)
  })

  it('renews an idle lease and fences the writer once a heartbeat fails', async () => {
    const { db, mount } = await fixture()
    const { persistence } = await mount('userA', 3000)
    const header = meta('heartbeat')
    const writer = await persistence.create(header)
    await writer.flush()
    const records = db.collection<{ id: string; expires: Date }>('orbit_sessions')
    const key = { id: header.id }
    const before = await records.findOne(key)
    if (!before) throw new Error('Missing initial writer lease')
    await vi.waitFor(async () => {
      expect(await records.countDocuments({ ...key, expires: { $gt: before.expires } })).toBe(1)
    }, { timeout: 5000 })
    const warn = vi.spyOn(MongoBackend.prototype, 'warn')
    try {
      await records.updateOne(key, { $set: { expires: new Date(0) } })
      await vi.waitFor(() => {
        expect(warn).toHaveBeenCalledWith('lease renewal', header.id, expect.any(SessionOwnershipLostError))
      }, { timeout: 5000 })
      await expect(writer.append(oneTurnLog())).rejects.toBeInstanceOf(SessionOwnershipLostError)
    } finally {
      warn.mockRestore()
    }
  }, 15000)

  it('preserves both a pending append failure and a lease release failure on close', async () => {
    const { mount } = await fixture()
    const { persistence, ctx } = await mount()
    const header = meta('drain')
    const writer = await persistence.create(header)
    if (!(writer instanceof MongoHandle) || !(persistence instanceof MongoBackend)) throw new Error('Expected a MongoDB writer')
    await writer.flush()
    const warn = vi.spyOn(ctx.logger, 'warn')
    const append = vi.spyOn(persistence, 'persistBatch').mockRejectedValueOnce(new Error('append failed'))
    const release = vi.spyOn(Collection.prototype, 'updateOne').mockRejectedValueOnce(new Error('release failed'))
    try {
      persistence.warn('background write', header.id, 'private diagnostic')
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/storage failure$/u))
      for (const event of oneTurnLog()) writer.publish(event)
      await expect(writer.close()).rejects.toMatchObject({ errors: [new Error('append failed'), new Error('release failed')] })
    } finally {
      release.mockRestore()
      append.mockRestore()
      warn.mockRestore()
    }
  })
})
