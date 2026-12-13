/** SQLite artifact paths preserve arbitrary Session identifiers. @module */
import { expect, it } from 'vitest'
import { SessionId } from '@orbit/session'
import { encodeSegment, projectKey, sessionDir } from '../src/paths.ts'

it('escapes unsafe identifiers and rejects empty path components', () => {
  expect(() => encodeSegment('')).toThrow('empty path segment')
  expect(encodeSegment('.')).toBe('~002E')
  expect(encodeSegment('..')).toBe('~002E~002E')
  expect(encodeSegment('a/~')).toBe('a~002F~007E')
  expect(encodeSegment('\ud800')).toBe('~D800')
  expect(() => projectKey('')).toThrow('empty project path')
  expect(projectKey('/')).toBe('--root--')
  expect(projectKey('/€€/~agent')).toBe('--~20AC~20AC-~007Eagent--')
  expect(projectKey('C:\\work\\agent')).toBe('--C-work-agent--')
  expect(sessionDir('/root', undefined, SessionId('id'))).toBe('/root/_no-cwd/id'.replaceAll('/', process.platform === 'win32' ? '\\' : '/'))
})
