import UiCard from './ui/Card.jsx'

function Card({ as = 'div', variant = 'elevated', padding = 'none', className = '', children, ...props }) {
  const classes = ['roomie-card', className].filter(Boolean).join(' ')

  return (
    <UiCard as={as} className={classes} padding={padding} variant={variant} {...props}>
      {children}
    </UiCard>
  )
}

export default Card
