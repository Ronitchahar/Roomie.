function Logo() {
  return (
    <div className="brand" aria-label="ROOMIE">
      <svg className="brand-icon" viewBox="0 0 42 38" aria-hidden="true">
        <path d="M3 17 21 3l18 14M8 14v20h26V14M16 34V22h10v12" />
        <path className="brand-window" d="M13 18h4v4h-4zM25 18h4v4h-4z" />
      </svg>
      <span>ROOMIE</span>
    </div>
  )
}

export default Logo
