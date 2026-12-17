import { App } from '@capacitor/app'
import { PushNotifications as push } from '@capacitor/push-notifications'
import { LocalNotifications as local } from '@capacitor/local-notifications'
import { nativeTarget, pushTarget } from './targets'

const channelId = 'corpus_default'
let registering: ((value: string) => void) | undefined
let failed: (() => void) | undefined
const foreground = new Set<string>()
let active = true
export async function nativePermission(request: boolean) {
  const { receive } = await (request ? push.requestPermissions() : push.checkPermissions())
  if (receive === 'granted' && !(await local.areEnabled()).value) return 'denied'
  return receive
}
export async function nativeToken() {
  if ((await nativePermission(false)) !== 'granted') throw new Error('Permiso denegado.')
  return new Promise<string>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer)
      registering = undefined
      failed = undefined
    }
    const fail = () => {
      finish()
      reject(new Error('Android no pudo registrar los avisos.'))
    }
    const timer = setTimeout(fail, 20000)
    registering = (value) => {
      finish()
      resolve(value)
    }
    failed = fail
    void push.register().catch(fail)
  })
}
export async function unregisterNative() {
  await push.unregister()
  await push.removeAllDeliveredNotifications()
  await local.removeAllDeliveredNotifications()
}
export async function localTest(title: string, body: string) {
  await local.schedule({
    notifications: [{ id: 9999, channelId, title, body, extra: { type: 'test' } }],
  })
}

export async function startAndroid(navigate: (url: string, replace?: boolean) => void) {
  // With adjustResize the IME can cover a field that was focused before rotation.
  const revealField = () => {
    const field = document.activeElement
    if (!field?.matches('input, textarea, [contenteditable="true"]')) return
    const { top, bottom } = field.getBoundingClientRect()
    const viewport = window.visualViewport
    const start = viewport?.offsetTop ?? 0
    if (top < start || bottom > start + (viewport?.height ?? window.innerHeight)) {
      field.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    }
  }
  window.addEventListener('resize', revealField)
  window.visualViewport?.addEventListener('resize', revealField)
  let last = '',
    lastAt = 0
  const open = (path: string | null) => {
    if (!path || (path === last && Date.now() - lastAt < 1500)) return
    last = path
    lastAt = Date.now()
    navigate(path, path.startsWith('/auth/confirmar'))
  }
  await App.addListener('appUrlOpen', ({ url }) => open(nativeTarget(url)))
  const launch = await App.getLaunchUrl()
  if (launch?.url) open(nativeTarget(launch.url))
  await App.addListener('backButton', () => {
    const dialog = Array.from(document.querySelectorAll('dialog[open]')).at(-1)
    if (dialog) {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      return
    }
    // WebView can report canGoBack=false for routes opened by consecutive native intents.
    // Only traverse entries created inside this router, including those deep links.
    if (history.state?.idx > 0 && history.length > 1) history.back()
    else if (location.pathname !== '/inicio') navigate('/inicio', true)
    else void App.minimizeApp()
  })
  await App.addListener('appStateChange', (event) => {
    active = event.isActive
    if (active) window.dispatchEvent(new Event('corpus:resume'))
  })
  await push.addListener('pushNotificationActionPerformed', ({ notification }) =>
    open(pushTarget(notification.data)),
  )
  await local.addListener('localNotificationActionPerformed', ({ notification }) =>
    open(pushTarget(notification.extra)),
  )
  await push.addListener('registration', ({ value }) => {
    if (registering) registering(value)
    else window.dispatchEvent(new CustomEvent('corpus:token', { detail: value }))
  })
  await push.addListener('registrationError', () => failed?.())
  await push.addListener('pushNotificationReceived', (message) => {
    if (!active || foreground.has(message.id)) return
    foreground.add(message.id)
    if (foreground.size > 100) foreground.delete(foreground.values().next().value!)
    const id = Array.from(message.id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) & 0x7fffffff, 7) || 1
    void local
      .schedule({
        notifications: [
          { id, channelId, title: message.title || 'Corpus', body: message.body || '', extra: message.data },
        ],
      })
      .catch(() => {})
  })
  await push.createChannel({
    id: channelId,
    name: 'Corpus',
    description: 'Actividad, comentarios y ofertas',
    importance: 4,
    vibration: true,
  })
}
