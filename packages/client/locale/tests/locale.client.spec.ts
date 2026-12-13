import { afterEach, expect, it, vi } from 'vitest'
import { Context } from '@orbit/cordis'
import { stubConfigForm } from '@orbit/client-test-runtime'
import { LocaleRuntime, type LocaleSettings } from '@orbit/client-locale/client'
import { en } from '../src/locales/en.ts'

afterEach(() => { vi.restoreAllMocks() })

it('ignores stored and native preferences and language packs without writing settings', () => {
  const host = stubConfigForm<LocaleSettings>()
  host.publish({ value: { preference: 'pt-BR' } })
  const locale = new LocaleRuntime(new Context(), host.scope, { languages: ['fr'], preference: 'fr' })
  const initial = locale.getLocale()
  expect(initial.active).toBe('en')
  expect(initial.locales.map(item => item.id)).toEqual(['en'])
  const remove = locale.addLanguage({ id: 'fr', label: 'French', fallback: 'en' })
  host.publish({ value: { preference: 'fr' } })
  locale.setLocale('fr')
  locale.register('feature', 'fr', { title: 'Ignored' })()
  expect(locale.bind('feature')('title')).toBe('title')
  remove()
  expect(locale.getSnapshot()).toBe(initial)
  expect(host.listenerCount()).toBe(0)
  expect(host.set).not.toHaveBeenCalled()
})

it('preserves user text and always resolves package descriptions in English', () => {
  const locale = new LocaleRuntime(new Context())
  const input = 'caf\u00e9 · Tokyo'
  expect(locale.resolveText(input)).toBe(input)
  expect(locale.resolveText({ en: 'Account', fr: 'Ignored' })).toBe('Account')
  expect(locale.resolveText({ en: '', fr: 'Ignored' })).toBe('')
})

it('binds a stable function to local and shared English dictionaries', () => {
  const locale = new LocaleRuntime(new Context())
  const t = locale.bind('feature')
  expect(locale.bind('feature')).toBe(t)
  locale.register('common', { en })
  locale.register('feature', 'en', { greeting: 'Welcome {name} {missing}', cancel: 'Dismiss', empty: '' })
  expect(t('greeting', { name: '\u00c9mile' })).toBe('Welcome \u00c9mile {missing}')
  expect(t('cancel')).toBe('Dismiss')
  expect(t('retry')).toBe('Retry')
  expect(t('empty')).toBe('')
  expect(t('unknown.key')).toBe('unknown.key')
  expect(() => locale.register('feature', 'bad id', {})).toThrow('BCP 47')
  expect(() => locale.register('feature', 'EN', {})).toThrow('already has locale')
})

it('publishes only real dictionary changes and ignores stale disposers', () => {
  const locale = new LocaleRuntime(new Context())
  const seen: number[] = []
  const off = locale.subscribe(() => { seen.push(locale.getSnapshot().revision) })
  const dictionary = { title: 'One' }
  const dispose = locale.register('feature', 'en', dictionary)
  dispose()
  locale.register('feature', 'en', dictionary)
  dispose()
  expect(locale.bind('feature')('title')).toBe('One')
  off()
  locale.register('other', 'en', {})
  expect(seen).toEqual([1, 2, 3])
})

it('isolates a faulty subscriber from other outlets', () => {
  const locale = new LocaleRuntime(new Context())
  const fault = new Error('Outlet failed')
  const logger = vi.spyOn(console, 'error').mockImplementation(() => {})
  locale.subscribe(() => { throw fault })
  const other = vi.fn()
  locale.subscribe(other)
  locale.register('common', { en })
  expect(other).toHaveBeenCalledOnce()
  expect(logger).toHaveBeenCalledWith('locale subscriber crashed:', fault)
})
