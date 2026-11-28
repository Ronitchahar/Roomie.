import { useRef, useState } from 'react'
import Button from './Button.jsx'
import Card from './Card.jsx'
import '../styles/SwipeDeck.css'

const SWIPE_THRESHOLD = 90

function SwipeDeck({
  items,
  activeIndex,
  onDecision,
  onReset,
  renderCard,
  emptyTitle,
  emptyDescription,
}) {
  const [dragOffset, setDragOffset] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [exitAction, setExitAction] = useState(null)
  const dragStartX = useRef(null)
  const exitActionRef = useRef(null)
  const activeItem = items[activeIndex]
  const nextItem = items[activeIndex + 1]

  function requestDecision(action) {
    if (exitActionRef.current) return

    exitActionRef.current = action
    setExitAction(action)
  }

  function handlePointerDown(event) {
    if (event.button !== 0 || event.target.closest('button, a, input, select')) return
    if (exitActionRef.current) return

    dragStartX.current = event.clientX
    event.currentTarget.setPointerCapture(event.pointerId)
    setIsDragging(true)
  }

  function handlePointerMove(event) {
    if (dragStartX.current === null) return
    setDragOffset(event.clientX - dragStartX.current)
  }

  function resetDrag() {
    dragStartX.current = null
    setIsDragging(false)
    setDragOffset(0)
  }

  function handlePointerUp() {
    if (dragStartX.current === null) return

    const distance = dragOffset
    dragStartX.current = null
    setIsDragging(false)

    if (Math.abs(distance) >= SWIPE_THRESHOLD) {
      requestDecision(distance > 0 ? 'interested' : 'skip')
    } else {
      setDragOffset(0)
    }
  }

  function handleTransitionEnd(event) {
    if (event.target !== event.currentTarget || event.propertyName !== 'transform') return

    const action = exitActionRef.current
    if (!action) return

    exitActionRef.current = null
    setExitAction(null)
    setDragOffset(0)
    onDecision(action, activeItem)
  }

  if (!activeItem) {
    return (
      <Card className="swipe-deck__empty">
        <span className="swipe-deck__empty-icon" aria-hidden="true">✦</span>
        <h3>{emptyTitle}</h3>
        <p>{emptyDescription}</p>
        <Button onClick={onReset} variant="secondary">Start over</Button>
      </Card>
    )
  }

  const rotation = Math.max(-18, Math.min(18, dragOffset / 18))
  const horizontalOffset = exitAction === 'interested'
    ? '115vw'
    : exitAction === 'skip'
      ? '-115vw'
      : `${dragOffset}px`

  return (
    <section className="swipe-deck" aria-label="Swipe discovery cards">
      <div className="swipe-deck__stage">
        {nextItem && (
          <div className="swipe-deck__preview" aria-hidden="true">
            {renderCard(nextItem, true)}
          </div>
        )}
        <div
          className={`swipe-deck__active${isDragging ? ' is-dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={resetDrag}
          onTransitionEnd={handleTransitionEnd}
          style={{
            transform: `translate3d(${horizontalOffset}, 0, 0) rotate(${rotation}deg)`,
          }}
        >
          {renderCard(activeItem, false)}
          {Math.abs(dragOffset) > 18 && (
            <span
              className={`swipe-deck__stamp swipe-deck__stamp--${dragOffset > 0 ? 'interested' : 'skip'}`}
              style={{ opacity: Math.min(Math.abs(dragOffset) / SWIPE_THRESHOLD, 1) }}
              aria-hidden="true"
            >
              {dragOffset > 0 ? 'INTERESTED' : 'SKIP'}
            </span>
          )}
        </div>
      </div>

      <div className="swipe-deck__actions">
        <Button onClick={() => requestDecision('skip')} variant="secondary">
          <span aria-hidden="true">×</span> Skip
        </Button>
        <Button onClick={() => requestDecision('interested')}>
          <span aria-hidden="true">♡</span> Interested
        </Button>
      </div>
      <p className="swipe-deck__hint" aria-live="polite">
        {activeIndex + 1} of {items.length} · Swipe or drag to explore
      </p>
    </section>
  )
}

export default SwipeDeck
