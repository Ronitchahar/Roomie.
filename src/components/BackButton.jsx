import Button from './Button.jsx'

function BackButton({
  onClick,
  label = 'Back',
  variant = 'primary',
  className = '',
  fullWidth = true,
}) {
  return (
    <Button
      className={['back-button', className].filter(Boolean).join(' ')}
      fullWidth={fullWidth}
      onClick={onClick}
      variant={variant}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M19.5 12h-15m6 6-6-6 6-6" />
      </svg>
      <span>{label}</span>
    </Button>
  )
}

export default BackButton
