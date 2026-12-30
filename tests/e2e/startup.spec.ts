import { expect, test } from './browser'
import { mockSupabase, first } from '../fixtures/supabase'
import { libraryFixture, libraryState } from '../fixtures/library'
import hosting from '../../vercel.json' with { type: 'json' }

test('Android abierto procesa una vez el mismo enlace PKCE recibido por dos intents', async ({ context, page }) => {
  const api = await mockSupabase(context)
  await page.addInitScript(() => {
    // Simulate only Capacitor's bridge. The app listener, router, storage
    // adapter and PKCE client are the ones shipped in the production bundle.
    const values = new Map<string, string>()
    const plugin = (name: string, ...methods: string[]) => ({
      name, methods: methods.map(name => ({ name, rtype: name === 'addListener' ? 'callback' : 'promise' })),
    })
    Object.assign(window, {
      androidBridge: {},
      Capacitor: {
        getPlatform: () => 'android', isNativePlatform: () => true,
        PluginHeaders: [
          plugin('App', 'addListener', 'getLaunchUrl'),
          plugin('PushNotifications', 'addListener', 'createChannel'),
          plugin('LocalNotifications', 'addListener'),
          plugin('Preferences', 'get', 'set'),
          plugin('CorpusSession', 'storage', 'setTheme'),
        ],
        nativeCallback: (_name: string, _method: string, options: { eventName: string }, callback: unknown) => {
          if (options.eventName === 'appUrlOpen') Reflect.set(window, 'openIntent', callback)
          return options.eventName
        },
        nativePromise: async (name: string, method: string, options: { key: string; op: string; value: string }) => {
          if (name !== 'CorpusSession' || method !== 'storage') return {}
          const { key, op, value } = options
          if (op === 'get') return { value: values.get(key) }
          if (op === 'set') values.set(key, value)
          if (op === 'remove') values.delete(key)
          return {}
        },
      },
    })
  })
  await page.goto('/cuenta/recuperar')
  await page.getByLabel('Correo electrónico').fill('fixture@corpus.test')
  await page.getByRole('button', { name: 'Recuperar contraseña' }).click()
  await expect(page.getByRole('status')).toContainText('Revisa tu correo')
  await page.waitForFunction(() => typeof Reflect.get(window, 'openIntent') === 'function')
  await page.evaluate(() => {
    const open = Reflect.get(window, 'openIntent')
    open({ url: 'https://corpus-games.vercel.app/?code=valid' })
    open({ url: 'https://corpus-games.vercel.app/auth/confirmar?code=valid' })
  })
  await expect(page).toHaveURL('/cuenta/contrasena')
  await expect(page.getByLabel('Nueva contraseña')).toBeVisible()
  expect(api.verifiers).toHaveLength(1)
  expect(api.verifiers[0]).toBeTruthy()
})

test('si falta el router ofrece reintento sin recargas automáticas', async ({ context, page }) => {
  await mockSupabase(context)
  let documents = 0
  const errors: Error[] = []
  page.on('pageerror', error => errors.push(error))
  page.on('request', request => { if (request.resourceType() === 'document') documents++ })
  const chunk = '**/assets/routerApp-*.js'
  await page.route(chunk, route => route.fulfill({ status: 404, body: '' }))
  await page.goto('/cuenta/entrar')
  const retry = page.getByRole('button', { name: 'Reintentar' })
  await expect(retry).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('No se pudo cargar')
  await context.setOffline(true)
  await expect(retry).toBeEnabled()
  await page.unroute(chunk)
  await context.setOffline(false)
  expect(documents).toBe(1)
  await retry.click()
  await expect(page.getByLabel('Correo electrónico')).toBeVisible()
  expect(documents).toBe(2)
  expect(errors).toEqual([])
})

test('un fallo de precarga permite mantener un formulario abierto', async ({ context, page }) => {
  await mockSupabase(context)
  await page.goto('/cuenta/entrar')
  const email = page.getByLabel('Correo electrónico')
  await email.fill('fixture@corpus.test')
  await page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError')))
  await expect(page.getByRole('alert')).toContainText('Guarda tus cambios')
  await page.getByRole('button', { name: 'Más tarde' }).click()
  await expect(email).toHaveValue('fixture@corpus.test')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test('el botón de editar mantiene contraste sobre el banner en modo ' + colorScheme, async ({ context, page }) => {
    const state = libraryState()
    state.tables.users![0]!.banner_url = 'https://images.igdb.com/profile.jpg'
    await libraryFixture(context, first, state)
    await page.route('https://images.igdb.com/profile.jpg', route => route.fulfill({
      contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/></svg>',
    }))
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('/perfil')
    const edit = page.getByRole('button', { name: 'Editar perfil' })
    await expect(edit).toBeVisible()
    for (const action of ['reposo', 'focus', 'hover']) {
      if (action === 'focus') await edit.focus()
      if (action === 'hover') {
        await edit.blur()
        await edit.hover()
      }
      const ratio = await edit.evaluate(button => {
        const { backgroundColor, color } = getComputedStyle(button)
        const luminance = (rgb: string) => {
          if (!rgb.startsWith('rgb(')) throw Error('Se esperaba un color opaco')
          const [r, g, b] = rgb.match(/\d+/g)!.map(n => {
            const s = Number(n) / 255
            return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4
          })
          return .2126 * r! + .7152 * g! + .0722 * b!
        }
        const a = luminance(backgroundColor), b = luminance(color)
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05)
      })
      expect(ratio, action).toBeGreaterThanOrEqual(4.5)
    }
  })
}

for (const mode of ['Content-Security-Policy-Report-Only', 'Content-Security-Policy']) {
  test(mode + ' permite cargar el acceso y recuperar la contraseña', async ({ context, page }) => {
    await mockSupabase(context)
    const rule = hosting.headers.find(rule => rule.source === '/(.*)')!
    const policy = rule.headers.find(h => h.key === 'Content-Security-Policy')!.value
    // The local fixture has a reserved .test hostname rather than a live project.
    const value = policy.replaceAll('*.supabase.co', 'supabase.corpus.test')
    await page.route('**/cuenta/recuperar', async route => {
      const response = await route.fetch()
      await route.fulfill({ response, headers: { ...response.headers(), [mode]: value } })
    })
    const issues: string[] = []
    await page.exposeFunction('policyIssue', (directive: string) => issues.push(directive))
    await page.addInitScript(() => document.addEventListener('securitypolicyviolation', event => {
      Reflect.get(window, 'policyIssue')(event.effectiveDirective)
    }))
    await page.goto('/cuenta/recuperar')
    await page.getByLabel('Correo electrónico').fill('fixture@corpus.test')
    await page.getByRole('button', { name: 'Recuperar contraseña' }).click()
    await expect(page.getByRole('status')).toContainText('Revisa tu correo')
    expect(issues).toEqual([])
  })
}
