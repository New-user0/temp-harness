/** The shipped shared provider converts Office bytes without presentation plugins. */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Context } from '@orbit/cordis'
import Loader from '@orbit/cordis-plugin-loader'
import Include, { applyEntryPatches } from '@orbit/cordis-plugin-include'
import { loadOverlayPatches } from '@orbit/app-boot'
import { brandString } from '@orbit/brand'
import type { OfficeSourceKey, OfficeKitRequest } from '@orbit/office-kit/types'
import * as LibreOfficeProvider from '@orbit/office-kit'
import type { Converter, ConverterOptions } from '@orbit/libreoffice-kit'
import { expect, it, onTestFinished, vi } from 'vitest'

const createConverter = vi.hoisted(() => vi.fn<(options?: ConverterOptions) => Promise<Converter>>())
vi.mock('@orbit/libreoffice-kit', () => ({ createConverter }))

it('loads one shared conversion row and retains caller-owned PDFs after disposal', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'orbit-conversion-loader-'))
  const outputDirectory = await mkdtemp(join(tmpdir(), 'orbit-conversion-outputs-'))
  const ctx = new Context()
  onTestFinished(async () => {
    try { await ctx.fiber.dispose() }
    finally {
      await rm(directory, { recursive: true, force: true })
      await rm(outputDirectory, { recursive: true, force: true })
    }
  })
  const rows = loadOverlayPatches('conversion-test', fileURLToPath(new URL('../cordis.patch.yml', import.meta.url)))
    .flatMap(patch => patch.insert ?? [])
    .filter(row => row.name === '@orbit/office-kit')
  expect(rows.map(row => row.id)).toEqual(['office-kit'])
  const configured = applyEntryPatches(rows, [{ id: 'office-kit', config: { maxConcurrentConversions: 1, outputDirectory } }],
    (message) => { throw new Error(message) }).data
  const configPath = join(directory, 'cordis.yml')
  await writeFile(configPath, JSON.stringify(configured))
  ctx.baseUrl = pathToFileURL(directory).href + '/'
  await ctx.plugin(Loader)
  ctx.loader.builtins.include = Include
  // The Loader resolves the same source-plane module namespace as the test.
  const unexpected = (): never => { throw new Error('Unexpected module loader operation') }
  ctx.loader.internal = {
    version: 'v2', loadCache: new Map(),
    register: unexpected, getOrCreateModuleJob: unexpected, resolveSync: unexpected, load: unexpected,
    async import(specifier: string) {
      if (specifier !== '@orbit/office-kit') throw new Error(`Unexpected plugin: ${specifier}`)
      return LibreOfficeProvider
    },
  }
  await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
  await ctx.loader.await()
  const entry = [...ctx.loader.entries()].find(candidate => candidate.options.id === 'office-kit')!
  await entry.fiber!.await()
  expect(ctx.get('workspaceFiles')).toBeUndefined()
  expect(ctx.get('skills')).toBeUndefined()
  const bytes = await readFile(new URL('./fixtures/document-conversion.docx', import.meta.url))
  const render = vi.fn<Converter['render']>(async ({ inputPath, outputPath }) => {
    expect(await readFile(inputPath)).toEqual(bytes)
    await writeFile(outputPath, '%PDF-1.7\nConversion fixture\n%%EOF\n')
    return { backend: 'native', missingFonts: ['Fixture Serif'] }
  })
  const dispose = vi.fn<Converter['dispose']>().mockResolvedValue(undefined)
  const unused = (): never => { throw new Error('Unexpected converter operation') }
  createConverter.mockResolvedValue({ backend: 'native', render, dispose, renderImages: unused, convert: unused, recalculate: unused })
  let reads = 0
  const request = (key: string): OfficeKitRequest => ({
    extension: 'docx', priority: 'foreground',
    source: { key: brandString<OfficeSourceKey>(key), version: 'fixture', bytes: bytes.length,
      async read(signal, maxBytes) {
        signal.throwIfAborted()
        expect(bytes.length).toBeLessThanOrEqual(maxBytes)
        reads++
        return { bytes: Uint8Array.from(bytes), version: 'fixture' }
      },
    },
  })
  const provider = ctx.officeKit
  expect(provider.outputDirectory).toBe(outputDirectory)
  const [first, second] = await Promise.all([provider.convert(request('first')), provider.convert(request('second'))])
  expect(reads).toBe(2)
  expect(Buffer.from(first.pdf).subarray(0, 5).toString()).toBe('%PDF-')
  expect(first.cacheKey).toBe(second.cacheKey)
  expect(first.pdf).toEqual(second.pdf)
  expect(first.pdf).not.toBe(second.pdf)
  expect(first.missingFonts).not.toBe(second.missingFonts)
  first.pdf.fill(0)
  first.missingFonts.push('caller-owned')
  const cached = await provider.convert(request('first'))
  expect(reads).toBe(2)
  expect(render).toHaveBeenCalledTimes(1)
  expect(cached.pdf).toEqual(second.pdf)
  expect(cached.missingFonts).toEqual(second.missingFonts)
  await ctx.fiber.dispose()
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(Buffer.from(cached.pdf).subarray(0, 5).toString()).toBe('%PDF-')
  await expect(provider.convert(request('first'))).rejects.toMatchObject({ code: 'unavailable' })
})
