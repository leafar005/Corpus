import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { first, sessionFor } from '../fixtures/supabase'

const headline = 'Comienza a registrar tus juegos ahora.'

test('la primera visita carga solo el fondo visible y detecta la sesión de otra pestaña', async ({
  context,
  page,
}) => {
  await catalogFixture(context)
  await page.setViewportSize({ width: 390, height: 844 })
  const paths: string[] = []
  page.on('request', (request) => paths.push(new URL(request.url()).pathname))
  await page.goto('/')
  const scene = page.locator('img[fetchpriority=high]')
  await expect(scene).toHaveAttribute('data-ready', 'true')
  expect(await scene.evaluate((img: HTMLImageElement) => img.currentSrc)).toMatch(/cyberpunk-portrait-.*\.webp$/)
  expect(paths.filter((path) => /\.(jpg|webp)$/.test(path))).toHaveLength(1)
  expect(paths.filter((path) => /\/(push|Home|AccountLayout|SessionLayout|TabLayout)-/.test(path))).toEqual([])
  const other = await context.newPage()
  await other.goto('/inicio')
  await other.evaluate((session) => localStorage.setItem('sb-supabase-auth-token', JSON.stringify(session)), sessionFor(first))
  await expect(page.getByText('Bienvenido, Ana')).toBeVisible()
  await other.close()
})

test('el invitado solo ve el banner y el acceso, sin desplazamiento ni menús', async ({ context, page }) => {
  const { state, account } = await catalogFixture(context)
  await page.addInitScript(() => localStorage.setItem('corpus.lastTab', '/buscar'))
  await page.goto('/')
  await expect(page).toHaveURL('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  const logo = hero.getByRole('img', { name: 'Corpus' })
  const title = hero.getByRole('heading', { name: headline })
  const login = hero.getByRole('link', { name: 'Iniciar sesión' })
  await expect(hero.locator('img[fetchpriority=high]').last()).toHaveAttribute('data-ready', 'true')
  await expect(login).toHaveAttribute('href', '/cuenta/entrar')
  await expect(page.getByRole('heading')).toHaveCount(1)
  await expect(page.locator('a, button')).toHaveCount(1)
  await expect(page.locator('main section')).toHaveCount(1)
  for (const [width, height] of [[1440, 900], [844, 390], [568, 320], [390, 844], [320, 568]] as const) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('nav, aside, header')).toHaveCount(0)
    await expect(logo).toBeInViewport({ ratio: 1 })
    const box = (await logo.boundingBox())!
    expect(box.y + box.height).toBeLessThan((await title.boundingBox())!.y)
    await expect(title).toBeInViewport({ ratio: 1 })
    await expect(login).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('End')
    const position = await page.evaluate(() => {
      window.scrollTo(0, 1000)
      const { scrollHeight, scrollWidth } = document.documentElement
      return { y: scrollY, height: scrollHeight, width: scrollWidth }
    })
    expect(position).toEqual({ y: 0, width, height })
  }
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations.map(item => item.id)).toEqual([])
  await login.click()
  await expect(page.getByLabel('Correo electrónico')).toBeVisible()
  await page.getByRole('link', { name: 'Volver al inicio' }).click()
  await expect(title).toBeVisible()
  expect(state.calls).toEqual([])
  expect(account.writes).toEqual([])
  expect(account.joins).toBe(0)
})

test('los formularios públicos conservan la apariencia local sin activar la cuenta', async ({ context, page }) => {
  const { state, account } = await catalogFixture(context)
  await page.addInitScript(() => {
    localStorage.setItem('flutter.theme_mode', '"dark"')
    localStorage.setItem('corpus.pureBlack.guest', '1')
  })
  await page.goto('/cuenta/entrar')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'black')
  const colors = page.locator('meta[name="theme-color"]')
  await expect(colors.first()).toHaveAttribute('content', '#000')
  await expect(colors.last()).toHaveAttribute('content', '#000')
  await page.getByRole('link', { name: 'Crear cuenta' }).click()
  await expect(page.getByLabel('Nombre de usuario')).toBeVisible()
  await page.getByRole('link', { name: 'Iniciar sesión' }).click()
  await page.getByRole('link', { name: 'He olvidado mi contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Recuperar contraseña' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'black')
  await page.getByRole('link', { name: 'Volver al inicio' }).click()
  await expect(page.getByRole('heading', { name: headline })).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')
  await expect(colors.first()).toHaveAttribute('content', '#121212')
  await expect(colors.last()).toHaveAttribute('content', '#ececef')
  expect(account.errors).toEqual([])
  expect(account.joins).toBe(0)
  expect(account.writes).toEqual([])
  expect(state.calls).toEqual([])
})

test('iniciar sesión desde el banner abre el inicio personal y recupera la navegación', async ({ context, page }) => {
  await catalogFixture(context)
  await page.goto('/inicio')
  await page.getByRole('link', { name: 'Iniciar sesión' }).click()
  await page.getByLabel('Correo electrónico').fill('ana@corpus.test')
  await page.getByLabel('Contraseña', { exact: true }).fill('prueba-corpus')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page).toHaveURL('/inicio')
  await expect(page.getByText('Bienvenido, Ana')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Pestañas de Corpus' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ofertas que terminan pronto' })).toBeVisible()
  await expect(page.getByRole('heading', { name: headline })).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, 100))
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
})

test('los enlaces directos sin sesión vuelven a Inicio sin consultar el catálogo', async ({ context, page }) => {
  const { state } = await catalogFixture(context)
  for (const path of [
    '/buscar?q=Horizonte', '/inicio/41', '/bundles/pack', '/actividad', '/mis-juegos', '/perfil/amigos',
    '/ajustes?seccion=apariencia', '/ajustes/integraciones', '/ajustes/notificaciones', '/informacion',
    '/cuenta', '/cuenta/correo', '/cuenta/contrasena', '/design/inputs', '/desconocido',
  ]) {
    await page.goto(path)
    await expect(page).toHaveURL('/inicio')
    await expect(page.getByRole('heading', { name: headline })).toBeVisible()
  }
  expect(state.calls).toEqual([])
})
