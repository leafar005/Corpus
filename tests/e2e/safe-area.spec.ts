import type { Locator } from '@playwright/test'
import { expect, test } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { socialFixture } from '../fixtures/social'

const inset = 59
const viewport = { width: 390, height: 844 }
test.use({ viewport, reducedMotion: 'reduce', colorScheme: 'dark' })

test.beforeEach(async ({ page }) => {
  // Playwright emula el tamaño del iPhone, pero no la franja de la barra de estado.
  await page.addInitScript((top) => {
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.setProperty('--safe-top', top + 'px')
    })
  }, inset)
})

async function checkFullHeight(element: Locator) {
  const box = (await element.boundingBox())!
  expect(box.y).toBe(0)
  // Firefox puede calcular 100dvh como 843,5833px para un viewport de 844px.
  expect(box.height).toBeCloseTo(viewport.height, 0)
}

async function checkControl(control: Locator) {
  await expect(control).toBeVisible()
  await expect
    .poll(() =>
      control.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(left + width / 2, top + height / 2)) ? top : -1
      }),
    )
    .toBeGreaterThanOrEqual(inset)
}

test('el banner cubre la barra de estado y Perfil y Ajustes respetan el área segura', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  tables.users![0]!.banner_url = 'https://images.igdb.com/profile.jpg'
  await context.route('https://images.igdb.com/profile.jpg', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="#10d0b0"/></svg>',
    }),
  )
  await page.goto('/perfil')
  await expect(page.locator('meta[name=apple-mobile-web-app-status-bar-style]')).toHaveAttribute(
    'content',
    'black-translucent',
  )
  const edit = page.getByRole('button', { name: 'Editar perfil' })
  const settings = page.getByRole('link', { name: 'Ajustes', exact: true })
  await checkControl(edit)
  await checkControl(settings)
  for (const control of [edit, settings]) {
    expect((await control.boundingBox())!.y).toBeCloseTo(inset + 29, 0)
  }
  const banner = page.locator('header img[src$="/profile.jpg"]')
  await expect(banner).toBeVisible()
  await banner.evaluate((img: HTMLImageElement) => img.decode())
  expect((await page.locator('header[data-top-art]').boundingBox())!.y).toBe(0)
  expect((await banner.boundingBox())!.y).toBe(-inset)
  // Simulate an extra strip exposed above the page and check actual pixels.
  await page.evaluate((top) => { document.body.style.paddingTop = top + 'px' }, inset)
  const strip = await page.screenshot({ scale: 'css', clip: { x: 90, y: 0, width: 10, height: inset } })
  const pixels = await page.evaluate(async (png) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + png
    await img.decode()
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return [1, img.height - 2].map((y) => Array.from(ctx.getImageData(5, y, 1, 1).data))
  }, strip.toString('base64'))
  for (const [, green, blue] of pixels) {
    expect(green).toBeGreaterThan(185)
    expect(blue).toBeGreaterThan(150)
  }
  await page.evaluate(() => { document.body.style.removeProperty('padding-top') })
  await settings.click()
  const back = page.getByRole('link', { name: 'Volver al perfil' })
  await checkControl(back)
  expect((await back.boundingBox())!.y).toBeLessThan(inset * 2)
  await back.click()
  await checkControl(edit)
  expect((await banner.boundingBox())!.y).toBe(-inset)
  await edit.click()
  await expect(page.getByRole('heading', { name: 'Editar perfil' })).toBeVisible()
  await checkControl(page.getByRole('button', { name: 'Volver al perfil' }))
})

test('Actividad y el visor de historias mantienen sus controles bajo la barra', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad')
  const community = page.getByRole('navigation', { name: 'Comunidad' })
  await checkControl(community.getByRole('link', { name: /Amigos/ }))
  await checkControl(community.getByRole('link', { name: /Notificaciones/ }))
  expect((await page.locator('#contenido').boundingBox())!.y).toBe(0)
  await page.getByRole('button', { name: /Historia de Luis/ }).click()
  const dialog = page.getByRole('dialog')
  const close = dialog.getByRole('button', { name: 'Cerrar' })
  await checkControl(close)
  await checkFullHeight(dialog)
  await close.click()
  await expect(dialog).not.toBeVisible()
})

test('Inicio de invitado se adapta al cambiar el área segura sin añadir desplazamiento', async ({
  context,
  page,
}) => {
  await catalogFixture(context)
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  await expect(hero).toBeVisible()
  for (const top of [inset, 0]) {
    if (!top) await page.evaluate(() => document.documentElement.style.setProperty('--safe-top', '0px'))
    await checkFullHeight(hero)
    const logo = hero.getByRole('img', { name: 'Corpus' })
    expect((await logo.boundingBox())!.y).toBeGreaterThanOrEqual(top)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(viewport.height)
  }
})

test('las barras de Inicio dejan espacio bajo la hora sin desplazar el fondo', async ({ page, context }) => {
  await catalogFixture(context, true)
  // Keep both fixture games active so the progress bars are visible.
  await context.route('**/rest/v1/reviews?*', (route) =>
    new URL(route.request().url()).searchParams.get('select')?.startsWith('id,game_id,status,rating,completion_type')
      ? route.fulfill({ json: [] })
      : route.fallback(),
  )
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  const bars = hero.getByRole('img', { name: /^Destacado \d de 2$/ })
  await expect(bars).toBeVisible()
  expect((await bars.boundingBox())!.y).toBe(inset + 32)
  expect((await hero.boundingBox())!.y).toBe(0)
  await hero.getByRole('button', { name: 'Imagen siguiente' }).click({ position: { x: 18, y: 47 } })
  await expect(bars).toHaveAccessibleName('Destacado 2 de 2')
  expect((await bars.boundingBox())!.y).toBe(inset + 32)
  await page.evaluate(() => document.documentElement.style.setProperty('--safe-top', '0px'))
  await page.setViewportSize({ width: 1280, height: 800 })
  expect((await bars.boundingBox())!.y).toBe(16)
  expect((await hero.boundingBox())!.y).toBe(0)
})

test('la imagen de Inicio y el fondo de la ficha llegan al borde superior', async ({ page, context }) => {
  await catalogFixture(context, true)
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  await expect(hero).toBeVisible()
  expect((await hero.boundingBox())!.y).toBe(0)
  await page.goto('/inicio/41')
  const detail = page.locator('article[data-bleed]')
  await expect(detail).toBeVisible()
  const image = detail.locator('> div:first-child img[data-ready]')
  await expect(image).toBeVisible()
  expect((await detail.locator('> div').first().boundingBox())!.y).toBe(0)
  expect((await image.boundingBox())!.y).toBe(-inset)
  await checkControl(detail.getByRole('button', { name: /^Ampliar portada de / }))
})

test('Inicio conserva la captura hasta arriba al refrescar y al volver desde otra pestaña', async ({
  context,
  page,
}) => {
  const { state } = await catalogFixture(context, true)
  await page.goto('/inicio')
  const main = page.locator('#contenido')
  const scene = main.locator('[data-hero] img[data-ready]')
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  const checkScene = async () => {
    await expect(scene).toBeVisible()
    await expect(main.locator('[data-refresh]')).toHaveCSS('display', 'none')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    expect((await main.locator('[data-hero]').boundingBox())!.y).toBe(0)
    expect((await scene.boundingBox())!.y).toBe(-inset)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
    await checkControl(main.getByRole('link', { name: 'Ver ficha' }))
  }
  await checkScene()
  const calls = () => state.calls.filter((call) => call.params.get('status') === 'eq.playing').length
  const before = calls()
  await main.evaluate((element) => {
    for (const [type, y] of [['touchstart', 100], ['touchmove', 245], ['touchend', 245]] as const) {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'touches', { value: [{ clientY: y, clientX: 35 }] })
      element.dispatchEvent(event)
    }
  })
  await expect.poll(calls).toBeGreaterThan(before)
  await checkScene()
  await tabs.getByRole('link', { name: 'Explorar' }).click()
  await expect(main.locator('[data-hero]')).toHaveCount(0)
  expect((await main.boundingBox())!.y).toBe(0)
  await tabs.getByRole('link', { name: 'Inicio' }).click()
  await checkScene()
  await page.evaluate(() => window.scrollTo(0, 100))
  await expect.poll(async () => (await scene.boundingBox())!.y).toBe(-100 - inset)
  await page.evaluate(() => window.scrollTo(0, 0))
  await checkScene()
})

test('un aviso de conexión ocupa el área segura una vez y la libera al volver a Inicio', async ({
  page, context,
}) => {
  await catalogFixture(context, true)
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  await expect(hero).toBeVisible()
  await context.setOffline(true)
  const notice = page.getByRole('status').filter({ hasText: 'Sin conexión' })
  await expect(notice).toBeVisible()
  const bounds = (await notice.boundingBox())!
  expect(bounds.y).toBe(0)
  expect(bounds.height).toBeGreaterThan(inset)
  expect((await hero.boundingBox())!.y).toBe(bounds.height)
  await expect(hero).toHaveCSS('padding-top', '0px')
  await context.setOffline(false)
  await expect(notice).toHaveCount(0)
  expect((await hero.boundingBox())!.y).toBe(0)
  await expect(hero).toHaveCSS('padding-top', inset + 'px')
})
