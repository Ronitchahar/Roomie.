import { useEffect, useState } from 'react'
import Button from '../components/Button.jsx'
import Card from '../components/Card.jsx'
import FlatmateCard from '../components/FlatmateCard.jsx'
import FlatmateFilters from '../components/FlatmateFilters.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import SwipeDeck from '../components/SwipeDeck.jsx'
import { listFlatmates } from '../services/roomieApi.js'
import { FLATMATE_LIFESTYLE_OPTIONS, matchesFlatmatePreferences } from '../utils/flatmatePreferences.js'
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
  onBack,
  onLogout,
  onNavigate,
  savedFlatmateIds,
  onToggleSavedFlatmate,
  flatmatePreferences,
}) {
  const [profiles, setProfiles] = useState([])
  const [loadingProfiles, setLoadingProfiles] = useState(true)
  const [profileError, setProfileError] = useState('')
  useEffect(() => {
    let active = true
    listFlatmates().then((data) => { if (active) setProfiles(data) })
      .catch((error) => { if (active) setProfileError(error.message || 'Could not load profiles') })
      .finally(() => { if (active) setLoadingProfiles(false) })
    return () => { active = false }
  }, [])
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, lifestyle: [] })
  const [appliedFilters, setAppliedFilters] = useState({ ...DEFAULT_FILTERS, lifestyle: [] })
  const [viewMode, setViewMode] = useState('discovery')
  const [discoveryIndex, setDiscoveryIndex] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)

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

  const filteredProfiles = profiles.filter((profile) => profile.id !== userId).filter((profile) => {
    const locationMatches = `${profile.name} ${profile.location}`
      .toLowerCase()
      .includes(appliedFilters.location.trim().toLowerCase())
    const occupationMatches = appliedFilters.occupation === 'any'
      || profile.occupationGroup === appliedFilters.occupation
    const lifestyleMatches = appliedFilters.lifestyle.every((preference) => (
      profile.lifestyle.includes(preference)
    ))

    return locationMatches
      && occupationMatches
      && matchesBudget(profile.budget, appliedFilters.budget)
      && lifestyleMatches
      && matchesFlatmatePreferences(profile, flatmatePreferences)
  })

  function openProfile(profile) {
    onNavigate({
      eyebrow: 'ROOMIE PROFILE',
      title: profile.name,
      description: profile.bio,
      items: [

        `Occupation / study: ${profile.occupation}`,
        `Preferred location: ${profile.location}`,
        `Monthly budget: ₹${profile.budget.toLocaleString('en-IN')}`,
        `Lifestyle: ${profile.lifestyle.join(', ')}`,
      ],
      notice: 'This profile is shared by a ROOMIE member.',
      backLabel: 'Back to profiles',
    })
  }

  function decideOnProfile(action, profile) {
    if (action === 'interested' && !savedFlatmateIds.includes(profile.id)) {
      onToggleSavedFlatmate(profile.id)
    }

    setDiscoveryIndex((current) => current + 1)
  }

  return (
    <RoleHomeLayout onLogout={onLogout} backLabel="Flatmate home" onBack={onBack} role={role}>
      <section className="role-home__intro">
        <p className="role-home__eyebrow">FLATMATE DISCOVERY</p>
        <h1>Find your kind of people</h1>
        <p className="role-home__body">Discover members looking for a compatible flatshare.</p>
      </section>

      <Button
        className="discovery-filter-toggle"
        variant="secondary"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen((open) => !open)}
      >
        {filtersOpen ? 'Hide filters' : 'Filter flatmates'}
      </Button>
      {filtersOpen && (
        <FlatmateFilters
          filters={filters}
          lifestyleOptions={FLATMATE_LIFESTYLE_OPTIONS}
          onChange={setFilters}
          onClear={clearFilters}
          onSubmit={applyFilters}
        />
      )}

      <section className="role-home__section" aria-labelledby="flatmate-discovery-title">
        <div className="flatmate-discovery__heading">
          <div>
            <p className="role-home__eyebrow">ROOMIE MEMBERS</p>
            <h2 id="flatmate-discovery-title">People to meet</h2>
            <p className="flatmate-discovery__count" aria-live="polite">
              {filteredProfiles.length} {filteredProfiles.length === 1 ? 'profile' : 'profiles'}
              {' · '}{savedFlatmateIds.length} saved
            </p>
          </div>
          <div className="flatmate-discovery__view-switch" role="group" aria-label="Flatmate view">
            <Button
              aria-pressed={viewMode === 'list'}
              className="flatmate-discovery__view-button"
              onClick={() => setViewMode('list')}
              variant={viewMode === 'list' ? 'primary' : 'secondary'}
            >
              List
            </Button>
            <Button
              aria-pressed={viewMode === 'discovery'}
              className="flatmate-discovery__view-button"
              onClick={() => {
                setDiscoveryIndex(0)
                setViewMode('discovery')
              }}
              variant={viewMode === 'discovery' ? 'primary' : 'secondary'}
            >
              Discover
            </Button>
          </div>
        </div>

        {loadingProfiles ? <Card className='role-home__card'><p>Loading ROOMIE profiles…</p></Card> : profileError ? <Card className='role-home__card'><p role='alert'>{profileError}</p></Card> : filteredProfiles.length === 0 ? (
          <Card className="role-home__card flatmate-discovery__empty">
            <h3>No flatmates match these filters</h3>
            <p>Try clearing search filters or update your saved preferences from Flatmate Home.</p>
            <Button onClick={clearFilters} variant="secondary">Clear filters</Button>
            <Button onClick={onBack} variant="secondary">Edit saved preferences</Button>
          </Card>
        ) : viewMode === 'list' ? (
          <div className="flatmate-discovery__profile-list">
            {filteredProfiles.map((profile) => (
              <FlatmateCard
                isSaved={savedFlatmateIds.includes(profile.id)}
                key={profile.id}
                mode="list"
                onToggleSave={onToggleSavedFlatmate}
                onView={openProfile}
                profile={profile}
              />
            ))}
          </div>
        ) : (
          <SwipeDeck
            activeIndex={discoveryIndex}
            emptyDescription="You have browsed every matching flatmate."
            emptyTitle="You're all caught up"
            items={filteredProfiles}
            onDecision={decideOnProfile}
            onReset={() => setDiscoveryIndex(0)}
            renderCard={(profile, isDeckPreview) => (
              <FlatmateCard
                isDeckPreview={isDeckPreview}
                isSaved={savedFlatmateIds.includes(profile.id)}
                mode="discovery"
                onToggleSave={onToggleSavedFlatmate}
                onView={openProfile}
                profile={profile}
              />
            )}
          />
        )}
      </section>
    </RoleHomeLayout>
  )
}

export default FindFlatmates
