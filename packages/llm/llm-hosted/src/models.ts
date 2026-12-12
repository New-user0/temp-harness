/** Default Hosted model catalog. */
import type { HostedCatalogModel } from './types.ts'

/** Context window of both official models, as the official `/models` listing declares it. */
const OFFICIAL_CONTEXT_WINDOW = 1_048_576

/** Advisory official model entries; deployments may replace the catalog. */
export const DEFAULT_MODELS: HostedCatalogModel[] = [
  {
    id: 'hosted-flash',
    name: 'Hosted-V4.1-Flash',
    contextWindow: OFFICIAL_CONTEXT_WINDOW,
    inputModalities: ['text', 'image'],
    systemPromptUpdate: 'in-history',
    toolUpdate: 'addition-only',
  },
  {
    id: 'hosted-v4-pro',
    name: 'Hosted-V4-Pro',
    description: 'Stronger agentic coding, knowledge, and difficult reasoning; suited to complex or quality-critical tasks at higher cost.',
    contextWindow: OFFICIAL_CONTEXT_WINDOW,
  },
]
