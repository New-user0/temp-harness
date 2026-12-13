/** Check shipped-language coverage of package metadata and plugin templates without loading plugins. */
import { existsSync, globSync, readFileSync } from 'node:fs'
import { basename, posix, join, resolve } from 'node:path'
import { detailPath } from '../packages/util/plugin-detail/src/document.ts'
import { PRODUCT_PACKAGE_POLICY } from './product-package-policy.ts'
import { SHIPPED_LOCALE_IDS, hasInvisibleLocaleCharacters } from './shipped-locales.ts'
import { collectConfigCatalog } from './gen-config-catalog.ts'

/** Flatten metadata strings and reject values that cannot be translated. */
function strings(value: unknown, key = ''): Record<string, string> {
  if (typeof value === 'string' && value.trim() !== '') return { [key]: value }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${key}: expected non-empty text`)
  return Object.fromEntries(Object.entries(value).flatMap(([name, child]) => Object.entries(strings(child, key ? `${key}.${name}` : name))))
}

/**
 * Check English metadata on every loadable plugin and reject extra shipped languages.
 * @param root - repository or fixture root.
 * @returns actionable missing-file, field and resource diagnostics.
 */
export function localeMetadataProblems(root: string): string[] {
  const files = globSync('packages/**/locale/**/*.json', {
    cwd: root, exclude: ['packages/**/node_modules/**', 'packages/**/lib/**', 'packages/**/tests/**'],
  }).map(file => file.replaceAll('\\', '/')).filter(file => /^[a-z]{2,3}(?:-[a-z0-9]{1,8})*\.json$/iu.test(basename(file)))
  const directories = new Set(files.map(file => posix.dirname(file)))
  for (const entry of collectConfigCatalog(root)) {
    const dir = entry.dir.replaceAll('\\', '/')
    if (PRODUCT_PACKAGE_POLICY[dir]?.category === 'test') continue
    if (entry.kind !== 'config' && entry.kind !== 'no-config') continue
    const directory = `${dir}/locale`
    directories.add(directory)
  }
  const problems = files.filter(file => !SHIPPED_LOCALE_IDS.some(id => basename(file) === `${id}.json`))
    .map(file => `${file}: only English locale resources may ship`)
  if (directories.size === 0) return ['no package locale metadata found']
  for (const directory of [...directories].sort()) {
    try {
      const file = join(root, directory, 'en.json')
      const source = readFileSync(file, 'utf8')
      if (hasInvisibleLocaleCharacters(source) || /\\u(?:200b|feff)/iu.test(source)) throw new Error('en.json: invisible locale character')
      const en = strings(JSON.parse(source))
      if (!en['meta.title']) throw new Error('en.json: missing meta.title')
      const detail = detailPath(en['meta.detail'], `${directory}/en.json: meta.detail`)
      const packageDir = directory.slice(0, directory.lastIndexOf('/locale'))
      if (detail !== undefined && !existsSync(resolve(root, packageDir, detail))) throw new Error(`missing detail resource ${detail}`)
      const description = en['meta.description']
      if (description !== undefined && !/[.!?]$/u.test(description)) {
        problems.push(`${directory}/en.json: meta.description must end with sentence punctuation`)
      }
    } catch (error) {
      problems.push(`${directory}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return problems
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  const problems = localeMetadataProblems(resolve(import.meta.dirname, '..'))
  for (const problem of problems) console.error(problem)
  if (problems.length > 0) process.exitCode = 1
  else console.log('verify-locale-metadata: English package and template metadata is valid.')
}
