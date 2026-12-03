function ProfileCompletionLink({ completion, dismissed, onProfile, onDismiss }) {
  if (!completion || completion.percent >= 100 || dismissed || !onProfile) return null

  return (
    <div className="profile-completion-link">
      <button className="profile-completion-link__open" type="button" onClick={onProfile}>
        <span>
          <strong>Complete your profile</strong>
          <small>{completion.percent}% complete · {completion.missing.length} {completion.missing.length === 1 ? 'detail' : 'details'} to add</small>
        </span>
      </button>
      <progress max="100" value={completion.percent} aria-label={`Profile ${completion.percent}% complete`} />
      <button className="profile-completion-link__dismiss" type="button" onClick={onDismiss} aria-label="Dismiss profile completion reminder" title="Dismiss reminder">×</button>
    </div>
  )
}

export default ProfileCompletionLink
