function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon = null,
  fullWidth = false,
  type = 'button',
  disabled = false,
  className = '',
  children,
  ...props
}) {
  const classes = [
    'ui-btn',
    `ui-btn--${variant}`,
    `ui-btn--${size}`,
    fullWidth ? 'ui-btn--full' : '',
    loading ? 'is-loading' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      aria-busy={loading || undefined}
      className={classes}
      disabled={disabled || loading}
      type={type}
      {...props}
    >
      {loading && <span className="ui-btn__spinner" aria-hidden="true" />}
      {!loading && icon && <span className="ui-btn__icon" aria-hidden="true">{icon}</span>}
      {children}
    </button>
  )
}

export default Button
