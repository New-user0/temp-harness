/** Which kinds a request can authenticate with, in which order, and where each one is sent. */
import { afterEach, describe, expect, it } from 'vitest'
import { HostedAuthError } from '@orbit/hosted-auth'
import { disposeMounted, mount, request, summary } from './harness.ts'

const OFFICIAL = 'https://unconfigured.invalid/v1/tools/search'
const ROUTE = 'https://route.hosted.test/anthropic'
const ACCOUNT = 'https://account.hosted.test/anthropic'

afterEach(disposeMounted)

describe('billing order', () => {
  it.each([
    ['api-key', undefined, ['api-key']],
    ['api-key', 'hosted-account', ['api-key']],
    ['account', 'hosted-official', ['account']],
    ['auto', 'hosted-official', ['api-key']],
    ['auto', 'hosted-account', ['account', 'api-key']],
    ['auto', 'moonshotai', ['api-key', 'account']],
    ['auto', undefined, ['api-key', 'account']],
    [undefined, undefined, ['api-key', 'account']],
  ] as const)('tries %j billing on route %j as %j while both Hosted model routes are connected', async (billing, route, kinds) => {
    const ctx = await mount()
    ctx.effect(() => ctx.hostedAuth.connect('api-key', 'hosted-official', () => ({ baseURL: ROUTE })))
    ctx.effect(() => ctx.hostedAuth.connect('account', 'hosted-account', () => ({ baseURL: ACCOUNT })))
    const entries = ctx.hostedAuth.candidates(request({ ...billing === undefined ? {} : { billing }, route }))
    expect(entries.map(entry => entry.kind)).toEqual(kinds)
  })

  it('tries the sign-in first in a conversation on the connected account route, then the API key', async () => {
    const ctx = await mount()
    ctx.effect(() => ctx.hostedAuth.connect('account', 'hosted-account', () => ({ baseURL: ACCOUNT })))
    expect(summary(ctx.hostedAuth.candidates(request({ route: 'hosted-account' })))).toEqual([
      'account https://account.hosted.test/v1/tools/search', `api-key ${OFFICIAL}`,
    ])
  })

  it.each(['hosted-account', 'hosted-official'])('orders a conversation on route %j as on any other route while no plugin connected that route', async (route) => {
    const ctx = await mount()
    expect(summary(ctx.hostedAuth.candidates(request({ route })))).toEqual([`api-key ${OFFICIAL}`, `account ${OFFICIAL}`])
  })

  it('never offers a kind the destination does not accept', async () => {
    const ctx = await mount()
    expect(summary(ctx.hostedAuth.candidates(request({ accepts: ['api-key'], destination: { path: '/v1/tools/asr' } }))))
      .toEqual(['api-key https://unconfigured.invalid/v1/tools/asr'])
    expect(ctx.hostedAuth.candidates(request({ accepts: ['api-key'], billing: 'account' }))).toEqual([])
  })

  it('names the kind a route bills by the id its plugin connected, for as long as that plugin stays mounted', async () => {
    const ctx = await mount()
    const kinds = () => ['gateway', 'hosted-account', 'hosted-official', undefined].map(route => ctx.hostedAuth.routeKind(route))
    expect(kinds()).toEqual([undefined, undefined, undefined, undefined])
    ctx.effect(() => ctx.hostedAuth.connect('api-key', 'gateway', () => ({ baseURL: ROUTE })))
    const account = await ctx.plugin({ name: 'account-route', inject: ['hostedAuth'], apply: (scope: typeof ctx) => {
      scope.effect(() => scope.hostedAuth.connect('account', 'hosted-account', () => ({ baseURL: ACCOUNT })))
    } })
    expect(kinds()).toEqual(['api-key', 'account', undefined, undefined])
    await account.dispose()
    expect(kinds()).toEqual(['api-key', undefined, undefined, undefined])
  })
})

describe('connections', () => {
  it('sends each kind to the origin of the deployment its model route plugin connected', async () => {
    const ctx = await mount()
    ctx.effect(() => ctx.hostedAuth.connect('api-key', 'hosted-official', () => ({ baseURL: ROUTE })))
    ctx.effect(() => ctx.hostedAuth.connect('account', 'hosted-account', () => ({ baseURL: ACCOUNT })))
    expect(summary(ctx.hostedAuth.candidates(request()))).toEqual([
      'api-key https://route.hosted.test/v1/tools/search', 'account https://account.hosted.test/v1/tools/search',
    ])
  })

  it('reads the connected settings for each request', async () => {
    const ctx = await mount()
    let baseURL = ROUTE
    ctx.effect(() => ctx.hostedAuth.connect('api-key', 'hosted-official', () => ({ baseURL })))
    baseURL = 'https://next.hosted.test/anthropic'
    expect(summary(ctx.hostedAuth.candidates(request({ billing: 'api-key' })))).toEqual(['api-key https://next.hosted.test/v1/tools/search'])
  })

  it('removes a connection with the plugin that made it', async () => {
    const ctx = await mount()
    const plugin = await ctx.plugin({ name: 'route', inject: ['hostedAuth'], apply: (scope: typeof ctx) => {
      scope.effect(() => scope.hostedAuth.connect('api-key', 'hosted-official', () => ({ baseURL: ROUTE })))
    } })
    expect(summary(ctx.hostedAuth.candidates(request({ billing: 'api-key' })))).toEqual(['api-key https://route.hosted.test/v1/tools/search'])
    await plugin.dispose()
    expect(summary(ctx.hostedAuth.candidates(request({ billing: 'api-key' })))).toEqual([`api-key ${OFFICIAL}`])
  })

  it('refuses a second connection of one kind', async () => {
    const ctx = await mount()
    ctx.effect(() => ctx.hostedAuth.connect('account', 'hosted-account', () => ({ baseURL: ACCOUNT })))
    expect(() => ctx.hostedAuth.connect('account', 'another-account-route', () => ({ baseURL: ROUTE })))
      .toThrow(expect.objectContaining({ constructor: HostedAuthError, code: 'DUPLICATE_CONNECTION' }))
  })

  it('prefers the connection a request carries over the connected one', async () => {
    const ctx = await mount()
    ctx.effect(() => ctx.hostedAuth.connect('api-key', 'hosted-official', () => ({ baseURL: ROUTE })))
    const own = { 'api-key': { baseURL: 'https://own.hosted.test/api/v1/tools' } }
    expect(summary(ctx.hostedAuth.candidates(request({ billing: 'api-key', connections: own })))).toEqual(['api-key https://own.hosted.test/v1/tools/search'])
  })

  it('marks a kind unresolved when its connected settings do not resolve or name no URL', async () => {
    const ctx = await mount()
    const failure = new Error('settings do not resolve')
    ctx.effect(() => ctx.hostedAuth.connect('api-key', 'hosted-official', () => { throw failure }))
    ctx.effect(() => ctx.hostedAuth.connect('account', 'hosted-account', () => ({ baseURL: 'not a url' })))
    const [key, account] = ctx.hostedAuth.candidates(request())
    expect(key).toEqual({ kind: 'api-key', unresolved: 'connection', error: failure })
    expect(account).toMatchObject({ kind: 'account', unresolved: 'connection' })
  })
})
