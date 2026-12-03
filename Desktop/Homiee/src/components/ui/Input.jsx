import { useId } from 'react'

function FieldShell({
  id,
  label,
  hint,
  error,
  prefix = null,
  suffix = null,
  fullWidth = true,
  isTextarea = false,
  disabled = false,
  className = '',
  children,
}) {
  const generatedId = useId()
  const fieldId = id || `ui-field-${generatedId}`
  const hintId = hint ? `${fieldId}-hint` : undefined
  const errorId = error ? `${fieldId}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined

  return (
    <div className={['ui-field', fullWidth ? 'ui-field--full' : '', className].filter(Boolean).join(' ')}>
      {label && (
        <label className="ui-field__label" htmlFor={fieldId}>
          {label}
        </label>
      )}
      <div
        className={[
          'ui-field__control',
          isTextarea ? 'ui-field__control--textarea' : '',
          error ? 'is-error' : '',
          disabled ? 'is-disabled' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {prefix && <span className="ui-field__affix" aria-hidden="true">{prefix}</span>}
        {children({ fieldId, describedBy })}
        {suffix && <span className="ui-field__affix">{suffix}</span>}
      </div>
      {error && (
        <p className="ui-field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
      {!error && hint && (
        <p className="ui-field__hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  )
}

export function Input({
  id,
  label,
  hint,
  error,
  prefix = null,
  suffix = null,
  fullWidth = true,
  disabled = false,
  className = '',
  inputClassName = '',
  type = 'text',
  ...props
}) {
  return (
    <FieldShell
      className={className}
      disabled={disabled}
      error={error}
      fullWidth={fullWidth}
      hint={hint}
      id={id}
      label={label}
      prefix={prefix}
      suffix={suffix}
    >
      {({ fieldId, describedBy }) => (
        <input
          aria-describedby={describedBy}
          aria-invalid={Boolean(error) || undefined}
          className={['ui-field__input', inputClassName].filter(Boolean).join(' ')}
          disabled={disabled}
          id={fieldId}
          type={type}
          {...props}
        />
      )}
    </FieldShell>
  )
}

export function Textarea({
  id,
  label,
  hint,
  error,
  fullWidth = true,
  disabled = false,
  rows = 4,
  className = '',
  inputClassName = '',
  ...props
}) {
  return (
    <FieldShell
      className={className}
      disabled={disabled}
      error={error}
      fullWidth={fullWidth}
      hint={hint}
      id={id}
      isTextarea
      label={label}
    >
      {({ fieldId, describedBy }) => (
        <textarea
          aria-describedby={describedBy}
          aria-invalid={Boolean(error) || undefined}
          className={['ui-field__input', 'ui-field__textarea', inputClassName].filter(Boolean).join(' ')}
          disabled={disabled}
          id={fieldId}
          rows={rows}
          {...props}
        />
      )}
    </FieldShell>
  )
}

export function SearchInput({
  value = '',
  onChange,
  onClear,
  placeholder = 'Search…',
  ...props
}) {
  const showClear = Boolean(value) && (typeof onClear === 'function' || typeof onChange === 'function')
  const searchIcon = (
    <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.3 3.3" strokeLinecap="round" />
    </svg>
  )

  const clearButton = showClear ? (
    <button
      aria-label="Clear search"
      className="ui-field__clear"
      onClick={() => {
        if (onClear) onClear()
        else onChange?.({ target: { value: '' } })
      }}
      type="button"
    >
      ×
    </button>
  ) : null

  return (
    <Input
      onChange={onChange}
      placeholder={placeholder}
      prefix={searchIcon}
      suffix={clearButton}
      type="search"
      value={value}
      {...props}
    />
  )
}

export default Input
