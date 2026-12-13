/** Model discovery requires the API-key route's own credential. */
import { Context } from '@orbit/cordis'
import LlmRuntime from '@orbit/llm'
import { expect, it, vi } from 'vitest'
import * as ApiKey from '../src/index.ts'
import HostedAuth from '@orbit/hosted-auth'

it.each([undefined, ''])('hides models without an API key: %j', async (key) => {
  vi.stubEnv('HOSTED_API_KEY', key)
  const ctx = new Context()
  try {
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    await ctx.plugin(ApiKey, {})
    expect(await ctx.llm.listModels('hosted-official')).toEqual([])
  } finally {
    await ctx.fiber.dispose()
    vi.unstubAllEnvs()
  }
})

it('advertises configured models with an API key', async () => {
  vi.stubEnv('HOSTED_API_KEY', 'fixture-api-key')
  const ctx = new Context()
  try {
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    await ctx.plugin(ApiKey, { models: [{ id: 'configured-model' }] })
    expect(await ctx.llm.listModels('hosted-official')).toEqual([
      expect.objectContaining({ provider: 'hosted-official', id: 'configured-model' }),
    ])
  } finally {
    await ctx.fiber.dispose()
    vi.unstubAllEnvs()
  }
})

it('reports malformed credentials during discovery under the settings namespace the provider directory lists', async () => {
  vi.stubEnv('HOSTED_API_KEY', 'invalid\nheader')
  const ctx = new Context()
  try {
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    await ctx.plugin(ApiKey, {})
    const [directory] = ctx.llm.listConfigurableProviders()
    expect(directory?.settingsNs).toBe('llm-hosted-api-key')
    const failure = ctx.llm.listModels('hosted-official')
    await expect(failure).rejects.toMatchObject({ code: 'INVALID_CREDENTIAL' })
    await expect(failure).rejects.toThrow('llm-hosted-api-key: the API key resolved from HOSTED_API_KEY contains characters')
  } finally {
    await ctx.fiber.dispose()
    vi.unstubAllEnvs()
  }
})

it('names the Loader entry id in credential diagnostics, as product profiles mount the route', async () => {
  vi.stubEnv('HOSTED_API_KEY', 'invalid\nheader')
  const ctx = new Context()
  try {
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    await ctx.plugin({
      name: ApiKey.name, inject: ApiKey.inject, Config: ApiKey.Config,
      apply: (inner: Context, config: ApiKey.Config) => {
        // The Loader attaches the entry before a plugin applies; product profiles use the id `llm-hosted`.
        Object.defineProperty(inner.fiber, 'entry', { value: { options: { id: 'llm-hosted' } } })
        ApiKey.apply(inner, config)
      },
    }, {})
    expect(ctx.llm.listConfigurableProviders().map(entry => entry.settingsNs)).toEqual(['llm-hosted'])
    await expect(ctx.llm.listModels('hosted-official')).rejects.toThrow(
      'llm-hosted: the API key resolved from HOSTED_API_KEY contains characters no HTTP header can carry',
    )
  } finally {
    await ctx.fiber.dispose()
    vi.unstubAllEnvs()
  }
})

it('connects its route id, key reference and deployment, so other Hosted consumers send its key to its origin', async () => {
  vi.stubEnv('HOSTED_API_KEY', 'default-key')
  vi.stubEnv('ROUTE_KEY', 'fixture-api-key')
  const ctx = new Context()
  try {
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    const search = { consumer: 'web-test', accepts: ['api-key'], billing: 'api-key', destination: { path: '/v1/tools/search' } } as const
    const route = await ctx.plugin(ApiKey, { baseURL: 'https://route.hosted.test/anthropic', apiKeyEnv: 'ROUTE_KEY' })
    expect(ctx.hostedAuth.routeKind('hosted-official')).toBe('api-key')
    expect(await ctx.hostedAuth.authorize(search)).toEqual({
      kind: 'api-key', endpoint: 'https://route.hosted.test/v1/tools/search', reference: 'ROUTE_KEY', headers: { authorization: 'Bearer fixture-api-key' },
    })
    vi.stubEnv('ROUTE_KEY', 'invalid\nheader')
    await expect(ctx.hostedAuth.authorize(search)).rejects.toThrow('llm-hosted-api-key: the API key resolved from ROUTE_KEY contains characters')
    await route.dispose()
    expect(ctx.hostedAuth.routeKind('hosted-official')).toBeUndefined()
    expect(await ctx.hostedAuth.authorize(search)).toMatchObject({ endpoint: 'https://unconfigured.invalid/v1/tools/search', reference: 'HOSTED_API_KEY' })
  } finally {
    await ctx.fiber.dispose()
    vi.unstubAllEnvs()
  }
})

it('fails a model listing whose credential store cannot be read with the store\'s failure', async () => {
  const failure = new Error('credential store unreadable')
  const ctx = new Context()
  try {
    ctx.provide('credentials', { resolve: () => Promise.reject(failure) } as never)
    await ctx.plugin(LlmRuntime)
    await ctx.plugin(HostedAuth)
    await ctx.plugin(ApiKey, { models: [{ id: 'configured-model' }] })
    await expect(ctx.llm.listModels('hosted-official')).rejects.toBe(failure)
  } finally {
    await ctx.fiber.dispose()
  }
})
