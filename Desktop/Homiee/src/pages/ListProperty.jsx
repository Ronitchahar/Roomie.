import { useEffect, useRef, useState } from 'react'
import Button from '../components/Button.jsx'
import Card from '../components/Card.jsx'
import { Chip, EmptyState } from '../components/ui/index.js'
import OwnerPropertyForm from '../components/OwnerPropertyForm.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import ProfileCompletionLink from '../components/ProfileCompletionLink.jsx'
import RoomieSelect from '../components/RoomieSelect.jsx'
import RentOfferPanel from '../components/RentOfferPanel.jsx'
import VisitSchedulePanel from '../components/VisitSchedulePanel.jsx'
import { getPropertyConversation, listPropertyMessages, markPropertyMessagesRead, sendPropertyMessage } from '../services/roomieApi.js'
import { registerBackHandler } from '../utils/backNavigation.js'
import { formatMessageTimestamp } from '../utils/chatFormatting.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'

function ListProperty({
  role,
  userId,
  profile,
  profileCompletion,
  profileCompletionDismissed,
  onDismissProfileCompletion,
  onProfile,
  onBack,
  onChat,
  unreadChatCount,
  onUnreadChatCountChange,
  onNavigate,
  ownerProperties = [],
  onCreateProperty,
  onUpdateProperty,
  onSetAvailability,
  onDeleteOwnerProperty,
  ownerInterests = [],
  onUpdatePropertyInterestStatus,
}) {
  const [formOpen, setFormOpen] = useState(false)
  const [formUploading, setFormUploading] = useState(false)
  const [savedMessage, setSavedMessage] = useState('')
  const [editingProperty, setEditingProperty] = useState(null)
  const [activeLead, setActiveLead] = useState(null)
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [messageText, setMessageText] = useState('')
  const [chatError, setChatError] = useState('')
  const [updatingInterestId, setUpdatingInterestId] = useState('')
  const [interestStatusError, setInterestStatusError] = useState('')
  const [activeListingIndex, setActiveListingIndex] = useState(0)
  const [activeInterestIndex, setActiveInterestIndex] = useState(0)
  const messagesElement = useRef(null)
  const ownerListingsElement = useRef(null)
  const ownerInterestsElement = useRef(null)
  const stayAtBottom = useRef(true)

  useEffect(() => {
    if (!formOpen && !activeLead) return undefined
    return registerBackHandler(() => {
      if (activeLead) {
        setActiveLead(null)
        setConversationId(null)
        return true
      }
      if (formOpen) {
        if (formUploading) return true
        setFormOpen(false)
        setEditingProperty(null)
        return true
      }
      return false
    })
  }, [activeLead, formOpen, formUploading])

  useEffect(() => {
    if (!conversationId) return
    let alive = true
    async function refresh() {
      try {
        await markPropertyMessagesRead(conversationId)
        const rows = await listPropertyMessages(conversationId)
        if (alive) setMessages(rows)
        if (alive) await onUnreadChatCountChange?.()
      } catch (error) {
        logDevError('owner chat messages refresh', error)
        if (alive) setChatError(getUserFacingError(error, 'Messages could not be loaded. Please try again in a moment.'))
      }
    }
    refresh()
    const timer = window.setInterval(refresh, 4000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [conversationId, onUnreadChatCountChange])

  useEffect(() => {
    const element = messagesElement.current
    if (element && stayAtBottom.current) element.scrollTop = element.scrollHeight
  }, [messages])

  async function openChat(lead) {
    setActiveLead(lead)
    setChatError('')
    setMessages([])
    stayAtBottom.current = true
    try {
      const id = await getPropertyConversation(lead.property_id, lead.seeker_id)
      setConversationId(id)
      await markPropertyMessagesRead(id)
      await onUnreadChatCountChange?.()
    } catch (error) {
      logDevError('owner lead chat open', error)
      setChatError(getUserFacingError(error, 'Could not open the chat. Please try again in a moment.'))
    }
  }

  async function submitMessage(event) {
    event.preventDefault()
    if (!conversationId || !messageText.trim()) return
    try {
      await sendPropertyMessage(conversationId, messageText)
      setMessageText('')
      stayAtBottom.current = true
      setMessages(await listPropertyMessages(conversationId))
    } catch (error) {
      logDevError('owner lead message send', error)
      setChatError(getUserFacingError(error, 'Could not send the message. Please try again.'))
    }
  }

  async function changeInterestStatus(interestId, status) {
    setUpdatingInterestId(interestId)
    setInterestStatusError('')
    try {
      await onUpdatePropertyInterestStatus(interestId, status)
    } catch (error) {
      logDevError('inquiry status update', error)
      setInterestStatusError(getUserFacingError(error, 'Could not update the status. Please try again.'))
    } finally {
      setUpdatingInterestId('')
    }
  }

  async function handleCreate(property) {
    return onCreateProperty(property)
  }

  function handlePropertySaved() {
    setFormOpen(false)
    setEditingProperty(null)
    setSavedMessage(editingProperty ? 'Your property was updated.' : 'Your property has been published to ROOMIE.')
  }

  async function handleUpdate(id, values) {
    return onUpdateProperty(id, values)
  }

  function scrollToListing(index) {
    const safeIndex = Math.max(0, Math.min(index, ownerProperties.length - 1))
    const element = ownerListingsElement.current
    const card = element?.querySelector(`[data-owner-listing-index="${safeIndex}"]`)
    if (element && card) {
      element.scrollTo({ left: card.offsetLeft - element.offsetLeft, behavior: 'smooth' })
    }
    setActiveListingIndex(safeIndex)
  }

  function updateActiveListing() {
    const element = ownerListingsElement.current
    if (!element) return
    const cards = Array.from(element.querySelectorAll('[data-owner-listing-index]'))
    if (!cards.length) return
    const left = element.getBoundingClientRect().left
    let closestIndex = 0
    let closestDistance = Number.POSITIVE_INFINITY
    cards.forEach((card, index) => {
      const distance = Math.abs(card.getBoundingClientRect().left - left)
      if (distance < closestDistance) {
        closestDistance = distance
        closestIndex = index
      }
    })
    setActiveListingIndex(closestIndex)
  }

  function scrollToInterest(index) {
    const safeIndex = Math.max(0, Math.min(index, ownerInterests.length - 1))
    const element = ownerInterestsElement.current
    const card = element?.querySelector(`[data-owner-interest-index="${safeIndex}"]`)
    if (element && card) {
      element.scrollTo({ left: card.offsetLeft - element.offsetLeft, behavior: 'smooth' })
    }
    setActiveInterestIndex(safeIndex)
  }

  function updateActiveInterest() {
    const element = ownerInterestsElement.current
    if (!element) return
    const cards = Array.from(element.querySelectorAll('[data-owner-interest-index]'))
    if (!cards.length) return
    const left = element.getBoundingClientRect().left
    let closestIndex = 0
    let closestDistance = Number.POSITIVE_INFINITY
    cards.forEach((card, index) => {
      const distance = Math.abs(card.getBoundingClientRect().left - left)
      if (distance < closestDistance) {
        closestDistance = distance
        closestIndex = index
      }
    })
    setActiveInterestIndex(closestIndex)
  }

  function openListingGuide() {
    onNavigate({
      eyebrow: 'OWNER GUIDE',
      title: 'Prepare a strong listing',
      description: 'Helpful information to prepare before publishing a real listing.',
      items: [
        'Use an accurate title and location',
        'State rent, deposit, and what is included',
        'Describe amenities and house rules clearly',
        'Use genuine, clear photos to help people understand the property',
      ],
      notice: 'This guide is informational. Contact and rental negotiation features are separate from property publishing.',
      backLabel: 'Back to dashboard',
    })
  }

  return (
    <RoleHomeLayout role={role} userId={userId} profile={profile} onProfile={onProfile} onChat={onChat} unreadChatCount={unreadChatCount} backLabel="Back" onBack={onBack}>
      <ProfileCompletionLink completion={profileCompletion} dismissed={profileCompletionDismissed} onProfile={onProfile} onDismiss={onDismissProfileCompletion} />
      <section className="role-home__intro">
        <p className="role-home__eyebrow">PROPERTY OWNER HOME</p>
        <h1>Your property dashboard</h1>
        <p className="role-home__body">Create and manage your property listings on ROOMIE.</p>
      </section>

      <Card as="section" className="role-home__card role-home__owner-overview" aria-labelledby="owner-listings-title">
        <p className="role-home__eyebrow">LISTING OVERVIEW</p>
        <h2 id="owner-listings-title">Your listings</h2>
        <p className="role-home__body">{ownerProperties.length} published listing(s)</p>
        {ownerProperties.length === 0 ? (
          <EmptyState
            compact
            description="Add your first property to start receiving inquiries from flat seekers."
            icon="⌂"
            title="No properties yet"
          />
        ) : (
          <div
            className="owner-listings"
            ref={ownerListingsElement}
            onScroll={updateActiveListing}
          >
            {ownerProperties.map((property, index) => (
              <article className="owner-listing" data-owner-listing-index={index} key={property.id}>
                <div className="owner-listing__media">
                  {property.imageUrls?.[0] ? (
                    <img className="owner-listing__image" src={property.imageUrls[0]} alt={property.title} />
                  ) : (
                    <div className="owner-listing__placeholder" role="img" aria-label={`No photo for ${property.title}`}>
                      <span>⌂</span>
                    </div>
                  )}
                  <div className="owner-listing__badges">
                    <Chip variant="accent">Your property</Chip>
                    <Chip variant={property.is_available === false ? 'default' : 'success'}>
                      {property.is_available === false ? 'Unavailable' : 'Available'}
                    </Chip>
                  </div>
                  <strong className="owner-listing__rent t-num">
                    ₹{Number(property.rent || 0).toLocaleString('en-IN')}<small>/month</small>
                  </strong>
                </div>
                <div className="owner-listing__body">
                  <div className="owner-listing__title">
                    <h3>{property.title}</h3>
                    <p>{property.location}</p>
                  </div>
                  {property.description && <p className="owner-listing__description">{property.description}</p>}
                  {property.houseRules?.length > 0 && (
                    <ul className="owner-listing__rules" aria-label="House rules">
                      {property.houseRules.slice(0, 3).map((rule) => <li key={rule}>{rule}</li>)}
                    </ul>
                  )}
                </div>
                <div className="owner-listing__actions">
                <Button type="button" variant="secondary" onClick={() => onSetAvailability(property.id, !property.is_available)}>{property.is_available === false ? 'Mark available' : 'Mark unavailable'}</Button>
                <Button type="button" variant="secondary" onClick={() => { setEditingProperty(property); setFormOpen(true); setSavedMessage('') }}>Edit property</Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const confirmed = window.confirm(`Remove "${property.title}" from your ROOMIE?`)
                    if (confirmed) onDeleteOwnerProperty(property.id)
                  }}
                >
                  Delete property
                </Button>
                </div>
              </article>
            ))}
          </div>
        )}
        {ownerProperties.length > 1 && (
          <div className="owner-listings__controls" aria-label="Listing carousel">
            <button
              type="button"
              aria-label="Previous property"
              disabled={activeListingIndex === 0}
              onClick={() => scrollToListing(activeListingIndex - 1)}
            >
              ‹
            </button>
            <div className="owner-listings__dots" aria-live="polite">
              {ownerProperties.map((property, index) => (
                <button
                  type="button"
                  key={property.id}
                  className={activeListingIndex === index ? 'is-active' : ''}
                  aria-label={`Go to property ${index + 1}`}
                  aria-current={activeListingIndex === index ? 'true' : undefined}
                  onClick={() => scrollToListing(index)}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="Next property"
              disabled={activeListingIndex === ownerProperties.length - 1}
              onClick={() => scrollToListing(activeListingIndex + 1)}
            >
              ›
            </button>
          </div>
        )}
        <Button onClick={() => { setFormOpen((open) => !open); setEditingProperty(null); setSavedMessage('') }}>
          {formOpen ? 'Close form' : 'Add Property'}
        </Button>
        {savedMessage && <p className="owner-listing__success" role="status">{savedMessage}</p>}
      </Card>

      {formOpen && (
        <OwnerPropertyForm
          key={editingProperty?.id || 'new-property'}
          userId={userId}
          initialProperty={editingProperty}
          onCancel={() => { setFormOpen(false); setEditingProperty(null) }}
          onCreate={handleCreate}
          onDelete={onDeleteOwnerProperty}
          onUpdate={handleUpdate}
          onSaved={handlePropertySaved}
          onUploadingChange={setFormUploading}
        />
      )}

      <section className="role-home__section" aria-labelledby="interested-seekers-title">
        <div className="role-home__section-heading">
          <div>
            <p className="role-home__eyebrow">NEW INQUIRIES</p>
            <h2 id="interested-seekers-title">Interested flat seekers</h2>
          </div>
        </div>
        {ownerInterests.length === 0 ? (
          <EmptyState
            compact
            description="When seekers mark interest in your listings, they will appear here."
            icon="♡"
            title="No inquiries yet"
          />
        ) : (
          <div
            className="owner-interests"
            ref={ownerInterestsElement}
            onScroll={updateActiveInterest}
          >
            {ownerInterests.map((lead, index) => (
              <article className="owner-interest" data-owner-interest-index={index} key={lead.interest_id}>
                <div>
                  <strong>{lead.seeker_name}</strong>
                  <p>{lead.property_title}</p>
                  <small>{lead.seeker_location || 'Location not shared'} · {lead.seeker_occupation}</small>
                  <label className="owner-interest__status-label">
                    Interest status
                    <RoomieSelect
                      className="owner-interest__status"
                      value={lead.status || 'interested'}
                      disabled={updatingInterestId === lead.interest_id}
                      onChange={(value) => changeInterestStatus(lead.interest_id, value)}
                      options={[
                        { value: 'interested', label: 'Interested' },
                        { value: 'contacted', label: 'Contacted' },
                        { value: 'negotiating', label: 'Negotiating' },
                        { value: 'closed', label: 'Closed' },
                      ]}
                    />
                  </label>
                </div>
                <Button
                  type="button"
                  variant={activeLead?.interest_id === lead.interest_id ? 'primary' : 'secondary'}
                  onClick={() => openChat(lead)}
                >
                  Chat
                </Button>
              </article>
            ))}
          </div>
        )}
        {ownerInterests.length > 1 && (
          <div className="owner-interests__controls" aria-label="Interested seeker carousel">
            <button
              type="button"
              aria-label="Previous seeker"
              disabled={activeInterestIndex === 0}
              onClick={() => scrollToInterest(activeInterestIndex - 1)}
            >
              ‹
            </button>
            <div className="owner-interests__dots" aria-live="polite">
              {ownerInterests.map((lead, index) => (
                <button
                  type="button"
                  key={lead.interest_id}
                  className={activeInterestIndex === index ? 'is-active' : ''}
                  aria-label={`Go to seeker ${index + 1}`}
                  aria-current={activeInterestIndex === index ? 'true' : undefined}
                  onClick={() => scrollToInterest(index)}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="Next seeker"
              disabled={activeInterestIndex === ownerInterests.length - 1}
              onClick={() => scrollToInterest(activeInterestIndex + 1)}
            >
              ›
            </button>
          </div>
        )}
        {interestStatusError && <p className="owner-chat__error" role="alert">{interestStatusError}</p>}

        {activeLead && (
          <Card as="section" className="owner-chat owner-chat--conversation" aria-label={`Chat with ${activeLead.seeker_name}`}>
            <div className="owner-chat__heading">
              <div>
                <p className="role-home__eyebrow">RENT DISCUSSION</p>
                <h3>{activeLead.property_title}</h3>
              </div>
              <button type="button" onClick={() => { setActiveLead(null); setConversationId(null) }} aria-label="Close chat">×</button>
            </div>
            <div
              className="owner-chat__messages"
              aria-live="polite"
              ref={messagesElement}
              onScroll={(event) => {
                const element = event.currentTarget
                stayAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72
              }}
            >
              {messages.length === 0 ? <p>Start by asking about move-in date, occupants, or preferred rent.</p> : messages.map((message) => (
                <div
                  className={`owner-chat__message${message.sender_id === userId ? ' is-own' : ''}`}
                  key={message.id}
                >
                  <p>{message.content}</p>
                  <time dateTime={message.created_at}>{formatMessageTimestamp(message.created_at)}</time>
                </div>
              ))}
            </div>
            <details className="property-chat-inbox__tools">
              <summary>Rent offers &amp; visits</summary>
              <RentOfferPanel conversationId={conversationId} userId={userId} />
              <VisitSchedulePanel conversationId={conversationId} userId={userId} />
            </details>
            {chatError && <p className="owner-chat__error" role="alert">{chatError}</p>}
            <form className="owner-chat__form" onSubmit={submitMessage}>
              <input
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
                placeholder="Type a message..."
                maxLength={2000}
                aria-label="Message"
              />
              <Button type="submit" disabled={!messageText.trim()}>Send</Button>
            </form>
          </Card>
        )}
      </section>

      <section className="role-home__section">
        <div className="role-home__section-heading">
          <div>
            <p className="role-home__eyebrow">GET READY</p>
            <h2>Owner quick actions</h2>
          </div>
        </div>
        <Button variant="secondary" onClick={openListingGuide}>Listing preparation guide</Button>
      </section>
    </RoleHomeLayout>
  )
}

export default ListProperty
