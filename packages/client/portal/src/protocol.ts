/** Runtime validation for portal WebSocket responses. */
import { z } from 'zod'

const id = z.string().min(1).brand<'PortalSessionId'>()
const evidence = z.array(z.object({
  url: z.string(),
  title: z.string(),
  source: z.string(),
  updatedAt: z.string().optional(),
}))
const message = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  evidence: evidence.optional(),
})
const sessions = z.array(z.object({ id, createdAt: z.number(), title: z.string().optional() }))
const text = z.string()
const response = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), user: z.string().min(1) }),
  z.object({ type: z.literal('sessions'), items: sessions }),
  z.object({ type: z.literal('history'), id, messages: z.array(message) }),
  z.object({ type: z.literal('start'), id }),
  z.object({ type: z.literal('delta'), text }),
  z.object({ type: z.literal('progress'), text }),
  z.object({ type: z.literal('evidence'), items: evidence }),
  z.object({ type: z.literal('done'), id, text }),
  z.object({ type: z.literal('error'), code: z.string() }),
])

/** Session identifier returned by the current connection. */
export type SessionId = z.infer<typeof id>
/** Server-owned conversation list. */
export type Sessions = z.infer<typeof sessions>
/** One user question or assistant answer with its sources. */
export type Message = z.infer<typeof message>

/**
 * Decode a text frame without exposing untrusted diagnostics.
 * @param data - WebSocket payload.
 * @returns The validated frame, or undefined on protocol failure.
 */
export function decode(data: unknown) {
  if (typeof data !== 'string') return
  let value: unknown
  try {
    value = JSON.parse(data)
  } catch (error) {
    if (error instanceof SyntaxError) return
    throw error
  }
  return response.safeParse(value).data
}

/**
 * Reject links to files, scripts and insecure destinations.
 * @param raw - Absolute link from a source.
 * @returns A normalized HTTPS link without embedded credentials, if safe.
 */
export function sourceLink(raw: string): string | undefined {
  const url = URL.parse(raw)
  if (url?.protocol === 'https:' && !url.username && !url.password) return url.href
}
