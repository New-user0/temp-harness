/** Read-only correspondence between the imported persistence archive and current canonical fingerprints. */

import { createHash } from 'node:crypto'
import pins from './persistence-archive-integrity.json' with { type: 'json' }
import { canonicalizeSchema, schemaDigest, SCHEMA_NODE_KEY_LENGTH } from './persistence-schema-model.ts'
import type { CanonicalSchema, SchemaNode } from './persistence-schema-model.ts'

const snapshots = new Map(Object.entries(pins.snapshots))
const records = new Map(Object.entries(pins.records))

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

/**
 * Resolve stored identifiers only for exact imported files whose entire node mapping verifies.
 * @param text - snapshot bytes decoded as UTF-8 with LF line endings.
 * @param graph - parsed nodes in file order.
 * @param keys - recorded node keys in file order.
 * @returns a snapshot-local digest function, or the standard fingerprint for any other input.
 */
export function snapshotFingerprint(
  text: string, graph: readonly SchemaNode[], keys: readonly string[],
): (schema: CanonicalSchema) => string {
  const expected = snapshots.get(sha256(text))
  if (expected === undefined) return schemaDigest
  const pairs = keys.map((key, index) => [key, schemaDigest(canonicalizeSchema(graph, index))] as const)
  if (sha256(JSON.stringify(pairs)) !== expected) throw new Error('historical persistence node mapping changed')
  const inventory = JSON.parse(text) as { roots: { digest: string }[]; types: { digest: string }[] }
  const named = new Map([...inventory.roots, ...inventory.types].map(({ digest }) =>
    [digest.slice(0, SCHEMA_NODE_KEY_LENGTH), digest]))
  const labels = new Map(pairs.map(([key, digest]) => [digest, named.get(key) ?? key]))
  if (labels.size !== keys.length) throw new Error('historical persistence node collision')
  return (schema) => {
    const label = labels.get(schemaDigest(schema))
    if (label === undefined) throw new Error('historical persistence schema is outside the verified snapshot')
    return label
  }
}

/**
 * Resolve the equivalent current record hash only for the immutable imported checkpoint.
 * @param checkpoint - UTF-8 checkpoint with LF line endings.
 * @param recorded - accepted acknowledgement digest from the checkpoint.
 * @returns semantic digest to verify against the acknowledgement and its parsed schemas.
 */
export function acceptedRecordFingerprint(checkpoint: string, recorded: string): string {
  if (sha256(checkpoint) !== pins.finalized) return recorded
  const expected = records.get(recorded)
  if (expected === undefined) throw new Error('unrecognized imported persistence acknowledgement')
  return expected
}
