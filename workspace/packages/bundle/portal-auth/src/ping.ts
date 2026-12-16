/** Portal identity is established by the enterprise identity service. */
import { OrbitError } from '@orbit/error'
import { createHash } from 'node:crypto'

/** Verified user identity. The storage key never contains an account name. */
export interface Identity {
  display: string
  key: string
}

/** Authentication settings for the portal. */
export interface IdentityConfig {
  userinfoURL: string
  scope: string
  timeoutMs: number
  demo: boolean
  localToken?: string | undefined
}

/**
 * Validate an access token and bind its account to a stable private storage key.
 * @param config - Trusted service settings. Demo identities only work on loopback.
 * @param token - Portal access token without a scheme.
 * @param signal - Connection lifetime.
 * @param request - HTTP transport.
 * @returns Identity for this connection or an authentication failure.
 */
export async function authenticate(
  config: IdentityConfig, token: string, signal: AbortSignal, request = fetch,
): Promise<Identity> {
  if (!token || token.length > 16384 || /\s/u.test(token)) throw new OrbitError('invalid credential', 'PORTAL_AUTH_INVALID')
  if (config.localToken) {
    if (token !== config.localToken) throw new OrbitError('invalid local session', 'PORTAL_AUTH_INVALID')
    return { display: 'Local user', key: createHash('sha256').update('orbit-local-user').digest('hex') }
  }
  let claims: unknown
  if (config.demo) {
    if (!['demo-one', 'demo-two'].includes(token)) throw new OrbitError('invalid demo credential', 'PORTAL_AUTH_INVALID')
    claims = { cssamaccountname: token }
  } else {
    const url = new URL(config.userinfoURL)
    if (url.protocol !== 'https:' || url.username || url.password) throw new OrbitError('invalid identity endpoint', 'PORTAL_CONFIG')
    const response = await request(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      body: new URLSearchParams({ scope: config.scope }),
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(config.timeoutMs)]),
    })
    if (!response.ok) {
      await response.body?.cancel()
      throw new OrbitError('verification failed', 'PORTAL_AUTH_FAILED')
    }
    claims = await response.json()
  }
  if (!claims || typeof claims !== 'object' || !('cssamaccountname' in claims)
    || typeof claims.cssamaccountname !== 'string' || !claims.cssamaccountname.trim()) throw new OrbitError('missing identity', 'PORTAL_IDENTITY_MISSING')
  const account = claims.cssamaccountname.trim()
  const display = 'csdisplayname' in claims && typeof claims.csdisplayname === 'string' ? claims.csdisplayname : account
  const issuer = config.demo ? 'demo' : config.userinfoURL
  return { display, key: createHash('sha256').update(JSON.stringify([issuer, account])).digest('hex') }
}
