/** Reusable file and image operations for attachment stores. @module @orbit/attachment-local/storage */
import z from '@orbit/schemastery'
import {
  DEFAULT_MAX_IMAGE_BYTES, DEFAULT_MAX_IMAGES_PER_MESSAGE, DEFAULT_MAX_MESSAGE_IMAGE_BYTES,
  DEFAULT_MAX_IMAGE_PIXELS, DEFAULT_MAX_IMAGE_DIMENSION, DEFAULT_NORMALIZED_IMAGE_MAX_PIXELS,
  DEFAULT_NORMALIZED_IMAGE_MAX_DIMENSION, DEFAULT_NORMALIZED_IMAGE_MAX_BYTES,
  DEFAULT_IMAGE_COMPRESSION_CONCURRENCY, MAX_IMAGE_COMPRESSION_CONCURRENCY,
  DEFAULT_REQUEST_IMAGE_MIN_SHRINK_FACTOR, DEFAULT_REQUEST_IMAGE_BYTE_HEADROOM,
} from './image-settings.ts'

export { CompressionLimiter } from './compression-limiter.ts'
export { fileLeafName } from './file-store.ts'
export { resolveImageSettings } from './image-settings.ts'
export type { ImageConfig } from './image-settings.ts'
export { readRequestImageFile } from './request-image.ts'
export { prepareImageFile } from './store.ts'

/** Admission, normalization and request limits shared by image storage providers. */
export const imageConfigFields = {
  maxImageBytes: z.number().step(1).min(1).default(DEFAULT_MAX_IMAGE_BYTES),
  maxImagesPerMessage: z.number().step(1).min(1).default(DEFAULT_MAX_IMAGES_PER_MESSAGE),
  maxMessageImageBytes: z.number().step(1).min(1).default(DEFAULT_MAX_MESSAGE_IMAGE_BYTES),
  maxImagePixels: z.number().step(1).min(1).default(DEFAULT_MAX_IMAGE_PIXELS),
  maxImageDimension: z.number().step(1).min(1).default(DEFAULT_MAX_IMAGE_DIMENSION),
  normalizedImageMaxPixels: z.number().step(1).min(1).default(DEFAULT_NORMALIZED_IMAGE_MAX_PIXELS),
  normalizedImageMaxDimension: z.number().step(1).min(1).default(DEFAULT_NORMALIZED_IMAGE_MAX_DIMENSION),
  normalizedImageMaxBytes: z.number().step(1).min(1).default(DEFAULT_NORMALIZED_IMAGE_MAX_BYTES),
  requestImageMinShrinkFactor: z.number().min(1 + Number.EPSILON).max(Number.MAX_VALUE).default(DEFAULT_REQUEST_IMAGE_MIN_SHRINK_FACTOR),
  requestImageByteHeadroom: z.number().min(Number.MIN_VALUE).max(1).default(DEFAULT_REQUEST_IMAGE_BYTE_HEADROOM),
  imageCompressionConcurrency: z.number().step(1).min(1).max(MAX_IMAGE_COMPRESSION_CONCURRENCY)
    .default(DEFAULT_IMAGE_COMPRESSION_CONCURRENCY),
}
