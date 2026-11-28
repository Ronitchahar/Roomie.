function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...props
}) {
  const classes = ['roomie-button', `roomie-button--${variant}`, className]
    .filter(Boolean)
    .join(' ')

  return (
    <button className={classes} type={type} {...props}>
      {children}
    </button>
  )
}

export default Button
