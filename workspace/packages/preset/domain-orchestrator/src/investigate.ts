/** Native subagent delegation with per-source failure containment. */
import type { Agent } from '@orbit/agent'
import type { Context } from '@orbit/cordis'
import type {} from '@orbit/subagent'
import { compare, type Reference } from './evidence.ts'
import type { Config } from './index.ts'
import type { Evidence, Source } from './sources.ts'

/** The remit is shared between the tool description and the matching specialist persona. */
export const remit = {
  neo4j: 'read-only internal knowledge and relationships',
  confluence: 'documentation, runbooks and decisions',
  github: 'repositories, pull requests and code changes',
  autosys: 'job schedules, dependencies and run history',
  jira: 'tickets, incidents and delivery status',
  erwin: 'data catalog, schema and lineage',
  gcp: 'cloud resources and operations',
  mongodb: 'MongoDB collections, schema and permitted records',
  'mongodb-dda': 'database administration and MongoDB records',
} satisfies Record<Source, string>

interface Finding {
  source: Source
  status: 'complete' | 'empty' | 'failed' | 'unavailable'
  evidence: Evidence[]
  analysis?: string
  checks?: { index: number; comparison: ReturnType<typeof compare> }[]
}

/** Parent-scoped progress notification, independent of assistant output. */
export interface Progress {
  sessionId: Agent['id']
  source: Source
  status: 'searching' | 'analyzing' | Finding['status']
}

async function analyze(ctx: Context, parent: Agent, signal: AbortSignal, query: string, source: Source, evidence: Evidence[]) {
  const child = await ctx.subagents.startActivation({
    parent,
    signal,
    provider: 'spawn',
    label: `Review ${source} evidence`,
    maxDepth: Math.min(1, ctx.subagents.resolveMaxDepth() ?? 1),
    delivery: 'caller',
    agentPreset: `domain-${source}`,
    prompt: [{ type: 'text', text: JSON.stringify({ query, evidence }) }],
  })
  // After publication the activation belongs to the caller, including cancellation.
  let stopping: Promise<void> | undefined
  const stop = () => {
    stopping = child.dispose()
    void stopping.catch(() => undefined) // Awaited again during cleanup.
  }
  if (signal.aborted) stop()
  else signal.addEventListener('abort', stop, { once: true })
  try {
    const result = await child.result
    if (result.stopReason === 'completed') {
      return result.output.flatMap(block => block.type === 'text' ? [block.text] : []).join('\n').trim()
    }
  } finally {
    signal.removeEventListener('abort', stop)
    await (stopping ?? child.dispose())
  }
}

/**
 * Search and delegate only sources with authorized results, preserving requested order.
 * @param ctx - plugin host and service registry.
 * @param config - validated deployment limits.
 * @param parent - owning agent.
 * @param signal - tool cancellation signal.
 * @param query - model-selected search terms.
 * @param selected - approved sources in priority order.
 * @param references - earlier citations used only for local comparison.
 * @returns one outcome per source including the exact evidence shown to the child.
 */
export async function investigate(
  ctx: Context, config: Config, parent: Agent, signal: AbortSignal, query: string, selected: readonly Source[],
  references: readonly Reference[],
): Promise<Finding[]> {
  const sessionId = parent.id
  const findings: Finding[] = []
  const tasks = selected.entries()
  async function worker() {
    for (const [index, source] of tasks) {
      signal.throwIfAborted()
      const progress = (status: Progress['status']) => { ctx.emit('domain/progress', { sessionId, source, status }) }
      progress('searching')
      const finding: Finding = { source, status: 'failed', evidence: [] }
      try {
        const request = { agent: parent, query, signal, limit: config.resultsPerSource }
        const rows = await ctx.domainSources.read(source, request, config.excerptChars)
        signal.throwIfAborted()
        if (rows) {
          const checks = references.flatMap((prior, index) => prior.source === source
            ? [{ index, comparison: compare(prior, rows.find(row => row.url === prior.url)) }]
            : [])
          if (checks.length) finding.checks = checks
        }
        if (!rows) finding.status = 'unavailable'
        else if (!rows.length) finding.status = 'empty'
        else {
          finding.evidence = rows
          for (const { excerpt: _, ...evidence } of rows) ctx.emit('domain/evidence', { sessionId, evidence })
          progress('analyzing')
          const analysis = await analyze(ctx, parent, signal, query, source, rows)
          if (analysis) {
            finding.analysis = analysis.slice(0, config.analysisChars)
            finding.status = 'complete'
          }
        }
      } catch {
        // Connector and model diagnostics can contain credentials. Only expose the failed source.
        signal.throwIfAborted()
        finding.status = 'failed'
      }
      signal.throwIfAborted()
      findings[index] = finding
      progress(finding.status)
    }
  }
  const length = Math.min(config.parallelism, ctx.subagents.maxActiveSubagents, selected.length)
  const workers = await Promise.allSettled(Array.from({ length }, worker))
  signal.throwIfAborted()
  for (const result of workers) if (result.status === 'rejected') throw result.reason
  return findings
}
