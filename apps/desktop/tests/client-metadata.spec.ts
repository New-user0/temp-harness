import { afterEach, expect, it, vi } from 'vitest'
import { desktopClientMetadata, desktopClientVersion } from '../src/client-metadata.ts'

afterEach(() => { vi.unstubAllEnvs() })

it('reports the inlined client build version and English even for a stale language hint', () => {
  vi.stubEnv('ORBIT_HARNESS_CLIENT_VERSION', '1.2.3')
  expect(desktopClientVersion()).toBe('1.2.3')
  expect(desktopClientMetadata('zh-CN')).toMatchObject({ version: '1.2.3', locale: 'en',
    timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 })
})

it('refuses a build that carries no client version instead of guessing one', () => {
  vi.stubEnv('ORBIT_HARNESS_CLIENT_VERSION', undefined)
  expect(() => desktopClientVersion()).toThrow(/ORBIT_HARNESS_CLIENT_VERSION/)
  vi.stubEnv('ORBIT_HARNESS_CLIENT_VERSION', '')
  expect(() => desktopClientMetadata('en')).toThrow(/ORBIT_HARNESS_CLIENT_VERSION/)
})
