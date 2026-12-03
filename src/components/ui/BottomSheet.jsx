import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'

function BottomSheet({
  open,
  onClose,
  title,
  eyebrow,
  description,
  footer = null,
  registerBackHandler,
  closeOnBackdrop = true,
  maxWidth = '540px',
  className = '',
  children,
}) {
  const titleId = useId()

  useEffect(() => {
    if (!open || typeof document === 'undefined') return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const unregisterBack = typeof registerBackHandler === 'function'
      ? registerBackHandler(() => {
          onClose?.()
          return true
        })
      : null

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      if (typeof unregisterBack === 'function') unregisterBack()
    }
  }, [open, onClose, registerBackHandler])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className="ui-sheet-backdrop"
      onPointerDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose?.()
        }
      }}
    >
      <section
        aria-labelledby={title ? titleId : undefined}
        aria-modal="true"
        className={['ui-sheet', className].filter(Boolean).join(' ')}
        role="dialog"
        style={{ '--ui-sheet-max-width': maxWidth }}
      >
        <div className="ui-sheet__handle" aria-hidden="true" />
        {(title || eyebrow || description || onClose) && (
          <header className="ui-sheet__header">
            <div>
              {eyebrow && <p className="ui-sheet__eyebrow">{eyebrow}</p>}
              {title && (
                <h2 className="ui-sheet__title" id={titleId}>
                  {title}
                </h2>
              )}
              {description && <p className="ui-sheet__description">{description}</p>}
            </div>
            {onClose && (
              <button
                aria-label="Close"
                className="ui-sheet__close"
                onClick={() => onClose()}
                type="button"
              >
                ×
              </button>
            )}
          </header>
        )}
        <div className="ui-sheet__body">{children}</div>
        {footer && <footer className="ui-sheet__footer">{footer}</footer>}
      </section>
    </div>,
    document.body,
  )
}

export default BottomSheet
