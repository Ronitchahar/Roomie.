function Card({
  as: Element = 'div',
  variant = 'elevated',
  padding = 'md',
  className = '',
  children,
  ...props
}) {
  const classes = [
    'ui-card',
    `ui-card--${variant}`,
    `ui-card--pad-${padding}`,
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <Element className={classes} {...props}>
      {children}
    </Element>
  )
}

export default Card
