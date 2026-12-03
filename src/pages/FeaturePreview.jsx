import Card from '../components/Card.jsx'
import Button from '../components/Button.jsx'
import RoleHomeLayout from '../components/RoleHomeLayout.jsx'

function FeaturePreview({
  role,
  eyebrow = 'ROOMIE PREVIEW',
  title,
  description,
  items = [],
  notice = 'This is a UI preview. Nothing is live or saved.',
  backLabel = 'Back',
  onBack,
  userId,
  profile,
  onProfile,
  onChat,
  unreadChatCount,
  onAction,
  actionLabel,
}) {
  return (
    <RoleHomeLayout role={role} userId={userId} profile={profile} onProfile={onProfile} onChat={onChat} unreadChatCount={unreadChatCount} backLabel={backLabel} onBack={onBack}>
      <Card as="section" className="role-home__card role-home__preview" aria-labelledby="preview-title">
        <p className="role-home__eyebrow">{eyebrow}</p>
        <h1 id="preview-title">{title}</h1>
        <p className="role-home__body">{description}</p>
        {items.length > 0 && (
          <ul className="role-home__preview-list">
            {items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        )}
        <p className="role-home__notice">{notice}</p>
        {onAction && actionLabel && (
          <Button fullWidth onClick={onAction} size="md" variant="primary">
            {actionLabel}
          </Button>
        )}
      </Card>
    </RoleHomeLayout>
  )
}

export default FeaturePreview
