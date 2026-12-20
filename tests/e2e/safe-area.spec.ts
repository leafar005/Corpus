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
  expect((await edit.boundingBox())!.y).toBeLessThan(inset * 2)
  const banner = page.locator('header img[src$="/profile.jpg"]')
  await expect(banner).toBeVisible()
  await banner.evaluate((img: HTMLImageElement) => img.decode())
  expect((await page.locator('header[data-top-art]').boundingBox())!.y).toBe(0)
  expect((await banner.boundingBox())!.y).toBe(0)
  // Measure painted pixels too. A fixed overlay can obscure a correctly positioned banner.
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
  await settings.click()
  const back = page.getByRole('link', { name: 'Volver al perfil' })
  await checkControl(back)
  expect((await back.boundingBox())!.y).toBeLessThan(inset * 2)
  await back.click()
  await edit.click()
  await expect(page.getByRole('heading', { name: 'Editar perfil' })).toBeVisible()
})

test('Actividad y el visor de historias mantienen sus controles bajo la barra', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad')
  const community = page.getByRole('navigation', { name: 'Comunidad' })
  await checkControl(community.getByRole('link', { name: /Amigos/ }))
  await checkControl(community.getByRole('link', { name: /Notificaciones/ }))
  await page.getByRole('button', { name: /Historia de Luis/ }).click()
  const dialog = page.getByRole('dialog')
  const close = dialog.getByRole('button', { name: 'Cerrar' })
  await checkControl(close)
  expect(await dialog.boundingBox()).toMatchObject({ y: 0, height: viewport.height })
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
    expect(await hero.boundingBox()).toMatchObject({ y: 0, height: viewport.height })
    const logo = hero.getByRole('img', { name: 'Corpus' })
    expect((await logo.boundingBox())!.y).toBeGreaterThanOrEqual(top)
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(viewport.height)
  }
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
  expect((await detail.locator('> div').first().boundingBox())!.y).toBe(0)
  await checkControl(detail.getByRole('link', { name: /^Ficha de / }))
})
