import { useState } from 'react'
import Button from '../components/Button.jsx'
import Card from '../components/Card.jsx'
import FlatFilters from '../components/FlatFilters.jsx'
import PropertyCard from '../components/PropertyCard.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import SwipeDeck from '../components/SwipeDeck.jsx'
import '../styles/ExploreFlats.css'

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

function matchesBedrooms(bedrooms, selection) {
  if (selection === 'studio') return bedrooms === 0
  if (selection === '1') return bedrooms === 1
  if (selection === '2') return bedrooms === 2
  if (selection === '3-plus') return bedrooms >= 3
  return true
}

function ExploreFlats({
  role,
  onBack,
  onLogout,
  onNavigate,
  savedPropertyIds,
  onToggleSavedProperty,
  availableProperties = [],
}) {
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, amenities: [] })
  const [appliedFilters, setAppliedFilters] = useState({ ...DEFAULT_FILTERS, amenities: [] })
  const [viewMode, setViewMode] = useState('discovery')
  const [discoveryIndex, setDiscoveryIndex] = useState(0)
  const [savedOnly, setSavedOnly] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)

  function applyFilters(event) {
    event.preventDefault()
    setAppliedFilters(filters)
    setDiscoveryIndex(0)
    setFiltersOpen(false)
  }

  function clearFilters() {
    const resetFilters = { ...DEFAULT_FILTERS, amenities: [] }
    setFilters(resetFilters)
    setAppliedFilters(resetFilters)
    setSavedOnly(false)
    setDiscoveryIndex(0)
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

    return locationMatches
      && typeMatches
      && matchesRentRange(property.rent, appliedFilters.rentRange)
      && matchesBedrooms(Number(property.bedrooms || 0), appliedFilters.bedrooms)
      && amenitiesMatch
      && favoriteMatches
  })

  function openProperty(property) {
    const bedroomLabel = property.bedrooms === 0
      ? 'Studio'
      : `${property.bedrooms} ${property.bedrooms === 1 ? 'bedroom' : 'bedrooms'}`

    onNavigate({
      eyebrow: 'ROOMIE PROPERTY',
      title: property.title,
      description: property.description,
      items: [
        `${property.propertyType} · ${bedroomLabel}`,
        `Monthly rent: ₹${property.rent.toLocaleString('en-IN')}`,
        ...(property.deposit ? [`Deposit: ₹${Number(property.deposit).toLocaleString('en-IN')}`] : []),
        ...(property.amenities || []).map((amenity) => `Amenity: ${amenity}`),
        ...(property.houseRules || []),
      ],
      notice: 'Property details are provided by the listing owner. Verify details before making a rental decision.',
      backLabel: 'Back to flats',
    })
  }

  function decideOnProperty(action, property) {
    if (action === 'interested' && !savedPropertyIds.includes(property.id)) {
      onToggleSavedProperty(property.id)
    }

    setDiscoveryIndex((current) => current + 1)
  }

  return (
    <RoleHomeLayout onLogout={onLogout} backLabel="Welcome" onBack={onBack} role={role}>
      <section className="role-home__intro">
        <p className="role-home__eyebrow">FLAT DISCOVERY</p>
        <h1>Find a place to call home</h1>
        <p className="role-home__body">Explore available homes and narrow down what matters to you.</p>
      </section>

      <Button
        className="discovery-filter-toggle"
        variant="secondary"
        aria-expanded={filtersOpen}
        onClick={() => setFiltersOpen((open) => !open)}
      >
        {filtersOpen ? 'Hide filters' : 'Filter homes'}
      </Button>
      {filtersOpen && (
        <FlatFilters
          filters={filters}
          onChange={setFilters}
          onSubmit={applyFilters}
          onClear={clearFilters}
        />
      )}

      <section className="role-home__section" aria-labelledby="homes-heading">
        <div className="flat-discovery__heading">
          <div>
            <p className="role-home__eyebrow">LIVE LISTINGS</p>
            <h2 id="homes-heading">Homes to explore</h2>
            <p className="flat-discovery__count" aria-live="polite">
              {filteredProperties.length} {filteredProperties.length === 1 ? 'home' : 'homes'}
              {' · '}{savedPropertyIds.length} saved
            </p>
          </div>
          <div className="flat-discovery__view-switch" role="group" aria-label="Property view">
            <Button
              aria-pressed={viewMode === 'list'}
              className="flat-discovery__view-button"
              onClick={() => setViewMode('list')}
              variant={viewMode === 'list' ? 'primary' : 'secondary'}
            >
              List
            </Button>
            <Button
              aria-pressed={viewMode === 'discovery'}
              className="flat-discovery__view-button"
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

        {filteredProperties.length === 0 ? (
          <Card className="role-home__card flat-discovery__empty">
            <h3>No properties match these filters</h3>
            <p>Try a different location or clear one of the selected filters.</p>
            <Button onClick={clearFilters} variant="secondary">Clear filters</Button>
          </Card>
        ) : viewMode === 'list' ? (
          <div className="flat-discovery__property-list">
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
          <div className="flat-discovery__discover">
            <SwipeDeck
              activeIndex={discoveryIndex}
              emptyDescription="You have explored every available home in this search."
              emptyTitle="You're all caught up"
              items={filteredProperties}
              onDecision={decideOnProperty}
              onReset={() => setDiscoveryIndex(0)}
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
            <Button
              aria-pressed={savedOnly}
              className="flat-discovery__saved-filter"
              onClick={() => {
                setSavedOnly((current) => !current)
                setDiscoveryIndex(0)
              }}
              variant={savedOnly ? 'primary' : 'secondary'}
            >
              {savedOnly ? 'Showing saved homes' : 'Browse saved homes'}
            </Button>
          </div>
        )}
      </section>
    </RoleHomeLayout>
  )
}

export default ExploreFlats
