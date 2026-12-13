import { SHIPPED_LOCALE_IDS } from '../../../scripts/shipped-locales.ts'
import { describe, expect, it } from 'vitest'
import { en, formatDesktopMessage, resolveDesktopLocale } from '../src/locale.ts'

describe('English desktop messages', () => {
  it('keeps English for stale renderer preferences and foreign operating-system languages', () => {
    expect(SHIPPED_LOCALE_IDS).toEqual(['en'])
    for (const hint of [undefined, 'en-US', 'zh-CN', 'de-DE', 'ja']) {
      expect(resolveDesktopLocale(hint)).toEqual({ id: 'en', messages: en })
    }
  })

  it('formats named values without consuming unknown placeholders', () => {
    expect(formatDesktopMessage('{name}@{version} {missing}', { name: 'plugin', version: '1.2.3' }))
      .toBe('plugin@1.2.3 {missing}')
  })
})
