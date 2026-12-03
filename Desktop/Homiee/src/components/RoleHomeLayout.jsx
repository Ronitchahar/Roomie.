import BackButton from './BackButton.jsx'
import Header from './Header.jsx'
import { USER_ROLE_LABELS } from '../utils/userRoles.js'

function RoleHomeLayout({ role, userId, profile, onProfile, onBack, onChat, unreadChatCount = 0, backLabel = 'Back', contentClassName = '', children }) {
  return (
    <main className="role-home">
      <div className={`role-home__content${contentClassName ? ` ${contentClassName}` : ''}`}>
        <Header onChat={onChat} unreadChatCount={unreadChatCount} userId={userId} profile={profile} onProfile={onProfile} />
        <div className="role-home__toolbar">
          <span className="role-home__role">{USER_ROLE_LABELS[role]}</span>
          <BackButton
            className="role-home__back"
            label={backLabel}
            onClick={onBack}
            variant="secondary"
            fullWidth={false}
          />
        </div>
        {children}
      </div>
    </main>
  )
}

export default RoleHomeLayout
