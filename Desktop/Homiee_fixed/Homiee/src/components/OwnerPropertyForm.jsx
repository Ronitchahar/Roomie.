import { useEffect, useMemo, useState } from 'react'
import Button from './Button.jsx'
import Card from './Card.jsx'
import '../styles/OwnerPropertyForm.css'
import { uploadImage } from '../services/roomieApi.js'

const AMENITIES = ['Furnished', 'Wi-Fi', 'Laundry', 'Parking', 'Air conditioning', 'Balcony', 'Pet friendly']

const INITIAL_FORM = {
  title: '',
  location: '',
  rent: '',
  deposit: '',
  propertyType: 'Room',
  bedrooms: '1',
  description: '',
  amenities: [],
  pets: 'Discuss with owner',
  smoking: 'Not allowed',
  alcohol: 'Discuss with owner',
  quietHours: '',
}

function OwnerPropertyForm({ onCancel, onCreate, onUpdate, initialProperty, userId }) {
  const [form, setForm] = useState(() => initialProperty ? {
    ...INITIAL_FORM,
    title: initialProperty.title || '',
    location: initialProperty.location || '',
    rent: String(initialProperty.rent || ''),
    deposit: String(initialProperty.deposit || ''),
    propertyType: initialProperty.propertyType || 'Room',
    bedrooms: String(initialProperty.bedrooms ?? 1),
    description: initialProperty.description || '',
    amenities: initialProperty.amenities || [],
  } : INITIAL_FORM)
  const [error, setError] = useState('')
  const [images, setImages] = useState([])
  const [existingImages, setExistingImages] = useState(initialProperty?.imageUrls || [])
  const [uploading, setUploading] = useState(false)

  const previewUrls = useMemo(() => images.map((file) => URL.createObjectURL(file)), [images])
  useEffect(() => () => previewUrls.forEach((url) => URL.revokeObjectURL(url)), [previewUrls])

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function toggleAmenity(amenity) {
    update(
      'amenities',
      form.amenities.includes(amenity)
        ? form.amenities.filter((item) => item !== amenity)
        : [...form.amenities, amenity],
    )
  }

  async function submit(event) {
    event.preventDefault()
    const rent = Number(form.rent)
    const deposit = form.deposit === '' ? 0 : Number(form.deposit)

    if (!form.title.trim() || !form.location.trim() || !form.description.trim()) {
      setError('Add a title, location, and short description.')
      return
    }
    if (!Number.isFinite(rent) || rent <= 0 || !Number.isFinite(deposit) || deposit < 0) {
      setError('Enter a valid rent and a non-negative deposit.')
      return
    }

    setUploading(true)
    try {
      const imageUrls = []
      for (const file of images) imageUrls.push(await uploadImage(file, userId, 'property-images', 'properties'))
      const propertyValues = {
      imageUrls: [...existingImages, ...imageUrls],
      title: form.title.trim(),
      location: form.location.trim(),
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
        form.quietHours.trim() ? `Quiet hours: ${form.quietHours.trim()}` : '',
      ].filter(Boolean),
      imageTone: 'sage',
      }
      if (initialProperty && onUpdate) await onUpdate(initialProperty.id, propertyValues)
      else await onCreate(propertyValues)
      setForm(INITIAL_FORM)
      setImages([])
      setExistingImages([])
      setError('')
    } catch (uploadError) {
      setError(uploadError.message || 'Could not save property. Check your Supabase setup.')
    } finally {
      setUploading(false)
    }
  }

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

      <div className="owner-property-form__grid">
        <label className="owner-property-form__field">
          <span>Monthly rent (₹)</span>
          <input type="number" min="1" step="1" value={form.rent} onChange={(event) => update('rent', event.target.value)} placeholder="12000" required />
        </label>
        <label className="owner-property-form__field">
          <span>Deposit (₹)</span>
          <input type="number" min="0" step="1" value={form.deposit} onChange={(event) => update('deposit', event.target.value)} placeholder="Optional" />
        </label>
      </div>

      <div className="owner-property-form__grid">
        <label className="owner-property-form__field">
          <span>Property type</span>
          <select value={form.propertyType} onChange={(event) => update('propertyType', event.target.value)}>
            <option>Room</option><option>Apartment</option><option>Studio</option><option>House</option>
          </select>
        </label>
        <label className="owner-property-form__field">
          <span>Bedrooms</span>
          <select value={form.bedrooms} onChange={(event) => update('bedrooms', event.target.value)}>
            <option value="0">Studio</option><option value="1">1</option><option value="2">2</option><option value="3">3+</option>
          </select>
        </label>
      </div>

      <label className="owner-property-form__field">
        <span>Property photos (up to 8 MB each)</span>
        <input type="file" accept="image/*" multiple onChange={(event) => setImages(Array.from(event.target.files || []).slice(0, 8))} />
        {images.length > 0 && <><small>{images.length} new image(s) selected</small><div className="property-image-previews">{previewUrls.map((url) => <div key={url}><img src={url} alt="Selected property preview" /></div>)}</div></>}
        {existingImages.length > 0 && <div className="property-image-previews">{existingImages.map((url) => <div key={url}><img src={url} alt="Current property" /><button type="button" onClick={() => setExistingImages((current) => current.filter((item) => item !== url))} aria-label="Remove current property image">×</button></div>)}</div>}
      </label>

      <label className="owner-property-form__field">
        <span>Description</span>
        <textarea value={form.description} onChange={(event) => update('description', event.target.value)} placeholder="Describe the space, nearby places, and what's included." maxLength={500} rows={4} required />
      </label>

      <fieldset className="owner-property-form__amenities">
        <legend>Amenities</legend>
        <div>
          {AMENITIES.map((amenity) => (
            <label key={amenity}>
              <input type="checkbox" checked={form.amenities.includes(amenity)} onChange={() => toggleAmenity(amenity)} />
              <span>{amenity}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="owner-property-form__rules">
        <p className="role-home__eyebrow">HOUSE RULES & PREFERENCES</p>
        <div className="owner-property-form__grid">
          <label className="owner-property-form__field"><span>Pets</span><select value={form.pets} onChange={(event) => update('pets', event.target.value)}><option>Allowed</option><option>Not allowed</option><option>Discuss with owner</option></select></label>
          <label className="owner-property-form__field"><span>Smoking</span><select value={form.smoking} onChange={(event) => update('smoking', event.target.value)}><option>Not allowed</option><option>Allowed outdoors</option><option>Allowed</option></select></label>
          <label className="owner-property-form__field"><span>Alcohol</span><select value={form.alcohol} onChange={(event) => update('alcohol', event.target.value)}><option>Discuss with owner</option><option>Not allowed</option><option>Allowed</option></select></label>
          <label className="owner-property-form__field"><span>Quiet hours</span><input value={form.quietHours} onChange={(event) => update('quietHours', event.target.value)} placeholder="e.g. 10 PM–7 AM" maxLength={40} /></label>
        </div>
      </div>

      {error && <p className="owner-property-form__error" role="alert">{error}</p>}
      <div className="owner-property-form__actions">
        <Button type='submit' disabled={uploading}>{uploading ? 'Uploading and saving…' : 'Publish property'}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </Card>
  )
}

export default OwnerPropertyForm
