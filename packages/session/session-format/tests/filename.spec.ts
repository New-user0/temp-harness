import { describe, expect, it } from 'vitest'
import { parseSessionFormatLogFilename, sessionFormatLogFilename } from '../src/index.ts'

describe('canonical Session log filenames', () => {
  it('names version zero without a generation component and later generations with .vN', () => {
    expect(sessionFormatLogFilename(0)).toBe('orbit-session.jsonl')
    expect(sessionFormatLogFilename(1)).toBe('orbit-session.v1.jsonl')
    expect(sessionFormatLogFilename(27)).toBe('orbit-session.v27.jsonl')
    for (const invalid of [-1, -0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => sessionFormatLogFilename(invalid)).toThrow(/non-negative safe integer/)
    }
  })

  it('parses only canonical raw generation names', () => {
    expect(parseSessionFormatLogFilename('orbit-session.jsonl')).toBe(0)
    expect(parseSessionFormatLogFilename('orbit-session.v1.jsonl')).toBe(1)
    expect(parseSessionFormatLogFilename('orbit-session.v27.jsonl')).toBe(27)
    expect(parseSessionFormatLogFilename('orbit-session.v9007199254740992.jsonl')).toBeUndefined()
    for (const name of [
      'session.jsonl',
      'session.v4.jsonl',
      'orbit-session.v0.jsonl',
      'orbit-session.v01.jsonl',
      'session.V1.jsonl',
      'session.v1.backup.jsonl',
      'session.migration.deadbeef.tmp.jsonl',
      'orbit-session.v1.jsonl.zstd',
      'session.1.jsonl',
    ]) {
      expect(parseSessionFormatLogFilename(name)).toBeUndefined()
    }
  })
})
