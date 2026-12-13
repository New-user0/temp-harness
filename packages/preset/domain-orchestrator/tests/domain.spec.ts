/** Keyless host integration through the production tool and activation pipelines. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import AgentLoop from '@orbit/agent-loop'
import { mountAgentLoopTestDependencies } from '@orbit/agent-loop-testkit'
import AgentPresets from '@orbit/agent-preset-registry'
import { brandString } from '@orbit/brand'
import { Context } from '@orbit/cordis'
import Loader from '@orbit/cordis-plugin-loader'
import type { ToolCallId } from '@orbit/llm/types'
import * as Mock from '@orbit/llm-mock'
import type { SessionId } from '@orbit/session'
import * as Persistence from '@orbit/session-persistence-jsonl'
import Subagents, { type SubagentResult } from '@orbit/subagent'
import * as Spawn from '@orbit/subagent-spawn-in-process'
import { executeToolFixture } from '@orbit/tool-testkit'
import DomainOrchestrator, { type Progress } from '../src/index.ts'
import { investigate as runInvestigation } from '../src/investigate.ts'
import { sources } from '../src/sources.ts'

async function host(demo = false) {
  const ctx = new Context()
  const root = await mkdtemp(join(tmpdir(), 'orbit-domains-'))
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  ctx.baseUrl = new URL('./', import.meta.url).href
  await ctx.plugin(Loader)
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
  await ctx.plugin(Persistence, { root })
  await ctx.plugin(Mock, { reply: 'Review finished.' })
  await ctx.plugin(Subagents)
  await ctx.plugin(AgentLoop, {})
  await ctx.plugin(AgentPresets)
  await ctx.plugin(Spawn)
  await ctx.plugin(DomainOrchestrator, { demo, parallelism: 2 })
  const { agent } = await ctx.agents.create({
    sessionId: brandString<SessionId>('parent'),
    agentOptions: { provider: 'mock', model: 'mock' },
  })
  const progress: Progress[] = []
  const citations: string[] = []
  ctx.on('domain/progress', (event) => { progress.push(event) })
  ctx.on('domain/evidence', (event) => { citations.push(event.evidence.url) })
  const investigate = async (sources?: string[], signal = new AbortController().signal, recheck?: readonly unknown[]) => {
    const result = await executeToolFixture(ctx, {
      agent, signal, callId: brandString<ToolCallId>('domain-call'),
      name: 'investigate', arguments: { query: 'Atlas', ...sources && { sources }, ...recheck && { recheck } },
    })
    return result.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('')
  }
  return { ctx, agent, investigate, progress, citations }
}

it('requires a primary agent, limits rechecks and searches all domains when no source is specified', async () => {
  const { ctx, agent, investigate, progress } = await host(true)
  const request = {
    signal: new AbortController().signal, name: 'investigate',
    callId: brandString<ToolCallId>('unscoped'), arguments: { query: 'unrelated' },
  }
  const denied = await executeToolFixture(ctx, request)
  expect(denied.isError).toBe(true)
  expect(denied.content).toEqual([{ type: 'text', text: 'Error: Only a primary agent can investigate sources' }])
  const tooMany = Array.from({ length: 25 }, () => ({ source: 'jira', url: 'https://example.invalid/item' }))
  expect(await investigate(undefined, undefined, tooMany)).toContain('Too many citations')
  expect(progress).toEqual([])
  await executeToolFixture(ctx, { ...request, agent, callId: brandString<ToolCallId>('all') })
  expect(progress.filter(event => event.status === 'empty').map(event => event.source).sort()).toEqual([...sources].sort())
})

it('keeps the current connector after a stale disposal and selects the best match for tied revisions', async () => {
  const { ctx, investigate, citations } = await host()
  const retired = ctx.domainSources.register('jira', async () => [])
  retired()
  const item = { title: 'Search', url: 'https://example.invalid/item', updatedAt: '2026-01-01T00:00:00Z' }
  ctx.domainSources.register('jira', async () => [
    { ...item, excerpt: 'irrelevant' },
    { ...item, excerpt: 'Atlas' },
    { ...item, excerpt: 'duplicate' },
  ])
  retired()
  ctx.domainSources.register('github', async () => [])
  const result = await investigate(undefined, undefined, [
    { source: 'jira', url: item.url },
    { source: 'github', url: item.url },
  ])
  expect(citations).toEqual([item.url])
  expect(result).toContain('"excerpt":"Atlas"')
  expect(result).toContain('"index":0,"comparison":"undated"')
  expect(result).toContain('"index":1,"comparison":"not-returned"')
})

it('collects only visible specialist text and caps delegated depth when the provider manages it', async () => {
  const { ctx, investigate } = await host(true)
  vi.spyOn(ctx.subagents, 'resolveMaxDepth').mockReturnValue(undefined)
  const start = vi.spyOn(ctx.subagents, 'startActivation').mockResolvedValue({
    childId: brandString<SessionId>('specialist'), name: 'review',
    result: Promise.resolve<SubagentResult>({
      stopReason: 'completed',
      output: [{ type: 'reasoning', text: 'internal' }, { type: 'text', text: 'Review' }],
    }),
    dispose: async () => {},
  })
  const answer = await investigate(['github'])
  expect(answer).toContain('"analysis":"Review"')
  expect(answer).not.toContain('internal')
  expect(start).toHaveBeenCalledWith(expect.objectContaining({ maxDepth: 1 }))
})

it.each(['publishing', 'running'])('waits for the %s specialist to stop on cancellation', async (phase) => {
  const { ctx, agent } = await host(true)
  const controller = new AbortController()
  const started = Promise.withResolvers<true>()
  const stopped = Promise.withResolvers<true>()
  const result = Promise.withResolvers<SubagentResult>()
  const dispose = vi.fn(async () => {
    result.resolve({ output: [], stopReason: 'aborted' })
    await stopped.promise
    if (phase === 'publishing') throw new Error('Failed to release cancelled specialist')
  })
  vi.spyOn(ctx.subagents, 'startActivation').mockImplementation(async () => {
    if (phase === 'publishing') controller.abort()
    started.resolve(true)
    return { childId: brandString<SessionId>('specialist'), name: 'review', result: result.promise, dispose }
  })
  const pending = runInvestigation(ctx, DomainOrchestrator.Config({}), agent, controller.signal, 'Atlas', ['jira'], [])
  await started.promise
  if (phase === 'running') {
    await Promise.resolve()
    controller.abort()
  }
  await result.promise
  expect(dispose).toHaveBeenCalledOnce()
  stopped.resolve(true)
  await expect(pending).rejects.toBe(controller.signal.reason)
  expect(dispose).toHaveBeenCalledOnce()
})

it('surfaces a progress publication failure after settling the workers', async () => {
  const { ctx, agent } = await host()
  const fault = new Error('Progress publication failed')
  ctx.on('domain/progress', () => { throw fault })
  const pending = runInvestigation(ctx, DomainOrchestrator.Config({}), agent, new AbortController().signal, 'Atlas', ['jira'], [])
  await expect(pending).rejects.toMatchObject({ name: 'AggregateError', errors: [fault] })
})

it('runs one native specialist per selected source and records the approved evidence', async () => {
  const { ctx, agent, investigate, progress, citations } = await host(true)
  const presets: string[] = []
  const childTools: string[] = []
  ctx.on('subagent/start', (event) => {
    const child = ctx.agents.get(event.id)
    if (child) {
      presets.push(child.session.header.agentPreset ?? '')
      childTools.push(...ctx.tools.getAll(child).map(tool => tool.name))
    }
  })
  const answer = await investigate(['jira', 'jira', 'neo4j'])
  expect(answer).toContain('Review finished.')
  expect(childTools).toEqual([])
  expect(presets.sort()).toEqual(['domain-jira', 'domain-neo4j'])
  expect(citations.sort()).toEqual(['https://example.invalid/atlas/jira', 'https://example.invalid/atlas/neo4j'])
  expect(answer).toContain(citations[0])
  expect(progress.every(event => event.sessionId === agent.id)).toBe(true)
  expect(progress.filter(event => event.status === 'complete')).toHaveLength(2)
})

it('keeps failures local, rejects invalid domains and returns no demo data by default', async () => {
  const { ctx, investigate, progress } = await host()
  ctx.domainSources.register('jira', () => Promise.reject(new Error('sensitive diagnostic')))
  ctx.domainSources.register('github', () => Promise.resolve([]))
  const answer = await investigate(['jira', 'github', 'gcp'])
  expect(answer).toContain('failed')
  expect(answer).toContain('empty')
  expect(answer).toContain('unavailable')
  expect(answer).not.toContain('sensitive diagnostic')
  expect(answer).not.toContain('example.invalid')
  const before = progress.length
  await investigate(['other'])
  await investigate([])
  expect(progress).toHaveLength(before)
})

it('limits concurrent reads and waits for cancelled work before returning', async () => {
  const { ctx, investigate, progress } = await host()
  const controller = new AbortController()
  const started = Promise.withResolvers<true>()
  let active = 0
  for (const source of ['jira', 'github', 'neo4j'] as const) {
    ctx.domainSources.register(source, async ({ signal }) => {
      active++
      if (active === 2) started.resolve(true)
      await new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => { resolve() }, { once: true })
      })
      active--
      return []
    })
  }
  const pending = investigate(['jira', 'github', 'neo4j'], controller.signal)
  await started.promise
  expect(active).toBe(2)
  controller.abort()
  await pending
  expect(active).toBe(0)
  expect(progress.map(event => event.source)).toEqual(['jira', 'github'])
})

it('keeps the newest duplicate, ranks matching passages ahead of newer unrelated ones and projects only citation fields', async () => {
  const { ctx, investigate, citations } = await host()
  const url = 'https://example.invalid/1'
  const other = 'https://example.invalid/2'
  ctx.domainSources.register('jira', () => Promise.resolve([
    { title: 'Atlas', url: 'https://EXAMPLE.invalid/1', excerpt: 'superseded', updatedAt: '2026-01-01T12:00:00+05:30' },
    { title: 'Other', url: other, excerpt: 'another issue', updatedAt: '2026-01-01T09:00:00Z' },
    { title: 'Atlas', url, excerpt: 'resolved', updatedAt: '2026-01-01T07:00:00Z', internal: 'private field' },
  ]))
  const answer = await investigate(['jira'])
  expect(citations).toEqual([url, other])
  expect(answer).toContain('resolved')
  expect(answer).not.toContain('superseded')
  expect(answer).not.toContain('private field')
})

it('queries again for previous evidence, compares only freshly authorized records and never fetches supplied URLs', async () => {
  const { ctx, agent, investigate, progress } = await host()
  const url = 'https://example.invalid/atlas'
  const times = ['2026-01-01T01:00:00Z', '2026-01-01T02:00:00Z']
  const requests: string[][] = []
  ctx.domainSources.register('neo4j', (request) => {
    requests.push(Object.keys(request).sort())
    if (request.agent !== agent || request.query !== 'Atlas') return Promise.resolve([])
    return Promise.resolve([{ title: 'Atlas', url, updatedAt: times.shift(), excerpt: 'Pine' }])
  })
  const previous = [{ source: 'neo4j', url, updatedAt: times[0] }]
  const first = await investigate(undefined, undefined, previous)
  expect(first).toContain('"comparison":"same-time"')
  const updated = await investigate(undefined, undefined, [
    ...previous, { source: 'neo4j', url: 'https://example.invalid/not-released' },
  ])
  expect(updated).toContain('"comparison":"newer"')
  expect(updated).toContain('"index":1,"comparison":"not-returned"')
  expect(updated).not.toContain('not-released')
  expect(requests).toEqual(Array(2).fill(['agent', 'limit', 'query', 'signal']))
  expect(progress.every(event => event.source === 'neo4j')).toBe(true)
})

it('rejects malformed timestamps, credential-bearing links and withdrawn connector reads', async () => {
  const { ctx, investigate, citations } = await host()
  const row = { title: 'Atlas', url: 'https://example.invalid', excerpt: 'not disclosed' }
  const unavailable = ctx.domainSources.register('neo4j', () => {
    unavailable()
    return Promise.resolve([row])
  })
  ctx.domainSources.register('github', () => Promise.resolve([{ ...row, updatedAt: 'invalid' }]))
  ctx.domainSources.register('confluence', () => Promise.resolve([{ ...row, url: 'https://example.invalid/?private=1' }]))
  const answer = await investigate(['neo4j', 'confluence', 'github'])
  expect(answer.match(/"status":"failed"/g)).toHaveLength(3)
  expect(citations).toHaveLength(0)
  expect(answer).not.toContain('not disclosed')
})

it('rejects unsafe rechecks before access and distinguishes an older result from an unknown timestamp', async () => {
  const { ctx, investigate, progress } = await host()
  const prior = { source: 'autosys', url: 'https://example.invalid/atlas', updatedAt: '2026-05-01T00:00:00Z' }
  const rows = [
    { title: 'Atlas', url: prior.url, excerpt: 'schedule', updatedAt: '2026-04-01T00:00:00Z' },
    { title: 'Atlas', url: 'https://example.invalid/undated', excerpt: 'no time' },
  ]
  ctx.domainSources.register('autosys', () => Promise.resolve(rows))
  for (const url of ['file:///tmp/document', 'https://user@example.invalid/', 'https://example.invalid/?temporary']) {
    await investigate(undefined, undefined, [{ ...prior, url }])
  }
  await investigate(undefined, undefined, [{ ...prior, updatedAt: '2026' }])
  expect(progress).toHaveLength(0)
  const answer = await investigate(undefined, undefined, [prior, { ...prior, url: 'https://example.invalid/undated' }])
  expect(answer).toContain('"comparison":"older"')
  expect(answer).toContain('"comparison":"undated"')
})
