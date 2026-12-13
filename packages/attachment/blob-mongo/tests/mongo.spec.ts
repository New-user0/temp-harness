/** Real GridFS attachments and tool dispatch against a disposable replica set. @module */
import { randomUUID } from 'node:crypto'
import { Collection, MongoClient } from 'mongodb'
import { AttachmentId } from '@orbit/attachment'
import * as imageStorage from '@orbit/attachment-local/storage'
import sharp from 'sharp'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Context } from '@orbit/cordis'
import { brandString } from '@orbit/brand'
import type { SessionId } from '@orbit/session'
import type { ToolCallId } from '@orbit/llm'
import PersistedSessionDataService from '@orbit/session-data-persisted'
import SessionProjectionRegistry from '@orbit/session-projection'
import SystemPrompt from '@orbit/system-prompt'
import Tools from '@orbit/tools'
import * as NativeToolRegistry from '@orbit/tool-registry-native'
import * as plugin from '../src/index.ts'

const uri = process.env.ORBIT_TEST_MONGO_URI

async function fixture() {
  if (!uri) throw new Error('A disposable replica set is required')
  const client = new MongoClient(uri)
  const db = client.db('orbit_gridfs_' + randomUUID().replaceAll('-', ''))
  const contexts: Context[] = []
  onTestFinished(async () => {
    try {
      await Promise.all(contexts.map(ctx => ctx.fiber.dispose()))
    } finally {
      try { await db.dropDatabase() } finally { await client.close() }
    }
  })
  async function mount(owner: string) {
    const ctx = new Context()
    contexts.push(ctx)
    ctx.provide('orbitMongo', { db, owner })
    await ctx.plugin(PersistedSessionDataService)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(Tools)
    await ctx.plugin(NativeToolRegistry)
    await ctx.plugin(plugin, { spillPageBytes: 5 })
    return ctx
  }
  return { db, mount, ctx: await mount('alice') }
}

async function collect(stream: AsyncIterable<Uint8Array>) {
  const chunks: Uint8Array[] = []
  for await (const part of stream) chunks.push(part)
  return chunks
}

async function read(context: Context, locator: string, offset?: number) {
  const batch = await context.tools.execute({
    signal: new AbortController().signal,
    calls: [{
      type: 'tool-call', name: 'read_spill', id: brandString<ToolCallId>('read'),
      arguments: JSON.stringify({ locator, offset }),
    }],
  })
  return batch.results[0]?.result
}

function spill(content: string) {
  const sessionId = brandString<SessionId>('session')
  return { content, suggestedName: 'result', owner: { sessionId }, source: { kind: 'session-reference' as const, label: 'saved', sessionId } }
}

describe.skipIf(!uri)('GridFS', () => {
  it('rejects unsafe durable names and malformed attachment identifiers', async () => {
    const { ctx } = await fixture()
    const ref = await ctx.attachments.saveFile({ data: Buffer.from('saved') })
    for (const change of [{ name: '../payload' }, { attachmentId: AttachmentId('sha256:broken') }]) {
      await expect(collect(ctx.attachments.readFileStream({ ...ref, ...change }))).rejects.toMatchObject({ code: 'INVALID_ATTACHMENT_REF' })
    }
  })

  it('detects GridFS data loss and same-size substitutions independently of file metadata', async () => {
    const { ctx, db } = await fixture()
    const ref = await ctx.attachments.saveFile({ data: Buffer.from('saved') })
    const chunks = db.collection('orbit_blobs.chunks')
    const readFile = () => collect(ctx.attachments.readFileStream(ref))
    await chunks.updateOne({ n: 0 }, { $set: { data: Buffer.from('other') } })
    await expect(readFile()).rejects.toMatchObject({ code: 'ATTACHMENT_CORRUPT' })
    await chunks.updateOne({ n: 0 }, { $set: { data: Buffer.from('shorter') } })
    await expect(readFile()).rejects.toMatchObject({ code: 'ATTACHMENT_READ_FAILED' })
    await chunks.deleteOne({ n: 0 })
    await expect(readFile()).rejects.toMatchObject({ code: 'ATTACHMENT_CORRUPT' })
  })

  it('preserves cancellation at both ends of a streamed file', async () => {
    const { ctx, db } = await fixture()
    const controller = new AbortController()
    const reason = new Error('Stopped by the caller')
    async function* cancelled() {
      yield Buffer.alloc(300000)
      controller.abort(reason)
      yield Buffer.alloc(64)
    }
    await expect(ctx.attachments.saveFileStream({ data: cancelled(), signal: controller.signal })).rejects.toBe(reason)
    expect(await db.collection('orbit_blobs.files').countDocuments()).toBe(0)
    const ref = await ctx.attachments.saveFile({ data: Buffer.alloc(750000) })
    const receiver = new AbortController()
    const stream = ctx.attachments.readFileStream(ref, receiver.signal)[Symbol.asyncIterator]()
    expect((await stream.next()).done).toBe(false)
    receiver.abort(reason)
    await expect(stream.next()).rejects.toBe(reason)
    await expect(collect(ctx.attachments.readFileStream(ref, controller.signal))).rejects.toBe(reason)
  })

  it('does not return a reference if the upload disappears before publication', async () => {
    const { ctx, db } = await fixture()
    const files = db.collection('orbit_blobs.files')
    const publish = files.updateOne.bind(files)
    const update = vi.spyOn(Collection.prototype, 'updateOne')
    onTestFinished(() => { update.mockRestore() })
    update.mockImplementationOnce(async (...args) => {
      await files.deleteOne(args[0])
      return publish(...args)
    })
    await expect(ctx.attachments.saveFile({ data: Buffer.from('raced') })).rejects.toMatchObject({ code: 'ATTACHMENT_CORRUPT' })
  })

  it('distinguishes a failed publication from a concurrent duplicate upload', async () => {
    const { ctx, db } = await fixture()
    await db.command({ collMod: 'orbit_blobs.files', validator: { 'metadata.attachmentId': { $exists: false } } })
    await expect(ctx.attachments.saveFile({ data: Buffer.from('unpublished') })).rejects.toMatchObject({
      code: 'ATTACHMENT_WRITE_FAILED', cause: { code: 121 },
    })
    expect(await db.collection('orbit_blobs.files').countDocuments({ 'metadata.attachmentId': { $exists: true } })).toBe(0)
  })

  it('refuses normalized image bytes that changed before publication', async () => {
    const { ctx, db } = await fixture()
    const data = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).png().toBuffer()
    const prepare = imageStorage.prepareImageFile
    const normalizer = vi.spyOn(imageStorage, 'prepareImageFile').mockImplementationOnce(async (...args) => {
      const result = await prepare(...args)
      result.data.fill(0)
      return result
    })
    onTestFinished(() => { normalizer.mockRestore() })
    await expect(ctx.attachments.saveImage({ data, mediaType: 'image/png' })).rejects.toMatchObject({ code: 'ATTACHMENT_CORRUPT' })
    expect(await db.collection('orbit_blobs.files').countDocuments({ 'metadata.attachmentId': { $exists: true } })).toBe(0)
  })

  it('streams files beyond a chunk, deduplicates content and keeps references private', async () => {
    const { ctx, mount, db } = await fixture()
    const payload = Buffer.alloc(500000, 55)
    async function* stream() {
      yield payload.subarray(0, 320000)
      yield payload.subarray(320000)
    }
    const ref = await ctx.attachments.saveFileStream({ data: stream(), name: 'client/path.txt' })
    expect(ref.name).toBe('path.txt')
    expect(ctx.attachments.fileHostPath(ref)).toBeUndefined()
    await ctx.attachments.saveFile({ data: payload })
    expect(await db.collection('orbit_blobs.files').countDocuments()).toBe(1)
    const another = await mount('bob')
    await expect(collect(another.attachments.readFileStream(ref))).rejects.toMatchObject({ code: 'ATTACHMENT_NOT_FOUND' })
    const same = await mount('alice')
    const chunks = await collect(same.attachments.readFileStream(ref))
    expect(chunks.length).toBeGreaterThan(1)
    expect(Buffer.concat(chunks).equals(payload)).toBe(true)
    await expect(collect(ctx.attachments.readFileStream({ ...ref, bytes: 10 })))
      .rejects.toMatchObject({ code: 'ATTACHMENT_CORRUPT' })
  })

  it('does not publish partial attachments when the source stops', async () => {
    const { ctx, db } = await fixture()
    async function* interrupted() {
      yield Buffer.alloc(300000)
      throw new Error('Input ended unexpectedly')
    }
    await expect(ctx.attachments.saveFileStream({ data: interrupted() })).rejects.toMatchObject({ code: 'ATTACHMENT_WRITE_FAILED' })
    expect(await db.collection('orbit_blobs.files').countDocuments()).toBe(0)
    expect(await db.collection('orbit_blobs.chunks').countDocuments()).toBe(0)
  })

  it('validates and projects images without a host path', async () => {
    const { ctx, mount } = await fixture()
    const data = await sharp({ create: { width: 16, height: 16, channels: 3, background: 'red' } }).png().toBuffer()
    const [ref] = await ctx.attachments.saveImages([{ data, mediaType: 'image/png' }])
    if (!ref) throw new Error('Image was not admitted')
    expect(ctx.attachments.imageHostPath(ref)).toBeUndefined()
    const variant = await ctx.attachments.readImageRequest(ref, {
      width: 8, height: 8, maxImageBytes: 65536, imageTargetBytes: 32768,
    })
    expect(variant.width).toBe(8)
    expect(variant.height).toBe(8)
    for (const change of [{ width: 2 }, { height: 2 }, { mediaType: 'image/jpeg' as const }]) {
      await expect(ctx.attachments.readImage({ ...ref, ...change })).rejects.toMatchObject({ code: 'ATTACHMENT_CORRUPT' })
    }
    const another = await mount('bob')
    await expect(another.attachments.readImage(ref)).rejects.toMatchObject({ code: 'ATTACHMENT_NOT_FOUND' })
  })

  it('advertises read-only concurrent access and rejects invalid requests before reading data', async () => {
    const { ctx } = await fixture()
    const saved = await ctx.spillStore.saveText(spill('page'))
    const tool = ctx.tools.get('read_spill')!
    const args = { locator: saved.locator }
    expect(tool.isConcurrencySafe?.(args)).toBe(true)
    expect(tool.presentCall?.(args)).toMatchObject({ card: 'generic', kind: 'read', title: 'Read saved output', rawInput: args })
    expect(await read(ctx, 'not-a-spill')).toMatchObject({ isError: true })
    for (const offset of [-1, saved.bytes + 1]) expect(await read(ctx, saved.locator, offset)).toMatchObject({ isError: true })
    expect(await read(ctx, saved.locator, saved.bytes)).toMatchObject({ isError: false, value: 'End of saved output.' })
  })

  it('reports a storage read failure when the spill chunk size differs from GridFS metadata', async () => {
    const { ctx, db } = await fixture()
    const saved = await ctx.spillStore.saveText(spill('original'))
    await db.collection('orbit_blobs.chunks').updateOne({ n: 0 }, { $set: { data: Buffer.from('short') } })
    expect(await read(ctx, saved.locator)).toMatchObject({ isError: true })
  })

  it('reports failed writes for buffered and multi-chunk spills without publishing partial files', async () => {
    const { ctx, db } = await fixture()
    await db.createCollection('orbit_blobs.chunks', { validator: { data: { $exists: false } } })
    for (const content of ['short', 'x'.repeat(300000)]) {
      await expect(ctx.spillStore.saveText(spill(content))).rejects.toMatchObject({ code: 'SPILL_WRITE_FAILED' })
    }
    expect(await db.collection('orbit_blobs.files').countDocuments()).toBe(0)
    expect(await db.collection('orbit_blobs.chunks').countDocuments()).toBe(0)
  })

  it('reads UTF-8 pages through the registered tool only for the verified owner', async () => {
    const { ctx, mount } = await fixture()
    const saved = await ctx.spillStore.saveText(spill('abc\u20acdef'))
    expect(saved.bytes).toBe(9)
    expect(saved.retrievalHint).toContain('read_spill')
    expect(await read(ctx, saved.locator)).toMatchObject({ isError: false, value: 'Next byte offset: 3\nabc' })
    expect(await read(ctx, saved.locator, 3)).toMatchObject({ isError: false, value: 'Next byte offset: 8\n\u20acde' })
    expect(await read(ctx, saved.locator, 8)).toMatchObject({ isError: false, value: 'End of saved output.\nf' })
    expect(await read(ctx, saved.locator, 4)).toMatchObject({ isError: true })
    expect(await read(await mount('bob'), saved.locator)).toMatchObject({ isError: true })
  })
})
