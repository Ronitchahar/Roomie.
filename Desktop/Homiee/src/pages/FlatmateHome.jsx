import { useEffect, useRef, useState } from 'react'
import Button from '../components/Button.jsx'
import Card from '../components/Card.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'
import {
  createDefaultFlatmatePreferences,
  FLATMATE_LIFESTYLE_OPTIONS,
  FLATMATE_PREFERENCE_OPTIONS,
} from '../utils/flatmatePreferences.js'
import '../styles/FlatmateHome.css'

function FlatmateHome({
  role,
  onBack,
  onLogout,
  onDiscover,
  flatmatePreferences,
  onSaveFlatmatePreferences,
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(createDefaultFlatmatePreferences)
  const dialogRef = useRef(null)

  useEffect(() => {
    if (isEditing && !dialogRef.current.open) dialogRef.current.showModal()
    if (!isEditing && dialogRef.current.open) dialogRef.current.close()
  }, [isEditing])

  const preferenceSummary = [
    ['Budget', FLATMATE_PREFERENCE_OPTIONS.budget.find(({ value }) => value === flatmatePreferences.budget)?.label],
    ['Location', flatmatePreferences.location],
    ['Occupation', FLATMATE_PREFERENCE_OPTIONS.occupationType.find(({ value }) => value === flatmatePreferences.occupationType)?.label],
    ['Smoking', FLATMATE_PREFERENCE_OPTIONS.smoking.find(({ value }) => value === flatmatePreferences.smoking)?.label],
    ['Alcohol', FLATMATE_PREFERENCE_OPTIONS.alcohol.find(({ value }) => value === flatmatePreferences.alcohol)?.label],
    ['Pets', FLATMATE_PREFERENCE_OPTIONS.petPreference.find(({ value }) => value === flatmatePreferences.petPreference)?.label],
    ['Sleep schedule', FLATMATE_PREFERENCE_OPTIONS.sleepSchedule.find(({ value }) => value === flatmatePreferences.sleepSchedule)?.label],
    ['Quiet hours', FLATMATE_PREFERENCE_OPTIONS.quietHours.find(({ value }) => value === flatmatePreferences.quietHours)?.label],
    ['Cleanliness', FLATMATE_PREFERENCE_OPTIONS.cleanliness.find(({ value }) => value === flatmatePreferences.cleanliness)?.label],
    ['Lifestyle', flatmatePreferences.lifestyle.join(', ')],
  ].filter(([, value]) => value && value !== 'Any budget' && value !== 'Any occupation' && value !== 'No preference')
  const hasPreferences = preferenceSummary.length > 0

  function openEditor() {
    setDraft({ ...flatmatePreferences, lifestyle: [...flatmatePreferences.lifestyle] })
    setIsEditing(true)
  }

  function closeEditor() {
    setDraft({ ...flatmatePreferences, lifestyle: [...flatmatePreferences.lifestyle] })
    setIsEditing(false)
  }

  function updateDraft(key, value) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  function toggleLifestyle(preference) {
    const lifestyle = draft.lifestyle.includes(preference)
      ? draft.lifestyle.filter((item) => item !== preference)
      : [...draft.lifestyle, preference]
    updateDraft('lifestyle', lifestyle)
  }

  function savePreferences(event) {
    event.preventDefault()
    onSaveFlatmatePreferences(draft)
    setIsEditing(false)
  }

  function clearPreferences() {
    onSaveFlatmatePreferences(createDefaultFlatmatePreferences())
  }

  return (
    <RoleHomeLayout onLogout={onLogout} backLabel="Welcome" onBack={onBack} role={role}>
      <section className="role-home__intro">
        <p className="role-home__eyebrow">FLATMATE HOME</p>
        <h1>Meet your next flatmate</h1>
        <p className="role-home__body">A good home starts with people who feel like a good fit.</p>
      </section>

      <Card as="section" className="role-home__card role-home__preferences" aria-labelledby="preferences-title">
        <div className="role-home__section-heading">
          <div>
            <p className="role-home__eyebrow">HOME STYLE</p>
            <h2 id="preferences-title">Lifestyle preferences</h2>
          </div>
          <span className="role-home__soft-icon" aria-hidden="true">♡</span>
        </div>
        {hasPreferences ? (
          <dl className="flatmate-preferences__summary">
            {preferenceSummary.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <>
            <p className="role-home__body">Your preferences will help find people who fit your lifestyle.</p>
            <div className="role-home__empty-state">
              <span className="role-home__empty-icon" aria-hidden="true">♡</span>
              <span>No preferences added yet</span>
            </div>
          </>
        )}
        <div className="flatmate-preferences__card-actions">
          <Button onClick={openEditor} variant={hasPreferences ? 'secondary' : 'primary'}>
            {hasPreferences ? 'Edit Preferences' : 'Add Preferences'}
          </Button>
          {hasPreferences && (
            <Button onClick={clearPreferences} variant="secondary">Clear Preferences</Button>
          )}
        </div>
      </Card>

      <Button onClick={onDiscover}>Browse flatmate profiles</Button>

      <dialog
        aria-labelledby="flatmate-preferences-title"
        className="flatmate-preferences__dialog"
        onCancel={(event) => {
          event.preventDefault()
          closeEditor()
        }}
        onClose={() => setIsEditing(false)}
        ref={dialogRef}
      >
        <form className="flatmate-preferences__form" onSubmit={savePreferences}>
          <div className="flatmate-preferences__form-heading">
            <p className="role-home__eyebrow">YOUR MATCHING FILTERS</p>
            <h2 id="flatmate-preferences-title">Lifestyle preferences</h2>
            <p>These preferences help personalize your flatmate discovery.</p>
          </div>

          <label className="flatmate-preferences__field">
            <span>Monthly budget</span>
            <select value={draft.budget} onChange={(event) => updateDraft('budget', event.target.value)}>
              {FLATMATE_PREFERENCE_OPTIONS.budget.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>

          <label className="flatmate-preferences__field">
            <span>Preferred location</span>
            <input
              maxLength={100}
              placeholder="City or neighborhood"
              type="search"
              value={draft.location}
              onChange={(event) => updateDraft('location', event.target.value)}
            />
          </label>

          <div className="flatmate-preferences__grid">
            {[
              ['occupationType', 'Occupation / work status'],
              ['smoking', 'Smoking'],
              ['alcohol', 'Alcohol'],
              ['petPreference', 'Pet preference'],
              ['sleepSchedule', 'Sleep schedule'],
              ['quietHours', 'Quiet hours'],
              ['cleanliness', 'Cleanliness'],
            ].map(([key, label]) => (
              <label className="flatmate-preferences__field" key={key}>
                <span>{label}</span>
                <select value={draft[key]} onChange={(event) => updateDraft(key, event.target.value)}>
                  {FLATMATE_PREFERENCE_OPTIONS[key].map(({ value, label: optionLabel }) => (
                    <option key={value} value={value}>{optionLabel}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <fieldset className="flatmate-preferences__lifestyle">
            <legend>Lifestyle habits</legend>
            <div className="flatmate-preferences__options">
              {FLATMATE_LIFESTYLE_OPTIONS.map((preference) => (
                <label className="flatmate-preferences__option" key={preference}>
                  <input
                    checked={draft.lifestyle.includes(preference)}
                    onChange={() => toggleLifestyle(preference)}
                    type="checkbox"
                  />
                  <span>{preference}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flatmate-preferences__form-actions">
            <Button type="submit">Save Preferences</Button>
            <Button onClick={closeEditor} type="button" variant="secondary">Cancel</Button>
          </div>
        </form>
      </dialog>
    </RoleHomeLayout>
  )
}

export default FlatmateHome
