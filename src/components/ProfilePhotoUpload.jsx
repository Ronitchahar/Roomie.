import { useEffect, useMemo, useRef } from 'react'
import ProfilePhotoPreview from './ProfilePhotoPreview.jsx'

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const MAX_IMAGE_SIZE = 8 * 1024 * 1024

export default function ProfilePhotoUpload({
  profile,
  file,
  disabled = false,
  onChange,
  onRemove,
  onValidationError,
  children,
}) {
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])
  const fileInputRef = useRef(null)
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function chooseFile(event) {
    const selectedFile = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!selectedFile) return
    if (!ACCEPTED_IMAGE_TYPES.includes(selectedFile.type)) {
      onValidationError('Choose a JPG, PNG, WebP or AVIF profile photo.')
      return
    }
    if (selectedFile.size > MAX_IMAGE_SIZE) {
      onValidationError('Profile photos must be 8 MB or smaller.')
      return
    }
    onValidationError('')
    onChange(selectedFile)
  }

  const imageUrl = previewUrl || profile.avatar_url
  const initial = profile.full_name?.trim().charAt(0)?.toUpperCase() || 'R'

  return (
    <div className="profile-photo-upload">
      <ProfilePhotoPreview
        src={imageUrl}
        name={profile.full_name || 'Your'}
        fallback={initial}
        className="profile-page__avatar profile-page__avatar--large"
        buttonId="profile-photo-trigger"
        actionLabel={file || profile.avatar_url ? 'Change profile photo' : 'Add profile photo'}
        disabled={disabled}
        onActivate={() => fileInputRef.current?.click()}
      />
      <div className="profile-photo-upload__details">
        {children}
        <div className="profile-photo-upload__actions">
          <input
            ref={fileInputRef}
            id="profile-photo"
            className="profile-photo-upload__input"
            accept={ACCEPTED_IMAGE_TYPES.join(',')}
            disabled={disabled}
            onChange={chooseFile}
            type="file"
          />
          {(file || profile.avatar_url) && (
            <button type="button" disabled={disabled} onClick={onRemove}>Remove photo</button>
          )}
          {file && <span className="profile-photo-upload__filename">{file.name}</span>}
        </div>
      </div>
    </div>
  )
}
