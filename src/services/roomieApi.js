import { requireSupabase } from '../lib/supabase.js'
import { createUserError } from '../utils/authErrors.js'
import { FLATMATE_LIFESTYLE_OPTIONS, FLATMATE_PREFERENCE_OPTIONS } from '../utils/flatmatePreferences.js'
import { parseCoordinate } from '../utils/mapsDirections.js'
import { normalizeUserRole } from '../utils/userRoles.js'

const PROFILE_BASE_COLUMNS = ['id', 'full_name', 'role', 'avatar_url', 'bio']
const PROFILE_OPTIONAL_COLUMNS = [
  'location',
  'occupation',
  'occupation_type',
  'work_status',
  'work_routine',
  'company',
  'budget',
  'preferences',
  'age',
  'gender',
  'show_age',
  'show_gender',
  'profile_visibility',
  'created_at',
  'updated_at',
]
const PROFILE_DEFAULTS = {
  location: '',
  occupation: '',
  occupation_type: 'any',
  work_status: '',
  work_routine: '',
  company: '',
  budget: 0,
  preferences: {},
  age: null,
  gender: null,
  show_age: false,
  show_gender: false,
  profile_visibility: 'everyone',
  created_at: null,
  updated_at: null,
}
const GENDER_LABELS = {
  woman: 'Woman',
  man: 'Man',
  non_binary: 'Non-binary',
  prefer_not_to_say: 'Prefer not to say',
}
const WORK_STATUS_LABELS = {
  working: 'Working professional',
  student: 'Student',
  self_employed: 'Self-employed',
  freelancer: 'Freelancer',
  not_working: 'Not currently working',
  other: 'Other',
}
const WORK_ROUTINE_LABELS = {
  onsite: 'On-site',
  hybrid: 'Hybrid',
  remote: 'Remote',
  shift_based: 'Shift-based',
  flexible: 'Flexible',
}
const PROPERTY_TYPES = ['Room', 'Apartment', 'Studio', 'House']
const PROPERTY_AMENITIES = ['Furnished', 'Wi-Fi', 'Laundry', 'Parking', 'Air conditioning', 'Balcony', 'Pet friendly']
const PROFILE_TEXT_LIMITS = {
  bio: 400,
  location: 100,
  occupation: 100,
  company: 100,
}

function assertText(value, label, maxLength, minLength = 0) {
  if (typeof value !== 'string' || value.length > maxLength || value.trim().length < minLength) {
    throw createUserError(`${label} must contain ${minLength ? `between ${minLength} and ` : 'no more than '}${maxLength} characters.`)
  }
}

function assertFiniteNumber(value, label, minimum, { integer = false } = {}) {
  const text = typeof value === 'string' ? value.trim() : null
  const parsed = Number(value)
  const validString = text === null || (integer ? /^\d+$/.test(text) : /^\d+(?:\.\d+)?$/.test(text))
  if ((typeof value !== 'number' && typeof value !== 'string')
    || !validString || !Number.isFinite(parsed) || parsed < minimum
    || (integer && !Number.isSafeInteger(parsed))) {
    throw createUserError(`${label} must be a valid ${integer ? 'whole ' : ''}number of at least ${minimum}.`)
  }
}

function assertPreferenceOption(key, value) {
  const options = FLATMATE_PREFERENCE_OPTIONS[key]
  if (!options?.some((option) => option.value === value)) {
    throw createUserError(`Choose a valid ${key} preference.`)
  }
}

function assertLifestyle(values) {
  if (!Array.isArray(values) || values.length > FLATMATE_LIFESTYLE_OPTIONS.length
    || values.some((value) => !FLATMATE_LIFESTYLE_OPTIONS.includes(value))
    || new Set(values).size !== values.length) {
    throw createUserError('Choose valid lifestyle preferences.')
  }
}

function validateProfileValues(values, { creating = false } = {}) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw createUserError('Profile details are invalid.')
  }
  if ((creating || Object.hasOwn(values, 'role')) && !normalizeUserRole(values.role)) {
    throw createUserError('Choose a valid account type.')
  }
  if (creating || Object.hasOwn(values, 'full_name')) {
    assertText(values.full_name, 'Name', 80, 2)
    if ([...values.full_name].some((character) => {
      const codePoint = character.codePointAt(0)
      return codePoint < 32 || (codePoint >= 127 && codePoint <= 159)
    })) {
      throw createUserError('Name cannot contain control characters.')
    }
  }
  for (const [field, maxLength] of Object.entries(PROFILE_TEXT_LIMITS)) {
    if (Object.hasOwn(values, field)) assertText(values[field], field, maxLength)
  }
  if (Object.hasOwn(values, 'work_status')
    && !['', ...Object.keys(WORK_STATUS_LABELS)].includes(values.work_status)) {
    throw createUserError('Choose a valid work status.')
  }
  if (Object.hasOwn(values, 'work_routine')
    && !['', ...Object.keys(WORK_ROUTINE_LABELS)].includes(values.work_routine)) {
    throw createUserError('Choose a valid work routine.')
  }
  if (Object.hasOwn(values, 'occupation_type') && !['any', 'student', 'working'].includes(values.occupation_type)) {
    throw createUserError('Choose a valid occupation type.')
  }
  if (Object.hasOwn(values, 'profile_visibility') && !['everyone', 'connections', 'hidden'].includes(values.profile_visibility)) {
    throw createUserError('Choose a valid profile visibility option.')
  }
  if (Object.hasOwn(values, 'age') && values.age !== null
    && (!Number.isInteger(Number(values.age)) || Number(values.age) < 1 || Number(values.age) > 120)) {
    throw createUserError('Age must be a whole number between 1 and 120.')
  }
  if (Object.hasOwn(values, 'gender') && values.gender !== null) assertText(values.gender, 'Gender', 40, 1)
  if (Object.hasOwn(values, 'budget')) assertFiniteNumber(values.budget, 'Budget', 0, { integer: true })
  for (const field of ['show_age', 'show_gender']) {
    if (Object.hasOwn(values, field) && typeof values[field] !== 'boolean') {
      throw createUserError('Profile visibility settings must be true or false.')
    }
  }
  if (values.show_age === true && Object.hasOwn(values, 'age') && values.age === null) {
    throw createUserError('Add your age before choosing to show it.')
  }
  if (values.show_gender === true && Object.hasOwn(values, 'gender') && values.gender === null) {
    throw createUserError('Add your gender before choosing to show it.')
  }
  if (Object.hasOwn(values, 'preferences')) validateProfilePreferences(values.preferences)
}

function validateProfilePreferences(preferences) {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    throw createUserError('Profile preferences must be a valid object.')
  }
  if (Object.hasOwn(preferences, 'lifestyle')) assertLifestyle(preferences.lifestyle)
  for (const key of ['foodPreference', 'socialStyle', 'guests', 'workFromHome']) {
    if (Object.hasOwn(preferences, key)) assertPreferenceOption(key, preferences[key])
  }
}

function validatePropertyValues(values) {
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw createUserError('Property details are invalid.')
  }
  assertText(values.title, 'Property title', 70, 1)
  assertText(values.location, 'Property location', 100, 1)
  assertText(values.description, 'Property description', 500, 1)
  if (!PROPERTY_TYPES.includes(values.propertyType)) throw createUserError('Choose a valid property type.')
  assertFiniteNumber(values.rent, 'Monthly rent', 0, { integer: true })
  if (Number(values.rent) === 0) throw createUserError('Monthly rent must be greater than zero.')
  assertFiniteNumber(values.deposit ?? 0, 'Deposit', 0, { integer: true })
  assertFiniteNumber(values.bedrooms ?? 0, 'Bedrooms', 0, { integer: true })
  const amenities = values.amenities ?? []
  if (!Array.isArray(amenities) || amenities.length > PROPERTY_AMENITIES.length
    || amenities.some((amenity) => !PROPERTY_AMENITIES.includes(amenity))
    || new Set(amenities).size !== amenities.length) {
    throw createUserError('Choose valid property amenities.')
  }
  const houseRules = values.houseRules ?? []
  if (!Array.isArray(houseRules) || houseRules.length > 20
    || houseRules.some((rule) => typeof rule !== 'string' || rule.length > 100)) {
    throw createUserError('Property house rules are invalid.')
  }
  const imageUrls = values.imageUrls ?? []
  if (!Array.isArray(imageUrls) || imageUrls.length > 8
    || imageUrls.some((url) => typeof url !== 'string' || !url.trim())
    || imageUrls.join('').length > 16384) {
    throw createUserError('A property can have up to 8 valid photos.')
  }
}

function validateFlatmatePreferences(preferences) {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    throw createUserError('Roommate preferences are invalid.')
  }
  for (const key of ['budget', 'occupationType', 'smoking', 'alcohol', 'petPreference', 'sleepSchedule', 'quietHours', 'cleanliness']) {
    assertPreferenceOption(key, preferences[key])
  }
  assertText(preferences.location ?? '', 'Preferred city', 100)
  const preferredLocalities = preferences.preferredLocalities ?? []
  if (!Array.isArray(preferredLocalities) && typeof preferredLocalities !== 'string') {
    throw createUserError('Preferred localities must be a list of text values.')
  }
  const localityValues = Array.isArray(preferredLocalities) ? preferredLocalities : preferredLocalities.split(',')
  if (localityValues.some((locality) => typeof locality !== 'string')) {
    throw createUserError('Preferred localities must be text values.')
  }
  const normalizedPreferredLocalities = [...new Set(localityValues.map((locality) => locality.trim()).filter(Boolean))]
  if (normalizedPreferredLocalities.length > 20
    || normalizedPreferredLocalities.some((locality) => locality.length > 100)
    || normalizedPreferredLocalities.join('').length > 500) {
    throw createUserError('Add no more than 20 preferred localities, each 100 characters or fewer.')
  }
  assertLifestyle(preferences.lifestyle ?? [])
  for (const key of ['foodPreference', 'socialStyle', 'guests', 'workFromHome']) {
    assertPreferenceOption(key, preferences[key] ?? 'any')
  }
  return normalizedPreferredLocalities
}

function formatGender(gender) {
  if (Object.hasOwn(GENDER_LABELS, gender)) return GENDER_LABELS[gender]
  return gender || null
}

function formatWorkOption(value, labels) {
  return labels[value] || value || ''
}

function missingProfileColumn(error) {
  const message = error?.message || ''
  const schemaCacheMatch = message.match(/Could not find the ['"]([^'"]+)['"] column of ['"]profiles['"] in the schema cache/i)
  const postgresMatch = message.match(/column\s+(?:public\.)?profiles\.([a-z_][a-z0-9_]*)\s+does not exist/i)
  return schemaCacheMatch?.[1] || postgresMatch?.[1] || null
}

function logProfileQueryError(context, error, columns, status = null) {
  if (!import.meta.env.DEV) return
  console.error(`ROOMIE profile ${context} query failed:`, {
    query: `public.profiles ${context} (${columns.join(', ')})`,
    status: error?.status ?? status,
    code: error?.code ?? null,
    message: error?.message ?? null,
    details: error?.details ?? null,
    hint: error?.hint ?? null,
  })
}

function logOptionalProfileColumnFallback(context, error, column, status = null) {
  if (!import.meta.env.DEV) return
  console.warn(`ROOMIE profile ${context} is omitting an unavailable optional column:`, {
    query: `public.profiles ${context}`,
    omittedColumn: column,
    status: error?.status ?? status,
    code: error?.code ?? null,
    message: error?.message ?? null,
    details: error?.details ?? null,
    hint: error?.hint ?? null,
  })
}

function normalizeProfileRow(row) {
  if (!row) return null
  const profile = { ...PROFILE_DEFAULTS, ...row }
  profile.name_changes_used = null
  profile.name_changes_limit_supported = false
  return profile
}

async function fetchProfile(db, userId) {
  let columns = [...PROFILE_BASE_COLUMNS, ...PROFILE_OPTIONAL_COLUMNS]
  while (true) {
    const { data, error, status } = await db
      .from('profiles')
      .select(columns.join(','))
      .eq('id', userId)
      .maybeSingle()
    if (!error) return normalizeProfileRow(data)

    const missingColumn = missingProfileColumn(error)
    if (missingColumn && PROFILE_OPTIONAL_COLUMNS.includes(missingColumn) && columns.includes(missingColumn)) {
      logOptionalProfileColumnFallback('fetch', error, missingColumn, status)
      columns = columns.filter((column) => column !== missingColumn)
      continue
    }

    logProfileQueryError('fetch', error, columns, status)
    throw error
  }
}

export async function getProfile(userId) {
  const db = requireSupabase()
  return fetchProfile(db, userId)
}

export async function saveProfile(profile) {
  validateProfileValues(profile, { creating: true })
  const db = requireSupabase()
  const payload = { ...profile }
  let columns = [...PROFILE_BASE_COLUMNS, ...PROFILE_OPTIONAL_COLUMNS]
  while (true) {
    const { data, error, status } = await db
      .from('profiles')
      .upsert(payload, { onConflict: 'id', ignoreDuplicates: true })
      .select(PROFILE_BASE_COLUMNS.join(','))
      .maybeSingle()
    if (error) {
      const missingColumn = missingProfileColumn(error)
      if (missingColumn && PROFILE_OPTIONAL_COLUMNS.includes(missingColumn) && Object.hasOwn(payload, missingColumn)) {
        logOptionalProfileColumnFallback('create', error, missingColumn, status)
        delete payload[missingColumn]
        columns = columns.filter((column) => column !== missingColumn)
        continue
      }
      logProfileQueryError('create', error, columns, status)
      throw error
    }

    if (data) return getProfile(profile.id)

    const existingProfile = await getProfile(profile.id)
    if (!existingProfile) {
      const error = new Error('Supabase did not return the ROOMIE profile after it was created.')
      logProfileQueryError('create', error, columns)
      throw error
    }
    if (profile.avatar_url && profile.avatar_url !== existingProfile.avatar_url) {
      return updateProfile(profile.id, { avatar_url: profile.avatar_url })
    }
    return existingProfile
  }
}

export async function getOrCreateProfile(authUser) {
  const existingProfile = await getProfile(authUser.id)
  if (existingProfile) {
    const role = normalizeUserRole(existingProfile.role)
    return role ? { ...existingProfile, role } : null
  }

  const metadata = authUser.user_metadata || {}
  const role = normalizeUserRole(metadata.role)
  if (!role) return null

  const createdProfile = await saveProfile({
    id: authUser.id,
    full_name: metadata.full_name || '',
    role,
    avatar_url: metadata.avatar_url || null,
    location: metadata.location || '',
    occupation: metadata.occupation || '',
    occupation_type: metadata.occupation_type || 'any',
    bio: metadata.bio || '',
    budget: Number(metadata.budget || 0),
  })
  if (createdProfile) void dispatchRoomiePush('welcome', createdProfile.id)
  const createdRole = normalizeUserRole(createdProfile?.role)
  return createdRole ? { ...createdProfile, role: createdRole } : null
}

export async function updateProfile(userId, changes) {
  validateProfileValues(changes)
  const db = requireSupabase()
  const payload = { ...changes }
  const { data, error, status } = await db
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('id')
    .maybeSingle()
  if (error) {
    logProfileQueryError('update', error, Object.keys(payload), status)
    throw error
  }
  if (!data) throw new Error('No ROOMIE profile was found for this authenticated account.')
  const updatedProfile = await getProfile(userId)
  const complete = Boolean(
    updatedProfile?.full_name?.trim()
    && updatedProfile?.location?.trim()
    && updatedProfile?.occupation?.trim()
  )
  if (complete) void dispatchRoomiePush('flatmate_match', userId)
  void dispatchRoomiePush(complete ? 'profile_complete' : 'profile_incomplete', userId)
  return updatedProfile
}

export async function listProperties({ ownerId } = {}) {
  const db = requireSupabase()
  let query = db.from('properties').select('*').order('created_at', { ascending: false })
  if (ownerId) query = query.eq('owner_id', ownerId)
  else query = query.eq('is_available', true)
  const { data, error } = await query
  if (error) throw error
  return (data || []).map(normalizeProperty)
}

function normalizeProperty(row) {
  return {
    ...row,
    id: row.id,
    latitude: parseCoordinate(row.latitude, -90, 90),
    longitude: parseCoordinate(row.longitude, -180, 180),
    rent: Number(row.monthly_rent),
    propertyType: row.property_type || 'Room',
    bedrooms: Number(row.bedrooms || 0),
    amenities: row.amenities || [],
    houseRules: row.house_rules || [],
    imageTone: 'sage',
    isOwnerListing: true,
    imageUrls: row.image_urls || [],
  }
}

function isCoordinatePresent(value) {
  if (value === null || value === undefined) return false
  if (typeof value === 'string' && value.trim() === '') return false
  return true
}

function getPropertyCoordinates(values) {
  const hasLatitude = isCoordinatePresent(values?.latitude)
  const hasLongitude = isCoordinatePresent(values?.longitude)
  if (!hasLatitude && !hasLongitude) {
    if (Object.hasOwn(values || {}, 'latitude') && Object.hasOwn(values || {}, 'longitude')) {
      return { latitude: null, longitude: null }
    }
    return null
  }
  if (!hasLatitude || !hasLongitude) {
    throw createUserError('Both property latitude and longitude are required.')
  }

  const latitude = parseCoordinate(values.latitude, -90, 90)
  const longitude = parseCoordinate(values.longitude, -180, 180)
  if (latitude === null || longitude === null) {
    throw createUserError('Property coordinates are invalid.')
  }
  return { latitude, longitude }
}

export async function getAvailablePropertyById(propertyId) {
  const db = requireSupabase()
  const { data, error } = await db
    .from('properties')
    .select('*')
    .eq('id', propertyId)
    .eq('is_available', true)
    .maybeSingle()
  if (error) throw error
  return data ? normalizeProperty(data) : null
}

export async function createProperty(values, ownerId) {
  validatePropertyValues(values)
  const db = requireSupabase()
  if (!ownerId) throw createUserError('Sign in before publishing a property.')
  const coordinates = getPropertyCoordinates(values)
  const hasNonNullCoordinates = coordinates && coordinates.latitude !== null && coordinates.longitude !== null
  const payload = {
    ...(values.id ? { id: values.id } : {}),
    owner_id: ownerId,
    title: values.title,
    description: values.description,
    location: values.location,
    monthly_rent: Number(values.rent),
    deposit: Number(values.deposit || 0),
    property_type: values.propertyType,
    bedrooms: Number(values.bedrooms || 0),
    amenities: values.amenities || [],
    house_rules: values.houseRules || [],
    image_urls: values.imageUrls || [],
    is_available: true,
    ...(coordinates || {}),
  }
  const { data, error } = await db.from('properties').insert(payload).select('*').single()
  if (error) throw error
  if (!data) throw createUserError('Property could not be saved. Please try again.')
  if (hasNonNullCoordinates && (
    parseCoordinate(data.latitude, -90, 90) === null
    || parseCoordinate(data.longitude, -180, 180) === null
  )) {
    throw createUserError('Property coordinates were not persisted by Supabase. Please try again.')
  }
  void dispatchRoomiePush('property_match', data.id)
  return normalizeProperty(data)
}


export async function setPropertyAvailability(id, isAvailable) {
  const db = requireSupabase()
  const { data, error } = await db.from('properties').update({ is_available: isAvailable, updated_at: new Date().toISOString() }).eq('id', id).select().single()
  if (error) throw error
  void dispatchRoomiePush('property_updated', data.id)
  return data
}

export async function deleteProperty(id) {
  const db = requireSupabase()
  const { data: property, error: readError } = await db.from('properties').select('owner_id,image_urls').eq('id', id).maybeSingle()
  if (readError) throw readError
  const { error } = await db.from('properties').delete().eq('id', id)
  if (error) throw error
  try {
    if (property?.owner_id) await removeOwnedImages(property.image_urls || [], property.owner_id, 'property-images')
  } catch (storageError) {
    if (import.meta.env.DEV) console.warn('Property removed; some Storage images could not be cleaned up:', storageError.message)
  }
}


export async function updateProperty(id, values) {
  const db = requireSupabase()
  const { data: authData, error: authError } = await db.auth.getUser()
  if (authError) throw authError
  const ownerId = authData?.user?.id
  if (!ownerId) throw new Error('Sign in before updating a property.')

  const { data: current, error: currentError } = await db
    .from('properties')
    .select('owner_id,image_urls,latitude,longitude')
    .eq('id', id)
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (currentError) throw currentError
  if (!current) throw new Error('You can only update your own property.')
  const imageUrls = values.imageUrls ?? current?.image_urls ?? []
  validatePropertyValues({ ...values, imageUrls })
  const coordinates = getPropertyCoordinates(values)
  const hasNonNullCoordinates = coordinates && coordinates.latitude !== null && coordinates.longitude !== null
  const payload = {
    title: values.title, description: values.description, location: values.location,
    monthly_rent: Number(values.rent), deposit: Number(values.deposit || 0),
    property_type: values.propertyType, bedrooms: Number(values.bedrooms || 0),
    amenities: values.amenities || [], house_rules: values.houseRules || [],
    image_urls: imageUrls, updated_at: new Date().toISOString(),
    ...(coordinates || {}),
  }
  const { data, error } = await db
    .from('properties')
    .update(payload)
    .eq('id', id)
    .eq('owner_id', ownerId)
    .select('*')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('You can only update your own property.')
  if (hasNonNullCoordinates && (
    parseCoordinate(data.latitude, -90, 90) === null
    || parseCoordinate(data.longitude, -180, 180) === null
  )) {
    throw createUserError('Property coordinates were not persisted by Supabase. Please try again.')
  }
  const removedUrls = (current?.image_urls || []).filter((url) => !imageUrls.includes(url))
  try {
    if (current?.owner_id) await removeOwnedImages(removedUrls, current.owner_id, 'property-images')
  } catch (storageError) {
    if (import.meta.env.DEV) console.warn('Property updated, but removed images could not be cleaned up:', storageError.message)
  }
  void dispatchRoomiePush('property_updated', data.id)
  return normalizeProperty(data)
}

export async function getSavedItems(userId) {
  const db = requireSupabase()
  const { data, error } = await db.from('saved_items').select('item_type,item_id').eq('user_id', userId)
  if (error) throw error
  return data || []
}

export async function toggleSavedItem(userId, itemType, itemId, shouldSave) {
  if (!['property', 'profile'].includes(itemType) || typeof itemId !== 'string' || !itemId) {
    throw createUserError('Choose a valid item to save.')
  }
  const db = requireSupabase()
  if (shouldSave) {
    const { data, error } = await db.from('saved_items')
      .upsert({ user_id: userId, item_type: itemType, item_id: itemId }, { onConflict: 'user_id,item_type,item_id' })
      .select('id')
      .single()
    if (error) throw error
    if (itemType === 'profile') void dispatchRoomiePush('profile_saved', data.id)
  } else {
    const { error } = await db.from('saved_items').delete().eq('user_id', userId).eq('item_type', itemType).eq('item_id', itemId)
    if (error) throw error
  }
}

export async function markPropertyInterested(propertyId) {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_mark_property_interest', { p_property_id: propertyId })
  if (error) throw error
  void dispatchRoomiePush('property_interest', data)
  return data
}

export async function listInterestedPropertyIds(userId) {
  const db = requireSupabase()
  const { data, error } = await db
    .from('property_interests')
    .select('property_id')
    .eq('seeker_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data || []).map((row) => row.property_id)
}

export async function listOwnerPropertyInterests() {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_owner_property_interests')
  if (error) throw error
  return data || []
}

export async function updatePropertyInterestStatus(interestId, status) {
  if (!['interested', 'contacted', 'negotiating', 'closed'].includes(status)) {
    throw createUserError('Choose a valid interest status.')
  }
  const db = requireSupabase()
  const { error } = await db.rpc('roomie_update_property_interest_status', {
    p_interest_id: interestId,
    p_status: status,
  })
  if (error) throw error
}

export async function getPropertyConversation(propertyId, seekerId = null) {
  const db = requireSupabase()
  const args = { p_property_id: propertyId }
  if (seekerId) args.p_seeker_id = seekerId
  const { data, error } = await db.rpc('roomie_get_property_conversation', args)
  if (error) throw error
  return data
}

export async function listPropertyMessages(conversationId) {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_property_messages', { p_conversation_id: conversationId })
  if (error) throw error
  return data || []
}

export async function sendPropertyMessage(conversationId, content) {
  const message = typeof content === 'string' ? content.trim() : ''
  if (!message || message.length > 2000) {
    throw createUserError('Message must contain between 1 and 2000 characters.')
  }
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_send_property_message', { p_conversation_id: conversationId, p_content: message })
  if (error) throw error
  void dispatchRoomiePush('new_message', data)
  return data
}

export async function listPropertyConversations() {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_property_conversations')
  if (error) throw error
  const conversations = data || []

  try {
    const { data: authData, error: authError } = await db.auth.getUser()
    if (authError) throw authError
    const userId = authData?.user?.id
    if (!userId) return conversations

    let directRows = null
    let directError = null
    const propertyAwareQuery = db
      .from('conversations')
      .select('id,participant_one,participant_two,property_id,created_at')
      .or(`participant_one.eq.${userId},participant_two.eq.${userId}`)
      .is('property_id', null)
      .order('created_at', { ascending: false })
    const result = await propertyAwareQuery
    directRows = result.data
    directError = result.error

    if (directError) {
      const fallback = await db
        .from('conversations')
        .select('id,participant_one,participant_two,created_at')
        .or(`participant_one.eq.${userId},participant_two.eq.${userId}`)
        .order('created_at', { ascending: false })
      directRows = fallback.data
      directError = fallback.error
    }
    if (directError) throw directError

    const directIds = new Set(conversations.map((item) => item.conversation_id))
    const merged = [...conversations]
    for (const row of directRows || []) {
      if (directIds.has(row.id)) continue
      const participantId = row.participant_one === userId ? row.participant_two : row.participant_one
      let participantName = 'ROOMIE member'
      let participantAvatarUrl = null
      let latestMessage = null

      try {
        const profileResult = await db.rpc('roomie_conversation_partner_profile', {
          p_conversation_id: row.id,
        })
        const partner = profileResult.data?.[0]
        if (!profileResult.error && partner) {
          participantName = partner.full_name || participantName
          participantAvatarUrl = partner.avatar_url || null
        }
      } catch {
        // Keep the direct conversation usable even before profile RPC compatibility is deployed.
      }

      const messageResult = await db
        .from('messages')
        .select('content,created_at,sender_id,read_at')
        .eq('conversation_id', row.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!messageResult.error && messageResult.data) latestMessage = messageResult.data

      const unreadResult = await db
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('conversation_id', row.id)
        .neq('sender_id', userId)
        .is('read_at', null)

      merged.push({
        conversation_id: row.id,
        property_id: null,
        property_title: 'Flatmate chat',
        participant_id: participantId,
        participant_name: participantName,
        participant_avatar_url: participantAvatarUrl,
        latest_message: latestMessage?.content || null,
        updated_at: latestMessage?.created_at || row.created_at,
        unread_count: unreadResult.count || 0,
      })
    }
    return merged.sort((left, right) => new Date(right.updated_at || 0) - new Date(left.updated_at || 0))
  } catch (fallbackError) {
    logDevError('flatmate conversation inbox fallback', fallbackError)
    return conversations
  }
}

export async function getOrCreateFlatmateConversation(participantId) {
  const db = requireSupabase()
  try {
    const { data, error } = await db.rpc('roomie_get_or_create_flatmate_conversation', {
      p_participant_id: participantId,
    })
    if (!error) return data
    if (!['PGRST202', '42883'].includes(error.code)) throw error
  } catch (error) {
    if (!['PGRST202', '42883'].includes(error?.code)) throw error
  }

  const { data: authData, error: authError } = await db.auth.getUser()
  if (authError) throw authError
  const userId = authData?.user?.id
  if (!userId || userId === participantId) throw new Error('Invalid flatmate participant.')

  let existing = null
  let existingError = null
  const directPairQuery = db
    .from('conversations')
    .select('id')
    .or(
      `and(participant_one.eq.${userId},participant_two.eq.${participantId}),and(participant_one.eq.${participantId},participant_two.eq.${userId})`,
    )
    .is('property_id', null)
    .limit(1)
  const directPairResult = await directPairQuery
  existing = directPairResult.data?.[0] || null
  existingError = directPairResult.error

  if (existingError) {
    const fallbackResult = await db
      .from('conversations')
      .select('id')
      .or(
        `and(participant_one.eq.${userId},participant_two.eq.${participantId}),and(participant_one.eq.${participantId},participant_two.eq.${userId})`,
      )
      .limit(1)
    existing = fallbackResult.data?.[0] || null
    existingError = fallbackResult.error
  }
  if (existingError) throw existingError
  if (existing) return existing.id

  const insertPayload = {
    participant_one: userId,
    participant_two: participantId,
  }
  let createdResult = await db
    .from('conversations')
    .insert({ ...insertPayload, property_id: null })
    .select('id')
    .single()

  if (createdResult.error?.code === 'PGRST204') {
    createdResult = await db
      .from('conversations')
      .insert(insertPayload)
      .select('id')
      .single()
  }
  if (createdResult.error) throw createdResult.error
  return createdResult.data.id
}

export async function getConversationPartnerProfile(conversationId) {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_conversation_partner_profile', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
  const profile = data?.[0]
  return profile ? {
    ...profile,
    gender: formatGender(profile.gender),
    work_status: formatWorkOption(profile.work_status, WORK_STATUS_LABELS),
    work_routine: formatWorkOption(profile.work_routine, WORK_ROUTINE_LABELS),
  } : null
}

export async function markPropertyMessagesRead(conversationId) {
  const db = requireSupabase()
  const { error } = await db.rpc('roomie_mark_property_messages_read', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
}

export async function listRentOffers(conversationId) {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_conversation_rent_offers', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
  return data || []
}

export async function createRentOffer(conversationId, offeredRent) {
  assertFiniteNumber(offeredRent, 'Rent offer', 0, { integer: true })
  if (Number(offeredRent) === 0) throw createUserError('Rent offer must be greater than zero.')
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_create_rent_offer', {
    p_conversation_id: conversationId,
    p_offered_rent: Number(offeredRent),
  })
  if (error) throw error
  void dispatchRoomiePush('rent_offer_created', data)
  return data
}

export async function respondToRentOffer(offerId, decision) {
  if (!['accepted', 'rejected'].includes(decision)) throw createUserError('Choose a valid rent-offer response.')
  const db = requireSupabase()
  const { error } = await db.rpc('roomie_respond_rent_offer', {
    p_offer_id: offerId,
    p_decision: decision,
  })
  if (error) throw error
  void dispatchRoomiePush(decision === 'accepted' ? 'rent_offer_accepted' : 'rent_offer_rejected', offerId)
}

async function dispatchRoomiePush(notificationType, sourceId) {
  try {
    const db = requireSupabase()
    const { error } = await db.functions.invoke('roomie-push', {
      body: { notificationType, sourceId },
    })
    if (error && import.meta.env.DEV) {
      console.warn(`ROOMIE push delivery could not be dispatched for ${notificationType}.`, error.message)
    }
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn(`ROOMIE push delivery could not be dispatched for ${notificationType}.`, error)
    }
  }
}

export async function listNotifications(userId) {
  const db = requireSupabase()
  const { data, error } = await db
    .from('notifications')
    .select('id,actor_id,actor_name,actor_avatar_url,notification_type,title,body,property_id,conversation_id,source_id,created_at,read_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return data || []
}

export async function markNotificationRead(userId, notificationId) {
  const db = requireSupabase()
  const { error } = await db
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('id', notificationId)
    .is('read_at', null)
  if (error) throw error
}

export async function markAllNotificationsRead(userId) {
  const db = requireSupabase()
  const { error } = await db
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null)
  if (error) throw error
}

export async function createReminderNotifications() {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_create_reminder_notifications')
  if (error) throw error
  return Number(data || 0)
}

export async function listVisitRequests(conversationId) {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_conversation_visits', {
    p_conversation_id: conversationId,
  })
  if (error) throw error
  return data || []
}

export async function proposeVisit(conversationId, visitAt) {
  const proposedDate = new Date(visitAt)
  if (!visitAt || Number.isNaN(proposedDate.getTime()) || proposedDate.getTime() <= Date.now()) {
    throw createUserError('Choose a future date and time.')
  }
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_propose_visit', {
    p_conversation_id: conversationId,
    p_visit_at: visitAt,
  })
  if (error) throw error
  void dispatchRoomiePush('visit_proposed', data)
  return data
}

export async function respondToVisit(requestId, decision) {
  if (!['confirmed', 'declined'].includes(decision)) throw createUserError('Choose a valid visit response.')
  const db = requireSupabase()
  const { error } = await db.rpc('roomie_respond_visit', {
    p_request_id: requestId,
    p_decision: decision,
  })
  if (error) throw error
  void dispatchRoomiePush(decision === 'confirmed' ? 'visit_confirmed' : 'visit_declined', requestId)
}

export async function savePreferences(userId, preferences) {
  const normalizedPreferredLocalities = validateFlatmatePreferences(preferences)
  const db = requireSupabase()
  const { data, error } = await db.from('flatmate_preferences').upsert({
    user_id: userId,
    budget: preferences.budget,
    location: preferences.location,
    preferred_localities: normalizedPreferredLocalities,
    occupation_type: preferences.occupationType,
    smoking: preferences.smoking,
    alcohol: preferences.alcohol,
    pet_preference: preferences.petPreference,
    sleep_schedule: preferences.sleepSchedule,
    quiet_hours: preferences.quietHours,
    cleanliness: preferences.cleanliness,
    lifestyle: preferences.lifestyle,
  }, { onConflict: 'user_id' }).select().single()
  if (error) throw error
  const { error: profileError } = await db.from('profiles').update({
    preferences: {
      lifestyle: preferences.lifestyle ?? [],
      foodPreference: preferences.foodPreference || 'any',
      socialStyle: preferences.socialStyle || 'any',
      guests: preferences.guests || 'any',
      workFromHome: preferences.workFromHome || 'any',
    },
  }).eq('id', userId)
  if (profileError) throw profileError
  return data
}

export async function getPreferences(userId) {
  const db = requireSupabase()
  const [{ data, error }, { data: profileData }] = await Promise.all([
    db.from('flatmate_preferences').select('*').eq('user_id', userId).maybeSingle(),
    db.from('profiles').select('preferences').eq('id', userId).maybeSingle(),
  ])
  if (error) throw error
  if (!data) return null
  const profilePreferences = profileData?.preferences && typeof profileData.preferences === 'object'
    ? profileData.preferences
    : {}
  return {
    budget: data.budget || 'any', location: data.location || '',
    preferredLocalities: Array.isArray(data.preferred_localities) ? data.preferred_localities : [],
    occupationType: data.occupation_type || 'any', smoking: data.smoking || 'any',
    alcohol: data.alcohol || 'any', petPreference: data.pet_preference || 'any',
    sleepSchedule: data.sleep_schedule || 'any', quietHours: data.quiet_hours || 'any',
    cleanliness: data.cleanliness || 'any',
    foodPreference: profilePreferences.foodPreference || 'any',
    socialStyle: profilePreferences.socialStyle || 'any',
    guests: profilePreferences.guests || 'any',
    workFromHome: profilePreferences.workFromHome || 'any',
    lifestyle: data.lifestyle || [],
  }
}

export async function listFlatmates({ offset = 0, limit = 50 } = {}) {
  const db = requireSupabase()
  const { data, error } = await db.rpc('roomie_discover_flatmates', {
    p_offset: offset,
    p_limit: limit,
  })
  if (error) throw error
  return (data || []).map((row) => {
    if (row.compatibility_score == null || row.compatibility_score === '') {
      throw new Error('Flatmate discovery returned an invalid compatibility score.')
    }
    const compatibilityScore = Number(row.compatibility_score)
    if (!Number.isInteger(compatibilityScore) || compatibilityScore < 0 || compatibilityScore > 100) {
      throw new Error('Flatmate discovery returned an invalid compatibility score.')
    }

    const occupation = row.occupation || ''
    const normalizedOccupation = occupation.toLowerCase()
    return {
      id: row.id,
      name: row.full_name || 'ROOMIE member',
      avatarUrl: row.avatar_url,
      bio: row.bio || '',
      location: row.location || '',
      occupation: occupation || 'Not specified',
      occupationGroup: (() => {
        if (/design|artist|creative|ux|graphic/.test(normalizedOccupation)) return 'design'
        if (/teacher|education|student|academic/.test(normalizedOccupation)) return 'education'
        if (/nurse|doctor|medical|health/.test(normalizedOccupation)) return 'healthcare'
        if (/developer|engineer|technology|software|it /.test(normalizedOccupation)) return 'technology'
        return 'other'
      })(),
      occupationType: row.occupation_type || 'any',
      budget: Number(row.budget || 0),
      age: row.age == null ? null : Number(row.age),
      gender: row.gender || '',
      workStatus: row.work_status || '',
      workRoutine: row.work_routine || '',
      company: row.company || '',
      compatibilityScore,
      lifestyle: Array.isArray(row.lifestyle) ? row.lifestyle : [],
      tone: 'sage',
      portraitStyle: 'short',
    }
  })
}

export async function compressProfileImage(file) {
  if (file.size <= 1024 * 1024 || typeof createImageBitmap !== 'function') return file

  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file
  }

  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    if (!context) return file
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const compressed = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82))
    if (!compressed || compressed.size >= file.size) return file
    const name = file.name.replace(/\.[^.]+$/, '') || 'profile-photo'
    return new File([compressed], `${name}.webp`, { type: compressed.type, lastModified: Date.now() })
  } finally {
    bitmap.close()
  }
}

export async function uploadImage(file, userId, bucket, folder = 'uploads') {
  const db = requireSupabase()
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  if (!file || !allowedTypes.includes(file.type)) throw createUserError('Choose a JPG, PNG, WebP or AVIF image.')
  if (file.size > 8 * 1024 * 1024) throw createUserError('Image must be smaller than 8 MB.')
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
  const normalizedFolder = folder.split('/').filter(Boolean).join('/')
  const path = `${userId}/${normalizedFolder}/${crypto.randomUUID()}-${safeName}`
  const { error } = await db.storage.from(bucket).upload(path, file, { cacheControl: '3600', upsert: false })
  if (error) throw error
  const { data } = db.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}

export async function removeOwnedImages(imageUrls, userId, bucket) {
  const db = requireSupabase()
  const marker = `/storage/v1/object/public/${bucket}/`
  const paths = [...new Set(imageUrls.map((url) => {
    const markerIndex = url.indexOf(marker)
    if (markerIndex < 0) return null
    let path
    try {
      path = decodeURIComponent(url.slice(markerIndex + marker.length).split('?')[0])
    } catch {
      return null
    }
    const segments = path.split('/')
    if (segments[0] !== userId || segments.some((segment) => !segment || segment === '.' || segment === '..')) return null
    return path
  }).filter(Boolean))]
  if (!paths.length) return
  const { error } = await db.storage.from(bucket).remove(paths)
  if (error) throw error
}
