import { useState } from 'react'
import Button from '../components/Button.jsx'
import Card from '../components/Card.jsx'
import OwnerPropertyForm from '../components/OwnerPropertyForm.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'

function ListProperty({
  role,
  userId,
  onBack,
  onLogout,
  onNavigate,
  ownerProperties = [],
  onCreateProperty,
  onUpdateProperty,
  onSetAvailability,
  onDeleteOwnerProperty,
}) {
  const [formOpen, setFormOpen] = useState(false)
  const [savedMessage, setSavedMessage] = useState('')
  const [editingProperty, setEditingProperty] = useState(null)

  async function handleCreate(property) {
    if (editingProperty) await onUpdateProperty(editingProperty.id, property)
    else await onCreateProperty(property)
    setFormOpen(false)
    setEditingProperty(null)
    setSavedMessage(editingProperty ? 'Your property was updated.' : 'Your property has been published to ROOMIE.')
  }

  async function handleUpdate(id, values) {
    await onUpdateProperty(id, values)
    setFormOpen(false)
    setEditingProperty(null)
    setSavedMessage('Your property was updated.')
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
    <RoleHomeLayout onLogout={onLogout} backLabel="Welcome" onBack={onBack} role={role}>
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
          <div className="role-home__empty-state">
            <span className="role-home__empty-icon" aria-hidden="true">⌂</span>
            <span>No properties yet. Add your first property to get started.</span>
          </div>
        ) : (
          <div className="owner-listings">
            {ownerProperties.map((property) => (
              <article className="owner-listing" key={property.id}>
                <div className="owner-listing__top">
                  <span className="owner-listing__tag">YOUR PROPERTY</span>
                  <strong>₹{Number(property.rent).toLocaleString('en-IN')} / month</strong>
                </div>
                {property.imageUrls?.[0] && <img className="owner-listing__image" src={property.imageUrls[0]} alt={property.title} />}
                <h3>{property.title}</h3>
                <p>{property.location}</p>
                <p className="owner-listing__description">{property.description}</p>
                {property.houseRules?.length > 0 && (
                  <ul>{property.houseRules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
                )}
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
          onUpdate={handleUpdate}
        />
      )}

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
