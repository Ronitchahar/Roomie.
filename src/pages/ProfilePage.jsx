import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import Button from '../components/Button.jsx'
import Card from '../components/Card.jsx'
import { Chip } from '../components/ui/index.js'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import RoomieSelect from '../components/RoomieSelect.jsx'
import { compressProfileImage, removeOwnedImages, uploadImage, updateProfile } from '../services/roomieApi.js'
import ProfilePhotoUpload from '../components/ProfilePhotoUpload.jsx'
import ProfilePhotoPreview from '../components/ProfilePhotoPreview.jsx'
import { FLATMATE_LIFESTYLE_OPTIONS, FLATMATE_PREFERENCE_OPTIONS, createDefaultFlatmatePreferences } from '../utils/flatmatePreferences.js'
import { getProfileCompletion } from '../utils/profileCompletion.js'
import { isFlatSeeker, USER_ROLE_LABELS } from '../utils/userRoles.js'
import { createUserError, getUserFacingError, logDevError } from '../utils/authErrors.js'
import { getAuthRedirectUrl } from '../utils/authRedirect.js'
import '../styles/ProfilePage.css'

const STANDARD_GENDERS = new Set(['woman', 'man', 'non_binary', 'prefer_not_to_say'])
const PROFILE_VISIBILITIES = new Set(['everyone', 'connections', 'hidden'])
const WORK_STATUS_OPTIONS = [
  { value: 'working', label: 'Working professional' },
  { value: 'student', label: 'Student' },
  { value: 'self_employed', label: 'Self-employed' },
  { value: 'freelancer', label: 'Freelancer' },
  { value: 'not_working', label: 'Not currently working' },
  { value: 'other', label: 'Other' },
]
const WORK_ROUTINE_OPTIONS = [
  { value: 'onsite', label: 'On-site' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'remote', label: 'Remote' },
  { value: 'shift_based', label: 'Shift-based' },
  { value: 'flexible', label: 'Flexible' },
]

function getDefaultMoveInDate() {
  const date = new Date()
  date.setDate(date.getDate() + 30)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function getTodayDate() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parsePreferredLocalities(value) {
  return [...new Set(value.split(',').map((locality) => locality.trim()).filter(Boolean))]
}

function ProfileAvatar({ profile, size = 'large' }) {
  return <ProfilePhotoPreview
    src={profile.avatar_url}
    name={profile.full_name || 'Your'}
    fallback={profile.full_name?.trim().charAt(0)?.toUpperCase() || 'R'}
    className={`profile-page__avatar profile-page__avatar--${size}`}
  />
}

function ProfilePage({
  profile,
  user,
  preferences,
  hasPreferences,
  isEditing = false,
  focusField,
  onBack,
  onEdit,
  onProfileUpdated,
  onSaveFlatmatePreferences,
  onLogout,
  onChat,
  onProfile,
  unreadChatCount,
  dataError,
}) {
  const storedGender = profile.gender || ''
  const customGender = storedGender && !STANDARD_GENDERS.has(storedGender)
  const [draft, setDraft] = useState({
    full_name: profile.full_name || '',
    age: profile.age === null || profile.age === undefined ? '' : String(profile.age),
    gender: customGender ? 'self_describe' : storedGender,
    custom_gender: customGender ? storedGender : '',
    bio: profile.bio || '',
    show_age: Boolean(profile.show_age),
    show_gender: Boolean(profile.show_gender),
    profile_visibility: PROFILE_VISIBILITIES.has(profile.profile_visibility) ? profile.profile_visibility : 'everyone',
    work_status: profile.work_status || (
      profile.occupation_type === 'student' || profile.occupation_type === 'working'
        ? profile.occupation_type
        : ''
    ),
    work_routine: profile.work_routine || '',
    occupation: profile.occupation || '',
    company: profile.company || '',
    location: profile.location || '',
  })
  const [preferenceDraft, setPreferenceDraft] = useState(() => ({
    ...createDefaultFlatmatePreferences(),
    ...(preferences || {}),
    lifestyle: [...(preferences?.lifestyle || profile.preferences?.lifestyle || [])],
  }))
  const [preferredLocalitiesText, setPreferredLocalitiesText] = useState(
    () => (preferences?.preferredLocalities || []).join(', '),
  )
  const [photoFile, setPhotoFile] = useState(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [securityBusy, setSecurityBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [professionalError, setProfessionalError] = useState('')
  const [professionalNotice, setProfessionalNotice] = useState('')
  const [editStep, setEditStep] = useState(0)
  const [rentalDraft, setRentalDraft] = useState({
    minBudget: '8000',
    maxBudget: '25000',
    roomType: 'private',
    moveInDate: getDefaultMoveInDate(),
    duration: '11',
    furnishing: 'semi-furnished',
    identityVerification: 'identity',
    documentReference: '',
  })
  const [rentalNotice, setRentalNotice] = useState('')
  const [rentalError, setRentalError] = useState('')
  const isSeeker = isFlatSeeker(profile.role)
  const nameChangesUsed = Number(profile.name_changes_used || 0)
  const nameChangeLimitSupported = profile.name_changes_limit_supported !== false
  const canChangeName = nameChangeLimitSupported && nameChangesUsed < 2
  const completion = getProfileCompletion(profile, user.email, preferences, hasPreferences)

  useEffect(() => {
    if (!isEditing || !focusField) return undefined
    const fieldId = {
      avatar_url: 'profile-photo-trigger',
      email: 'profile-email',
      full_name: 'profile-identity-name',
      lifestyle: 'lifestyle-first',
      roommate_preferences: 'pref-smoking',
    }[focusField] || focusField
    const frame = window.requestAnimationFrame(() => {
      const field = document.getElementById(fieldId)
      field?.focus()
      field?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [focusField, isEditing])

  function updateDraft(key, value) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function updatePreferenceDraft(key, value) {
    setPreferenceDraft((current) => ({ ...current, [key]: value }))
  }

  function updateRentalDraft(key, value) {
    setRentalDraft((current) => ({ ...current, [key]: value }))
  }

  function toggleLifestyle(preference) {
    const lifestyle = preferenceDraft.lifestyle.includes(preference)
      ? preferenceDraft.lifestyle.filter((item) => item !== preference)
      : [...preferenceDraft.lifestyle, preference]
    updatePreferenceDraft('lifestyle', lifestyle)
  }

  async function saveProfile(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    let uploadedAvatarUrl = ''
    let profileSaved = false
    try {
      const age = draft.age.trim()
      if (age && (!Number.isInteger(Number(age)) || Number(age) < 1 || Number(age) > 120)) {
        throw createUserError('Age must be a whole number between 1 and 120.')
      }
      if (draft.bio.length > 400) {
        throw createUserError('Short bio must be 400 characters or fewer.')
      }
      const gender = draft.gender === 'self_describe'
        ? draft.custom_gender.trim()
        : draft.gender
      if (draft.gender === 'self_describe' && !gender) {
        throw createUserError('Add your gender or choose a different option.')
      }
      const changes = {
        bio: draft.bio.trim(),
        age: age ? Number(age) : null,
        gender: gender || null,
        show_age: draft.show_age,
        show_gender: draft.show_gender,
        profile_visibility: draft.profile_visibility,
      }
      const nextName = draft.full_name.trim()
      if (nextName !== (profile.full_name || '').trim()) {
        const hasControlCharacters = [...nextName].some((character) => {
          const codePoint = character.codePointAt(0)
          return codePoint < 32 || (codePoint >= 127 && codePoint <= 159)
        })
        if (nextName.length < 2 || nextName.length > 80 || hasControlCharacters) {
          throw createUserError('Name must be between 2 and 80 characters.')
        }
        if (!nameChangeLimitSupported) {
          throw createUserError('Changing your profile name is not available right now.')
        }
        if (nameChangesUsed >= 2) {
          throw createUserError('The two allowed profile name changes have already been used.')
        }
        changes.full_name = nextName
      }
      if (photoFile) {
        const compressedPhoto = await compressProfileImage(photoFile)
        uploadedAvatarUrl = await uploadImage(compressedPhoto, user.id, 'profile-images', 'profile/avatar')
        changes.avatar_url = uploadedAvatarUrl
      } else if (removePhoto) {
        changes.avatar_url = null
      }
      const updatedProfile = await updateProfile(user.id, changes)
      profileSaved = true
      onProfileUpdated(updatedProfile)
      if (profile.avatar_url && profile.avatar_url !== updatedProfile.avatar_url) {
        try {
          await removeOwnedImages([profile.avatar_url], user.id, 'profile-images')
        } catch (cleanupError) {
          logDevError('previous profile photo cleanup', cleanupError)
          setNotice('Your profile was saved, but the previous photo could not be deleted.')
          setEditStep(1)
          window.requestAnimationFrame(() => {
            document.getElementById('profile-details-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
          })
          return
        }
      }
      setEditStep(1)
      window.requestAnimationFrame(() => {
        document.getElementById('profile-edit-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      })
    } catch (saveError) {
      logDevError('profile update', saveError)
      let message = getUserFacingError(saveError, 'Could not save your profile. Please try again in a moment.')
      if (uploadedAvatarUrl && !profileSaved) {
        try {
          await removeOwnedImages([uploadedAvatarUrl], user.id, 'profile-images')
        } catch (cleanupError) {
          logDevError('incomplete profile photo cleanup', cleanupError)
        }
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  async function savePreferences(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const preferredLocalities = parsePreferredLocalities(preferredLocalitiesText)
      if (preferredLocalities.length > 20) {
        throw createUserError('Add no more than 20 preferred localities.')
      }
      await onSaveFlatmatePreferences({ ...preferenceDraft, preferredLocalities })
      if (editStep === 2) setEditStep(3)
      else onBack()
    } catch (saveError) {
      logDevError('profile preferences update', saveError)
      setError(getUserFacingError(saveError, 'Could not save your preferences. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function saveProfessionalDetails(event) {
    event.preventDefault()
    setProfessionalError('')
    setProfessionalNotice('')
    setBusy(true)
    let profileSaved = false
    try {
      const preferredLocalities = parsePreferredLocalities(preferredLocalitiesText)
      if (preferredLocalities.length > 20) {
        throw createUserError('Add no more than 20 preferred localities.')
      }
      const occupationType = draft.work_status === 'student'
        ? 'student'
        : ['working', 'self_employed', 'freelancer'].includes(draft.work_status)
          ? 'working'
          : 'any'
      const updatedProfile = await updateProfile(user.id, {
        location: draft.location.trim(),
        occupation: draft.occupation.trim(),
        occupation_type: occupationType,
        work_status: draft.work_status,
        work_routine: draft.work_routine,
        company: draft.company.trim(),
      })
      profileSaved = true
      onProfileUpdated(updatedProfile)
      await onSaveFlatmatePreferences({ ...preferenceDraft, preferredLocalities })
      setProfessionalNotice('Details saved.')
      setEditStep(2)
      window.requestAnimationFrame(() => {
        document.getElementById('profile-edit-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      })
    } catch (saveError) {
      logDevError('professional routine and location update', saveError)
      const message = getUserFacingError(saveError, 'Details could not be saved. Please try again.')
      setProfessionalError(profileSaved
        ? `Professional details saved, but matching preferences could not be saved: ${message}`
        : message)
    } finally {
      setBusy(false)
    }
  }

  function saveRentalPreferences(event) {
    event.preventDefault()
    setRentalError('')
    const minBudget = rentalDraft.minBudget.trim() === '' ? null : Number(rentalDraft.minBudget)
    const maxBudget = rentalDraft.maxBudget.trim() === '' ? null : Number(rentalDraft.maxBudget)
    if ([minBudget, maxBudget].some((value) => value !== null
      && (!Number.isInteger(value) || value < 0))) {
      setRentalError('Budgets must be non-negative whole numbers.')
      return
    }
    if (minBudget !== null && maxBudget !== null && minBudget > maxBudget) {
      setRentalError('Minimum budget cannot be greater than maximum budget.')
      return
    }
    if (rentalDraft.duration.trim() !== ''
      && (!Number.isInteger(Number(rentalDraft.duration)) || Number(rentalDraft.duration) < 1)) {
      setRentalError('Duration must be a positive whole number of months.')
      return
    }
    const moveInDate = new Date(`${rentalDraft.moveInDate}T00:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (rentalDraft.moveInDate && (
      Number.isNaN(moveInDate.getTime()) || moveInDate < today
    )) {
      setRentalError('Move-in date must be today or later.')
      return
    }
    setRentalNotice('Rental preferences saved for this session.')
    window.requestAnimationFrame(() => onBack())
  }

  async function sendPasswordReset() {
    if (!supabase || !user.email) {
      setError('Your account email is not available for a password reset.')
      return
    }
    setError('')
    setNotice('')
    setSecurityBusy(true)
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: getAuthRedirectUrl(),
      })
      if (resetError) throw resetError
      setNotice('If an account exists for this email, a password reset link has been sent.')
    } catch (resetError) {
      logDevError('password reset email', resetError)
      setError(getUserFacingError(resetError, 'Could not send the password reset link. Please try again in a moment.'))
    } finally {
      setSecurityBusy(false)
    }
  }

  async function confirmSignOut() {
    if (!window.confirm('Are you sure you want to sign out of ROOMIE?')) return
    setError('')
    setBusy(true)
    try {
      await onLogout()
    } catch (signOutError) {
      logDevError('sign out', signOutError)
      setError(getUserFacingError(signOutError, 'Could not sign out. Please try again.'))
      setBusy(false)
    }
  }

  return (
    <RoleHomeLayout
      role={profile.role}
      userId={user.id}
      profile={profile}
      onProfile={isEditing ? undefined : onProfile}
      onBack={onBack}
      onChat={onChat}
      unreadChatCount={unreadChatCount}
      backLabel={isEditing ? 'Profile' : 'Back'}
    >
      <div className="profile-page">
        <section className="profile-page__heading">
          <p className="role-home__eyebrow">{isEditing ? 'ACCOUNT DETAILS' : 'MY ACCOUNT'}</p>
          <h1>{isEditing ? 'Edit profile' : 'Your profile'}</h1>
          <p className="role-home__body">
            {isEditing ? 'Keep your ROOMIE profile current so people know who they’ll be sharing a home with.' : 'Manage your personal information, preferences, and account security.'}
          </p>
        </section>

        {error && <p className="profile-page__message profile-page__message--error" role="alert">{error}</p>}
        {dataError && <p className="profile-page__message profile-page__message--error" role="alert">{dataError}</p>}
        {notice && <p className="profile-page__message" role="status">{notice}</p>}

        {!isEditing ? (
          <>
            <section className="profile-page__completion" aria-label="Profile completion">
              <div className="profile-page__completion-copy">
                <p className="profile-page__completion-percent">
                  Your profile is <strong>{completion.percent}%</strong> complete
                </p>
                <p className="profile-page__helper">
                  {completion.percent < 100
                    ? 'Complete your profile to get the best matches.'
                    : 'Your profile is ready to help you find the best matches.'}
                </p>
              </div>
              <progress
                className="profile-page__completion-progress"
                max="100"
                value={completion.percent}
                aria-label={`Profile ${completion.percent}% complete`}
              />
            </section>

            <Card className="profile-page__card profile-page__identity">
              <ProfileAvatar profile={profile} />
              <div className="profile-page__identity-copy">
                <h2>{profile.full_name || 'Your ROOMIE profile'}</h2>
                <p>{user.email || 'Email not provided'}</p>
                <Chip variant="accent">{USER_ROLE_LABELS[profile.role]}</Chip>
              </div>
              <Button variant="secondary" onClick={() => onEdit('full_name')}>Edit profile</Button>
            </Card>

            <Card className="profile-page__card">
              <h2 className="profile-page__card-title">Account &amp; security</h2>
              <p className="profile-page__helper">Your account password and recovery are protected.</p>
              <Button variant="secondary" onClick={sendPasswordReset} disabled={securityBusy}>
                {securityBusy ? 'Sending…' : 'Send password reset link'}
              </Button>
            </Card>

            <section className="profile-page__signout">
              <h2>Sign out</h2>
              <p>Signing out won’t remove your profile or listings. You can sign back in at any time.</p>
              <Button variant="danger" onClick={confirmSignOut} disabled={busy}>Sign Out</Button>
            </section>
          </>
        ) : (
          <>
            {isSeeker && (
              <div className="profile-page__edit-progress" aria-label={`Edit step ${editStep + 1} of 4`}>
                {['Profile', 'Routine', 'Lifestyle', 'Rental'].map((label, index) => (
                  <button
                    type="button"
                    className={index === editStep ? 'is-active' : index < editStep ? 'is-complete' : ''}
                    key={label}
                    onClick={() => setEditStep(index)}
                  >
                    <span>{index + 1}</span>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {editStep === 0 && (
            <Card className="profile-page__card" id="profile-details-card">
              <form className="profile-page__form" onSubmit={saveProfile}>
                <div className="profile-page__photo-editor">
                  <ProfilePhotoUpload
                    profile={removePhoto ? { ...profile, avatar_url: null } : profile}
                    file={photoFile}
                    disabled={busy}
                    onChange={(file) => { setPhotoFile(file); setRemovePhoto(false) }}
                    onRemove={() => { setPhotoFile(null); setRemovePhoto(true) }}
                    onValidationError={setError}
                  >
                    <section className="profile-page__edit-identity" aria-label="Account identity">
                      {canChangeName ? (
                        <input
                          id="profile-identity-name"
                          aria-label="Full name"
                          maxLength={80}
                          minLength={2}
                          required
                          value={draft.full_name}
                          onChange={(event) => updateDraft('full_name', event.target.value)}
                        />
                      ) : (
                        <h2 id="profile-identity-name" tabIndex="-1">{profile.full_name || 'Not added'}</h2>
                      )}
                      <p>{user.email || 'Email not provided'}</p>
                    </section>
                  </ProfilePhotoUpload>
                  <p className="profile-photo-upload__hint">
                    Tap the photo to change it. Only JPG, PNG, WebP, or AVIF files are allowed · Max 8 MB.
                  </p>
                </div>
                <label htmlFor="profile-age">Age <span>(optional)</span></label>
                <input
                  id="profile-age"
                  inputMode="numeric"
                  max="120"
                  min="1"
                  onChange={(event) => {
                    const age = event.target.value
                    setDraft((current) => ({ ...current, age, show_age: age ? current.show_age : false }))
                  }}
                  step="1"
                  type="number"
                  value={draft.age}
                />
                <label htmlFor="profile-gender">Gender <span>(optional)</span></label>
                <select
                  id="profile-gender"
                  onChange={(event) => {
                    const gender = event.target.value
                    setDraft((current) => ({
                      ...current,
                      gender,
                      custom_gender: gender === 'self_describe' ? current.custom_gender : '',
                      show_gender: gender ? current.show_gender : false,
                    }))
                  }}
                  value={draft.gender}
                >
                  <option value="">Choose if you’d like</option>
                  <option value="woman">Woman</option>
                  <option value="man">Man</option>
                  <option value="non_binary">Non-binary</option>
                  <option value="self_describe">Self-describe</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
                {draft.gender === 'self_describe' && (
                  <label htmlFor="profile-gender-custom">
                    Your gender
                    <input
                      id="profile-gender-custom"
                      maxLength={40}
                      onChange={(event) => {
                        const customGender = event.target.value
                        setDraft((current) => ({
                          ...current,
                          custom_gender: customGender,
                          show_gender: customGender.trim() ? current.show_gender : false,
                        }))
                      }}
                      required
                      value={draft.custom_gender}
                    />
                  </label>
                )}
                <label htmlFor="bio">Short bio <span>(optional)</span></label>
                <textarea
                  id="bio"
                  maxLength={400}
                  rows={3}
                  value={draft.bio}
                  onChange={(event) => updateDraft('bio', event.target.value)}
                  placeholder="Introduce yourself in a few words."
                />
                <p className="profile-page__character-count">{draft.bio.length}/400 characters</p>

                <section className="profile-page__privacy" aria-label="Privacy and visibility">
                  <div>
                    <p className="role-home__eyebrow">PRIVACY &amp; VISIBILITY</p>
                    <p className="profile-page__helper">
                      {draft.profile_visibility === 'connections'
                        ? 'Only people you already have a chat with can discover your profile.'
                        : draft.profile_visibility === 'hidden'
                          ? 'Your profile will not appear in discovery. Existing chats are not affected.'
                          : 'Everyone signed in to ROOMIE can discover your profile.'}
                      {' '}Age and gender stay hidden unless you choose to show them.
                    </p>
                  </div>
                  <label htmlFor="profile-visibility">Profile visibility</label>
                  <select
                    id="profile-visibility"
                    onChange={(event) => updateDraft('profile_visibility', event.target.value)}
                    value={draft.profile_visibility}
                  >
                    <option value="everyone">Everyone on ROOMIE</option>
                    <option value="connections">People I’ve chatted with</option>
                    <option value="hidden">Hidden from discovery</option>
                  </select>
                  <fieldset className="profile-page__visibility-fields">
                    <legend>Show on my profile</legend>
                    <label>
                      <input
                        checked={draft.show_age}
                        disabled={!draft.age}
                        onChange={(event) => updateDraft('show_age', event.target.checked)}
                        type="checkbox"
                      />
                      Show my age
                    </label>
                    <label>
                      <input
                        checked={draft.show_gender}
                        disabled={!draft.gender || (draft.gender === 'self_describe' && !draft.custom_gender.trim())}
                        onChange={(event) => updateDraft('show_gender', event.target.checked)}
                        type="checkbox"
                      />
                      Show my gender
                    </label>
                  </fieldset>
                </section>
                <div className="profile-page__form-actions">
                  <Button type="button" variant="secondary" onClick={onBack}>Cancel</Button>
                  <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save & Next'}</Button>
                </div>
              </form>
            </Card>
            )}

            {isSeeker && editStep === 1 && (
              <Card className="profile-page__card" id="profile-edit-card">
                <form className="profile-page__form" onSubmit={saveProfessionalDetails}>
                  <div className="profile-page__professional-heading">
                    <p className="role-home__eyebrow">YOUR DAY-TO-DAY</p>
                    <h2>Professional Routine &amp; Location</h2>
                    <p className="profile-page__helper">
                      Share your routine and preferred areas to help find a compatible home and roommate.
                    </p>
                  </div>
                  <div className="profile-page__professional-grid">
                    <label htmlFor="work-status">
                      Status
                      <RoomieSelect
                        id="work-status"
                        value={draft.work_status}
                        onChange={(value) => updateDraft('work_status', value)}
                        options={[{ value: '', label: 'Choose your status' }, ...WORK_STATUS_OPTIONS]}
                      />
                    </label>
                    <label htmlFor="work-routine">
                      Work/Study Routine
                      <RoomieSelect
                        id="work-routine"
                        value={draft.work_routine}
                        onChange={(value) => updateDraft('work_routine', value)}
                        options={[{ value: '', label: 'Choose your routine' }, ...WORK_ROUTINE_OPTIONS]}
                      />
                    </label>
                    <label htmlFor="profile-occupation">
                      Occupation/Role
                      <input
                        id="profile-occupation"
                        maxLength={100}
                        placeholder="e.g. Product designer"
                        value={draft.occupation}
                        onChange={(event) => updateDraft('occupation', event.target.value)}
                      />
                    </label>
                    <label htmlFor="profile-company">
                      Company/Organization
                      <input
                        id="profile-company"
                        maxLength={100}
                        placeholder="e.g. Acme or Delhi University"
                        value={draft.company}
                        onChange={(event) => updateDraft('company', event.target.value)}
                      />
                    </label>
                    <label htmlFor="profile-current-city">
                      Current City
                      <input
                        id="profile-current-city"
                        maxLength={100}
                        placeholder="Your current city"
                        value={draft.location}
                        onChange={(event) => updateDraft('location', event.target.value)}
                      />
                    </label>
                    <label htmlFor="profile-preferred-city">
                      Preferred City
                      <input
                        id="profile-preferred-city"
                        maxLength={100}
                        placeholder="Where you want to live"
                        value={preferenceDraft.location}
                        onChange={(event) => updatePreferenceDraft('location', event.target.value)}
                      />
                    </label>
                    <label className="profile-page__localities" htmlFor="profile-preferred-localities">
                      Preferred Localities
                      <input
                        id="profile-preferred-localities"
                        maxLength={500}
                        placeholder="e.g. DLF Phase 4, Sushant Lok, Cyber City"
                        value={preferredLocalitiesText}
                        onChange={(event) => setPreferredLocalitiesText(event.target.value)}
                      />
                      <span>Separate multiple areas with commas (up to 20).</span>
                    </label>
                  </div>
                  {professionalError && (
                    <p className="profile-page__message profile-page__message--error" role="alert">
                      {professionalError}
                    </p>
                  )}
                  <div className="profile-page__form-actions">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setEditStep(0)}
                    >
                      Previous
                    </Button>
                    <Button type="submit" disabled={busy}>
                      {busy ? 'Saving…' : 'Save & Next'}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            {isSeeker && editStep === 2 && (
              <Card className="profile-page__card profile-page__habits-card" id="profile-edit-card">
                <form className="profile-page__form" onSubmit={savePreferences}>
                  <div className="profile-page__professional-heading">
                    <p className="role-home__eyebrow">LIFESTYLE HABITS</p>
                    <h2>Lifestyle &amp; Preference Importance</h2>
                    <p className="profile-page__helper">Share your routine and habits to improve roommate compatibility.</p>
                  </div>
                  <div className="profile-page__lifestyle-grid">
                    {[
                      ['sleepSchedule', 'Sleep schedule'],
                      ['cleanliness', 'Cleanliness'],
                      ['foodPreference', 'Food preference'],
                      ['smoking', 'Smoking habit'],
                      ['alcohol', 'Drinking habit'],
                      ['petPreference', 'Pet preference'],
                      ['socialStyle', 'Social style'],
                      ['guests', 'Guests'],
                      ['workFromHome', 'Work from home'],
                    ].map(([key, label]) => (
                      <label key={key} htmlFor={`habit-${key}`}>
                        <span>{label}</span>
                        <RoomieSelect
                          id={`habit-${key}`}
                          value={preferenceDraft[key]}
                          onChange={(value) => updatePreferenceDraft(key, value)}
                          options={FLATMATE_PREFERENCE_OPTIONS[key]}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="profile-page__form-actions">
                    <Button type="button" variant="secondary" onClick={() => setEditStep(1)}>Previous</Button>
                    <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save & Next'}</Button>
                  </div>
                </form>
              </Card>
            )}

            {isSeeker && editStep === 3 && (
              <Card className="profile-page__card profile-page__rental-card" id="profile-edit-card">
                <form
                  className="profile-page__form"
                  onSubmit={saveRentalPreferences}
                >
                  <div className="profile-page__professional-heading">
                    <p className="role-home__eyebrow">RENTAL REQUIREMENTS</p>
                    <h2>Rental Preferences</h2>
                  </div>
                  <div className="profile-page__rental-grid">
                    <label htmlFor="rental-min-budget">
                      <span>Min Budget (₹/mo)</span>
                      <input
                        id="rental-min-budget"
                        type="number"
                        min="0"
                        step="1"
                        value={rentalDraft.minBudget}
                        onChange={(event) => updateRentalDraft('minBudget', event.target.value)}
                      />
                    </label>
                    <label htmlFor="rental-max-budget">
                      <span>Max Budget (₹/mo)</span>
                      <input
                        id="rental-max-budget"
                        type="number"
                        min="0"
                        step="1"
                        value={rentalDraft.maxBudget}
                        onChange={(event) => updateRentalDraft('maxBudget', event.target.value)}
                      />
                    </label>
                    <label htmlFor="rental-room-type">
                      <span>Room Type</span>
                      <RoomieSelect
                        id="rental-room-type"
                        value={rentalDraft.roomType}
                        onChange={(value) => updateRentalDraft('roomType', value)}
                        options={[
                          { value: 'private', label: 'Private Room' },
                          { value: 'shared', label: 'Shared Room' },
                          { value: 'studio', label: 'Studio' },
                          { value: 'flat', label: 'Entire Flat' },
                        ]}
                      />
                    </label>
                    <label htmlFor="rental-move-in">
                      <span>Target Move-in Date</span>
                      <input
                        id="rental-move-in"
                        type="date"
                        min={getTodayDate()}
                        value={rentalDraft.moveInDate}
                        onChange={(event) => updateRentalDraft('moveInDate', event.target.value)}
                      />
                    </label>
                    <label htmlFor="rental-duration">
                      <span>Duration (months)</span>
                      <input
                        id="rental-duration"
                        type="number"
                        min="1"
                        step="1"
                        value={rentalDraft.duration}
                        onChange={(event) => updateRentalDraft('duration', event.target.value)}
                      />
                    </label>
                    <label htmlFor="rental-furnishing">
                      <span>Furnishing</span>
                      <RoomieSelect
                        id="rental-furnishing"
                        value={rentalDraft.furnishing}
                        onChange={(value) => updateRentalDraft('furnishing', value)}
                        options={[
                          { value: 'unfurnished', label: 'Unfurnished' },
                          { value: 'semi-furnished', label: 'Semi-Furnished' },
                          { value: 'fully-furnished', label: 'Fully Furnished' },
                        ]}
                      />
                    </label>
                  </div>
                  <fieldset className="profile-page__verification">
                    <legend>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 3 5 6v5c0 4.6 2.9 8.8 7 10 4.1-1.2 7-5.4 7-10V6l-7-3Z" />
                        <path d="m9 12 2 2 4-4" />
                      </svg>
                      Submit Identity or Owner Verification
                    </legend>
                    <div className="profile-page__verification-row">
                      <RoomieSelect
                        ariaLabel="Identity verification type"
                        value={rentalDraft.identityVerification}
                        onChange={(value) => updateRentalDraft('identityVerification', value)}
                        options={[
                          { value: 'identity', label: 'Identity Verification' },
                          { value: 'aadhaar', label: 'Aadhaar Card' },
                          { value: 'pan', label: 'PAN Card' },
                          { value: 'passport', label: 'Passport' },
                          { value: 'utility', label: 'Utility Bill' },
                        ]}
                      />
                      <input
                        aria-label="Document reference"
                        placeholder="Document reference ID (e.g. Govt ID / Utility Bill ref)"
                        maxLength={100}
                        value={rentalDraft.documentReference}
                        onChange={(event) => updateRentalDraft('documentReference', event.target.value)}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={!rentalDraft.documentReference.trim()}
                        onClick={() => setRentalNotice('Verification details prepared for review.')}
                      >
                        Submit for Review
                      </Button>
                    </div>
                  </fieldset>
                  {rentalError && <p className="profile-page__message profile-page__message--error" role="alert">{rentalError}</p>}
                  {rentalNotice && <p className="profile-page__message" role="status">{rentalNotice}</p>}
                  <div className="profile-page__form-actions profile-page__rental-actions">
                    <Button type="button" variant="secondary" onClick={() => setEditStep(2)}>Previous</Button>
                    <Button type="submit">Finish</Button>
                  </div>
                </form>
              </Card>
            )}

            {isSeeker && (
              <Card className="profile-page__card" id="roommate-preferences-card">
                <form className="profile-page__form" onSubmit={savePreferences}>
                  {professionalNotice && (
                    <p className="profile-page__message" role="status">{professionalNotice}</p>
                  )}
                  <div>
                    <p className="role-home__eyebrow">MATCHING DETAILS</p>
                    <h2>Roommate preferences</h2>
                    <p className="profile-page__helper">These preferences help personalize flatmate discovery.</p>
                  </div>
                  <div className="profile-page__preference-grid">
                    {[
                      ['budget', 'Matching budget'],
                      ['occupationType', 'Occupation / work status'],
                      ['smoking', 'Smoking'],
                      ['alcohol', 'Alcohol'],
                      ['petPreference', 'Pet preference'],
                      ['sleepSchedule', 'Sleep schedule'],
                      ['quietHours', 'Quiet hours'],
                      ['cleanliness', 'Cleanliness'],
                    ].map(([key, label]) => (
                      <label key={key} htmlFor={`pref-${key}`}>
                        <span>{label}</span>
                        <RoomieSelect
                          id={`pref-${key}`}
                          value={preferenceDraft[key]}
                          onChange={(value) => updatePreferenceDraft(key, value)}
                          options={FLATMATE_PREFERENCE_OPTIONS[key]}
                        />
                      </label>
                    ))}
                  </div>
                  <fieldset className="profile-page__lifestyle" id="lifestyle">
                    <legend>Lifestyle preferences</legend>
                    <div>
                      {FLATMATE_LIFESTYLE_OPTIONS.map((item) => (
                        <Chip
                          id={item === FLATMATE_LIFESTYLE_OPTIONS[0] ? 'lifestyle-first' : undefined}
                          key={item}
                          onClick={() => toggleLifestyle(item)}
                          selected={preferenceDraft.lifestyle.includes(item)}
                        >
                          {item}
                        </Chip>
                      ))}
                    </div>
                  </fieldset>
                  <div className="profile-page__form-actions">
                    <Button type="submit" disabled={busy}>{busy ? 'Saving…' : hasPreferences ? 'Save preferences' : 'Add preferences'}</Button>
                    <Button type="button" variant="secondary" onClick={onBack}>Cancel</Button>
                  </div>
                </form>
              </Card>
            )}
          </>
        )}
      </div>
    </RoleHomeLayout>
  )
}

export default ProfilePage
