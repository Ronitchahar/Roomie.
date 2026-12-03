export const GENERIC_ERROR_MESSAGE = 'Something went wrong. Please try again in a moment.'
export const SERVICE_UNAVAILABLE_MESSAGE = 'Something went wrong. Please try again in a moment.'

export function createUserError(userFacingMessage, code = 'USER_VALIDATION') {
  const error = new Error(userFacingMessage)
  error.code = code
  error.userFacingMessage = userFacingMessage
  return error
}

export function getUserFacingError(error, fallback = GENERIC_ERROR_MESSAGE) {
  if (typeof error?.userFacingMessage === 'string' && error.userFacingMessage.trim()) {
    return error.userFacingMessage
  }

  const message = typeof error?.message === 'string' ? error.message : ''
  const code = String(error?.code || '')
  const status = Number(error?.status ?? error?.statusCode ?? error?.context?.status ?? 0)

  if (code === 'SERVICE_UNAVAILABLE' || /not configured|service is currently unavailable/i.test(message)) {
    return SERVICE_UNAVAILABLE_MESSAGE
  }

  if (
    /failed to fetch|networkerror|network request failed|load failed|err_network|econnrefused|timeout|timed out/i.test(message)
  ) {
    return 'Check your internet connection and try again in a moment.'
  }

  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'Incorrect email or password. To create a new account, choose Sign up.'
  }

  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Your email has not been verified yet. Check your inbox or spam folder and open the verification link.'
  }

  if (code === 'user_already_exists' || /user already registered|already been registered/i.test(message)) {
    return 'An account with this email already exists. Sign in or use Forgot password.'
  }

  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    status === 429 ||
    /rate limit|too many requests/i.test(message)
  ) {
    return 'Too many attempts. Please wait a few minutes before trying again.'
  }

  if (code === 'weak_password' || /password should be at least/i.test(message)) {
    return 'Password must be at least 6 characters long.'
  }

  if (
    code === '42501' ||
    code === 'session_not_found' ||
    /permission denied|row-level security|jwt|refresh_token|not authenticated/i.test(message)
  ) {
    return 'Your session has expired or you do not have permission. Please sign in again.'
  }

  if (
    status >= 500 ||
    error?.name === 'FunctionsHttpError' ||
    error?.name === 'FunctionsRelayError' ||
    error?.name === 'FunctionsFetchError' ||
    code.startsWith('PGRST') ||
    code === '42P01' ||
    code === '42703' ||
    /database error|function not found/i.test(message)
  ) {
    return GENERIC_ERROR_MESSAGE
  }

  return fallback || GENERIC_ERROR_MESSAGE
}

export function getUserFacingAuthError(error) {
  return getUserFacingError(error, GENERIC_ERROR_MESSAGE)
}

export function logDevError(context, error) {
  if (!import.meta.env.DEV) return
  console.error(`ROOMIE ${context} failed:`, {
    name: error?.name ?? null,
    status: error?.status ?? error?.statusCode ?? error?.context?.status ?? null,
    code: error?.code ?? null,
    message: error?.message ?? (typeof error === 'string' ? error : null),
  })
}

export function logRoomieAuthError(context, error) {
  logDevError(context, error)
}
