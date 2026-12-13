/** Real GridFS attachments and tool dispatch against a disposable replica set. @module */
import { randomUUID } from 'node:crypto'
import { MongoClient } from 'mongodb'
import sharp from 'sharp'
import { describe, expect, it, onTestFinished } from 'vitest'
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

async function read(context: Context, locator: string, offset = 0) {
  const batch = await context.tools.execute({
    signal: new AbortController().signal,
    calls: [{
      type: 'tool-call', name: 'read_spill', id: brandString<ToolCallId>('read'),
      arguments: JSON.stringify({ locator, offset }),
    }],
  })
  return batch.results[0]?.result
}

describe.skipIf(!uri)('GridFS', () => {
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
    const another = await mount('bob')
    await expect(another.attachments.readImage(ref)).rejects.toMatchObject({ code: 'ATTACHMENT_NOT_FOUND' })
  })

  it('reads UTF-8 pages through the registered tool only for the verified owner', async () => {
    const { ctx, mount } = await fixture()
    const sessionId = brandString<SessionId>('session')
    const content = 'abc\u20acdef'
    const saved = await ctx.spillStore.saveText({
      content, suggestedName: 'result', owner: { sessionId }, source: { kind: 'session-reference', label: 'saved', sessionId },
    })
    expect(saved.bytes).toBe(9)
    expect(saved.retrievalHint).toContain('read_spill')
    expect(await read(ctx, saved.locator)).toMatchObject({ isError: false, value: 'Next byte offset: 3\nabc' })
    expect(await read(ctx, saved.locator, 3)).toMatchObject({ isError: false, value: 'Next byte offset: 8\n\u20acde' })
    expect(await read(ctx, saved.locator, 8)).toMatchObject({ isError: false, value: 'End of saved output.\nf' })
    expect(await read(ctx, saved.locator, 4)).toMatchObject({ isError: true })
    expect(await read(await mount('bob'), saved.locator)).toMatchObject({ isError: true })
  })
})
