import { randomUUID } from 'node:crypto'
import { test, expect } from './browser'
import { libraryFixture } from '../fixtures/library'
import { socialFixture } from '../fixtures/social'
import { first } from '../fixtures/supabase'

test('el centro de la portada abre la colección en Mis juegos y en Perfil', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const group_id = randomUUID()
  tables.game_groups!.push({ id: group_id, user_id: first, name: 'Favoritos', is_ranked: true, sort_order: 0 })
  tables.games!.push({ igdb_id: 45, title: 'Tercer juego' })
  for (const game of tables.games!) game.cover_url = 'https://images.igdb.com/' + game.igdb_id + '.jpg'
  tables.game_group_items = [41, 43, 45].map((game_id, sort_order) => ({ id: randomUUID(), game_id, group_id, sort_order }))
  for (const route of ['/mis-juegos', '/perfil']) {
    await page.goto(route + '?vista=colecciones')
    const card = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Favoritos', exact: true }) })
    const covers = card.locator('img')
    await expect(covers).toHaveCount(3)
    await expect(page.getByRole('heading', { name: 'Colecciones', exact: true })).toHaveCSS('position', 'absolute')
    await covers.nth(1).evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const rect = (await covers.nth(1).boundingBox())!
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await expect(page).toHaveURL(route + '?vista=colecciones&coleccion=' + group_id)
    await expect(page.getByLabel('Buscar en la colección')).toBeVisible()
  }
})

test('las pestañas del perfil evitan el título duplicado y dejan espacio al borde de cada entrada', async ({ page, context }) => {
  const { tables } = await libraryFixture(context)
  tables.reviews!.push({
    id: randomUUID(), user_id: first, game_id: 43, status: 'beaten', comment: 'Una aventura',
    rating: 6.1, created_at: '2026-12-15T12:00:00Z', played_until: '2026-12-15',
  })
  for (const [view, name] of Object.entries({ resenas: 'Reseñas', diario: 'Diario', amigos: 'Amigos' })) {
    await page.goto('/perfil?vista=' + view)
    const title = page.getByRole('heading', { name, exact: true })
    await expect(title).toHaveCSS('position', 'absolute')
    await expect(title).toHaveCSS('clip-path', 'inset(50%)')
    if (view !== 'resenas' && view !== 'diario') continue
    const entry = page.locator('[data-section-panel] article').filter({ hasText: 'Final Fantasy VII' })
    if (view === 'diario') await expect(entry).not.toContainText('Una aventura')
    await entry.getByRole('link', { name: 'Final Fantasy VII', exact: true }).hover()
    const margins = await entry.evaluate(row => {
      const box = row.getBoundingClientRect()
      const left = row.firstElementChild!.getBoundingClientRect().left - box.left
      const right = box.right - row.querySelector(':scope > strong')!.getBoundingClientRect().right
      return { left, right, width: document.documentElement.scrollWidth }
    })
    expect(Math.min(margins.left, margins.right)).toBeGreaterThan(6)
    expect(margins.width).toBe(page.viewportSize()!.width)
  }
})

test('preferencias de avisos vuelve a la bandeja incluso tras recargar', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad/notificaciones')
  await expect(page.getByText('Nueva', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Preferencias de avisos' }).click()
  await expect(page).toHaveURL('/ajustes/notificaciones')
  await page.reload()
  const back = page.getByRole('link', { name: 'Volver a notificaciones' })
  await expect(back).toHaveAttribute('href', '/actividad/notificaciones')
  await back.click()
  await expect(page).toHaveURL('/actividad/notificaciones')
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
})

test('volver de un subapartado de Ajustes conserva el origen de la barra lateral', async ({ context, page }) => {
  await libraryFixture(context)
  await page.setViewportSize({ width: 1180, height: 800 })
  const origin = '/mis-juegos?vista=biblioteca'
  await page.goto(origin)
  await page.getByRole('link', { name: 'Ajustes de Corpus' }).click()
  await page.getByRole('link', { name: 'Notificaciones', exact: true }).click()
  await page.getByRole('link', { name: 'Volver a ajustes' }).click()
  await expect(page).toHaveURL('/ajustes')
  const back = page.getByRole('link', { name: 'Volver', exact: true })
  await expect(back).toHaveAttribute('href', origin)
  await back.click()
  await expect(page).toHaveURL(origin)
  await expect(page.getByLabel('Filtrar por título')).toBeVisible()
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
})
