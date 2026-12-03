function Chip({
  variant = 'default',
  selected = false,
  icon = null,
  onClick,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const resolvedVariant = selected && variant === 'default' ? 'selected' : variant
  const classes = [
    'ui-chip',
    `ui-chip--${resolvedVariant}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  if (typeof onClick === 'function') {
    return (
      <button
        aria-pressed={selected}
        className={classes}
        onClick={onClick}
        type={type}
        {...props}
      >
        {icon && <span className="ui-chip__icon" aria-hidden="true">{icon}</span>}
        <span>{children}</span>
      </button>
    )
  }

  return (
    <span className={classes} {...props}>
      {icon && <span className="ui-chip__icon" aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  )
}

export default Chip
