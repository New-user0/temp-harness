import { describe, expect, it } from 'vitest'
import {
  HostedSearchProvider,
  HOSTED_DEFAULT_API_VERSION,
  HOSTED_DEFAULT_BASE_URL,
  HOSTED_DEFAULT_MAX_TOKENS,
  HOSTED_DEFAULT_MAX_USES,
  HOSTED_DEFAULT_MODEL,
} from '@orbit/web-search-hosted'

/** Construct the provider over a fixed options value; production passes a live thunk. */
import type { HostedSearchProviderOptions } from '@orbit/web-search-hosted'

const searchProvider = (options: HostedSearchProviderOptions): HostedSearchProvider =>
  new HostedSearchProvider(() => options)

/**
 * Disabled real-API probe for the Hosted search provider. The live endpoint
 * can complete without structured source blocks, so this is not a reliable
 * merge signal. Its body remains because mocks cannot confirm the wire shape.
 */
const apiKey = process.env.HOSTED_API_KEY
const maybe = apiKey !== undefined && apiKey.length > 0 ? describe : describe.skip

maybe('HostedSearchProvider real API', () => {
  it.skip('returns citeable sources for a live query via native web_search', async () => {
    const provider = searchProvider({
      apiKey: apiKey!,
      baseURL: process.env.HOSTED_SEARCH_BASE_URL ?? HOSTED_DEFAULT_BASE_URL,
      model: process.env.HOSTED_SEARCH_MODEL ?? HOSTED_DEFAULT_MODEL,
      apiVersion: HOSTED_DEFAULT_API_VERSION,
      maxTokens: HOSTED_DEFAULT_MAX_TOKENS,
      maxUses: HOSTED_DEFAULT_MAX_USES,
    })
    const result = await provider.search({ query: 'What is Orbit?', maxResults: 5 })
    expect(result.sources.length).toBeGreaterThan(0)
    for (const source of result.sources) expect(source.url).toMatch(/^https?:\/\//)
  }, 60_000)
})
