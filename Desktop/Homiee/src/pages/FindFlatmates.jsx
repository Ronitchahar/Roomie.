import { useEffect, useState } from 'react'
import { BottomSheet, Button, EmptyState, Skeleton } from '../components/ui/index.js'
import FlatmateCard from '../components/FlatmateCard.jsx'
import FlatmateFilters from '../components/FlatmateFilters.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import { registerBackHandler } from '../utils/backNavigation.js'
import SwipeDeck from '../components/SwipeDeck.jsx'
import { getOrCreateFlatmateConversation, listFlatmates } from '../services/roomieApi.js'
import { FLATMATE_LIFESTYLE_OPTIONS } from '../utils/flatmatePreferences.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'
import '../styles/FindFlatmates.css'

const DEFAULT_FILTERS = {
  location: '',
  budget: 'any',
  occupation: 'any',
  lifestyle: [],
}

function matchesBudget(budget, range) {
  if (range === 'under-9000') return budget <= 9000
  if (range === '9001-12000') return budget > 9000 && budget <= 12000
  if (range === 'over-12000') return budget > 12000
  return true
}

function FindFlatmates({
  role,
  userId,
  profile,
  onProfile,
  onBack,
  onChat,
  unreadChatCount,
  onNavigate,
  savedFlatmateIds,
  onToggleSavedFlatmate,
}) {
  const [profiles, setProfiles] = useState([])
  const [loadingProfiles, setLoadingProfiles] = useState(true)
  const [chatStartingId, setChatStartingId] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMoreProfiles, setHasMoreProfiles] = useState(true)
  const [profileError, setProfileError] = useState('')
  useEffect(() => {
    let active = true
    listFlatmates({ offset: 0 }).then((data) => {
      if (active) {
        setProfiles(data)
        setHasMoreProfiles(data.length === 50)
      }
    })
      .catch((error) => {
        logDevError('flatmates list fetch', error)
        if (active) setProfileError(getUserFacingError(error, 'Profiles could not be loaded. Please try again in a moment.'))
      })
      .finally(() => { if (active) setLoadingProfiles(false) })
    return () => { active = false }
  }, [])
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, lifestyle: [] })
  const [appliedFilters, setAppliedFilters] = useState({ ...DEFAULT_FILTERS, lifestyle: [] })
  const [discoveryIndex, setDiscoveryIndex] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [focusSearchInFilters, setFocusSearchInFilters] = useState(false)
  const [savedProfilesOpen, setSavedProfilesOpen] = useState(false)
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('roomie-flatmate-view') === 'list' ? 'list' : 'discovery'
    } catch {
      return 'discovery'
    }
  })

  function applyFilters(event) {
    event.preventDefault()
    setAppliedFilters(filters)
    setDiscoveryIndex(0)
    setFiltersOpen(false)
  }

  function clearFilters() {
    const resetFilters = { ...DEFAULT_FILTERS, lifestyle: [] }
    setFilters(resetFilters)
    setAppliedFilters(resetFilters)
    setDiscoveryIndex(0)
    setFiltersOpen(false)
  }

  const filteredProfiles = profiles.filter((member) => member.id !== userId).filter((member) => {
    const locationMatches = `${member.name} ${member.location}`
      .toLowerCase()
      .includes(appliedFilters.location.trim().toLowerCase())
    const occupationMatches = appliedFilters.occupation === 'any'
      || member.occupationGroup === appliedFilters.occupation
    const lifestyleMatches = appliedFilters.lifestyle.every((preference) => (
      member.lifestyle.includes(preference)
    ))

    return locationMatches
      && occupationMatches
      && matchesBudget(member.budget, appliedFilters.budget)
      && lifestyleMatches
  })

  const profilesWithCompatibility = filteredProfiles
    .slice()
    .sort((left, right) => (
      right.compatibilityScore - left.compatibilityScore
      || left.id.localeCompare(right.id)
    ))

  const activeFilterCount =
    (appliedFilters.location.trim() ? 1 : 0) +
    (appliedFilters.budget !== 'any' ? 1 : 0) +
    (appliedFilters.occupation !== 'any' ? 1 : 0) +
    appliedFilters.lifestyle.length

  async function startChat(member) {
    if (chatStartingId) return
    setChatStartingId(member.id)
    setProfileError('')
    try {
      const conversationId = await getOrCreateFlatmateConversation(member.id)
      if (conversationId) onChat({
        conversation_id: conversationId,
        participant_id: member.id,
        participant_name: member.name,
        participant_avatar_url: member.avatarUrl || null,
        participant_profile: {
          participant_id: member.id,
          full_name: member.name,
          avatar_url: member.avatarUrl || null,
          bio: member.bio || '',
          role: 'flat_seeker',
          location: member.location || '',
          occupation: member.occupation || '',
          occupation_type: member.occupationType || 'any',
          budget: member.budget || 0,
          age: member.age ?? null,
          gender: member.gender || null,
          work_status: member.workStatus || null,
          work_routine: member.workRoutine || null,
          company: member.company || null,
          preferences: { lifestyle: member.lifestyle || [] },
          property_id: null,
          property_title: 'Flatmate chat',
          property_location: null,
          property_type: null,
        },
      })
      else throw new Error('Conversation ID was not returned.')
    } catch (error) {
      logDevError('flatmate conversation create', error)
      setProfileError(getUserFacingError(error, 'Could not start the chat. Please try again.'))
    } finally {
      setChatStartingId(null)
    }
  }

  function openProfile(member) {
    onNavigate({
      eyebrow: 'ROOMIE PROFILE',
      title: member.name,
      description: member.bio,
      items: [
        `Occupation / study: ${member.occupation}`,
        `Current city: ${member.location}`,
        ...(member.workStatus ? [`Status: ${member.workStatus}`] : []),
        ...(member.workRoutine ? [`Work/study routine: ${member.workRoutine}`] : []),
        ...(member.company ? [`Company / organization: ${member.company}`] : []),
        `Monthly budget: ₹${member.budget.toLocaleString('en-IN')}`,
        `Lifestyle: ${member.lifestyle.join(', ')}`,
      ],
      notice: 'This profile is shared by a ROOMIE member.',
      backLabel: 'Back to profiles',
      actionLabel: 'Message',
      onAction: () => startChat(member),
    })
  }

  function decideOnProfile(action, member) {
    if (action === 'interested' && !savedFlatmateIds.includes(member.id)) {
      onToggleSavedFlatmate(member.id)
    }

    setDiscoveryIndex((current) => current + 1)
  }

  async function loadMoreProfiles() {
    if (loadingMore || !hasMoreProfiles) return
    setLoadingMore(true)
    try {
      const data = await listFlatmates({ offset: profiles.length })
      setProfiles((current) => [...current, ...data])
      setHasMoreProfiles(data.length === 50)
    } catch (error) {
      logDevError('flatmates additional profiles fetch', error)
      setProfileError(getUserFacingError(error, 'More profiles could not be loaded.'))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <RoleHomeLayout role={role} userId={userId} profile={profile} onProfile={onProfile} onChat={onChat} unreadChatCount={unreadChatCount} backLabel="Back" onBack={onBack}>
      <section className="discovery-sticky-header" aria-label="Find flatmates header">
        <div className="discovery-header__top">
          <div>
            <h1 className="discovery-header__title">Find flatmates</h1>
            <p className="discovery-header__count" aria-live="polite">
              <span>{filteredProfiles.length} {filteredProfiles.length === 1 ? 'profile' : 'profiles'}</span>
              <button
                className="discovery-saved-count"
                aria-label={`Open ${savedFlatmateIds.length} saved profiles`}
                onClick={() => setSavedProfilesOpen(true)}
                type="button"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78Z" />
                </svg>
                <span>{savedFlatmateIds.length} saved</span>
              </button>
            </p>
          </div>
          <div className="discovery-view-switch" role="group" aria-label="Flatmate view">
            <button
              aria-pressed={viewMode === 'list'}
              className={`discovery-view-switch__btn${viewMode === 'list' ? ' is-active' : ''}`}
              onClick={() => {
                setViewMode('list')
                try { localStorage.setItem('roomie-flatmate-view', 'list') } catch {}
              }}
              type="button"
            >
              List
            </button>
            <button
              aria-pressed={viewMode === 'discovery'}
              className={`discovery-view-switch__btn${viewMode === 'discovery' ? ' is-active' : ''}`}
              onClick={() => {
                setDiscoveryIndex(0)
                setViewMode('discovery')
                try { localStorage.setItem('roomie-flatmate-view', 'discovery') } catch {}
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
            <span>{appliedFilters.location.trim() ? appliedFilters.location : 'Search name or location'}</span>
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
        {profileError && (
          <p className="discovery-chat-error" role="alert">{profileError}</p>
        )}
      </section>

      <section className="role-home__section" aria-label="Flatmate profiles">
        {loadingProfiles ? (
          <div className="discovery-list" aria-busy="true" aria-label="Loading flatmate profiles">
            <Skeleton variant="card" />
            <Skeleton variant="card" />
          </div>
        ) : profileError ? (
          <EmptyState
            description={profileError}
            icon="!"
            title="Could not load profiles"
          />
        ) : filteredProfiles.length === 0 ? (
          <EmptyState
            action={{ label: 'Clear filters', onClick: clearFilters, variant: 'secondary' }}
            description="Try clearing search filters or update your saved preferences from Flatmate Home."
            icon="♡"
            secondaryAction={{ label: 'Edit saved preferences', onClick: onBack, variant: 'ghost' }}
            title="No flatmates match these filters"
          />
        ) : viewMode === 'list' ? (
          <div className="discovery-list">
            {profilesWithCompatibility.map((member) => (
              <FlatmateCard
                isSaved={savedFlatmateIds.includes(member.id)}
                key={member.id}
                messageLoading={chatStartingId === member.id}
                mode="list"
                onToggleSave={onToggleSavedFlatmate}
                onView={openProfile}
                onMessage={startChat}
                profile={member}
              />
            ))}
          </div>
        ) : (
          <SwipeDeck
            activeIndex={discoveryIndex}
            emptyDescription="You have browsed every matching flatmate."
            emptyTitle="You're all caught up"
            items={profilesWithCompatibility}
            onDecision={decideOnProfile}
            onReset={() => setDiscoveryIndex(0)}
            renderCard={(member, isDeckPreview) => (
              <FlatmateCard
                isDeckPreview={isDeckPreview}
                isSaved={savedFlatmateIds.includes(member.id)}
                messageLoading={chatStartingId === member.id}
                mode="discovery"
                onToggleSave={onToggleSavedFlatmate}
                onView={openProfile}
                onMessage={startChat}
                profile={member}
              />
            )}
          />
        )}
      </section>

      {!loadingProfiles && !profileError && hasMoreProfiles && (
        <div className="discovery-load-more">
          <Button disabled={loadingMore} onClick={() => void loadMoreProfiles()} variant="secondary">
            {loadingMore ? 'Loading…' : 'Load more profiles'}
          </Button>
        </div>
      )}

      <BottomSheet
        eyebrow="Saved"
        onClose={() => setSavedProfilesOpen(false)}
        open={savedProfilesOpen}
        registerBackHandler={registerBackHandler}
        title="Saved profiles"
      >
        {savedFlatmateIds.length === 0 ? (
          <EmptyState compact description="Profiles you save will appear here." icon="♡" title="No saved profiles" />
        ) : (
          <div className="discovery-list discovery-list--saved">
            {profiles
              .filter((member) => savedFlatmateIds.includes(member.id))
              .map((member) => (
                <FlatmateCard
                  isSaved
                  key={member.id}
                  messageLoading={chatStartingId === member.id}
                  mode="list"
                  onToggleSave={onToggleSavedFlatmate}
                  onView={openProfile}
                  onMessage={startChat}
                  profile={member}
                />
              ))}
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        eyebrow="Filters"
        onClose={() => setFiltersOpen(false)}
        open={filtersOpen}
        registerBackHandler={registerBackHandler}
        title="Find a good fit"
      >
        <FlatmateFilters
          autoFocusLocation={focusSearchInFilters}
          filters={filters}
          lifestyleOptions={FLATMATE_LIFESTYLE_OPTIONS}
          onChange={setFilters}
          onClear={clearFilters}
          onSubmit={applyFilters}
        />
      </BottomSheet>
    </RoleHomeLayout>
  )
}

export default FindFlatmates
