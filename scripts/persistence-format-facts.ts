import type { PersistenceArtifact } from './persistence-artifacts.ts'
/** Render historical format references from complete, validated in-tree schemas. */

import { readFileSync } from 'node:fs'
import { basename, join, posix } from 'node:path'
import type { PersistenceFormatEntry, PersistenceFormats } from './persistence-formats.ts'
import { renderPersistenceSchemaDefinitions, renderPersistenceSchemaIndex } from './render-persistence-schema.ts'

type Language = 'en'

function replaceRegion(source: string, name: string, content: string, path: string): string {
  const start = `<!-- persistence-format-${name}:start -->`
  const end = `<!-- persistence-format-${name}:end -->`
  const opening = source.indexOf(start)
  const closing = source.indexOf(end)
  if (opening < 0 || closing < opening || source.indexOf(start, opening + start.length) >= 0
    || source.indexOf(end, closing + end.length) >= 0) throw new Error(`${path}: expected one ${name} factual block`)
  return source.slice(0, opening + start.length) + '\n\n' + content.trim() + '\n\n' + source.slice(closing)
}

function historicalSchema(entry: PersistenceFormatEntry, language: Language): string {
  const schema = basename(entry.schemaPath)
  const introduction = `The [complete machine inventory](${schema}) contains ${entry.inventory.roots.length} roots and ${entry.inventory.types.length} reachable types. Digests include all referenced fields; source names and paths describe the selected historical tree.`
  return [
    '<a id="schema"></a>',
    '## Complete schemas',
    '',
    introduction,
    '',
    renderPersistenceSchemaIndex(entry.inventory, language, [], 3),
    '<details>',
    '<summary>Complete resolved types</summary>',
    '',
    renderPersistenceSchemaDefinitions(entry.inventory, language, () => undefined, 3),
    '</details>',
  ].join('\n')
}

function formatIndex(formats: PersistenceFormats): string {
  const path = (target: string): string => posix.relative('docs/persistence-changes/historical-formats',
    target)
  return [
    '| Format | Source | Reference | Machine schema | Roots / types |',
    '|---|---|---|---|---|',
    ...formats.entries.map((entry) => {
      let source = 'Current checkout'
      if (entry.source !== undefined) {
        if ('tag' in entry.source) source = `\`${entry.source.tag}\``
        else source = `PR #${entry.source.pullRequest}`
      }
      const label = entry.version === formats.currentVersion ? 'Current catalog' : `V${entry.version}`
      return `| ${entry.version} | ${source} | [${label}](${path(entry.document)}) | [JSON](${path(entry.schemaPath)}) | ${entry.inventory.roots.length} / ${entry.inventory.types.length} |`
    }),
  ].join('\n')
}

/**
 * Refresh bounded schema regions and the format index, preserving authored evidence.
 * @param root - repository with the reference documents and factual markers.
 * @param formats - complete validated versions through the current writer.
 * @returns English format references without modifying files.
 */
export function persistenceFormatFactArtifacts(root: string, formats: PersistenceFormats): PersistenceArtifact[] {
  const artifacts: PersistenceArtifact[] = []
  for (const entry of formats.entries.filter(entry => entry.version < formats.currentVersion)) {
    const render = (language: Language): string => {
      const path = entry.document
      return replaceRegion(readFileSync(join(root, path), 'utf8'), 'schema', historicalSchema(entry, language), path)
    }
    artifacts.push({ path: entry.document, content: render('en') })
  }
  const index = 'docs/persistence-changes/historical-formats/README.md'
  const renderIndex = (): string => {
    const path = index
    return replaceRegion(readFileSync(join(root, path), 'utf8'), 'index', formatIndex(formats), path)
  }
  artifacts.push({ path: index, content: renderIndex() })
  return artifacts
}
