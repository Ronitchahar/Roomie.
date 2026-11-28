import { useEffect, useMemo, useState } from 'react'
import Logo from './Logo.jsx'
import Button from './Button.jsx'
import { isSupabaseConfigured, supabase } from '../lib/supabase.js'
import { getOrCreateProfile, saveProfile, updateProfile, uploadImage } from '../services/roomieApi.js'
import { normalizeUserRole, USER_ROLES } from '../utils/userRoles.js'
import { getUserFacingAuthError } from '../utils/authErrors.js'
import './AuthGate.css'

const ROLE_CHOICES = [
  { value: USER_ROLES.PROPERTY_OWNER, title: 'Flat Owner', text: 'I have a property to list' },
  { value: 'flatmate_or_finder', title: 'Flatmate / Flat Finder', text: 'I want to find a place or people to share it with' },
]

export default function AuthGate({ onAuthenticated, initialError = '' }) {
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
  const [message, setMessage] = useState('')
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

  async function submit(event) {
    event.preventDefault()
    setError(''); setMessage('')
    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured yet. Add the project URL and anon key to .env, then restart the app.')
      return
    }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return }
    setBusy(true)
    let accountCreated = false
    let authenticated = false
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password,
          options: { data: { full_name: name.trim(), role, location: location.trim(), occupation: occupation.trim(), bio: bio.trim(), budget: Number(budget || 0) } },
        })
        if (authError) throw authError
        if (!data.user) throw new Error('Supabase did not return a user after signup.')
        accountCreated = Boolean(data.user)
        if (data.session && data.user) {
          authenticated = true
          let avatar_url = null
          if (avatarFile) avatar_url = await uploadImage(avatarFile, data.user.id, 'profile-images', 'avatar')
          const savedProfile = await saveProfile({ id: data.user.id, full_name: name.trim(), role, avatar_url, location: location.trim(), occupation: occupation.trim(), bio: bio.trim(), budget: Number(budget || 0) })
          const normalizedRole = normalizeUserRole(savedProfile?.role)
          if (!normalizedRole) throw new Error('ROOMIE could not verify the profile role created for this account.')
          await onAuthenticated(data.session, { ...savedProfile, role: normalizedRole })
        } else {
          setMessage('Account created. Confirm your email, then sign in to continue. ROOMIE profile creation requires the Supabase signup trigger from the migration.')
          setMode('login'); setStep('form')
        }
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(), password,
        })
        if (authError) throw authError
        if (!data.session || !data.user) throw new Error('Supabase did not restore a session after sign-in.')
        authenticated = true
        let profile = await getOrCreateProfile(data.user)
        if (!profile?.role) {
          throw new Error('No valid ROOMIE profile is linked to this account. Contact support before continuing.')
        }
        if (avatarFile) {
          const avatar_url = await uploadImage(avatarFile, data.user.id, 'profile-images', 'avatar')
          profile = await updateProfile(data.user.id, { avatar_url })
        }
        await onAuthenticated(data.session, profile)
      }
    } catch (err) {
      console.error('ROOMIE authentication/profile operation failed:', err)
      let detail = getUserFacingAuthError(err)
      if (accountCreated || authenticated) {
        const { error: signOutError } = await supabase.auth.signOut()
        if (signOutError) detail += ` Also, sign-out cleanup failed: ${signOutError.message}`
      }
      if (accountCreated) {
        setMode('login')
        setStep('form')
        detail = `Your account was created, but ROOMIE profile setup failed: ${detail}`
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
        {!isSupabaseConfigured && <div className="auth-notice">Supabase setup required: add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to your local environment.</div>}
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
              <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} /></label>
              <div className="auth-photo-field">
                <div className="auth-photo-heading">
                  <span>Profile photo</span>
                  <small>Optional</small>
                </div>
                <input
                  id="auth-profile-photo"
                  className="auth-photo-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  aria-label="Choose a profile photo"
                  onClick={(e) => { e.currentTarget.value = '' }}
                  onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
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
              <label>Occupation<input value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="e.g. Product designer" maxLength={80} /></label>
              <label>Monthly budget (₹, optional)<input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
              <label>Short bio<textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={400} rows={3} placeholder="A little about you" /></label>
            </>}
            <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
            <label>Password<span className="auth-password"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} /><button type="button" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
            {mode === 'signup' && <p className="auth-selected-role">Account type: <strong>{role === USER_ROLES.PROPERTY_OWNER ? 'Flat Owner' : 'Flat Finder / Flatmate (shared account)'}</strong> <button type="button" onClick={() => setStep('role')}>Change</button></p>}
            {error && <p className="auth-error" role="alert">{error}</p>}
            {message && <p className="auth-message" role="status">{message}</p>}
            <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}</Button>
            {mode === 'login' && <button className="auth-text-button" type="button" onClick={async () => { if (!email.trim() || !supabase) { setError('Enter your email first, then request a reset.'); return } const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: window.location.origin }); if (resetError) setError(getUserFacingAuthError(resetError)); else setMessage('If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.') }}>Forgot password?</button>}
          </form>
        )}
        <div className="auth-switch">{mode === 'signup' ? 'Already have an account?' : 'New to ROOMIE?'} <button type="button" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setStep('role'); setError(''); setMessage('') }}>{mode === 'signup' ? 'Sign in' : 'Sign up'}</button></div>
      </section>
    </main>
  )
}
