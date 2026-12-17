/** Positive projection for a server with operator-reviewed node and relationship metadata. */
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Invocation } from '@orbit/mcp-client'
import type { GraphPolicy } from './settings.ts'

const cursor = z.string().min(1).max(512)
const labels = z.array(z.string()).length(1)
const bag = z.record(z.string(), z.unknown())
const searchRow = z.object({
  labels, elementId: cursor, properties: bag.optional(), props: bag.optional(),
  matched_properties: z.array(z.string()).optional(),
})
const neighborRow = z.object({
  neighbor_labels: labels, neighbor_id: cursor, neighbor_props: bag,
  rel_type: z.string(), direction: z.enum(['outgoing', 'incoming']),
})

function unavailable(): never { throw new Error('Graph lookup unavailable') }

function project(fields: string[], data: Record<string, unknown>) {
  const pairs = []
  for (const field of fields) {
    if (!Object.hasOwn(data, field)) continue
    const value = data[field]
    if (typeof value === 'string') {
      // Only scalar metadata is eligible, even if a response includes nested records.
      if (!value.trim() || value.length > 512 || /@|\b\d{3}-\d{2}-\d{4}\b/.test(value)) continue
    } else if (typeof value !== 'boolean' && typeof value !== 'number') continue
    pairs.push([field, value])
  }
  return Object.fromEntries(pairs)
}

export class GraphReader {
  // A handle may cross calls within the same account worker. Never accept a raw graph ID.
  private readonly handles = new Map<string, { id: string; label: string }>()

  private remember(id: string, label: string) {
    const key = randomUUID()
    this.handles.set(key, { id, label })
    if (this.handles.size > 256) this.handles.delete(this.handles.keys().next().value!)
    return key
  }

  async read(policy: GraphPolicy, call: Invocation, fetch: (input: Invocation) => Promise<unknown>) {
    const limit = z.number().int().min(1).max(20)
    const rows: Record<string, unknown>[] = []
    if (call.tool === 'search') {
      const args = z.strictObject({
        search_term: z.string().trim().min(1).max(1024), label: z.string().optional(), limit,
      }).parse(call.args)
      if (args.label !== undefined && !Object.hasOwn(policy.fields, args.label)) unavailable()
      const results = await fetch({ tool: call.tool, args })
      if (typeof results === 'string' && /^No results found for:/i.test(results)) return []
      if (!Array.isArray(results)) unavailable()
      for (const raw of results.slice(0, args.limit)) {
        const parsed = searchRow.safeParse(raw)
        if (!parsed.success) continue
        const { labels, properties, props, elementId, matched_properties } = parsed.data
        const label = labels[0]!
        if (!Object.hasOwn(policy.fields, label) || (args.label !== undefined && label !== args.label)) continue
        const projected = project(policy.fields[label]!, properties ?? props ?? {})
        if (!Object.keys(projected).length) continue
        if (matched_properties?.length && !matched_properties.some(field => Object.hasOwn(projected, field))) continue
        rows.push({ labels, elementId: this.remember(elementId, label), properties: projected })
      }
    } else if (call.tool === 'get_neighbors') {
      const args = z.strictObject({ element_id: cursor, limit }).parse(call.args)
      const start = this.handles.get(args.element_id)
      if (!start) unavailable()
      const results = await fetch({ tool: call.tool, args: { ...args, element_id: start.id } })
      if (!Array.isArray(results)) unavailable()
      for (const raw of results.slice(0, args.limit)) {
        const parsed = neighborRow.safeParse(raw)
        if (!parsed.success) continue
        const { neighbor_labels, neighbor_props, neighbor_id, direction, rel_type } = parsed.data
        const label = neighbor_labels[0]!
        const [from, to] = direction === 'outgoing' ? [start.label, label] : [label, start.label]
        if (!policy.paths.some(([a, edge, b]) => a === from && edge === rel_type && b === to)) continue
        const properties = project(policy.fields[label]!, neighbor_props)
        if (!Object.keys(properties).length) continue
        rows.push({ direction, rel_type, labels: neighbor_labels, elementId: this.remember(neighbor_id, label), properties })
      }
    } else unavailable()
    return rows
  }
}
