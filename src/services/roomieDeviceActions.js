import { Browser } from '@capacitor/browser'
import { Capacitor, registerPlugin } from '@capacitor/core'

const RoomieDeviceActions = registerPlugin('RoomieDeviceActions')

export async function openExternalGoogleMapsDirections(url) {
  if (Capacitor.isNativePlatform()) {
    try {
      return await RoomieDeviceActions.openDirections({ url })
    } catch {
      await Browser.open({ url })
      return { target: 'in_app_browser' }
    }
  }

  const popup = typeof window !== 'undefined'
    ? window.open(url, '_blank', 'noopener,noreferrer')
    : null
  if (popup) return { target: 'browser_tab' }

  try {
    await Browser.open({ url })
    return { target: 'browser_plugin' }
  } catch {
    if (typeof window !== 'undefined') {
      window.location.assign(url)
      return { target: 'window_location' }
    }
    throw new Error('Could not open Google Maps directions.')
  }
}

export async function openAndroidAppSettings() {
  if (!Capacitor.isNativePlatform()) return false
  await RoomieDeviceActions.openAppSettings()
  return true
}

export async function openAndroidLocationSettings() {
  if (!Capacitor.isNativePlatform()) return false
  await RoomieDeviceActions.openLocationSettings()
  return true
}
