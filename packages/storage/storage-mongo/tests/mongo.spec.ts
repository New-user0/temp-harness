/** MongoDB domain storage integration and shared backend behavior. @module */
import { randomUUID } from 'node:crypto'
import { MongoClient } from 'mongodb'
import { describe, expect, it, onTestFinished } from 'vitest'
import { Context } from '@orbit/cordis'
import Storage from '@orbit/storage'
import { runKvBackendContract } from '../../storage/tests/contract.ts'
import * as plugin from '../src/index.ts'

const uri = process.env.ORBIT_TEST_MONGO_URI

async function fixture() {
  if (!uri) throw new Error('A disposable replica set is required')
  const client = new MongoClient(uri)
  const db = client.db('orbit_kv_' + randomUUID().replaceAll('-', ''))
  const contexts: Context[] = []
  onTestFinished(async () => {
    try {
      await Promise.all(contexts.map(ctx => ctx.fiber.dispose()))
    } finally {
      try { await db.dropDatabase() } finally { await client.close() }
    }
  })

  async function reopen(owner = 'first') {
    const ctx = new Context()
    contexts.push(ctx)
    ctx.provide('orbitMongo', { db, owner })
    await ctx.plugin(Storage)
    await ctx.plugin(plugin)
    return ctx.storage.backend.get('mongo')
  }
  return { backend: await reopen(), reopen }
}

describe.skipIf(!uri)('MongoDB storage', () => {
  runKvBackendContract('mongo', fixture)

  it('partitions global values and opaque keys by verified user', async () => {
    const { backend, reopen } = await fixture()
    const descriptor = { name: 'settings', version: 1, tables: ['values'], hasGlobal: true }
    const first = await backend.kv!.open(descriptor)
    await first.putRecord('values', '__proto__', { private: true })
    await first.setGlobal(3)
    await expect(backend.kv!.open(descriptor)).rejects.toMatchObject({ code: 'duplicate-mount' })
    const other = await (await reopen('second')).kv!.open(descriptor)
    expect(await other.loadAll()).toEqual({ tables: { values: {} }, global: null })
    await other.putRecord('values', '__proto__', 7)
    expect((await first.loadAll()).tables['values']!['__proto__']).toEqual({ private: true })
  })
})
