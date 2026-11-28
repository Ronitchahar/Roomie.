import Button from './Button.jsx'
import Card from './Card.jsx'

function PropertyCard({
  property,
  isSaved,
  onToggleSave,
  onView,
  mode = 'list',
  isDeckPreview = false,
}) {
  return (
    <Card
      as="article"
      className={`flat-property flat-property--${mode} flat-property--${property.imageTone}`}
      aria-hidden={isDeckPreview || undefined}
    >
      <div className="flat-property__image">
        {property.imageUrls?.[0] ? <img className="flat-property__uploaded-image" src={property.imageUrls[0]} alt={property.title} /> : <svg
          viewBox="0 0 360 230"
          role="img"
          aria-label={`Illustration for ${property.title}`}
          preserveAspectRatio="xMidYMid slice"
        >
          <circle className="flat-property__sun" cx="294" cy="42" r="25" />
          <path className="flat-property__skyline" d="m0 133 45-39 36 22 47-49 42 39 40-31 45 45 37-29 68 42v97H0z" />
          <path className="flat-property__land" d="M0 180c54-16 99-2 150-10 77-13 139-22 210 2v58H0z" />
          <path className="flat-property__walkway" d="M153 230c7-41 28-68 48-86h36c-24 24-37 52-43 86z" />
          <path className="flat-property__building" d="M76 104h207v111H76z" />
          <path className="flat-property__roof" d="m57 109 122-83 124 83z" />
          <path className="flat-property__trim" d="M67 106h225v9H67zM88 128h28v87H88zM242 128h28v87h-28z" />
          <path className="flat-property__window" d="M131 132h37v39h-37zM197 132h37v39h-37z" />
          <path className="flat-property__window-frame" d="M147 132v39m-16-20h37m29-19v39m-16-20h37" />
          <path className="flat-property__door" d="M170 160h29v55h-29z" />
          <circle className="flat-property__door-knob" cx="193" cy="188" r="2" />
          <path className="flat-property__plant" d="M34 203h27m-13 0v-37m0 21c-16-1-18-12-17-20 12 1 17 8 17 20m0-7c14-2 18-11 17-19-11 2-17 8-17 19" />
          <path className="flat-property__plant" d="M300 207h29m-14 0v-35m0 19c-15-1-18-11-17-19 11 1 17 8 17 19m0-7c13-2 17-11 16-18-10 1-15 7-16 18" />
        </svg>}
        <span className="flat-property__demo-label">ROOMIE LISTING</span>
        {!isDeckPreview && (
          <button
            className="flat-property__favorite"
            type="button"
            aria-label={isSaved ? `Remove ${property.title} from favorites` : `Save ${property.title} to favorites`}
            aria-pressed={isSaved}
            onClick={() => onToggleSave(property.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 13.9 3.2 8.7A4.4 4.4 0 0 1 12 6.6a4.4 4.4 0 0 1 8.8 2.1Z" />
            </svg>
          </button>
        )}
      </div>

      <div className="flat-property__content">
        <div className="flat-property__topline">
          <span className="flat-property__type">{property.propertyType}</span>
          <span className="flat-property__rent">₹{property.rent.toLocaleString('en-IN')}<small> / mo</small></span>
        </div>
        <h3>{property.title}</h3>
        <p className="flat-property__location">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M16 8.3c0 4.3-6 9-6 9s-6-4.7-6-9a6 6 0 1 1 12 0Z" />
            <circle cx="10" cy="8" r="2" />
          </svg>
          {property.location}
        </p>
        <div className="flat-property__facts">
          <span>{property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} ${property.bedrooms === 1 ? 'bedroom' : 'bedrooms'}`}</span>
          <span>{(property.amenities || []).length} key amenities</span>
        </div>
        <ul className="flat-property__amenities" aria-label="Key amenities">
          {(property.amenities || []).map((amenity) => <li key={amenity}>{amenity}</li>)}
        </ul>
        {property.houseRules?.length > 0 && (
          <ul className="flat-property__rules" aria-label="Owner house rules">
            {property.houseRules.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
        )}
        {!isDeckPreview && (
          <Button variant="secondary" onClick={() => onView(property)}>View details</Button>
        )}
      </div>
    </Card>
  )
}

export default PropertyCard
