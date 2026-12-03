import { useEffect, useMemo, useState } from 'react'
import Logo from './Logo.jsx'
import Button from './Button.jsx'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { compressProfileImage, getOrCreateProfile, saveProfile, updateProfile, uploadImage } from '../services/roomieApi.js'
import { normalizeUserRole, USER_ROLES } from '../utils/userRoles.js'
import { getUserFacingAuthError, logDevError, logRoomieAuthError, SERVICE_UNAVAILABLE_MESSAGE } from '../utils/authErrors.js'
import { getAuthRedirectUrl } from '../utils/authRedirect.js'
import './AuthGate.css'

const ROLE_CHOICES = [
  { value: USER_ROLES.PROPERTY_OWNER, title: 'Flat Owner', text: 'I have a property to list' },
  { value: 'flatmate_or_finder', title: 'Flatmate / Flat Finder', text: 'I want to find a place or people to share it with' },
]
const AUTH_PROFILE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const MAX_PROFILE_IMAGE_SIZE = 8 * 1024 * 1024

function hasControlCharacters(value) {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0)
    return codePoint < 32 || (codePoint >= 127 && codePoint <= 159)
  })
}

export default function AuthGate({ onAuthenticated, initialError = '', initialMessage = '' }) {
  const [mode, setMode] = useState('login')
  const [step, setStep] = useState('role')
  const [role, setRole] = useState('')
  const [name, setName] = useState('')
  const [avatarFile, setAvatarFile] = useState(null)
  const [location, setLocation] = useState('')
  const [occupation, setOccupation] = useState('')
  const [bio, setBio] = useState('')
  const [budget, setBudget] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(initialMessage)
  const [error, setError] = useState(initialError)

  const avatarPreview = useMemo(() => (avatarFile ? URL.createObjectURL(avatarFile) : ''), [avatarFile])
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview) }, [avatarPreview])

  function chooseRole(value) {
    if (value === 'flatmate_or_finder') {
      setRole(USER_ROLES.FLAT_SEEKER)
      setStep('form')
      return
    }
    setRole(value)
    setStep('form')
  }

  function chooseAvatar(event) {
    const selectedFile = event.currentTarget.files?.[0] || null
    event.currentTarget.value = ''
    if (!selectedFile) return
    if (!AUTH_PROFILE_IMAGE_TYPES.includes(selectedFile.type)) {
      setAvatarFile(null)
      setError('Choose a JPG, PNG, WebP or AVIF profile photo.')
      return
    }
    if (selectedFile.size > MAX_PROFILE_IMAGE_SIZE) {
      setAvatarFile(null)
      setError('Profile photos must be 8 MB or smaller.')
      return
    }
    setError('')
    setAvatarFile(selectedFile)
  }

  async function submit(event) {
    event.preventDefault()
    setError(''); setMessage('')
    if (!isSupabaseConfigured || !supabase) {
      logDevError('auth config check', 'Backend client is not configured.')
      setError(SERVICE_UNAVAILABLE_MESSAGE)
      return
    }
    if (email.trim().length > 254) {
      setError('Email address must be 254 characters or fewer.')
      return
    }
    if (password.length < 6) { setError('Password must be at least 6 characters long.'); return }
    if (mode === 'signup') {
      const trimmedName = name.trim()
      if (trimmedName.length < 2 || trimmedName.length > 80 || hasControlCharacters(trimmedName)) {
        setError('Name must be between 2 and 80 characters.')
        return
      }
      if (location.trim().length > 100 || occupation.trim().length > 100 || bio.length > 400) {
        setError('Location and occupation must be 100 characters or fewer, and bio must be 400 characters or fewer.')
        return
      }
      const signupBudget = budget.trim() === '' ? 0 : Number(budget)
      if (!Number.isFinite(signupBudget) || !Number.isInteger(signupBudget) || signupBudget < 0) {
        setError('Monthly budget must be a non-negative whole number.')
        return
      }
    }
    setBusy(true)
    let accountCreated = false
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
            data: { full_name: name.trim(), role, location: location.trim(), occupation: occupation.trim(), bio: bio.trim(), budget: Number(budget || 0) },
          },
        })
        if (authError) throw authError
        if (!data.user) throw new Error('Signup returned no user record.')
        accountCreated = Boolean(data.user)
        if (data.session && data.user) {
          let avatar_url = null
          if (avatarFile) avatar_url = await uploadImage(await compressProfileImage(avatarFile), data.user.id, 'profile-images', 'profile/avatar')
          const savedProfile = await saveProfile({ id: data.user.id, full_name: name.trim(), role, avatar_url, location: location.trim(), occupation: occupation.trim(), bio: bio.trim(), budget: Number(budget || 0) })
          const normalizedRole = normalizeUserRole(savedProfile?.role)
          if (!normalizedRole) throw new Error('Profile role verification failed.')
          await onAuthenticated(data.session, { ...savedProfile, role: normalizedRole })
        } else {
          setMessage('Account created! Open the verification link in your email to continue.')
          setMode('login'); setStep('form')
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(), password,
        })
        if (authError) throw authError
        if (!data.session || !data.user) throw new Error('Sign-in returned no session.')
        const profile = await getOrCreateProfile(data.user)
        const normalizedRole = normalizeUserRole(profile?.role)
        if (!profile || !normalizedRole) {
          throw new Error('Profile verification failed.')
        }
        profile.role = normalizedRole
        if (avatarFile) {
          const avatar_url = await uploadImage(await compressProfileImage(avatarFile), data.user.id, 'profile-images', 'profile/avatar')
          await updateProfile(data.user.id, { avatar_url })
          profile.avatar_url = avatar_url
        }
        await onAuthenticated(data.session, profile)
      }
    } catch (err) {
      logRoomieAuthError('authentication/profile operation', err)
      let detail = getUserFacingAuthError(err)
      if (accountCreated) {
        setMode('login')
        setStep('form')
        detail = `Your account was created, but profile setup could not be completed. ${detail}`
      }
      setError(detail)
    } finally { setBusy(false) }
  }

  return (
    <main className="auth-screen">
      <section className="auth-panel">
        <div className="auth-brand"><Logo /></div>
        <p className="auth-eyebrow">YOUR NEXT CHAPTER STARTS HERE</p>
        <h1>{mode === 'signup' ? 'Create your ROOMIE account' : 'Welcome back'}</h1>
        <p className="auth-copy">{mode === 'signup' ? 'Choose how you will use ROOMIE, then create your account.' : 'Sign in to continue to your ROOMIE dashboard.'}</p>
        {!isSupabaseConfigured && (
          <div className="auth-notice" role="status">
            {SERVICE_UNAVAILABLE_MESSAGE}
          </div>
        )}
        {mode === 'signup' && step === 'role' && (
          <div className="auth-role-picker">
            <p className="auth-step">I am here as…</p>
            {ROLE_CHOICES.map((choice) => (
              <button className="auth-role-option" key={choice.value} type="button" onClick={() => chooseRole(choice.value)}>
                <span><strong>{choice.title}</strong><small>{choice.text}</small></span><span aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        )}
        {(mode === 'login' || step === 'form') && (
          <form className="auth-form" onSubmit={submit}>
            {mode === 'signup' && <>
              <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} maxLength={80} /></label>
              <div className="auth-photo-field">
                <div className="auth-photo-heading">
                  <span>Profile photo</span>
                  <small>Optional</small>
                </div>
                <input
                  id="auth-profile-photo"
                  className="auth-photo-input"
                  type="file"
                  accept={AUTH_PROFILE_IMAGE_TYPES.join(',')}
                  aria-label="Choose a profile photo"
                  onClick={(e) => { e.currentTarget.value = '' }}
                  onChange={chooseAvatar}
                />
                {avatarPreview ? (
                  <div className="auth-photo-selected">
                    <img className="auth-avatar-preview" src={avatarPreview} alt="Selected profile photo preview" />
                    <div className="auth-photo-details">
                      <strong>Photo ready</strong>
                      <small>{avatarFile?.name}</small>
                      <div className="auth-photo-actions">
                        <label className="auth-photo-change" htmlFor="auth-profile-photo">Change photo</label>
                        <button className="auth-photo-remove" type="button" onClick={() => setAvatarFile(null)}>Remove</button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="auth-photo-dropzone" htmlFor="auth-profile-photo">
                    <span className="auth-photo-icon" aria-hidden="true">
                      <svg viewBox="0 0 24 24" fill="none">
                        <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14.5v3A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5v-3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className="auth-photo-copy">
                      <strong>Add a profile photo</strong>
                      <small>JPG, PNG, WebP or AVIF · up to 8 MB</small>
                    </span>
                    <span className="auth-photo-action">Browse</span>
                  </label>
                )}
              </div>
              <label>City / preferred location<input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Panipat" maxLength={100} /></label>
              <label>Occupation<input value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. Product designer" maxLength={100} /></label>
              {role !== USER_ROLES.PROPERTY_OWNER && <label>Monthly budget (₹, optional)<input type="number" min="0" step="1" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>}
              <label>Short bio<textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={400} rows={3} placeholder="A little about you" /></label>
            </>}
            <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} required /></label>
            <label>Password<span className="auth-password"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} /><button type="button" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
            {mode === 'signup' && <p className="auth-selected-role">Account type: <strong>{role === USER_ROLES.PROPERTY_OWNER ? 'Flat Owner' : 'Flat Finder / Flatmate (shared account)'}</strong> <button type="button" onClick={() => setStep('role')}>Change</button></p>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {message && <p className="auth-message" role="status">{message}</p>}
            <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</Button>
            {mode === 'login' && <button className="auth-text-button" type="button" onClick={async () => { if (!email.trim()) { setError('Enter your email first, then request a reset.'); return } if (!supabase) { setError(SERVICE_UNAVAILABLE_MESSAGE); return } const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: getAuthRedirectUrl() }); if (resetError) { logRoomieAuthError('password reset request', resetError); setError(getUserFacingAuthError(resetError)) } else setMessage('If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.') }}>Forgot password?</button>}
          </form>
        )}
        <div className="auth-switch">{mode === 'signup' ? 'Already have an account?' : 'New to ROOMIE?'} <button type="button" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setStep('role'); setError(''); setMessage('') }}>{mode === 'signup' ? 'Sign in' : 'Sign up'}</button></div>
      </section>
    </main>
  )
}
