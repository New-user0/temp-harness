import AgentRegistry from '@orbit/agent'
import { createUserMessage } from '@orbit/llm'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@orbit/cordis'
import LlmRuntime from '@orbit/llm'
import * as LlmHosted from '@orbit/llm-hosted-api-key'
import HostedAuth from '@orbit/hosted-auth'
import { type SessionId } from '@orbit/session'
import SessionStore from '@orbit/session-store'
import SessionTitleService from '@orbit/session-title'
import PersistedSessionDataService from '@orbit/session-data-persisted'
import SessionProjectionRegistry from '@orbit/session-projection'
import { createLiveSession } from '@orbit/agent-loop-testkit'
import * as FirstMessageTitleProvider from '@orbit/session-title-first-prompt-llm'
import { brandString } from '@orbit/brand'

const contexts: Context[] = []

afterEach(async () => {
  await Promise.all(contexts.splice(0).map(ctx => ctx.fiber.dispose()))
})

describe.skipIf(!process.env.HOSTED_API_KEY)('first-prompt title provider with real Hosted API', () => {
  it('replaces the fallback with a short model title', async () => {
    const ctx = new Context()
    contexts.push(ctx)
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    await ctx.plugin(LlmHosted, { thinking: 'disabled' })
    await ctx.plugin(SessionStore)
    await ctx.plugin(PersistedSessionDataService)
    await ctx.plugin(SessionProjectionRegistry)
    await ctx.plugin(AgentRegistry)
    await ctx.plugin(SessionTitleService, {
      fallbackMaxWords: 5,
      fallbackMaxBytes: 40,
      maxTitleBytes: 80,
    })
    await ctx.plugin(FirstMessageTitleProvider, {
      targetWords: 5,
      targetCjkCharacters: 10,
      maxInputBytes: 4_096,
      maxOutputTokens: 64,
      timeoutMs: 60_000,
      provider: 'hosted-official',
      model: 'hosted-v4-flash',
    })
    const session = await createLiveSession(ctx, { id: brandString<SessionId>('real-title-provider') })
    session.append('turn/start', {
      turn: 1,
    })
    const message = session.append('user/message', createUserMessage({
      content: [{ type: 'text', text: 'Explain why append-only logs make session titles durable.' }],
      source: { kind: 'user' },
    }), { surfaceOp: 'append' })

    const title = await ctx.sessionTitle.refresh(session)

    expect(title).toMatchObject({
      messageSeqs: [message.seq],
      source: {
        kind: 'provider',
        provider: 'session-title-first-prompt-llm',
        model: { provider: 'hosted-official', model: 'hosted-v4-flash' },
      },
    })
    expect(title?.title.length).toBeGreaterThan(0)
    expect(Buffer.byteLength(title?.title ?? '', 'utf8')).toBeLessThanOrEqual(80)
  })
})
