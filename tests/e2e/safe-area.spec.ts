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

test('Perfil y Ajustes dejan la barra de estado libre una sola vez', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/perfil')
  await expect(page.locator('meta[name=apple-mobile-web-app-status-bar-style]')).toHaveAttribute(
    'content',
    'default',
  )
  const edit = page.getByRole('button', { name: 'Editar perfil' })
  const settings = page.getByRole('link', { name: 'Ajustes', exact: true })
  await checkControl(edit)
  await checkControl(settings)
  expect((await edit.boundingBox())!.y).toBeLessThan(inset * 2)
  const bar = await page.locator('#root').evaluate((root) => {
    const style = getComputedStyle(root, '::before')
    return {
      solid:
        style.backgroundImage === 'none' &&
        style.backgroundColor === getComputedStyle(document.documentElement).backgroundColor,
      height: style.height,
      position: style.position,
    }
  })
  expect(bar).toEqual({ solid: true, height: inset + 'px', position: 'fixed' })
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
  await expect(dialog).toHaveCSS('height', viewport.height - inset + 'px')
  expect((await dialog.boundingBox())!.y).toBe(inset)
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
    expect(await hero.boundingBox()).toMatchObject({ y: top, height: viewport.height - top })
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(viewport.height)
  }
})
