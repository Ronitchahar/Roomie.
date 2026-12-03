import { Capacitor } from '@capacitor/core'
import capacitorConfig from '../../capacitor.config.json'

export const ROOMIE_AUTH_CALLBACK_URL = `${capacitorConfig.appId}://auth/callback`

export function getAuthRedirectUrl() {
  return Capacitor.getPlatform() === 'android' ? ROOMIE_AUTH_CALLBACK_URL : window.location.origin
}
