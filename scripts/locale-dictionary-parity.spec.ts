/** Inspect shipped English dictionary declarations and registrations without executing package code. */
import type { Dirent } from 'node:fs'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

import { SHIPPED_LOCALE_IDS, hasInvisibleLocaleCharacters } from './shipped-locales.ts'

const root = fileURLToPath(new URL('..', import.meta.url))

/** Repo-relative path with `/` separators, so messages and suffix tests match on every OS. */
function relative(file: string): string {
  return file.slice(root.length).replaceAll('\\', '/')
}

/** Every TypeScript source file under each workspace package's `src`, excluding declarations. */
function sourceFiles(): string[] {
  const files: string[] = []
  const packagesRoot = resolve(root, 'packages')
  for (const group of directories(packagesRoot)) {
    for (const pkg of directories(resolve(packagesRoot, group))) {
      walk(resolve(packagesRoot, group, pkg, 'src'), files)
    }
  }
  return files.sort()
}

/** Immediate subdirectory names, or none when the path is not a directory. */
function directories(dir: string): string[] {
  return readEntries(dir).filter(entry => entry.isDirectory()).map(entry => entry.name)
}

/**
 * Directory entries, treating only a genuinely absent directory as empty.
 * Any other failure (`EACCES`, I/O) rethrows: silently reading it as "absent"
 * would narrow the sweep and let the gate pass while checking less.
 * @param dir - absolute directory path.
 * @returns entries, or none when the directory does not exist.
 */
function readEntries(dir: string): Dirent[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

function walk(dir: string, out: string[]): void {
  for (const entry of readEntries(dir)) {
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if ((/\.tsx?$/u.test(entry.name)) && !entry.name.endsWith('.d.ts')) out.push(full)
  }
}

/** Look through `satisfies`/`as`/parenthesized wrappers to the literal. */
function unwrap(node: ts.Expression | undefined): ts.Expression | undefined {
  let current = node
  while (
    current !== undefined
    && (ts.isSatisfiesExpression(current) || ts.isAsExpression(current) || ts.isParenthesizedExpression(current))
  ) {
    current = current.expression
  }
  return current
}

/** Check every property of a dictionary literal, including strings escaped in the source. */
function checkDictionary(literal: ts.ObjectLiteralExpression, site: string, problems: string[]): void {
  if (!literal.properties.length) problems.push(`${site}: empty English dictionary`)
  const seen = new Set<string>()
  for (const entry of literal.properties) {
    if (!ts.isPropertyAssignment(entry) || !ts.isIdentifier(entry.name) && !ts.isStringLiteral(entry.name)) continue
    const key = entry.name.text
    if (seen.has(key)) problems.push(`${site}: duplicate English key ${key}`)
    seen.add(key)
    if (ts.isStringLiteralLike(entry.initializer) && hasInvisibleLocaleCharacters(entry.initializer.text)) {
      problems.push(`${site}: invisible character in ${key}`)
    }
  }
}

/** Extract local declarations and inspect registrations, including shared and imported dictionary maps. */
function inspect(file: string, text: string, requestedMap?: string): {
  problems: string[]
  count: number
  registrations: number
} {
  const problems: string[] = []
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true)
  const locals = new Map<string, ts.Expression>()
  const imported = new Map<string, { path: string; name: string }>()
  const registrations: ts.CallExpression[] = []
  const siteOf = (node: ts.Node) => `${relative(file)}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`
  const collect = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      locals.set(node.name.text, node.initializer)
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const bindings = node.importClause?.namedBindings
      if (bindings && ts.isNamedImports(bindings)) {
        for (const spec of bindings.elements) {
          imported.set(spec.name.text, { path: node.moduleSpecifier.text, name: spec.propertyName?.text ?? spec.name.text })
        }
      }
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 'register' && /(?:^|\.)locale$/u.test(node.expression.expression.getText(source))) {
      registrations.push(node)
    }
    ts.forEachChild(node, collect)
  }
  collect(source)

  const checkMap = (map: ts.ObjectLiteralExpression, site: string): void => {
    const keys: string[] = []
    for (const prop of map.properties) {
      if ((!ts.isShorthandPropertyAssignment(prop) && !ts.isPropertyAssignment(prop))
        || !ts.isIdentifier(prop.name) && !ts.isStringLiteral(prop.name)) {
        problems.push(`${site}: dictionary language must be explicit`)
        continue
      }
      keys.push(prop.name.text)
      const value = ts.isShorthandPropertyAssignment(prop) ? prop.name : unwrap(prop.initializer)
      if (value && ts.isIdentifier(value) && !locals.has(value.text) && !imported.has(value.text)) {
        problems.push(`${site}: missing dictionary declaration for ${value.text}`)
      }
      if (value && ts.isObjectLiteralExpression(value)) checkDictionary(value, site, problems)
    }
    if (keys.join() !== SHIPPED_LOCALE_IDS.join()) problems.push(`${site}: register exactly the English dictionary`)
  }

  let count = 0
  for (const [name, value] of locals) {
    const literal = unwrap(value)
    if (!literal || !ts.isObjectLiteralExpression(literal)) continue
    if (/^(?:en(?:[A-Z].*)?|.*En)$/u.test(name)) {
      checkDictionary(literal, siteOf(literal), problems)
      count++
    }
  }

  if (requestedMap) {
    const literal = unwrap(locals.get(requestedMap))
    if (literal && ts.isObjectLiteralExpression(literal)) checkMap(literal, relative(file))
    else problems.push(`${relative(file)}: missing locale map ${requestedMap}`)
    return { problems, count: 1, registrations: 0 }
  }

  for (const call of registrations) {
    const site = siteOf(call)
    const argument = unwrap(call.arguments[1])
    if (!argument) {
      problems.push(`${site}: missing dictionary`)
    } else if (call.arguments.length === 3) {
      if (!ts.isStringLiteral(argument) || argument.text !== 'en') problems.push(`${site}: register only English`)
      const dict = unwrap(call.arguments[2])
      const value = dict && ts.isIdentifier(dict) ? unwrap(locals.get(dict.text)) : dict
      if (value && ts.isObjectLiteralExpression(value)) checkDictionary(value, site, problems)
      else problems.push(`${site}: unresolved English dictionary`)
    } else {
      const map = ts.isIdentifier(argument) ? unwrap(locals.get(argument.text)) : argument
      if (map && ts.isObjectLiteralExpression(map)) checkMap(map, site)
      else {
        const binding = ts.isIdentifier(argument) ? imported.get(argument.text) : undefined
        if (binding?.path.startsWith('.') && /\.tsx?$/u.test(binding.path)) {
          const path = resolve(dirname(file), binding.path)
          const result = inspect(path, readFileSync(path, 'utf8'), binding.name)
          problems.push(...result.problems)
          count += result.count
        } else problems.push(`${site}: unresolved locale map`)
      }
    }
  }
  if (count && hasInvisibleLocaleCharacters(text)) problems.push(`${relative(file)}: invisible locale character`)
  return { problems, count, registrations: registrations.length }
}

describe('shipped English dictionaries', () => {
  it('checks every package source, including dictionaries shared through constants', () => {
    const files = sourceFiles()
    expect(files.length).toBeGreaterThan(500)
    const problems: string[] = []
    let dictionaries = 0
    let registrations = 0
    for (const file of files) {
      const text = readFileSync(file, 'utf8')
      if (!/\b(?:en|en[A-Z]\w*|\w+En)\b|locale\.register/u.test(text)) continue
      const result = inspect(file, text)
      problems.push(...result.problems)
      dictionaries += result.count
      registrations += result.registrations
    }
    expect(dictionaries).toBeGreaterThan(25)
    expect(registrations).toBeGreaterThan(25)
    expect(problems).toEqual([])
  })

  it('checks the English dictionary exported by a shared map', () => {
    expect(inspect('fixture.ts', "export const shared = { en: { key: 'OK' } }", 'shared').problems).toEqual([])
    expect(inspect('fixture.ts', 'export const shared = { zh: {} }', 'shared').problems.length).toBeGreaterThan(0)
  })

  it.each([
    "ctx.locale.register('a', { fr: { x: 'x' } })",
    "const map = { en: { x: 'ok' }, fr: {} }; ctx.locale.register('a', map)",
    "ctx.locale.register('a', { en: missing })",
    "ctx.locale.register('a', 'fr', { x: 'x' })",
    "export const en = { key: 'a', key: 'b' }",
    "export const en = { key: '\\u200b' }",
  ])('rejects invalid English dictionary source %s', (text) => {
    expect(inspect('fixture.ts', text).problems.length).toBeGreaterThan(0)
  })
})
