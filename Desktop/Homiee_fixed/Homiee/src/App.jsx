import { useCallback, useEffect, useState } from 'react'
import Home from './pages/Home.jsx'
import ExploreFlats from './pages/ExploreFlats.jsx'
import FindFlatmates from './pages/FindFlatmates.jsx'
import FlatmateHome from './pages/FlatmateHome.jsx'
import ListProperty from './pages/ListProperty.jsx'
import FeaturePreview from './pages/FeaturePreview.jsx'
import AuthGate from './components/AuthGate.jsx'
import ResetPassword from './components/ResetPassword.jsx'
import Logo from './components/Logo.jsx'
import { supabase, isSupabaseConfigured } from './lib/supabase.js'
import { getOrCreateProfile, getPreferences, listProperties, createProperty, deleteProperty, updateProperty, savePreferences, getSavedItems, toggleSavedItem, setPropertyAvailability } from './services/roomieApi.js'
import { getInitialScreenForRole, isFlatSeeker, normalizeUserRole, USER_ROLES } from './utils/userRoles.js'
import { getUserFacingAuthError } from './utils/authErrors.js'
import { createDefaultFlatmatePreferences } from './utils/flatmatePreferences.js'
import './styles/roleHomes.css'
import './styles/SplashScreen.css'

const destinations = {
  flats: { page: ExploreFlats, role: USER_ROLES.FLAT_SEEKER },
  flatmates: { page: FlatmateHome, role: USER_ROLES.FLAT_SEEKER },
  flatmateDiscovery: { page: FindFlatmates, role: USER_ROLES.FLAT_SEEKER },
  property: { page: ListProperty, role: USER_ROLES.PROPERTY_OWNER },
}

function SplashScreen() {
  return <main className="roomie-splash" aria-label="Loading ROOMIE"><div className="roomie-splash__brand"><Logo /></div><small>Find your place. Find your people.</small></main>
}

function App() {
  const [booting, setBooting] = useState(true)
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [screenHistory, setScreenHistory] = useState([{ screen: 'welcome', role: null }])
  const [savedPropertyIds, setSavedPropertyIds] = useState([])
  const [savedFlatmateIds, setSavedFlatmateIds] = useState([])
  const [ownerProperties, setOwnerProperties] = useState([])
  const [availableProperties, setAvailableProperties] = useState([])
  const [flatmatePreferences, setFlatmatePreferences] = useState(createDefaultFlatmatePreferences())
  const [dataError, setDataError] = useState('')
  const [authError, setAuthError] = useState('')
  const [recovering, setRecovering] = useState(() => typeof window !== 'undefined' && /type=recovery/.test(window.location.hash))

  const loadUserData = useCallback(async (userSession, userProfile) => {
    setSession(userSession)
    setProfile(userProfile)
    setAuthError('')
    const initialScreen = getInitialScreenForRole(userProfile?.role)
    setScreenHistory(initialScreen === 'welcome'
      ? [{ screen: 'welcome', role: userProfile?.role }]
      : [{ screen: 'welcome', role: userProfile?.role }, { screen: initialScreen, role: userProfile?.role }])
    if (!userSession?.user || !isSupabaseConfigured) return
    try {
      const [owned, available, preferences, preferencesSaved] = await Promise.all([
        listProperties({ ownerId: userSession.user.id }),
        listProperties(),
        getPreferences(userSession.user.id),
        getSavedItems(userSession.user.id),
      ])
      setSavedPropertyIds(preferencesSaved.filter((item) => item.item_type === 'property').map((item) => item.item_id))
      setSavedFlatmateIds(preferencesSaved.filter((item) => item.item_type === 'profile').map((item) => item.item_id))
      setOwnerProperties(owned)
      setAvailableProperties(available.filter((property) => property.owner_id !== userSession.user.id))
      setFlatmatePreferences(preferences || createDefaultFlatmatePreferences())
      setDataError('')
    } catch (error) {
      setDataError(error.message || 'Unable to load your ROOMIE data.')
    }
  }, [])

  useEffect(() => {
    let alive = true
    async function initialize() {
      try {
        if (!supabase) return
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
        if (sessionError) throw sessionError
        if (sessionData.session) {
          const userProfile = await getOrCreateProfile(sessionData.session.user)
          const normalizedRole = normalizeUserRole(userProfile?.role)
          if (alive && userProfile && normalizedRole) await loadUserData(sessionData.session, { ...userProfile, role: normalizedRole })
          else if (alive) {
            const { error: signOutError } = await supabase.auth.signOut()
            if (signOutError) throw signOutError
            setAuthError('No valid ROOMIE profile is linked to this account. Contact support before continuing.')
            setSession(null)
            setProfile(null)
          }
        }
      } catch (error) {
        if (alive) {
          console.warn('ROOMIE session initialization failed:', error)
          setAuthError(getUserFacingAuthError(error))
          setSession(null)
          setProfile(null)
        }
      } finally {
        if (alive) setBooting(false)
      }
    }
    initialize()
    const { data: listener } = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') { setSession(null); setProfile(null); setScreenHistory([{ screen: 'welcome', role: null }]) }
    }) || { data: { subscription: { unsubscribe() {} } } }
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [loadUserData])

  async function onAuthenticated(nextSession, nextProfile) {
    await loadUserData(nextSession, nextProfile)
  }

  async function logout() {
    if (supabase) await supabase.auth.signOut()
    setSession(null); setProfile(null); setOwnerProperties([]); setAvailableProperties([])
    setAuthError('')
    setScreenHistory([{ screen: 'welcome', role: null }])
  }

  function handleSelect(screen) {
    const destination = destinations[screen]
    if (!destination || !profile?.role) return
    if (profile.role === USER_ROLES.PROPERTY_OWNER && screen !== 'property') return
    if (isFlatSeeker(profile.role) && screen === 'property') return
    setScreenHistory((history) => [...history, { screen, role: destination.role }])
  }

  function navigateToPreview(preview) {
    setScreenHistory((history) => [...history, { screen: 'preview', ...preview, role: history[history.length - 1].role }])
  }
  function navigateToFlatmateDiscovery() {
    if (!isFlatSeeker(profile?.role)) return
    setScreenHistory((history) => [...history, { screen: 'flatmateDiscovery', role: history[history.length - 1].role }])
  }
  function goBack() { setScreenHistory((history) => history.length > 1 ? history.slice(0, -1) : history) }
  async function toggleSavedProperty(id) {
    const currentlySaved = savedPropertyIds.includes(id)
    setSavedPropertyIds((saved) => currentlySaved ? saved.filter((item) => item !== id) : [...saved, id])
    try { await toggleSavedItem(session.user.id, 'property', id, !currentlySaved) } catch (error) { setDataError(error.message || 'Could not save this property') }
  }
  async function toggleSavedFlatmate(id) {
    const currentlySaved = savedFlatmateIds.includes(id)
    setSavedFlatmateIds((saved) => currentlySaved ? saved.filter((item) => item !== id) : [...saved, id])
    try { await toggleSavedItem(session.user.id, 'profile', id, !currentlySaved) } catch (error) { setDataError(error.message || 'Could not save this profile') }
  }

  async function handleCreateProperty(values) {
    const created = await createProperty(values, session.user.id)
    setOwnerProperties((items) => [created, ...items])
    setAvailableProperties((items) => [created, ...items])
    return created
  }
  async function handleUpdateProperty(id, values) {
    const updated = await updateProperty(id, values)
    setOwnerProperties((items) => items.map((property) => property.id === id ? updated : property))
    setAvailableProperties((items) => items.map((property) => property.id === id ? updated : property))
    return updated
  }
  async function handleAvailability(id, isAvailable) {
    const updated = await setPropertyAvailability(id, isAvailable)
    setOwnerProperties((items) => items.map((property) => property.id === id ? { ...property, is_available: updated.is_available } : property))
    const ownerListing = ownerProperties.find((property) => property.id === id)
    setAvailableProperties((items) => updated.is_available
      ? [...items.filter((property) => property.id !== id), ownerListing ? { ...ownerListing, is_available: true } : null].filter(Boolean)
      : items.filter((property) => property.id !== id))
  }
  async function handleDeleteProperty(id) {
    await deleteProperty(id)
    setOwnerProperties((items) => items.filter((property) => property.id !== id))
    setAvailableProperties((items) => items.filter((property) => property.id !== id))
    setSavedPropertyIds((items) => items.filter((item) => item !== id))
  }
  async function handleSavePreferences(preferences) {
    setFlatmatePreferences(preferences)
    await savePreferences(session.user.id, preferences)
  }

  if (booting) return <SplashScreen />
  if (recovering && supabase) return <ResetPassword onDone={() => { window.history.replaceState(null, '', window.location.pathname); setRecovering(false) }} />
  if (!session || !profile?.role) return <AuthGate onAuthenticated={onAuthenticated} initialError={authError} />

  const activeScreen = screenHistory[screenHistory.length - 1]
  if (dataError) console.warn(dataError)
  if (activeScreen.screen === 'welcome') return <><Home role={profile.role} onSelect={handleSelect} onLogout={logout} />{dataError && <div className="roomie-data-warning" role="alert">{dataError} Check the Supabase setup guide and SQL migration.</div>}</>
  if (activeScreen.screen === 'preview') return <FeaturePreview {...activeScreen} role={activeScreen.role} onBack={goBack} />

  const destination = destinations[activeScreen.screen]
  if (!destination || (profile.role === USER_ROLES.PROPERTY_OWNER
    ? destination.role !== USER_ROLES.PROPERTY_OWNER
    : !isFlatSeeker(profile.role) || destination.role === USER_ROLES.PROPERTY_OWNER)) {
    return <Home role={profile.role} onSelect={handleSelect} onLogout={logout} />
  }
  const Page = destination.page
  return <>{dataError && <div className="roomie-data-warning" role="alert">{dataError} Check the Supabase setup guide and SQL migration.</div>}<Page
    role={profile.role}
    onBack={goBack}
    onLogout={logout}
    onNavigate={navigateToPreview}
    onDiscover={activeScreen.screen === 'flatmates' ? navigateToFlatmateDiscovery : undefined}
    savedPropertyIds={savedPropertyIds}
    ownerProperties={ownerProperties}
    availableProperties={availableProperties}
    onCreateProperty={handleCreateProperty}
    onUpdateProperty={handleUpdateProperty}
    onSetAvailability={handleAvailability}
    onDeleteOwnerProperty={handleDeleteProperty}
    onToggleSavedProperty={toggleSavedProperty}
    savedFlatmateIds={savedFlatmateIds}
    onToggleSavedFlatmate={toggleSavedFlatmate}
    flatmatePreferences={flatmatePreferences}
    onSaveFlatmatePreferences={handleSavePreferences}
    userId={session.user.id}
  /></>
}

export default App
