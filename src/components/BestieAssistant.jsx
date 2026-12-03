import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { registerBackHandler } from '../utils/backNavigation.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'
import '../styles/BestieAssistant.css'

const SUGGESTIONS = [
  'Help me find a perfect flat.',
  'How can I find a good flatmate?',
  'Explain something in simple words.',
  'Help me with coding.',
  'Give me some business ideas.',
  "Let's just chat!",
]

const LAUNCHER_SIZE = 56
const LAUNCHER_BOTTOM_CLEARANCE = 104
const LAUNCHER_POSITION_KEY = 'roomie_bestie_launcher_position'

function clampLauncherPosition(position) {
  const maximumX = Math.max(0, window.innerWidth - LAUNCHER_SIZE)
  const maximumY = Math.max(0, window.innerHeight - LAUNCHER_SIZE - LAUNCHER_BOTTOM_CLEARANCE)
  return {
    x: Math.min(maximumX, Math.max(0, Number(position.x) || 0)),
    y: Math.min(maximumY, Math.max(12, Number(position.y) || 0)),
  }
}

function clampPanelPosition(position, width, height) {
  const maximumX = Math.max(8, window.innerWidth - width - 8)
  const maximumY = Math.max(8, window.innerHeight - height - 8)
  return {
    x: Math.min(maximumX, Math.max(8, position.x)),
    y: Math.min(maximumY, Math.max(8, position.y)),
  }
}

function getViewportMetrics() {
  const viewport = window.visualViewport
  const top = viewport?.offsetTop || 0
  const height = viewport?.height || window.innerHeight
  return {
    height,
    top,
    bottomOffset: Math.max(0, window.innerHeight - top - height),
  }
}

function getDefaultLauncherPosition() {
  return clampLauncherPosition({
    x: window.innerWidth - LAUNCHER_SIZE - 18,
    y: window.innerHeight - LAUNCHER_SIZE - LAUNCHER_BOTTOM_CLEARANCE,
  })
}

function getInitialLauncherPosition() {
  try {
    const saved = localStorage.getItem(LAUNCHER_POSITION_KEY)
    if (saved) {
      const position = JSON.parse(saved)
      if (Number.isFinite(position.x) && Number.isFinite(position.y)) return clampLauncherPosition(position)
    }
  } catch {
    // Continue with the default position when local storage is unavailable or invalid.
  }
  return getDefaultLauncherPosition()
}

function messageId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function InlineMarkdown({ text }) {
  const tokenPattern = /(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\*([^*]+)\*|_([^_]+)_)/g
  const pieces = []
  let lastIndex = 0
  let match
  while ((match = tokenPattern.exec(text))) {
    if (match.index > lastIndex) pieces.push(text.slice(lastIndex, match.index))
    if (match[2] && match[3]) {
      pieces.push(<a href={match[3]} key={`${match.index}-link`} target="_blank" rel="noreferrer">{match[2]}</a>)
    } else if (match[4] || match[5]) {
      pieces.push(<strong key={`${match.index}-strong`}>{match[4] || match[5]}</strong>)
    } else if (match[6]) {
      pieces.push(<code key={`${match.index}-code`}>{match[6]}</code>)
    } else {
      pieces.push(<em key={`${match.index}-em`}>{match[7] || match[8]}</em>)
    }
    lastIndex = tokenPattern.lastIndex
  }
  if (lastIndex < text.length) pieces.push(text.slice(lastIndex))
  return pieces
}

function MarkdownMessage({ content }) {
  const blocks = []
  const chunks = content.split(/```([\w+-]*)\n([\s\S]*?)```/g)
  let key = 0
  for (let index = 0; index < chunks.length; index += 1) {
    if (index % 3 === 1) {
      blocks.push(<pre key={`code-${key++}`}><code>{chunks[index + 1]}</code></pre>)
      index += 1
      continue
    }
    const lines = chunks[index].split('\n')
    for (let lineIndex = 0; lineIndex < lines.length;) {
      const line = lines[lineIndex]
      if (!line.trim()) {
        lineIndex += 1
        continue
      }
      const heading = line.match(/^#{1,3}\s+(.+)$/)
      if (heading) {
        blocks.push(<h4 key={`heading-${key++}`}><InlineMarkdown text={heading[1]} /></h4>)
        lineIndex += 1
        continue
      }
      if (/^\s*[-*]\s+/.test(line)) {
        const items = []
        while (lineIndex < lines.length && /^\s*[-*]\s+/.test(lines[lineIndex])) {
          items.push(<li key={`item-${key++}`}><InlineMarkdown text={lines[lineIndex].replace(/^\s*[-*]\s+/, '')} /></li>)
          lineIndex += 1
        }
        blocks.push(<ul key={`list-${key++}`}>{items}</ul>)
        continue
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        const items = []
        while (lineIndex < lines.length && /^\s*\d+[.)]\s+/.test(lines[lineIndex])) {
          items.push(<li key={`item-${key++}`}><InlineMarkdown text={lines[lineIndex].replace(/^\s*\d+[.)]\s+/, '')} /></li>)
          lineIndex += 1
        }
        blocks.push(<ol key={`list-${key++}`}>{items}</ol>)
        continue
      }
      blocks.push(<p key={`paragraph-${key++}`}><InlineMarkdown text={line} /></p>)
      lineIndex += 1
    }
  }
  return <div className="bestie-chat__markdown">{blocks}</div>
}

async function getFunctionError(error) {
  const genericMessage = "Bestie can't reply right now. Please try again later."
  if (error?.name === 'FunctionsHttpError' && error.context && typeof error.context.clone === 'function') {
    try {
      const body = await error.context.clone().json()
      return {
        message: genericMessage,
        detail: body,
        status: error.context.status,
      }
    } catch {
      return { message: genericMessage, detail: error.message, status: error.context.status }
    }
  }
  return { message: genericMessage, detail: error?.message || 'Unknown function error', status: null }
}

export default function BestieAssistant() {
  const [isOpen, setIsOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [isPanelMounted, setIsPanelMounted] = useState(false)
  const [messages, setMessages] = useState([])
  const [draft, setDraft] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const [copiedMessageId, setCopiedMessageId] = useState('')
  const [position, setPosition] = useState(getInitialLauncherPosition)
  const [isDragging, setIsDragging] = useState(false)
  const [panelPosition, setPanelPosition] = useState(null)
  const [viewportMetrics, setViewportMetrics] = useState(getViewportMetrics)
  const messagesRef = useRef(messages)
  const bottomRef = useRef(null)
  const inputRef = useRef(null)
  const launcherRef = useRef(null)
  const panelRef = useRef(null)
  const requestIdRef = useRef(0)
  const positionRef = useRef(position)
  const panelPositionRef = useRef(panelPosition)
  const dragRef = useRef(null)
  const panelDragRef = useRef(null)
  const closeTimerRef = useRef(null)
  const clickBlockedUntilRef = useRef(0)
  const hasFailedMessage = messages.some((message) => message.failed)

  function openPanel() {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = null
    setIsPanelMounted(true)
    setIsClosing(false)
    window.requestAnimationFrame(() => setIsOpen(true))
  }

  function closePanel() {
    setIsOpen(false)
    setIsClosing(true)
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      setIsPanelMounted(false)
      setIsClosing(false)
      closeTimerRef.current = null
    }, 180)
    window.requestAnimationFrame(() => launcherRef.current?.focus())
  }

  function replaceMessages(nextMessages) {
    messagesRef.current = nextMessages
    setMessages(nextMessages)
  }

  useEffect(() => {
    messagesRef.current = messages
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, isLoading])

  useEffect(() => {
    function handleViewportResize() {
      const next = clampLauncherPosition(positionRef.current)
      positionRef.current = next
      setPosition(next)
      setViewportMetrics(getViewportMetrics())
      if (window.innerWidth <= 600) {
        panelPositionRef.current = null
        setPanelPosition(null)
      } else if (panelPositionRef.current && panelRef.current) {
        const bounds = panelRef.current.getBoundingClientRect()
        const nextPanelPosition = clampPanelPosition(panelPositionRef.current, bounds.width, bounds.height)
        panelPositionRef.current = nextPanelPosition
        setPanelPosition(nextPanelPosition)
      }
      try {
        localStorage.setItem(LAUNCHER_POSITION_KEY, JSON.stringify(next))
      } catch {
        // Position remains available for the current app session.
      }
    }
    window.addEventListener('resize', handleViewportResize)
    window.addEventListener('orientationchange', handleViewportResize)
    window.visualViewport?.addEventListener('resize', handleViewportResize)
    return () => {
      window.removeEventListener('resize', handleViewportResize)
      window.removeEventListener('orientationchange', handleViewportResize)
      window.visualViewport?.removeEventListener('resize', handleViewportResize)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return undefined
    const unregister = registerBackHandler(() => {
      closePanel()
      return true
    })
    window.setTimeout(() => inputRef.current?.focus(), 80)
    return unregister
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || window.matchMedia('(max-width: 600px)').matches) return undefined
    function handleOutsidePointerDown(event) {
      if (!panelRef.current?.contains(event.target)) closePanel()
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown)
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown)
  }, [isOpen])

  useEffect(() => () => {
    requestIdRef.current += 1
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
  }, [])

  async function requestReply(context) {
    const currentRequestId = ++requestIdRef.current
    setIsLoading(true)
    setNotice('')
    try {
      if (!supabase) {
        const unavailableError = new Error('Bestie service is unavailable.')
        unavailableError.code = 'SERVICE_UNAVAILABLE'
        throw unavailableError
      }
      const { data, error } = await supabase.functions.invoke('roomie-ai', {
        body: { messages: context.map(({ role, content }) => ({ role, content })) },
      })
      if (error) {
        const functionError = await getFunctionError(error)
        if (import.meta.env.DEV) {
          console.error('Bestie Edge Function failed:', {
            status: functionError.status,
            response: functionError.detail,
          })
        }
        const detailMessage = typeof functionError.detail === 'string'
          ? functionError.detail
          : typeof functionError.detail?.error === 'string'
            ? functionError.detail.error
            : functionError.message
        const wrapped = new Error(detailMessage)
        wrapped.name = error.name || 'FunctionsHttpError'
        wrapped.status = functionError.status
        throw wrapped
      }
      if (typeof data?.reply !== 'string' || !data.reply.trim()) {
        throw new Error('Empty reply from assistant.')
      }
      if (requestIdRef.current !== currentRequestId) return
      replaceMessages([
        ...messagesRef.current.filter((message) => !message.pending && !message.failed),
        { id: messageId(), role: 'assistant', content: data.reply.trim() },
      ])
    } catch (error) {
      if (requestIdRef.current !== currentRequestId) return
      logDevError('Bestie request', error)
      const friendlyMessage = getUserFacingError(
        error,
        "Bestie can't reply right now. Please try again later.",
      )
      replaceMessages([
        ...messagesRef.current.filter((message) => !message.pending && !message.failed),
        { id: messageId(), role: 'assistant', content: '', failed: true, error: friendlyMessage },
      ])
    } finally {
      if (requestIdRef.current === currentRequestId) setIsLoading(false)
    }
  }

  async function sendMessage(text = draft) {
    const content = text.trim()
    if (!content || isLoading || messagesRef.current.some((message) => message.failed)) return
    const nextMessages = [...messagesRef.current.filter((message) => !message.pending), { id: messageId(), role: 'user', content }]
    replaceMessages(nextMessages)
    setDraft('')
    if (inputRef.current) inputRef.current.style.height = '38px'
    await requestReply(nextMessages)
  }

  async function retryLastMessage() {
    if (isLoading) return
    const context = messagesRef.current.filter((message) => !message.failed && !message.pending)
    if (context.at(-1)?.role !== 'user') return
    await requestReply(context)
  }

  function startNewChat() {
    if (isLoading) return
    if (messagesRef.current.length && !window.confirm('Start a new chat? This conversation will be cleared from this device.')) return
    requestIdRef.current += 1
    replaceMessages([])
    setDraft('')
    setNotice('')
    inputRef.current?.focus()
  }

  async function copyMessage(message) {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedMessageId(message.id)
      window.setTimeout(() => setCopiedMessageId(''), 1500)
    } catch {
      setNotice('Copy isn’t available here. You can select and copy the response instead.')
    }
  }

  function clearConversation() {
    if (isLoading || !messagesRef.current.length) return
    if (!window.confirm('Clear this conversation? This can’t be undone.')) return
    requestIdRef.current += 1
    replaceMessages([])
    setNotice('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    void sendMessage()
  }

  function handleLauncherPointerDown(event) {
    if (event.button !== 0 || !positionRef.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: positionRef.current,
      moved: false,
    }
  }

  function handleLauncherPointerMove(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) {
      drag.moved = true
      setIsDragging(true)
    }
    if (!drag.moved) return
    const next = clampLauncherPosition({ x: drag.origin.x + deltaX, y: drag.origin.y + deltaY })
    positionRef.current = next
    setPosition(next)
  }

  function finishLauncherDrag(event) {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    setIsDragging(false)
    if (!drag.moved) return
    clickBlockedUntilRef.current = Date.now() + 350
    try {
      localStorage.setItem(LAUNCHER_POSITION_KEY, JSON.stringify(positionRef.current))
    } catch {
      setNotice('Bestie’s position couldn’t be saved on this device.')
    }
  }

  function handlePanelPointerDown(event) {
    if (window.matchMedia('(max-width: 600px)').matches || event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button, a, input, textarea')) return
    const bounds = panelRef.current?.getBoundingClientRect()
    if (!bounds) return
    event.currentTarget.setPointerCapture(event.pointerId)
    panelDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origin: { x: bounds.left, y: bounds.top },
      width: bounds.width,
      height: bounds.height,
      moved: false,
    }
  }

  function handlePanelPointerMove(event) {
    const drag = panelDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (Math.abs(deltaX) > 3 || Math.abs(deltaY) > 3) drag.moved = true
    if (!drag.moved) return
    const next = clampPanelPosition({
      x: drag.origin.x + deltaX,
      y: drag.origin.y + deltaY,
    }, drag.width, drag.height)
    panelPositionRef.current = next
    setPanelPosition(next)
  }

  function finishPanelDrag(event) {
    if (panelDragRef.current?.pointerId === event.pointerId) panelDragRef.current = null
  }

  function finishPanelClose(event) {
    if (event.target !== event.currentTarget || !isClosing) return
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = null
    setIsPanelMounted(false)
    setIsClosing(false)
  }

  return (
    <>
      <button
        aria-label="Chat with Bestie"
        className={`bestie-launcher${isDragging ? ' is-dragging' : ''}${isOpen ? ' is-hidden' : ''}`}
        onClick={() => {
          if (Date.now() >= clickBlockedUntilRef.current) openPanel()
        }}
        onPointerCancel={finishLauncherDrag}
        onPointerDown={handleLauncherPointerDown}
        onPointerMove={handleLauncherPointerMove}
        onPointerUp={finishLauncherDrag}
        ref={launcherRef}
        style={{ left: `${position.x}px`, top: `${position.y}px` }}
        type="button"
      >
        <span className="bestie-launcher__letter" aria-hidden="true">B</span>
        <span className="bestie-launcher__heart" aria-hidden="true">♥</span>
      </button>

      {isPanelMounted && (
        <section
          aria-label="Chat with Bestie"
          aria-hidden={!isOpen}
          aria-modal="false"
          className={`bestie-chat${isClosing ? ' is-closing' : ''}${panelPosition ? ' is-positioned' : ''}`}
          inert={!isOpen}
          onAnimationEnd={finishPanelClose}
          ref={panelRef}
          style={{
            '--bestie-viewport-height': `${viewportMetrics.height}px`,
            '--bestie-viewport-top': `${viewportMetrics.top}px`,
            '--bestie-viewport-bottom-offset': `${viewportMetrics.bottomOffset}px`,
            ...(panelPosition ? { left: `${panelPosition.x}px`, top: `${panelPosition.y}px` } : {}),
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              closePanel()
            }
          }}
          role="dialog"
        >
          <header
            className="bestie-chat__header"
            onPointerCancel={finishPanelDrag}
            onPointerDown={handlePanelPointerDown}
            onPointerMove={handlePanelPointerMove}
            onPointerUp={finishPanelDrag}
          >
            <div className="bestie-chat__avatar" aria-hidden="true">B</div>
            <div className="bestie-chat__identity">
              <strong>Bestie</strong>
              <span><i aria-hidden="true" /> Ready to chat</span>
            </div>
            <div className="bestie-chat__header-actions">
              <button aria-label="Start a new chat" disabled={isLoading} onClick={startNewChat} title="New chat" type="button">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </button>
              <button aria-label="Clear conversation" disabled={isLoading || !messages.length} onClick={clearConversation} title="Clear conversation" type="button">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" /></svg>
              </button>
              <button aria-label="Close Bestie" onClick={closePanel} title="Close" type="button">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </div>
          </header>

          <div className="bestie-chat__messages" aria-live="polite" aria-relevant="additions text">
            {messages.length === 0 ? (
              <div className="bestie-chat__welcome">
                <div className="bestie-chat__avatar bestie-chat__welcome-avatar" aria-hidden="true">B</div>
                <h2>Hey bestie! 💚</h2>
                <p>I'm Bestie, your AI companion. You can ask me anything!</p>
                <div className="bestie-chat__suggestions">
                  <span>Try asking</span>
                  {SUGGESTIONS.map((suggestion) => (
                    <button disabled={isLoading} key={suggestion} onClick={() => void sendMessage(suggestion)} type="button">{suggestion}</button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => (
                <article className={`bestie-chat__message bestie-chat__message--${message.role}`} key={message.id}>
                  {message.role === 'assistant' && !message.failed && <span className="bestie-chat__message-avatar" aria-hidden="true">B</span>}
                  <div className="bestie-chat__bubble">
                    {message.failed ? (
                      <>
                        <p>{message.error || 'I couldn’t reply just now. Want to try again?'}</p>
                        <button className="bestie-chat__retry" disabled={isLoading} onClick={() => void retryLastMessage()} type="button">↻ Retry</button>
                      </>
                    ) : message.role === 'assistant' ? (
                      <>
                        <MarkdownMessage content={message.content} />
                        <button className="bestie-chat__copy" aria-label="Copy response" onClick={() => void copyMessage(message)} type="button">
                          {copiedMessageId === message.id ? 'Copied' : 'Copy'}
                        </button>
                      </>
                    ) : <p>{message.content}</p>}
                  </div>
                </article>
              ))
            )}
            {isLoading && (
              <div className="bestie-chat__message bestie-chat__message--assistant" role="status" aria-label="Bestie is typing">
                <span className="bestie-chat__message-avatar" aria-hidden="true">B</span>
                <div className="bestie-chat__typing"><i /><i /><i /><span>Bestie is thinking</span></div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {notice && <p className="bestie-chat__notice" role="status">{notice}</p>}
          <form className="bestie-chat__composer" onSubmit={handleSubmit}>
            <label className="bestie-chat__sr-only" htmlFor="bestie-message">Message Bestie</label>
            <textarea
              autoComplete="off"
              id="bestie-message"
              maxLength={8000}
              onChange={(event) => {
                setDraft(event.target.value)
                event.currentTarget.style.height = 'auto'
                event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 112)}px`
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void sendMessage()
                }
              }}
              placeholder="Ask me anything…"
              ref={inputRef}
              rows={1}
              value={draft}
            />
            <button aria-label="Send message" disabled={isLoading || hasFailedMessage || !draft.trim()} type="submit">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 4 17 8-17 8 3-8-3-8Zm3 8h14" /></svg>
            </button>
          </form>
          <p className="bestie-chat__privacy">Bestie’s replies may be inaccurate. Don’t share sensitive information.</p>
        </section>
      )}
    </>
  )
}
