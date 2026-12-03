function Skeleton({
  variant = 'text',
  width,
  height,
  lines = 3,
  className = '',
}) {
  if (variant === 'card') {
    return (
      <div aria-hidden="true" className={['ui-skeleton-card', className].filter(Boolean).join(' ')}>
        <span className="ui-skeleton ui-skeleton--rect" style={{ width: '100%', height: height || '160px' }} />
        <span className="ui-skeleton" style={{ width: '65%', height: '18px' }} />
        <span className="ui-skeleton" style={{ width: '45%', height: '14px' }} />
        <span className="ui-skeleton" style={{ width: '85%', height: '14px' }} />
      </div>
    )
  }

  if (variant === 'text' && lines > 1) {
    return (
      <div aria-hidden="true" className={['ui-skeleton-group', className].filter(Boolean).join(' ')}>
        {Array.from({ length: lines }, (_, index) => (
          <span
            className="ui-skeleton"
            key={index}
            style={{
              width: width || (index === lines - 1 ? '72%' : '100%'),
              height: height || '14px',
            }}
          />
        ))}
      </div>
    )
  }

  return (
    <span
      aria-hidden="true"
      className={[
        'ui-skeleton',
        variant === 'circle' ? 'ui-skeleton--circle' : '',
        variant === 'rect' ? 'ui-skeleton--rect' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        width: width || (variant === 'circle' ? '44px' : '100%'),
        height: height || (variant === 'circle' ? '44px' : '14px'),
      }}
    />
  )
}

export default Skeleton
