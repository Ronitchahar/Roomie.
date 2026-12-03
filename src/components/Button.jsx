import UiButton from './ui/Button.jsx'

function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon = null,
  fullWidth = true,
  className = '',
  type = 'button',
  children,
  ...props
}) {
  const classes = ['roomie-button', `roomie-button--${variant}`, className]
    .filter(Boolean)
    .join(' ')

  return (
    <UiButton
      className={classes}
      fullWidth={fullWidth}
      icon={icon}
      loading={loading}
      size={size}
      type={type}
      variant={variant}
      {...props}
    >
      {children}
    </UiButton>
  )
}

export default Button
