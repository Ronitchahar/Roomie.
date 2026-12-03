import { useEffect, useMemo, useRef, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Geolocation } from '@capacitor/geolocation'
import Button from './Button.jsx'
import Card from './Card.jsx'
import { Chip } from './ui/index.js'
import RoomieSelect from './RoomieSelect.jsx'
import '../styles/OwnerPropertyForm.css'
import { removeOwnedImages, uploadImage } from '../services/roomieApi.js'
import { openAndroidAppSettings, openAndroidLocationSettings } from '../services/roomieDeviceActions.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'
import { getValidCoordinates, parseCoordinate } from '../utils/mapsDirections.js'

const AMENITIES = ['Furnished', 'Wi-Fi', 'Laundry', 'Parking', 'Air conditioning', 'Balcony', 'Pet friendly']
const MAX_PROPERTY_IMAGES = 8
const PROPERTY_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']

const INITIAL_FORM = {
  title: '',
  location: '',
  latitude: '',
  longitude: '',
  rent: '',
  deposit: '',
  propertyType: 'Room',
  bedrooms: '1',
  description: '',
  amenities: [],
  pets: 'Discuss with owner',
  smoking: 'Not allowed',
  alcohol: 'Discuss with owner',
  quietHoursFrom: '',
  quietHoursTo: '',
}

function formatTimeLabel(value) {
  if (!value) return ''
  const [hourText, minuteText = '00'] = value.split(':')
  const hour = Number(hourText)
  const minute = Number(minuteText)
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return ''
  const period = hour >= 12 ? 'PM' : 'AM'
  const displayHour = hour % 12 || 12
  return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`
}

function parseTimeValue(value) {
  const match = String(value).trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(AM|PM)?$/i)
  if (!match) return ''
  let hour = Number(match[1])
  const minute = Number(match[2] || '0')
  const period = match[3]?.toUpperCase()
  if (period) {
    if (hour < 1 || hour > 12) return ''
    if (period === 'PM' && hour !== 12) hour += 12
    if (period === 'AM' && hour === 12) hour = 0
  } else if (hour > 23) {
    return ''
  }
  if (minute > 59) return ''
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function parseWholeAmount(value, { allowEmpty = false } = {}) {
  const text = String(value ?? '').trim()
  if (!text && allowEmpty) return 0
  if (!/^\d+$/.test(text)) return null
  const amount = Number(text)
  return Number.isSafeInteger(amount) ? amount : null
}

function parseCoordinateInput(value, minimum, maximum) {
  const text = String(value ?? '').trim()
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null
  return parseCoordinate(text, minimum, maximum)
}

function getInitialQuietHours(initialProperty) {
  const rule = (initialProperty?.houseRules || []).find((item) => /^Quiet hours:\s*/i.test(String(item)))
  if (!rule) return { quietHoursFrom: '', quietHoursTo: '' }
  const times = String(rule).replace(/^Quiet hours:\s*/i, '').split(/\s*[–—-]\s*/)
  return {
    quietHoursFrom: parseTimeValue(times[0]),
    quietHoursTo: parseTimeValue(times[1]),
  }
}

function classifyLocationError(error) {
  const code = String(error?.code ?? '')
  const message = String(error?.message || '').toLowerCase()

  if (
    code === 'OS-PLUG-GLOC-0007'
    || code === 'OS-PLUG-GLOC-0009'
    || code === 'OS-PLUG-GLOC-0017'
    || /location services are not enabled|location services.*disabled|gps.*disabled|network and location turned off/.test(message)
  ) {
    return {
      recovery: 'location_settings',
      message: 'Device location (GPS) is turned off. Turn on Location Services and try again.',
    }
  }
  if (code === 'OS-PLUG-GLOC-0010' || code === '3' || /timed out|timeout|could not obtain location in time/.test(message)) {
    return {
      recovery: null,
      message: 'Location took too long to find. Move near a window or open area and try again.',
    }
  }
  if (code === 'OS-PLUG-GLOC-0003' || code === '1' || /permission.*denied|user denied/.test(message)) {
    return {
      recovery: 'app_settings',
      message: 'Location permission was denied. Allow ROOMIE location access in Android Settings, then retry.',
    }
  }
  if (/invalid coordinates/.test(message)) {
    return {
      recovery: null,
      message: 'Your device returned invalid coordinates. Try capturing your location again.',
    }
  }
  if (
    code === 'OS-PLUG-GLOC-0002'
    || code === 'OS-PLUG-GLOC-0014'
    || code === 'OS-PLUG-GLOC-0015'
    || code === 'OS-PLUG-GLOC-0016'
    || code === '2'
    || /unavailable|could not obtain location|location settings error|play services/.test(message)
  ) {
    return {
      recovery: 'location_settings',
      message: 'Your location is unavailable right now. Check device location settings and try again.',
    }
  }
  return {
    recovery: null,
    message: 'Could not get your location. Check device location settings and try again.',
  }
}

function OwnerPropertyForm({ onCancel, onCreate, onUpdate, onDelete, onSaved, onUploadingChange, initialProperty, userId }) {
  const initialCoordinates = getValidCoordinates(initialProperty)
  const [form, setForm] = useState(() => initialProperty ? {
    ...INITIAL_FORM,
    ...getInitialQuietHours(initialProperty),
    title: initialProperty.title || '',
    location: initialProperty.location || '',
    latitude: initialCoordinates ? String(initialCoordinates.lat) : '',
    longitude: initialCoordinates ? String(initialCoordinates.lng) : '',
    rent: String(initialProperty.rent || ''),
    deposit: String(initialProperty.deposit || ''),
    propertyType: initialProperty.propertyType || 'Room',
    bedrooms: String(initialProperty.bedrooms ?? 1),
    description: initialProperty.description || '',
    amenities: initialProperty.amenities || [],
  } : INITIAL_FORM)
  const [error, setError] = useState('')
  const [gallery, setGallery] = useState(() => (initialProperty?.imageUrls || []).map((url, index) => ({
    id: `existing-${index}`,
    url,
    file: null,
  })))
  const [uploading, setUploading] = useState(false)
  const [capturingLocation, setCapturingLocation] = useState(false)
  const [locationMessage, setLocationMessage] = useState('')
  const [locationError, setLocationError] = useState('')
  const [locationRecovery, setLocationRecovery] = useState(null)
  const [pendingLocation, setPendingLocation] = useState(null)
  const [uploadStatus, setUploadStatus] = useState({ current: 0, total: 0 })
  const settingsReturnAction = useRef(null)

  const previewItems = useMemo(() => gallery.map((item) => ({
    ...item,
    previewUrl: item.file ? URL.createObjectURL(item.file) : item.url,
  })), [gallery])
  useEffect(() => () => previewItems.forEach((item) => {
    if (item.file) URL.revokeObjectURL(item.previewUrl)
  }), [previewItems])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined
    let active = true
    let appStateListener

    CapacitorApp.addListener('appStateChange', async ({ isActive }) => {
      if (!isActive || !settingsReturnAction.current) return
      const pendingReturnAction = settingsReturnAction.current
      settingsReturnAction.current = null

      try {
        const permission = await Geolocation.checkPermissions()
        if (!active) return
        const granted = permission.location === 'granted' || permission.coarseLocation === 'granted'
        if (granted) {
          setLocationError('')
          setLocationRecovery(null)
          setLocationMessage('Location access is enabled. Tap Use Current Location to capture coordinates.')
        } else if (permission.location === 'denied' && permission.coarseLocation === 'denied') {
          setLocationRecovery('app_settings')
          setLocationError('Location permission is permanently denied. Allow ROOMIE location access in Android App Settings, then retry.')
        } else {
          setLocationRecovery('app_settings')
          setLocationError('Location permission is still denied. Allow ROOMIE location access in Android Settings, then retry.')
        }
      } catch (error) {
        if (!active) return
        logDevError('property location permission refresh', error)
        const classified = classifyLocationError(error)
        setLocationRecovery(classified.recovery || pendingReturnAction)
        setLocationError(classified.message)
      }
    }).then((listener) => {
      if (active) appStateListener = listener
      else void listener.remove()
    }).catch((error) => {
      if (!active) return
      logDevError('property location app-state listener', error)
    })

    return () => {
      active = false
      if (appStateListener) void appStateListener.remove()
    }
  }, [])

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function openSettingsForRecovery() {
    if (locationRecovery === 'location_settings') {
      settingsReturnAction.current = 'location_settings'
      try {
        await openAndroidLocationSettings()
      } catch (settingsError) {
        settingsReturnAction.current = null
        logDevError('open Android location settings', settingsError)
      }
      return
    }

    settingsReturnAction.current = 'app_settings'
    try {
      await openAndroidAppSettings()
    } catch (settingsError) {
      settingsReturnAction.current = null
      logDevError('open Android app settings', settingsError)
    }
  }

  async function captureCurrentLocation() {
    if (capturingLocation || uploading) return

    setCapturingLocation(true)
    setLocationMessage('')
    setLocationError('')
    setLocationRecovery(null)
    settingsReturnAction.current = null

    try {
      let useHighAccuracy = true
      if (Capacitor.isNativePlatform()) {
        let permission = await Geolocation.checkPermissions()
        if (permission.location !== 'granted') {
          if (permission.location === 'denied' && permission.coarseLocation === 'denied') {
            settingsReturnAction.current = 'app_settings'
            setLocationRecovery('app_settings')
            setLocationError('Location permission was permanently denied. Open Android App Settings to allow ROOMIE location access, then retry.')
            return
          }
          permission = await Geolocation.requestPermissions({
            permissions: ['location'],
          })
        }

        const hasFine = permission.location === 'granted'
        const hasCoarse = permission.coarseLocation === 'granted'
        if (!hasFine && !hasCoarse) {
          const isPermanent = permission.location === 'denied' && permission.coarseLocation === 'denied'
          settingsReturnAction.current = 'app_settings'
          setLocationRecovery('app_settings')
          setLocationError(
            isPermanent
              ? 'Location permission was permanently denied. Open Android App Settings to allow ROOMIE location access, then retry.'
              : 'Location permission was denied. Allow ROOMIE location access to capture property coordinates.',
          )
          return
        }
        useHighAccuracy = hasFine
      }

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: useHighAccuracy,
        timeout: 20000,
        maximumAge: 0,
      })
      const latitude = parseCoordinate(position?.coords?.latitude, -90, 90)
      const longitude = parseCoordinate(position?.coords?.longitude, -180, 180)
      const accuracy = position?.coords?.accuracy
      if (latitude === null || longitude === null) {
        throw new Error('The device returned invalid coordinates.')
      }

      setPendingLocation({ latitude, longitude, accuracy, isApproximate: !useHighAccuracy })
      setLocationMessage(
        `${useHighAccuracy ? 'Location captured' : 'Approximate location captured'} as a suggestion: ${latitude}, ${longitude}${Number.isFinite(accuracy) ? ` (±${Math.round(accuracy)} m)` : ''}.`,
      )
    } catch (error) {
      logDevError('property location capture', error)
      const classified = classifyLocationError(error)
      setLocationError(classified.message)
      setLocationRecovery(classified.recovery)
      if (classified.recovery) {
        settingsReturnAction.current = classified.recovery
      }
    } finally {
      setCapturingLocation(false)
    }
  }

  function confirmCapturedLocation() {
    if (!pendingLocation) return
    const { latitude, longitude, accuracy } = pendingLocation
    setForm((current) => ({ ...current, latitude: String(latitude), longitude: String(longitude) }))
    setLocationError('')
    setLocationRecovery(null)
    setLocationMessage(
      `Confirmed property coordinates: ${latitude}, ${longitude}${Number.isFinite(accuracy) ? ` (±${Math.round(accuracy)} m)` : ''}.`,
    )
    setPendingLocation(null)
  }

  function discardCapturedLocation() {
    setPendingLocation(null)
    const saved = getValidCoordinates(form)
    setLocationMessage(saved
      ? `Saved coordinates: ${saved.lat}, ${saved.lng}.`
      : 'Captured location discarded. Coordinates are optional.')
  }

  function toggleAmenity(amenity) {
    update(
      'amenities',
      form.amenities.includes(amenity)
        ? form.amenities.filter((item) => item !== amenity)
        : [...form.amenities, amenity],
    )
  }

  function addImages(fileList) {
    const selectedFiles = Array.from(fileList || [])
    if (gallery.length + selectedFiles.length > MAX_PROPERTY_IMAGES) {
      setError(`A listing can have up to ${MAX_PROPERTY_IMAGES} photos.`)
      return
    }
    const invalidType = selectedFiles.find((file) => !PROPERTY_IMAGE_TYPES.includes(file.type))
    if (invalidType) {
      setError('Choose JPG, PNG, WebP or AVIF property photos.')
      return
    }
    const oversized = selectedFiles.find((file) => file.size > 8 * 1024 * 1024)
    if (oversized) {
      setError(`${oversized.name} is larger than 8 MB.`)
      return
    }
    setGallery((current) => [...current, ...selectedFiles.map((file) => ({
      id: crypto.randomUUID(),
      file,
      url: '',
    }))])
    setError('')
  }

  function moveImage(index, destination) {
    setGallery((current) => {
      if (destination < 0 || destination >= current.length) return current
      const reordered = [...current]
      const [moved] = reordered.splice(index, 1)
      reordered.splice(destination, 0, moved)
      return reordered
    })
  }

  async function submit(event) {
    event.preventDefault()
    if (pendingLocation) {
      setError('Confirm or discard the captured location before saving.')
      return
    }
    const rent = parseWholeAmount(form.rent)
    const deposit = parseWholeAmount(form.deposit, { allowEmpty: true })

    if (!form.title.trim() || !form.location.trim() || !form.description.trim()) {
      setError('Add a title, location, and short description.')
      return
    }
    if (rent === null || rent <= 0 || deposit === null) {
      setError('Enter a whole-rupee rent greater than zero and a non-negative whole-rupee deposit.')
      return
    }
    if (Boolean(form.quietHoursFrom) !== Boolean(form.quietHoursTo)) {
      setError('Select both quiet-hours start and end times.')
      return
    }

    const latInput = String(form.latitude ?? '').trim()
    const lngInput = String(form.longitude ?? '').trim()
    if ((latInput === '') !== (lngInput === '')) {
      setError('Enter both latitude and longitude, or leave both blank.')
      return
    }
    let parsedLatitude = null
    let parsedLongitude = null
    if (latInput !== '' && lngInput !== '') {
      parsedLatitude = parseCoordinateInput(latInput, -90, 90)
      if (parsedLatitude === null) {
        setError('Latitude must be a valid number between -90 and 90.')
        return
      }
      parsedLongitude = parseCoordinateInput(lngInput, -180, 180)
      if (parsedLongitude === null) {
        setError('Longitude must be a valid number between -180 and 180.')
        return
      }
    }

    setUploading(true)
    onUploadingChange?.(true)
    setError('')
    const propertyId = initialProperty?.id || crypto.randomUUID()
    const uploadedUrls = []
    let createdProperty = null
    try {
      const propertyValues = {
        id: propertyId,
        title: form.title.trim(),
        location: form.location.trim(),
        latitude: parsedLatitude,
        longitude: parsedLongitude,
        rent,
        deposit,
        propertyType: form.propertyType,
        bedrooms: Number(form.bedrooms),
        description: form.description.trim(),
        amenities: form.amenities,
        houseRules: [
          `Pets: ${form.pets}`,
          `Smoking: ${form.smoking}`,
          `Alcohol: ${form.alcohol}`,
          form.quietHoursFrom && form.quietHoursTo
            ? `Quiet hours: ${formatTimeLabel(form.quietHoursFrom)} – ${formatTimeLabel(form.quietHoursTo)}`
            : '',
        ].filter(Boolean),
        imageTone: 'sage',
      }

      if (!initialProperty) {
        createdProperty = await onCreate({ ...propertyValues, imageUrls: [] })
      }

      const imageUrls = []
      const filesToUpload = gallery.filter((item) => item.file).length
      let uploadedCount = 0
      for (const item of gallery) {
        if (item.file) {
          setUploadStatus({ current: uploadedCount, total: filesToUpload })
          const imageUrl = await uploadImage(item.file, userId, 'property-images', `properties/${propertyId}`)
          uploadedUrls.push(imageUrl)
          imageUrls.push(imageUrl)
          uploadedCount += 1
          setUploadStatus({ current: uploadedCount, total: filesToUpload })
        } else {
          imageUrls.push(item.url)
        }
      }

      if (initialProperty && onUpdate) await onUpdate(propertyId, { ...propertyValues, imageUrls })
      else if (createdProperty && imageUrls.length) await onUpdate(createdProperty.id, { ...propertyValues, imageUrls })
      setForm(INITIAL_FORM)
      setGallery([])
      setPendingLocation(null)
      setLocationMessage('')
      setLocationError('')
      setLocationRecovery(null)
      setError('')
      onSaved?.()
    } catch (uploadError) {
      logDevError('property save/upload', uploadError)
      const failureMessages = [getUserFacingError(uploadError, 'Could not save the property. Please try again.')]
      if (uploadedUrls.length) {
        try {
          await removeOwnedImages(uploadedUrls, userId, 'property-images')
        } catch (cleanupError) {
          logDevError('incomplete property uploads cleanup', cleanupError)
        }
      }
      if (createdProperty && onDelete) {
        try {
          await onDelete(createdProperty.id)
        } catch (cleanupError) {
          logDevError('incomplete property record cleanup', cleanupError)
        }
      }
      setError(failureMessages.join(' '))
    } finally {
      setUploading(false)
      onUploadingChange?.(false)
      setUploadStatus({ current: 0, total: 0 })
    }
  }

  const validatedCoordinates = getValidCoordinates(form)
  const hasValidCoordinates = validatedCoordinates !== null

  return (
    <Card as="form" className="owner-property-form" onSubmit={submit}>
      <div className="owner-property-form__heading">
        <p className="role-home__eyebrow">ROOMIE PROPERTY</p>
        <h2>{initialProperty ? 'Edit property' : 'Add your property'}</h2>
        <p>Your property and photos will be saved to your ROOMIE account.</p>
      </div>

      <label className="owner-property-form__field">
        <span>Property title</span>
        <input value={form.title} onChange={(event) => update('title', event.target.value)} placeholder="e.g. Bright room near campus" maxLength={70} required />
      </label>
      <label className="owner-property-form__field">
        <span>Location</span>
        <input value={form.location} onChange={(event) => update('location', event.target.value)} placeholder="Area, city" maxLength={100} required />
      </label>
      <div className="owner-property-form__location-capture">
        <div className="owner-property-form__location-actions">
          <Button
            disabled={uploading || capturingLocation}
            onClick={() => void captureCurrentLocation()}
            type="button"
            variant="secondary"
          >
            {capturingLocation
              ? 'Getting location…'
              : hasValidCoordinates
                ? 'Use Current Location (Refresh)'
                : 'Use Current Location'}
          </Button>
        </div>
        <div className="owner-property-form__grid owner-property-form__coords-inputs">
          <label className="owner-property-form__field">
            <span>Latitude (optional)</span>
            <input
              type="text"
              inputMode="decimal"
              value={form.latitude}
              onChange={(event) => update('latitude', event.target.value)}
              placeholder="e.g. 12.9716"
            />
          </label>
          <label className="owner-property-form__field">
            <span>Longitude (optional)</span>
            <input
              type="text"
              inputMode="decimal"
              value={form.longitude}
              onChange={(event) => update('longitude', event.target.value)}
              placeholder="e.g. 77.5946"
            />
          </label>
        </div>
        <p aria-live="polite" className="owner-property-form__location-status" role="status">
          {locationMessage || (hasValidCoordinates
            ? `Saved coordinates: ${validatedCoordinates.lat}, ${validatedCoordinates.lng}.`
            : 'Coordinates are optional. Leave blank or tap Use Current Location when at the property.')}
        </p>
        {pendingLocation && (
          <div className="owner-property-form__location-confirmation">
            <p>
              Captured suggestion: {pendingLocation.latitude}, {pendingLocation.longitude}.
              Confirm that this is the actual property location before saving.
            </p>
            <div>
              <Button onClick={confirmCapturedLocation} type="button">Confirm property location</Button>
              <Button onClick={discardCapturedLocation} type="button" variant="secondary">Discard</Button>
            </div>
          </div>
        )}
        {locationError && (
          <div className="owner-property-form__location-error" role="alert">
            <p className="owner-property-form__error">{locationError}</p>
            {Capacitor.isNativePlatform() && locationRecovery && (
              <Button
                onClick={() => void openSettingsForRecovery()}
                size="sm"
                type="button"
                variant="secondary"
              >
                {locationRecovery === 'location_settings' ? 'Open Location Settings' : 'Open App Settings'}
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="owner-property-form__grid">
        <label className="owner-property-form__field">
          <span>Monthly rent (₹)</span>
          <input type="text" inputMode="numeric" value={form.rent} onChange={(event) => update('rent', event.target.value)} placeholder="12000" required />
        </label>
        <label className="owner-property-form__field">
          <span>Deposit (₹)</span>
          <input type="text" inputMode="numeric" value={form.deposit} onChange={(event) => update('deposit', event.target.value)} placeholder="Optional" />
        </label>
      </div>

      <div className="owner-property-form__grid">
        <label className="owner-property-form__field">
          <span>Property type</span>
          <RoomieSelect
            value={form.propertyType}
            onChange={(value) => update('propertyType', value)}
            options={['Room', 'Apartment', 'Studio', 'House'].map((value) => ({ value, label: value }))}
          />
        </label>
        <label className="owner-property-form__field">
          <span>Bedrooms</span>
          <RoomieSelect
            value={form.bedrooms}
            onChange={(value) => update('bedrooms', value)}
            options={[
              { value: '0', label: 'Studio' },
              { value: '1', label: '1' },
              { value: '2', label: '2' },
              { value: '3', label: '3+' },
            ]}
          />
        </label>
      </div>

      <div className="owner-property-form__field owner-property-form__gallery">
        <label htmlFor="property-photos">Property photos</label>
        <input
          accept="image/jpeg,image/png,image/webp,image/avif"
          disabled={uploading || gallery.length >= MAX_PROPERTY_IMAGES}
          id="property-photos"
          multiple
          onChange={(event) => {
            addImages(event.currentTarget.files)
            event.currentTarget.value = ''
          }}
          type="file"
        />
        <small aria-live="polite">{gallery.length} of {MAX_PROPERTY_IMAGES} photos · up to 8 MB each</small>
        {previewItems.length > 0 && (
          <div className="property-image-gallery">
            {previewItems.map((item, index) => (
              <article className="property-image-gallery__item" key={item.id}>
                <img src={item.previewUrl} alt={`${form.title || 'Property'} photo ${index + 1}`} />
                {index === 0 && <span className="property-image-gallery__cover">Cover</span>}
                <div className="property-image-gallery__actions">
                  {index > 0 && <button type="button" disabled={uploading} onClick={() => moveImage(index, 0)}>Make cover</button>}
                  {index > 0 && <button type="button" disabled={uploading} aria-label={`Move photo ${index + 1} earlier`} onClick={() => moveImage(index, index - 1)}>↑</button>}
                  {index < previewItems.length - 1 && <button type="button" disabled={uploading} aria-label={`Move photo ${index + 1} later`} onClick={() => moveImage(index, index + 1)}>↓</button>}
                  <button type="button" disabled={uploading} aria-label={`Remove photo ${index + 1}`} onClick={() => setGallery((current) => current.filter((image) => image.id !== item.id))}>×</button>
                </div>
              </article>
            ))}
          </div>
        )}
        {uploading && uploadStatus.total > 0 && (
          <div className="owner-property-form__upload-progress" role="status" aria-live="polite">
            <span>Uploading photo {Math.min(uploadStatus.current + 1, uploadStatus.total)} of {uploadStatus.total}</span>
            <progress max={uploadStatus.total} value={uploadStatus.current} />
          </div>
        )}
      </div>

      <label className="owner-property-form__field">
        <span>Description</span>
        <textarea value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Describe the space, nearby places, and what's included." maxLength={500} rows={4} required />
      </label>

      <fieldset className="owner-property-form__amenities">
        <legend>Amenities</legend>
        <div>
          {AMENITIES.map((amenity) => (
            <Chip
              key={amenity}
              onClick={() => toggleAmenity(amenity)}
              selected={form.amenities.includes(amenity)}
            >
              {amenity}
            </Chip>
          ))}
        </div>
      </fieldset>

      <div className="owner-property-form__rules">
        <p className="role-home__eyebrow">HOUSE RULES & PREFERENCES</p>
        <div className="owner-property-form__grid">
          <label className="owner-property-form__field"><span>Pets</span><RoomieSelect value={form.pets} onChange={(value) => update('pets', value)} options={['Allowed', 'Not allowed', 'Discuss with owner'].map((value) => ({ value, label: value }))} /></label>
          <label className="owner-property-form__field"><span>Smoking</span><RoomieSelect value={form.smoking} onChange={(value) => update('smoking', value)} options={['Not allowed', 'Allowed outdoors', 'Allowed'].map((value) => ({ value, label: value }))} /></label>
          <label className="owner-property-form__field"><span>Alcohol</span><RoomieSelect value={form.alcohol} onChange={(value) => update('alcohol', value)} options={['Discuss with owner', 'Not allowed', 'Allowed'].map((value) => ({ value, label: value }))} /></label>
          <fieldset className="owner-property-form__quiet-hours">
            <legend>Quiet hours (optional)</legend>
            <div>
              <label className="owner-property-form__field">
                <span>From</span>
                <input type="time" value={form.quietHoursFrom} onChange={(event) => update('quietHoursFrom', event.target.value)} />
              </label>
              <label className="owner-property-form__field">
                <span>To</span>
                <input type="time" value={form.quietHoursTo} onChange={(event) => update('quietHoursTo', event.target.value)} />
              </label>
            </div>
          </fieldset>
        </div>
      </div>

      {error && <p className="owner-property-form__error" role="alert">{error}</p>}
      <div className="owner-property-form__actions">
        <Button type='submit' disabled={uploading || Boolean(pendingLocation)}>{uploading ? 'Uploading and saving…' : initialProperty ? 'Save changes' : 'Publish property'}</Button>
        <Button type="button" variant="secondary" disabled={uploading} onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  )
}

export default OwnerPropertyForm
