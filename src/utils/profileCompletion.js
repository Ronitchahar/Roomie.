import { isFlatSeeker, USER_ROLES } from './userRoles.js'

export function getProfileCompletion(profile, email, preferences, hasPreferences) {
  const isSeeker = isFlatSeeker(profile?.role)
  const fields = [
    { key: 'full_name', label: 'Full name', complete: Boolean(profile?.full_name?.trim()) },
    { key: 'avatar_url', label: 'Profile photo', complete: Boolean(profile?.avatar_url) },
    { key: 'location', label: 'Location', complete: Boolean(profile?.location?.trim()) },
    { key: 'bio', label: isSeeker ? 'Short introduction' : 'Owner introduction', complete: Boolean(profile?.bio?.trim()) },
  ]

  if (profile?.role === USER_ROLES.PROPERTY_OWNER) {
    fields.splice(2, 0, {
      key: 'email',
      label: 'Contact email',
      complete: Boolean(email?.trim()),
    })
  } else if (isSeeker) {
    const savedLifestyle = preferences?.lifestyle || profile?.preferences?.lifestyle || []
    fields.push(
      { key: 'budget', label: 'Monthly budget', complete: Number(profile?.budget) > 0 },
      { key: 'preferred_location', label: 'Preferred location', complete: Boolean(preferences?.location?.trim()) },
      { key: 'lifestyle', label: 'Lifestyle preferences', complete: savedLifestyle.length > 0 },
      { key: 'roommate_preferences', label: 'Roommate preferences', complete: Boolean(hasPreferences) },
    )
  }

  const completedCount = fields.filter((field) => field.complete).length
  return {
    percent: fields.length ? Math.round((completedCount / fields.length) * 100) : 0,
    fields,
    missing: fields.filter((field) => !field.complete),
  }
}
