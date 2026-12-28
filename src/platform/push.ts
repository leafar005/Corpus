import { android, finishPush, pendingPush } from './session'
import { appleMobile, standalone, webRegistration } from './pwa'
import { getBackend, sessionKey } from '../data/backend'
import { deviceKey } from '../data/sessionKey'

type Device = { owner: string; token: string }
const key = deviceKey(sessionKey)
const changed = () => window.dispatchEvent(new Event('corpus:push'))
function current(): Device | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (typeof value?.owner === 'string' && typeof value.token === 'string' && value.token) return value
  } catch {
    /* Storage disabled. */
  }
}
export function deviceToken(owner: string) {
  const device = current()
  return device?.owner === owner ? device.token : undefined
}
export function availability() {
  if (android) return 'ready'
  if (appleMobile() && !standalone()) return 'install'
  if (!import.meta.env.PROD || !import.meta.env.VITE_FIREBASE_CONFIG) return 'unconfigured'
  if (
    !isSecureContext ||
    !('serviceWorker' in navigator) ||
    !('Notification' in window) ||
    !('PushManager' in window)
  )
    return 'unsupported'
  return Notification.permission === 'denied' ? 'denied' : 'ready'
}
async function ownerMatches(owner: string) {
  const { data } = await getBackend().auth.getSession()
  return !!owner && data.session?.user.id === owner
}
const retirementKey = (owner: string) => 'corpus.revocations.' + sessionKey + '.' + owner
async function fingerprint(token: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
}
function pendingRemovals(owner: string): string[] {
  try {
    const tokens = JSON.parse(localStorage.getItem(retirementKey(owner)) ?? '[]')
    if (Array.isArray(tokens)) return tokens.filter(t => typeof t === 'string' && t)
  } catch { /* No readable local queue. */ }
  return []
}
function setPending(owner: string, token: string, pending = true) {
  const tokens = new Set(pendingRemovals(owner))
  if (pending) tokens.add(token)
  else tokens.delete(token)
  const name = retirementKey(owner)
  if (tokens.size) localStorage.setItem(name, JSON.stringify([...tokens]))
  else localStorage.removeItem(name)
}
async function rememberRemoval(owner: string, token: string, pending = true) {
  setPending(owner, await fingerprint(token), pending)
}
async function remove(owner: string, token: string) {
  await rememberRemoval(owner, token)
  if (!(await ownerMatches(owner))) return
  const db = getBackend()
  const { data } = await db.from('push_tokens').delete().eq('user_id', owner).eq('token', token)
    .select('user_id').throwOnError()
  if (!data.length) {
    const check = await db.from('push_tokens').select('user_id').eq('user_id', owner).eq('token', token)
      .maybeSingle().throwOnError()
    if (check.data || !(await ownerMatches(owner))) throw new Error('No se pudo retirar el dispositivo.')
  }
  await rememberRemoval(owner, token, false)
}
let queue = Promise.resolve()
function serialize(work: () => Promise<void>) {
  const result = queue.then(async () => {
    if (navigator.locks) await navigator.locks.request(key, work)
    else await work()
  })
  queue = result.catch(() => {})
  return result
}
async function register(owner: string, rotated?: string) {
  if (!(await ownerMatches(owner))) return
  const before = current()
  if (rotated && before?.owner !== owner) return
  if (before && before.owner !== owner) {
    await rememberRemoval(before.owner, before.token)
    await forgetDevice()
  }
  const web = android ? undefined : await (await import('./webPush')).webToken()
  const token = rotated ?? web?.token ?? (await (await import('./android')).nativeToken())
  if (!token || !(await ownerMatches(owner))) throw new Error('Comprueba tu sesión.')
  const record = { user_id: owner, token, platform: android ? 'android' : 'web' }
  try {
    await getBackend().from('push_tokens').upsert(record, { onConflict: 'token' }).throwOnError()
  } catch (error) {
    // Never log a token, provider response, URL or the raw error message.
    try {
      if (await ownerMatches(owner)) {
        const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : ''
        const reason = /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(code) ? code : 'unknown'
        await getBackend()
          .from('client_error_log')
          .insert({
            user_id: owner,
            source: 'saveFcmToken',
            platform: android ? 'android' : 'web',
            message: 'push_tokens.upsert ' + reason,
          })
      }
    } catch {
      /* The original failure is still actionable if diagnostics are unavailable. */
    }
    throw error
  }
  if (!(await ownerMatches(owner))) return
  const retired = new Set([before?.owner === owner ? before.token : undefined, web?.previous])
  for (const old of retired) if (old && old !== token) await rememberRemoval(owner, old)
  await rememberRemoval(owner, token, false)
  localStorage.setItem(key, JSON.stringify({ owner, token }))
  changed()
  if (android) await finishPush(sessionKey)
  await web?.finish()
  for (const old of retired) {
    if (old && old !== token) await remove(owner, old)
  }
}
export async function enable(owner: string) {
  if (availability() !== 'ready') throw new Error('Avisos no disponibles.')
  // Request the web permission synchronously within the button's activation.
  const permission = android
    ? await (await import('./android')).nativePermission(true)
    : await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Activa las notificaciones en los ajustes del dispositivo.')
  await serialize(() => register(owner))
}
async function forgetDevice() {
  try {
    if (android) {
      await (await import('./android')).unregisterNative()
      await finishPush(sessionKey)
    } else if ('serviceWorker' in navigator && 'Notification' in window)
      await (await import('./webPush')).unregisterWeb()
  } finally {
    localStorage.removeItem(key)
    changed()
  }
}
async function removeDevice(owner: string) {
  const token = deviceToken(owner)
  if (!token) return
  try {
    await remove(owner, token)
  } finally {
    await forgetDevice()
  }
}
export async function disable(owner: string) {
  await serialize(() => removeDevice(owner))
}
export async function beforeLogout() {
  await serialize(async () => {
    const device = current()
    if (device) await removeDevice(device.owner)
    else if (android && (await pendingPush(sessionKey))) await forgetDevice()
  }).catch(() => {})
}
// A revoked session can disappear without going through the explicit logout button.
// Never revoke a newer session that signed in while this work was queued.
export function retireSignedOutDevice() {
  if (!android && !current()) return
  void serialize(async () => {
    const { data, error } = await getBackend().auth.getSession()
    if (error || data.session) return
    const stored = current()
    if (stored) await rememberRemoval(stored.owner, stored.token)
    if (stored || (android && (await pendingPush(sessionKey)))) await forgetDevice()
  }).catch(() => {})
}
export async function testPush(owner: string) {
  const token = deviceToken(owner)
  if (!token || !(await ownerMatches(owner))) throw new Error('Activa los avisos primero.')
  if (navigator.onLine !== false) {
    const functions = getBackend().functions
    let result = await functions.invoke('send-test-notification', { body: { token }, timeout: 15000 })
    if (result.response?.status === 404 && deviceToken(owner) === token && (await ownerMatches(owner))) {
      result = await functions.invoke('send-push-notification', {
        body: { tokens: [token], data: { type: 'test' } },
        timeout: 15000,
      })
    }
    if (!result.error && result.data?.sent === 1) return 'remote'
    // A timeout may already have delivered a push. Never send a second notification in that case.
    if (result.response?.status !== 404 && result.data?.sent !== 0)
      throw new Error('No se pudo confirmar la prueba.')
  }
  if (deviceToken(owner) !== token || !(await ownerMatches(owner))) throw new Error('Comprueba tu sesión.')
  const title = 'Corpus — Prueba local'
  const body = 'Este dispositivo puede mostrar avisos. El envío remoto sigue sin comprobarse.'
  if (android) await (await import('./android')).localTest(title, body)
  else await (await webRegistration()).showNotification(title, { body, data: { type: 'test' } })
  return 'local'
}
export function observePush(owner: string) {
  let last = 0
  const renew = (event?: Event) => {
    if (document.hidden || (event?.type !== 'online' && Date.now() - last < 30000)) return
    last = Date.now()
    void serialize(async () => {
      if (!(await ownerMatches(owner))) return
      const stored = current()
      for (const digest of pendingRemovals(owner)) {
        if (!stored || await fingerprint(stored.token) !== digest) {
          await getBackend().rpc('retire_push_token', {
            p_owner: owner, p_digest: digest,
          }).throwOnError()
        }
        setPending(owner, digest, false)
      }
      if (stored && stored.owner !== owner) {
        await rememberRemoval(stored.owner, stored.token)
        await forgetDevice()
        return
      }
      if (stored && availability() === 'denied') {
        await removeDevice(owner)
        return
      }
      if (availability() !== 'ready') return
      if (android) {
        if (!stored) {
          const previous = await pendingPush(sessionKey)
          if (!previous) return
          if (previous !== owner) {
            await forgetDevice()
            return
          }
        }
        if ((await (await import('./android')).nativePermission(false)) !== 'granted') {
          if (stored) await removeDevice(owner)
          else await forgetDevice()
          return
        }
      } else {
        if (Notification.permission !== 'granted') return
        if (!stored) {
          const legacy = await (await import('./webPush')).legacyRegistration()
          if (!legacy || !(await legacy.pushManager.getSubscription())) return
        }
      }
      await register(owner)
    }).catch(() => window.dispatchEvent(new Event('corpus:push-error')))
  }
  const rotate = (e: Event) => {
    const token = (e as CustomEvent).detail
    if (android && typeof token === 'string' && token)
      void serialize(() => register(owner, token)).catch(() =>
        window.dispatchEvent(new Event('corpus:push-error')),
      )
  }
  renew()
  window.addEventListener('corpus:token', rotate)
  window.addEventListener('corpus:resume', renew)
  window.addEventListener('online', renew)
  document.addEventListener('visibilitychange', renew)
  return () => {
    window.removeEventListener('corpus:token', rotate)
    window.removeEventListener('corpus:resume', renew)
    window.removeEventListener('online', renew)
    document.removeEventListener('visibilitychange', renew)
  }
}
