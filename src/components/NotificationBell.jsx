import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { App as CapacitorApp } from '@capacitor/app'
import { supabase } from '../lib/supabase.js'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../services/roomieApi.js'
import {
  getRoomiePushStatus,
  openRoomieNotificationSettings,
  registerRoomiePushNotifications,
  requestRoomiePushPermission,
} from '../services/roomiePush.js'
import { registerBackHandler } from '../utils/backNavigation.js'
import { getUserFacingError, logDevError } from '../utils/authErrors.js'

function NotificationBell({ userId, onChat }) {
  const [notificationState, setNotificationState] = useState({
    userId: null,
    notifications: [],
    loading: false,
    error: '',
  })
  const [isOpen, setIsOpen] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [popoverPosition, setPopoverPosition] = useState(null)
  const [pushStatus, setPushStatus] = useState(null)
  const [pushError, setPushError] = useState('')
  const [pushBusy, setPushBusy] = useState(false)
  const notifications = notificationState.userId === userId ? notificationState.notifications : []
  const loading = Boolean(userId) && (notificationState.userId !== userId || notificationState.loading)
  const error = notificationState.userId === userId ? notificationState.error : ''
  const buttonRef = useRef(null)
  const popoverRef = useRef(null)
  const closeTimerRef = useRef(null)

  const updatePopoverPosition = useCallback(() => {
    const button = buttonRef.current
    if (!button) return
    const bounds = button.getBoundingClientRect()
    const margin = 12
    const width = Math.max(0, Math.min(340, window.innerWidth - margin * 2))
    const left = Math.min(
      Math.max(margin, bounds.right - width),
      window.innerWidth - width - margin,
    )
    const panelHeight = Math.min(390, Math.max(0, window.innerHeight - margin * 2))
    let top = bounds.bottom + 8
    if (top + panelHeight > window.innerHeight - margin) {
      top = Math.max(margin, bounds.top - panelHeight - 8)
    }
    setPopoverPosition({
      top,
      left,
      width,
      maxHeight: Math.max(0, Math.min(390, window.innerHeight - top - margin)),
    })
  }, [])

  const closePopover = useCallback(() => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    setIsClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false)
      setIsClosing(false)
      closeTimerRef.current = null
    }, 140)
  }, [])

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
  }, [])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    let appStateListener
    const refreshStatus = async () => {
      try {
        const status = await getRoomiePushStatus()
        if (active) {
          setPushStatus(status)
          if (status.pushError) setPushError(status.pushError)
        }
      } catch (statusError) {
        if (active) setPushError('Could not check notification settings. ROOMIE is still usable.')
        if (import.meta.env.DEV) {
          console.error('ROOMIE notification permission check failed:', statusError instanceof Error ? statusError.name : 'PushError')
        }
      }
    }
    const handlePushError = (event) => {
      if (active) setPushError(event.detail || 'Push notifications could not be initialized. ROOMIE is still usable.')
    }
    void refreshStatus()
    window.addEventListener('roomie-push-error', handlePushError)
    CapacitorApp.addListener('appStateChange', ({ isActive: appIsActive }) => {
      if (appIsActive) void refreshStatus()
    }).then((listener) => {
      if (active) appStateListener = listener
      else void listener.remove()
    }).catch((listenerError) => {
      if (import.meta.env.DEV) {
        console.error('ROOMIE could not observe notification settings changes:', listenerError instanceof Error ? listenerError.name : 'AppStateError')
      }
    })
    return () => {
      active = false
      window.removeEventListener('roomie-push-error', handlePushError)
      if (appStateListener) void appStateListener.remove()
    }
  }, [userId])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    const refresh = async () => {
      try {
        const rows = await listNotifications(userId)
        if (active) {
          setNotificationState({
            userId,
            notifications: [...new Map(rows.map((notification) => [notification.id, notification])).values()],
            loading: false,
            error: '',
          })
        }
      } catch (loadError) {
        logDevError('notifications fetch', loadError)
        if (active) {
          setNotificationState((current) => ({
            userId,
            notifications: current.userId === userId ? current.notifications : [],
            loading: false,
            error: getUserFacingError(loadError, 'Notifications could not be loaded. Please try again in a moment.'),
          }))
        }
      }
    }
    const initialRefresh = window.setTimeout(() => { void refresh() }, 0)
    const timer = window.setInterval(() => { void refresh() }, 30000)
    const channel = supabase?.channel(`roomie-notifications-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`,
      }, () => { void refresh() })
      .subscribe((status) => {
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && import.meta.env.DEV) {
          console.warn('ROOMIE live notifications are unavailable; periodic refresh remains active.')
        }
      })
    return () => {
      active = false
      window.clearTimeout(initialRefresh)
      window.clearInterval(timer)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [userId])

  useEffect(() => {
    if (!isOpen) return undefined
    updatePopoverPosition()
    const handleViewportChange = () => updatePopoverPosition()
    const handleOutsidePointerDown = (event) => {
      if (buttonRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return
      closePopover()
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closePopover()
    }
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('scroll', handleViewportChange, true)
    document.addEventListener('pointerdown', handleOutsidePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    const unregisterBackHandler = registerBackHandler(() => {
      closePopover()
      return true
    })
    return () => {
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('scroll', handleViewportChange, true)
      document.removeEventListener('pointerdown', handleOutsidePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      unregisterBackHandler()
    }
  }, [closePopover, isOpen, updatePopoverPosition])

  async function openNotification(notification) {
    if (!notification.read_at) {
      try {
        await markNotificationRead(userId, notification.id)
        setNotificationState((current) => current.userId === userId
          ? {
            ...current,
            notifications: current.notifications.map((item) => item.id === notification.id
              ? { ...item, read_at: new Date().toISOString() }
              : item),
          }
          : current)
      } catch (markError) {
        logDevError('notification mark read', markError)
        setNotificationState((current) => current.userId === userId
          ? { ...current, error: getUserFacingError(markError, 'Could not update the notification. Please try again.') }
          : current)
        return
      }
    }
    closePopover()
    onChat?.(notification)
  }

  async function markAllRead() {
    if (!unreadCount) return
    try {
      await markAllNotificationsRead(userId)
      const readAt = new Date().toISOString()
      setNotificationState((current) => current.userId === userId
        ? {
          ...current,
          notifications: current.notifications.map((item) => item.read_at ? item : { ...item, read_at: readAt }),
        }
        : current)
    } catch (markError) {
      logDevError('notifications mark all read', markError)
      setNotificationState((current) => current.userId === userId
        ? { ...current, error: getUserFacingError(markError, 'Could not update the notifications. Please try again.') }
        : current)
    }
  }

  async function managePushNotifications() {
    if (!pushStatus || pushBusy) return
    const retryPushSetup = pushStatus.canReceive && pushStatus.firebaseConfigured && Boolean(pushError)
    setPushError('')
    setPushBusy(true)
    try {
      const canRequest = ['prompt', 'prompt-with-rationale'].includes(pushStatus.permission)
      if (canRequest) {
        const status = await requestRoomiePushPermission()
        setPushStatus(status)
        if (status.canReceive && status.firebaseConfigured) {
          await registerRoomiePushNotifications(userId)
        }
      } else if (!pushStatus.canReceive) {
        await openRoomieNotificationSettings()
      } else if (retryPushSetup) {
        await registerRoomiePushNotifications(userId)
      } else {
        await openRoomieNotificationSettings()
      }
    } catch (pushOperationError) {
      setPushError('Could not update notification settings. ROOMIE is still usable.')
      if (import.meta.env.DEV) {
        console.error('ROOMIE notification settings action failed:', pushOperationError instanceof Error ? pushOperationError.name : 'PushError')
      }
    } finally {
      setPushBusy(false)
    }
  }

  function togglePopover() {
    if (isOpen && !isClosing) {
      closePopover()
      return
    }
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = null
    setIsClosing(false)
    setIsOpen(true)
  }

  const unreadCount = notifications.filter((notification) => !notification.read_at).length
  const canRequestPushPermission = ['prompt', 'prompt-with-rationale'].includes(pushStatus?.permission)
  const canRetryPushSetup = pushStatus?.canReceive && pushStatus.firebaseConfigured && Boolean(pushError)

  return (
    <div className="roomie-notifications">
      <button
        ref={buttonRef}
        className="roomie-notification-tab"
        type="button"
        aria-expanded={isOpen}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        onClick={togglePopover}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        <span>Alerts</span>
        {unreadCount > 0 && <span className="roomie-chat-tab__badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
      </button>
      {isOpen && popoverPosition && createPortal(
        <section
          ref={popoverRef}
          className={`roomie-notification-popover${isClosing ? ' is-closing' : ''}`}
          style={popoverPosition}
          role="region"
          aria-label="Notifications"
        >
          <div className="roomie-notification-popover__heading">
            <div>
              <strong>Notifications</strong>
              <span>{unreadCount} unread</span>
            </div>
            <button type="button" onClick={() => void markAllRead()} disabled={!unreadCount || loading}>
              Mark all as read
            </button>
          </div>
          <div className="roomie-notification-popover__content">
            {pushStatus?.supported && (
              <div className="roomie-notification-settings" aria-live="polite">
                <p>
                  {!pushStatus.canReceive
                    ? 'Push notifications are disabled. ROOMIE in-app alerts remain available; enable push in Android settings when you want device alerts.'
                    : !pushStatus.firebaseConfigured
                    ? 'Push notifications are not available on this device right now. You will still receive alerts in the app.'
                    : 'Push notifications are enabled. Android channel sound and vibration preferences are controlled in system settings.'}
                </p>
                {pushError && <p className="roomie-notification-popover__error" role="alert">{pushError}</p>}
                {pushStatus.supported && (
                  <button type="button" onClick={() => void managePushNotifications()} disabled={pushBusy}>
                    {pushBusy
                      ? 'Updating…'
                      : canRequestPushPermission
                      ? 'Enable push notifications'
                      : !pushStatus.canReceive
                      ? 'Open Android notification settings'
                      : canRetryPushSetup
                      ? 'Retry push setup'
                      : 'Manage Android notification settings'}
                  </button>
                )}
              </div>
            )}
            {error && <p className="roomie-notification-popover__error" role="alert">{error}</p>}
            {loading ? (
              <p className="roomie-notification-popover__empty" role="status">Loading notifications…</p>
            ) : notifications.length === 0 ? (
              <p className="roomie-notification-popover__empty">No notifications yet.</p>
            ) : (
              <div className="roomie-notification-list">
                {notifications.map((notification) => (
                  <button
                    type="button"
                    className={`roomie-notification${notification.read_at ? '' : ' is-unread'}`}
                    key={notification.id}
                    onClick={() => openNotification(notification)}
                  >
                    <span className="roomie-notification__avatar">
                      {notification.actor_avatar_url
                        ? <img src={notification.actor_avatar_url} alt="" />
                        : <span aria-hidden="true">{notification.actor_name?.trim().charAt(0)?.toUpperCase() || 'R'}</span>}
                    </span>
                    <span className="roomie-notification__copy">
                      <strong>{notification.actor_name
                        ? `${notification.actor_name} · ${notification.title}`
                        : notification.title}</strong>
                      <span>{notification.body}</span>
                      <time dateTime={notification.created_at}>{new Date(notification.created_at).toLocaleString()}</time>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>,
        document.body,
      )}
    </div>
  )
}

export default NotificationBell
