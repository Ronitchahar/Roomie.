import { useRef, useState } from 'react'
import { Button, EmptyState } from './ui/index.js'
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
      <EmptyState
        action={{ label: 'Start over', onClick: onReset, variant: 'secondary' }}
        description={emptyDescription}
        icon="✦"
        title={emptyTitle}
      />
    )
  }

  const rotation = Math.max(-12, Math.min(12, dragOffset / 20))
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
          className={`swipe-deck__active${isDragging ? ' is-dragging' : ''}${exitAction ? ' is-exiting' : ''}`}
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
              {dragOffset > 0 ? 'LIKE' : 'PASS'}
            </span>
          )}
        </div>
      </div>

      <div className="swipe-deck__actions">
        <Button fullWidth onClick={() => requestDecision('skip')} size="md" variant="secondary">
          Pass
        </Button>
        <Button fullWidth onClick={() => requestDecision('interested')} size="lg" variant="primary">
          Like
        </Button>
      </div>
      <p className="swipe-deck__hint" aria-live="polite">
        {activeIndex + 1} of {items.length} · Swipe or tap to explore
      </p>
    </section>
  )
}

export default SwipeDeck
