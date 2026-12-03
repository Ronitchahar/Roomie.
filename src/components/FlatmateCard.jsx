import { useState } from 'react'
import { Button, Card, Chip, Skeleton } from './ui/index.js'

const HAIR_SHAPES = {
  waves: 'M137 76c-8-35 13-59 46-59 31 0 47 20 42 58-8-2-17-11-21-22-17 13-40 19-67 18z',
  short: 'M138 76c-5-32 14-57 43-59 30-2 47 18 44 51-12-3-20-12-24-24-13 14-35 23-63 32z',
  curly: 'M140 84c-11-10-10-27 0-36-5-18 9-35 24-39 11-13 30-15 43-6 18-5 34 7 35 24 13 12 11 32 1 46-11-4-16-14-18-27-20 8-46 10-67 5z',
}

function FlatmateCard({
  profile,
  isSaved,
  onToggleSave,
  onView,
  onMessage,
  messageLoading = false,
  mode = 'list',
  isDeckPreview = false,
}) {
  const [loadedUrl, setLoadedUrl] = useState('')
  const imageLoaded = Boolean(profile.avatarUrl) && loadedUrl === profile.avatarUrl
  const rawScore = profile.compatibilityScore ?? profile.matchScore
  const hasScore = rawScore !== undefined && rawScore !== null && Number.isFinite(Number(rawScore))
  const clampedScore = hasScore ? Math.max(0, Math.min(100, Math.round(Number(rawScore)))) : null
  const displayName = profile.age ? `${profile.name}, ${profile.age}` : profile.name

  return (
    <Card
      as="article"
      className={[
        'discovery-card',
        mode === 'discovery' ? 'discovery-card--deck flatmate-profile--discovery' : '',
        `flatmate-profile--${profile.tone || 'sage'}`,
      ]
        .filter(Boolean)
        .join(' ')}
      padding="none"
      variant="elevated"
      aria-hidden={isDeckPreview || undefined}
    >
      <div className="flatmate-profile__portrait">
        {profile.avatarUrl ? (
          <>
            {!imageLoaded && <Skeleton className="flatmate-profile__skeleton" height="100%" variant="rect" />}
            <img
              alt={`${profile.name} profile`}
              className={`flatmate-profile__avatar${imageLoaded ? '' : ' is-loading'}`}
              onError={() => setLoadedUrl(profile.avatarUrl)}
              onLoad={() => setLoadedUrl(profile.avatarUrl)}
              src={profile.avatarUrl}
            />
          </>
        ) : (
          <svg
            viewBox="0 0 360 170"
            role="img"
            aria-label={`Profile illustration for ${profile.name}`}
            preserveAspectRatio="xMidYMid slice"
          >
            <circle className="flatmate-profile__sun" cx="276" cy="42" r="30" />
            <path className="flatmate-profile__backdrop" d="M0 137c44-17 72-8 119-13 57-7 83-22 135-9 42 10 69 7 106-8v63H0z" />
            <path className="flatmate-profile__body" d="M87 170c7-37 34-56 93-56s85 19 93 56z" />
            <path className="flatmate-profile__neck" d="M157 111h46v29h-46z" />
            <ellipse className="flatmate-profile__face" cx="180" cy="77" rx="43" ry="48" />
            <path className="flatmate-profile__hair" d={HAIR_SHAPES[profile.portraitStyle] || HAIR_SHAPES.waves} />
            <path className="flatmate-profile__features" d="M164 81h1m29 0h1m-15 18c5 4 11 4 16 0" />
          </svg>
        )}
        <div className="flatmate-profile__scrim" aria-hidden="true" />
        <span className="flatmate-profile__member-pill">ROOMIE MEMBER</span>
        {!isDeckPreview && (
          <button
            className="discovery-fav-btn"
            type="button"
            aria-label={isSaved ? `Remove ${profile.name} from favorites` : `Save ${profile.name} to favorites`}
            aria-pressed={isSaved}
            onClick={() => onToggleSave(profile.id)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 13.9 3.2 8.7A4.4 4.4 0 0 1 12 6.6a4.4 4.4 0 0 1 8.8 2.1Z" />
            </svg>
          </button>
        )}
        <div className="flatmate-profile__portrait-overlay">
          <div className="flatmate-profile__identity-on-photo">
            <h3>{displayName}</h3>
            {profile.occupation && <p className="flatmate-profile__occupation-on-photo">{profile.occupation}</p>}
          </div>
          {clampedScore !== null && (
            <div
              aria-label={`${clampedScore}% compatibility`}
              className="flatmate-profile__score-ring"
              style={{ '--score-pct': clampedScore }}
            >
              {clampedScore}%
            </div>
          )}
        </div>
      </div>

      <div className="flatmate-profile__content">
        <dl className="flatmate-profile__details">
          <div>
            <dt>Current city</dt>
            <dd>{profile.location || 'Flexible'}</dd>
          </div>
          {profile.workStatus && (
            <div>
              <dt>Status</dt>
              <dd>{profile.workStatus}</dd>
            </div>
          )}
          {profile.workRoutine && (
            <div>
              <dt>Work/study routine</dt>
              <dd>{profile.workRoutine}</dd>
            </div>
          )}
          {profile.company && (
            <div>
              <dt>Company / organization</dt>
              <dd>{profile.company}</dd>
            </div>
          )}
          {profile.gender && (
            <div>
              <dt>Gender</dt>
              <dd>{profile.gender}</dd>
            </div>
          )}
          <div>
            <dt>Monthly budget</dt>
            <dd className="t-num">₹{Number(profile.budget || 0).toLocaleString('en-IN')}</dd>
          </div>
        </dl>
        {(profile.lifestyle || []).length > 0 && (
          <div className="flatmate-profile__chips" aria-label="Lifestyle preferences">
            {(profile.lifestyle || []).map((preference) => (
              <Chip key={preference} variant="accent">{preference}</Chip>
            ))}
          </div>
        )}
        {profile.bio && <p className="flatmate-profile__bio">{profile.bio}</p>}
        {!isDeckPreview && (
          <div className="discovery-card__actions">
            <Button fullWidth onClick={() => onView(profile)} size="sm" variant="secondary">
              View profile
            </Button>
            {onMessage && (
              <Button disabled={messageLoading} fullWidth onClick={() => onMessage(profile)} size="sm" variant="primary">
                {messageLoading ? 'Starting…' : 'Message'}
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

export default FlatmateCard
