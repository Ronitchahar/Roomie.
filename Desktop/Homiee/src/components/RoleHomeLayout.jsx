import BackButton from './BackButton.jsx'
import Header from './Header.jsx'
import { USER_ROLE_LABELS } from '../utils/userRoles.js'

function RoleHomeLayout({ role, onBack, onLogout, backLabel = 'Back', children }) {
  return (
    <main className="role-home">
      <div className="role-home__content">
        <Header />
        <div className="role-home__toolbar">
          <span className="role-home__role">{USER_ROLE_LABELS[role]}</span>
          {onLogout && <button className="roomie-logout" type="button" onClick={onLogout}>Sign out</button>}
          <BackButton
            className="role-home__back"
            label={backLabel}
            onClick={onBack}
            variant="secondary"
          />
        </div>
        {children}
      </div>
    </main>
  )
}

export default RoleHomeLayout
