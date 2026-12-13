/**
 * Decoder for QQ official-bot merged-forward dumps (`[Chat history]\n=== Message 1 ===\n…`).
 *
 * The QQ official bot flattens a merged forward into plain text (with inline `[AttachmentN] Type:… URL:…` lines and
 * indented `--- Entry K ---` child blocks for quotes and nested forwards). Parsing that text back into a native Satori
 * `<forward>` element lets downstream consumers preview the bundle, read the structured transcript, and address every
 * embedded image, video, audio or file through the standard media vocabulary.
 *
 * @module @orbit/cordis-plugin-im-adapter-qq/forward
 */

import { h, type Element } from '@orbit/satori-element'

/** Deepest indentation a nested forward adds, matching `adapter-lark`'s `FORWARD_INDENT_LIMIT`. */
export const FORWARD_INDENT_LIMIT = 3

/** One attachment extracted from a `[AttachmentN]` line inside a merged-forward dump. */
export interface ForwardAttachment {
  kind: 'image' | 'video' | 'audio' | 'file'
  /** Download URL (`http:` / `https:`), omitted when the platform left it out. */
  url?: string
  name?: string
  width?: number
  height?: number
  size?: number
}

/** One message entry inside a parsed merged-forward dump. */
export interface ForwardEntry {
  sender?: string
  text: string[]
  attachments: ForwardAttachment[]
  /** Quoted messages attached under `[Related messages]` (`--- Entry K ---`). */
  quotes: ForwardEntry[]
  /** Nested merged-forward bundle when this entry itself carries one. */
  nested?: { title?: string; entries: ForwardEntry[] }
}

/** Result of {@link parseForwardDump}. */
export interface ParsedForward {
  title?: string
  entries: ForwardEntry[]
}

/** Options for {@link parseForwardDump}. */
export interface ParseForwardOptions {
  /** Accept a dump that opens directly with `=== Message 1 ===` without a `[Title]` header line. */
  allowTitleless?: boolean
}

/** Leading mention tokens before a merged-forward dump in `GROUP_MESSAGE_CREATE`. */
const LEADING_PREFIX = /^((?:\s|<@!?[^>\s]+>|<qqbot-at-user\b[^>]*>|<qqbot-at-everyone\b[^>]*>)*)/

// QQ wire markers retain their exact Unicode code points. The English examples describe their meanings.
/** Top-level entry marker: `=== Message 1 ===` (with optional trailing text). */
const FIRST_ENTRY = '=== \u6d88\u606f 1 ==='
const TOP_ENTRY = /^=== \u6d88\u606f \d+ ===(?:\s+(.*))?$/

/** Indented child entry marker: `--- Entry 1 ---` (with optional trailing text). */
const CHILD_ENTRY = /^--- \u7b2c\d+\u6761 ---(?:\s+(.*))?$/

/** `[Title]` header line opening a top-level merged-forward dump. */
const HEADER_TITLE = /^\[([^\]]+)\]$/

/** Placeholder body naming a nested merged-forward bundle (`[Nested chat history]`). */
const NESTED_PLACEHOLDER = /^\[(.+(?:\u804a\u5929\u8bb0\u5f55|\u5408\u5e76\u8f6c\u53d1))\]$/

/** QQ wire placeholder for an inline attachment that has a corresponding `[AttachmentN]` line. */
const ATTACHMENT_TAG = /<attachmentType=[^>]*>/g

/** QQ wire placeholder for an empty animated-sticker face (`{"text":""}`) paired with a `[AttachmentN]` GIF/image. */
const EMPTY_FACE_TAG = /<faceType=6,[^>]*\bext="eyJ0ZXh0IjoiIn0="[^>]*>/g

/** Field markers emitted by QQ's merged-forward renderer. */
const SENDER_LINE = /^\[\u53d1\u9001\u8005\]\s*(.*)$/
const BODY_LINE = /^\[\u6d88\u606f\u5185\u5bb9\]\s*(.*)$/
const TYPE_LINE = /^\[\u6d88\u606f\u7c7b\u578b\]\s*(.*)$/
const RELATED_LINE = /^\[\u5173\u8054\u6d88\u606f\]\s*$/
const CARD_LINE = /^\[\u5361\u7247\u6d88\u606f\]\s*(.*)$/
const ATTACHMENT_LINE = /^\[\u9644\u4ef6\d+\]\s*(.*)$/

/** Field extractors inside one `[AttachmentN]` line. */
const ATT_TYPE = /\u7c7b\u578b:(\S+)/
const ATT_NAME = /\u6587\u4ef6\u540d:(.+?)(?=\s+(?:\u5c3a\u5bf8:|\u5927\u5c0f:|URL:)|$)/
const ATT_DIMS = /\u5c3a\u5bf8:(\d+)x(\d+)/
const ATT_SIZE = /\u5927\u5c0f:([\d.]+)\s*(GB|MB|KB|B)\b/i
const ATT_URL = /URL:(https?:\/\/\S+)/i

const SIZE_UNIT: Readonly<Record<string, number>> = {
  B: 1,
  KB: 1024,
  MB: 1024 * 1024,
  GB: 1024 * 1024 * 1024,
}

/**
 * Split optional leading mentions/whitespace from a top-level QQ merged-forward dump.
 *
 * @param source - raw `payload.content`.
 * @returns the leading prefix and parsed forward, or `undefined` when `source` is not a merged-forward dump.
 */
export function splitForwardContent(source: string): { prefix: string; forward: ParsedForward } | undefined {
  if (!source.includes(FIRST_ENTRY)) return undefined
  const prefix = LEADING_PREFIX.exec(source)?.[1] ?? ''
  const rest = source.slice(prefix.length)
  const forward = parseForwardDump(rest)
  if (!forward) return undefined
  return { prefix, forward }
}

/**
 * Parse a QQ merged-forward text dump into structured entries and attachments.
 *
 * Requires a `[title]` line followed by `=== Message 1 ===` and at least one QQ field marker (`[Body]`, `[Sender]`,
 * `[AttachmentN]`, `[Message type]`, `[Related messages]`, `[Card]`), unless `allowTitleless` is set (for `message_type: 102`
 * elements that omit the title line).
 *
 * @param text - raw merged-forward dump text.
 * @param options - parser options.
 * @returns the parsed forward bundle, or `undefined` when `text` does not match the dump format.
 */
export function parseForwardDump(text: string, options: ParseForwardOptions = {}): ParsedForward | undefined {
  if (!text.includes(FIRST_ENTRY)) return undefined
  const lines = text.replace(/\r\n?/g, '\n').split('\n')

  let start = 0
  while (start < lines.length && !lines[start]!.trim()) start += 1
  if (start >= lines.length) return undefined

  let title: string | undefined
  const first = lines[start]!.trim()
  const headerMatch = HEADER_TITLE.exec(first)
  if (headerMatch) {
    title = headerMatch[1]!.trim()
    start += 1
    while (start < lines.length && !lines[start]!.trim()) start += 1
    if (start >= lines.length || !TOP_ENTRY.test(lines[start]!.trim())) return undefined
  } else if (!options.allowTitleless || !TOP_ENTRY.test(first)) {
    return undefined
  }

  const entries: ForwardEntry[] = []
  const byLevel: ForwardEntry[] = []
  const bundles = new WeakSet<ForwardEntry>()
  const nestedTitles = new WeakMap<ForwardEntry, string>()
  let current: ForwardEntry | undefined
  let seenMarker = false

  const pushText = (entry: ForwardEntry, raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) return
    const placeholder = NESTED_PLACEHOLDER.exec(trimmed)
    if (placeholder) {
      bundles.add(entry)
      nestedTitles.set(entry, placeholder[1]!)
      return
    }
    entry.text.push(trimmed)
  }

  for (const rawLine of lines.slice(start)) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue

    const topMatch = TOP_ENTRY.exec(trimmed)
    if (topMatch) {
      current = createEntry()
      entries.push(current)
      byLevel.length = 0
      byLevel[0] = current
      if (topMatch[1]) pushText(current, topMatch[1])
      continue
    }

    const childMatch = CHILD_ENTRY.exec(trimmed)
    if (childMatch) {
      const indent = rawLine.length - rawLine.trimStart().length
      const level = Math.floor(indent / 4) + 1
      const parent = byLevel[level - 1]
      const child = createEntry()
      if (parent && bundles.has(parent)) {
        const nested = parent.nested ?? { entries: [] }
        if (!nested.title) {
          const hint = nestedTitles.get(parent)
          if (hint) nested.title = hint
        }
        nested.entries.push(child)
        parent.nested = nested
      } else if (parent) {
        parent.quotes.push(child)
      } else {
        entries.push(child)
        byLevel.length = 0
        byLevel[0] = child
      }
      byLevel[level] = child
      byLevel.length = level + 1
      current = child
      if (childMatch[1]) pushText(current, childMatch[1])
      continue
    }

    if (!current) continue

    const senderMatch = SENDER_LINE.exec(trimmed)
    if (senderMatch) {
      seenMarker = true
      const name = senderMatch[1]!.trim()
      if (name) current.sender = name
      continue
    }

    const bodyMatch = BODY_LINE.exec(trimmed)
    if (bodyMatch) {
      seenMarker = true
      pushText(current, bodyMatch[1]!)
      continue
    }

    const typeMatch = TYPE_LINE.exec(trimmed)
    if (typeMatch) {
      seenMarker = true
      if (typeMatch[1]!.includes('\u5408\u5e76\u8f6c\u53d1')) bundles.add(current)
      continue
    }

    if (RELATED_LINE.test(trimmed)) {
      seenMarker = true
      continue
    }

    const cardMatch = CARD_LINE.exec(trimmed)
    if (cardMatch) {
      seenMarker = true
      if (current.text.length === 0 && cardMatch[1]!.trim()) {
        current.text.push(`[Card] ${cardMatch[1]!.trim()}`)
      }
      continue
    }

    const attachmentMatch = ATTACHMENT_LINE.exec(trimmed)
    if (attachmentMatch) {
      seenMarker = true
      const parsed = parseForwardAttachment(attachmentMatch[1]!)
      if (parsed) current.attachments.push(parsed)
      continue
    }

    current.text.push(trimmed)
  }

  if (!entries.length || !seenMarker) return undefined
  cleanEntries(entries, nestedTitles)
  return title ? { title, entries } : { entries }
}

/**
 * Parse one `[AttachmentN]` field list (`Type:Image Filename:… Dimensions:WxH Size:… URL:https://…`).
 *
 * @param fields - text after `[AttachmentN] `.
 * @returns the parsed attachment, or `undefined` when no type is present.
 */
export function parseForwardAttachment(fields: string): ForwardAttachment | undefined {
  const rawType = ATT_TYPE.exec(fields)?.[1]
  if (!rawType) return undefined
  const lower = rawType.toLowerCase()
  const kind: ForwardAttachment['kind'] = lower.includes('\u89c6\u9891') || lower.includes('video')
    ? 'video'
    : lower.includes('\u8bed\u97f3') || lower.includes('\u97f3\u9891') || lower.includes('audio') || lower.includes('voice')
      ? 'audio'
      : lower.includes('\u6587\u4ef6') || lower.includes('file')
        ? 'file'
        : lower.includes('\u56fe\u7247') || lower.includes('\u52a8\u56fe') || lower.includes('image') || lower.includes('gif')
          ? 'image'
          : 'file'
  const attachment: ForwardAttachment = { kind }
  const name = ATT_NAME.exec(fields)?.[1]?.trim()
  if (name) attachment.name = name
  const dims = ATT_DIMS.exec(fields)
  if (dims) {
    const width = Number(dims[1])
    const height = Number(dims[2])
    if (Number.isFinite(width) && width > 0) attachment.width = width
    if (Number.isFinite(height) && height > 0) attachment.height = height
  }
  const sizeMatch = ATT_SIZE.exec(fields)
  if (sizeMatch) {
    const amount = Number(sizeMatch[1])
    const scale = SIZE_UNIT[sizeMatch[2]!.toUpperCase()]
    if (Number.isFinite(amount) && amount >= 0 && scale !== undefined) {
      attachment.size = Math.round(amount * scale)
    }
  }
  const url = ATT_URL.exec(fields)?.[1]
  if (url) attachment.url = url
  return attachment
}

/**
 * Build the phrasing children of a parsed QQ dump (`text`, `<at>`, `<br>`, `<img>`, `<video>`, `<audio>`, `<file>`).
 *
 * Follows the same phrasing layout as `adapter-lark`: entries separated by `<br>`, indented up to
 * {@link FORWARD_INDENT_LIMIT}, each carrying `sender: `, quoted context, inline text/mentions, media elements, and
 * nested merged-forward entries.
 *
 * @param forward - parsed merged-forward or reply-chain dump.
 * @param inline - inline text tokenizer (turns `<@…>` mentions into `<at>` elements).
 * @returns phrasing elements ready to place inside `<forward>` or `<message>`.
 */
export function buildForwardChildren(
  forward: ParsedForward,
  inline: (source: string) => Element[],
): Element[] {
  const children: Element[] = []

  const appendBreak = () => {
    if (children.length > 0) children.push(h('br'))
  }

  const appendAttachment = (attachment: ForwardAttachment, needSpace: boolean): boolean => {
    if (needSpace) children.push(h.text(' '))
    children.push(attachmentElement(attachment))
    return true
  }

  const appendQuote = (quote: ForwardEntry, depth: number) => {
    children.push(h.text('[Reply'))
    if (quote.sender) {
      children.push(h.text(` ${quote.sender}:`))
    }
    if (depth < FORWARD_INDENT_LIMIT) {
      for (const inner of quote.quotes) {
        children.push(h.text(' '))
        appendQuote(inner, depth + 1)
      }
    }
    if (quote.text.length > 0) {
      children.push(h.text(' '))
      quote.text.forEach((line, index) => {
        if (index > 0) children.push(h.text(' '))
        children.push(...inline(line))
      })
    }
    if (quote.nested) {
      const label = quote.nested.title ? `[Forwarded messages: ${quote.nested.title}]` : '[Forwarded messages]'
      children.push(h.text(` ${label}`))
    }
    children.push(h.text(']'))
    for (const attachment of quote.attachments) {
      appendAttachment(attachment, true)
    }
    if (quote.nested && depth < FORWARD_INDENT_LIMIT) {
      appendEntries(quote.nested.entries, depth + 1)
    }
  }

  const appendEntries = (entries: readonly ForwardEntry[], depth: number) => {
    const indent = '  '.repeat(Math.min(depth, FORWARD_INDENT_LIMIT))
    for (const entry of entries) {
      appendBreak()
      const prefix = entry.sender ? `${indent}${entry.sender}: ` : indent
      if (prefix) children.push(h.text(prefix))

      let wrote = false
      for (const quote of entry.quotes) {
        if (wrote) children.push(h.text(' '))
        appendQuote(quote, depth)
        wrote = true
      }

      if (entry.text.length > 0) {
        if (wrote) children.push(h.text(' '))
        entry.text.forEach((line, index) => {
          if (index > 0) {
            children.push(h('br'))
            if (indent) children.push(h.text(indent))
          }
          children.push(...inline(line))
        })
        wrote = true
      }

      for (const attachment of entry.attachments) {
        appendAttachment(attachment, wrote)
        wrote = true
      }

      if (entry.nested) {
        if (wrote) children.push(h.text(' '))
        const label = entry.nested.title ? `[Forwarded messages: ${entry.nested.title}]` : '[Forwarded messages]'
        children.push(h.text(label))
        appendEntries(entry.nested.entries, depth + 1)
      }
    }
  }

  if (forward.title) {
    children.push(h.text(`[${forward.title}]`))
  }
  appendEntries(forward.entries, 0)
  return children
}

/**
 * Build a native Satori `<forward id>` element carrying phrasing lines and media elements.
 *
 * @param id - forward identifier (`msg_idx` or message id; required by Satori `<forward>`).
 * @param forward - parsed merged-forward bundle.
 * @param inline - inline text tokenizer (turns `<@…>` mentions into `<at>` elements).
 * @returns the `<forward>` element.
 */
export function buildForwardElement(
  id: string,
  forward: ParsedForward,
  inline: (source: string) => Element[],
): Element<'forward'> {
  return h('forward', { id }, ...buildForwardChildren(forward, inline))
}

function createEntry(): ForwardEntry {
  return { text: [], attachments: [], quotes: [] }
}

/** Strip wire placeholders paired with real attachments, and restore bare nested-title stubs. */
function cleanEntries(entries: ForwardEntry[], nestedTitles: WeakMap<ForwardEntry, string>): void {
  for (const entry of entries) {
    if (entry.attachments.length > 0) {
      entry.text = entry.text
        .map(line => line.replace(ATTACHMENT_TAG, '').replace(EMPTY_FACE_TAG, '').trim())
        .filter(Boolean)
    }
    if (!entry.nested) {
      const hint = nestedTitles.get(entry)
      if (hint && entry.text.length === 0 && entry.attachments.length === 0) {
        entry.text.push(`[${hint}]`)
      }
    } else {
      cleanEntries(entry.nested.entries, nestedTitles)
    }
    if (entry.quotes.length > 0) {
      cleanEntries(entry.quotes, nestedTitles)
    }
  }
}

/** Convert one parsed attachment to its Satori media element, falling back to text when QQ omitted the URL. */
function attachmentElement(attachment: ForwardAttachment): Element {
  if (!attachment.url) {
    return h.text(attachment.name ? `[${attachment.kind}: ${attachment.name}]` : `[${attachment.kind}]`)
  }
  if (attachment.kind === 'image') {
    const img = h('img', { src: attachment.url })
    if (attachment.name) img.attrs.alt = attachment.name
    if (attachment.width !== undefined) img.attrs.width = attachment.width
    if (attachment.height !== undefined) img.attrs.height = attachment.height
    return img
  }
  if (attachment.kind === 'video') {
    const video = h('video', { src: attachment.url })
    if (attachment.name) video.attrs.name = attachment.name
    return video
  }
  if (attachment.kind === 'audio') {
    const audio = h('audio', { src: attachment.url })
    if (attachment.name) audio.attrs.name = attachment.name
    return audio
  }
  const file = h('file', { src: attachment.url })
  if (attachment.name) file.attrs.name = attachment.name
  if (attachment.size !== undefined) file.attrs.size = attachment.size
  return file
}
