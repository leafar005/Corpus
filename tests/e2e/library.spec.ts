import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './browser'
import { libraryFixture, libraryState } from '../fixtures/library'
import { first, second } from '../fixtures/supabase'
import type { Page } from '@playwright/test'

const icon = 'public/icons/Icon-192.png'
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const closed = (page: Page) => expect(page.getByRole('dialog')).toHaveCount(0)
async function manage(page: Page) {
  await page.getByRole('button', { name: /Registrar o editar partida/ }).click()
}
async function reviewOption(page: Page, name: string) {
  await click(page, 'Opciones de reseñas')
  await page.getByRole('menuitem', { name, exact: true }).click()
}
async function accessible(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(
      (v) => v.id,
    ),
  ).toEqual([])
}
test('partidas con fotos y compañeros, reintento, fechas y retirada de la última reseña', async ({
  context,
  page,
  browser,
}) => {
  const state = await libraryFixture(context)
  await page.goto('/mis-juegos/41')
  await expect(page.getByRole('button', { name: /Añadir a biblioteca/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Opciones de reseñas' })).toHaveCount(0)
  await manage(page)
  await click(page, 'Nueva reseña')
  await expect(page.getByRole('radio', { name: 'Platino' })).toHaveCount(0)
  await expect(page.getByLabel('Tipo de partida')).toHaveValue('none')
  await page.getByRole('spinbutton', { name: 'Nota global' }).fill('7.5')
  await page.getByLabel('Jugabilidad', { exact: true }).fill('8')
  await page.getByLabel('Narrativa', { exact: true }).fill('10')
  await expect(page.getByRole('spinbutton', { name: 'Nota global' })).toHaveValue('7.5')
  await expect(page.getByRole('slider', { name: 'Ajustar narrativa' })).toHaveValue('10')
  await page.getByLabel('Fecha de la reseña').fill('2023-08-12')
  await page.getByLabel('Comentario').fill('Recorrido compartido')
  const status = (name: string) => page.getByRole('dialog').getByRole('radio', { name, exact: true })
  await status('Wishlist').check()
  await expect(page.getByLabel('Comentario')).toBeHidden()
  await status('Jugando').check()
  await expect(page.getByLabel('Comentario')).toHaveValue('Recorrido compartido')
  await page.getByRole('dialog').getByLabel('Buscar amigos').fill('lui')
  await page.getByRole('checkbox', { name: 'Luis' }).check()
  await page.getByLabel('Horas jugadas').fill('12.5')
  await page.getByLabel('Añadir fotos').setInputFiles(icon)
  state.rejectReview = true
  await click(page, 'Guardar reseña')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Guardado interrumpido')
  expect(state.objects.size).toBe(0)
  state.unlockNext = true
  await click(page, 'Guardar reseña')
  await closed(page)
  await expect(page.getByRole('link', { name: /Logro desbloqueado.*Primera partida/ })).toHaveAttribute(
    'href',
    '/perfil/logros/first_run',
  )
  const review = state.tables.reviews![0]!
  expect(state.tables.reviews).toHaveLength(1)
  expect(review).toMatchObject({
    rating: 7.5,
    comment: 'Recorrido compartido',
    partner_ids: [second],
    play_time_hours: 12.5,
    completion_type: 'none',
  })
  const original = String(review.created_at)
  expect(original.slice(0, 10)).toBe('2023-08-12')
  expect(state.objects.size).toBe(1)
  expect(state.tables.activity_feed).toHaveLength(1)
  await manage(page)
  await expect(page.getByLabel('Comentario')).toHaveValue('Recorrido compartido')
  await page.getByLabel('Comentario').fill('Texto editado')
  await click(page, 'Guardar reseña')
  await closed(page)
  expect(review.created_at).toBe(original)
  expect(state.tables.activity_feed).toHaveLength(1)
  await reviewOption(page, 'Editar reseña')
  await expect(page.getByLabel('Comentario')).toHaveValue('Texto editado')
  await status('Terminado').check()
  await expect(page.getByLabel('Tipo de partida')).toHaveValue('none')
  await page.getByLabel('Tipo de partida').selectOption({ label: 'Platino' })
  await click(page, 'Guardar reseña')
  await closed(page)
  expect(review).toMatchObject({ status: 'beaten', completion_type: '100_percent' })
  expect(review.created_at).not.toBe(original)
  expect(state.tables.activity_feed!.map((row) => [row.status, row.created_at])).toEqual([
    ['playing', original],
    ['beaten', review.created_at],
  ])

  const other = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', serviceWorkers: 'block' })
  try {
    await other.route(/^https?:\/\/(?!127\.0\.0\.1:4173\/)/, (route) => route.abort())
    await libraryFixture(other, second, state)
    const visitor = await other.newPage()
    await visitor.goto('/perfil/' + first + '?vista=resenas')
    await expect(visitor.getByRole('heading', { name: 'Ana' })).toBeVisible()
    await expect(visitor.getByRole('button', { name: 'Editar perfil' })).toHaveCount(0)
    const comment = visitor.getByText('Texto editado', { exact: true })
    await comment.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const rect = (await comment.boundingBox())!
    await visitor.mouse.click(rect.x + 10, rect.y + rect.height / 2)
    await expect(visitor).toHaveURL(/\/resena\//)
    const detail = visitor.getByRole('main')
    await expect(detail.getByText('Texto editado')).toBeVisible()
    await expect(visitor.getByRole('link', { name: 'Editar reseña' })).toHaveCount(0)
    await expect(detail.getByAltText('Foto de la reseña')).toBeVisible()
    await expect(visitor.getByRole('link', { name: 'Luis', exact: true })).toBeVisible()
  } finally {
    await other.close()
  }

  await reviewOption(page, 'Añadir reseña')
  await expect(page.getByLabel('Comentario')).toHaveValue('')
  await status('Terminado').check()
  await expect(page.getByLabel('Tipo de partida')).toHaveValue('none')
  await page.getByLabel('Comentario').fill('Segunda partida')
  await click(page, 'Guardar reseña')
  await closed(page)
  expect(state.tables.reviews!.find((r) => r.comment === 'Segunda partida')).toMatchObject({
    status: 'beaten',
    completion_type: 'none',
  })
  await reviewOption(page, 'Editar reseña')
  const secondRun = page.getByRole('dialog').locator('section').filter({ hasText: 'Segunda partida' })
  await secondRun.getByRole('button', { name: 'Eliminar reseña' }).click()
  await click(page, 'Confirmar eliminación')
  await closed(page)
  expect(state.tables.reviews).toHaveLength(1)
  expect(state.tables.reviews![0]!.comment).toBe('Texto editado')
  expect(state.tables.user_games!.some((r) => r.game_id === 41 && r.user_id === first)).toBe(true)
  await reviewOption(page, 'Borrar juego')
  await click(page, 'Confirmar eliminación')
  await closed(page)
  expect(state.tables.reviews).toHaveLength(0)
  expect(state.tables.user_games!.filter((r) => r.game_id === 41).map((r) => r.user_id)).toEqual([second])
  expect(state.objects.size).toBe(0)
  expect(state.problems).toEqual([])
})
test('la ficha abre la última partida, permite elegir otra y confirma el borrado de todo el juego', async ({
  context, page,
}) => {
  const { tables } = await libraryFixture(context)
  const game = { user_id: first, game_id: 41, status: 'playing' }
  tables.user_games!.push(game)
  const previous = { ...game, id: '00000000-0000-4000-8000-000000000051', created_at: '2023-01-03', comment: 'Primera' }
  const latest = { ...game, id: '00000000-0000-4000-8000-000000000052', created_at: '2025-01-03', comment: 'Última' }
  const other = { ...latest, user_id: second, id: '00000000-0000-4000-8000-000000000053', comment: 'Ajena' }
  tables.reviews!.push(previous, latest, other)
  await page.goto('/mis-juegos/41?vista=enlaces')
  const dialog = page.getByRole('dialog')
  const comment = dialog.getByLabel('Comentario')
  await manage(page)
  await expect(comment).toHaveValue('Última')
  await click(page, 'Cancelar')
  const options = page.getByRole('button', { name: 'Opciones de reseñas' })
  await options.click()
  await expect(page.getByRole('menuitem')).toHaveText(['Añadir reseña', 'Editar reseña', 'Borrar juego'])
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Editar reseña' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(options).toBeFocused()
  await reviewOption(page, 'Editar reseña')
  await expect(dialog.getByRole('button', { name: 'Editar reseña' })).toHaveCount(2)
  await dialog.locator('section').filter({ hasText: 'Primera' }).getByRole('button', { name: 'Editar reseña' }).click()
  await expect(comment).toHaveValue('Primera')
  await comment.fill('Primera editada')
  await click(page, 'Guardar reseña')
  await closed(page)
  expect(previous.comment).toBe('Primera editada')
  expect(latest.comment).toBe('Última')
  await reviewOption(page, 'Borrar juego')
  await expect(dialog).toContainText('todas tus reseñas')
  await click(page, 'Cancelar')
  await closed(page)
  expect(tables.reviews).toHaveLength(3)
  await reviewOption(page, 'Borrar juego')
  await click(page, 'Confirmar eliminación')
  await closed(page)
  await expect(options).toHaveCount(0)
  await expect(page).toHaveURL('/mis-juegos/41?vista=enlaces')
  expect(tables.reviews).toEqual([other])
  expect(tables.user_games!.filter(r => r.game_id === 41).map(r => r.user_id)).toEqual([second])
  expect(tables.user_games!.some(r => r.game_id === 43 && r.user_id === first)).toBe(true)
})
test('el último platino se decide por creación y el diario admite esquemas sin fecha efectiva', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  const common = { user_id: first, game_id: 43, status: 'beaten' }
  state.tables.reviews!.push(
    {
      ...common,
      id: '00000000-0000-4000-8000-000000000033',
      created_at: '2025-01-03',
      played_until: '2022-10-18',
      rating: 9.5,
      completion_type: '100_percent',
    },
    {
      ...common,
      id: '00000000-0000-4000-8000-000000000034',
      created_at: '2024-12-12',
      rating: 2,
      completion_type: 'story',
    },
  )
  let fallback = false
  await context.route('**/rest/v1/reviews?*', (route) => {
    if (!route.request().url().includes('effective_date')) return route.fallback()
    fallback = true
    return route.fulfill({
      status: 400,
      json: { code: '42703', message: 'column effective_date does not exist' },
    })
  })
  await page.goto('/perfil')
  await expect(page.getByRole('heading', { name: 'Platinos' })).toBeVisible()
  await page.getByRole('link', { name: 'Juegos', exact: true }).click()
  const filter = page.getByLabel('Estado', { exact: true })
  for (const status of ['completed', 'beaten']) {
    await filter.selectOption(status)
    await expect(page.locator('a[href="/perfil/43"] [title="9.5"]')).toBeVisible()
    await expect(page.locator('a[href="/perfil/43"] [data-extra="100_percent"]')).toBeVisible()
  }
  await page.getByRole('link', { name: 'Diario', exact: true }).click()
  await page.getByLabel('Año del diario').selectOption('2022')
  expect(fallback).toBe(true)
  await expect(page.locator('time[datetime="2022-10-18"]')).toHaveText('18')
})
test('perfil, medios, Salón de la Fama, diario y logros de saga', async ({ context, page }) => {
  const state = await libraryFixture(context)
  state.tables.hall_of_fame!.push({ user_id: first, pin_order: 5, game_id: 41 })
  state.tables.reviews!.push({
    user_id: first,
    id: '00000000-0000-4000-8000-000000000033',
    game_id: 43,
    status: 'beaten',
    created_at: '2025-01-03',
    played_until: '2024-12-01',
    completion_type: '100_percent',
  })
  await page.goto('/perfil')
  await expect(page.getByRole('heading', { name: 'Platinos' })).toBeVisible()
  await click(page, 'Editar perfil')
  await expect(page.getByRole('heading', { name: 'Editar perfil' })).toBeVisible()
  await click(page, 'Editar puesto 5')
  await page.getByLabel('Juego terminado').selectOption('43')
  await click(page, 'Guardar puesto')
  await closed(page)
  expect(state.tables.hall_of_fame![0]).toMatchObject({ user_id: first, pin_order: 5, game_id: 43 })
  expect(state.tables.hall_of_fame).toHaveLength(1)
  await page.getByLabel('Nombre visible').fill('Ana Corpus')
  await page.getByLabel('Biografía').fill('Coleccionista')
  await page.getByLabel('Avatar', { exact: true }).setInputFiles(icon)
  await page.getByLabel('Banner', { exact: true }).setInputFiles(icon)
  const preview = page.getByAltText('Vista previa de Banner')
  await preview.scrollIntoViewIfNeeded()
  await expect.poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(192)
  const frame = (await preview.boundingBox())!
  const x = frame.x + frame.width / 2
  await page.mouse.move(x, frame.y + frame.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, frame.y + frame.height / 4, { steps: 4 })
  await page.mouse.up()
  const banner = page.getByRole('group', { name: 'Banner', exact: true })
  await expect(banner.getByLabel('Posición vertical')).not.toHaveValue('0.5')
  await expect(banner.getByLabel('Posición horizontal')).toHaveValue('0.5')
  state.failUpload = 2
  await click(page, 'Guardar perfil')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(state.objects.size).toBe(0)
  await click(page, 'Guardar perfil')
  await closed(page)
  await expect(page.getByRole('heading', { name: 'Ana Corpus' })).toBeVisible()
  const profile = state.tables.users![0]!
  expect(profile.avatar_url).toContain('/avatars/' + first + '/')
  expect(profile.banner_url).toContain('/banners/' + first + '/')
  expect(state.objects.size).toBe(2)
  expect(state.dimensions.get(String(profile.banner_url).split('/public/')[1]!)).toEqual([192, 64])
  await click(page, 'Editar perfil')
  await page.getByLabel('Avatar', { exact: true }).setInputFiles(icon)
  await click(page, 'Guardar perfil')
  await closed(page)
  expect(state.objects.size).toBe(2)
  await page.getByRole('link', { name: 'Diario', exact: true }).click()
  await expect(page.getByLabel('Año del diario')).toBeVisible()
  await page.getByLabel('Año del diario').selectOption('2024')
  await expect(page.getByRole('link', { name: 'Final Fantasy VII', exact: true })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Secciones del perfil' })
    .getByRole('link', { name: 'Juegos', exact: true })
    .click()
  await page.getByRole('combobox', { name: 'Estado' }).selectOption('completed')
  await expect(page.getByRole('link', { name: /Final Fantasy VII/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Estadísticas', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: /Nivel .*XP/ }).click()
  await expect(page).toHaveURL(/\/perfil\/logros$/)
  await expect(page.getByRole('heading', { name: 'Progresión y logros' })).toBeVisible()
  const badge = page.getByRole('main').locator('[data-saga="final_fantasy"]')
  await expect(badge).toHaveAttribute('data-award-state', 'complete')
  const search = page.getByRole('searchbox', { name: 'Buscar logro' })
  await search.fill('ninguna coincidencia')
  await expect(page.getByText('No hay logros que coincidan con la búsqueda.')).toBeVisible()
  await search.fill('  TERMINA UN JUEGO  ')
  await expect(badge).toBeVisible()
  await expect(badge.locator(':scope > svg')).toBeVisible()
  await expect(badge.locator(':scope > span')).toHaveCount(0)
  await page.getByRole('link', { name: 'Final Fantasy', exact: true }).click()
  await expect(page.getByText(/Desbloqueado 2024-06-02/)).toBeVisible()
  await expect(page.getByRole('main').getByText('Progreso · 1 / 1')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Catálogo asociado' })).toBeVisible()
  expect(state.problems).toEqual([])
})
for (const legacy of [false, true])
  test(
    'colecciones clasificadas, portada y orden · ' + (legacy ? 'histórico' : 'actual'),
    async ({ context, page }) => {
      const state = await libraryFixture(context)
      state.legacy = legacy
      state.tables.user_games!.push({ user_id: first, game_id: 41, status: 'playing' })
      await page.goto('/mis-juegos?vista=colecciones')
      for (const name of ['Favoritos', 'Pendientes']) {
        await click(page, 'Crear colección')
        await page.getByLabel('Nombre de la colección').fill(name)
        await page.getByLabel('Descripción').fill('Mi selección')
        await page.getByLabel('Lista clasificada').check()
        await click(page, 'Guardar colección')
        await closed(page)
      }
      const cards = page.locator('ol > li')
      await expect(cards).toHaveCount(2)
      const positions = await cards.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().top),
      )
      expect(positions[1]).toBe(positions[0])
      await click(page, 'Subir Pendientes')
      await expect(page.getByRole('button', { name: 'Subir Pendientes' })).toBeDisabled()
      await click(page, 'Favoritos')
      await expect(page.getByText('Favoritos', { exact: true })).toHaveCount(1)
      await expect(page.getByText('Mi selección', { exact: true })).toHaveCount(1)
      await click(page, 'Añadir juego')
      await page.getByRole('checkbox', { name: 'Horizonte II' }).check()
      await page.getByRole('checkbox', { name: 'Final Fantasy VII' }).check()
      await click(page, 'Añadir a la colección')
      await closed(page)
      await page.getByRole('button', { name: 'Subir', exact: true }).last().click()
      await expect(page.getByRole('link', { name: '1. Final Fantasy VII' })).toBeVisible()
      await page.getByRole('button', { name: 'Añadir nota' }).first().click()
      await page.getByLabel('Nota en la colección').fill('Obra maestra')
      await click(page, 'Guardar nota')
      await closed(page)
      await expect(page.getByText('Obra maestra')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Editar nota' })).toHaveCount(1)
      await click(page, 'Editar colección')
      await page.getByLabel('Nombre de la colección').fill('Mis favoritos')
      await page.getByLabel('Portada').selectOption('43')
      await click(page, 'Guardar colección')
      await closed(page)
      const row = state.tables.game_groups!.find((g) => g.name === 'Mis favoritos')
      expect(row).toMatchObject({
        cover_game_id: 43,
        description: legacy ? '[#ranked#]\nMi selección' : 'Mi selección',
      })
      await click(page, 'Eliminar colección')
      await click(page, 'Confirmar eliminación')
      await closed(page)
      expect(state.tables.game_group_items).toHaveLength(0)
      expect(state.tables.game_groups).toHaveLength(1)
      expect(state.problems).toEqual([])
    },
  )
test('estantería por edición y selección en lote', async ({ context, page }) => {
  const state = await libraryFixture(context)
  state.tables.user_games!.push({ user_id: first, game_id: 41, status: 'completed' })
  await page.goto('/mis-juegos?vista=estanteria')
  for (const platform of ['PS2', 'PS3']) {
    await click(page, 'Añadir juegos a la estantería')
    await page.getByRole('combobox', { name: 'Plataforma' }).selectOption(platform)
    await page.getByLabel('Solo juegos compatibles').uncheck()
    await page.getByRole('checkbox', { name: 'Horizonte II' }).check()
    if (platform === 'PS2') await page.getByLabel('Final Fantasy VII').check()
    await click(page, 'Guardar estantería')
    await closed(page)
  }
  expect(state.tables.user_game_platforms).toHaveLength(3)
  await click(page, 'Horizonte II · PS2')
  await page.getByRole('combobox', { name: 'Plataforma' }).selectOption('PS3')
  await click(page, 'Guardar estantería')
  await closed(page)
  expect(state.tables.user_game_platforms).toHaveLength(2)
  await click(page, 'Ver carátulas')
  await click(page, 'Horizonte II · PS3')
  await page.getByLabel('Retirar esta edición').check()
  await click(page, 'Confirmar retirada')
  await closed(page)
  expect(state.tables.user_game_platforms).toHaveLength(1)
})
test('subida por lotes, compensación y limpieza tras confirmar cambios', async ({ context, page }) => {
  const state = await libraryFixture(context)
  await page.goto('/mis-juegos/41')
  await manage(page)
  await click(page, 'Nueva reseña')
  const large = 'public/icons/Icon-512.png'
  await page.getByLabel('Añadir fotos').setInputFiles([icon, large, icon, large])
  state.failUpload = 2
  await click(page, 'Guardar reseña')
  await expect(page.getByRole('dialog').getByRole('alert')).toBeVisible()
  expect(state.objects.size).toBe(0)
  expect(state.tables.reviews).toHaveLength(0)
  expect(state.uploads).toBe(3)
  await click(page, 'Guardar reseña')
  await closed(page)
  expect(state.peak).toBeLessThanOrEqual(3)
  expect(state.objects.size).toBe(4)
  const review = state.tables.reviews![0]!
  const photos = review.image_urls as string[]
  expect(photos.map((url) => state.dimensions.get(url.split('/public/')[1]!)?.[0])).toEqual([
    192, 512, 192, 512,
  ])
  await manage(page)
  await click(page, 'Quitar foto 2')
  state.failCleanup = true
  await click(page, 'Guardar reseña')
  await closed(page)
  await expect(page.getByText(/archivos antiguos pendientes/)).toBeVisible()
  expect(review.image_urls).toHaveLength(3)
  expect(state.tables.reviews).toHaveLength(1)
})
test('conserva una edición concurrente y avisa al autor del borrador', async ({ context, page }) => {
  const state = await libraryFixture(context)
  const review = {
    user_id: first,
    game_id: 41,
    id: '00000000-0000-4000-8000-000000000033',
    status: 'playing',
    created_at: '2025-01-03',
    comment: 'Texto inicial',
  }
  state.tables.reviews!.push(review)
  await page.goto('/mis-juegos/41')
  await manage(page)
  await page.getByLabel('Comentario').fill('Mi borrador')
  review.comment = 'Cambio remoto'
  await click(page, 'Guardar reseña')
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('otra sesión')
  expect(review.comment).toBe('Cambio remoto')
  await expect(page.getByLabel('Comentario')).toHaveValue('Mi borrador')
  await click(page, 'Cancelar')
  await closed(page)
  await manage(page)
  await expect(page.getByRole('dialog').getByLabel('Comentario')).toHaveValue('Cambio remoto')
})
test('solo crea el perfil ausente del usuario autenticado', async ({ context, page }) => {
  const state = await libraryFixture(context)
  state.tables.users = []
  await page.goto('/perfil/' + second)
  await expect(page.getByRole('heading', { name: 'Perfil no disponible' })).toBeVisible()
  expect(state.tables.users).toHaveLength(0)
  await page.goto('/perfil')
  await expect(page.getByText('@ana')).toBeVisible()
  expect(state.tables.users).toHaveLength(1)
  await click(page, 'Editar perfil')
  await page.getByLabel('Nombre de usuario').fill('a!')
  await click(page, 'Guardar perfil')
  await expect(page.getByRole('alert')).toContainText('3 a 30')
  expect(state.tables.users[0]).toMatchObject({ id: first, username: 'ana' })
  expect(state.problems).toEqual([])
})
test('biblioteca grande paginada, filtros y regreso con caché', async ({ context, page }, info) => {
  const state = libraryState()
  for (let i = 1000; i < 2200; i++) {
    state.tables.games!.push({ igdb_id: i, title: 'Colección ' + i })
    state.tables.user_games!.push({ user_id: first, game_id: i, status: i < 1200 ? 'beaten' : 'to_play' })
  }
  await libraryFixture(context, first, state)
  await page.goto('/mis-juegos?vista=biblioteca')
  await expect(page.getByLabel('Estado')).toHaveValue('beaten')
  await expect(page.getByRole('link', { name: /Colección 1000/ })).toBeVisible()
  expect(state.pages).toEqual([0, 500, 1000])
  expect(await page.locator('a[href^="/mis-juegos/"]').count()).toBeLessThan(150)
  await page.getByLabel('Estado').selectOption('to_play')
  await page.getByLabel('Filtrar por título').fill('2199')
  await expect(page.getByRole('link', { name: /Colección 2199/ })).toBeVisible()
  await page.getByRole('link', { name: 'Estantería', exact: true }).click()
  await expect(page.getByText('La estantería está vacía.')).toBeVisible()
  const start = await page.evaluate(() => performance.now())
  await page.getByRole('link', { name: 'Mi biblioteca' }).click()
  await expect(page.getByRole('link', { name: /Colección 1000/ })).toBeVisible()
  const elapsed = Math.round((await page.evaluate(() => performance.now())) - start)
  console.log(info.project.name + ' · regreso a 1.201 juegos: ' + elapsed + ' ms')
  expect(state.pages).toEqual([0, 500, 1000])
  await page
    .getByRole('navigation', { name: 'Pestañas de Corpus' })
    .getByRole('link', { name: 'Perfil' })
    .click()
  const awards = page.getByRole('region', { name: 'Logros', exact: true })
  await expect(awards.getByRole('link', { name: /Final Fantasy 1/ })).toBeVisible()
  await awards.getByRole('link', { name: 'Ver todos' }).click()
  await expect(page.getByRole('searchbox', { name: 'Buscar logro' })).toBeVisible()
  expect(state.pages).toEqual([0, 500, 1000])
})
test('perfil, formulario y estantería accesibles a 320 píxeles', async ({ context, page }) => {
  await libraryFixture(context)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/perfil')
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible()
  await accessible(page)
  await page.goto('/mis-juegos?vista=estanteria')
  await expect(page.getByText('La estantería está vacía.')).toBeVisible()
  await accessible(page)
  await page.goto('/mis-juegos/41')
  await manage(page)
  await click(page, 'Nueva reseña')
  await expect(page.getByRole('checkbox', { name: 'Luis' })).toBeVisible()
  await accessible(page)
})

test('el acceso a editar desde Inicio recupera la reseña en curso y respeta el historial', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.reviews!.push({
    id: '00000000-0000-4000-8000-000000000075',
    game_id: 41,
    user_id: first,
    status: 'playing',
    created_at: '2025-01-03',
    comment: 'Partida actual',
  })
  await page.goto('/inicio/41?editar=actual')
  const modal = page.getByRole('dialog')
  await expect(modal.getByLabel('Comentario')).toHaveValue('Partida actual')
  await modal.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await closed(page)
  await expect(page).toHaveURL(/\/inicio\/41$/)
  expect(state.tables.reviews![0]!.comment).toBe('Partida actual')
})

test('la sección enlazada sigue a la vista al estrechar la pantalla sin desplazamiento vertical', async ({
  context,
  page,
}) => {
  await libraryFixture(context)
  for (const [path, title] of [
    ['/mis-juegos?vista=colecciones', 'Colecciones'],
    ['/perfil?vista=amigos', 'Amigos'],
    ['/buscar/41?vista=comunidad', 'Comunidad'],
  ] as const) {
    await page.setViewportSize({ width: 320, height: 800 })
    await page.goto(path)
    const current = page.locator('nav[data-segments] a[aria-current="page"]')
    await expect(current).toHaveText(title)
    for (const width of [320, 1280, 390]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(current).toBeInViewport({ ratio: 0.99 })
      expect(await page.evaluate(() => window.scrollY)).toBe(0)
    }
  }
})
