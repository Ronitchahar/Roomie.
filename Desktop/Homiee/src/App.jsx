import { useCallback, useEffect, useRef, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import Home from './pages/Home.jsx'
import ExploreFlats from './pages/ExploreFlats.jsx'
import FindFlatmates from './pages/FindFlatmates.jsx'
import ListProperty from './pages/ListProperty.jsx'
import FeaturePreview from './pages/FeaturePreview.jsx'
import PropertyChats from './pages/PropertyChats.jsx'
import AuthGate from './components/AuthGate.jsx'
import FirstLaunchOnboarding from './components/FirstLaunchOnboarding.jsx'
import ResetPassword from './components/ResetPassword.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import BestieAssistant from './components/BestieAssistant.jsx'
import Logo from './components/Logo.jsx'
import { TabBar } from './components/ui/index.js'
import { getRoomiePushStatus, registerRoomiePushActionListener, registerRoomiePushNotifications, removeCurrentRoomiePushToken } from './services/roomiePush.js'
import { supabase, isSupabaseConfigured } from './lib/supabase.js'
import { getOrCreateProfile, getPreferences, listProperties, createProperty, deleteProperty, updateProperty, savePreferences, getSavedItems, toggleSavedItem, setPropertyAvailability, markPropertyInterested, listOwnerPropertyInterests, listInterestedPropertyIds, listPropertyConversations, updatePropertyInterestStatus, createReminderNotifications } from './services/roomieApi.js'
import { getInitialScreenForRole, isFlatSeeker, normalizeUserRole, USER_ROLES } from './utils/userRoles.js'
import { getUserFacingAuthError, getUserFacingError, logDevError, logRoomieAuthError } from './utils/authErrors.js'
import { createDefaultFlatmatePreferences } from './utils/flatmatePreferences.js'
import { getProfileCompletion } from './utils/profileCompletion.js'
import { handleNestedBack } from './utils/backNavigation.js'
import { ROOMIE_AUTH_CALLBACK_URL } from './utils/authRedirect.js'
import './styles/roleHomes.css'
import './styles/SplashScreen.css'

const destinations = {
  flats: { page: ExploreFlats, role: USER_ROLES.FLAT_SEEKER },
  flatmates: { page: FindFlatmates, role: USER_ROLES.FLAT_SEEKER },
  flatmateDiscovery: { page: FindFlatmates, role: USER_ROLES.FLAT_SEEKER },
  property: { page: ListProperty, role: USER_ROLES.PROPERTY_OWNER },
}
const PROPERTY_SWIPE_HISTORY_KEY = 'roomie-property-swipe-history'

function readPropertySwipeHistory() {
  try {
    const stored = window.localStorage.getItem(PROPERTY_SWIPE_HISTORY_KEY)
    if (!stored) return {}
    const parsed = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter(([, ids]) => (
      Array.isArray(ids) && ids.every((id) => typeof id === 'string')
    )))
  } catch (error) {
    logDevError('property swipe history load', error)
    return {}
  }
}

function SplashScreen() {
  return <main className="roomie-splash" aria-label="Loading ROOMIE"><div className="roomie-splash__brand"><Logo /></div><small>Find your place. Find your people.</small></main>
}

const TAB_ICONS = {
  welcome: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9.5V20h5.5v-5.5h3V20H19V9.5" />
    </svg>
  ),
  flats: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4" />
    </svg>
  ),
  flatmateDiscovery: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="8.5" r="3" />
      <circle cx="16.5" cy="9.5" r="2.25" />
      <path d="M3.5 19.5v-1.25a5.25 5.25 0 0 1 10.5 0v1.25M15 15a4 4 0 0 1 5.5 3.75v.75" />
    </svg>
  ),
  property: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="4" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="4" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="6.5" rx="1.5" />
    </svg>
  ),
  chats: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.5 11.5a8 8 0 0 1-8.25 8H7l-3.5 2v-5.15A8 8 0 0 1 4 11.5a8.25 8.25 0 0 1 16.5 0Z" />
      <path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01" />
    </svg>
  ),
  profile: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5a7 7 0 0 1 14 0" />
    </svg>
  ),
}

function getActiveTabId(screen, role) {
  if (screen === 'welcome') return role === USER_ROLES.PROPERTY_OWNER ? 'property' : 'welcome'
  if (screen === 'flats') return 'flats'
  if (screen === 'flatmates' || screen === 'flatmateDiscovery') return 'flatmateDiscovery'
  if (screen === 'property') return 'property'
  if (screen === 'chats') return 'chats'
  if (screen === 'profile' || screen === 'profileEdit') return 'profile'
  return null
}

function isTextInputElement(element) {
  if (!(element instanceof HTMLElement)) return false
  if (element.isContentEditable) return true
  if (element.tagName === 'TEXTAREA' || element.tagName === 'SELECT') return true
  if (element.tagName !== 'INPUT') return false
  const inputType = (element.getAttribute('type') || 'text').toLowerCase()
  return !['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'range', 'color'].includes(inputType)
}

function App() {
  const [booting, setBooting] = useState(true)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [screenHistory, setScreenHistory] = useState([{ screen: 'welcome', role: null }])
  const screenHistoryRef = useRef(screenHistory)
  const sessionRef = useRef(session)
  const [savedPropertyIds, setSavedPropertyIds] = useState([])
  const [interestedPropertyIds, setInterestedPropertyIds] = useState([])
  const [swipedPropertyIdsByUser, setSwipedPropertyIdsByUser] = useState(readPropertySwipeHistory)
  const swipedPropertyIdsByUserRef = useRef(swipedPropertyIdsByUser)
  const [savedFlatmateIds, setSavedFlatmateIds] = useState([])
  const [ownerProperties, setOwnerProperties] = useState([])
  const [ownerInterests, setOwnerInterests] = useState([])
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [pendingPushNotification, setPendingPushNotification] = useState(null)
  const [availableProperties, setAvailableProperties] = useState([])
  const [flatmatePreferences, setFlatmatePreferences] = useState(createDefaultFlatmatePreferences())
  const [hasPreferences, setHasPreferences] = useState(false)
  const [profileCompletionDismissed, setProfileCompletionDismissed] = useState(false)
  const [dataError, setDataError] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false)
  const [recovering, setRecovering] = useState(() => typeof window !== 'undefined' && /type=recovery/.test(window.location.hash))
  const authCallbackInProgressRef = useRef(false)
  function savePropertySwipeHistory(history) {
    swipedPropertyIdsByUserRef.current = history
    setSwipedPropertyIdsByUser(history)
    try {
      window.localStorage.setItem(PROPERTY_SWIPE_HISTORY_KEY, JSON.stringify(history))
    } catch (error) {
      logDevError('property swipe history save', error)
      setDataError(getUserFacingError(error, 'Swipe progress could not be saved on this device.'))
    }
  }
  const handlePushAction = useCallback((data) => {
    setPendingPushNotification({
      notification_type: data.notification_type || data.type,
      conversation_id: data.conversation_id || null,
      property_id: data.property_id || null,
    })
  }, [])

  const loadUserData = useCallback(async (userSession, userProfile) => {
    sessionRef.current = userSession
    setSession(userSession)
    setProfile(userProfile)
    setUnreadChatCount(0)
    setAuthError('')
    const initialScreen = getInitialScreenForRole(userProfile?.role)
    const nextHistory = initialScreen === 'welcome'
      ? [{ screen: 'welcome', role: userProfile?.role }]
      : [{ screen: 'welcome', role: userProfile?.role }, { screen: initialScreen, role: userProfile?.role }]
    screenHistoryRef.current = nextHistory
    setScreenHistory(nextHistory)
    if (nextHistory.length > 1) window.history.pushState({ roomieNavigation: true }, '', window.location.href)
    if (!userSession?.user || !isSupabaseConfigured) return
    try {
      const [owned, available, preferences, preferencesSaved] = await Promise.all([
        listProperties({ ownerId: userSession.user.id }),
        listProperties(),
        getPreferences(userSession.user.id),
        getSavedItems(userSession.user.id),
      ])
      const availablePropertyIds = new Set(available.map((property) => property.id))
      setSavedPropertyIds(preferencesSaved
        .filter((item) => item.item_type === 'property' && availablePropertyIds.has(item.item_id))
        .map((item) => item.item_id))
      if (isFlatSeeker(userProfile?.role)) {
        const interestedIds = await listInterestedPropertyIds(userSession.user.id)
        setInterestedPropertyIds(interestedIds.filter((id) => availablePropertyIds.has(id)))
      } else {
        setInterestedPropertyIds([])
      }
      setSavedFlatmateIds(preferencesSaved.filter((item) => item.item_type === 'profile').map((item) => item.item_id))
      setOwnerProperties(owned)
      setAvailableProperties(available.filter((property) => property.owner_id !== userSession.user.id))
      if (normalizeUserRole(userProfile?.role) === USER_ROLES.PROPERTY_OWNER) {
        try {
          setOwnerInterests(await listOwnerPropertyInterests())
        } catch (interestError) {
          setOwnerInterests([])
          logDevError('owner property interests load', interestError)
        }
      } else {
        setOwnerInterests([])
      }
      setFlatmatePreferences(preferences || createDefaultFlatmatePreferences())
      setHasPreferences(Boolean(preferences))
      setDataError('')
    } catch (error) {
      logDevError('user data load', error)
      setDataError(getUserFacingError(error, 'There was a problem loading data. Please try again in a moment.'))
    }
  }, [])

  const handleAuthCallback = useCallback(async (rawUrl) => {
    if (!supabase || authCallbackInProgressRef.current) return
    let callbackUrl
    try {
      callbackUrl = new URL(rawUrl)
    } catch {
      return
    }
    const expectedCallback = new URL(ROOMIE_AUTH_CALLBACK_URL)
    if (callbackUrl.protocol !== expectedCallback.protocol
      || callbackUrl.hostname !== expectedCallback.hostname
      || callbackUrl.pathname !== expectedCallback.pathname) return

    authCallbackInProgressRef.current = true
    const params = new URLSearchParams(callbackUrl.search)
    new URLSearchParams(callbackUrl.hash.slice(1)).forEach((value, key) => {
      if (!params.has(key)) params.set(key, value)
    })
    const type = params.get('type') || 'signup'
    const callbackError = params.get('error_description') || params.get('error')
    if (callbackError) {
      const expired = /expired|invalid|already used/i.test(callbackError)
      setAuthError(type === 'recovery'
        ? 'This password reset link is invalid or has expired. Please request a new password reset link.'
        : expired
          ? 'This verification link is invalid or has expired. Please request a new verification email.'
          : 'Email verification could not be completed. Please request a new verification email.')
      setAuthNotice('')
      authCallbackInProgressRef.current = false
      return
    }

    try {
      let callbackSession
      const code = params.get('code')
      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) throw error
        callbackSession = data.session
      } else {
        const accessToken = params.get('access_token')
        const refreshToken = params.get('refresh_token')
        if (!accessToken || !refreshToken) throw new Error('Authentication callback did not include a session.')
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })
        if (error) throw error
        callbackSession = data.session
      }
      if (!callbackSession) throw new Error('Authentication callback returned no session.')

      if (type === 'recovery') {
        setAuthError('')
        setAuthNotice('')
        setRecovering(true)
        return
      }

      const userProfile = await getOrCreateProfile(callbackSession.user)
      const normalizedRole = normalizeUserRole(userProfile?.role)
      if (!userProfile || !normalizedRole) throw new Error('Could not verify the account profile.')
      await loadUserData(callbackSession, { ...userProfile, role: normalizedRole })
      setAuthNotice('Email verified successfully. You are now signed in.')
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('ROOMIE authentication callback failed:', error instanceof Error ? error.name : 'AuthCallbackError')
      }
      setAuthError('Could not complete authentication. The link may be invalid or expired. Please request a new link and try again.')
      setAuthNotice('')
    } finally {
      authCallbackInProgressRef.current = false
    }
  }, [loadUserData])

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || !supabase) return undefined
    let active = true
    let appUrlListener
    CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      if (active) void handleAuthCallback(url)
    }).then((listener) => {
      if (active) appUrlListener = listener
      else void listener.remove()
    }).catch((error) => {
      logDevError('authentication deep-link listener', error)
    })
    CapacitorApp.getLaunchUrl().then((launch) => {
      if (active && launch?.url) void handleAuthCallback(launch.url)
    }).catch((error) => {
      logDevError('authentication cold-start link', error)
    })
    return () => {
      active = false
      if (appUrlListener) void appUrlListener.remove()
    }
  }, [handleAuthCallback])

  const refreshUnreadChatCount = useCallback(async () => {
    try {
      const conversations = await listPropertyConversations()
      setUnreadChatCount(conversations.reduce((total, conversation) => total + Number(conversation.unread_count || 0), 0))
    } catch (error) {
      logDevError('unread chat count refresh', error)
      setDataError(getUserFacingError(error, 'Chats could not be refreshed. Please try again in a moment.'))
    }
  }, [])

  useEffect(() => {
    window.history.replaceState({ roomieRoot: true }, '', window.location.href)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    let maxHeight = window.innerHeight
    const syncKeyboardState = () => {
      const activeInput = isTextInputElement(document.activeElement)
      if (!activeInput) maxHeight = window.innerHeight
      const viewportHeight = window.visualViewport?.height || window.innerHeight
      const viewportShrunk = viewportHeight < maxHeight * 0.78
      const nativeInputFocused = Capacitor.isNativePlatform() && activeInput
      setIsKeyboardOpen(viewportShrunk || nativeInputFocused)
    }
    const handleFocusChange = () => window.setTimeout(syncKeyboardState, 40)
    window.visualViewport?.addEventListener('resize', syncKeyboardState)
    document.addEventListener('focusin', handleFocusChange)
    document.addEventListener('focusout', handleFocusChange)
    return () => {
      window.visualViewport?.removeEventListener('resize', syncKeyboardState)
      document.removeEventListener('focusin', handleFocusChange)
      document.removeEventListener('focusout', handleFocusChange)
    }
  }, [])

  useEffect(() => {
    let active = true
    let cleanup = () => {}
    registerRoomiePushActionListener(handlePushAction).then((dispose) => {
      if (active) cleanup = dispose
      else void dispose()
    }).catch((error) => {
      if (import.meta.env.DEV) {
        console.error('ROOMIE could not listen for push notification taps:', error instanceof Error ? error.name : 'PushActionError')
      }
    })
    return () => {
      active = false
      cleanup()
    }
  }, [handlePushAction])

  useEffect(() => {
    if (!session?.user?.id) return undefined
    let active = true
    let syncingPush = false
    let cleanup
    let appStateListener
    const syncPush = async () => {
      if (syncingPush) return
      syncingPush = true
      try {
        const status = await getRoomiePushStatus()
        if (!active || !status.canReceive || !status.firebaseConfigured) return
        const dispose = await registerRoomiePushNotifications(session.user.id)
        if (active && dispose) cleanup = dispose
        else if (!active && dispose) await dispose()
      } catch (error) {
        if (import.meta.env.DEV) console.error('ROOMIE push setup failed:', error instanceof Error ? error.name : 'PushError')
      } finally {
        syncingPush = false
      }
    }
    void syncPush()
    CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) void syncPush()
    }).then((listener) => {
      if (active) appStateListener = listener
      else void listener.remove()
    }).catch((error) => {
      if (import.meta.env.DEV) console.error('ROOMIE could not observe app resume:', error instanceof Error ? error.name : 'AppStateError')
    })
    void createReminderNotifications().catch((error) => {
      logDevError('reminder notifications refresh', error)
    })
    return () => {
      active = false
      if (appStateListener) void appStateListener.remove()
      if (cleanup) void cleanup()
    }
  }, [session?.user?.id])

  useEffect(() => {
    function handlePopState() {
      if (handleNestedBack()) {
        window.history.pushState({ roomieNavigation: true }, '', window.location.href)
        return
      }
      const currentHistory = screenHistoryRef.current
      if (currentHistory.length > 1) {
        const nextHistory = currentHistory.slice(0, -1)
        screenHistoryRef.current = nextHistory
        setScreenHistory(nextHistory)
        const previousScroll = nextHistory[nextHistory.length - 1]?.scrollY || 0
        window.requestAnimationFrame(() => window.scrollTo(0, previousScroll))
      } else if (!sessionRef.current) {
        window.history.pushState({ roomieAuthRoot: true }, '', window.location.href)
      }
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined
    let active = true
    let backButtonListener
    CapacitorApp.addListener('backButton', () => {
      if (handleNestedBack()) return
      if (screenHistoryRef.current.length > 1) {
        window.history.back()
        return
      }
      void CapacitorApp.exitApp()
    }).then((listener) => {
      if (active) backButtonListener = listener
      else void listener.remove()
    }).catch((error) => {
      logDevError('Android back-button listener', error)
    })
    return () => {
      active = false
      if (backButtonListener) void backButtonListener.remove()
    }
  }, [])

  useEffect(() => {
    if (!session?.user?.id) {
      return undefined
    }
    const initialRefresh = window.setTimeout(refreshUnreadChatCount, 0)
    const timer = window.setInterval(refreshUnreadChatCount, 8000)
    return () => {
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
    }
  }, [session?.user?.id, refreshUnreadChatCount])

  useEffect(() => {
    let alive = true
    async function initialize() {
      let onboardingComplete = false
      let completionBannerDismissed = false
      let restoredSession = false
      let sessionRestoreFailed = false
      try {
        try {
          onboardingComplete = (await Preferences.get({ key: 'roomie_onboarding_complete' })).value === 'true'
        } catch (error) {
          logDevError('onboarding status read', error)
          setAuthError('Could not check onboarding status. Please sign in to continue.')
          onboardingComplete = true
        }
        try {
          completionBannerDismissed = (await Preferences.get({ key: 'roomie_profile_completion_dismissed' })).value === 'true'
        } catch (error) {
          logDevError('profile completion preference restore', error)
          if (alive) setDataError('Could not restore the profile reminder setting. You can update your details from Profile.')
        }
        try {
          if (supabase) {
            const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
            if (sessionError) throw sessionError
            if (sessionData.session) {
              restoredSession = true
              const userProfile = await getOrCreateProfile(sessionData.session.user)
              const normalizedRole = normalizeUserRole(userProfile?.role)
              if (alive && userProfile && normalizedRole) await loadUserData(sessionData.session, { ...userProfile, role: normalizedRole })
              else if (alive) {
                setAuthError('Could not load this account profile. Please try again or contact support.')
                setSession(null)
                setProfile(null)
              }
            }
          }
        } catch (error) {
          sessionRestoreFailed = true
          if (alive) {
            logRoomieAuthError('session/profile restoration', error)
            setAuthError(getUserFacingAuthError(error))
            setSession(null)
            setProfile(null)
          }
        }
      } finally {
        if (alive) {
          setProfileCompletionDismissed(completionBannerDismissed)
          setShowOnboarding(!onboardingComplete && !restoredSession && !sessionRestoreFailed)
          setBooting(false)
        }
      }
    }
    initialize()
    const { data: listener } = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') {
        sessionRef.current = null
        setSession(null)
        setProfile(null)
        setUnreadChatCount(0)
        setPendingPushNotification(null)
        const rootHistory = [{ screen: 'welcome', role: null }]
        screenHistoryRef.current = rootHistory
        setScreenHistory(rootHistory)
        window.history.replaceState({ roomieAuthRoot: true }, '', window.location.href)
      }
    }) || { data: { subscription: { unsubscribe() {} } } }
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [loadUserData])

  async function onAuthenticated(nextSession, nextProfile) {
    await loadUserData(nextSession, nextProfile)
  }

  async function completeOnboarding() {
    try {
      await Preferences.set({ key: 'roomie_onboarding_complete', value: 'true' })
      setShowOnboarding(false)
      setAuthError('')
    } catch (error) {
      logDevError('onboarding status save', error)
      setAuthError('Could not save onboarding status. Please try again.')
    }
  }

  async function dismissProfileCompletion() {
    try {
      await Preferences.set({ key: 'roomie_profile_completion_dismissed', value: 'true' })
      setProfileCompletionDismissed(true)
    } catch (error) {
      logDevError('profile completion reminder dismiss', error)
      setDataError('Could not save the reminder setting. Please try again.')
    }
  }

  async function logout() {
    if (supabase) {
      try {
        await removeCurrentRoomiePushToken(sessionRef.current?.user?.id)
      } catch (error) {
        if (import.meta.env.DEV) console.warn('ROOMIE push token cleanup failed during logout:', error instanceof Error ? error.name : 'PushError')
      }
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    }
    sessionRef.current = null
    setSession(null); setProfile(null); setOwnerProperties([]); setAvailableProperties([])
    setUnreadChatCount(0)
    setPendingPushNotification(null)
    setAuthError('')
    setAuthNotice('')
    const rootHistory = [{ screen: 'welcome', role: null }]
    screenHistoryRef.current = rootHistory
    setScreenHistory(rootHistory)
    window.history.replaceState({ roomieAuthRoot: true }, '', window.location.href)
  }

  const pushScreen = useCallback((destination) => {
    const currentHistory = screenHistoryRef.current
    const currentScreen = currentHistory[currentHistory.length - 1]
    const nextScreen = typeof destination === 'string'
      ? { screen: destination, role: currentScreen.role }
      : { ...destination, role: destination.role || currentScreen.role }
    const nextHistory = [
      ...currentHistory.slice(0, -1),
      { ...currentScreen, scrollY: window.scrollY },
      nextScreen,
    ]
    window.history.pushState({ roomieNavigation: true }, '', window.location.href)
    screenHistoryRef.current = nextHistory
    setScreenHistory(nextHistory)
  }, [])

  function handleSelect(screen) {
    if (screen === 'flatmates') {
      navigateToFlatmateDiscovery()
      return
    }
    const destination = destinations[screen]
    if (!destination || !profile?.role) return
    if (profile.role === USER_ROLES.PROPERTY_OWNER && screen !== 'property') return
    if (isFlatSeeker(profile.role) && screen === 'property') return
    pushScreen({ screen, role: destination.role })
  }

  function navigateToPreview(preview) {
    pushScreen({ screen: 'preview', ...preview })
  }
  function navigateToProfile() {
    const activeScreen = screenHistoryRef.current[screenHistoryRef.current.length - 1]?.screen
    if (activeScreen === 'profile' || activeScreen === 'profileEdit') return
    pushScreen('profile')
  }
  function navigateToProfileEdit(field) {
    pushScreen({ screen: 'profileEdit', focusField: field })
  }
  function navigateToFlatmateDiscovery() {
    if (!isFlatSeeker(profile?.role)) return
    pushScreen('flatmateDiscovery')
  }
  const navigateToChats = useCallback((notificationOrConversationId) => {
    let conversationId = typeof notificationOrConversationId === 'string'
      ? notificationOrConversationId
      : null
    let participantHint = null
    let destinationScreen = 'chats'
    if (notificationOrConversationId && typeof notificationOrConversationId === 'object') {
      const notification = notificationOrConversationId
      conversationId = notification.conversation_id || null
      if (conversationId && notification.participant_name) {
        participantHint = {
          participant_id: notification.participant_id || null,
          participant_name: notification.participant_name,
          participant_avatar_url: notification.participant_avatar_url || null,
          participant_profile: notification.participant_profile || null,
        }
      }
      if (!conversationId && notification.notification_type === 'profile_saved') {
        destinationScreen = 'flatmateDiscovery'
      } else if (!conversationId && ['flatmate_match', 'profile_complete', 'profile_incomplete'].includes(notification.notification_type)) {
        destinationScreen = 'profile'
      } else if (!conversationId && ['property_match', 'listing_summary'].includes(notification.notification_type)) {
        destinationScreen = 'flats'
      } else if (!conversationId && ['visit_reminder', 'rent_offer_pending'].includes(notification.notification_type)) {
        destinationScreen = 'chats'
      } else if (!conversationId && notification.property_id) {
        destinationScreen = normalizeUserRole(profile?.role) === USER_ROLES.PROPERTY_OWNER
          ? 'property'
          : 'flats'
      }
    }

    if (destinationScreen !== 'chats') {
      pushScreen(destinationScreen)
      return
    }
    const currentHistory = screenHistoryRef.current
    const currentScreen = currentHistory[currentHistory.length - 1]
    if (currentScreen?.screen === 'chats') {
      if (conversationId && (currentScreen.initialConversationId !== conversationId || participantHint)) {
        const nextHistory = [...currentHistory.slice(0, -1), {
          ...currentScreen,
          initialConversationId: conversationId,
          ...(participantHint ? { initialParticipant: participantHint } : {}),
        }]
        screenHistoryRef.current = nextHistory
        setScreenHistory(nextHistory)
      }
      return
    }
    pushScreen({
      screen: 'chats',
      ...(conversationId ? { initialConversationId: conversationId } : {}),
      ...(participantHint ? { initialParticipant: participantHint } : {}),
    })
  }, [profile?.role, pushScreen])
  useEffect(() => {
    if (!pendingPushNotification || !session?.user?.id || !profile?.role) return
    const timer = window.setTimeout(() => {
      navigateToChats(pendingPushNotification)
      setPendingPushNotification(null)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [navigateToChats, pendingPushNotification, profile?.role, session?.user?.id])
  function goBack() {
    if (handleNestedBack()) return
    if (screenHistoryRef.current.length > 1) window.history.back()
  }
  async function toggleSavedProperty(id) {
    const currentlySaved = savedPropertyIds.includes(id)
    setSavedPropertyIds((saved) => currentlySaved ? saved.filter((item) => item !== id) : [...saved, id])
    try {
      await toggleSavedItem(session.user.id, 'property', id, !currentlySaved)
    } catch (error) {
      setSavedPropertyIds((saved) => currentlySaved
        ? saved.includes(id) ? saved : [...saved, id]
        : saved.filter((item) => item !== id))
      logDevError('property save toggle', error)
      setDataError(getUserFacingError(error, 'Could not save the property. Please try again.'))
    }
  }
  async function handleMarkPropertyInterested(id) {
    await markPropertyInterested(id)
    setInterestedPropertyIds((ids) => ids.includes(id) ? ids : [id, ...ids])
  }
  function handlePropertySwiped(id) {
    const userId = session?.user?.id
    if (!userId) return
    const history = swipedPropertyIdsByUserRef.current
    const swipedIds = history[userId] || []
    if (swipedIds.includes(id)) return
    savePropertySwipeHistory({ ...history, [userId]: [...swipedIds, id] })
  }
  function handleResetPropertySwipes() {
    const userId = session?.user?.id
    if (!userId) return
    savePropertySwipeHistory({ ...swipedPropertyIdsByUserRef.current, [userId]: [] })
  }
  async function handleUpdatePropertyInterestStatus(interestId, status) {
    await updatePropertyInterestStatus(interestId, status)
    setOwnerInterests((interests) => interests.map((interest) => (
      interest.interest_id === interestId ? { ...interest, status } : interest
    )))
  }
  async function toggleSavedFlatmate(id) {
    const currentlySaved = savedFlatmateIds.includes(id)
    const nextSaved = !currentlySaved
    setSavedFlatmateIds((saved) => currentlySaved ? saved.filter((item) => item !== id) : [...saved, id])
    try {
      await toggleSavedItem(session.user.id, 'profile', id, nextSaved)
    } catch (error) {
      setSavedFlatmateIds((saved) => currentlySaved ? [...saved, id] : saved.filter((item) => item !== id))
      logDevError('flatmate save toggle', error)
      setDataError(getUserFacingError(error, 'Could not save the profile. Please try again.'))
    }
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
    await savePreferences(session.user.id, preferences)
    setFlatmatePreferences(preferences)
    setHasPreferences(true)
    setProfile((current) => ({ ...current, preferences: { ...current?.preferences, lifestyle: preferences.lifestyle || [] } }))
  }
  function handleProfileUpdated(updatedProfile) {
    setProfile(updatedProfile)
  }

  if (booting) return <SplashScreen />
  if (recovering && supabase) return <ResetPassword onDone={() => { window.history.replaceState(null, '', window.location.pathname); setRecovering(false) }} />
  if (showOnboarding) return <FirstLaunchOnboarding onComplete={completeOnboarding} error={authError} />
  if (!session || !profile?.role) return <AuthGate key={authError || authNotice || 'auth'} onAuthenticated={onAuthenticated} initialError={authError} initialMessage={authNotice} />

  const activeScreen = screenHistory[screenHistory.length - 1]
  const profileCompletion = getProfileCompletion(profile, session.user.email, flatmatePreferences, hasPreferences)
  const bestie = <BestieAssistant key={session.user.id} />
  if (dataError && import.meta.env.DEV) console.warn(dataError)

  const isOwner = normalizeUserRole(profile.role) === USER_ROLES.PROPERTY_OWNER
  const activeTabId = getActiveTabId(activeScreen.screen, profile.role)
  const tabItems = isOwner
    ? [
        { id: 'property', label: 'Dashboard', icon: TAB_ICONS.property },
        { id: 'chats', label: 'Chats', icon: TAB_ICONS.chats, badge: unreadChatCount },
        { id: 'profile', label: 'Profile', icon: TAB_ICONS.profile },
      ]
    : [
        { id: 'welcome', label: 'Home', icon: TAB_ICONS.welcome },
        { id: 'flats', label: 'Flats', icon: TAB_ICONS.flats },
        { id: 'flatmateDiscovery', label: 'Flatmates', icon: TAB_ICONS.flatmateDiscovery },
        { id: 'chats', label: 'Chats', icon: TAB_ICONS.chats, badge: unreadChatCount },
        { id: 'profile', label: 'Profile', icon: TAB_ICONS.profile },
      ]

  function handleTabSelect(tabId) {
    if (tabId === activeTabId) return
    if (tabId === 'chats') {
      navigateToChats()
      return
    }
    if (tabId === 'profile') {
      navigateToProfile()
      return
    }
    if (tabId === 'flats') {
      handleSelect('flats')
      return
    }
    if (tabId === 'flatmateDiscovery') {
      navigateToFlatmateDiscovery()
      return
    }
    if (tabId === 'property') {
      handleSelect('property')
      return
    }
    if (tabId === 'welcome') {
      if (screenHistoryRef.current.length === 2 && screenHistoryRef.current[0]?.screen === 'welcome') {
        goBack()
      } else {
        pushScreen('welcome')
      }
    }
  }

  let screenContent = null
  if (activeScreen.screen === 'welcome') {
    screenContent = <><Home
      role={profile.role}
      userId={session.user.id}
      profile={profile}
      profileCompletion={profileCompletion}
      profileCompletionDismissed={profileCompletionDismissed}
      onDismissProfileCompletion={dismissProfileCompletion}
      onProfile={navigateToProfile}
      onChat={navigateToChats}
      unreadChatCount={unreadChatCount}
      onSelect={handleSelect}
    />{dataError && <div className="roomie-data-warning" role="alert">{dataError}</div>}</>
  } else if (activeScreen.screen === 'profile' || activeScreen.screen === 'profileEdit') {
    screenContent = <ProfilePage
      key={activeScreen.screen}
      profile={profile}
      user={session.user}
      preferences={hasPreferences ? flatmatePreferences : null}
      hasPreferences={hasPreferences}
      isEditing={activeScreen.screen === 'profileEdit'}
      focusField={activeScreen.focusField}
      onBack={goBack}
      onEdit={navigateToProfileEdit}
      onProfileUpdated={handleProfileUpdated}
      onSaveFlatmatePreferences={handleSavePreferences}
      onLogout={logout}
      onChat={navigateToChats}
      onProfile={navigateToProfile}
      unreadChatCount={unreadChatCount}
      dataError={dataError}
    />
  } else if (activeScreen.screen === 'preview') {
    screenContent = <FeaturePreview {...activeScreen} role={activeScreen.role} userId={session.user.id} profile={profile} onProfile={navigateToProfile} onChat={navigateToChats} unreadChatCount={unreadChatCount} onBack={goBack} />
  } else if (activeScreen.screen === 'chats') {
    screenContent = <PropertyChats role={profile.role} userId={session.user.id} profile={profile} initialConversationId={activeScreen.initialConversationId} initialParticipant={activeScreen.initialParticipant} onProfile={navigateToProfile} unreadChatCount={unreadChatCount} onUnreadChatCountChange={refreshUnreadChatCount} onBack={goBack} onChat={navigateToChats} />
  } else {
    const destination = destinations[activeScreen.screen]
    if (!destination || (profile.role === USER_ROLES.PROPERTY_OWNER
      ? destination.role !== USER_ROLES.PROPERTY_OWNER
      : !isFlatSeeker(profile.role) || destination.role === USER_ROLES.PROPERTY_OWNER)) {
      screenContent = <Home role={profile.role} userId={session.user.id} profile={profile} profileCompletion={profileCompletion} profileCompletionDismissed={profileCompletionDismissed} onDismissProfileCompletion={dismissProfileCompletion} onProfile={navigateToProfile} onChat={navigateToChats} unreadChatCount={unreadChatCount} onSelect={handleSelect} />
    } else {
      const Page = destination.page
      screenContent = <>{dataError && <div className="roomie-data-warning" role="alert">{dataError}</div>}<Page
        role={profile.role}
        userId={session.user.id}
        profile={profile}
        profileCompletion={profileCompletion}
        profileCompletionDismissed={profileCompletionDismissed}
        onDismissProfileCompletion={dismissProfileCompletion}
        onProfile={navigateToProfile}
        onBack={goBack}
        onChat={navigateToChats}
        unreadChatCount={unreadChatCount}
        onUnreadChatCountChange={refreshUnreadChatCount}
        onNavigate={navigateToPreview}
        onDiscover={activeScreen.screen === 'flatmates' ? navigateToFlatmateDiscovery : undefined}
        savedPropertyIds={savedPropertyIds}
        interestedPropertyIds={interestedPropertyIds}
        swipedPropertyIds={swipedPropertyIdsByUser[session.user.id] || []}
        onPropertySwiped={handlePropertySwiped}
        onResetPropertySwipes={handleResetPropertySwipes}
        ownerProperties={ownerProperties}
        availableProperties={availableProperties}
        onCreateProperty={handleCreateProperty}
        onUpdateProperty={handleUpdateProperty}
        onSetAvailability={handleAvailability}
        onDeleteOwnerProperty={handleDeleteProperty}
        onToggleSavedProperty={toggleSavedProperty}
        onMarkPropertyInterested={handleMarkPropertyInterested}
        ownerInterests={ownerInterests}
        onUpdatePropertyInterestStatus={handleUpdatePropertyInterestStatus}
        savedFlatmateIds={savedFlatmateIds}
        onToggleSavedFlatmate={toggleSavedFlatmate}
        onSaveFlatmatePreferences={handleSavePreferences}
      /></>
    }
  }

  const showTabBar = !isKeyboardOpen

  return (
    <div className={`roomie-app-shell${showTabBar ? ' roomie-has-tabbar' : ''}`}>
      {authNotice && <div className="roomie-data-warning" role="status">{authNotice}</div>}
      {screenContent}
      {showTabBar && (
        <TabBar
          items={tabItems}
          activeId={activeTabId}
          onSelect={handleTabSelect}
        />
      )}
      {bestie}
    </div>
  )
}

export default App
