/** Node-side Session preparation for browser Preview data overlays. */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { isSessionFormatJsonObject, parseSessionFormatLogFilename, SessionFormatError, sessionFormatLogFilename } from '@orbit/session-format'
import { createSessionFormatCatalogWithChildren, historicalSessionFormatCatalog, sessionFormatCatalog } from '@orbit/session-format-catalog'
import { historicalChildCatalogSource } from '@orbit/session-format-v3-to-v4'
import { packVfsOverlay, type ImageTree, type PackOverlayResult } from './pack.ts'
import type { ImageFiles } from './transform-image.ts'

interface PreviewSession {
  readonly path: string
  readonly directory: string
  readonly id: string
  readonly version: number
  readonly bytes: Uint8Array
}

/**
 * Pack Preview data with strictly validated current Session successors prepared in Node.
 * Committed fixture files remain in the overlay. The newest raw generation of each Session
 * is restored under the runtime basename. Future, malformed, and unsupported selected data refuse the pack.
 * @param trees - Ordered source trees under the Preview's home and workspace mounts.
 * @returns Deterministic overlay containing unchanged inputs and final current successors.
 * @throws SessionFormatError if two source names identify the same Session generation.
 */
export function packPreviewFixture(trees: readonly ImageTree[]): PackOverlayResult {
  const original = packVfsOverlay(trees)
  const successors = new Map<string, string | Uint8Array>()
  const sources = selectedSessions(original.files).map((source) => {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(source.bytes)
    if (!text.endsWith('\n')) throw new Error(`preview fixture: ${source.path} has a torn physical tail`)
    const [headerLine = '', ...rows] = text.slice(0, -1).split('\n')
    const header: unknown = JSON.parse(headerLine)
    if (!isSessionFormatJsonObject(header) || header['version'] !== source.version || header['id'] !== source.id) {
      throw new Error(`preview fixture: ${source.path} disagrees with its Session header`)
    }
    const catalog = source.version <= 3 ? historicalSessionFormatCatalog : sessionFormatCatalog
    const restore = catalog.createRestore(header, { recovery: 'strict', validation: 'current' })
    const events: unknown[] = rows.map(row => JSON.parse(row) as unknown)
    for (const event of events) restore.decodeRow(event)
    return { ...source, header, events, artifact: restore.finish() }
  })
  for (const source of sources) {
    const target = posix.join(source.directory, sessionFormatLogFilename(sessionFormatCatalog.currentVersion))
    if (source.version === sessionFormatCatalog.currentVersion) {
      if (source.path !== target) successors.set(target, source.bytes)
      continue
    }
    const children = sources.filter(child => posix.dirname(child.directory) === posix.dirname(source.directory)
      && child.artifact.header.parentSession === source.id && child.artifact.header.origin === 'subagent')
      .map(child => ({ ...historicalChildCatalogSource(child.artifact), sourcePath: child.path }))
    const restore = createSessionFormatCatalogWithChildren(children).createRestore(source.header, { recovery: 'strict', validation: 'current' })
    for (const event of source.events) restore.decodeRow(event)
    const artifact = restore.finish()
    const encodedHeader = sessionFormatCatalog.encodeCurrentHeader(artifact.header, artifact.inheritedEventCount)
    const encodedEvents = artifact.events.map(event => sessionFormatCatalog.encodeCurrentEvent(event))
    const verification = sessionFormatCatalog.createRestore(encodedHeader, { recovery: 'strict', validation: 'current' })
    for (const event of encodedEvents) verification.decodeRow(event)
    verification.finish()
    successors.set(target, [encodedHeader, ...encodedEvents].map(row => JSON.stringify(row) + '\n').join(''))
  }
  if (successors.size === 0) return original
  const directory = mkdtempSync(join(tmpdir(), 'orbit-preview-sessions-'))
  try {
    for (const [imagePath, content] of successors) {
      const path = join(directory, imagePath.slice('home/sessions/'.length))
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, content, { flag: 'wx' })
    }
    return packVfsOverlay([...trees, { mount: 'home/sessions', directory }])
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

function selectedSessions(files: ImageFiles): readonly PreviewSession[] {
  const selected = new Map<string, PreviewSession>()
  for (const [path, bytes] of Object.entries(files)) {
    const match = /^home\/sessions\/[^/]+\/([^/]+)\/((?:orbit-)?session(?:\..*)?\.jsonl(?:\.zstd)?)$/u.exec(path)
    if (match === null) continue
    // Repository fixtures retain session[.vN].jsonl. Only the preview importer maps them to Orbit storage.
    const filename = match[2] as string
    const runtimeName = filename.replace(/^session/u, 'orbit-session')
    const version = parseSessionFormatLogFilename(runtimeName)
    if (version === undefined) throw new Error(`preview fixture: ${path} must name a canonical raw Session generation`)
    const directory = posix.dirname(path)
    if (filename !== runtimeName && Object.hasOwn(files, posix.join(directory, runtimeName))) {
      throw new SessionFormatError(`preview fixture: ${path} duplicates ${runtimeName}. Supply one source file per Session generation.`)
    }
    const previous = selected.get(directory)
    if (previous === undefined || previous.version < version) {
      selected.set(directory, { path, directory, id: match[1] as string, version, bytes })
    }
  }
  return [...selected.values()]
}
