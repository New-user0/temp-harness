/** Authentication at the first portal frame. */
import { describe, expect, it, vi } from 'vitest'
import { authenticate } from '../src/ping.ts'

const config = { userinfoURL: 'https://identity.example.com/info', scope: 'openid', timeoutMs: 2000, demo: false }
const signal = new AbortController().signal

describe('portal identity', () => {
  it('uses the verified account across token refreshes and separates issuers', async () => {
    const request = vi.fn(async () => Response.json({ cssamaccountname: 'a1', csdisplayname: 'Ada' }))
    const first = await authenticate(config, 'token', signal, request)
    expect(request).toHaveBeenCalledWith(new URL(config.userinfoURL), expect.objectContaining({
      method: 'POST', headers: { Authorization: 'Bearer token', Accept: 'application/json' },
      body: new URLSearchParams({ scope: 'openid' }), redirect: 'error',
    }))
    expect(first.display).toBe('Ada')
    expect(first.key).toMatch(/^[a-f0-9]{64}$/u)
    expect(await authenticate(config, 'renewed', signal, request)).toEqual(first)
    const other = await authenticate({ ...config, userinfoURL: config.userinfoURL + '2' }, 'renewed', signal, request)
    expect(other.key).not.toBe(first.key)
  })

  it('rejects failed verification and missing account identifiers', async () => {
    await expect(authenticate(config, 'demo-one', signal, async () => new Response(null, { status: 401 }))).rejects.toThrow('verification')
    await expect(authenticate(config, 'token', signal, async () => Response.json({ csdisplayname: 'Ada' }))).rejects.toThrow('identity')
  })

  it('refuses unsafe destinations and malformed credentials before contacting the issuer', async () => {
    const request = vi.fn(async () => Response.json({}))
    await expect(authenticate({ ...config, userinfoURL: 'http://identity.invalid/' }, 'token', signal, request)).rejects.toThrow('endpoint')
    await expect(authenticate(config, 'bad token', signal, request)).rejects.toThrow('credential')
    expect(request).not.toHaveBeenCalled()
  })

  it('isolates demo accounts without making a network request', async () => {
    const demo = { ...config, demo: true }
    const request = vi.fn(async () => Response.json({}))
    const one = await authenticate(demo, 'demo-one', signal, request)
    const two = await authenticate(demo, 'demo-two', signal, request)
    expect(one.key).not.toBe(two.key)
    await expect(authenticate(demo, 'arbitrary', signal, request)).rejects.toThrow('credential')
    expect(request).not.toHaveBeenCalled()
  })
})
