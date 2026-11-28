import Button from './Button.jsx'
import Card from './Card.jsx'

function FlatmateFilters({
  filters,
  lifestyleOptions,
  onChange,
  onSubmit,
  onClear,
}) {
  function updateFilter(key, value) {
    onChange({ ...filters, [key]: value })
  }

  function toggleLifestyle(preference) {
    const lifestyle = filters.lifestyle.includes(preference)
      ? filters.lifestyle.filter((item) => item !== preference)
      : [...filters.lifestyle, preference]

    updateFilter('lifestyle', lifestyle)
  }

  return (
    <Card as="form" className="role-home__card flatmate-filters" onSubmit={onSubmit}>
      <div className="role-home__section-heading">
        <div>
          <p className="role-home__eyebrow">FILTERS</p>
          <h2>Find a good fit</h2>
        </div>
      </div>

      <label className="flatmate-filters__field">
        <span>Location</span>
        <input
          type="search"
          value={filters.location}
          onChange={(event) => updateFilter('location', event.target.value)}
          placeholder="City or neighborhood"
        />
      </label>

      <div className="flatmate-filters__grid">
        <label className="flatmate-filters__field">
          <span>Monthly budget</span>
          <select
            value={filters.budget}
            onChange={(event) => updateFilter('budget', event.target.value)}
          >
            <option value="any">Any budget</option>
            <option value="under-9000">Up to ₹9,000</option>
            <option value="9001-12000">₹9,001–₹12,000</option>
            <option value="over-12000">Over ₹12,000</option>
          </select>
        </label>

        <label className="flatmate-filters__field">
          <span>Occupation</span>
          <select
            value={filters.occupation}
            onChange={(event) => updateFilter('occupation', event.target.value)}
          >
            <option value="any">Any occupation</option>
            <option value="design">Arts &amp; design</option>
            <option value="education">Education</option>
            <option value="healthcare">Healthcare</option>
            <option value="technology">Technology</option>
          </select>
        </label>
      </div>

      <fieldset className="flatmate-filters__lifestyle">
        <legend>Lifestyle preferences</legend>
        <div className="flatmate-filters__options">
          {lifestyleOptions.map((preference) => (
            <label className="flatmate-filters__option" key={preference}>
              <input
                type="checkbox"
                checked={filters.lifestyle.includes(preference)}
                onChange={() => toggleLifestyle(preference)}
              />
              <span>{preference}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flatmate-filters__actions">
        <Button type="submit">Show matching profiles</Button>
        <Button onClick={onClear} type="button" variant="secondary">Clear filters</Button>
      </div>
    </Card>
  )
}

export default FlatmateFilters
