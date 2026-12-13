/** GridFS-backed images, streamed files and paged tool output. @module */
import type { Context } from '@orbit/cordis'
import type {} from '@orbit/session-persistence-mongo'
import { imageConfigFields } from '@orbit/attachment-local/storage'
import z from '@orbit/schemastery'
import { GridFSBucket } from 'mongodb'
import { MongoAttachments } from './attachments.ts'
import { MongoSpills } from './spills.ts'

/** Cordis plugin label. */
export const name = 'blob-mongo'

/** The host fixes the authenticated owner before loading this plugin. */
export const inject = ['orbitMongo', 'tools']

/** Reuse image admission policy and bound each spill read in bytes. */
export const Config = z.object({
  ...imageConfigFields,
  spillPageBytes: z.natural().min(4).max(1048576).default(8192),
})

/** Resolved image and spill settings. */
export type Config = ReturnType<typeof Config>

/**
 * Mount both stores and the read_spill tool on the host's MongoDB connection.
 * @param ctx - Verified user runtime.
 * @param config - Image limits and spill page size.
 * @returns Resolves after creating the owner-scoped lookup indexes.
 */
export async function apply(ctx: Context, config: Config): Promise<void> {
  const { db } = ctx.orbitMongo
  const bucketName = 'orbit_blobs'
  const bucket = new GridFSBucket(db, { bucketName })
  const files = db.collection(`${bucketName}.files`)
  await files.createIndex({ 'metadata.owner': 1, 'metadata.kind': 1, 'metadata.attachmentId': 1 }, {
    unique: true, partialFilterExpression: { 'metadata.attachmentId': { $exists: true } },
  }, {})
  await files.createIndex({ 'metadata.owner': 1, 'metadata.kind': 1, filename: 1 }, {}, {})
  new MongoAttachments(ctx, bucket, config)
  new MongoSpills(ctx, bucket, config.spillPageBytes)
}
