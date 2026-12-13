/** Connection and turn state scoped to one authenticated mount. */
import { useEffect, useRef, useState } from 'react'
import { decode, type Message, type SessionId, type Sessions } from './protocol.ts'

type Status = 'connecting' | 'ready' | 'invalid' | 'denied' | 'disconnected'
type Activity = 'idle' | 'loading' | 'sending' | 'stopping'
type Request =
  | { type: 'auth'; token: string }
  | { type: 'list' }
  | { type: 'open'; id: SessionId }
  | { type: 'send'; id?: SessionId; text: string }
  | { type: 'cancel' }

function connect(endpoint: string) {
  const url = URL.parse(endpoint)
  if (!url || url.username || url.password || url.hash) return
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'wss:' && !(local && url.protocol === 'ws:')) return
  try {
    return new WebSocket(url)
  } catch (error) {
    if (error instanceof DOMException) return
    throw error
  }
}

/**
 * Bind a connection to a single credential lifetime. The owning route remounts on changes.
 * @param endpoint - Trusted WebSocket endpoint.
 * @param token - Active portal credential.
 * @returns Current conversation and commands available to the route.
 */
export function usePortal(endpoint: string, token: string) {
  const [status, setStatus] = useState<Status>('connecting')
  const [sessions, setSessions] = useState<Sessions>([])
  const [id, select] = useState<SessionId>()
  const [messages, setMessages] = useState<Message[]>([])
  const [activity, setActivity] = useState<Activity>('idle')
  const [progress, setProgress] = useState('')
  const [answer, setAnswer] = useState<Message>()
  const [failed, setFailed] = useState(false)
  const [draft, setDraft] = useState('')
  const post = useRef<(request: Request) => boolean>(() => false)

  useEffect(() => {
    const socket = connect(endpoint)
    if (!socket) {
      setStatus('disconnected')
      return
    }
    let active = true
    let authenticated = false
    let pending: SessionId | undefined
    let sending = false

    function disconnect(reason: Status) {
      active = false
      setStatus(reason)
      socket?.close()
    }

    const write = (request: Request) => {
      if (!active || socket.readyState !== WebSocket.OPEN) return false
      socket.send(JSON.stringify(request))
      return true
    }
    socket.onopen = () => write({ type: 'auth', token })
    socket.onclose = socket.onerror = () => {
      if (active) disconnect('disconnected')
    }
    socket.onmessage = ({ data }) => {
      if (!active) return
      const frame = decode(data)
      if (!frame) {
        disconnect('invalid')
        return
      }
      if (frame.type === 'error') {
        if (!authenticated) {
          disconnect('denied')
          return
        }
        if (!sending && pending) select(undefined)
        pending = undefined
        sending = false
        setActivity('idle')
        setProgress('')
        setAnswer(undefined)
        setFailed(true)
        return
      }
      if (!authenticated) {
        if (frame.type !== 'ready') {
          disconnect('invalid')
          return
        }
        authenticated = true
        setStatus('ready')
        write({ type: 'list' })
        return
      }
      switch (frame.type) {
        case 'ready':
          disconnect('invalid')
          return
        case 'sessions':
          setSessions(frame.items)
          return
        case 'history':
          if (!sending && pending === frame.id) {
            pending = undefined
            select(frame.id)
            setMessages(frame.messages)
            setActivity('idle')
          }
          return
        case 'start':
          if (!sending || (pending && frame.id !== pending)) {
            disconnect('invalid')
            return
          }
          pending = frame.id
          select(frame.id)
          return
        case 'delta':
          if (sending) setAnswer(last => ({ ...last, role: 'assistant', text: (last?.text ?? '') + frame.text }))
          return
        case 'progress':
          if (sending) setProgress(frame.text)
          return
        case 'evidence':
          if (sending) setAnswer(last => ({ role: 'assistant', text: last?.text ?? '', evidence: frame.items }))
          return
        case 'done':
          if (!sending || (pending && frame.id !== pending)) {
            disconnect('invalid')
            return
          }
          sending = false
          pending = undefined
          select(frame.id)
          setActivity('idle')
          setProgress('')
          setAnswer(last => ({ ...last, role: 'assistant', text: frame.text }))
          write({ type: 'list' })
          return
        default:
          return assertNever(frame)
      }
    }
    post.current = (request) => {
      if (!authenticated || !write(request)) return false
      if (request.type === 'open' || request.type === 'send') {
        pending = request.id
        sending = request.type === 'send'
      }
      return true
    }
    return () => {
      active = false
      socket.close()
    }
  }, [endpoint, token])

  function open(next?: SessionId) {
    if (next && !post.current({ type: 'open', id: next })) return
    setActivity(next ? 'loading' : 'idle')
    select(next)
    setMessages([])
    setAnswer(undefined)
    setFailed(false)
    setDraft('')
  }

  function send() {
    const text = draft.trim()
    if (!text || activity !== 'idle' || !post.current({ type: 'send', ...(id && { id }), text })) return
    setActivity('sending')
    setFailed(false)
    setDraft('')
    setMessages([...messages, ...(answer ? [answer] : []), { role: 'user', text }])
    setAnswer(undefined)
  }

  function stop() {
    if (post.current({ type: 'cancel' })) setActivity('stopping')
  }

  return { status, sessions, id, messages, answer, progress, activity, failed, draft, setDraft, open, send, stop }
}

function assertNever(frame: never): never {
  throw /* plain-error: Unhandled frame variant. */ new TypeError(String(frame))
}
