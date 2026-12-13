/** A presenter writes each key in English its dictionaries hold, with the values it passes filled in. */
import { expect, it } from 'vitest'
import { accountText } from '../src/text.ts'

const text = accountText({
  en: { status: 'Connected', signedIn: 'Signed in as {name} in {org}.' },
})

it('renders a key in English', () => {
  expect(text('status')).toEqual({ en: 'Connected' })
})

it('fills each placeholder with its value and leaves one without a value as written', () => {
  expect(text('signedIn', { name: 'Ada', org: 'Acme' })).toEqual({ en: 'Signed in as Ada in Acme.' })
  expect(text('signedIn', { name: 'Ada' })).toEqual({ en: 'Signed in as Ada in {org}.' })
})
