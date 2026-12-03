import { Button, Chip, SearchInput } from './ui/index.js'
import RoomieSelect from './RoomieSelect.jsx'

const AMENITIES = ['Furnished', 'Laundry', 'Parking', 'Pet friendly', 'Outdoor space']

function FlatFilters({ filters, onChange, onSubmit, onClear, autoFocusLocation = false }) {
  function updateFilter(key, value) {
    onChange({ ...filters, [key]: value })
  }

  function toggleAmenity(amenity) {
    const amenities = filters.amenities.includes(amenity)
      ? filters.amenities.filter((item) => item !== amenity)
      : [...filters.amenities, amenity]

    updateFilter('amenities', amenities)
  }

  return (
    <form className="discovery-filters" onSubmit={onSubmit}>
      <SearchInput
        autoFocus={autoFocusLocation}
        label="Location"
        maxLength={100}
        onChange={(event) => updateFilter('location', event.target.value)}
        onClear={() => updateFilter('location', '')}
        placeholder="City or neighborhood"
        value={filters.location}
      />

      <div className="discovery-filters__grid">
        <label className="discovery-filters__field">
          <span>Rent range</span>
          <RoomieSelect
            value={filters.rentRange}
            onChange={(value) => updateFilter('rentRange', value)}
            options={[
              { value: 'any', label: 'Any rent' },
              { value: 'under-10000', label: 'Under ₹10,000' },
              { value: '10000-15000', label: '₹10,000–₹15,000' },
              { value: 'over-15000', label: '₹15,000+' },
            ]}
          />
        </label>

        <label className="discovery-filters__field">
          <span>Property type</span>
          <RoomieSelect
            value={filters.propertyType}
            onChange={(value) => updateFilter('propertyType', value)}
            options={[
              { value: 'any', label: 'Any type' },
              { value: 'room', label: 'Room' },
              { value: 'apartment', label: 'Apartment' },
              { value: 'studio', label: 'Studio' },
              { value: 'house', label: 'House' },
            ]}
          />
        </label>

        <label className="discovery-filters__field discovery-filters__full">
          <span>Bedrooms</span>
          <RoomieSelect
            value={filters.bedrooms}
            onChange={(value) => updateFilter('bedrooms', value)}
            options={[
              { value: 'any', label: 'Any number' },
              { value: 'studio', label: 'Studio' },
              { value: '1', label: '1 bedroom' },
              { value: '2', label: '2 bedrooms' },
              { value: '3-plus', label: '3+ bedrooms' },
            ]}
          />
        </label>
      </div>

      <fieldset className="discovery-filters__fieldset">
        <legend>Must-have amenities</legend>
        <div className="discovery-filters__chips">
          {AMENITIES.map((amenity) => (
            <Chip
              key={amenity}
              onClick={() => toggleAmenity(amenity)}
              selected={filters.amenities.includes(amenity)}
            >
              {amenity}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="discovery-filters__actions">
        <Button fullWidth type="submit">Show matching homes</Button>
        <Button fullWidth onClick={onClear} size="sm" type="button" variant="ghost">Clear filters</Button>
      </div>
    </form>
  )
}

export default FlatFilters
