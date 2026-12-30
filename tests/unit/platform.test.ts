import { describe, expect, it, vi, afterEach } from 'vitest'
import { appPath, foregroundNotificationId, nativeTarget, notification, pushTarget } from '../../src/platform/targets'
import { legacySettings } from '../../src/platform/session'
import { nativePermission, nativeToken, startAndroid, unregisterNative } from '../../src/platform/android'
import { webToken } from '../../src/platform/webPush'
const post = '11111111-2222-4333-8444-555555555555'
const comment = '11111111-2222-4333-8444-555555555556'
const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (input: unknown) => void>()
  const addListener = async (name: string, fn: (event: unknown) => void) => {
    handlers.set(name, fn)
  }
  const channel = vi.fn()
  const schedule = vi.fn(async () => {})
  const unregister = vi.fn()
  const minimize = vi.fn()
  const registration = { scope: 'https://corpus.test/' }
  const token = vi.fn(async (_: unknown, options: { serviceWorkerRegistration: { scope: string } }) =>
    options.serviceWorkerRegistration.scope === registration.scope ? 'new' : 'old',
  )
  return { handlers, addListener, channel, schedule, unregister, minimize, registration, token }
})
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: mocks.addListener,
    getLaunchUrl: () => ({ url: 'corpus://app/buscar/23' }),
    minimizeApp: mocks.minimize,
  },
}))
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    addListener: mocks.addListener,
    createChannel: mocks.channel,
    checkPermissions: async () => ({ receive: 'granted' }),
    requestPermissions: async () => ({ receive: 'denied' }),
    register: async () => mocks.handlers.get('registration')!({ value: 'updated' }),
    unregister: mocks.unregister,
    removeAllDeliveredNotifications: vi.fn(),
  },
}))
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    addListener: mocks.addListener,
    areEnabled: async () => ({ value: true }),
    schedule: mocks.schedule,
    removeAllDeliveredNotifications: vi.fn(),
  },
}))
vi.mock('../../src/platform/pwa', () => ({ webRegistration: async () => mocks.registration }))
vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }))
vi.mock('firebase/messaging', () => ({
  isSupported: async () => true,
  getMessaging: () => ({}),
  getToken: mocks.token,
}))
afterEach(() => vi.unstubAllGlobals())

describe('Destinos de Corpus', () => {
  it('preserva el post y el comentario, los juegos de Steam y los avisos de prueba', () => {
    expect(pushTarget({ post_id: post, review_id: comment, comment_id: comment })).toBe(
      '/actividad/post/' + post + '?comentario=' + comment,
    )
    expect(pushTarget({ review_id: post })).toBe('/actividad/resena/' + post)
    expect(pushTarget({ game_id: -42 })).toBe('/buscar/-42')
    expect(pushTarget({ type: 'new_bundle' })).toBe('/buscar')
    expect(pushTarget({ type: 'new_bundle', bundle_id: 'pack-123' })).toBe('/buscar/bundle/pack-123')
    const offer = notification({ data: { type: 'bundle_expiring', bundle_title: 'RPG & Acción' } })
    expect(pushTarget(offer.options.data)).toBe('/buscar?oferta=RPG+%26+Acci%C3%B3n')
    expect(pushTarget({ type: 'new_bundle', bundle_id: '../perfil' })).toBe('/buscar')
    expect(pushTarget({ type: 'test' })).toBe('/ajustes/notificaciones')
    expect(pushTarget({ post_id: '../../cuenta', targetUrl: 'https://otro.test' })).toBe(
      '/actividad/notificaciones',
    )
    const result = notification({
      notification: { title: 'Corpus', body: 'Partida' },
      data: { secret: 'privado', game_id: 1 },
      fcmMessageId: 'unique',
    })
    expect(result.options.tag).toBe('corpus-unique')
    expect(result.options.data).not.toHaveProperty('secret')
  })
  it('limita navegación a rutas, esquema y dominio propios', () => {
    expect(nativeTarget('https://corpus-games.vercel.app/?code=a')).toBe('/auth/confirmar?code=a')
    expect(nativeTarget('https://corpus-games.vercel.app/?error=expired')).toBe('/auth/confirmar?error=expired')
    expect(nativeTarget('https://corpus-games.vercel.app/#error_code=otp_expired')).toBe('/auth/confirmar#error_code=otp_expired')
    expect(nativeTarget('corpus://app/buscar/23')).toBe('/buscar/23')
    for (const path of [
      'https://otro.test/actividad',
      'corpus://app/auth/confirmar?code=a',
      'corpus://app/?refresh_token=fake',
      'corpus://app/#access_token=fake',
      'corpus://app/?code=fixture',
      'corpus://app//evil.test',
      'javascript:alert(1)',
      'corpus://app/../rest/v1/users',
    ])
      expect(nativeTarget(path)).toBeNull()
    for (const path of [
      '/assets/b.js',
      '/rest/v1/games',
      '/auth/v1/user',
      '/storage/v1/object',
      '/functions/v1/igdb-proxy',
      '/inicio-no-valido',
    ])
      expect(appPath(path)).toBe(false)
  })
})
describe('Actualización desde Flutter', () => {
  it('lee listas JSON y reserva cambios pendientes para el propietario original', () => {
    const values = {
      home_sections_order: 'VGhpcyBpcyB0aGUgcHJlZml4IGZvciBhIGxpc3Qu!["hero","genres_themes"]',
      theme_mode: 'dark',
      anticipated_countdown_style: 'full',
      user_settings_dirty: true,
      user_settings_pending_json: '{"theme_mode":"light","other":true}',
    }
    expect(legacySettings(values, true)).toMatchObject({
      values: {
        theme_mode: 'light',
        wishlist_countdown_style: 'full',
        home_sections_order: ['hero', 'genres_themes'],
      },
      pending: { theme_mode: 'light' },
    })
    expect(legacySettings(values, false)).toMatchObject({ values: { theme_mode: 'dark' }, pending: {} })
  })
  it('mantiene el registro FCM anterior hasta completar el alta en la raíz', async () => {
    const unsubscribe = vi.fn(),
      unregister = vi.fn()
    const legacy = {
      scope: 'https://corpus.test/firebase-cloud-messaging-push-scope',
      active: { scriptURL: 'https://corpus.test/firebase-messaging-sw.js' },
      pushManager: { getSubscription: async () => ({ unsubscribe }) },
      unregister,
    }
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations: async () => [legacy, mocks.registration] } })
    const migration = await webToken()
    expect(migration).toMatchObject({ token: 'new', previous: 'old' })
    expect(unregister).not.toHaveBeenCalled()
    await migration.finish()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(unregister).toHaveBeenCalledTimes(1)
  })
})
it('Android gestiona arranque, primer plano, clic, permisos, token, botón Atrás y reanudación', async () => {
  const go = vi.fn(),
    events = mocks.handlers
  const dispatchEvent = vi.fn()
  const onResize = vi.fn()
  vi.stubGlobal('window', { dispatchEvent, addEventListener: onResize, innerHeight: 160 })
  vi.stubGlobal('location', { pathname: '/inicio' })
  vi.stubGlobal('document', { querySelectorAll: () => [] })
  const back = vi.fn()
  vi.stubGlobal('history', { state: { idx: 0 }, length: 1, back })
  await startAndroid(go)
  const resize = onResize.mock.calls.find(([event]) => event === 'resize')![1]
  const scrollIntoView = vi.fn()
  const field = { matches: () => true, getBoundingClientRect: () => ({ top: 120, bottom: 170 }), scrollIntoView }
  vi.stubGlobal('document', { querySelectorAll: () => [], activeElement: field })
  resize()
  expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ block: 'center' }))
  field.getBoundingClientRect = () => ({ top: 70, bottom: 120 })
  resize()
  expect(scrollIntoView).toHaveBeenCalledOnce()
  events.get('appUrlOpen')!({ url: 'corpus://app/buscar/23' })
  expect(go).toHaveBeenCalledTimes(1)
  expect(go).toHaveBeenCalledWith('/buscar/23', false)
  expect(mocks.channel).toHaveBeenCalledWith(expect.objectContaining({ id: 'corpus_default' }))
  const message = { id: 'one', data: { post_id: post }, title: 'Actividad' }
  events.get('pushNotificationReceived')!(message)
  events.get('pushNotificationReceived')!(message)
  events.get('appStateChange')!({ isActive: false })
  events.get('pushNotificationReceived')!({ ...message, id: 'two' })
  expect(mocks.schedule).toHaveBeenCalledTimes(1)
  events.get('appStateChange')!({ isActive: true })
  expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'corpus:resume' }))
  events.get('localNotificationActionPerformed')!({ notification: { extra: message.data } })
  events.get('pushNotificationActionPerformed')!({ notification: message })
  expect(go).toHaveBeenCalledTimes(2)
  expect(go).toHaveBeenLastCalledWith('/actividad/post/' + post, false)
  events.get('backButton')!({ canGoBack: false })
  expect(mocks.minimize).toHaveBeenCalledOnce()
  vi.stubGlobal('location', { pathname: '/ajustes' })
  vi.stubGlobal('history', { state: { idx: 2 }, length: 3, back })
  events.get('backButton')!({ canGoBack: false })
  expect(back).toHaveBeenCalledOnce()
  vi.stubGlobal('history', { state: { idx: 0 }, length: 2, back })
  events.get('backButton')!({ canGoBack: true })
  expect(go).toHaveBeenLastCalledWith('/inicio', true)
  expect(back).toHaveBeenCalledOnce()
  expect(await nativePermission(true)).toBe('denied')
  expect(await nativeToken()).toBe('updated')
  events.get('registration')!({ value: 'rotated' })
  expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'corpus:token', detail: 'rotated' }))
  await unregisterNative()
  expect(mocks.unregister).toHaveBeenCalledOnce()
})
it('asigna y deduplica identificadores de aviso en primer plano incluso sin message.id', () => {
  const seen = new Set<string>()
  expect(foregroundNotificationId(undefined, seen, 1234)).toBe(1234)
  expect(foregroundNotificationId('', seen, 5678)).toBe(5678)
  expect(seen.size).toBe(0)
  const firstId = foregroundNotificationId('msg-1', seen, 1)
  expect(firstId).toBeGreaterThan(0)
  expect(foregroundNotificationId('msg-1', seen, 2)).toBeNull()
})
