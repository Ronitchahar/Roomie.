import { useEffect, useState } from 'react'
import Logo from './Logo.jsx'
import NotificationBell from './NotificationBell.jsx'

const THEME_OVERRIDE_STORAGE_KEY = 'roomie-theme-override'

function getInitialThemeOverride() {
  try {
    const savedOverride = window.localStorage.getItem(THEME_OVERRIDE_STORAGE_KEY)
    if (savedOverride === 'light' || savedOverride === 'dark') return savedOverride
  } catch (error) {
    console.warn('Theme override could not be restored.', error)
  }

  return null
}

function getSystemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function Header({ onChat, userId, onProfile }) {
  const [themeOverride, setThemeOverride] = useState(getInitialThemeOverride)
  const [systemTheme, setSystemTheme] = useState(getSystemTheme)
  const theme = themeOverride || systemTheme

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    if (!window.matchMedia) return undefined

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const updateSystemTheme = () => setSystemTheme(mediaQuery.matches ? 'dark' : 'light')
    updateSystemTheme()
    if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', updateSystemTheme)
    else mediaQuery.addListener(updateSystemTheme)

    return () => {
      if (mediaQuery.removeEventListener) mediaQuery.removeEventListener('change', updateSystemTheme)
      else mediaQuery.removeListener(updateSystemTheme)
    }
  }, [])

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    try {
      window.localStorage.setItem(THEME_OVERRIDE_STORAGE_KEY, nextTheme)
    } catch (error) {
      console.warn('Theme override could not be saved.', error)
    }
    setThemeOverride(nextTheme)
  }

  return (
    <header className="welcome-header">
      <Logo />
      <div className="roomie-header-actions">
        <NotificationBell userId={userId} onChat={onChat} />
        {onProfile && (
          <button
            className="roomie-theme-toggle"
            type="button"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            aria-pressed={theme === 'dark'}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20.2 15.2A8.5 8.5 0 0 1 8.8 3.8 8.5 8.5 0 1 0 20.2 15.2Z" />
              </svg>
            )}
          </button>
        )}
      </div>
    </header>
  )
}

export default Header
