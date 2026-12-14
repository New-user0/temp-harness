/** Session-owned spill text with owner-authenticated, UTF-8 aligned paging. @module */
import { randomUUID } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import type { Context } from '@orbit/cordis'
import { OrbitError } from '@orbit/error'
import { SpillLocator, SpillStore, type SaveTextSpill, type SpillRef } from '@orbit/spill'
import { defineTool, ToolArgsError } from '@orbit/tools'
import type { GridFSBucket } from 'mongodb'

/** Forked Sessions of the same user can continue reading inherited spill locators. */
export class MongoSpills extends SpillStore {
  private readonly owner: string
  private readonly bucket: GridFSBucket
  private readonly pageBytes: number

  constructor(ctx: Context, bucket: GridFSBucket, pageBytes: number) {
    super(ctx)
    this.owner = ctx.orbitMongo.owner
    this.bucket = bucket
    this.pageBytes = pageBytes
    ctx.tools.register(defineTool({
      name: 'read_spill',
      host: 'independent',
      description: 'Read a page of saved text by its exact spill locator. For the next page pass the returned byte offset.',
      parameters: {
        locator: { type: 'string', required: true, description: 'Exact locator from the saved output.' },
        offset: { type: 'integer', description: 'Byte offset returned by the last page. Defaults to zero.' },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      isConcurrencySafe: () => true,
      execute: (args, exec) => this.read(args.locator, args.offset ?? 0, exec.signal),
      presentCall: args => ({ card: 'generic', title: 'Read saved output', kind: 'read', rawInput: args }),
    }))
  }

  async saveText(input: SaveTextSpill): Promise<SpillRef> {
    const locator = SpillLocator('spill:' + randomUUID())
    const upload = this.bucket.openUploadStream(locator, {
      metadata: { owner: this.owner, kind: 'spill', sessionId: input.owner.sessionId },
    })
    const data = Buffer.from(input.content)
    try {
      await pipeline([data], upload)
    } catch (cause) {
      if (!upload.writableEnded) await upload.abort()
      throw new OrbitError('Could not persist saved output.', 'SPILL_WRITE_FAILED', { cause })
    }
    return { locator, bytes: data.length, retrievalHint: 'Call read_spill with this locator. Follow the returned byte offsets.' }
  }

  private async read(locator: string, offset: number, signal?: AbortSignal): Promise<string> {
    signal?.throwIfAborted()
    if (!/^spill:[a-f0-9-]{36}$/.test(locator)) throw new ToolArgsError(['Use an exact spill locator.'])
    try {
      return await this.page(locator, offset, signal)
    } catch (cause) {
      signal?.throwIfAborted()
      if (cause instanceof OrbitError) throw cause
      throw new OrbitError('Could not retrieve saved output.', 'SPILL_READ_FAILED', { cause })
    }
  }

  private async page(locator: string, offset: number, signal?: AbortSignal) {
    const file = await this.bucket.find({
      'metadata.owner': this.owner, 'metadata.kind': 'spill', filename: locator,
    }).limit(1).next()
    if (!file) throw new OrbitError('Saved output is unavailable.', 'SPILL_NOT_FOUND')
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > file.length) throw new ToolArgsError(['Invalid byte offset.'])
    if (offset === file.length) return 'End of saved output.'
    const end = Math.min(file.length, offset + this.pageBytes)
    const stream = this.bucket.openDownloadStream(file._id, { start: offset, end })
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    let content = ''
    try {
      for await (const chunk of stream as AsyncIterable<Buffer>) {
        signal?.throwIfAborted()
        content += decoder.decode(chunk, { stream: true })
      }
      if (end === file.length) content += decoder.decode()
    } catch (error) {
      if (error instanceof TypeError) throw new ToolArgsError(['Use a byte offset from the previous page.'])
      throw error
    } finally {
      if (!stream.readableEnded) await stream.abort()
    }
    const next = offset + Buffer.byteLength(content)
    const status = next === file.length ? 'End of saved output.' : `Next byte offset: ${next}`
    return `${status}\n${content}`
  }
}
