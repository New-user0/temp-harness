/** Keyless host integration through the production tool and activation pipelines. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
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
import Subagents from '@orbit/subagent'
import * as Spawn from '@orbit/subagent-spawn-in-process'
import { executeToolFixture } from '@orbit/tool-testkit'
import DomainOrchestrator, { type Progress } from '../src/index.ts'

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
  const investigate = async (sources: string[], signal = new AbortController().signal) => {
    const result = await executeToolFixture(ctx, {
      agent, signal, callId: brandString<ToolCallId>('domain-call'),
      name: 'investigate', arguments: { query: 'Atlas', sources },
    })
    return result.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('')
  }
  return { ctx, agent, investigate, progress, citations }
}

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
