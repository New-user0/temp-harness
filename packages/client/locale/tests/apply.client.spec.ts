// @vitest-environment jsdom
import { runInNewContext } from 'node:vm'
import { afterEach, expect, it, vi } from 'vitest'
import { Context } from '@orbit/cordis'
import { SlotRegistry } from '@orbit/client-ui-renderer/client'
import { apply, inject } from '@orbit/client-locale/client'

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('lang')
})

it('binds English dictionaries without a document and rejects an incomplete JavaScript plugin', async () => {
  const ctx = new Context()
  try {
    await ctx.plugin(SlotRegistry).await()
    vi.stubGlobal('document', undefined)
    await ctx.plugin({ inject, apply }).await()
    expect(ctx.locale.bind('common')('retry')).toBe('Retry')
    const initial = ctx.locale.getSnapshot()
    expect(() => {
      runInNewContext('locale.register("feature", {})', { locale: ctx.locale })
    }).toThrow('locale namespace "feature" requires an English dictionary')
    expect(ctx.locale.getSnapshot()).toBe(initial)
  } finally {
    await ctx.fiber.dispose()
  }
})

it('mounts the English interface without a settings form or language picker', async () => {
  const ctx = new Context()
  document.documentElement.lang = 'fr'
  vi.stubGlobal('navigator', { language: 'fr-FR', languages: ['fr-FR'] })
  const bridge = { read: vi.fn(), onChange: vi.fn() }
  vi.stubGlobal('__ORBIT_HARNESS_LOCALE__', bridge)
  try {
    await ctx.plugin(SlotRegistry).await()
    const slots = ctx.get('slots') as SlotRegistry
    const register = vi.spyOn(slots, 'register')
    await ctx.plugin({ inject, apply }).await()
    expect(register).not.toHaveBeenCalled()
    expect(bridge.read).not.toHaveBeenCalled()
    expect(bridge.onChange).toHaveBeenCalledExactlyOnceWith('en')
    expect(document.documentElement.lang).toBe('en')
    expect(ctx.locale.bind('common')('retry')).toBe('Retry')
    expect(ctx.locale.getLocale().locales).toEqual([{ id: 'en', label: 'English' }])
  } finally {
    await ctx.fiber.dispose()
  }
})

it('supports an ordinary browser without native locale services', async () => {
  const ctx = new Context()
  try {
    await ctx.plugin(SlotRegistry).await()
    await ctx.plugin({ inject, apply }).await()
    expect(document.documentElement.lang).toBe('en')
    expect(ctx.locale.getLocale().active).toBe('en')
  } finally {
    await ctx.fiber.dispose()
  }
})
