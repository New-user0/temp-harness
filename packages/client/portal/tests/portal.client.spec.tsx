// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OrbitPortal } from '../src/index.ts'
import { decode } from '../src/protocol.ts'
import { usePortal } from '../src/use-portal.ts'

const endpoint = 'wss://portal.example.org/orbit'
const live = { endpoint, accessToken: 'first' }
const history = { id: 'one', title: 'Release changes', createdAt: 1 }
const source = { url: 'https://example.org/change', title: 'Change log', source: 'Docs', updatedAt: '2026-02-01' }

class Socket {
  static OPEN = 1
  static latest: Socket
  readyState = Socket.OPEN
  onopen?: () => void
  onmessage?: (event: { data: string }) => void
  onclose?: () => void
  onerror?: () => void
  sent: unknown[] = []
  constructor(readonly endpoint: URL) {
    Socket.latest = this
  }

  send(data: string) {
    this.sent.push(JSON.parse(data))
  }

  close() {
    this.readyState = 3
    this.onclose?.()
  }

  receive(frame: object) {
    act(() => this.onmessage?.({ data: JSON.stringify(frame) }))
  }

  ready() {
    this.onopen?.()
    this.receive({ type: 'ready', user: 'member' })
    this.receive({ type: 'sessions', items: [history] })
  }
}

beforeEach(() => { vi.stubGlobal('WebSocket', Socket) })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function start() {
  const result = render(<OrbitPortal {...live} />)
  const socket = Socket.latest
  socket.ready()
  return { socket, ...result }
}

function ask() {
  const input = screen.getByRole('textbox')
  fireEvent.change(input, { target: { value: '  What changed?  ' } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

describe('OrbitPortal', () => {
  it('keeps scroll position when reading earlier text and follows again at the bottom', () => {
    const { socket, container } = start()
    socket.receive({ type: 'sessions', items: [{ id: history.id, createdAt: history.createdAt }] })
    expect(screen.getByText('Untitled conversation')).toBeTruthy()
    ask()
    const view = container.querySelector('.orbit-portal-scroll')!
    Object.defineProperties(view, { scrollHeight: { value: 500 }, clientHeight: { value: 100 } })
    view.scrollTop = 10
    fireEvent.scroll(view)
    socket.receive({ type: 'evidence', items: [source] })
    expect(view.scrollTop).toBe(10)
    view.scrollTop = 400
    fireEvent.scroll(view)
    socket.receive({ type: 'delta', text: 'Answer' })
    expect(view.scrollTop).toBe(500)
    expect(screen.getByText('Sources (1)')).toBeTruthy()
  })

  it('ignores late turn updates and rejects an unsolicited start', () => {
    const { socket } = start()
    socket.receive({ type: 'delta', text: 'stale text' })
    socket.receive({ type: 'progress', text: 'stale status' })
    socket.receive({ type: 'evidence', items: [source] })
    expect(screen.queryByText('stale text')).toBeNull()
    expect(screen.queryByText('Sources (1)')).toBeNull()
    socket.receive({ type: 'start', id: 'other' })
    expect(socket.readyState).toBe(3)
  })

  it('refuses to redirect a follow-up to another conversation', () => {
    const { socket } = start()
    fireEvent.click(screen.getByText(history.title))
    socket.receive({ type: 'history', id: history.id, messages: [] })
    ask()
    socket.receive({ type: 'start', id: 'other' })
    expect(socket.readyState).toBe(3)
  })

  it('keeps the draft and current conversation when a socket stops accepting writes', () => {
    const { socket } = start()
    socket.readyState = 2
    fireEvent.click(screen.getByText(history.title))
    ask()
    expect(screen.getByRole('textbox')).toHaveProperty('value', '  What changed?  ')
    expect(socket.sent).toHaveLength(2)
    expect(screen.queryByText('Loading conversation…')).toBeNull()
  })

  it('does not cancel an unauthenticated connection or a blocked browser endpoint', () => {
    const { result, rerender } = renderHook(url => usePortal(url, 'token'), { initialProps: 'invalid' })
    act(() => { result.current.stop() })
    expect(result.current.status).toBe('disconnected')
    rerender(endpoint)
    act(() => { result.current.stop() })
    expect(Socket.latest.sent).toEqual([])
    expect(result.current.activity).toBe('idle')
  })

  it('reports browser policy failures and propagates unexpected socket errors', () => {
    vi.stubGlobal('WebSocket', function BlockedSocket() { throw new DOMException('blocked', 'SecurityError') })
    render(<OrbitPortal {...live} />)
    expect(screen.getByText('Reconnect')).toBeTruthy()
    vi.stubGlobal('WebSocket', function FaultySocket() { throw new Error('transport unavailable') })
    expect(() => render(<OrbitPortal {...live} />)).toThrow('transport unavailable')
  })

  it('rejects binary data and preserves non-syntax decoder errors', () => {
    expect(decode(new ArrayBuffer(4))).toBeUndefined()
    const fault = new RangeError('decoder limit')
    const parser = vi.spyOn(JSON, 'parse').mockImplementationOnce(() => { throw fault })
    try {
      expect(() => decode('{}')).toThrow(fault)
    } finally {
      parser.mockRestore()
    }
  })

  it('keeps the route in English while sending the user’s own language unchanged', () => {
    const { socket } = start()
    const input = screen.getByRole('textbox', { name: 'Ask Orbit' })
    expect(input.closest('[lang]')?.getAttribute('lang')).toBe('en')
    const question = 'What changed in the latest version?'
    fireEvent.change(input, { target: { value: question } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(socket.sent.at(-1)).toEqual({ type: 'send', text: question })
  })

  it('authenticates first and streams a question with its progress, answer and dated sources', () => {
    const { socket } = start()
    expect(socket.endpoint.href).toBe(endpoint)
    expect(socket.sent).toEqual([{ type: 'auth', token: 'first' }, { type: 'list' }])
    ask()
    expect(socket.sent.at(-1)).toEqual({ type: 'send', text: 'What changed?' })
    socket.receive({ type: 'start', id: 'new' })
    socket.receive({ type: 'progress', text: 'Reading the change log' })
    expect(screen.getByRole('status').textContent).toBe('Reading the change log')
    socket.receive({ type: 'delta', text: 'Release' })
    socket.receive({ type: 'delta', text: ' 2' })
    expect(screen.getByText('Release 2')).toBeTruthy()
    socket.receive({ type: 'evidence', items: [source] })
    socket.receive({ type: 'done', id: 'new', text: 'Release 2 fixed the issue.' })
    expect(screen.getByText('Release 2 fixed the issue.')).toBeTruthy()
    fireEvent.click(screen.getByText('Sources (1)'))
    const link = screen.getByRole('link')
    expect(link.getAttribute('href')).toBe(source.url)
    expect(link.getAttribute('rel')).toContain('noreferrer')
    expect(screen.getByText(source.updatedAt)).toBeTruthy()
    expect(socket.sent.at(-1)).toEqual({ type: 'list' })
    ask()
    expect(socket.sent.at(-1)).toEqual({ type: 'send', id: 'new', text: 'What changed?' })
    expect(screen.getByText('Release 2 fixed the issue.')).toBeTruthy()
  })

  it('opens matching history and renders unsafe links and markup as text only', () => {
    const { socket, container } = start()
    fireEvent.click(screen.getByText(history.title))
    expect(socket.sent.at(-1)).toEqual({ type: 'open', id: 'one' })
    socket.receive({ type: 'history', id: 'stale', messages: [{ role: 'assistant', text: 'stale' }] })
    expect(screen.queryByText('stale')).toBeNull()
    const evidence = [source, ...['file:///doc', 'javascript:x', 'https://x:y@example.org', 'http://example.org', 'bad']
      .map(url => ({ ...source, url, title: 'Blocked' }))]
    socket.receive({ type: 'history', id: 'one', messages: [{ role: 'assistant', text: '<img src=x>', evidence }] })
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText('<img src=x>')).toBeTruthy()
    expect(screen.getAllByText('Blocked')).toHaveLength(5)
    expect(container.querySelectorAll('a')).toHaveLength(1)
    fireEvent.click(screen.getByText('New conversation'))
    expect(screen.queryByText('<img src=x>')).toBeNull()
  })

  it('supports composition, multiline entry, stop and recovery without duplicate turns', () => {
    const { socket } = start()
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'Hello' } })
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(socket.sent).toHaveLength(2)
    fireEvent.click(screen.getByText('Send'))
    fireEvent.click(screen.getByText('Stop'))
    expect(socket.sent.at(-1)).toEqual({ type: 'cancel' })
    expect(screen.getByRole('status').textContent).toBe('Stopping…')
    socket.receive({ type: 'error', code: 'private-error' })
    expect(screen.getByRole('alert').textContent).not.toContain('private-error')
    ask()
    expect(socket.sent).toHaveLength(5)
  })

  it('clears a denied session selection before accepting another question', () => {
    const { socket } = start()
    fireEvent.click(screen.getByText(history.title))
    socket.receive({ type: 'error', code: 'denied' })
    expect(screen.getByRole('alert')).toBeTruthy()
    ask()
    expect(socket.sent.at(-1)).toEqual({ type: 'send', text: 'What changed?' })
  })

  it('closes a replaced endpoint and rejects a second identity on the same connection', () => {
    const { socket, rerender } = start()
    rerender(<OrbitPortal {...live} endpoint="ws://localhost/orbit" />)
    expect(socket.readyState).toBe(3)
    const next = Socket.latest
    next.ready()
    next.receive({ type: 'ready', user: 'other' })
    expect(next.readyState).toBe(3)
    expect(screen.queryByText(history.title)).toBeNull()
  })

  it('disconnects immediately when the owner changes or signs out', () => {
    const { socket, rerender } = start()
    ask()
    rerender(<OrbitPortal {...live} accessToken="second" />)
    expect(socket.readyState).toBe(3)
    const fresh = Socket.latest
    fresh.ready()
    expect(fresh.sent[0]).toEqual({ type: 'auth', token: 'second' })
    socket.receive({ type: 'delta', text: 'Stale reply' })
    expect(screen.queryByText('Stale reply')).toBeNull()
    expect(screen.queryByText('What changed?')).toBeNull()
    rerender(<OrbitPortal {...live} accessToken={null} locale="en" labels={{ signedOut: 'Offline' }} />)
    expect(fresh.readyState).toBe(3)
    expect(screen.getByRole('status').textContent).toBe('Offline')
    expect(screen.queryByText(history.title)).toBeNull()
  })

  it('reconnects on request and never replays an interrupted send', () => {
    const { socket } = start()
    ask()
    act(() => { socket.close() })
    fireEvent.click(screen.getByText('Reconnect'))
    const fresh = Socket.latest
    fresh.ready()
    expect(fresh.sent).toEqual([{ type: 'auth', token: 'first' }, { type: 'list' }])
  })

  it.each([
    { type: 'sessions', items: [] },
    { type: 'error', code: 'token' },
    { type: 'ready' },
  ])('rejects data before authentication or an invalid handshake %o', (frame) => {
    render(<OrbitPortal {...live} />)
    const socket = Socket.latest
    socket.receive(frame)
    expect(socket.readyState).toBe(3)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('closes on mismatched conversation ids and malformed frames', () => {
    const { socket } = start()
    ask()
    socket.receive({ type: 'start', id: 'one' })
    socket.receive({ type: 'done', id: 'two', text: 'Other conversation' })
    expect(screen.queryByText('Other conversation')).toBeNull()
    fireEvent.click(screen.getByText('Reconnect'))
    act(() => Socket.latest.onmessage?.({ data: '{' }))
    expect(Socket.latest.readyState).toBe(3)
  })

  it.each(['ws://remote.example.org', 'wss://user@example.org', 'invalid'])('blocks an untrusted endpoint %s', (url) => {
    const before = Socket.latest
    render(<OrbitPortal {...live} endpoint={url} />)
    expect(Socket.latest).toBe(before)
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
