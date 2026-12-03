import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Card, EmptyState, SearchInput, Skeleton } from '../components/ui/index.js'
import ConversationPartnerPreview from '../components/ConversationPartnerPreview.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import RentOfferPanel from '../components/RentOfferPanel.jsx'
import VisitSchedulePanel from '../components/VisitSchedulePanel.jsx'
import { listPropertyConversations, listPropertyMessages, markPropertyMessagesRead, sendPropertyMessage } from '../services/roomieApi.js'
import { registerBackHandler } from '../utils/backNavigation.js'
import { formatChatTime, formatMessageTimestamp } from '../utils/chatFormatting.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'
import { supabase } from '../lib/supabase.js'
import '../styles/PropertyChats.css'

function initials(name) {
  return (name || 'ROOMIE')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase()
}

function PropertyChats({ role, userId, profile, initialConversationId, initialParticipant, onProfile, unreadChatCount, onUnreadChatCountChange, onBack, onChat }) {
  const [conversations, setConversations] = useState([])
  const [activeConversation, setActiveConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [messageText, setMessageText] = useState('')
  const [search, setSearch] = useState('')
  const [listError, setListError] = useState('')
  const [chatError, setChatError] = useState('')
  const [loading, setLoading] = useState(true)
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [messageSending, setMessageSending] = useState(false)
  const [failedMessage, setFailedMessage] = useState('')
  const [partnerPreviewId, setPartnerPreviewId] = useState(null)
  const messagesElement = useRef(null)
  const stayAtBottom = useRef(true)
  const sending = useRef(false)
  const activeConversationId = useRef(null)
  const initialConversationHandledId = useRef(null)

  const closePartnerPreview = useCallback(() => setPartnerPreviewId(null), [])

  const selectConversation = useCallback((conversation) => {
    if (activeConversationId.current === conversation.conversation_id) {
      setActiveConversation(conversation)
      return
    }
    activeConversationId.current = conversation.conversation_id
    setMessages([])
    setMessagesLoading(true)
    setMessageText('')
    setChatError('')
    setFailedMessage('')
    stayAtBottom.current = true
    setActiveConversation(conversation)
  }, [])

  const closeConversation = useCallback(() => {
    activeConversationId.current = null
    setActiveConversation(null)
    setMessages([])
    setMessagesLoading(false)
    setMessageText('')
    setChatError('')
    setFailedMessage('')
  }, [])

  const refreshConversations = useCallback(async () => {
    try {
      const rows = await listPropertyConversations()
      const hintedRows = initialParticipant && initialConversationId
        ? rows.map((conversation) => conversation.conversation_id === initialConversationId
          ? {
              ...conversation,
              participant_id: conversation.participant_id || initialParticipant.participant_id,
              participant_name: initialParticipant.participant_name,
              participant_avatar_url: initialParticipant.participant_avatar_url,
              participant_profile: initialParticipant.participant_profile,
              property_title: conversation.property_id ? conversation.property_title : 'Flatmate chat',
            }
          : conversation)
        : rows
      if (initialParticipant && initialConversationId
        && !hintedRows.some((conversation) => conversation.conversation_id === initialConversationId)) {
        hintedRows.push({
          conversation_id: initialConversationId,
          property_id: null,
          property_title: 'Flatmate chat',
          participant_id: initialParticipant.participant_id,
          participant_name: initialParticipant.participant_name,
          participant_avatar_url: initialParticipant.participant_avatar_url,
          participant_profile: initialParticipant.participant_profile,
          latest_message: null,
          updated_at: new Date().toISOString(),
          unread_count: 0,
        })
      }
      setConversations(hintedRows)
      setListError('')
      if (initialConversationId && (initialParticipant || initialConversationHandledId.current !== initialConversationId)) {
        const conversation = hintedRows.find((item) => item.conversation_id === initialConversationId)
        if (conversation) {
          selectConversation(conversation)
          initialConversationHandledId.current = initialConversationId
        }
      }
    } catch (loadError) {
      logDevError('property conversations fetch', loadError)
      setListError(getUserFacingError(loadError, 'Chats could not be loaded. Please try again in a moment.'))
    } finally {
      setLoading(false)
    }
  }, [initialConversationId, initialParticipant, selectConversation])

  useEffect(() => {
    const initialRefresh = window.setTimeout(() => void refreshConversations(), 0)
    const timer = window.setInterval(refreshConversations, 5000)
    return () => {
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
    }
  }, [refreshConversations])

  useEffect(() => {
    if (!activeConversation) return undefined
    return registerBackHandler(() => {
      closeConversation()
      return true
    })
  }, [activeConversation, closeConversation])

  useEffect(() => {
    if (!activeConversation) {
      return undefined
    }

    let alive = true
    let inFlight = false

    async function refreshMessages() {
      if (inFlight) return
      inFlight = true
      try {
        await markPropertyMessagesRead(activeConversation.conversation_id)
        const rows = await listPropertyMessages(activeConversation.conversation_id)
        if (alive) {
          setMessages(rows)
          setMessagesLoading(false)
          await onUnreadChatCountChange?.()
        }
      } catch (loadError) {
        logDevError('property chat messages fetch', loadError)
        if (alive) {
          setChatError(getUserFacingError(loadError, 'Messages could not be loaded. Please try again in a moment.'))
          setMessagesLoading(false)
        }
      } finally {
        inFlight = false
      }
    }

    void refreshMessages()
    const timer = window.setInterval(refreshMessages, 3000)
    const channel = supabase?.channel(`roomie-conversation-${activeConversation.conversation_id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${activeConversation.conversation_id}`,
      }, () => { void refreshMessages() })
      .subscribe()
    return () => {
      alive = false
      window.clearInterval(timer)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [activeConversation, onUnreadChatCountChange])

  useEffect(() => {
    const element = messagesElement.current
    if (!element || !stayAtBottom.current) return
    element.scrollTop = element.scrollHeight
  }, [messages])

  async function sendMessage(content) {
    if (!activeConversation || !content.trim() || sending.current) return
    const message = content.trim()
    sending.current = true
    setMessageSending(true)
    setChatError('')
    try {
      await sendPropertyMessage(activeConversation.conversation_id, message)
      setMessageText('')
      setFailedMessage('')
      const rows = await listPropertyMessages(activeConversation.conversation_id)
      setMessages(rows)
      stayAtBottom.current = true
      void refreshConversations()
    } catch (sendError) {
      logDevError('property chat message send', sendError)
      setChatError(getUserFacingError(sendError, 'Could not send the message. Please try again.'))
      setFailedMessage(message)
    } finally {
      sending.current = false
      setMessageSending(false)
    }
  }

  function submitMessage(event) {
    event.preventDefault()
    void sendMessage(messageText)
  }

  function handleComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  function handleBack() {
    if (partnerPreviewId) {
      closePartnerPreview()
      return
    }
    if (activeConversation) {
      closeConversation()
      return
    }
    onBack()
  }

  const filteredConversations = conversations.filter((conversation) => {
    const query = search.trim().toLowerCase()
    return !query || [
      conversation.property_title,
      conversation.participant_name,
      conversation.latest_message,
    ].some((value) => String(value || '').toLowerCase().includes(query))
  })

  return (
    <RoleHomeLayout role={role} userId={userId} profile={profile} onProfile={onProfile} onBack={handleBack} onChat={onChat} unreadChatCount={unreadChatCount} backLabel="Back" contentClassName="role-home__content--wide">
      <section className="role-home__intro">
        <p className="role-home__eyebrow">PROPERTY CONVERSATIONS</p>
        <div className="property-chat-inbox__header">
          <h1>
            Chats
            {unreadChatCount > 0 && <span className="property-chat-inbox__total-unread">{unreadChatCount}</span>}
          </h1>
        </div>
        <p className="role-home__body">Discuss rent, move-in dates, and listing details.</p>
      </section>

      {listError && <p className="owner-chat__error" role="alert">{listError}</p>}
      {loading ? (
        <Card padding="md" variant="elevated">
          <div aria-busy="true" aria-label="Loading chats" className="ui-skeleton-group">
            <Skeleton height="56px" variant="rect" />
            <Skeleton height="56px" variant="rect" />
            <Skeleton height="56px" variant="rect" />
          </div>
        </Card>
      ) : conversations.length === 0 ? (
        <EmptyState
          description="Start a conversation from a property or flatmate profile."
          icon="💬"
          title="No chats yet"
        />
      ) : (
        <div className={`property-chat-inbox${activeConversation ? ' property-chat-inbox--chat-open' : ''}`}>
          <aside className="property-chat-inbox__list" aria-label="Chat conversations">
            <SearchInput
              aria-label="Search chats"
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => setSearch('')}
              placeholder="Search conversations"
              value={search}
            />
            <div className="property-chat-inbox__threads">
              {filteredConversations.map((conversation) => (
                <button
                  type="button"
                  className={`property-chat-inbox__thread${activeConversation?.conversation_id === conversation.conversation_id ? ' is-active' : ''}`}
                  key={conversation.conversation_id}
                  onClick={() => { selectConversation(conversation); setListError('') }}
                  aria-current={activeConversation?.conversation_id === conversation.conversation_id ? 'page' : undefined}
                >
                  <span className="property-chat-inbox__avatar" aria-hidden="true">
                    <span>{initials(conversation.participant_name)}</span>
                    {conversation.participant_avatar_url && (
                      <img
                        src={conversation.participant_avatar_url}
                        alt=""
                        onError={(event) => { event.currentTarget.style.display = 'none' }}
                      />
                    )}
                  </span>
                  <span className="property-chat-inbox__thread-copy">
                    <span className="property-chat-inbox__thread-top">
                      <strong>{conversation.participant_name}</strong>
                      <time>{formatChatTime(conversation.updated_at)}</time>
                    </span>
                    <span className="property-chat-inbox__property">{conversation.property_title}</span>
                    <span className="property-chat-inbox__preview">{conversation.latest_message || 'No messages yet'}</span>
                  </span>
                  {Number(conversation.unread_count) > 0 && (
                    <span className="property-chat-inbox__unread" aria-label={`${conversation.unread_count} unread messages`}>
                      {conversation.unread_count}
                    </span>
                  )}
                </button>
              ))}
              {filteredConversations.length === 0 && <p className="property-chat-inbox__empty">No chats match that search.</p>}
            </div>
          </aside>

          {activeConversation ? (
            <Card as="section" className="property-chat-inbox__chat" padding="none" variant="elevated">
              <header className="property-chat-inbox__chat-header">
                <button
                  type="button"
                  className="property-chat-inbox__mobile-back"
                  onClick={closeConversation}
                  aria-label="Back to conversations"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="property-chat-inbox__partner"
                  onClick={() => setPartnerPreviewId(activeConversation.conversation_id)}
                  aria-label={`View ${activeConversation.participant_name}'s profile`}
                >
                  <span className="property-chat-inbox__avatar property-chat-inbox__avatar--large" aria-hidden="true">
                    <span>{initials(activeConversation.participant_name)}</span>
                    {activeConversation.participant_avatar_url && (
                      <img
                        src={activeConversation.participant_avatar_url}
                        alt=""
                        onError={(event) => { event.currentTarget.style.display = 'none' }}
                      />
                    )}
                  </span>
                  <span className="property-chat-inbox__partner-copy">
                    <strong>{activeConversation.participant_name}</strong>
                    <small>{activeConversation.property_title}</small>
                  </span>
                </button>
              </header>

              {messagesLoading ? (
                <div className="property-chat-inbox__messages" role="status" aria-label="Loading conversation">
                  <Skeleton lines={4} variant="text" />
                </div>
              ) : (
                <div
                  className="property-chat-inbox__messages"
                  aria-live="polite"
                  ref={messagesElement}
                  onScroll={(event) => {
                    const element = event.currentTarget
                    stayAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72
                  }}
                >
                  {messages.length === 0 ? (
                    <p className="property-chat-inbox__conversation-empty">Start the conversation with a friendly hello.</p>
                  ) : messages.map((message) => (
                    <div className={`property-chat-inbox__message${message.sender_id === userId ? ' is-own' : ''}`} key={message.id}>
                      {message.sender_id !== userId && (
                        <span className="property-chat-inbox__message-avatar" aria-hidden="true">
                          {activeConversation.participant_avatar_url
                            ? <img src={activeConversation.participant_avatar_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none' }} />
                            : initials(activeConversation.participant_name)}
                        </span>
                      )}
                      <div className="property-chat-inbox__bubble">
                        <p>{message.content}</p>
                        <time dateTime={message.created_at}>{formatMessageTimestamp(message.created_at)}</time>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeConversation.property_id && (
                <details className="property-chat-inbox__tools">
                  <summary>Rent offers &amp; visits</summary>
                  <RentOfferPanel conversationId={activeConversation.conversation_id} userId={userId} />
                  <VisitSchedulePanel conversationId={activeConversation.conversation_id} userId={userId} />
                </details>
              )}

              {chatError && (
                <div className="property-chat-inbox__error" role="alert">
                  <p>{chatError}</p>
                  {failedMessage && (
                    <Button disabled={messageSending} onClick={() => void sendMessage(failedMessage)} size="sm" variant="secondary">
                      {messageSending ? 'Retrying…' : 'Retry send'}
                    </Button>
                  )}
                </div>
              )}

              <form className="property-chat-inbox__composer" onSubmit={submitMessage}>
                <textarea
                  value={messageText}
                  onChange={(event) => setMessageText(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder="Write a message…"
                  maxLength={2000}
                  rows={1}
                  aria-label="Message"
                />
                <Button disabled={!messageText.trim() || messageSending} size="sm" type="submit">
                  {messageSending ? 'Sending…' : 'Send'}
                </Button>
              </form>
              <p className="property-chat-inbox__composer-hint">Enter to send · Shift + Enter for a new line</p>
            </Card>
          ) : (
            <EmptyState
              className="property-chat-inbox__welcome"
              description="Choose a chat to continue the conversation."
              icon="↖"
              title="Select a conversation"
            />
          )}
        </div>
      )}
      {partnerPreviewId && (
        <ConversationPartnerPreview
          key={partnerPreviewId}
          conversationId={partnerPreviewId}
          initialPartner={activeConversation?.conversation_id === partnerPreviewId ? activeConversation.participant_profile : null}
          onClose={closePartnerPreview}
        />
      )}
    </RoleHomeLayout>
  )
}

export default PropertyChats
