/** Evidence ordering and comparison are local operations over freshly authorized search results. */
import { OrbitError } from '@orbit/llm'
import { z } from 'zod'
import type { Evidence, Source } from './sources.ts'

/** Stable citation identifiers exclude transport credentials and temporary query parameters. */
const webLink = z.url({ protocol: /^https$/, normalize: true }).max(2048).refine((value) => {
  const url = new URL(value)
  return !url.username && !url.password && !url.search && !url.hash
})

// Internal records never become clickable links in the portal.
export const link = z.union([webLink, z.string().regex(/^urn:orbit:[a-z0-9-]{1,32}:[0-9a-f]{64}$/)])

/** Time comparisons require an explicit UTC offset. */
export const timestamp = z.iso.datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)))

function terms(text: string) {
  return new Set(text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu))
}

/**
 * Prefer relevant passages and use update time to break ties. Different versions of one
 * link cannot corroborate each other. Retain the latest dated version before ranking.
 * @param query - the same search terms sent to the connector.
 * @param evidence - bounded, validated passages from a single connector.
 * @returns one passage per canonical URL, ordered by matching terms then recency.
 */
export function rank(query: string, evidence: Evidence[]): Evidence[] {
  const wanted = terms(query)
  const latest = new Map<string, { row: Evidence; time: number; overlap: number }>()
  for (const row of evidence) {
    const time = row.updatedAt ? Date.parse(row.updatedAt) : -Infinity
    const words = terms(`${row.title} ${row.excerpt}`)
    let overlap = 0
    for (const term of wanted) if (words.has(term)) overlap++
    const previous = latest.get(row.url)
    if (!previous || time > previous.time || (time === previous.time && overlap > previous.overlap)) {
      latest.set(row.url, { row, time, overlap })
    }
  }
  return [...latest.values()].sort((a, b) => b.overlap - a.overlap || b.time - a.time).map(item => item.row)
}

/** A model can identify a past citation but cannot supply evidence or an address to fetch. */
export interface Reference {
  source: Source
  url: string
  updatedAt?: string
}

/**
 * Reject invalid prior links or ambiguous timestamps before any searches start.
 * @param references - model-selected citations.
 * @param limit - maximum number of prior citations per call.
 * @returns canonical links for local matching.
 */
export function parseReferences(references: Reference[], limit: number): Reference[] {
  if (references.length > limit) throw new OrbitError('Too many citations to recheck', 'DOMAIN_QUERY_INVALID')
  return references.map((reference) => {
    const url = link.safeParse(reference.url)
    if (!url.success || (reference.updatedAt !== undefined && !timestamp.safeParse(reference.updatedAt).success)) {
      throw new OrbitError('Recheck a stable HTTPS link with an optional ISO timestamp', 'DOMAIN_QUERY_INVALID')
    }
    return { ...reference, url: url.data }
  })
}

/** Distinguish missing search results from undated or conflicting versions. */
export const comparisons = ['not-returned', 'undated', 'newer', 'older', 'same-time'] as const

/**
 * Compare a prior citation to an authorized result, never to a cached record or arbitrary URL.
 * @param prior - supplied reference from an earlier answer.
 * @param current - matching search result if one was returned.
 * @returns a timestamp comparison, independent of changes in content.
 */
export function compare(prior: Reference, current?: Evidence): typeof comparisons[number] {
  if (!current) return 'not-returned'
  if (!current.updatedAt || !prior.updatedAt) return 'undated'
  const delta = Date.parse(current.updatedAt) - Date.parse(prior.updatedAt)
  if (delta > 0) return 'newer'
  if (delta < 0) return 'older'
  return 'same-time'
}
