import Button from './Button.jsx'

function renderAction(action, defaultVariant) {
  if (!action) return null
  if (typeof action === 'object' && 'label' in action && typeof action.onClick === 'function') {
    return (
      <Button
        onClick={action.onClick}
        size="sm"
        variant={action.variant || defaultVariant}
      >
        {action.label}
      </Button>
    )
  }
  return action
}

function EmptyState({
  icon = null,
  title,
  description = '',
  action = null,
  secondaryAction = null,
  compact = false,
  className = '',
}) {
  return (
    <section
      className={['ui-empty', compact ? 'ui-empty--compact' : '', className].filter(Boolean).join(' ')}
    >
      {icon && <div className="ui-empty__icon" aria-hidden="true">{icon}</div>}
      {title && <h3 className="ui-empty__title">{title}</h3>}
      {description && <p className="ui-empty__description">{description}</p>}
      {(action || secondaryAction) && (
        <div className="ui-empty__actions">
          {renderAction(action, 'primary')}
          {renderAction(secondaryAction, 'secondary')}
        </div>
      )}
    </section>
  )
}

export default EmptyState
