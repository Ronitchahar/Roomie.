import { useState } from 'react'
import Logo from './Logo.jsx'
import Button from './Button.jsx'
import { supabase } from '../lib/supabase.js'
import { getUserFacingAuthError, logDevError, SERVICE_UNAVAILABLE_MESSAGE } from '../utils/authErrors.js'
import './AuthGate.css'

export default function ResetPassword({ onDone }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError(''); setMessage('')
    if (!supabase) { setError(SERVICE_UNAVAILABLE_MESSAGE); return }
    if (password.length < 6) { setError('Password must be at least 6 characters long.'); return }
    if (password !== confirm) { setError('The passwords do not match.'); return }
    setBusy(true)
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) throw updateError
      setMessage('Your password has been updated. ROOMIE is opening…')
      setTimeout(onDone, 900)
    } catch (err) {
      logDevError('password reset update', err)
      setError(getUserFacingAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-panel">
        <div className="auth-brand"><Logo /></div>
        <p className="auth-eyebrow">ACCOUNT RECOVERY</p>
        <h1>Set a new password</h1>
        <p className="auth-copy">Choose a new password for your ROOMIE account.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>New password
            <span className="auth-password">
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={6} />
              <button type="button" onClick={() => setShowPassword((v) => !v)}>{showPassword ? 'Hide' : 'Show'}</button>
            </span>
          </label>
          <label>Confirm new password
            <input type={showPassword ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required minLength={6} />
          </label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          {message && <p className="auth-message" role="status">{message}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Update password'}</Button>
        </form>
      </section>
    </main>
  )
}
