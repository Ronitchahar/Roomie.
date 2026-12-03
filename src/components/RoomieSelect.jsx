import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import '../styles/RoomieSelect.css'

function getSafeInset(varName) {
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(varName)
  const parsed = Number.parseFloat(raw)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

function getMenuPosition(trigger) {
  const bounds = trigger.getBoundingClientRect()
  const sidePadding = 12
  const gap = 6
  const layoutWidth = document.documentElement.clientWidth || window.innerWidth
  const layoutHeight = document.documentElement.clientHeight || window.innerHeight
  const vv = window.visualViewport
  const vvLeft = vv ? vv.offsetLeft : 0
  const vvTop = vv ? vv.offsetTop : 0
  const vvWidth = vv ? vv.width : layoutWidth
  const vvHeight = vv ? vv.height : layoutHeight
  const vvRight = vvLeft + vvWidth
  const vvBottom = vvTop + vvHeight

  const topInset = Math.max(sidePadding, getSafeInset('--safe-top') + 6)
  const bottomInset = Math.max(sidePadding, getSafeInset('--safe-bottom') + 6)

  const width = Math.min(bounds.width, Math.max(0, vvWidth - sidePadding * 2))
  const left = Math.max(vvLeft + sidePadding, Math.min(bounds.left, vvRight - width - sidePadding))

  const rawTopBelow = bounds.bottom + gap
  const rawBottomEdgeAbove = bounds.top - gap
  const spaceBelow = Math.max(0, vvBottom - bottomInset - Math.max(vvTop + topInset, rawTopBelow))
  const spaceAbove = Math.max(0, Math.min(vvBottom - bottomInset, rawBottomEdgeAbove) - (vvTop + topInset))

  // Prefer opening below when there is comfortable room; otherwise use the side with more space.
  const openBelow = spaceBelow >= 220 || spaceBelow >= spaceAbove
  const available = openBelow ? spaceBelow : spaceAbove
  // Clamp within [120, 320] when at least 120px fits; otherwise cap strictly to available space to avoid clipping.
  const maxHeight = available >= 120 ? Math.min(320, Math.floor(available)) : Math.max(0, Math.floor(available))

  if (openBelow) {
    const top = Math.min(Math.max(vvTop + topInset, rawTopBelow), vvBottom - bottomInset - maxHeight)
    return { left, top, width, maxHeight }
  }

  // Anchor to the trigger's top edge so the menu grows upward and stays inside the visual viewport.
  const clampedBottomEdge = Math.max(vvTop + topInset + maxHeight, Math.min(vvBottom - bottomInset, rawBottomEdgeAbove))
  return { left, bottom: layoutHeight - clampedBottomEdge, width, maxHeight }
}

function RoomieSelect({
  id,
  value,
  options,
  onChange,
  disabled = false,
  className = '',
  ariaLabel,
}) {
  const generatedId = useId().replace(/:/g, '')
  const selectId = id || `roomie-select-${generatedId}`
  const menuId = `${selectId}-options`
  const triggerRef = useRef(null)
  const optionRefs = useRef([])
  const menuRef = useRef(null)
  const closeTimerRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [isRendered, setIsRendered] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [position, setPosition] = useState(null)
  const [portalRoot, setPortalRoot] = useState(null)
  const selectedIndex = options.findIndex((option) => String(option.value) === String(value))
  const selectedOption = options[selectedIndex]

  function updatePosition() {
    if (triggerRef.current) setPosition(getMenuPosition(triggerRef.current))
  }

  function openMenu() {
    window.clearTimeout(closeTimerRef.current)
    const currentIndex = selectedIndex >= 0 ? selectedIndex : 0
    setActiveIndex(currentIndex)
    updatePosition()
    setIsRendered(true)
    setIsOpen(true)
  }

  function closeMenu(restoreFocus = false) {
    setIsOpen(false)
    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => setIsRendered(false), 150)
    if (restoreFocus) window.requestAnimationFrame(() => triggerRef.current?.focus())
  }

  function selectOption(option) {
    onChange(option.value)
    closeMenu(true)
  }

  function moveActiveOption(direction) {
    if (!options.length) return
    setActiveIndex((index) => (index + direction + options.length) % options.length)
  }

  function handleTriggerKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!isOpen) openMenu()
      else moveActiveOption(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (isOpen && options[activeIndex]) selectOption(options[activeIndex])
      else openMenu()
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault()
      closeMenu(true)
    }
  }

  function handleOptionKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveActiveOption(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setActiveIndex(event.key === 'Home' ? 0 : options.length - 1)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    } else if (event.key === 'Tab') {
      closeMenu()
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined

    let rafId = 0

    function schedulePositionUpdate() {
      if (rafId) return
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        updatePosition()
      })
    }

    function handleOutsidePointer(event) {
      if (triggerRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return
      closeMenu()
    }

    updatePosition()
    const vv = window.visualViewport
    window.addEventListener('resize', schedulePositionUpdate)
    window.addEventListener('scroll', schedulePositionUpdate, { capture: true, passive: true })
    vv?.addEventListener('resize', schedulePositionUpdate)
    vv?.addEventListener('scroll', schedulePositionUpdate)
    document.addEventListener('pointerdown', handleOutsidePointer)
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('resize', schedulePositionUpdate)
      window.removeEventListener('scroll', schedulePositionUpdate, true)
      vv?.removeEventListener('resize', schedulePositionUpdate)
      vv?.removeEventListener('scroll', schedulePositionUpdate)
      document.removeEventListener('pointerdown', handleOutsidePointer)
    }
  }, [isOpen])

  useEffect(() => {
    setPortalRoot(triggerRef.current?.closest('dialog') || document.body)
  }, [])

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), [])

  useEffect(() => {
    if (isOpen) optionRefs.current[activeIndex]?.focus()
  }, [activeIndex, isOpen])

  const menu = isRendered && position && (
    <div
      aria-hidden={!isOpen}
      className={`roomie-select__menu${isOpen ? '' : ' is-closing'}`}
      id={menuId}
      inert={!isOpen}
      role="listbox"
      ref={menuRef}
      style={position}
      aria-label={ariaLabel}
    >
      {options.map((option, index) => {
        const selected = String(option.value) === String(value)
        return (
          <button
            aria-selected={selected}
            className={`roomie-select__option${selected ? ' is-selected' : ''}`}
            key={String(option.value)}
            onClick={() => selectOption(option)}
            onKeyDown={handleOptionKeyDown}
            ref={(element) => { optionRefs.current[index] = element }}
            role="option"
            tabIndex={-1}
            type="button"
          >
            <span>{option.label}</span>
            {selected && <span className="roomie-select__check" aria-hidden="true">✓</span>}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className={`roomie-select ${className}`.trim()}>
      <button
        aria-label={ariaLabel}
        aria-controls={menuId}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="roomie-select__trigger"
        disabled={disabled}
        id={selectId}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        ref={triggerRef}
        type="button"
      >
        <span className={selectedOption ? '' : 'is-placeholder'}>{selectedOption?.label || 'Select an option'}</span>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="m5 7.5 5 5 5-5" />
        </svg>
      </button>
      {menu && portalRoot && createPortal(menu, portalRoot)}
    </div>
  )
}

export default RoomieSelect
