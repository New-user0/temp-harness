/** Platform client identity headers derived from one call's metadata. */
import { expect, it } from 'vitest'
import { platformClientHeaders } from '../src/client-metadata.ts'

it.each([
  ['darwin', 'desktop-mac'], ['win32', 'desktop-win'], ['linux', 'desktop-linux'], [null, 'web'],
] as const)('maps %s to %s and leaves the bundle ID empty', (platform, expected) => {
  expect(platformClientHeaders(platform, { version: '1.2.3', locale: 'zh-CN', timezoneOffsetSeconds: 28_800 })).toEqual({
    'x-client-bundle-id': '', 'x-client-platform': expected, 'x-client-version': '1.2.3',
    'x-client-locale': 'en_US', 'x-client-timezone-offset': '28800',
  })
})

it('requests English regardless of the client language', () => {
  const locale = (value: string): string | undefined =>
    platformClientHeaders(null, { version: 'v', locale: value, timezoneOffsetSeconds: 0 })['x-client-locale']
  expect(locale('zh')).toBe('en_US')
  expect(locale('ZH_hans')).toBe('en_US')
  for (const value of ['ja', 'ja-JP', 'en', 'en-US', 'fr-FR', 'English', '', 'zhx']) expect(locale(value)).toBe('en_US')
})
