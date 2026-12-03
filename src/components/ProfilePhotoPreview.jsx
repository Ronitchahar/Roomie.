import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { registerBackHandler } from '../utils/backNavigation.js'
import '../styles/ProfilePhotoPreview.css'

export default function ProfilePhotoPreview({
  src,
  name = 'ROOMIE member',
  fallback = 'R',
  className = '',
  onOpenProfile,
  onActivate,
  actionLabel,
  buttonId,
  disabled = false,
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const triggerRef = useRef(null)
  const closeTimerRef = useRef(null)

  const closePreview = useCallback((afterClose) => {
    if (!isOpen || isClosing) return
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      setIsOpen(false)
      setIsClosing(false)
      if (afterClose) afterClose()
      else window.requestAnimationFrame(() => triggerRef.current?.focus())
    }, 160)
  }, [isClosing, isOpen])

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
  }, [])

  useEffect(() => {
    if (!isOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closePreview()
    }
    document.addEventListener('keydown', closeOnEscape)
    const unregisterBackHandler = registerBackHandler(() => {
      closePreview()
      return true
    })
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', closeOnEscape)
      unregisterBackHandler()
    }
  }, [closePreview, isOpen])

  return (
    <>
      <button
        ref={triggerRef}
        id={buttonId}
        className={`profile-photo-preview-trigger ${className}`.trim()}
        type="button"
        aria-label={actionLabel || `Preview ${name}'s profile photo`}
        disabled={disabled}
        onClick={() => {
          if (onActivate) {
            onActivate()
            return
          }
          setIsClosing(false)
          setIsOpen(true)
        }}
      >
        {src
          ? <img src={src} alt="" />
          : <span aria-hidden="true">{fallback || 'R'}</span>}
        {onActivate && (
          <span className="profile-photo-preview-trigger__edit" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 4h-4l-2 3H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2-3Z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
          </span>
        )}
      </button>
      {isOpen && createPortal(
        <div
          className={`profile-photo-preview${isClosing ? ' is-closing' : ''}`}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) closePreview()
          }}
        >
          <section className="profile-photo-preview__dialog" role="dialog" aria-modal="true" aria-label={`${name}'s profile photo`}>
            <button className="profile-photo-preview__close" type="button" onClick={() => closePreview()} aria-label="Close photo preview">×</button>
            <div className="profile-photo-preview__image">
              {src
                ? <img src={src} alt={`${name}'s profile`} />
                : <span aria-hidden="true">{fallback || 'R'}</span>}
            </div>
            <p>{name}</p>
            {onOpenProfile && (
              <button
                className="profile-photo-preview__profile-link"
                type="button"
                onClick={() => closePreview(onOpenProfile)}
              >
                Open profile
              </button>
            )}
          </section>
        </div>,
        document.body,
      )}
    </>
  )
}
