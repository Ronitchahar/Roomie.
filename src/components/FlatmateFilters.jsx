import { Button, Chip, SearchInput } from './ui/index.js'
import RoomieSelect from './RoomieSelect.jsx'

function FlatmateFilters({
  filters,
  lifestyleOptions,
  onChange,
  onSubmit,
  onClear,
  autoFocusLocation = false,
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
    <form className="discovery-filters" onSubmit={onSubmit}>
      <SearchInput
        autoFocus={autoFocusLocation}
        label="Location or name"
        maxLength={100}
        onChange={(event) => updateFilter('location', event.target.value)}
        onClear={() => updateFilter('location', '')}
        placeholder="City or neighborhood"
        value={filters.location}
      />

      <div className="discovery-filters__grid">
        <label className="discovery-filters__field">
          <span>Monthly budget</span>
          <RoomieSelect
            value={filters.budget}
            onChange={(value) => updateFilter('budget', value)}
            options={[
              { value: 'any', label: 'Any budget' },
              { value: 'under-9000', label: 'Up to ₹9,000' },
              { value: '9001-12000', label: '₹9,001–₹12,000' },
              { value: 'over-12000', label: 'Over ₹12,000' },
            ]}
          />
        </label>

        <label className="discovery-filters__field">
          <span>Occupation</span>
          <RoomieSelect
            value={filters.occupation}
            onChange={(value) => updateFilter('occupation', value)}
            options={[
              { value: 'any', label: 'Any occupation' },
              { value: 'design', label: 'Arts & design' },
              { value: 'education', label: 'Education' },
              { value: 'healthcare', label: 'Healthcare' },
              { value: 'technology', label: 'Technology' },
            ]}
          />
        </label>
      </div>

      <fieldset className="discovery-filters__fieldset">
        <legend>Lifestyle preferences</legend>
        <div className="discovery-filters__chips">
          {lifestyleOptions.map((preference) => (
            <Chip
              key={preference}
              onClick={() => toggleLifestyle(preference)}
              selected={filters.lifestyle.includes(preference)}
            >
              {preference}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="discovery-filters__actions">
        <Button fullWidth type="submit">Show matching profiles</Button>
        <Button fullWidth onClick={onClear} size="sm" type="button" variant="ghost">Clear filters</Button>
      </div>
    </form>
  )
}

export default FlatmateFilters
