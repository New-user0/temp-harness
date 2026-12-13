/** MongoDB replica-set integration and the common Session provider suites. @module */
import { randomUUID } from 'node:crypto'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { MongoClient } from 'mongodb'
import { Context } from '@orbit/cordis'
import SessionStore from '@orbit/session-store'
import { MemorySessionDataService } from '@orbit/agent-loop-testkit'
import { SessionAlreadyOwnedError, SessionOwnershipLostError, SessionPersistenceNotFoundError } from '@orbit/session-persistence'
import { meta, oneTurnLog, runPersistenceContract } from '../../session-persistence/tests/contract.ts'
import { runLiveWritePathContract } from '../../session-persistence/tests/live-write-contract.ts'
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
  async function mount(owner = 'userA') {
    const ctx = new Context()
    contexts.push(ctx)
    await ctx.plugin(SessionStore)
    await ctx.plugin(MemorySessionDataService)
    vi.stubEnv('ORBIT_TEST_OWNER', owner)
    try {
      await ctx.plugin(plugin, { database, uriEnv: 'ORBIT_TEST_MONGO_URI', ownerEnv: 'ORBIT_TEST_OWNER' })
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
})
