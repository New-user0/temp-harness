/** Content-addressed, owner-scoped GridFS storage and in-memory image projection. @module */
import { createHash, randomUUID } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import type { Context } from '@orbit/cordis'
import {
  AttachmentId, AttachmentError, AttachmentStore, isAttachmentError,
  type FileAttachmentRef, type ImageAttachmentRef, type ImageRequestTarget,
  type SaveFileAttachment, type SaveFileStreamAttachment, type SaveImageAttachment,
} from '@orbit/attachment'
import {
  CompressionLimiter, fileLeafName, prepareImageFile, readRequestImageFile, resolveImageSettings,
} from '@orbit/attachment-local/storage'
import { MongoServerError, type GridFSBucket } from 'mongodb'
import type { Config } from './index.ts'

function corrupt() {
  return new AttachmentError('Attachment content does not match its reference.', 'ATTACHMENT_CORRUPT')
}

/** GridFS never exposes an attachment as a host path. */
export class MongoAttachments extends AttachmentStore {
  readonly imageLimits
  private readonly policy
  private readonly resize
  private readonly compression: CompressionLimiter
  private readonly bucket: GridFSBucket
  private readonly owner: string

  constructor(ctx: Context, bucket: GridFSBucket, config: Config) {
    super(ctx)
    this.owner = ctx.orbitMongo.owner
    this.bucket = bucket
    const settings = resolveImageSettings(config)
    this.imageLimits = settings.imageLimits
    this.policy = settings.normalizationPolicy
    this.compression = new CompressionLimiter(config.imageCompressionConcurrency)
    this.resize = { minShrinkFactor: config.requestImageMinShrinkFactor, byteHeadroom: config.requestImageByteHeadroom }
  }

  private prepare(input: SaveImageAttachment) {
    return this.compression.run(() => prepareImageFile(input, this.imageLimits, this.policy))
  }

  async validateImage(input: SaveImageAttachment): Promise<void> {
    await this.prepare(input)
  }

  async saveImage(input: SaveImageAttachment) {
    const { ref, data } = await this.prepare(input)
    await this.publish([data], ref)
    return ref
  }

  async readImage(ref: ImageAttachmentRef, signal?: AbortSignal) {
    const parts: Buffer[] = []
    for await (const part of this.read(ref, signal)) parts.push(part)
    return { ref, data: Buffer.concat(parts) }
  }

  override async readImageRequest(ref: ImageAttachmentRef, target: ImageRequestTarget, signal?: AbortSignal) {
    return this.compression.run(async () =>
      readRequestImageFile(undefined, await this.readImage(ref, signal), target, this.resize, signal))
  }

  override async saveFile(input: SaveFileAttachment) {
    return { ...await this.publish([input.data]), name: fileLeafName(input.name) }
  }

  override async saveFileStream(input: SaveFileStreamAttachment) {
    const stored = await this.publish(input.data, undefined, input.signal)
    return { ...stored, name: fileLeafName(input.name) }
  }

  override readFileStream(ref: FileAttachmentRef, signal?: AbortSignal) {
    return this.read(ref, signal)
  }

  private async publish(data: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, image?: ImageAttachmentRef, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const metadata = image
      ? { kind: 'image', width: image.width, height: image.height, mediaType: image.mediaType }
      : { kind: 'file' }
    const upload = this.bucket.openUploadStream(randomUUID(), { metadata: { owner: this.owner, ...metadata } })
    const hash = createHash('sha256')
    let bytes = 0
    async function* measure() {
      for await (const chunk of data) {
        signal?.throwIfAborted()
        hash.update(chunk)
        bytes += chunk.byteLength
        yield chunk
      }
    }
    try {
      await pipeline(measure(), upload, { signal })
      const attachmentId = AttachmentId('sha256:' + hash.digest('hex'))
      if (image && attachmentId !== image.attachmentId) throw corrupt()
      const files = this.ctx.orbitMongo.db.collection('orbit_blobs.files')
      try {
        const result = await files.updateOne({ _id: upload.id, 'metadata.owner': this.owner }, {
          $set: { 'metadata.attachmentId': attachmentId },
        })
        if (!result.matchedCount) throw corrupt()
      } catch (error) {
        // Publication races with another upload of the same bytes under this owner.
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error
        await this.bucket.delete(upload.id)
      }
      return { attachmentId, bytes }
    } catch (cause) {
      if (!upload.writableEnded) await upload.abort()
      signal?.throwIfAborted()
      if (isAttachmentError(cause)) throw cause
      throw new AttachmentError('Could not save the attachment.', 'ATTACHMENT_WRITE_FAILED', { cause })
    }
  }

  private async *read(ref: FileAttachmentRef | ImageAttachmentRef, signal?: AbortSignal) {
    signal?.throwIfAborted()
    const image = 'mediaType' in ref
    if (typeof ref.attachmentId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(ref.attachmentId)
      || (!image && ref.name !== fileLeafName(ref.name))) {
      throw new AttachmentError('Invalid attachment reference.', 'INVALID_ATTACHMENT_REF')
    }
    try {
      const file = await this.bucket.find({
        'metadata.owner': this.owner, 'metadata.kind': image ? 'image' : 'file',
        'metadata.attachmentId': ref.attachmentId,
      }).limit(1).next()
      if (!file) throw new AttachmentError('Attachment is unavailable.', 'ATTACHMENT_NOT_FOUND')
      if (file.length !== ref.bytes || (image && (file.metadata?.width !== ref.width
        || file.metadata.height !== ref.height || file.metadata.mediaType !== ref.mediaType))) throw corrupt()
      const stream = this.bucket.openDownloadStream(file._id)
      const hash = createHash('sha256')
      let bytes = 0
      try {
        for await (const part of stream as AsyncIterable<Buffer>) {
          signal?.throwIfAborted()
          hash.update(part)
          bytes += part.length
          yield part
        }
      } finally {
        if (!stream.readableEnded) await stream.abort()
      }
      if (bytes !== ref.bytes || 'sha256:' + hash.digest('hex') !== ref.attachmentId) throw corrupt()
    } catch (cause) {
      signal?.throwIfAborted()
      if (isAttachmentError(cause)) throw cause
      throw new AttachmentError('Could not read the attachment.', 'ATTACHMENT_READ_FAILED', { cause })
    }
  }
}
