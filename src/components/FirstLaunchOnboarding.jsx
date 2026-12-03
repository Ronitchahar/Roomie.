import { useRef, useState } from 'react'
import Logo from './Logo.jsx'
import './FirstLaunchOnboarding.css'

const screens = [
  {
    title: 'Find Your Roommate',
    description: 'Meet people who share your lifestyle and make every place feel like home.',
    illustration: RoommatesIllustration,
  },
  {
    title: 'Get Your Perfect Home',
    description: 'Discover amazing apartments and homes that fit your budget and lifestyle.',
    illustration: ApartmentIllustration,
  },
  {
    title: 'Enjoy Your New Beginning',
    description: 'Feel relaxed and comfortable with the right home and the right people.',
    illustration: RelaxingRoommatesIllustration,
  },
]

function RoommatesIllustration() {
  return (
    <svg viewBox="0 0 360 330" role="img" aria-label="Two roommates getting to know each other in a shared home">
      <path d="M37 99C47 50 91 29 142 47c42-34 105-18 126 27 61 24 72 92 32 129 5 62-46 105-99 94-46 31-115 12-128-31-59-28-67-112-36-167Z" fill="#e7f6f3" />
      <path d="M65 252h235" stroke="#93c9c4" strokeWidth="5" strokeLinecap="round" />
      <rect x="78" y="77" width="93" height="90" rx="8" fill="#fff" />
      <path d="M124 77v90M78 122h93" stroke="#b8ded9" strokeWidth="5" />
      <path d="M91 96h22v18H91zM137 96h22v18h-22zM91 132h22v22H91zM137 132h22v22h-22z" fill="#d7f0eb" />
      <path d="M274 250v-63c0-17 13-30 30-30s30 13 30 30v63" fill="#77aa73" />
      <path d="M287 215c-18-8-24-25-23-40 17 2 28 12 30 28M304 197c3-20 15-31 31-34 0 17-8 30-24 37" fill="#92c47f" />
      <path d="M185 213c0-16 13-29 29-29h63c16 0 29 13 29 29v34H185z" fill="#77b8b2" />
      <path d="M194 204h95v43h-95z" fill="#94cec7" />
      <path d="M201 247v13M281 247v13" stroke="#286344" strokeWidth="6" strokeLinecap="round" />
      <path d="M205 176c0-19 13-33 30-33s29 14 29 33v24h-59z" fill="#f3b49b" />
      <path d="M205 178c-4-23 8-42 30-42 17 0 30 13 31 33-11-3-18-12-20-20-8 12-24 17-41 16z" fill="#49333a" />
      <path d="M212 197c8 11 31 12 43 0v15c0 12-10 21-22 21s-21-9-21-21z" fill="#f3b49b" />
      <path d="M210 213c12 11 32 11 47 0l11 34h-69z" fill="#e87d72" />
      <path d="M222 240h32l10 18h-52z" fill="#fff" />
      <path d="M220 258h38l-8 29h-34z" fill="#335b72" />
      <path d="M215 285h21l-6 7h-23zM251 285h9l16 7h-28z" fill="#273c48" />
      <path d="M222 194h1M242 194h1" stroke="#44343b" strokeWidth="3" strokeLinecap="round" />
      <path d="M239 202c-3 3-7 3-10 0" fill="none" stroke="#bd7465" strokeWidth="2" strokeLinecap="round" />
      <path d="M93 251v-53c0-17 14-31 31-31s31 14 31 31v53" fill="#f5c655" />
      <path d="M101 219c-17-12-20-31-14-46 16 6 24 19 23 35M142 205c8-17 22-24 38-21-5 16-16 26-33 29" fill="#f0bd4b" />
      <path d="M104 254h38" stroke="#286344" strokeWidth="5" strokeLinecap="round" />
      <circle cx="87" cy="69" r="8" fill="#f4c656" />
      <path d="m275 85 5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2z" fill="#fff" />
    </svg>
  )
}

function ApartmentIllustration() {
  return (
    <svg viewBox="0 0 360 330" role="img" aria-label="A bright, modern apartment shown as an isometric floor plan">
      <path d="m40 145 146-83 143 82-147 91z" fill="#d8efec" />
      <path d="m40 145 142 81v75L40 218z" fill="#78c6c2" />
      <path d="m182 226 147-82v76l-147 81z" fill="#3ba9a6" />
      <path d="m40 145 146-83v75l-4 3-142-81z" fill="#f7fcfb" />
      <path d="m186 62 143 82-147 82v-86l4-3z" fill="#fff" />
      <path d="m55 147 130-73v67L55 214z" fill="#e6f4f2" />
      <path d="m193 76 121 69-120 67v-68z" fill="#eef8f7" />
      <path d="m64 151 115-65v49l-115 65z" fill="#a8dfe1" />
      <path d="M78 147v44M122 121v45M163 98v44" stroke="#fff" strokeWidth="4" />
      <path d="m197 96 68 39v50l-68 38z" fill="#d8edf0" />
      <path d="m207 102 49 28v8l-49-28zM207 117l49 28v8l-49-28zM207 132l49 28v8l-49-28z" fill="#fff" />
      <path d="m80 195 61-35 45 26-61 36z" fill="#fff" />
      <path d="m97 203 44-25 29 17-45 26z" fill="#73c9d0" />
      <path d="m102 201 37-21 25 14-37 22z" fill="#b9e8e8" />
      <path d="m218 176 44-25 40 23-44 25z" fill="#71c4c0" />
      <path d="m218 176 40 23v14l-40-23z" fill="#49a9a8" />
      <path d="m258 199 44-25v14l-44 25z" fill="#318f91" />
      <path d="M242 172c0-8 7-14 15-14s15 6 15 14v17l-30-1z" fill="#f1bc54" />
      <path d="M240 169c2-9 8-13 17-13 8 0 13 5 15 12-8-2-12-6-14-10-4 7-10 10-18 11z" fill="#3c3540" />
      <path d="M238 190c9 7 19 8 31 2l8 24-37 2z" fill="#2c7977" />
      <path d="m222 222 38-21 31 18-38 22z" fill="#fff" />
      <path d="m236 221 24-14 17 10-24 14z" fill="#f1c768" />
      <path d="m86 133-19-11v-22l19 11z" fill="#7abd7b" />
      <path d="M75 110c-11-7-11-17-7-22 10 5 13 11 11 18M79 114c-1-12 5-19 13-20 1 10-3 17-12 22" fill="#8fc979" />
      <path d="m292 131 15-8v-19l-15 9z" fill="#f0c653" />
      <path d="m223 94 18-10 18 10-18 11z" fill="#f4cc63" />
      <path d="m183 226 5-3v74l-5 3z" fill="#298e91" />
      <path d="m40 218 142 82v-5L40 213z" fill="#4caeab" />
      <circle cx="291" cy="79" r="7" fill="#ef8f7e" />
    </svg>
  )
}

function RelaxingRoommatesIllustration() {
  return (
    <svg viewBox="0 0 360 330" role="img" aria-label="Roommates smiling together on a sofa in their new apartment">
      <ellipse cx="180" cy="171" rx="146" ry="126" fill="#d9f1ed" />
      <path d="M41 273h277" stroke="#8ac4bc" strokeWidth="5" strokeLinecap="round" />
      <rect x="116" y="78" width="132" height="92" rx="5" fill="#285149" />
      <rect x="124" y="86" width="116" height="76" rx="2" fill="#85d4d0" />
      <path d="m127 145 29-24 17 15 26-29 39 38v17H127z" fill="#50aeb0" />
      <path d="M152 113c6-11 20-10 24 0 10-7 19-1 20 8h-48c-1-4 1-7 4-8zM205 107c5-9 18-8 21 1 9-5 16 0 17 7h-43c0-4 2-7 5-8z" fill="#f5fffd" />
      <path d="M104 188c0-17 14-31 31-31h90c17 0 31 14 31 31v49H104z" fill="#355b57" />
      <path d="M91 191c0-14 11-25 25-25h10v78H91zM233 166h11c13 0 24 11 24 25v53h-35z" fill="#244a48" />
      <path d="M103 232h154v31H103z" fill="#39736e" />
      <path d="M112 258v15M247 258v15" stroke="#285149" strokeWidth="7" strokeLinecap="round" />
      <path d="M126 156c-4-20 7-39 25-41 18-2 31 12 31 32v24h-54z" fill="#f2b195" />
      <path d="M125 148c-2-24 10-41 30-41 16 0 29 11 31 30-11-3-17-11-20-19-8 12-22 18-40 17z" fill="#b65d48" />
      <path d="M133 174c10 9 27 10 39 0v15c0 11-9 20-20 20s-19-9-19-20z" fill="#f2b195" />
      <path d="M128 190c14 8 32 8 47 0l16 48h-80z" fill="#ef806f" />
      <path d="M143 236h31l18 37h-44z" fill="#e8b94f" />
      <path d="M153 271h34l-4 6h-35z" fill="#354354" />
      <path d="M142 168h2M161 168h2" stroke="#573a39" strokeWidth="3" strokeLinecap="round" />
      <path d="M147 176c3 4 8 4 12 0" fill="none" stroke="#bd7465" strokeWidth="2" strokeLinecap="round" />
      <path d="M206 151c0-19 13-33 30-33s29 14 29 33v24h-59z" fill="#b97b52" />
      <path d="M204 146c1-24 13-39 34-39 19 0 31 14 31 35-12-1-23-7-29-17-7 11-20 19-36 21z" fill="#342e31" />
      <path d="M213 171c10 10 26 10 39 0v16c0 11-9 20-20 20s-19-9-19-20z" fill="#b97b52" />
      <path d="M205 190c16 10 34 8 50-1l11 48h-72z" fill="#30aaa5" />
      <path d="M211 235h42l18 37h-42z" fill="#e94e63" />
      <path d="M227 270h39l5 7h-45z" fill="#34404e" />
      <path d="M224 165h2M243 165h2" stroke="#302d30" strokeWidth="3" strokeLinecap="round" />
      <path d="M228 174c4 4 9 4 13 0" fill="none" stroke="#8c594a" strokeWidth="2" strokeLinecap="round" />
      <path d="M72 250v-38c0-13 10-23 23-23v61z" fill="#f2b195" />
      <path d="M71 215c-2-15 5-27 17-29 7-1 13 1 17 6-10 3-16 9-20 19z" fill="#477c63" />
      <circle cx="62" cy="82" r="7" fill="#f1c44f" />
      <path d="m284 91 5 11 12 2-9 8 2 12-10-6-10 6 2-12-9-8 12-2z" fill="#fff" />
    </svg>
  )
}

export default function FirstLaunchOnboarding({ onComplete, error = '' }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const pointerStart = useRef(null)

  function finish() {
    void onComplete()
  }

  function handlePointerDown(event) {
    if (event.target.closest('button')) return
    pointerStart.current = { x: event.clientX, y: event.clientY }
  }

  function handlePointerUp(event) {
    if (!pointerStart.current) return
    const deltaX = event.clientX - pointerStart.current.x
    const deltaY = event.clientY - pointerStart.current.y
    pointerStart.current = null
    if (Math.abs(deltaX) < 48 || Math.abs(deltaX) < Math.abs(deltaY) * 1.2) return
    setActiveIndex((index) => Math.max(0, Math.min(screens.length - 1, index + (deltaX < 0 ? 1 : -1))))
  }

  return (
    <main
      className="onboarding"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { pointerStart.current = null }}
    >
      <header className="onboarding__header">
        <div className="onboarding__brand"><Logo /></div>
      </header>

      <div className="onboarding__viewport" aria-roledescription="carousel" aria-label="ROOMIE onboarding">
        <div className="onboarding__track" style={{ transform: `translateX(-${activeIndex * 100}%)` }}>
          {screens.map(({ title, description, illustration: Illustration }, index) => (
            <section
              className="onboarding__slide"
              key={title}
              aria-hidden={index !== activeIndex}
              inert={index !== activeIndex}
              aria-label={`Screen ${index + 1} of ${screens.length}`}
            >
              <div className="onboarding__art"><Illustration /></div>
              <div className="onboarding__copy">
                <h1>{title}</h1>
                <p>{description}</p>
              </div>
            </section>
          ))}
        </div>
      </div>

      <div className="onboarding__pagination" aria-label={`Screen ${activeIndex + 1} of ${screens.length}`}>
        {screens.map((screen, dotIndex) => (
          <button
            className={`onboarding__dot${dotIndex === activeIndex ? ' is-active' : ''}`}
            key={screen.title}
            type="button"
            aria-label={`Go to screen ${dotIndex + 1}`}
            aria-current={dotIndex === activeIndex ? 'step' : undefined}
            onClick={() => setActiveIndex(dotIndex)}
          />
        ))}
      </div>

      {error && <p className="onboarding__error" role="alert">{error}</p>}

      <nav className="onboarding__navigation" aria-label="Onboarding navigation">
        {activeIndex < screens.length - 1 ? (
          <>
            <button className="onboarding__skip" type="button" onClick={finish}>Skip</button>
            <button
              className="onboarding__next"
              type="button"
              aria-label="Next screen"
              onClick={() => setActiveIndex((index) => Math.min(screens.length - 1, index + 1))}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h13M13 6l6 6-6 6" />
              </svg>
            </button>
          </>
        ) : (
          <button className="onboarding__get-started" type="button" onClick={finish}>Get Started</button>
        )}
      </nav>
    </main>
  )
}