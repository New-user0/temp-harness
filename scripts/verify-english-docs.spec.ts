import { expect, it } from 'vitest'
import { nonEnglishResources } from './verify-english-docs.ts'

it('accepts English assets and unrelated source files', () => {
  expect(nonEnglishResources(['README.md', 'src/locale/en.json', 'src/locales/en-US.ts', 'src/locale/index.ts'])).toEqual([])
})

it.each(['guide.fr.md', 'diagram.pt-BR.svg', 'guide.i18n.yaml', 'src/locale/de.json', 'src/locales/ja.ts'])(
  'rejects an extra language resource at %s', (path) => {
    expect(nonEnglishResources([path])).toEqual([path])
  },
)
