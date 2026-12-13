/** MongoDB domain storage integration and shared backend behavior. @module */
import { randomUUID } from 'node:crypto'
import { MongoClient, MongoServerError } from 'mongodb'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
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
  return { backend: await reopen(), reopen, db }
}

describe.skipIf(!uri)('MongoDB storage', () => {
  runKvBackendContract('mongo', fixture)

  const settings = { name: 'settings', version: 1, tables: ['values'], hasGlobal: false }
  const scope = { owner: 'first', unit: settings.name }

  it('reserves metadata keys and rejects writes outside the declared tables', async () => {
    const { backend, db } = await fixture()
    const malformed = { code: 'malformed-medium' }
    await expect(backend.kv!.open({ ...settings, name: 'bad/name' })).rejects.toMatchObject(malformed)
    await expect(backend.kv!.open({ ...settings, tables: [''] })).rejects.toMatchObject(malformed)
    const handle = await backend.kv!.open(settings)
    await expect(handle.setGlobal('missing')).rejects.toMatchObject(malformed)
    await expect(handle.putRecord('', '', 'reserved')).rejects.toMatchObject(malformed)
    await expect(handle.deleteRecord('', '')).rejects.toMatchObject(malformed)
    await expect(handle.putRecord('other', 'key', 'undeclared')).rejects.toMatchObject(malformed)
    expect(await db.collection('orbit_kv').countDocuments(scope)).toBe(0)
  })

  it('rejects malformed version stamps and releases the mount after a failed open', async () => {
    const { backend, db } = await fixture()
    const stamp = { ...scope, table: '', key: '' }
    const collection = db.collection('orbit_kv')
    for (const value of [null, '{', '"1"', '1.2', '-1']) {
      await collection.updateOne(stamp, { $set: { value } }, { upsert: true })
      await expect(backend.kv!.open(settings)).rejects.toMatchObject({ code: 'malformed-medium' })
    }
    await collection.updateOne(stamp, { $set: { value: '1' } })
    const handle = await backend.kv!.open(settings)
    expect(await handle.loadAll()).toEqual({ tables: { values: {} }, global: null })
  })

  it('refuses a corrupt row instead of returning a partial snapshot', async () => {
    const { backend, db } = await fixture()
    const handle = await backend.kv!.open(settings)
    await handle.putRecord('values', 'good', 7)
    const collection = db.collection('orbit_kv')
    for (const row of [
      { table: 'values', key: 17, value: '1' },
      { table: 'values', key: 'broken', value: '{' },
      { table: 'other', key: 'undeclared', value: '1' },
      { table: 'constructor', key: 'inherited', value: '1' },
      { table: '', key: 'global', value: '1' },
    ]) {
      const { insertedId } = await collection.insertOne({ ...scope, ...row })
      await expect(handle.loadAll()).rejects.toMatchObject({ code: 'malformed-medium' })
      await collection.deleteOne({ _id: insertedId })
    }
    expect((await handle.loadAll()).tables).toEqual({ values: { good: 7 } })
  })

  it('requires reopening after an unconfirmed commit and leaves ordinary failures retryable', async () => {
    const { backend, db } = await fixture()
    const handle = await backend.kv!.open(settings)
    const withSession = db.client.withSession.bind(db.client)
    const sessions = vi.spyOn(db.client, 'withSession')
    onTestFinished(() => { sessions.mockRestore() })
    const denied = new MongoServerError({ message: 'Write refused', code: 13 })
    sessions.mockRejectedValueOnce(denied)
    await expect(handle.putRecord('values', 'one', 1)).rejects.toBe(denied)
    await handle.putRecord('values', 'one', 1)
    const lost = new MongoServerError({ message: 'Commit response lost', errorLabels: ['UnknownTransactionCommitResult'] })
    sessions.mockImplementationOnce(async (...args) => {
      await withSession(...args)
      throw lost
    })
    await expect(handle.putRecord('values', 'two', 2)).rejects.toMatchObject({ code: 'unknown-state', cause: lost })
    await expect(handle.loadAll()).rejects.toMatchObject({ code: 'unknown-state' })
    await expect(handle.deleteRecord('values', 'one')).rejects.toMatchObject({ code: 'unknown-state' })
    expect(sessions).toHaveBeenCalledTimes(3)
    await handle.close()
    const recovered = await backend.kv!.open(settings)
    expect((await recovered.loadAll()).tables).toEqual({ values: { one: 1, two: 2 } })
  })

  it('drains an in-flight open without handing out a closed unit', async () => {
    const { backend } = await fixture()
    const opening = backend.kv!.open(settings)
    const closing = backend.close()
    await expect(opening).rejects.toMatchObject({ code: 'closed' })
    await closing
    await expect(backend.kv!.open(settings)).rejects.toMatchObject({ code: 'closed' })
  })

  it('rejects stale writers after an upgrade in another runtime', async () => {
    const { backend, reopen, db } = await fixture()
    const descriptor = { name: 'settings', version: 1, tables: ['values'], hasGlobal: true }
    const first = await backend.kv!.open(descriptor)
    await first.setGlobal(1)
    await first.putRecord('values', 'key', 'saved')
    const stamp = { owner: 'first', unit: 'settings', table: '', key: '' }
    expect(await db.collection('orbit_kv').findOne(stamp)).toMatchObject({ revision: 2 })
    const current = await (await reopen()).kv!.open({ ...descriptor, version: 2, compatibleVersions: [1] })
    await current.setGlobal(2)
    await expect(first.deleteRecord('values', 'key')).rejects.toMatchObject({ code: 'version-mismatch' })
    expect((await current.loadAll()).tables).toEqual({ values: { key: 'saved' } })
    await db.collection('orbit_kv').deleteOne(stamp)
    await expect((await reopen()).kv!.open(descriptor)).rejects.toMatchObject({ code: 'malformed-medium' })
  })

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
