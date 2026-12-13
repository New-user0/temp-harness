/**
 * Decoding of QQ official-bot merged-forward dumps (`[Chat history]\n=== Message 1 ===\n…`) into native Satori
 * `<forward>` elements, including embedded media (`<img>`, `<video>`, `<audio>`, `<file>`), nested forwards,
 * quoted replies, `GROUP_MESSAGE_CREATE` leading mentions, `message_type: 102` elements, and quoted dumps.
 */
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@orbit/cordis'
import Http from '@orbit/cordis-plugin-http'
import { Satori, type Session } from '@orbit/cordis-plugin-im-core'
import { normalize, toText, type Element, type Tag } from '@orbit/satori-element'
import QQBot, {
  Config,
  FORWARD_INDENT_LIMIT,
  parseForwardAttachment,
  parseForwardDump,
  splitForwardContent,
  type GatewayDispatch,
  type QQConfig,
} from '@orbit/cordis-plugin-im-adapter-qq'

// Keep QQ field markers as wire code points and the message bodies in English.
const wire = {
  type: '\u7c7b\u578b',
  image: '\u56fe\u7247',
  filename: '\u6587\u4ef6\u540d',
  dimensions: '\u5c3a\u5bf8',
  size: '\u5927\u5c0f',
  gif: '\u52a8\u56fe',
  video: '\u89c6\u9891',
  audio: '\u8bed\u97f3',
  file: '\u6587\u4ef6',
  message: '\u6d88\u606f',
  body: '\u6d88\u606f\u5185\u5bb9',
  history: '\u804a\u5929\u8bb0\u5f55',
  sender: '\u53d1\u9001\u8005',
  attachment: '\u9644\u4ef6',
  related: '\u5173\u8054\u6d88\u606f',
  ordinal: '\u7b2c',
  suffix: '\u6761',
  messageType: '\u6d88\u606f\u7c7b\u578b',
  forwarded: '\u5408\u5e76\u8f6c\u53d1',
}

const SELF_ID = '3404886050704567073'
const SELF_UNION = '9210BCC6199FD6F694EF11F55C88DF78'
const GROUP_OPENID = 'B2C3D4E5F6A1B2C3D4E5F6A1B2C3D4E5'
const GROUP_MEMBER = 'A1B2C3D4E5F6A1B2C3D4E5F6A1B2C3D4'

const contexts: Context[] = []

afterEach(async () => {
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
})

async function mount() {
  const ctx = new Context()
  contexts.push(ctx)
  await ctx.plugin(Http)
  await ctx.plugin(Satori)
  ctx.on('http/fetch', () => {
    throw new Error('unexpected network request')
  })
  const config = Config({ appId: '102106848', secret: 'secret', transport: 'none' } as QQConfig)
  await ctx.plugin(QQBot, config)
  const bot = ctx.bots[0] as QQBot
  bot.selfId = SELF_ID
  bot.unionOpenid = SELF_UNION
  bot.user = { id: SELF_ID, name: 'Test bot', isBot: true }
  vi.spyOn(bot, 'acknowledgeInteraction').mockImplementation(async () => {})
  return { ctx, bot }
}

function collection(content: Element, tag: Tag): Element[] {
  const found: Element[] = []
  const walk = (node: Element) => {
    if (node.type === tag) found.push(node)
    for (const child of node.children) walk(child)
  }
  walk(content)
  return found
}

function attrs(element: Element | undefined): Record<string, unknown> {
  return (element?.attrs ?? {}) as Record<string, unknown>
}

function messageOf(sessions: Session[]) {
  expect(sessions).toHaveLength(1)
  expect(sessions[0]!.type).toBe('message')
  return sessions[0]!.message!
}

function groupMessageFrame(content: string, extra: Record<string, unknown> = {}): GatewayDispatch {
  return {
    op: 0,
    s: 10,
    t: 'GROUP_MESSAGE_CREATE',
    id: 'GROUP_MESSAGE_CREATE:fwd',
    d: {
      id: 'ROBOT1.0_forward_1',
      content,
      group_openid: GROUP_OPENID,
      author: { member_openid: GROUP_MEMBER, username: 'Alex', member_role: 'member' },
      timestamp: '2026-07-21T10:00:00+08:00',
      ...extra,
    },
  }
}

describe('QQ merged-forward parser', () => {
  it('parses attachment lines for images, GIFs, videos, audio, files and URL-less files', () => {
    expect(parseForwardAttachment(
      `${wire.type}:${wire.image} ${wire.filename}:photo.jpg ${wire.dimensions}:1080x1920 ${wire.size}:256.5KB URL:https://multimedia.nt.qq.com.cn/img?id=1`,
    )).toEqual({
      kind: 'image',
      name: 'photo.jpg',
      width: 1080,
      height: 1920,
      size: Math.round(256.5 * 1024),
      url: 'https://multimedia.nt.qq.com.cn/img?id=1',
    })

    expect(parseForwardAttachment(
      `${wire.type}:${wire.gif} ${wire.filename}:sticker.gif ${wire.dimensions}:122x130 ${wire.size}:313.2KB URL:https://multimedia.nt.qq.com.cn/gif?id=2`,
    )).toMatchObject({ kind: 'image', name: 'sticker.gif', width: 122, height: 130 })

    expect(parseForwardAttachment(
      `${wire.type}:${wire.video} ${wire.filename}:clip.mp4 ${wire.size}:12.5MB URL:https://multimedia.nt.qq.com.cn/vid?id=3`,
    )).toEqual({
      kind: 'video',
      name: 'clip.mp4',
      size: Math.round(12.5 * 1024 * 1024),
      url: 'https://multimedia.nt.qq.com.cn/vid?id=3',
    })

    expect(parseForwardAttachment(
      `${wire.type}:${wire.audio} ${wire.filename}:voice.wav ${wire.size}:42B URL:https://multimedia.nt.qq.com.cn/aud?id=4`,
    )).toEqual({
      kind: 'audio',
      name: 'voice.wav',
      size: 42,
      url: 'https://multimedia.nt.qq.com.cn/aud?id=4',
    })

    expect(parseForwardAttachment(`${wire.type}:${wire.file} ${wire.filename}:report final (v2).pdf ${wire.size}:2.0GB`)).toEqual({
      kind: 'file',
      name: 'report final (v2).pdf',
      size: 2 * 1024 * 1024 * 1024,
    })

    expect(parseForwardAttachment(`${wire.filename}:no-type.txt`)).toBeUndefined()
  })

  it('rejects plain text that lacks QQ forward structure or markers', () => {
    expect(parseForwardDump('Plain message')).toBeUndefined()
    expect(parseForwardDump(`=== ${wire.message} 1 ===\n[${wire.body}] No title`)).toBeUndefined()
    expect(parseForwardDump(`[Team ${wire.history}]\n=== ${wire.message} 1 ===\nPlain text without field markers`)).toBeUndefined()
    expect(splitForwardContent(`Prefixed text [Team ${wire.history}]\n=== ${wire.message} 1 ===\n[${wire.body}] Hello`)).toBeUndefined()
  })

  it('decodes a GROUP_MESSAGE_CREATE merged forward with media, multiline body, quotes and URL-less files', async () => {
    const { bot } = await mount()
    const dump = [
      `[Team ${wire.history}]`,
      `=== ${wire.message} 1 ===`,
      `[${wire.body}] <attachmentType="image/jpeg",attachmentIndex=0,description="eyJ0ZXh0IjoiW+WbvueJh10ifQ==">`,
      `[${wire.sender}] Alice`,
      `[${wire.attachment}1] ${wire.type}:${wire.image} ${wire.filename}:a.jpg ${wire.dimensions}:800x600 ${wire.size}:120KB URL:https://example.com/a.jpg`,
      '',
      `=== ${wire.message} 2 ===`,
      `[${wire.body}] First line`,
      'Second line',
      `[${wire.sender}] Bob`,
      `[${wire.related}]`,
      `--- ${wire.ordinal}1${wire.suffix} ---`,
      `    [${wire.body}] Original quote`,
      `    [${wire.sender}] Alice`,
      `    [${wire.messageType}] Quote`,
      '',
      `=== ${wire.message} 3 ===`,
      `[${wire.body}] <faceType=6,faceId="0",ext="eyJ0ZXh0IjoiIn0=">`,
      `[${wire.sender}] Carol`,
      `[${wire.attachment}1] ${wire.type}:${wire.gif} ${wire.filename}:dance.gif ${wire.dimensions}:120x120 ${wire.size}:80KB URL:https://example.com/dance.gif`,
      `[${wire.attachment}2] ${wire.type}:${wire.video} ${wire.filename}:demo.mp4 ${wire.size}:3.5MB URL:https://example.com/demo.mp4`,
      `[${wire.attachment}3] ${wire.type}:${wire.file} ${wire.filename}:archive.zip ${wire.size}:5MB URL:https://example.com/archive.zip`,
      `[${wire.attachment}4] ${wire.type}:${wire.file} ${wire.filename}:missing-url.bin ${wire.size}:1KB`,
      '',
      `=== ${wire.message} 4 ===`,
      `[${wire.body}] Mention <@${SELF_UNION}> is not a direct mention`,
      `[${wire.sender}] Dave`,
    ].join('\n')

    const message = messageOf(await bot.decodeDispatch(groupMessageFrame(dump, {
      message_scene: { ext: ['msg_idx=REFIDX_FWD_1=='] },
    })))

    // Mentions inside a forwarded transcript must not mark the outer message as addressing the bot.
    expect(message.mentions.self).toBe(false)

    const forwards = collection(message.content, 'forward')
    expect(forwards).toHaveLength(1)
    expect(attrs(forwards[0]).id).toBe('REFIDX_FWD_1==')

    const images = collection(forwards[0]!, 'img')
    expect(images.map(el => attrs(el))).toEqual([
      { src: 'https://example.com/a.jpg', alt: 'a.jpg', width: 800, height: 600 },
      { src: 'https://example.com/dance.gif', alt: 'dance.gif', width: 120, height: 120 },
    ])
    expect(attrs(collection(forwards[0]!, 'video')[0])).toEqual({
      src: 'https://example.com/demo.mp4',
      name: 'demo.mp4',
    })
    expect(attrs(collection(forwards[0]!, 'file')[0])).toEqual({
      src: 'https://example.com/archive.zip',
      name: 'archive.zip',
      size: 5 * 1024 * 1024,
    })

    const rendered = toText(message.content)
    expect(rendered).toContain(`[Team ${wire.history}]`)
    expect(rendered).toContain('Alice: [image: a.jpg]')
    expect(rendered).toContain('Bob: [Reply Alice: Original quote] First line\nSecond line')
    expect(rendered).toContain('[file: missing-url.bin]')
    expect(rendered).not.toContain('<attachmentType=')
    expect(rendered).not.toContain('<faceType=6,')
    // Tree must pass Satori vocabulary normalization cleanly.
    expect(() => normalize(message.content)).not.toThrow()
  })

  it('preserves leading bot mentions before a merged-forward dump in GROUP_MESSAGE_CREATE', async () => {
    const { bot } = await mount()
    const dump = `<@${SELF_UNION}> [Team ${wire.history}]\n=== ${wire.message} 1 ===\n[${wire.body}] Summarize this\n[${wire.sender}] Alex`
    const message = messageOf(await bot.decodeDispatch(groupMessageFrame(dump)))

    expect(message.mentions.self).toBe(true)
    expect(collection(message.content, 'at').map(el => attrs(el))).toEqual([{ type: 'user', id: SELF_UNION }])
    expect(collection(message.content, 'forward')).toHaveLength(1)
    expect(toText(message.content)).toContain('Alex: Summarize this')
  })

  it('decodes nested merged forwards and caps indentation at FORWARD_INDENT_LIMIT', async () => {
    const { bot } = await mount()
    const levels: string[] = [
      '[Top-level history]',
      `=== ${wire.message} 1 ===`,
      `[${wire.body}] [Level 2 ${wire.history}]`,
      `[${wire.sender}] Alice`,
      `[${wire.messageType}] ${wire.forwarded} message`,
      `[${wire.related}]`,
    ]
    for (let depth = 0; depth <= FORWARD_INDENT_LIMIT + 1; depth += 1) {
      const pad = '    '.repeat(depth)
      const bodyPad = '    '.repeat(depth + 1)
      levels.push(`${pad}--- ${wire.ordinal}1${wire.suffix} ---`)
      if (depth < FORWARD_INDENT_LIMIT + 1) {
        levels.push(`${bodyPad}[${wire.body}] [Level ${depth + 3} ${wire.history}]`)
        levels.push(`${bodyPad}[${wire.sender}] User${depth}`)
        levels.push(`${bodyPad}[${wire.messageType}] ${wire.forwarded} message`)
        levels.push(`${bodyPad}[${wire.related}]`)
      } else {
        levels.push(`${bodyPad}[${wire.body}] Innermost message`)
        levels.push(`${bodyPad}[${wire.sender}] Leaf`)
      }
    }

    const message = messageOf(await bot.decodeDispatch(groupMessageFrame(levels.join('\n'))))
    const forwards = collection(message.content, 'forward')
    expect(forwards).toHaveLength(1)
    const rendered = toText(forwards[0]!)
    expect(rendered).toContain(`[Forwarded messages: Level 2 ${wire.history}]`)
    const leafLine = rendered.split('\n').find(line => line.includes('Leaf: Innermost message'))
    expect(leafLine).toBe(`${'  '.repeat(FORWARD_INDENT_LIMIT)}Leaf: Innermost message`)
  })

  it('handles msg_elements message_type 102 with content, deduplicating content-only mirrors and keeping bare refs', async () => {
    const { bot } = await mount()

    // Case 1: content already has the dump and msg_elements[0] is a bare 102 mirror carrying the id.
    const mirrored = messageOf(await bot.decodeDispatch(groupMessageFrame(
      `[Team ${wire.history}]\n=== ${wire.message} 1 ===\n[${wire.body}] hello\n[${wire.sender}] A`,
      { msg_elements: [{ message_type: 102, msg_idx: 'REFIDX_102_ID' }] },
    )))
    expect(collection(mirrored.content, 'forward')).toHaveLength(1)
    expect(attrs(collection(mirrored.content, 'forward')[0]).id).toBe('REFIDX_102_ID')

    // Case 2: dump carried inside msg_elements[message_type=102].content without title line.
    const inElem = messageOf(await bot.decodeDispatch(groupMessageFrame(' ', {
      msg_elements: [{
        message_type: 102,
        msg_idx: 'REFIDX_102_BODY',
        content: `=== ${wire.message} 1 ===\n[${wire.body}] Decoded from element\n[${wire.sender}] B`,
      }],
    })))
    const fwds = collection(inElem.content, 'forward')
    expect(fwds).toHaveLength(1)
    expect(attrs(fwds[0]).id).toBe('REFIDX_102_BODY')
    expect(toText(fwds[0]!)).toContain('B: Decoded from element')

    // Case 3: bare message_type 102 with no dump content falls back to an empty <forward id>.
    const bare = messageOf(await bot.decodeDispatch(groupMessageFrame(' ', {
      msg_elements: [{ message_type: 102, msg_idx: 'REFIDX_102_BARE' }],
    })))
    expect(collection(bare.content, 'forward')).toHaveLength(1)
    expect(collection(bare.content, 'forward')[0]!.children).toHaveLength(0)
    expect(attrs(collection(bare.content, 'forward')[0]).id).toBe('REFIDX_102_BARE')
  })

  it('decodes quoted merged forwards into <forward> while keeping single quoted reply chains as phrasing', async () => {
    const { bot } = await mount()

    // Fixture `group-at-message-quote.json`: multi-entry titleless quoted chat history → <forward>.
    const fixtureFile = new URL('./fixtures/group-at-message-quote.json', import.meta.url)
    const fixture = JSON.parse(readFileSync(fixtureFile, 'utf8')) as GatewayDispatch
    const quotedFixtureMsg = messageOf(await bot.decodeDispatch(fixture))
    const quoteFwds = collection(quotedFixtureMsg.quote!.content!, 'forward')
    expect(quoteFwds).toHaveLength(1)
    expect(attrs(quoteFwds[0]).id).toBe('TMP_bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
    expect(toText(quoteFwds[0]!)).toContain('Today’s study plan is complete')

    // Quoted reply-to-a-merged-forward wrapper (`[Body] [Chat history]` + `[Related messages]`) → unwrapped <forward>.
    const quotedForwardReply = messageOf(await bot.decodeDispatch(groupMessageFrame('Check this', {
      message_scene: { ext: ['ref_msg_idx=TMP_QUOTED_FWD'] },
      msg_elements: [{
        message_type: 103,
        content: [
          `=== ${wire.message} 1 ===`,
          `[${wire.body}] [Team ${wire.history}]`,
          `[${wire.messageType}] Quote`,
          `[${wire.related}]`,
          `--- ${wire.ordinal}1${wire.suffix} ---`,
          `    [${wire.body}] Inner message`,
          `    [${wire.sender}] QQUser`,
          `--- ${wire.ordinal}2${wire.suffix} ---`,
          `    [${wire.sender}] QQUser`,
          `    [${wire.attachment}1] ${wire.type}:${wire.image} ${wire.filename}:pic.jpg ${wire.dimensions}:200x200 ${wire.size}:10KB URL:https://example.com/pic.jpg`,
        ].join('\n'),
      }],
    })))
    const unwrappedFwds = collection(quotedForwardReply.quote!.content!, 'forward')
    expect(unwrappedFwds).toHaveLength(1)
    expect(collection(unwrappedFwds[0]!, 'img')).toHaveLength(1)
    expect(toText(unwrappedFwds[0]!)).toContain(`[Team ${wire.history}]`)
    expect(toText(unwrappedFwds[0]!)).toContain('QQUser: Inner message')

    // Single quoted reply chain (`=== Message 1 ===` + `[Message type] Quote` + nested `--- Entry 1 ---`) → phrasing, not <forward>.
    const replyChain = messageOf(await bot.decodeDispatch(groupMessageFrame('Agreed', {
      message_scene: { ext: ['ref_msg_idx=TMP_REPLY_CHAIN'] },
      msg_elements: [{
        message_type: 103,
        content: [
          `=== ${wire.message} 1 ===`,
          `[${wire.body}] Let the LLM handle commands`,
          `[${wire.messageType}] Quote`,
          `[${wire.related}]`,
          `--- ${wire.ordinal}1${wire.suffix} ---`,
          `    [${wire.body}] Who uses commands?`,
          `    [${wire.messageType}] Quote`,
        ].join('\n'),
      }],
    })))
    expect(collection(replyChain.quote!.content!, 'forward')).toHaveLength(0)
    expect(toText(replyChain.quote!.content!)).toBe('[Reply Who uses commands?] Let the LLM handle commands')
  })
})
