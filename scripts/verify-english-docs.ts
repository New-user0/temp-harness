/** Verify tracked documentation and bundled locale resources before publication. */
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

/**
 * Identify translated documentation, pairing records, and non-English locale files.
 * @param files - Git paths relative to the project root.
 * @returns Paths that would distribute a second language.
 */
export function nonEnglishResources(files: readonly string[]): string[] {
  return files.filter((file) => {
    if (/\.i18n\.ya?ml$/u.test(file)) return true
    const doc = /\.(de|es|fr|ja|pt|ru|zh)(?:-[a-z]{2,4})?\.(md|svg)$/iu.test(file)
    const resource = /\/locales?\/([a-z]{2}(?:-[a-z]{2,4})?)\.(?:json|ts)$/iu.exec(file)
    return doc || (resource?.[1] !== undefined && !/^en(?:-|$)/iu.test(resource[1]))
  })
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  const violations = nonEnglishResources(paths.split('\0'))
  if (violations.length > 0) {
    console.error(violations.join('\n'))
    process.exitCode = 1
  }
}
