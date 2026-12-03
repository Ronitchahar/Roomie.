import Header from '../components/Header.jsx'
import ProfileCompletionLink from '../components/ProfileCompletionLink.jsx'
import UserOptionCard from '../components/UserOptionCard.jsx'
import { Card, Chip } from '../components/ui/index.js'
import '../styles/Home.css'
import '../styles/components.css'

const choices = [
  {
    title: 'Find a Flat',
    description: 'Explore verified rooms and homes to rent',
    screen: 'flats',
    badge: 'Listings',
    icon: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9M9 20v-6h6v6" />
      </>
    ),
  },
  {
    title: 'Find Flatmates',
    description: 'Match with people who share your lifestyle',
    screen: 'flatmateDiscovery',
    badge: 'Discovery',
    icon: (
      <>
        <circle cx="9" cy="8" r="3" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M3.5 19v-1.5a5.5 5.5 0 0 1 11 0V19h-11ZM15 14a4.5 4.5 0 0 1 5.5 4.4V19H17" />
      </>
    ),
  },
  {
    title: 'List Property',
    description: 'Find the right tenants for your place',
    screen: 'property',
    badge: 'Owner',
    icon: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 7h2M14 7h2M8 11h2M14 11h2M8 15h2M14 15h2M10 21v-3h4v3" />
      </>
    ),
  },
]

function WelcomeIllustration() {
  return (
    <svg
      className="welcome-illustration"
      viewBox="0 0 360 236"
      role="img"
      aria-label="Three flatmates relaxing together in their new home"
    >
      <ellipse cx="180" cy="216" rx="146" ry="12" fill="#e5ddc8" />
      <path d="M34 140c0-12 10-22 22-22h248c12 0 22 10 22 22v53H34z" fill="#477c5d" />
      <path d="M45 146h270v49H45z" fill="#65916b" />
      <path d="M31 157c0-8 7-14 15-14h14v43H31zM300 143h14c8 0 15 6 15 14v29h-29z" fill="#356d51" />
      <path d="M52 155c16-12 31-11 45 4l-3 31H52zM262 159c14-15 29-16 45-4v35h-45z" fill="#e8bd70" />

      <path d="M81 107c0-21 14-37 33-37s33 16 33 37v11H81z" fill="#263f33" />
      <circle cx="113" cy="107" r="25" fill="#d99465" />
      <path d="M88 103c1-24 13-34 29-33 17 1 27 14 26 31-8-4-15-11-18-17-7 10-20 16-37 19z" fill="#263f33" />
      <path d="M72 185c2-35 17-54 42-54s42 19 44 54z" fill="#32694d" />
      <path d="M101 132h24l12 16-23 17-23-17z" fill="#f3e5c7" />
      <path d="M92 185h34l-7 22H85z" fill="#f2dec0" />
      <path d="M142 160c10-4 18-11 27-16l5 8-20 19-16 1z" fill="#d99465" />

      <path d="M154 111c0-22 13-36 30-36s30 14 30 36v9h-60z" fill="#2c3b31" />
      <circle cx="184" cy="111" r="24" fill="#e7ad7f" />
      <path d="M160 105c2-22 14-34 29-32 15 1 25 14 24 31-8-1-15-8-19-15-8 9-19 14-34 16z" fill="#2c3b31" />
      <path d="M145 190c3-34 17-52 39-52s37 18 40 52z" fill="#f0ddbd" />
      <path d="M173 140h22l10 14-21 16-21-16z" fill="#fff4dd" />
      <path d="M167 111c4 3 8 3 12 0M190 111c4 3 7 3 11 0M180 123c3 2 6 2 9 0" fill="none" stroke="#714b3c" strokeWidth="2" strokeLinecap="round" />

      <path d="M221 109c0-22 14-37 33-37s33 15 33 37v10h-66z" fill="#44352d" />
      <circle cx="254" cy="109" r="25" fill="#c9865d" />
      <path d="M230 101c1-20 11-31 26-31 17 0 28 13 27 32-8-1-15-7-20-15-8 8-19 13-33 14z" fill="#44352d" />
      <path d="M211 185c2-35 17-53 43-53s41 18 44 53z" fill="#98704e" />
      <path d="M241 133h25l11 15-22 16-24-16z" fill="#8d6548" />
      <path d="M243 109h-1M265 109h-1M249 123c4 3 9 3 13 0" fill="none" stroke="#543a30" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="239" y="104" width="12" height="9" rx="4" fill="none" stroke="#39453b" strokeWidth="2" />
      <rect x="260" y="104" width="12" height="9" rx="4" fill="none" stroke="#39453b" strokeWidth="2" />
      <path d="M251 108h9" stroke="#39453b" strokeWidth="2" />

      <path d="M99 201h163l-15 10H113z" fill="#b88350" />
      <path d="M111 194h138l13 8H99z" fill="#d4a36a" />
      <path d="M122 210v6M245 210v6" stroke="#91633d" strokeWidth="4" strokeLinecap="round" />
      <rect x="172" y="177" width="48" height="28" rx="4" fill="#729377" />
      <path d="m190 190 6-5 6 5-6 5z" fill="#e8efd9" />
      <path d="M60 129c-7-18-3-33 10-44M65 116c-14-6-21-17-20-30M67 103c12-12 24-15 34-10" fill="none" stroke="#5b895d" strokeWidth="7" strokeLinecap="round" />
      <path d="M71 179c-7-17-7-33 1-47" fill="none" stroke="#78a16e" strokeWidth="3" strokeLinecap="round" />
      <path d="M298 104h30v32h-30z" fill="#f5ecd9" stroke="#cfaa78" strokeWidth="4" />
      <path d="M302 127c7-8 12-8 18 0 4-5 7-5 12-1v8h-30z" fill="#80a875" />
      <circle cx="320" cy="113" r="4" fill="#e2b45e" />
    </svg>
  )
}

function Home({ onSelect, role, userId, profile, profileCompletion, profileCompletionDismissed, onDismissProfileCompletion, onProfile, onChat, unreadChatCount }) {
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || ''
  const userLocation = profile?.location?.trim() || ''
  const visibleChoices = choices.filter((choice) => role === 'flat_owner' ? choice.screen === 'property' : choice.screen !== 'property')

  return (
    <main className="welcome-screen">
      <div className="welcome-content">
        <Header userId={userId} profile={profile} onProfile={onProfile} onChat={onChat} unreadChatCount={unreadChatCount} />
        <ProfileCompletionLink completion={profileCompletion} dismissed={profileCompletionDismissed} onProfile={onProfile} onDismiss={onDismissProfileCompletion} />

        <section className="intro" aria-labelledby="welcome-title">
          <div className="home-greeting-row">
            <p className="eyebrow">{firstName ? `Welcome back, ${firstName}` : 'Welcome to ROOMIE'}</p>
            {userLocation && <Chip variant="accent">{userLocation}</Chip>}
          </div>
          <h1 className="t-display" id="welcome-title">
            Find your place.
            <br />
            <span>Find your people.</span>
          </h1>
          <p className="intro-copy">
            Homes and flatmates curated around how you actually live.
          </p>
        </section>

        <Card className="home-hero-card" padding="sm" variant="elevated">
          <div className="illustration-wrap">
            <WelcomeIllustration />
          </div>
        </Card>

        <section className="home-actions" aria-label="Choose how to get started">
          <div className="home-actions__heading">
            <h2 className="t-h3">Get started</h2>
            <span className="t-xs t-muted">{role === 'flat_owner' ? 'Owner workspace' : 'Seeker tools'}</span>
          </div>
          <div className="choices">
            {visibleChoices.map((choice, index) => (
              <UserOptionCard
                choice={choice}
                index={index}
                key={choice.title}
                onSelect={onSelect}
              />
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}

export default Home
