import { Capacitor, registerPlugin } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { Preferences } from '@capacitor/preferences'
import { supabase } from '../lib/supabase.js'

const TOKEN_KEY_PREFIX = 'roomie_fcm_token_'
const tokensByUser = new Map()
const NotificationSettings = registerPlugin('RoomieNotificationSettings')

const CHANNELS = [
  { id: 'messages', name: 'Messages', description: 'New ROOMIE messages', importance: 4, sound: 'default', vibration: true },
  { id: 'property_inquiries', name: 'Property Inquiries', description: 'Interest in your property listings', importance: 4, sound: 'default', vibration: true },
  { id: 'rent_offers', name: 'Rent Offers', description: 'ROOMIE rent offer updates', importance: 4, sound: 'default', vibration: true },
  { id: 'property_visits', name: 'Property Visits', description: 'ROOMIE property visit updates', importance: 4, sound: 'default', vibration: true },
  { id: 'general_updates', name: 'General Updates', description: 'Other ROOMIE updates', importance: 3, sound: 'default' },
]

let activePushUserId = null
let registeredPushUserId = null
let registrationTask = null
let registrationTaskUserId = null
let pushListeners = []
let channelsTask = null
let lastPushError = ''

function tokenPreferenceKey(userId) {
  return `${TOKEN_KEY_PREFIX}${userId}`
}

function reportPushError(error) {
  const reason = error instanceof Error ? error.name : 'PushError'
  lastPushError = 'Push notifications could not be initialized. ROOMIE is still usable.'
  if (import.meta.env.DEV) console.error('ROOMIE push notification operation failed:', reason)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('roomie-push-error', {
      detail: lastPushError,
    }))
  }
}

export async function getRoomiePushStatus() {
  if (Capacitor.getPlatform() !== 'android') {
    return {
      supported: false,
      permission: 'granted',
      notificationsEnabled: true,
      firebaseConfigured: false,
      canReceive: false,
      pushError: lastPushError,
    }
  }

  const [permission, nativeStatus] = await Promise.all([
    PushNotifications.checkPermissions(),
    NotificationSettings.checkStatus(),
  ])
  const permissionGranted = permission.receive === 'granted'
  return {
    supported: true,
    permission: permission.receive,
    notificationsEnabled: Boolean(nativeStatus.notificationsEnabled),
    firebaseConfigured: Boolean(nativeStatus.firebaseConfigured),
    canReceive: permissionGranted && Boolean(nativeStatus.notificationsEnabled),
    pushError: lastPushError,
  }
}

export async function requestRoomiePushPermission() {
  if (Capacitor.getPlatform() !== 'android') return getRoomiePushStatus()
  const permission = await PushNotifications.checkPermissions()
  if (permission.receive === 'granted' || permission.receive === 'denied') {
    return getRoomiePushStatus()
  }
  await PushNotifications.requestPermissions()
  return getRoomiePushStatus()
}

export async function openRoomieNotificationSettings() {
  if (Capacitor.getPlatform() !== 'android') return
  await NotificationSettings.openSettings()
}

async function saveDeviceToken(userId, token) {
  if (activePushUserId !== userId) return
  if (!supabase) throw new Error('Supabase is not configured for push registration.')
  const previousToken = tokensByUser.get(userId)
    || (await Preferences.get({ key: tokenPreferenceKey(userId) })).value
  if (activePushUserId !== userId) return
  if (previousToken && previousToken !== token) {
    const { error: removeError } = await supabase.rpc('roomie_remove_push_token', { p_token: previousToken })
    if (removeError) throw removeError
  }
  if (activePushUserId !== userId) return
  const { error } = await supabase.rpc('roomie_register_push_token', {
    p_token: token,
    p_platform: 'android',
  })
  if (error) throw error
  tokensByUser.set(userId, token)
  await Preferences.set({ key: tokenPreferenceKey(userId), value: token })
}

async function createNotificationChannels() {
  if (!channelsTask) {
    channelsTask = Promise.all(CHANNELS.map((channel) => PushNotifications.createChannel(channel)))
      .catch((error) => {
        channelsTask = null
        throw error
      })
  }
  await channelsTask
}

async function installPushListeners() {
  if (pushListeners.length) return
  const listeners = []
  try {
    listeners.push(await PushNotifications.addListener('registration', ({ value }) => {
      const userId = activePushUserId
      if (!userId) return
      void saveDeviceToken(userId, value).catch(reportPushError)
    }))
    listeners.push(await PushNotifications.addListener('registrationError', ({ error }) => {
      reportPushError(error)
    }))
    listeners.push(await PushNotifications.addListener('pushNotificationReceived', () => {
      // The in-app notification centre receives the same event through Supabase Realtime.
    }))
    pushListeners = listeners
  } catch (error) {
    await Promise.all(listeners.map((listener) => listener.remove()))
    throw error
  }
}

export async function registerRoomiePushNotifications(userId) {
  if (Capacitor.getPlatform() !== 'android' || !userId) return
  const status = await getRoomiePushStatus()
  if (!status.canReceive || !status.firebaseConfigured) return
  if (registeredPushUserId === userId) return
  if (registrationTask && registrationTaskUserId === userId) return registrationTask

  lastPushError = ''
  activePushUserId = userId
  registrationTaskUserId = userId
  try {
    registrationTask = (async () => {
      await createNotificationChannels()
      await installPushListeners()
      await PushNotifications.register()
      registeredPushUserId = userId
      let disposed = false
      return async () => {
        if (disposed) return
        disposed = true
        if (activePushUserId !== userId) return
        activePushUserId = null
        registeredPushUserId = null
        const listeners = pushListeners
        pushListeners = []
        await Promise.all(listeners.map((listener) => listener.remove()))
      }
    })()
    return await registrationTask
  } catch (error) {
    activePushUserId = null
    registeredPushUserId = null
    const listeners = pushListeners
    pushListeners = []
    await Promise.all(listeners.map((listener) => listener.remove()))
    reportPushError(error)
    throw error
  } finally {
    registrationTask = null
    registrationTaskUserId = null
  }
}

export async function registerRoomiePushActionListener(onAction) {
  if (Capacitor.getPlatform() !== 'android') return async () => {}
  const listener = await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
    onAction?.(notification.data || {})
  })
  return () => listener.remove()
}

export async function removeCurrentRoomiePushToken(userId) {
  if (!userId || Capacitor.getPlatform() !== 'android') return
  if (activePushUserId === userId) {
    activePushUserId = null
    registeredPushUserId = null
    const listeners = pushListeners
    pushListeners = []
    await Promise.all(listeners.map((listener) => listener.remove()))
  }
  if (!supabase) throw new Error('Supabase is not configured for push token removal.')
  const key = tokenPreferenceKey(userId)
  const token = tokensByUser.get(userId) || (await Preferences.get({ key })).value
  if (token) {
    const { error } = await supabase.rpc('roomie_remove_push_token', { p_token: token })
    if (error) throw error
  }
  tokensByUser.delete(userId)
  await Preferences.remove({ key })
}
