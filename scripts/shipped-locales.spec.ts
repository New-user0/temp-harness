import { readFileSync } from 'node:fs'
import * as desktop from '../apps/desktop/src/locale.ts'
import { readInstallerLocales } from '../apps/desktop/scripts/installer-locales.mjs'
import { expect, it } from 'vitest'
import { SHIPPED_LOCALE_IDS, hasInvisibleLocaleCharacters } from './shipped-locales.ts'

it.each(['\u200b', '\ufeff'])('rejects an invisible translation character', (character) => {
  expect(hasInvisibleLocaleCharacters(`text${character}text`)).toBe(true)
  expect(hasInvisibleLocaleCharacters('normal text')).toBe(false)
})

it('matches Desktop dictionaries, resolution and installer resources to the shipped catalog', () => {
  const dictionaries = Object.keys(desktop).filter(name => /^[a-z]{2}$/u.test(name)).sort()
  expect(dictionaries).toEqual([...SHIPPED_LOCALE_IDS].sort())
  for (const id of SHIPPED_LOCALE_IDS) {
    expect(desktop.resolveDesktopLocale(id).id).toBe(id)
  }
  expect(desktop.resolveDesktopLocale('fr-FR').id).toBe('en')
  expect(readInstallerLocales().map(locale => locale.id.split('_')[0]).sort()).toEqual(dictionaries)
})

it('rejects invisible characters in the Desktop locale source', () => {
  expect(hasInvisibleLocaleCharacters(readFileSync(new URL('../apps/desktop/src/locale.ts', import.meta.url), 'utf8'))).toBe(false)
})
