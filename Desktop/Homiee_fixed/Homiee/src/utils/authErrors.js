export function getUserFacingAuthError(error) {
  const message = typeof error?.message === 'string' ? error.message : ''
  const code = error?.code || ''

  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'Incorrect email or password, or no account exists yet for this email. If you have not signed up in this app, tap "Sign up" first. If you forgot your password, use "Forgot password?".'
  }

  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Your email is not confirmed yet. Open the confirmation email from Supabase, click the link, then sign in.'
  }

  if (code === 'user_already_exists' || /user already registered|already been registered/i.test(message)) {
    return 'An account with this email already exists. Please sign in instead, or use "Forgot password?".'
  }

  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || /rate limit|too many requests/i.test(message)) {
    return 'Too many attempts. Please wait a few minutes and try again.'
  }

  if (code === 'weak_password' || /password should be at least/i.test(message)) {
    return 'Password is too weak. Use at least 6 characters (8 or more with letters and numbers is better).'
  }

  if (/database error saving new user/i.test(message)) {
    return 'Signup failed because the ROOMIE database setup is incomplete. Run supabase/migration.sql in the Supabase SQL Editor for this project, then try again.'
  }

  if (/failed to fetch|networkerror|network request failed/i.test(message)) {
    return 'Could not reach Supabase. Check your internet connection and that VITE_SUPABASE_URL in .env is correct, then restart the app.'
  }

  if (
    code === 'PGRST205'
    || code === 'PGRST204'
    || code === '42P01'
    || code === '42703'
    || (/public\.profiles|profiles table/i.test(message) && /schema cache|not find|does not exist|missing/i.test(message))
  ) {
    return 'ROOMIE could not load your profile because the Supabase profiles table or schema is unavailable. Run supabase/migration.sql in the Supabase SQL Editor for this project, then try again.'
  }

  if (code === '42501' || /permission denied|row-level security/i.test(message)) {
    return 'ROOMIE could not access your profile. Run supabase/migration.sql again to repair permissions and RLS policies, then try again.'
  }

  return message || 'Authentication failed. Please try again.'
}
