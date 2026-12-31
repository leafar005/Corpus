import { expect, test } from './browser'
import { catalogFixture } from '../fixtures/catalog'

test('el primer arranque de escritorio respeta la última pestaña y los enlaces directos', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.setViewportSize({ width: 1100, height: 800 })
  await page.addInitScript(() => localStorage.setItem('flutter.main_tab_index', '1'))
  await page.goto('/')
  await expect(page).toHaveURL('/buscar')
  await page.goto('/inicio/41')
  await expect(page.getByRole('heading', { name: 'Horizonte II', exact: true })).toBeVisible()
  await page.goto('/')
  await expect(page).toHaveURL('/inicio')
})

test('historial nativo, contexto por pestaña, scroll, recarga y alias de bundles', async ({ context, page }) => {
  await catalogFixture(context, true)
  const origin = 'http://127.0.0.1:4174'
  await page.goto(origin + '/buscar')
  await page.getByRole('link', { name: 'Abrir ficha de prueba' }).click()
  await expect(page.getByRole('heading')).toHaveText('/buscar/1942')
  await page.evaluate(() => scrollTo(0, 400))
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(400)
  await page.getByRole('link', { name: 'Perfil' }).click()
  await expect(page.getByRole('heading')).toHaveText('/perfil')
  await page.getByRole('link', { name: 'Explorar' }).click()
  await expect(page.getByRole('heading')).toHaveText('/buscar/1942')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(400)
  await page.goBack()
  await expect(page.getByRole('heading')).toHaveText(page.viewportSize()!.width < 800 ? '/buscar' : '/perfil')
  await page.goForward()
  await expect(page.getByRole('heading')).toHaveText('/buscar/1942')
  await page.reload()
  await expect(page.getByRole('heading')).toHaveText('/buscar/1942')
  await page.getByRole('link', { name: 'Explorar' }).click()
  await expect(page.getByRole('heading')).toHaveText('/buscar')
  await page.goto(origin + '/bundles/abc?ref=archivo')
  await expect(page).toHaveURL(/\/buscar\/bundle\/abc\?ref=archivo$/)
})
