function UserOptionCard({ choice, index, onSelect }) {
  return (
    <button
      className="choice-card"
      type="button"
      style={{ '--choice-index': index }}
      onClick={() => onSelect(choice.screen)}
    >
      <span className="choice-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {choice.icon}
        </svg>
      </span>
      <span className="choice-text">
        <span className="choice-title">{choice.title}</span>
        <span className="choice-description">{choice.description}</span>
      </span>
      <svg className="choice-arrow" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M4.5 12h14m-6-6 6 6-6 6" />
      </svg>
    </button>
  )
}

export default UserOptionCard
