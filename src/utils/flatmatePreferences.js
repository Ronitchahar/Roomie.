export const FLATMATE_LIFESTYLE_OPTIONS = [
  'Quiet weeknights',
  'Pet-friendly',
  'Shared cooking',
  'Early riser',
  'Social weekends',
  'Weekend hikes',
]

export const FLATMATE_PREFERENCE_OPTIONS = {
  budget: [
    { value: 'any', label: 'Any budget' },
    { value: 'under-9000', label: 'Up to ₹9,000' },
    { value: '9001-12000', label: '₹9,001–₹12,000' },
    { value: 'over-12000', label: 'Over ₹12,000' },
  ],
  occupationType: [
    { value: 'any', label: 'Any occupation' },
    { value: 'student', label: 'Student' },
    { value: 'working', label: 'Working professional' },
  ],
  smoking: [
    { value: 'any', label: 'No preference' },
    { value: 'non-smoker', label: 'Non-smoker' },
    { value: 'smoker', label: 'Smoker' },
  ],
  alcohol: [
    { value: 'any', label: 'No preference' },
    { value: 'no-alcohol', label: 'Does not drink' },
    { value: 'occasional', label: 'Drinks occasionally' },
    { value: 'regular', label: 'Drinks regularly' },
  ],
  petPreference: [
    { value: 'any', label: 'No preference' },
    { value: 'pet-friendly', label: 'Pet-friendly' },
    { value: 'no-pets', label: 'No pets' },
  ],
  sleepSchedule: [
    { value: 'any', label: 'No preference' },
    { value: 'early-riser', label: 'Early riser' },
    { value: 'night-owl', label: 'Night owl' },
  ],
  quietHours: [
    { value: 'any', label: 'No preference' },
    { value: 'after-10pm', label: 'Quiet after 10 PM' },
    { value: 'after-11pm', label: 'Quiet after 11 PM' },
    { value: 'flexible', label: 'Flexible quiet hours' },
  ],
  cleanliness: [
    { value: 'any', label: 'No preference' },
    { value: 'tidy', label: 'Tidy shared spaces' },
    { value: 'relaxed', label: 'Relaxed about tidiness' },
  ],
  foodPreference: [
    { value: 'any', label: 'Flexible' },
    { value: 'vegetarian', label: 'Vegetarian' },
    { value: 'vegan', label: 'Vegan' },
    { value: 'non-vegetarian', label: 'Non-vegetarian' },
  ],
  socialStyle: [
    { value: 'any', label: 'Balanced' },
    { value: 'quiet', label: 'Quiet / reserved' },
    { value: 'social', label: 'Social' },
  ],
  guests: [
    { value: 'any', label: 'No preference' },
    { value: 'rare', label: 'Rarely' },
    { value: 'occasional', label: 'Occasionally' },
    { value: 'frequent', label: 'Frequently' },
  ],
  workFromHome: [
    { value: 'any', label: 'Flexible' },
    { value: 'hybrid', label: 'Hybrid' },
    { value: 'full-time', label: 'Usually at home' },
    { value: 'office', label: 'Usually outside' },
  ],
}

export function createDefaultFlatmatePreferences() {
  return {
    budget: 'any',
    location: '',
    preferredLocalities: [],
    occupationType: 'any',
    smoking: 'any',
    alcohol: 'any',
    petPreference: 'any',
    sleepSchedule: 'any',
    quietHours: 'any',
    cleanliness: 'any',
    foodPreference: 'any',
    socialStyle: 'any',
    guests: 'any',
    workFromHome: 'any',
    lifestyle: [],
  }
}

function matchesBudget(budget, range) {
  if (range === 'under-9000') return budget <= 9000
  if (range === '9001-12000') return budget > 9000 && budget <= 12000
  if (range === 'over-12000') return budget > 12000
  return true
}

export function matchesFlatmatePreferences(profile, preferences) {
  const preferredLocations = [
    preferences.location,
    ...(Array.isArray(preferences.preferredLocalities) ? preferences.preferredLocalities : []),
  ].map((location) => location.trim().toLowerCase()).filter(Boolean)
  const profileLocation = (profile.location || '').toLowerCase()
  const locationMatches = !preferredLocations.length
    || preferredLocations.some((location) => profileLocation.includes(location))
  const occupationMatches = preferences.occupationType === 'any'
    || profile.occupationType === preferences.occupationType
  const smokingMatches = preferences.smoking === 'any'
    || profile.smoking === preferences.smoking
  const alcoholMatches = preferences.alcohol === 'any'
    || profile.alcohol === preferences.alcohol
  const petsMatch = preferences.petPreference === 'any'
    || profile.petPreference === preferences.petPreference
  const sleepMatches = preferences.sleepSchedule === 'any'
    || profile.sleepSchedule === preferences.sleepSchedule
  const quietHoursMatch = preferences.quietHours === 'any'
    || profile.quietHours === preferences.quietHours
  const cleanlinessMatches = preferences.cleanliness === 'any'
    || profile.cleanliness === preferences.cleanliness
  const lifestyleMatches = preferences.lifestyle.every((preference) => (
    profile.lifestyle.includes(preference)
  ))

  return locationMatches
    && matchesBudget(profile.budget, preferences.budget)
    && occupationMatches
    && smokingMatches
    && alcoholMatches
    && petsMatch
    && sleepMatches
    && quietHoursMatch
    && cleanlinessMatches
    && lifestyleMatches
}
