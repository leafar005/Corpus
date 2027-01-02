import { test, expect } from './browser'
import { socialFixture, current, comment } from '../fixtures/social'
import { libraryFixture } from '../fixtures/library'
import { first, mockSupabase } from '../fixtures/supabase'
import type { Page } from '@playwright/test'

test.use({ serviceWorkers: 'allow' })
test('la biblioteca sin red ofrece la última copia de lectura y se borra al salir', async ({ context, page, browserName }) => {
  await libraryFixture(context)
  // WebKit reenvía las peticiones del worker fuera de los interceptores de
  // Playwright. Completar la lectura ficticia antes de que tome el control.
  if (browserName === 'webkit') await page.addInitScript(() => {
    if (navigator.serviceWorker.controller || location.pathname !== '/mis-juegos') return
    const sw = navigator.serviceWorker
    const register = sw.register.bind(sw)
    const ready = new Promise<void>(resolve => window.addEventListener('fixture-ready', () => resolve(), { once: true }))
    sw.register = async (...args) => { await ready; return register(...args) }
  })
  await page.goto('/mis-juegos?vista=biblioteca')
  await expect(page.getByRole('link', { name: /Final Fantasy VII/ }).first()).toBeVisible({ timeout: 10000 })
  await page.evaluate(() => window.dispatchEvent(new Event('fixture-ready')))
  await ready(page)
  const saved = () => page.evaluate(() => new Promise<boolean>((resolve, reject) => {
    const request = indexedDB.open('corpus-library-v1:https://supabase.corpus.test')
    request.onsuccess = () => {
      const db = request.result
      const read = db.transaction('library').objectStore('library').get('current')
      read.onsuccess = () => { resolve(Boolean(read.result?.rows.length)); db.close() }
      read.onerror = () => reject(read.error)
    }
    request.onerror = () => reject(request.error)
  }))
  await expect.poll(saved).toBe(true)
  await cachedRoute(page)
  await context.setOffline(true)
  await context.unrouteAll({ behavior: 'wait' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Final Fantasy VII', { exact: true }).first()).toBeVisible()
  await expect(page.getByText(/Solo lectura · Copia del/)).toBeVisible()
  if (browserName === 'webkit') await page.evaluate(async () => (await navigator.serviceWorker.ready).unregister())
  await context.setOffline(false)
  await mockSupabase(context)
  await page.goto('/cuenta')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect.poll(saved).toBe(false)
})

const preferences = '/ajustes/notificaciones'
async function ready(page: Page) {
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, { timeout: 10000 })
  return page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => new URL(r.scope).pathname),
  )
}
const cachePaths = (page: Page) =>
  page.evaluate(async () => {
    const lists = await Promise.all(
      (await caches.keys()).map(async (key) => (await (await caches.open(key)).keys()).map((r) => r.url)),
    )
    return lists.flat()
  })
// Al activarse por primera vez, el worker aún está incorporando los módulos que
// la página cargó antes de tener controlador. Esperar también esa segunda fase.
async function cachedRoute(page: Page) {
  const resources = await page.evaluate(() =>
    performance.getEntriesByType('resource')
      .map(e => new URL(e.name).pathname)
      .filter(path => /^\/assets\/.*\.(js|css)$/.test(path)),
  )
  await expect.poll(async () => {
    const cached = new Set((await cachePaths(page)).map(u => new URL(u).pathname))
    return resources.filter(path => !cached.has(path))
  }).toEqual([])
  return resources
}
test('Instalación de la PWA, caché pública acotada y reinicio sin conexión', async ({
  page,
  context,
  browserName,
}) => {
  await socialFixture(context)
  const requests: string[] = []
  page.on('request', (req) => requests.push(req.url()))
  await page.goto('/ajustes')
  await page.getByRole('link', { name: 'Instalar Corpus' }).click()
  await expect(page.getByRole('heading', { name: 'Instalar Corpus' }).first()).toBeVisible()
  const portrait = { width: 390, height: 844 }
  await page.setViewportSize({ width: 844, height: 390 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.setViewportSize(portrait)
  if (browserName === 'webkit') {
    await expect(page.getByText(/En Safari/)).toBeVisible()
    await page.goto(preferences)
    await expect(page.getByText(/En Safari/)).toBeVisible()
    await page.goto('/ajustes')
  } else await page.getByRole('link', { name: 'Volver a ajustes' }).click()
  expect(await ready(page)).toEqual(['/'])
  const start = await cachePaths(page)
  expect(start.some((url) => url.includes('index.html'))).toBe(true)
  expect(start.some((url) => url.includes('/assets/logo_full_light-'))).toBe(true)
  expect(requests.some((url) => /\.(?:jpg|mp3|wav|webp)(?:$|\?)/.test(url))).toBe(false)
  expect(start.every((url) => !/\.(?:jpg|webp|mp3|wav)|splash|storage\/|auth\/|rest\//.test(url))).toBe(true)
  const resources = await cachedRoute(page)
  expect(resources.some((path) => path.includes('/Settings-'))).toBe(true)
  await context.setOffline(true)
  // Firefox aborta la navegación interceptada antes de que pueda resolverla el SW.
  // Quitamos los interceptores una vez cortada la red y dejamos el contexto sin conexión.
  if (browserName === 'firefox') await context.unrouteAll({ behavior: 'wait' })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByText(/Sin conexión\./).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Preferencias' })).toBeVisible()
})
test('una ruta profunda y el cierre de sesión mantienen fuera de la caché los datos privados', async ({
  page,
  context,
}) => {
  await socialFixture(context)
  await page.goto('/cuenta')
  await ready(page)
  await page.goto('/actividad/post/' + current)
  await expect(page.getByRole('main')).toBeVisible()
  await page.goto('/cuenta')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
  const stored = await cachePaths(page)
  expect(
    stored.every(
      (u) =>
        new URL(u).origin === new URL(page.url()).origin &&
        /^\/(?:index\.html|manifest\.webmanifest|icons\/|assets\/)/.test(new URL(u).pathname) &&
        !u.includes(first),
    ),
  ).toBe(true)
})
async function offerUpdate(page: Page) {
  await ready(page)
  // clientsClaim puede dar el control mientras el primer worker aún se está activando.
  // Simula una actualización sobre una instalación que ya ha terminado de arrancar.
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  // The first controller replays the route's untracked JS and CSS. Complete
  // that installation before replacing the worker with a second revision.
  await cachedRoute(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/firebase-messaging-sw.js?revision=2', { scope: '/' })
  })
  await expect(page.getByText(/Hay una actualización/)).toBeVisible()
}
test('actualizar espera al salir de la importación y conserva un solo registro', async ({ page, context }) => {
  await socialFixture(context)
  await page.goto('/ajustes/integraciones')
  await offerUpdate(page)
  await expect(page.getByRole('button', { name: 'Actualizar ahora' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Volver a ajustes' }).click()
  await expect(page.getByRole('heading', { name: 'Preferencias' })).toBeVisible()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Actualizar ahora' }).click()])
  expect(await ready(page)).toEqual(['/'])
  await expect(page.getByRole('heading', { name: 'Preferencias' })).toBeVisible()
})
test('la PWA recupera una activación perdida y respeta un editor abierto después del clic', async ({ page, context }) => {
  await socialFixture(context)
  await page.goto('/ajustes')
  await offerUpdate(page)
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await page.evaluate(() => {
    const send = ServiceWorker.prototype.postMessage
    ServiceWorker.prototype.postMessage = function (message, options?: StructuredSerializeOptions | Transferable[]) {
      if (message?.type === 'CORPUS_ACTIVATE') {
        const count = Number(sessionStorage.getItem('attempts')) + 1
        sessionStorage.setItem('attempts', String(count))
        if (count < 3) return
      }
      Reflect.apply(send, this, [message, options])
    }
  })
  const update = page.getByRole('button', { name: 'Actualizar ahora' })
  await update.click()
  await page.evaluate(() => document.body.appendChild(document.createElement('dialog')).showModal())
  // Keep the dialog open past the automatic retry window.
  await page.waitForTimeout(950)
  expect(await page.evaluate(() => sessionStorage.getItem('attempts'))).toBe('1')
  await page.evaluate(() => document.querySelector('dialog[open]')?.remove())
  await Promise.all([page.waitForEvent('load'), update.click()])
  expect(await ready(page)).toEqual(['/'])
  expect(await page.evaluate(() => sessionStorage.getItem('attempts'))).toBe('3')
})
test('un push produce una sola notificación y un clic abre el comentario en la pestaña existente', async ({
  context,
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Se inyecta el evento en el worker de Chromium')
  await socialFixture(context)
  await page.goto(preferences)
  await ready(page)
  const worker = context.serviceWorkers()[0]!
  const count = await worker.evaluate(
    async (payload) => {
      const scope = globalThis as unknown as ServiceWorkerGlobalScope
      const received: { title: string; data: unknown }[] = []
      scope.registration.showNotification = async (title, options) => {
        received.push({ title, data: options?.data })
      }
      const jobs: Promise<unknown>[] = []
      const waitUntil = (job: Promise<unknown>) => jobs.push(job)
      scope.dispatchEvent(Object.assign(new Event('push'), { data: { json: () => payload }, waitUntil }))
      await Promise.all(jobs)
      scope.dispatchEvent(
        Object.assign(new Event('notificationclick'), {
          notification: { data: received[0]?.data, close: () => {} },
          waitUntil,
        }),
      )
      await Promise.all(jobs)
      return received.map((n) => n.title)
    },
    { notification: { title: 'Prueba' }, data: { post_id: current, comment_id: comment } },
  )
  expect(count).toEqual(['Prueba'])
  await expect(page).toHaveURL('/actividad/post/' + current + '?comentario=' + comment)
  expect(context.pages()).toHaveLength(1)
  const cold = await worker.evaluate(async () => {
    const scope = globalThis as unknown as ServiceWorkerGlobalScope
    const windows: string[] = []
    Object.defineProperty(scope.clients, 'matchAll', { value: async () => [] })
    Object.defineProperty(scope.clients, 'openWindow', {
      value: async (path: string) => {
        windows.push(path)
        return null
      },
    })
    const jobs: Promise<unknown>[] = []
    scope.dispatchEvent(
      Object.assign(new Event('notificationclick'), {
        notification: { data: { game_id: -33 }, close: () => {} },
        waitUntil: (job: Promise<unknown>) => jobs.push(job),
      }),
    )
    await Promise.all(jobs)
    return windows
  })
  expect(cold).toEqual(['/buscar/-33'])
})
test('FCM web usa el registro raíz, envía la prueba al token propio y lo retira al salir', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Se simulan PushManager y FCM en Chromium')
  const { tables } = await socialFixture(context)
  tables.push_tokens = []
  const token = 'test-device-token'
  let sent = 0
  await context.addInitScript(() => {
    let permission = 'default'
    Object.defineProperty(Notification, 'permission', { get: () => permission })
    Object.defineProperty(Notification, 'requestPermission', {
      value: async () => {
        permission = 'granted'
        return permission
      },
    })
    let subscribed = false
    const subscription = {
      endpoint: 'https://push.corpus.test/subscription',
      getKey: () => new Uint8Array([9, 2, 4, 1]).buffer,
      unsubscribe: async () => {
        subscribed = false
        return true
      },
    }
    Object.defineProperty(PushManager.prototype, 'getSubscription', {
      value: async () => (subscribed ? subscription : null),
    })
    Object.defineProperty(PushManager.prototype, 'subscribe', {
      value: async () => {
        subscribed = true
        return subscription
      },
    })
  })
  await context.route('https://firebaseinstallations.googleapis.com/**', (r) =>
    r.fulfill({
      json: {
        fid: 'cpR8lCo9Xc1r2Jfpllp09s',
        refreshToken: 'fake',
        authToken: { token: 'fixture', expiresIn: '604800s' },
      },
    }),
  )
  await context.route('https://fcmregistrations.googleapis.com/**', (r) => r.fulfill({ json: { token } }))
  await context.route('**/functions/v1/send-test-notification', async (r) => {
    expect(r.request().postDataJSON()).toEqual({ token })
    sent++
    await r.fulfill({ json: { sent: 1, success: true } })
  })
  await page.goto(preferences)
  await ready(page)
  expect(await page.evaluate(() => Notification.permission)).toBe('default')
  await page.getByRole('button', { name: 'Activar avisos del sistema', exact: true }).click()
  await expect(page.getByText('Avisos activados.', { exact: true })).toBeVisible()
  expect(tables.push_tokens).toMatchObject([{ user_id: first, token, platform: 'web' }])
  expect(await ready(page)).toEqual(['/'])
  await page.getByRole('button', { name: 'Enviar prueba a este dispositivo' }).click()
  await expect(page.getByText('Prueba enviada a este dispositivo.')).toBeVisible()
  expect(sent).toBe(1)
  await page.goto('/ajustes?seccion=cuenta')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
  expect(tables.push_tokens).toHaveLength(0)
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('corpus.push.')))).toEqual(
    [],
  )
})
test('una sesión revocada retira el dispositivo antiguo y respeta otros proyectos', async ({ context, page }) => {
  await mockSupabase(context)
  await context.addInitScript((owner) => {
    const prior = JSON.stringify({ owner, token: 'expired' })
    localStorage.setItem('corpus.push.sb-supabase-auth-token', prior)
    localStorage.setItem('corpus.push.sb-second-auth-token', prior)
  }, first)
  await page.goto('/cuenta')
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('corpus.push.'))))
    .toEqual(['corpus.push.sb-second-auth-token'])
})
test('permiso denegado mantiene accesible la bandeja', async ({ context, page, browserName }) => {
  if (browserName === 'webkit')
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true })
      if (!('PushManager' in window)) Object.defineProperty(window, 'PushManager', { value: class {} })
      if (!('Notification' in window)) Object.defineProperty(window, 'Notification', { value: class {} })
    })
  await socialFixture(context)
  await context.addInitScript(() => Object.defineProperty(Notification, 'permission', { get: () => 'denied' }))
  await page.goto(preferences)
  await expect(page.getByText(/Permiso denegado/)).toBeVisible()
  await page.getByRole('link', { name: 'Ver bandeja' }).click()
  await expect(page).toHaveURL('/actividad/notificaciones')
})
