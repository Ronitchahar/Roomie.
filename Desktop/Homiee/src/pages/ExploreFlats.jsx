import { useCallback, useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import { BottomSheet, Button, Chip, EmptyState, Skeleton } from '../components/ui/index.js'
import FlatFilters from '../components/FlatFilters.jsx'
import PropertyCard from '../components/PropertyCard.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import { registerBackHandler } from '../utils/backNavigation.js'
import RentOfferPanel from '../components/RentOfferPanel.jsx'
import VisitSchedulePanel from '../components/VisitSchedulePanel.jsx'
import SwipeDeck from '../components/SwipeDeck.jsx'
import { getAvailablePropertyById, getPropertyConversation, listPropertyMessages, markPropertyMessagesRead, sendPropertyMessage } from '../services/roomieApi.js'
import { openExternalGoogleMapsDirections } from '../services/roomieDeviceActions.js'
import '../styles/ExploreFlats.css'
import { formatMessageTimestamp } from '../utils/chatFormatting.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'
import { buildDirectionsUrl, getValidCoordinates } from '../utils/mapsDirections.js'

const DEFAULT_FILTERS = {
  location: '',
  rentRange: 'any',
  propertyType: 'any',
  bedrooms: 'any',
  amenities: [],
}

function matchesRentRange(rent, range) {
  if (range === 'under-10000') return rent < 10000
  if (range === '10000-15000') return rent >= 10000 && rent <= 15000
  if (range === 'over-15000') return rent > 15000
  return true
}

const DIRECTIONS_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="3 11 22 2 13 21 11 13 3 11" />
  </svg>
)

function matchesBedrooms(bedrooms, selection) {
  if (selection === 'studio') return bedrooms === 0
  if (selection === '1') return bedrooms === 1
  if (selection === '2') return bedrooms === 2
  if (selection === '3-plus') return bedrooms >= 3
  return true
}

async function getLiveSeekerOrigin() {
  try {
    if (Capacitor.isNativePlatform()) {
      let permission = await Geolocation.checkPermissions()
      if (permission.location !== 'granted' && permission.coarseLocation !== 'granted') {
        if (permission.location === 'denied' && permission.coarseLocation === 'denied') {
          return null
        }
        permission = await Geolocation.requestPermissions({ permissions: ['location'] })
      }
      const hasFine = permission.location === 'granted'
      const hasCoarse = permission.coarseLocation === 'granted'
      if (!hasFine && !hasCoarse) return null

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: hasFine,
        timeout: 10000,
        maximumAge: 0,
      })
      return getValidCoordinates(position?.coords)
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return null
    }

    return await new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => resolve(getValidCoordinates(position?.coords)),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      )
    })
  } catch {
    return null
  }
}

function ExploreFlats({
  role,
  userId,
  profile,
  onProfile,
  onBack,
  onChat,
  unreadChatCount,
  onUnreadChatCountChange,
  savedPropertyIds,
  interestedPropertyIds = [],
  swipedPropertyIds = [],
  onToggleSavedProperty,
  onMarkPropertyInterested,
  onPropertySwiped,
  onResetPropertySwipes,
  availableProperties = [],
}) {
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, amenities: [] })
  const [appliedFilters, setAppliedFilters] = useState({ ...DEFAULT_FILTERS, amenities: [] })
  const [viewMode, setViewMode] = useState('discovery')
  const [savedOnly, setSavedOnly] = useState(false)
  const [interestedOnly, setInterestedOnly] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [focusSearchInFilters, setFocusSearchInFilters] = useState(false)
  const [selectedProperty, setSelectedProperty] = useState(null)
  const [propertyLoading, setPropertyLoading] = useState(false)
  const [propertyError, setPropertyError] = useState('')
  const [directionsLoading, setDirectionsLoading] = useState(false)
  const [directionsNotice, setDirectionsNotice] = useState('')
  const [directionsError, setDirectionsError] = useState('')
  const [conversationId, setConversationId] = useState(null)
  const [toolsExpanded, setToolsExpanded] = useState(false)
  const [messages, setMessages] = useState([])
  const [messageText, setMessageText] = useState('')
  const [chatError, setChatError] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [messageSending, setMessageSending] = useState(false)
  const propertyRequestRef = useRef(0)
  const messagesElement = useRef(null)
  const stayAtBottom = useRef(true)

  const closePropertyDialog = useCallback(() => {
    propertyRequestRef.current += 1
    setSelectedProperty(null)
    setPropertyLoading(false)
    setPropertyError('')
    setDirectionsLoading(false)
    setDirectionsNotice('')
    setDirectionsError('')
    setConversationId(null)
    setToolsExpanded(false)
    setMessages([])
    stayAtBottom.current = true
    setMessageText('')
    setChatError('')
  }, [])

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
        logDevError('property chat refresh', error)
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

  function applyFilters(event) {
    event.preventDefault()
    setAppliedFilters(filters)
    setFiltersOpen(false)
  }

  function clearFilters() {
    const resetFilters = { ...DEFAULT_FILTERS, amenities: [] }
    setFilters(resetFilters)
    setAppliedFilters(resetFilters)
    setSavedOnly(false)
    setInterestedOnly(false)
    setFiltersOpen(false)
  }

  const allProperties = Array.isArray(availableProperties) ? availableProperties : []
  const filteredProperties = allProperties.filter((property) => {
    const locationMatches = `${property.title} ${property.location}`
      .toLowerCase()
      .includes(appliedFilters.location.trim().toLowerCase())
    const typeMatches = appliedFilters.propertyType === 'any'
      || (property.propertyType || '').toLowerCase() === appliedFilters.propertyType
    const amenitiesMatch = appliedFilters.amenities.every((amenity) => (property.amenities || []).includes(amenity))
    const favoriteMatches = !savedOnly || savedPropertyIds.includes(property.id)
    const interestedMatches = !interestedOnly || interestedPropertyIds.includes(property.id)

    return locationMatches
      && typeMatches
      && matchesRentRange(property.rent, appliedFilters.rentRange)
      && matchesBedrooms(Number(property.bedrooms || 0), appliedFilters.bedrooms)
      && amenitiesMatch
      && favoriteMatches
      && interestedMatches
  })
  const deckProperties = savedOnly || interestedOnly
    ? filteredProperties
    : filteredProperties.filter((property) => !swipedPropertyIds.includes(property.id))

  const activeFilterCount =
    (appliedFilters.location.trim() ? 1 : 0) +
    (appliedFilters.rentRange !== 'any' ? 1 : 0) +
    (appliedFilters.propertyType !== 'any' ? 1 : 0) +
    (appliedFilters.bedrooms !== 'any' ? 1 : 0) +
    appliedFilters.amenities.length

  async function openProperty(property) {
    const requestId = propertyRequestRef.current + 1
    propertyRequestRef.current = requestId
    setSelectedProperty(property)
    setPropertyLoading(true)
    setPropertyError('')
    setDirectionsLoading(false)
    setDirectionsNotice('')
    setDirectionsError('')
    setConversationId(null)
    setToolsExpanded(false)
    setChatError('')
    setMessages([])
    stayAtBottom.current = true
    setMessageText('')
    try {
      const currentProperty = await getAvailablePropertyById(property.id)
      if (propertyRequestRef.current !== requestId) return
      if (!currentProperty) {
        setPropertyError('This property is no longer available.')
        return
      }
      setSelectedProperty(currentProperty)
    } catch (error) {
      logDevError('property details load', error)
      if (propertyRequestRef.current === requestId) {
        setPropertyError(getUserFacingError(error, 'Property details could not be loaded. Please try again.'))
      }
    } finally {
      if (propertyRequestRef.current === requestId) setPropertyLoading(false)
    }
  }

  async function openChat(property, expandTools = false) {
    if (chatLoading || conversationId) return
    setSelectedProperty(property)
    setToolsExpanded(expandTools)
    setChatError('')
    setChatLoading(true)
    try {
      if (onMarkPropertyInterested && !interestedPropertyIds.includes(property.id)) {
        await onMarkPropertyInterested(property.id)
      }
      const id = await getPropertyConversation(property.id)
      setConversationId(id)
      await markPropertyMessagesRead(id)
      await onUnreadChatCountChange?.()
    } catch (error) {
      logDevError('property chat open', error)
      setChatError(getUserFacingError(error, 'Could not open the chat. Please try again in a moment.'))
    } finally {
      setChatLoading(false)
    }
  }

  async function openPropertyDirections(property) {
    if (directionsLoading) return
    const destination = getValidCoordinates(property)
    if (!destination) {
      setDirectionsNotice('')
      setDirectionsError('Coordinates not available')
      return
    }

    setDirectionsLoading(true)
    setDirectionsNotice('')
    setDirectionsError('')
    try {
      const origin = await getLiveSeekerOrigin()
      if (!origin) {
        setDirectionsNotice('Allow location access to get directions from your current location.')
      }
      const directionsUrl = buildDirectionsUrl(origin, destination)
      if (!directionsUrl) {
        setDirectionsError('Directions are unavailable because this property has no valid saved coordinates.')
        return
      }
      await openExternalGoogleMapsDirections(directionsUrl)
    } catch (error) {
      logDevError('Google Maps directions open', error)
      setDirectionsError('Could not open Google Maps. Try again or open the link in your browser.')
    } finally {
      setDirectionsLoading(false)
    }
  }

  async function submitMessage(event) {
    event.preventDefault()
    if (!conversationId || !messageText.trim() || messageSending) return
    setMessageSending(true)
    setChatError('')
    try {
      await sendPropertyMessage(conversationId, messageText)
      setMessageText('')
      stayAtBottom.current = true
      setMessages(await listPropertyMessages(conversationId))
    } catch (error) {
      logDevError('property message send', error)
      setChatError(getUserFacingError(error, 'Could not send the message. Please try again.'))
    } finally {
      setMessageSending(false)
    }
  }

  function decideOnProperty(action, property) {
    onPropertySwiped?.(property.id)
    if (action === 'interested') {
      Promise.resolve(onMarkPropertyInterested?.(property.id))
        .catch((error) => {
          logDevError('property interest mark', error)
          window.alert(getUserFacingError(error, 'Could not save your interest. Please try again.'))
        })
    }
  }

  const selectedCoordinates = getValidCoordinates(selectedProperty)

  const propertyDetailsFooter = selectedProperty && !propertyLoading && !propertyError && !conversationId ? (
    <div className="property-sheet__cta-bar">
      <div className="property-sheet__cta-secondary">
        <Button
          disabled={chatLoading}
          fullWidth
          onClick={() => void openChat(selectedProperty, true)}
          size="sm"
          variant="accent"
        >
          Make offer
        </Button>
        <Button
          disabled={chatLoading}
          fullWidth
          onClick={() => void openChat(selectedProperty, true)}
          size="sm"
          variant="secondary"
        >
          Schedule visit
        </Button>
      </div>
      <Button disabled={chatLoading} fullWidth onClick={() => void openChat(selectedProperty, false)}>
        {chatLoading
          ? 'Opening chat…'
          : interestedPropertyIds.includes(selectedProperty.id)
            ? 'Continue chat with owner'
            : 'Mark interested & chat with owner'}
      </Button>
    </div>
  ) : null

  return (
    <RoleHomeLayout role={role} userId={userId} profile={profile} onProfile={onProfile} onChat={onChat} unreadChatCount={unreadChatCount} backLabel="Back" onBack={onBack}>
      <section className="discovery-sticky-header" aria-label="Explore homes header">
        <div className="discovery-header__top">
          <div>
            <h1 className="discovery-header__title">Explore</h1>
            <p className="discovery-header__count" aria-live="polite">
              {filteredProperties.length} {filteredProperties.length === 1 ? 'home' : 'homes'}
              {' · '}{savedPropertyIds.length} saved
              {' · '}{interestedPropertyIds.length} interested
            </p>
          </div>
          <div className="discovery-view-switch" role="group" aria-label="Property view">
            <button
              aria-pressed={viewMode === 'list'}
              className={`discovery-view-switch__btn${viewMode === 'list' ? ' is-active' : ''}`}
              onClick={() => setViewMode('list')}
              type="button"
            >
              List
            </button>
            <button
              aria-pressed={viewMode === 'discovery'}
              className={`discovery-view-switch__btn${viewMode === 'discovery' ? ' is-active' : ''}`}
              onClick={() => {
                setViewMode('discovery')
              }}
              type="button"
            >
              Swipe
            </button>
          </div>
        </div>

        <div className="discovery-controls">
          <button
            className={`discovery-search-chip${appliedFilters.location.trim() ? ' has-value' : ''}`}
            onClick={() => {
              setFocusSearchInFilters(true)
              setFiltersOpen(true)
            }}
            type="button"
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="9" cy="9" r="5.5" />
              <path d="m13.2 13.2 3.3 3.3" strokeLinecap="round" />
            </svg>
            <span>{appliedFilters.location.trim() ? appliedFilters.location : 'Search city or neighborhood'}</span>
          </button>

          <button
            aria-expanded={filtersOpen}
            className={`discovery-filter-btn${activeFilterCount > 0 ? ' has-active' : ''}`}
            onClick={() => {
              setFocusSearchInFilters(false)
              setFiltersOpen(true)
            }}
            type="button"
          >
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M3 5h14M6 10h8M8.5 15h3" />
            </svg>
            <span>Filters</span>
            {activeFilterCount > 0 && <span className="discovery-filter-badge">{activeFilterCount}</span>}
          </button>
        </div>

        <div className="discovery-tabs" role="group" aria-label="Property collections">
          <Chip
            onClick={() => {
              setInterestedOnly((current) => !current)
              setSavedOnly(false)
            }}
            selected={interestedOnly}
          >
            Interested ({interestedPropertyIds.length})
          </Chip>
          <Chip
            onClick={() => {
              setSavedOnly((current) => !current)
              setInterestedOnly(false)
            }}
            selected={savedOnly}
          >
            Saved ({savedPropertyIds.length})
          </Chip>
        </div>
      </section>

      <section className="role-home__section" aria-label="Property results">
        {filteredProperties.length === 0 ? (
          <EmptyState
            action={{ label: 'Clear filters', onClick: clearFilters, variant: 'secondary' }}
            description="Try a different location or clear one of your active filters."
            icon="⌂"
            title="No properties match these filters"
          />
        ) : viewMode === 'list' ? (
          <div className="discovery-list">
            {filteredProperties.map((property) => (
              <PropertyCard
                isSaved={savedPropertyIds.includes(property.id)}
                key={property.id}
                onToggleSave={onToggleSavedProperty}
                onView={openProperty}
                property={property}
              />
            ))}
          </div>
        ) : (
          <SwipeDeck
            activeIndex={0}
            emptyDescription="You have explored every available home in this search."
            emptyTitle="You're all caught up"
            items={deckProperties}
            onDecision={decideOnProperty}
            onReset={onResetPropertySwipes}
            renderCard={(property, isDeckPreview) => (
              <PropertyCard
                isDeckPreview={isDeckPreview}
                isSaved={savedPropertyIds.includes(property.id)}
                mode="discovery"
                onToggleSave={onToggleSavedProperty}
                onView={openProperty}
                property={property}
              />
            )}
          />
        )}
      </section>

      <BottomSheet
        eyebrow="Filters"
        onClose={() => setFiltersOpen(false)}
        open={filtersOpen}
        registerBackHandler={registerBackHandler}
        title="Find a place that fits"
      >
        <FlatFilters
          autoFocusLocation={focusSearchInFilters}
          filters={filters}
          onChange={setFilters}
          onClear={clearFilters}
          onSubmit={applyFilters}
        />
      </BottomSheet>

      <BottomSheet
        eyebrow={conversationId ? 'Property Chat' : 'Property Details'}
        footer={propertyDetailsFooter}
        maxWidth="620px"
        onClose={closePropertyDialog}
        open={Boolean(selectedProperty)}
        registerBackHandler={registerBackHandler}
        title={selectedProperty?.title || ''}
      >
        {selectedProperty && (
          <div className={`property-sheet__body${conversationId ? ' is-chatting' : ''}`}>
            {propertyLoading ? (
              <Skeleton variant="card" />
            ) : propertyError ? (
              <div className="property-sheet__status" role="alert">
                <p>{propertyError}</p>
                {propertyError !== 'This property is no longer available.' && (
                  <Button onClick={() => void openProperty(selectedProperty)} size="sm" variant="secondary">Retry</Button>
                )}
              </div>
            ) : !conversationId ? (
              <>
                {selectedProperty.imageUrls.length > 0 ? (
                  <div className="property-sheet__gallery" aria-label="Property photos">
                    {selectedProperty.imageUrls.map((image, index) => (
                      <img key={`${selectedProperty.id}-${image}`} src={image} alt={`${selectedProperty.title}, photo ${index + 1}`} />
                    ))}
                  </div>
                ) : (
                  <div className="property-sheet__no-photos">No property photos available</div>
                )}
                <div className="property-sheet__facts">
                  <strong>₹{selectedProperty.rent.toLocaleString('en-IN')}<small> / month</small></strong>
                  <Chip variant={selectedProperty.is_available ? 'success' : 'default'}>
                    {selectedProperty.is_available ? 'Available' : 'Not available'}
                  </Chip>
                </div>
                <section className="property-sheet__coordinates" aria-labelledby="property-location-title">
                  <h3 id="property-location-title">Location</h3>
                  <p className="property-sheet__location-text">{selectedProperty.location}</p>
                  <Button
                    fullWidth
                    icon={DIRECTIONS_ICON}
                    loading={directionsLoading}
                    onClick={() => void openPropertyDirections(selectedProperty)}
                    variant="secondary"
                  >
                    {directionsLoading ? 'Getting your location…' : 'Directions'}
                  </Button>
                  {selectedCoordinates && (
                    <p className="property-sheet__coords-text t-num">
                      {selectedCoordinates.lat}, {selectedCoordinates.lng}
                    </p>
                  )}
                  {directionsNotice && (
                    <p className="property-sheet__directions-toast" role="status" aria-live="polite">
                      {directionsNotice}
                    </p>
                  )}
                  {directionsError && <p className="property-sheet__directions-error" role="alert">{directionsError}</p>}
                </section>
                <dl className="property-sheet__summary">
                  <div><dt>Property type</dt><dd>{selectedProperty.propertyType}</dd></div>
                  <div><dt>Bedrooms</dt><dd>{selectedProperty.bedrooms === 0 ? 'Studio' : selectedProperty.bedrooms}</dd></div>
                  <div><dt>Deposit</dt><dd>{Number(selectedProperty.deposit) > 0 ? `₹${Number(selectedProperty.deposit).toLocaleString('en-IN')}` : 'Not specified'}</dd></div>
                  {(selectedProperty.furnishing || selectedProperty.furnishing_type) && (
                    <div><dt>Furnishing</dt><dd>{selectedProperty.furnishing || selectedProperty.furnishing_type}</dd></div>
                  )}
                </dl>
                <section className="property-sheet__section">
                  <h3>About this home</h3>
                  <p>{selectedProperty.description || 'No description provided.'}</p>
                </section>
                {selectedProperty.amenities.length > 0 && (
                  <section className="property-sheet__section">
                    <h3>Amenities</h3>
                    <ul className="property-sheet__chips">
                      {selectedProperty.amenities.map((amenity) => (
                        <li key={amenity}><Chip variant="accent">{amenity}</Chip></li>
                      ))}
                    </ul>
                  </section>
                )}
                {selectedProperty.houseRules.length > 0 && (
                  <section className="property-sheet__section">
                    <h3>House rules</h3>
                    <ul className="property-sheet__chips">
                      {selectedProperty.houseRules.map((rule) => (
                        <li key={rule}><Chip variant="default">{rule}</Chip></li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            ) : (
              <>
                <div
                  className="owner-chat__messages"
                  aria-live="polite"
                  ref={messagesElement}
                  onScroll={(event) => {
                    const element = event.currentTarget
                    stayAtBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 72
                  }}
                >
                  {messages.length === 0 ? <p>Ask about move-in date, rent, deposit, or house rules.</p> : messages.map((message) => (
                    <div className={`owner-chat__message${message.sender_id === userId ? ' is-own' : ''}`} key={message.id}>
                      <p>{message.content}</p>
                      <time dateTime={message.created_at}>{formatMessageTimestamp(message.created_at)}</time>
                    </div>
                  ))}
                </div>
                <details
                  className="property-chat-inbox__tools"
                  onToggle={(event) => setToolsExpanded(event.currentTarget.open)}
                  open={toolsExpanded}
                >
                  <summary>Rent offers &amp; visits</summary>
                  <RentOfferPanel conversationId={conversationId} userId={userId} />
                  <VisitSchedulePanel conversationId={conversationId} userId={userId} />
                </details>
                {chatError && <p className="owner-chat__error" role="alert">{chatError}</p>}
                <form className="owner-chat__form" onSubmit={submitMessage}>
                  <textarea
                    value={messageText}
                    onChange={(event) => setMessageText(event.target.value)}
                    placeholder="Ask about rent or availability..."
                    maxLength={2000}
                    aria-label="Message"
                    rows={2}
                  />
                  <Button disabled={!messageText.trim() || messageSending} size="sm" type="submit">
                    {messageSending ? 'Sending…' : 'Send'}
                  </Button>
                </form>
              </>
            )}
            {chatError && !conversationId && <p className="owner-chat__error" role="alert">{chatError}</p>}
          </div>
        )}
      </BottomSheet>
    </RoleHomeLayout>
  )
}

export default ExploreFlats
