/** Read-only, per-request access to approved domain sources. */
import type { Agent } from '@orbit/agent'
import type {} from '@orbit/cordis'
import { OrbitError } from '@orbit/llm'
import { z } from 'zod'
import { link, rank, timestamp } from './evidence.ts'

declare module '@orbit/cordis' {
  interface Context {
    domainSources: DomainSources
  }
}

/** The only targets that a model can select for investigation. */
export const sources = ['neo4j', 'confluence', 'github', 'autosys', 'jira', 'erwin', 'gcp', 'mongodb', 'mongodb-dda'] as const

/** A host-controlled source identifier. */
export type Source = typeof sources[number]

/** Validate and project connector data before sharing a passage with a specialist. */
export const passageSchema = z.object({
  title: z.string().trim().min(1).max(512),
  url: link,
  excerpt: z.string().trim().min(1),
  updatedAt: timestamp.optional(),
})

/** An authorized passage and its stable citation link. */
export type Passage = z.infer<typeof passageSchema>

/** Connectors must authorize the current agent on every read, honor cancellation and limit returned results. */
export interface SourceRequest {
  agent: Agent
  query: string
  signal: AbortSignal
  limit: number
}

/** One approved connector, scoped to a verified request. */
export type Search = (request: SourceRequest) => Promise<readonly Passage[]>

/** A connector registration belongs to its supplying plugin. */
export class DomainSources {
  private readonly connectors = new Map<Source, { search: Search; controller: AbortController }>()

  available(): Source[] { return [...this.connectors.keys()] }

  /**
   * Bind a read-only connector to a single known source.
   * @param source - approved source identifier.
   * @param search - authorization and retrieval implementation.
   * @returns a disposer that also cancels pending reads.
   */
  register(source: Source, search: Search): () => void {
    if (this.connectors.has(source)) throw new OrbitError(`Duplicate domain source: ${source}`, 'DOMAIN_SOURCE_CONFLICT')
    const entry = { search, controller: new AbortController() }
    this.connectors.set(source, entry)
    return () => {
      if (this.connectors.get(source) !== entry) return
      this.connectors.delete(source)
      entry.controller.abort()
    }
  }

  /**
   * Read new evidence under the current caller's permissions.
   * @param source - approved source identifier.
   * @param request - trusted caller identity and model query.
   * @param excerptChars - maximum characters in a single passage.
   * @returns validated evidence, or undefined when the source has no connector.
   */
  async read(source: Source, request: SourceRequest, excerptChars: number): Promise<Evidence[] | undefined> {
    const entry = this.connectors.get(source)
    if (!entry) return
    const signal = AbortSignal.any([request.signal, entry.controller.signal])
    signal.throwIfAborted()
    const rows = await entry.search({ ...request, signal })
    signal.throwIfAborted()
    const checked = z.array(passageSchema).max(request.limit).safeParse(rows)
    if (!checked.success) throw new OrbitError('Invalid source evidence', 'DOMAIN_EVIDENCE_INVALID')
    return rank(request.query, checked.data.map(({ title, url, excerpt, updatedAt }) => ({
      source,
      title,
      url,
      excerpt: excerpt.slice(0, excerptChars),
      ...updatedAt === undefined ? {} : { updatedAt },
    })))
  }
}

/** A citation is attributed by the host, never by a model or connector payload. */
export interface Evidence {
  source: Source
  title: string
  url: string
  excerpt: string
  updatedAt?: string
}
