/**
 * The identity, timestamp, link, mutation, and durability-sink guarantees
 * MemoryVfs owes its consumers, asserted directly rather than through the
 * `node:fs` bridge.
 *
 * `orbit-fs-local` builds a version token from `dev:ino:size:mtimeNs:ctimeNs` and
 * refuses a write whose token moved since it read. Two properties carry that:
 * `ino` identifies the entry at a path, and `mtimeMs` moves on every write. The
 * timestamp cases freeze the clock, because these writes are in memory and two
 * revisions routinely land in the same millisecond — a real-clock test passes
 * whether or not the strict increment exists.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryVfs } from '../../src/storage/memory.ts'
import type { VfsBigIntStats, VfsMutation, VfsMutationSink, VfsStats } from '../../src/storage/types.ts'

const identity = (vfs: MemoryVfs, path: string): bigint =>
  (vfs.statSync(path, { bigint: true }) as VfsBigIntStats).ino

const linkCount = (vfs: MemoryVfs, path: string): bigint =>
  (vfs.statSync(path, { bigint: true }) as VfsBigIntStats).nlink

const modified = (vfs: MemoryVfs, path: string): number => (vfs.statSync(path) as VfsStats).mtimeMs

afterEach(() => { vi.restoreAllMocks() })

describe('entry identity', () => {
  it('distinguishes paths and holds each identity across repeated stats', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/one.txt', 'one')
    vfs.seed('/orbit/two.txt', 'two')
    const first = identity(vfs, '/orbit/one.txt')
    expect(identity(vfs, '/orbit/two.txt')).not.toBe(first)
    expect(identity(vfs, '/orbit/one.txt')).toBe(first)
  })

  it('forgets the identities under a directory removed as a subtree', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/skills/git/SKILL.md', '# git\n')
    const before = identity(vfs, '/orbit/skills/git/SKILL.md')
    vfs.rmSync('/orbit/skills', { recursive: true })
    vfs.seed('/orbit/skills/git/SKILL.md', '# git rebuilt\n')
    expect(identity(vfs, '/orbit/skills/git/SKILL.md')).not.toBe(before)
  })

  it('moves the source identity when a file replaces another path', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/from.txt', 'moved')
    vfs.seed('/orbit/to.txt', 'replaced')
    const [source, destination] = [identity(vfs, '/orbit/from.txt'), identity(vfs, '/orbit/to.txt')]
    vfs.renameSync('/orbit/from.txt', '/orbit/to.txt')
    const renamed = identity(vfs, '/orbit/to.txt')
    expect(vfs.readFileSync('/orbit/to.txt', 'utf8')).toBe('moved')
    expect([renamed === source, renamed === destination]).toEqual([true, false])
  })
})

describe('modification time', () => {
  it('hydrates explicit metadata without confusing timestamps with permission bits', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/restored', 'value', { mode: 0o600, mtimeMs: 1_600_000_000_000 })
    vfs.seedDirectory('/orbit/restored-directory', { mode: 0o700, mtimeMs: 1_600_000_000_001 })
    const stats = vfs.statSync('/orbit/restored') as VfsStats
    const directory = vfs.statSync('/orbit/restored-directory') as VfsStats
    expect([stats.mode & 0o777, stats.mtimeMs]).toEqual([0o600, 1_600_000_000_000])
    expect([directory.mode & 0o777, directory.mtimeMs]).toEqual([0o700, 1_600_000_000_001])
  })

  it('advances on every write even while the clock stands still', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/log.jsonl', 'first\n')
    const seeded = modified(vfs, '/orbit/log.jsonl')
    vfs.writeFileSync('/orbit/log.jsonl', 'second\n')
    const written = modified(vfs, '/orbit/log.jsonl')
    vfs.appendFileSync('/orbit/log.jsonl', 'third\n')
    const appended = modified(vfs, '/orbit/log.jsonl')
    vfs.truncateSync('/orbit/log.jsonl', 6)
    const truncated = modified(vfs, '/orbit/log.jsonl')
    expect([written > seeded, appended > written, truncated > appended]).toEqual([true, true, true])
    // One millisecond per revision: the increment is the minimum that separates
    // two tokens, not a coarser bump that would skew a real timestamp.
    expect(truncated - seeded).toBe(3)
  })

  it('takes the clock once the clock has passed the entry', () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/log.jsonl', 'first\n')
    clock.mockReturnValue(1_700_000_005_000)
    vfs.writeFileSync('/orbit/log.jsonl', 'second\n')
    expect(modified(vfs, '/orbit/log.jsonl')).toBe(1_700_000_005_000)
  })

  it('extends truncation with zero bytes', async () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/file', new Uint8Array([1, 2]))
    vfs.truncateSync('/orbit/file', 5)
    expect([...vfs.readFileSync('/orbit/file') as Uint8Array]).toEqual([1, 2, 0, 0, 0])
    const handle = vfs.open('/orbit/file', 'r+')
    await handle.truncate(7)
    expect([...vfs.readFileSync('/orbit/file') as Uint8Array]).toEqual([1, 2, 0, 0, 0, 0, 0])
  })

  it('advances a directory only when its immediate entry set changes', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    const vfs = new MemoryVfs()
    vfs.seedDirectory('/orbit/workspace')
    const empty = modified(vfs, '/orbit/workspace')
    vfs.writeFileSync('/orbit/workspace/file.txt', 'one')
    const created = modified(vfs, '/orbit/workspace')
    vfs.writeFileSync('/orbit/workspace/file.txt', 'two')
    const rewritten = modified(vfs, '/orbit/workspace')
    vfs.rmSync('/orbit/workspace/file.txt')
    const removed = modified(vfs, '/orbit/workspace')
    expect([created > empty, rewritten === created, removed > rewritten]).toEqual([true, true, true])
  })
})

describe('mutation publication', () => {
  it('publishes only committed runtime changes and keeps image seeding silent', () => {
    const vfs = new MemoryVfs()
    const mutations: VfsMutation[] = []
    vfs.subscribe((mutation) => { mutations.push(mutation) })
    vfs.seed('/orbit/seeded.txt', 'seeded')
    expect(mutations).toEqual([])
    vfs.writeFileSync('/orbit/seeded.txt', 'changed')
    vfs.mkdirSync('/orbit/created')
    vfs.chmodSync('/orbit/created', 0o700)
    vfs.renameSync('/orbit/seeded.txt', '/orbit/renamed.txt')
    vfs.rmSync('/orbit/created', { recursive: true })
    expect(mutations.map(mutation => ({
      kind: mutation.kind,
      path: mutation.path,
      ...mutation.kind === 'write' ? { entryChanged: mutation.entryChanged } : {},
      ...mutation.kind === 'chmod' ? { mode: mutation.mode } : {},
    }))).toEqual([
      { kind: 'write', path: '/orbit/seeded.txt', entryChanged: false },
      { kind: 'mkdir', path: '/orbit/created' },
      { kind: 'chmod', path: '/orbit/created', mode: 0o700 },
      { kind: 'remove', path: '/orbit/seeded.txt' },
      { kind: 'write', path: '/orbit/renamed.txt', entryChanged: true },
      { kind: 'remove', path: '/orbit/created' },
    ])
    const renamed = mutations[4]
    expect(renamed?.kind === 'write' && new TextDecoder().decode(renamed.bytes)).toBe('changed')
    expect(() => { vfs.writeFileSync('/missing/file', 'no') }).toThrow(/ENOENT/)
    expect(mutations).toHaveLength(6)
  })

  it('contains a faulty observer and lets disposal stop later notifications', () => {
    const vfs = new MemoryVfs()
    vfs.seedDirectory('/orbit')
    const reported = vi.spyOn(console, 'error').mockImplementation(() => {})
    const first = vfs.subscribe(() => { throw new Error('observer failed') })
    const seen: string[] = []
    const second = vfs.subscribe((mutation) => { seen.push(mutation.path) })
    vfs.writeFileSync('/orbit/one', '1')
    first()
    second()
    vfs.writeFileSync('/orbit/two', '2')
    expect(seen).toEqual(['/orbit/one'])
    expect(reported).toHaveBeenCalledOnce()
  })

  it('feeds the same complete mutations to a durable sink and live subscribers', async () => {
    const recorded: VfsMutation[] = []
    let flushes = 0
    const sink: VfsMutationSink = {
      record: (mutation) => { recorded.push(mutation) },
      flush: async () => { flushes += 1 },
    }
    const vfs = new MemoryVfs({ sink })
    vfs.seedDirectory('/orbit')
    const observed: VfsMutation[] = []
    vfs.subscribe((mutation) => { observed.push(mutation) })
    vfs.writeFileSync('/orbit/log', 'a')
    vfs.appendFileSync('/orbit/log', 'bc')
    await vfs.flush()
    expect(observed).toEqual(recorded)
    expect(observed[0]).toBe(recorded[0])
    expect(recorded[0]).toMatchObject({ kind: 'write', path: '/orbit/log', mode: 0o644, entryChanged: true })
    expect(recorded[1]).toMatchObject({ kind: 'write', path: '/orbit/log', mode: 0o644, entryChanged: false, appendedFrom: 1 })
    expect(recorded[1]?.kind === 'write' && new TextDecoder().decode(recorded[1].bytes)).toBe('abc')
    expect(flushes).toBe(1)
  })

  it('publishes descriptor writes at the file identity current path', () => {
    const mutations: VfsMutation[] = []
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/source', 'old')
    const descriptor = vfs.openFileSync('/orbit/source', 'r+')
    vfs.subscribe((mutation) => { mutations.push(mutation) })
    vfs.renameSync('/orbit/source', '/orbit/destination')
    mutations.length = 0
    descriptor.write(0, new TextEncoder().encode('new'))
    expect(mutations.map(mutation => mutation.path)).toEqual(['/orbit/destination'])
    expect(vfs.readFileSync('/orbit/destination', 'utf8')).toBe('new')
    vfs.unlinkSync('/orbit/destination')
    mutations.length = 0
    descriptor.write(0, new TextEncoder().encode('detached'))
    expect(mutations).toEqual([])
    expect(new TextDecoder().decode(descriptor.read(0, descriptor.stat().size))).toBe('detached')
  })

  it('reports the path identity through a BigInt file handle stat', async () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/session.lock', '')
    const handle = vfs.open('/orbit/session.lock', 'w')
    const held = await handle.stat({ bigint: true }) as VfsBigIntStats
    const current = vfs.statSync('/orbit/session.lock', { bigint: true }) as VfsBigIntStats

    expect([held.dev, held.ino]).toEqual([current.dev, current.ino])
    await handle.chmod(0o600)
    expect((vfs.statSync('/orbit/session.lock') as VfsStats).mode & 0o777).toBe(0o600)
    await handle.close()
  })

  it('decomposes a directory rename into replayable destination state', () => {
    const recorded: VfsMutation[] = []
    const vfs = new MemoryVfs({
      sink: { record: (mutation) => { recorded.push(mutation) }, flush: () => Promise.resolve() },
    })
    vfs.seedDirectory('/orbit/staging/nested', { mode: 0o700 })
    vfs.seed('/orbit/staging/nested/file', 'value', { mode: 0o600 })
    vfs.renameSync('/orbit/staging', '/orbit/published')

    expect(recorded.map(mutation => [mutation.kind, mutation.path])).toEqual([
      ['remove', '/orbit/staging'],
      ['mkdir', '/orbit/published'],
      ['mkdir', '/orbit/published/nested'],
      ['write', '/orbit/published/nested/file'],
    ])
    expect(recorded[3]).toMatchObject({ kind: 'write', mode: 0o600, entryChanged: true })
    expect(recorded[3]?.kind === 'write' && new TextDecoder().decode(recorded[3].bytes)).toBe('value')
  })
})

describe('directory rename', () => {
  it('rejects file, non-empty directory, and missing-parent destinations before mutation', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/source/nested/file', 'source')
    vfs.seed('/orbit/file', 'destination')
    vfs.seed('/orbit/non-empty/child', 'destination')
    const mutations: VfsMutation[] = []
    vfs.subscribe((mutation) => { mutations.push(mutation) })

    expect(() => { vfs.renameSync('/orbit/source', '/orbit/file') })
      .toThrow(expect.objectContaining({ code: 'ENOTDIR' }))
    expect(() => { vfs.renameSync('/orbit/source', '/orbit/non-empty') })
      .toThrow(expect.objectContaining({ code: 'ENOTEMPTY' }))
    expect(() => { vfs.renameSync('/orbit/source', '/missing/destination') })
      .toThrow(expect.objectContaining({ code: 'ENOENT' }))

    expect(vfs.readFileSync('/orbit/source/nested/file', 'utf8')).toBe('source')
    expect(vfs.readFileSync('/orbit/file', 'utf8')).toBe('destination')
    expect(vfs.readFileSync('/orbit/non-empty/child', 'utf8')).toBe('destination')
    expect(mutations).toEqual([])
  })

  it('replaces an empty directory with the source subtree', () => {
    const vfs = new MemoryVfs()
    vfs.seedDirectory('/orbit/source/nested', { mode: 0o700 })
    vfs.seed('/orbit/source/nested/file', 'source')
    vfs.seedDirectory('/orbit/destination', { mode: 0o711 })

    vfs.renameSync('/orbit/source', '/orbit/destination')

    expect(vfs.existsSync('/orbit/source')).toBe(false)
    expect(vfs.readFileSync('/orbit/destination/nested/file', 'utf8')).toBe('source')
    expect((vfs.statSync('/orbit/destination') as VfsStats).mode & 0o777).toBe(0o755)
    expect((vfs.statSync('/orbit/destination/nested') as VfsStats).mode & 0o777).toBe(0o700)
  })
})

describe('hard links', () => {
  it('shares identity, bytes, and mode until one name is removed', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/session.jsonl', 'committed\n')
    vfs.linkSync('/orbit/session.jsonl', '/orbit/session-latest.jsonl')
    vfs.linkSync('/orbit/session-latest.jsonl', '/orbit/session-archive.jsonl')
    expect(identity(vfs, '/orbit/session-latest.jsonl')).toBe(identity(vfs, '/orbit/session.jsonl'))
    expect(linkCount(vfs, '/orbit/session.jsonl')).toBe(3n)
    expect(vfs.readFileSync('/orbit/session-latest.jsonl', 'utf8')).toBe('committed\n')
    const changedPaths: string[] = []
    vfs.subscribe((mutation) => { changedPaths.push(mutation.path) })
    vfs.appendFileSync('/orbit/session.jsonl', 'appended\n')
    expect(changedPaths).toEqual([
      '/orbit/session.jsonl',
      '/orbit/session-latest.jsonl',
      '/orbit/session-archive.jsonl',
    ])
    expect(vfs.readFileSync('/orbit/session.jsonl', 'utf8')).toBe('committed\nappended\n')
    expect(vfs.readFileSync('/orbit/session-latest.jsonl', 'utf8')).toBe('committed\nappended\n')
    vfs.chmodSync('/orbit/session-latest.jsonl', 0o600)
    expect((vfs.statSync('/orbit/session.jsonl') as VfsStats).mode & 0o777).toBe(0o600)
    vfs.unlinkSync('/orbit/session-latest.jsonl')
    expect(linkCount(vfs, '/orbit/session.jsonl')).toBe(2n)
    vfs.unlinkSync('/orbit/session-archive.jsonl')
    expect(linkCount(vfs, '/orbit/session.jsonl')).toBe(1n)
    expect(vfs.readFileSync('/orbit/session.jsonl', 'utf8')).toBe('committed\nappended\n')
  })

  it('treats rename between names of the same node as a no-op', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/source', 'value')
    vfs.linkSync('/orbit/source', '/orbit/alias')
    const mutations: VfsMutation[] = []
    vfs.subscribe((mutation) => { mutations.push(mutation) })

    vfs.renameSync('/orbit/source', '/orbit/alias')

    expect(vfs.readFileSync('/orbit/source', 'utf8')).toBe('value')
    expect(vfs.readFileSync('/orbit/alias', 'utf8')).toBe('value')
    expect(linkCount(vfs, '/orbit/source')).toBe(2n)
    expect(mutations).toEqual([])
  })

  it('retargets linked names through file replacement and directory moves', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/replacement', 'replacement')
    vfs.seed('/orbit/target', 'old')
    vfs.linkSync('/orbit/target', '/orbit/target-alias')
    const replaced = vfs.openFileSync('/orbit/target', 'r+')
    vfs.renameSync('/orbit/replacement', '/orbit/target')
    const mutations: VfsMutation[] = []
    vfs.subscribe((mutation) => { mutations.push(mutation) })

    replaced.write(0, new TextEncoder().encode('changed'))
    expect(mutations.map(mutation => mutation.path)).toEqual(['/orbit/target-alias'])
    expect(vfs.readFileSync('/orbit/target', 'utf8')).toBe('replacement')
    expect(vfs.readFileSync('/orbit/target-alias', 'utf8')).toBe('changed')
    expect(linkCount(vfs, '/orbit/target-alias')).toBe(1n)

    vfs.seed('/orbit/tree/file', 'tree')
    vfs.linkSync('/orbit/tree/file', '/orbit/outside')
    const moved = vfs.openFileSync('/orbit/tree/file', 'r+')
    vfs.renameSync('/orbit/tree', '/orbit/moved')
    mutations.length = 0
    moved.write(0, new TextEncoder().encode('moved'))
    expect(mutations.map(mutation => mutation.path)).toEqual(['/orbit/outside', '/orbit/moved/file'])
    expect(linkCount(vfs, '/orbit/moved/file')).toBe(2n)

    vfs.rmSync('/orbit/moved', { recursive: true })
    mutations.length = 0
    moved.write(0, new TextEncoder().encode('kept!'))
    expect(mutations.map(mutation => mutation.path)).toEqual(['/orbit/outside'])
    expect(vfs.readFileSync('/orbit/outside', 'utf8')).toBe('kept!')
    expect(linkCount(vfs, '/orbit/outside')).toBe(1n)
  })

  it('rejects renaming a file over an existing directory', () => {
    const vfs = new MemoryVfs()
    vfs.seed('/orbit/file', 'value')
    vfs.seedDirectory('/orbit/directory')
    expect(() => { vfs.renameSync('/orbit/file', '/orbit/directory') }).toThrow(expect.objectContaining({ code: 'EISDIR' }))
    expect(vfs.readFileSync('/orbit/file', 'utf8')).toBe('value')
    expect(vfs.statSync('/orbit/directory').isDirectory()).toBe(true)
  })
})
