function TabBar({
  items = [],
  activeId,
  onSelect,
  ariaLabel = 'Primary navigation',
  className = '',
}) {
  if (!items.length) return null

  return (
    <nav aria-label={ariaLabel} className={['ui-tabbar', className].filter(Boolean).join(' ')}>
      {items.map((item) => {
        const isActive = item.id === activeId
        const badgeCount = Number(item.badge || 0)

        return (
          <button
            aria-current={isActive ? 'page' : undefined}
            aria-label={item.ariaLabel || item.label}
            className={['ui-tabbar__item', isActive ? 'is-active' : ''].filter(Boolean).join(' ')}
            disabled={item.disabled}
            key={item.id}
            onClick={() => onSelect?.(item.id)}
            type="button"
          >
            <span className="ui-tabbar__icon" aria-hidden="true">
              {item.icon}
              {badgeCount > 0 && (
                <span className="ui-tabbar__badge">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </span>
            <span className="ui-tabbar__label">{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}

export default TabBar
