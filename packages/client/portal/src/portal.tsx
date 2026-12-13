/** Standalone React route for an existing authenticated portal. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { messages, type OrbitPortalMessages } from './messages.ts'
import { sourceLink, type Message } from './protocol.ts'
import { usePortal } from './use-portal.ts'

/** Connection and presentation inputs owned by the host application. */
export interface OrbitPortalProps {
  /** Trusted absolute WebSocket URL. */
  endpoint: string
  /** Current portal token. A cleared credential closes the connection and removes the transcript. */
  accessToken: string | null | undefined
  /** Built-in language for controls and feedback. */
  locale?: keyof typeof messages
  /** Host translations that override individual labels. */
  labels?: Partial<OrbitPortalMessages>
}

/**
 * Display a conversation without storing credentials or transcripts outside React.
 * @param props - Portal connection and translations.
 * @returns The route for the current credential, or a signed-out notice.
 */
export function OrbitPortal({ endpoint, accessToken, locale = 'en', labels }: OrbitPortalProps) {
  const t = { ...messages[locale], ...labels }
  const [owner, setOwner] = useState({ endpoint, accessToken, generation: 0 })
  const retry = useCallback(() => {
    setOwner(previous => ({ ...previous, generation: previous.generation + 1 }))
  }, [])
  if (owner.endpoint !== endpoint || owner.accessToken !== accessToken) {
    setOwner({ endpoint, accessToken, generation: owner.generation + 1 })
    return null
  }
  return (
    <section className="orbit-portal" aria-label={t.heading}>
      {accessToken?.trim()
        ? <Conversation key={owner.generation} endpoint={endpoint} token={accessToken} t={t} retry={retry} />
        : <p role="status">{t.signedOut}</p>}
    </section>
  )
}

interface Connection {
  endpoint: string
  token: string
  t: OrbitPortalMessages
  retry: () => void
}

function Conversation({ endpoint, token, t, retry }: Connection) {
  const chat = usePortal(endpoint, token)
  const scroll = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const input = useRef<HTMLTextAreaElement>(null)
  const busy = chat.activity !== 'idle'
  const streaming = chat.activity === 'sending' || chat.activity === 'stopping'
  useEffect(() => {
    const view = scroll.current
    if (following.current && view) view.scrollTop = view.scrollHeight
  }, [chat.messages, chat.answer, chat.progress])

  if (chat.status !== 'ready') {
    return (
      <div className="orbit-portal-notice">
        <p role="status">{t[chat.status]}</p>
        {chat.status !== 'connecting' && <button type="button" onClick={retry}>{t.retry}</button>}
      </div>
    )
  }
  function submit() {
    following.current = true
    chat.send()
    input.current?.focus()
  }
  return (
    <div className="orbit-portal-workspace">
      <nav aria-label={t.recent}>
        <strong>{t.heading}</strong>
        <button type="button" disabled={busy} onClick={() => {
          following.current = true
          chat.open()
          input.current?.focus()
        }}>{t.create}</button>
        <div className="orbit-portal-sessions">
          {chat.sessions.map(item => (
            <button key={item.id} type="button" aria-current={chat.id === item.id} disabled={busy}
              onClick={() => {
                following.current = true
                chat.open(item.id)
              }}>
              {item.title || t.untitled}
            </button>
          ))}
        </div>
      </nav>
      <div className="orbit-portal-chat">
        <div className="orbit-portal-scroll" ref={scroll} onScroll={({ currentTarget: view }) => {
          following.current = view.scrollHeight - view.scrollTop <= view.clientHeight + 1
        }}>
          <div className="orbit-portal-content">
            {chat.activity === 'loading'
              ? <p role="status">{t.loading}</p>
              : !chat.messages.length && !chat.failed && (
                <div className="orbit-portal-intro">
                  <h2>{t.welcome}</h2>
                  <p>{t.hint}</p>
                </div>
              )}
            {chat.messages.map((message, offset) => (
              <Entry key={offset} message={message} t={t} />
            ))}
            {chat.answer && <Entry message={chat.answer} t={t} />}
            {streaming && <p role="status">{chat.activity === 'stopping' ? t.stopping : chat.progress || t.waiting}</p>}
            {chat.failed && <p role="alert">{t.failed}</p>}
          </div>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}>
          <textarea aria-label={t.prompt} placeholder={t.prompt} ref={input} rows={2}
            value={chat.draft} disabled={chat.activity === 'loading'}
            onChange={(event) => { chat.setDraft(event.target.value) }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                submit()
              }
            }} />
          {streaming
            ? <button type="button" onClick={chat.stop} disabled={chat.activity === 'stopping'}>{t.stop}</button>
            : <button type="submit" disabled={busy || !chat.draft.trim()}>{t.send}</button>}
        </form>
      </div>
    </div>
  )
}

function Entry({ message, t }: { message: Message; t: OrbitPortalMessages }) {
  const assistant = message.role === 'assistant'
  return (
    <article data-speaker={message.role}>
      <strong>{assistant ? t.heading : t.you}</strong>
      <p>{message.text}</p>
      {assistant && message.evidence?.length ? (
        <details>
          <summary>{t.evidence} ({message.evidence.length})</summary>
          <ol>
            {message.evidence.map((item) => {
              const href = sourceLink(item.url)
              return (
                <li key={item.source + item.url}>
                  {href
                    ? <a href={href} target="_blank" rel="noopener noreferrer">{item.title}</a>
                    : item.title}
                  <small>{item.source}{item.updatedAt && <> · {t.updated} <time>{item.updatedAt}</time></>}</small>
                </li>
              )
            })}
          </ol>
        </details>
      ) : null}
    </article>
  )
}
