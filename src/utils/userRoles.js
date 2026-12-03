export const USER_ROLES = Object.freeze({
  FLAT_SEEKER: 'flat_seeker',
  FLATMATE: 'flatmate',
  FLAT_FINDER: 'flat_finder',
  PROPERTY_OWNER: 'flat_owner',
})

export const USER_ROLE_LABELS = Object.freeze({
  [USER_ROLES.FLAT_SEEKER]: 'Flatmate / Flat Finder',
  [USER_ROLES.FLATMATE]: 'Flatmate',
  [USER_ROLES.FLAT_FINDER]: 'Flat Finder',
  [USER_ROLES.PROPERTY_OWNER]: 'Flat Owner',
})

export function normalizeUserRole(role) {
  if (role === USER_ROLES.FLAT_SEEKER) return USER_ROLES.FLAT_SEEKER
  if (role === USER_ROLES.FLATMATE || role === USER_ROLES.FLAT_FINDER) return USER_ROLES.FLAT_SEEKER
  if (Object.values(USER_ROLES).includes(role)) return role
  return null
}

export function isFlatSeeker(role) {
  return role === USER_ROLES.FLAT_SEEKER
    || role === USER_ROLES.FLATMATE
    || role === USER_ROLES.FLAT_FINDER
}

export function getInitialScreenForRole(role) {
  if (role === USER_ROLES.PROPERTY_OWNER) return 'property'
  if (isFlatSeeker(role)) return 'welcome'
  return 'welcome'
}
