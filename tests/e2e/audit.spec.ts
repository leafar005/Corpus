import { randomUUID } from 'node:crypto'
import { expect, test } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { libraryFixture } from '../fixtures/library'
import { first, mockSupabase, second } from '../fixtures/supabase'
import { defaults } from '../../src/data/settingsModel'

test('la contraseña se puede consultar sin enviar el formulario ni perder lo escrito', async ({ context, page }) => {
  await mockSupabase(context)
  await page.goto('/cuenta/entrar')
  const field = page.getByLabel('Contraseña', { exact: true })
  await field.fill('solo-fixture')
  await expect(field).toHaveAttribute('type', 'password')
  await page.getByRole('button', { name: 'Mostrar contraseña' }).click()
  await expect(field).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Ocultar contraseña' }).click()
  await expect(field).toHaveAttribute('type', 'password')
  await expect(field).toHaveValue('solo-fixture')
})

test('Información restaura orden y visibilidad juntos y conserva los cambios al recargar', async ({ context, page }) => {
  const { account } = await catalogFixture(context, true)
  await page.goto('/ajustes?seccion=ficha')
  await page.getByRole('button', { name: 'Reordenar Sinopsis' }).press('ArrowUp')
  await expect.poll(() => account.settings.get(first)?.info_tab_order.indexOf('summary')).toBe(4)
  await page.getByRole('checkbox', { name: 'Sinopsis' }).uncheck()
  await expect.poll(() => account.settings.get(first)?.info_tab_hidden).toEqual(['summary'])
  const reset = page.getByRole('button', { name: 'Restablecer por defecto' })
  await reset.click()
  await expect.poll(() => account.settings.get(first)).toMatchObject({
    info_tab_order: defaults.info_tab_order, info_tab_hidden: [],
  })
  await page.reload()
  await expect(reset).toBeDisabled()
  await expect(page.getByRole('checkbox', { name: 'Sinopsis' })).toBeChecked()
})

test('Explorar conserva los filtros del enlace al buscar y permite borrar una familia', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.goto('/buscar?platforms=167&game_type=0&orden=name&dir=asc')
  const input = page.getByLabel('Buscar por título')
  await input.fill('Horizonte')
  await input.press('Enter')
  await expect(page).toHaveURL(/q=Horizonte/)
  await expect(page.locator('details input[type=checkbox]')).toHaveCount(0)
  await page.locator('summary').click()
  await page.getByRole('button', { name: /^Plataformas/ }).click()
  await page.getByRole('button', { name: /^Categoría/ }).click()
  const ps5 = page.getByLabel('PlayStation 5', { exact: true })
  await expect(ps5).toBeChecked()
  await page.getByRole('button', { name: 'Borrar filtro de Plataformas' }).click()
  await expect(ps5).not.toBeChecked()
  await expect(page.getByLabel('Juego Principal', { exact: true })).toBeChecked()
  await expect(page).not.toHaveURL(/platforms=/)
  const params = new URL(page.url()).searchParams
  expect(Object.fromEntries(params)).toMatchObject({ game_type: '0', dir: 'asc', orden: 'name', q: 'Horizonte' })
  await page.goBack()
  await expect(page).toHaveURL(/platforms=167/)
  await expect(ps5).toBeChecked()
  await expect(input).toHaveValue('Horizonte')
  await page.goForward()
  await expect(ps5).not.toBeChecked()
  await expect(page.getByLabel('Juego Principal', { exact: true })).toBeChecked()
})

test('Stash se lee completo en Inicio y por bloques de cinco en Comunidad', async ({ context, page }) => {
  await catalogFixture(context, true)
  const longNote = Array.from({ length: 8 }, (_, i) => 'Reseña de Stash línea ' + (i + 1)).join('\n')
  await context.route('**/rest/v1/stash_community_reviews?*', (route) => route.fulfill({
    json: [
      { id: 'short', game_id: 41, stash_user_display_name: 'Ana', comment: 'Corta y directa', rating: 9, games: { title: 'Middle-earth: Shadow of Mordor - Lord of the Hunt - Edición Completa' } },
      { id: 'long', game_id: 41, stash_user_display_name: 'Luna', comment: longNote, rating: 7.5, games: { title: 'Horizonte II' } },
    ],
  }))
  await page.goto('/inicio')
  await expect(page.getByRole('link', { name: /Abrir tienda · Humble Bundle/ }).first())
    .toHaveAttribute('href', 'https://www.humblebundle.com/')
  const cards = page.locator('ul[data-carousel="Actividad de Stash"] > li')
  await expect(cards).toHaveCount(2)
  const [firstBox, secondBox] = await Promise.all([cards.nth(0).boundingBox(), cards.nth(1).boundingBox()])
  expect(Math.abs(firstBox!.width - secondBox!.width)).toBeLessThanOrEqual(1)
  const homeRating = cards.nth(0).locator('strong', { hasText: /^9$/ })
  await expect(homeRating).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(homeRating.locator('svg')).toHaveCSS('color', 'rgb(232, 155, 18)')
  const readMore = page.getByRole('button', { name: 'Leer reseña completa' })
  await expect(readMore).toHaveCount(1)
  await readMore.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText(longNote)).toBeVisible()
  const viewLink = dialog.getByRole('link', { name: 'Ver ficha' })
  const closeBtn = dialog.getByRole('button', { name: 'Cerrar' })
  await expect(viewLink).toHaveAttribute('href', '/inicio/41')
  const [viewBox, closeBox] = await Promise.all([viewLink.boundingBox(), closeBtn.boundingBox()])
  expect(closeBox!.x - (viewBox!.x + viewBox!.width)).toBeGreaterThanOrEqual(8)
  expect(Math.abs((viewBox!.y + viewBox!.height / 2) - (closeBox!.y + closeBox!.height / 2))).toBeLessThanOrEqual(1)
  expect(Math.abs(viewBox!.height - closeBox!.height)).toBeLessThanOrEqual(1)
  await page.mouse.click(8, 8)
  await expect(dialog).toHaveCount(0)
  await context.route('**/rest/v1/stash_community_reviews?*', (route) => route.fulfill({
    json: Array.from({ length: 11 }, (_, i) => ({
      id: 'stash' + i, game_id: 41, stash_user_display_name: 'Luna', rating: 8.5, comment: 'Texto de prueba ' + i,
    })),
  }))
  await page.goto('/buscar/41?vista=comunidad')
  const detailRating = page.locator('strong', { hasText: /^8,5$/ }).first()
  await expect(detailRating).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(detailRating.locator('svg')).toHaveCSS('color', 'rgb(232, 155, 18)')
  const comments = page.getByText(/^Texto de prueba \d+$/)
  const more = page.getByRole('button', { name: 'Ver más reseñas' })
  await expect(comments).toHaveCount(5)
  await more.click()
  await expect(comments).toHaveCount(10)
  await more.click()
  await expect(comments).toHaveCount(11)
  await expect(more).toHaveCount(0)
})

test('una búsqueda escrita justo al volver en el historial sobrevive a la restauración de filtros', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.goto('/buscar?q=Horizonte')
  const search = page.getByLabel('Buscar por título')
  await page.locator('summary').click()
  await page.getByRole('button', { name: /^Plataformas/ }).click()
  await page.getByLabel('PlayStation 5', { exact: true }).check()
  await expect(page).toHaveURL(/platforms=167/)
  // Type between the history commit and the browser's next animation frame.
  await search.evaluate((field: HTMLInputElement) => {
    const observer = new MutationObserver(() => {
      if (location.search.includes('platforms')) return
      observer.disconnect()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'vacio')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    observer.observe(field.form!, { childList: true, subtree: true })
  })
  await page.goBack()
  await expect(page).toHaveURL(/q=vacio/)
  await expect(search).toHaveValue('vacio')
  await expect(page.getByText('No se encontraron juegos.')).toBeVisible()
})

test('el desglose de géneros conserva el recuento y filtra por año local sin volver a cargar la biblioteca', async ({ context, page }) => {
  const { tables, pages } = await libraryFixture(context)
  tables.user_games![0]!.updated_at = '2026-03-01T10:00:00Z'
  const newYear = await page.evaluate(() => new Date(2025, 0, 1, 0, 5).toISOString())
  tables.user_games!.push({ user_id: first, game_id: 41, status: 'playing', updated_at: newYear })
  await page.goto('/perfil')
  const year = page.getByLabel('Año de géneros favoritos')
  const genre = page.getByRole('button', { name: 'Aventura · 1 juego' })
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Aventura · 2 juegos' }).click()
  await expect(dialog.getByRole('link')).toHaveCount(2)
  await expect(dialog.getByText('16 h')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(year.locator('option')).toHaveText(['Todos los años', '2025', '2024'])
  await year.selectOption('2024')
  await genre.click()
  await expect(dialog.getByRole('link')).toHaveAccessibleName('Final Fantasy VII')
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await year.selectOption('2025')
  await genre.click()
  await expect(dialog.getByRole('link')).toHaveAccessibleName('Horizonte II')
  expect(pages).toEqual([0])
  await dialog.getByRole('link').click()
  await expect(page).toHaveURL('/perfil/41')
})

test('Colecciones se oculta en perfiles vacíos y el menú solo permite gestionar las propias', async ({ context, page }) => {
  const { tables, problems } = await libraryFixture(context)
  const section = page.getByRole('navigation', { name: 'Secciones del perfil' })
  const tab = section.getByRole('link', { name: 'Colecciones' })
  const menu = page.getByRole('button', { name: 'Opciones de Favoritos' })
  const dialog = page.getByRole('dialog')
  await page.goto('/perfil?vista=colecciones')
  await expect(page).toHaveURL('/perfil?vista=resumen')
  await expect(section).toBeVisible()
  await expect(tab).toHaveCount(0)
  tables.game_groups!.push({ id: randomUUID(), user_id: second, name: 'Favoritos', sort_order: 0 })
  await page.goto('/perfil/' + second)
  await tab.click()
  await expect(page.getByRole('button', { name: 'Favoritos', exact: true })).toBeVisible()
  await expect(menu).toHaveCount(0)
  await page.goto('/mis-juegos?vista=colecciones')
  await page.getByRole('button', { name: 'Crear colección' }).click()
  await dialog.getByLabel('Nombre de la colección').fill('Favoritos')
  await dialog.getByRole('button', { name: 'Guardar colección' }).click()
  await expect(menu).toBeVisible()
  await page.getByRole('link', { name: 'Perfil', exact: true }).click()
  await tab.click()
  await page.getByLabel('Buscar colecciones').fill('favor')
  await menu.click()
  await dialog.getByRole('button', { name: 'Editar colección' }).click()
  await dialog.getByLabel('Nombre de la colección').fill('Mis favoritos')
  await dialog.getByRole('button', { name: 'Guardar colección' }).click()
  const renamed = page.getByRole('button', { name: 'Opciones de Mis favoritos' })
  await renamed.click()
  await dialog.getByRole('button', { name: 'Eliminar colección' }).click()
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  expect(tables.game_groups).toHaveLength(2)
  await renamed.click()
  await dialog.getByRole('button', { name: 'Eliminar colección' }).click()
  await dialog.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await expect(page).toHaveURL('/perfil?vista=resumen')
  await expect(tab).toHaveCount(0)
  expect(tables.game_groups).toEqual([expect.objectContaining({ user_id: second })])
  expect(problems).toEqual([])
})

test('la búsqueda mantiene los puestos de la colección y combina título y edición en estantería', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const group_id = randomUUID()
  tables.game_groups = [
    { id: group_id, user_id: first, name: 'Favoritos', description: 'Los mejores', is_ranked: true, sort_order: 0 },
    { id: randomUUID(), user_id: first, name: 'Pendientes', sort_order: 1 },
  ]
  tables.game_group_items = [41, 43].map((game_id, sort_order) => ({ id: randomUUID(), game_id, group_id, sort_order }))
  tables.user_game_platforms = [
    { user_id: first, game_id: 41, platform_name: 'PS5' },
    { user_id: first, game_id: 43, platform_name: 'PS5' },
    { user_id: first, game_id: 43, platform_name: 'Steam' },
  ]
  await page.goto('/mis-juegos?vista=colecciones')
  await page.getByLabel('Buscar colecciones').fill('MEJORES')
  await expect(page.getByRole('button', { name: 'Pendientes', exact: true })).toHaveCount(0)
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: 'Reordenar colecciones' }).click()
  await dialog.getByRole('button', { name: 'Subir Pendientes' }).click()
  await expect(dialog.getByRole('listitem').first()).toHaveText('1. Pendientes')
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await expect(page.getByLabel('Buscar colecciones')).toHaveValue('MEJORES')
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
  await page.getByLabel('Buscar en la colección').fill('fantasy')
  await expect(page.getByRole('link', { name: '2. Final Fantasy VII' })).toBeVisible()
  await expect(page.getByRole('link', { name: '1. Horizonte II' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reordenar juegos' }).click()
  await dialog.getByRole('button', { name: 'Reordenar Final Fantasy VII' }).press('ArrowUp')
  await expect(dialog.getByRole('listitem').first()).toHaveText('1. Final Fantasy VII')
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('Buscar en la colección')).toHaveValue('fantasy')
  await expect(page.getByRole('link', { name: '1. Final Fantasy VII' })).toBeVisible()
  await page.goto('/mis-juegos?vista=estanteria')
  await page.getByLabel('Filtrar ediciones').selectOption('PS5')
  await page.getByLabel('Buscar en estantería').fill('FINAL')
  await expect(page.getByRole('button', { name: 'Final Fantasy VII · PS5' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Steam|Horizonte II/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Ver carátulas' }).click()
  await expect(page.getByRole('link', { name: 'Final Fantasy VII' })).toHaveAttribute('href', '/mis-juegos/43')
})

test('el lomo abre la ficha y la pulsación larga edita todas las ediciones del juego', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.user_game_platforms = [
    { user_id: first, game_id: 43, platform_name: 'PS5' },
    { user_id: first, game_id: 43, platform_name: 'Steam' },
    { user_id: first, game_id: 41, platform_name: 'PS5' },
  ]
  await page.goto('/mis-juegos?vista=estanteria')
  const spine = page.getByRole('link', { name: 'Final Fantasy VII · PS5' })
  await spine.click({ delay: 660 })
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('checkbox', { name: /Steam/ })).toBeChecked()
  await dialog.getByRole('checkbox', { name: /PlayStation 5/ }).uncheck()
  await dialog.getByRole('checkbox', { name: /PlayStation 4/ }).check()
  await dialog.getByRole('button', { name: 'Confirmar cambios' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(spine).toHaveCount(0)
  expect(tables.user_game_platforms.map((row) => row.game_id + '/' + String(row.platform_name)).sort())
    .toEqual(['41/PS5', '43/PS4', '43/Steam'])
  await page.getByRole('link', { name: 'Final Fantasy VII · PS4' }).click()
  await expect(page).toHaveURL(/\/mis-juegos\/43$/)
})

test('Platino sin historial pendiente muestra el juego y permite limpiar un filtro de biblioteca', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.user_games = [{ game_id: 43, user_id: first, status: 'completed' }]
  await page.goto('/mis-juegos?vista=biblioteca')
  await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('completed')
  await expect(page.getByRole('link', { name: /Final Fantasy VII/ })).toBeVisible()
  await page.locator('summary').click()
  await page.getByRole('button', { name: /^Género/ }).click()
  await page.getByRole('button', { name: /^Plataforma/ }).click()
  await page.getByRole('checkbox', { name: 'Aventura', exact: true }).check()
  const platform = page.getByLabel('PC', { exact: true })
  await platform.check()
  await page.getByRole('button', { name: 'Borrar filtro de Género' }).click()
  await expect(page.getByRole('checkbox', { name: 'Aventura', exact: true })).not.toBeChecked()
  await expect(platform).toBeChecked()
})
