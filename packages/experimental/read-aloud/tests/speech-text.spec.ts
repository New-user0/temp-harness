/** Which parts of reply Markdown are read aloud. */
import { expect, it } from 'vitest'
import { speechText } from '../src/speech-text.ts'

it('turns headings, paragraphs, quotes and list items into one line each', () => {
  expect(speechText('# Heading\n\nFirst paragraph.\n\n> Quoted text\n\n- One\n- Two\n\n1. Three\n')).toBe('Heading\nFirst paragraph.\nQuoted text\nOne\nTwo\nThree')
})

it('keeps the text of emphasis, links and inline code and drops markup the parser left unpaired', () => {
  expect(speechText('Run `pnpm test`, see [docs](https://example.com), this is **important**, *emphasized*, ~~removed~~.')).toBe('Run pnpm test, see docs, this is important, emphasized, removed.')
  expect(speechText('Unclosed **markup and __init__ plus ~~tilde')).toBe('Unclosed markup and init plus tilde')
  expect(speechText('See [reference][ref].\n\n[ref]: https://example.com')).toBe('See reference.')
})

it('leaves out code blocks, tables, images, HTML, rules, block formulas and footnotes', () => {
  const markdown = [
    'Start.', '```sh\nrm -rf build\n```', '| Key | Value |\n| --- | --- |\n| a | 1 |', '![Photo](a.png)', '<details>Hidden</details>', '---',
    '$$\nE = mc^2\n$$', 'End[^1].', '[^1]: Footnote',
  ].join('\n\n')
  expect(speechText(markdown)).toBe('Start.\nEnd.')
  expect(speechText('```ts\nconst a = 1\n```')).toBe('')
})

it('reads a short inline formula as written and skips a long one', () => {
  expect(speechText('The equation $E = mc^2$ is short.')).toBe('The equation E = mc^2 is short.')
  expect(speechText('This $\\int_0^1 x^2 \\, dx = \\frac{1}{3}$ is long.')).toBe('This  is long.')
  // Punctuation inside a kept formula is no markup: the underscores and asterisks are read, not paired.
  expect(speechText('Subscripts $a_1 * b_2 * c_3$ read aloud.')).toBe('Subscripts a_1 * b_2 * c_3 read aloud.')
  expect(speechText('Inline $$E = mc^2$$ also omitted.')).toBe('Inline  also omitted.')
})

it('reads a dollar as a formula delimiter only outside code and HTML, and only in pairs', () => {
  expect(speechText('Run `echo $HOME $PATH` now.')).toBe('Run echo $HOME $PATH now.')
  expect(speechText('```sh\necho $A $B\n```\n\nPrices are \\$5 and \\$10.')).toBe('Prices are $5 and $10.')
  expect(speechText('Only one $ sign.\n\nAnother $ sign.')).toBe('Only one $ sign.\nAnother $ sign.')
  expect(speechText('<kbd>$x$</kbd> then $y$ read aloud.')).toBe('x then y read aloud.')
  expect(speechText('<div>\n$x$\n</div>\n\nthen $y$ read aloud.')).toBe('then y read aloud.')
})

it('keeps amounts of money as text and still finds a formula beside them', () => {
  const plans = 'Plan A costs $20 per month while plan B costs $35.'
  expect(speechText(plans)).toBe(plans)
  expect(speechText('Plan A costs $20, Plan B costs $35.')).toBe('Plan A costs $20, Plan B costs $35.')
  expect(speechText('Between $5-$10 each, or US$5 and CA$7.')).toBe('Between $5-$10 each, or US$5 and CA$7.')
  expect(speechText('It costs $5 and the formula $x$ shows it.')).toBe('It costs $5 and the formula x shows it.')
  // Dollars padded with spaces on the inside delimit no formula.
  expect(speechText('Write $ x + y $ literally.')).toBe('Write $ x + y $ literally.')
})

it('treats a source line break as spacing and a hard break as a new line', () => {
  expect(speechText('First line\nSecond line')).toBe('First line Second line')
  expect(speechText('First line  \nSecond line')).toBe('First line\nSecond line')
  expect(speechText('\n\n')).toBe('')
})
