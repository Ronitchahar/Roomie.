import Button from './Button.jsx'
import Card from './Card.jsx'

const AMENITIES = ['Furnished', 'Laundry', 'Parking', 'Pet friendly', 'Outdoor space']

function FlatFilters({ filters, onChange, onSubmit, onClear }) {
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
    <Card as="form" className="role-home__card flat-filters" onSubmit={onSubmit}>
      <div className="role-home__section-heading">
        <div>
          <p className="role-home__eyebrow">FILTERS</p>
          <h2>Find a place that fits</h2>
        </div>
      </div>

      <label className="flat-filters__field flat-filters__location">
        <span>Location</span>
        <input
          type="search"
          value={filters.location}
          onChange={(event) => updateFilter('location', event.target.value)}
          placeholder="City or neighborhood"
        />
      </label>

      <div className="flat-filters__grid">
        <label className="flat-filters__field">
          <span>Rent range</span>
          <select
            value={filters.rentRange}
            onChange={(event) => updateFilter('rentRange', event.target.value)}
          >
            <option value="any">Any rent</option>
            <option value="under-10000">Under ₹10,000</option>
            <option value="10000-15000">₹10,000–₹15,000</option>
            <option value="over-15000">₹15,000+</option>
          </select>
        </label>

        <label className="flat-filters__field">
          <span>Property type</span>
          <select
            value={filters.propertyType}
            onChange={(event) => updateFilter('propertyType', event.target.value)}
          >
            <option value="any">Any type</option>
            <option value="room">Room</option>
            <option value="apartment">Apartment</option>
            <option value="studio">Studio</option>
            <option value="house">House</option>
          </select>
        </label>

        <label className="flat-filters__field flat-filters__bedrooms">
          <span>Bedrooms</span>
          <select
            value={filters.bedrooms}
            onChange={(event) => updateFilter('bedrooms', event.target.value)}
          >
            <option value="any">Any number</option>
            <option value="studio">Studio</option>
            <option value="1">1 bedroom</option>
            <option value="2">2 bedrooms</option>
            <option value="3-plus">3+ bedrooms</option>
          </select>
        </label>
      </div>

      <fieldset className="flat-filters__amenities">
        <legend>Must-have amenities</legend>
        <div className="flat-filters__amenity-list">
          {AMENITIES.map((amenity) => (
            <label className="flat-filters__amenity" key={amenity}>
              <input
                type="checkbox"
                checked={filters.amenities.includes(amenity)}
                onChange={() => toggleAmenity(amenity)}
              />
              <span>{amenity}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flat-filters__actions">
        <Button type="submit">Show matching homes</Button>
        <Button onClick={onClear} type="button" variant="secondary">Clear filters</Button>
      </div>
    </Card>
  )
}

export default FlatFilters
