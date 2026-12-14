import { initializeApp, getApp, getApps } from 'firebase/app'
import { getMessaging, isSupported, getToken, deleteToken } from 'firebase/messaging'
import { webRegistration } from './pwa'

const config = import.meta.env.VITE_FIREBASE_CONFIG
async function messaging() {
  if (!config || !(await isSupported())) throw new Error('Mensajería no disponible.')
  return getMessaging(getApps().length ? getApp() : initializeApp(config))
}
export async function legacyRegistration() {
  const registrations = await navigator.serviceWorker.getRegistrations()
  return registrations.find(
    (reg) =>
      new URL(reg.scope).pathname.replace(/\/$/, '') === '/firebase-cloud-messaging-push-scope' &&
      reg.active &&
      new URL(reg.active.scriptURL).pathname === '/firebase-messaging-sw.js',
  )
}
export async function webToken() {
  const instance = await messaging()
  const registration = await webRegistration()
  const old = await legacyRegistration()
  let previous: string | undefined
  if (old && (await old.pushManager.getSubscription())) {
    previous = await getToken(instance, { serviceWorkerRegistration: old, vapidKey: config.vapidKey }).catch(
      () => undefined,
    )
  }
  const token = await getToken(instance, { serviceWorkerRegistration: registration, vapidKey: config.vapidKey })
  return {
    token,
    previous,
    async finish() {
      if (old) {
        await (await old.pushManager.getSubscription())?.unsubscribe()
        await old.unregister()
      }
    },
  }
}
export async function unregisterWeb() {
  const reg = await navigator.serviceWorker.getRegistration('/')
  if (!reg) return
  try {
    if (Notification.permission === 'granted' && (await reg.pushManager.getSubscription())) {
      const instance = await messaging()
      await getToken(instance, { serviceWorkerRegistration: reg, vapidKey: config.vapidKey })
      await deleteToken(instance)
    }
  } finally {
    await (await reg.pushManager.getSubscription())?.unsubscribe()
    for (const item of await reg.getNotifications()) item.close()
  }
}
