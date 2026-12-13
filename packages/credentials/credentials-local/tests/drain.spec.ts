import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@orbit/cordis'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { credentialKey, credentialRef } from '@orbit/credentials'
import { writeFileAtomic } from '@orbit/atomic-write'
import { LocalCredentialProvider } from '../src/index.ts'

// The atomic write is the gated asynchronous hold point inside a queued
// write; gating it makes the dispose-versus-queued-write race fully
// deterministic. The lock helper passes through so the gated operation still
// runs inside its real acquire/release cycle.
vi.mock('@orbit/atomic-write', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@orbit/atomic-write')>()
  return { ...actual, writeFileAtomic: vi.fn<typeof actual.writeFileAtomic>().mockResolvedValue(undefined) }
})

function holdWrite() {
  const entered = Promise.withResolvers<undefined>()
  const pending = Promise.withResolvers<undefined>()
  vi.mocked(writeFileAtomic).mockImplementationOnce(() => {
    entered.resolve(undefined)
    return pending.promise
  })
  const release = () => { pending.resolve(undefined) }
  cleanups.push(async () => { release() })
  return { entered: entered.promise, release }
}

const KEY = credentialRef('ORBIT_HARNESS_CRED_DRAIN_A')
const OTHER = credentialRef('ORBIT_HARNESS_CRED_DRAIN_B')
const RECORD = credentialKey('llm-drain', 'alpha')
const OTHER_RECORD = credentialKey('llm-drain', 'beta')

const cleanups: Array<() => Promise<void>> = []

afterEach(async () => {
  vi.mocked(writeFileAtomic).mockReset().mockResolvedValue(undefined)
  while (cleanups.length > 0) await cleanups.pop()!()
})

describe('write-drain teardown', () => {
  it('lets the in-flight write land and fails the queued one after disposal', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'orbit-credentials-drain-'))
    cleanups.push(() => rm(dir, { recursive: true, force: true }))
    const ctx = new Context()
    const fiber = ctx.plugin(LocalCredentialProvider, { path: join(dir, '.credentials.yaml'), watch: false })
    await fiber
    const service = ctx.credentials

    const write = holdWrite()
    const first = service.set(KEY, 'one')
    await write.entered
    // Attach the rejection handler up front: the queued write fails while the
    // drain is still awaited, before any later `await expect` could run.
    const secondRejects = expect(service.set(OTHER, 'two')).rejects.toThrow(/disposed before the queued/)
    const disposal = fiber.dispose()
    await vi.waitFor(() => { expect(service instanceof LocalCredentialProvider && service['closed']).toBe(true) })
    write.release()
    await disposal

    await expect(first).resolves.toBeUndefined()
    await secondRejects
    expect(await service.resolve(KEY)).toEqual({ value: 'one', source: 'file' })
    expect(await service.resolve(OTHER)).toBeUndefined()
  })

  it('fails a queued record write after disposal on the same terms', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'orbit-credentials-drain-record-'))
    cleanups.push(() => rm(dir, { recursive: true, force: true }))
    const ctx = new Context()
    const fiber = ctx.plugin(LocalCredentialProvider, { path: join(dir, '.credentials.yaml'), watch: false })
    await fiber
    const service = ctx.credentials

    const write = holdWrite()
    const first = service.modifyRecord(RECORD, () => Promise.resolve({ kind: 'grant', payload: { v: 1 } }))
    await write.entered
    const queuedModify = expect(service.modifyRecord(OTHER_RECORD, () => Promise.resolve({ kind: 'api-key' })))
      .rejects.toThrow(/disposed before the queued/)
    const queuedDelete = expect(service.deleteRecord(OTHER_RECORD)).rejects.toThrow(/disposed before the queued/)
    const disposal = fiber.dispose()
    await vi.waitFor(() => { expect(service instanceof LocalCredentialProvider && service['closed']).toBe(true) })
    write.release()
    await disposal

    await expect(first).resolves.toEqual({ kind: 'grant', payload: { v: 1 } })
    await queuedModify
    await queuedDelete
    expect(await service.readRecord(OTHER_RECORD)).toBeUndefined()
  })
})
