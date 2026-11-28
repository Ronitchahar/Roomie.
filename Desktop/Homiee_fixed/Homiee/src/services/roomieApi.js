import { requireSupabase } from '../lib/supabase.js'
import { normalizeUserRole, USER_ROLES } from '../utils/userRoles.js'

const PROFILE_COLUMNS = 'id,full_name,role,avatar_url,bio,location,occupation,occupation_type,budget,preferences,created_at,updated_at'

export async function getProfile(userId) {
  const db = requireSupabase()
  const { data, error } = await db.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

export async function saveProfile(profile) {
  const db = requireSupabase()
  const { data, error } = await db.from('profiles').upsert(profile, { onConflict: 'id' }).select(PROFILE_COLUMNS).single()
  if (error) throw error
  return data
}

export async function getOrCreateProfile(authUser) {
  const existingProfile = await getProfile(authUser.id)
  if (existingProfile) {
    const role = normalizeUserRole(existingProfile.role)
    return role ? { ...existingProfile, role } : existingProfile
  }

  const metadata = authUser.user_metadata || {}
  const role = normalizeUserRole(metadata.role)
  if (!role) return null

  return saveProfile({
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
}

export async function updateProfile(userId, changes) {
  const db = requireSupabase()
  const { data, error } = await db.from('profiles').update(changes).eq('id', userId).select(PROFILE_COLUMNS).single()
  if (error) throw error
  return data
}

export async function listProperties({ ownerId } = {}) {
  const db = requireSupabase()
  let query = db.from('properties').select('*').order('created_at', { ascending: false })
  if (ownerId) query = query.eq('owner_id', ownerId)
  else query = query.eq('is_available', true)
  const { data, error } = await query
  if (error) throw error
  return (data || []).map((row) => ({
    ...row,
    id: row.id,
    rent: Number(row.monthly_rent),
    propertyType: row.property_type || 'Room',
    bedrooms: Number(row.bedrooms || 0),
    amenities: row.amenities || [],
    houseRules: row.house_rules || [],
    imageTone: 'sage',
    isOwnerListing: true,
    imageUrls: row.image_urls || [],
  }))
}

export async function createProperty(values, ownerId) {
  const db = requireSupabase()
  const payload = {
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
  }
  const { data, error } = await db.from('properties').insert(payload).select().single()
  if (error) throw error
  return { ...data, rent: Number(data.monthly_rent), propertyType: data.property_type, imageTone: 'sage', isOwnerListing: true, amenities: data.amenities || [], houseRules: data.house_rules || [], imageUrls: data.image_urls || [] }
}


export async function setPropertyAvailability(id, isAvailable) {
  const db = requireSupabase()
  const { data, error } = await db.from('properties').update({ is_available: isAvailable, updated_at: new Date().toISOString() }).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function deleteProperty(id) {
  const db = requireSupabase()
  const { data: property, error: readError } = await db.from('properties').select('image_urls').eq('id', id).maybeSingle()
  if (readError) throw readError
  const { error } = await db.from('properties').delete().eq('id', id)
  if (error) throw error
  const paths = (property?.image_urls || []).map((url) => {
    const match = url.match(/storage\/v1\/object\/public\/property-images\/(.+)$/)
    return match?.[1]
  }).filter(Boolean)
  if (paths.length) {
    const { error: storageError } = await db.storage.from('property-images').remove(paths)
    if (storageError) console.warn('Property removed; some Storage images could not be cleaned up:', storageError.message)
  }
}


export async function updateProperty(id, values) {
  const db = requireSupabase()
  const { data: current, error: currentError } = await db.from('properties').select('image_urls').eq('id', id).maybeSingle()
  if (currentError) throw currentError
  const payload = {
    title: values.title, description: values.description, location: values.location,
    monthly_rent: Number(values.rent), deposit: Number(values.deposit || 0),
    property_type: values.propertyType, bedrooms: Number(values.bedrooms || 0),
    amenities: values.amenities || [], house_rules: values.houseRules || [],
    image_urls: values.imageUrls || [], updated_at: new Date().toISOString(),
  }
  const { data, error } = await db.from('properties').update(payload).eq('id', id).select().single()
  if (error) throw error
  const removedPaths = (current?.image_urls || []).filter((url) => !(values.imageUrls || []).includes(url)).map((url) => url.match(/storage\/v1\/object\/public\/property-images\/(.+)$/)?.[1]).filter(Boolean)
  if (removedPaths.length) {
    const { error: storageError } = await db.storage.from('property-images').remove(removedPaths)
    if (storageError) console.warn('Property updated, but removed images could not be cleaned up:', storageError.message)
  }
  return { ...data, rent: Number(data.monthly_rent), propertyType: data.property_type, imageTone: 'sage', isOwnerListing: true, amenities: data.amenities || [], houseRules: data.house_rules || [], imageUrls: data.image_urls || [] }
}

export async function getSavedItems(userId) {
  const db = requireSupabase()
  const { data, error } = await db.from('saved_items').select('item_type,item_id').eq('user_id', userId)
  if (error) throw error
  return data || []
}

export async function toggleSavedItem(userId, itemType, itemId, shouldSave) {
  const db = requireSupabase()
  if (shouldSave) {
    const { error } = await db.from('saved_items').upsert({ user_id: userId, item_type: itemType, item_id: itemId }, { onConflict: 'user_id,item_type,item_id' })
    if (error) throw error
  } else {
    const { error } = await db.from('saved_items').delete().eq('user_id', userId).eq('item_type', itemType).eq('item_id', itemId)
    if (error) throw error
  }
}

export async function savePreferences(userId, preferences) {
  const db = requireSupabase()
  const { data, error } = await db.from('flatmate_preferences').upsert({
    user_id: userId,
    budget: preferences.budget,
    location: preferences.location,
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
    preferences: { lifestyle: preferences.lifestyle || [] },
    location: preferences.location || '',
    budget: ({ 'under-9000': 9000, '9001-12000': 12000, 'over-12000': 15000 })[preferences.budget] || 0,
  }).eq('id', userId)
  if (profileError) throw profileError
  return data
}

export async function getPreferences(userId) {
  const db = requireSupabase()
  const { data, error } = await db.from('flatmate_preferences').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    budget: data.budget || 'any', location: data.location || '',
    occupationType: data.occupation_type || 'any', smoking: data.smoking || 'any',
    alcohol: data.alcohol || 'any', petPreference: data.pet_preference || 'any',
    sleepSchedule: data.sleep_schedule || 'any', quietHours: data.quiet_hours || 'any',
    cleanliness: data.cleanliness || 'any', lifestyle: data.lifestyle || [],
  }
}

export async function listFlatmates() {
  const db = requireSupabase()
  const { data, error } = await db.from('roomie_discoverable_profiles').select('id,full_name,avatar_url,bio,role,location,occupation,occupation_type,budget,preferences').in('role', [USER_ROLES.FLATMATE, USER_ROLES.FLAT_FINDER, USER_ROLES.FLAT_SEEKER])
  if (error) throw error
  return (data || []).map((row) => ({
    id: row.id, name: row.full_name || 'ROOMIE member', avatarUrl: row.avatar_url,
    bio: row.bio || '', location: row.location || '', occupation: row.occupation || 'Not specified',
    occupationGroup: (() => {
      const occupation = (row.occupation || '').toLowerCase()
      if (/design|artist|creative|ux|graphic/.test(occupation)) return 'design'
      if (/teacher|education|student|academic/.test(occupation)) return 'education'
      if (/nurse|doctor|medical|health/.test(occupation)) return 'healthcare'
      if (/developer|engineer|technology|software|it /.test(occupation)) return 'technology'
      return 'other'
    })(), occupationType: row.occupation_type || 'any',
    budget: Number(row.budget || 0), smoking: 'any', alcohol: 'any', petPreference: 'any',
    sleepSchedule: 'any', quietHours: 'any', cleanliness: 'any',
    lifestyle: row.preferences?.lifestyle || [], tone: 'sage', portraitStyle: 'short',
  }))
}

export async function uploadImage(file, userId, bucket, folder = 'uploads') {
  const db = requireSupabase()
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose an image file.')
  if (file.size > 8 * 1024 * 1024) throw new Error('Image must be smaller than 8 MB.')
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
  const path = `${userId}/${folder}/${crypto.randomUUID()}-${safeName}`
  const { error } = await db.storage.from(bucket).upload(path, file, { cacheControl: '3600', upsert: false })
  if (error) throw error
  const { data } = db.storage.from(bucket).getPublicUrl(path)
  return data.publicUrl
}
