import { useCallback, useEffect, useState } from 'react'
import { BottomSheet, Card, Chip, EmptyState, Skeleton } from './ui/index.js'
import ProfilePhotoPreview from './ProfilePhotoPreview.jsx'
import { getConversationPartnerProfile } from '../services/roomieApi.js'
import { registerBackHandler } from '../utils/backNavigation.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'

function ConversationPartnerPreview({ conversationId, initialPartner = null, onClose }) {
  const [partner, setPartner] = useState(initialPartner)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const close = useCallback(() => onClose(), [onClose])

  useEffect(() => {
    let active = true
    async function loadPartner() {
      try {
        const result = await getConversationPartnerProfile(conversationId)
        if (active && result) setPartner({ ...initialPartner, ...result })
      } catch (loadError) {
        logDevError('conversation partner profile load', loadError)
        if (active && !initialPartner) setError(getUserFacingError(loadError, 'The profile could not be loaded. Please try again in a moment.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    loadPartner()
    return () => { active = false }
  }, [conversationId, initialPartner])

  const lifestyle = Array.isArray(partner?.preferences?.lifestyle)
    ? partner.preferences.lifestyle.filter((item) => typeof item === 'string').slice(0, 8)
    : []
  const displayRole = partner?.role === 'flat_owner'
    ? 'Property owner'
    : partner?.role
      ? 'Flat seeker'
      : ''

  return (
    <BottomSheet
      eyebrow="Chat Partner"
      maxWidth="480px"
      onClose={close}
      open={Boolean(conversationId)}
      registerBackHandler={registerBackHandler}
      title={loading && !partner ? 'Loading profile' : partner?.full_name || 'ROOMIE member'}
    >
      {loading && !partner ? (
        <div aria-busy="true" aria-label="Loading profile" className="partner-sheet__body">
          <Skeleton height="68px" variant="circle" width="68px" />
          <Skeleton lines={4} variant="text" />
        </div>
      ) : error ? (
        <EmptyState compact description={error} icon="!" title="Profile unavailable" />
      ) : !partner ? (
        <EmptyState compact description="This profile is no longer available." icon="👤" title="Profile unavailable" />
      ) : (
        <div className="partner-sheet__body">
          <div className="partner-sheet__identity">
            <ProfilePhotoPreview
              src={partner.avatar_url}
              name={partner.full_name || 'ROOMIE member'}
              fallback={partner.full_name?.trim().charAt(0)?.toUpperCase() || 'R'}
              className="partner-sheet__avatar"
            />
            <div className="partner-sheet__identity-copy">
              <strong>{partner.full_name || 'ROOMIE member'}</strong>
              {displayRole && <Chip variant="accent">{displayRole}</Chip>}
            </div>
          </div>

          {partner.bio && (
            <section className="partner-sheet__section">
              <h3>About</h3>
              <p>{partner.bio}</p>
            </section>
          )}

          <dl className="partner-sheet__facts">
            {partner.age !== null && partner.age !== undefined && (
              <div><dt>Age</dt><dd>{partner.age}</dd></div>
            )}
            {partner.gender && <div><dt>Gender</dt><dd>{partner.gender}</dd></div>}
            {partner.location && <div><dt>Location</dt><dd>{partner.location}</dd></div>}
            {partner.occupation && <div><dt>Occupation</dt><dd>{partner.occupation}</dd></div>}
            {partner.work_status && <div><dt>Status</dt><dd>{partner.work_status}</dd></div>}
            {partner.work_routine && <div><dt>Work/study routine</dt><dd>{partner.work_routine}</dd></div>}
            {partner.company && <div><dt>Company / organization</dt><dd>{partner.company}</dd></div>}
            {!partner.work_status && partner.occupation_type && partner.occupation_type !== 'any' && (
              <div><dt>Work / study</dt><dd>{partner.occupation_type}</dd></div>
            )}
            {Number(partner.budget) > 0 && (
              <div><dt>Monthly budget</dt><dd className="t-num">₹{Number(partner.budget).toLocaleString('en-IN')}</dd></div>
            )}
          </dl>

          {lifestyle.length > 0 && (
            <section className="partner-sheet__section">
              <h3>Lifestyle</h3>
              <div className="partner-sheet__chips">
                {lifestyle.map((item) => <Chip key={item} variant="accent">{item}</Chip>)}
              </div>
            </section>
          )}

          {partner.property_title && (
            <Card className="partner-sheet__property" padding="sm" variant="tinted">
              <p className="role-home__eyebrow">SHARED PROPERTY CHAT</p>
              <strong>{partner.property_title}</strong>
              {partner.property_location && <span>{partner.property_location}</span>}
            </Card>
          )}
        </div>
      )}
    </BottomSheet>
  )
}

export default ConversationPartnerPreview
