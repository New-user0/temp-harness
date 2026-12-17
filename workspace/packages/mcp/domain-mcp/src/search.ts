/** Normalize native MCP results without inventing web links or update times. */
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { passageSchema, type Passage } from '@orbit/domain-orchestrator/sources'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function boundedText(value: unknown, length = 8000) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, (key, item) =>
    /^(?:password|pwd|authorization|cookie|secret|access_token|refresh_token|api[_-]?key|connection_string)$/i.test(key)
      ? '[redacted]' : item)
  return (text ?? '').slice(0, length)
}

export function passages(source: string, tool: string, value: unknown, limit: number, legacy: boolean): Passage[] {
  if (legacy) return z.object({ items: z.array(passageSchema).max(limit) }).parse(value).items
  if (typeof value === 'string' && /^No results found for:/i.test(value)) return []
  const data = record(value)
  const results = Array.isArray(value) ? value :
    [data.items, data.pages, data.results, data.issues, data.documents, data.data].find(Array.isArray) ?? [value]
  return results.slice(0, limit).flatMap((item: unknown) => {
    if (item == null) return []
    const row = record(item)
    const props = record(row.properties ?? row.props)
    const fields = record(row.fields)
    const title = [row.title, row.name, row.full_name, row.summary, fields.summary, props.name, props.title, row.key, props.id]
      .find((v): v is string => typeof v === 'string' && v.trim().length > 0)
    const address = [row.html_url, row.url, row.page_url, row.webUrl, props.url].find((v): v is string =>
      typeof v === 'string' && v.startsWith('https://') && passageSchema.shape.url.safeParse(v).success)
    // A non-clickable internal reference lets the UI retain non-web evidence.
    // A graph cursor is valid only in one worker. Prefer the business identifier for rechecks.
    const id = source === 'neo4j' && Array.isArray(row.labels)
      ? [row.labels, props.id ?? row.elementId ?? props]
      : row.id ?? row.key ?? props.id ?? row.elementId ?? row.element_id ?? row._id ?? item
    const ref = createHash('sha256').update(JSON.stringify([source, tool, id])).digest('hex')
    const updatedAt = [row.updatedAt, row.updated_at, row.updated, row.lastModified, fields.updated, props.updatedAt]
      .find((v): v is string => typeof v === 'string' && passageSchema.shape.updatedAt.safeParse(v).success)
    const excerpt = boundedText(row.excerpt || row.text || row.raw_context || row.content || item, 8192).trim()
    if (!excerpt) return []
    return [{
      title: (title?.trim() || source + ' / ' + tool).slice(0, 512),
      url: address ?? 'urn:orbit:' + source + ':' + ref,
      excerpt, ...(updatedAt ? { updatedAt } : {}),
    }]
  })
}
