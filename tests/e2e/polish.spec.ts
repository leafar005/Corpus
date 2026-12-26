import { test, expect } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { libraryFixture } from '../fixtures/library'
import { socialFixture, current, review } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test('Ajustes conserva las pestañas y distingue negro local, oscuro y sistema', async ({ page, context }) => {
  const { account } = await catalogFixture(context, true)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/ajustes?seccion=apariencia')
  const theme = page.getByRole('combobox', { name: 'Tema', exact: true })
  const root = page.locator('html')
  await expect(theme).toHaveValue('system')
  await expect(root).toHaveCSS('background-color', 'rgb(28, 28, 32)')
  await expect(page.getByRole('navigation', { name: 'Pestañas de Corpus' }).getByRole('link')).toHaveCount(5)
  await theme.selectOption('black')
  await expect(root).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect.poll(() => account.settings.get(first)?.theme_mode).toBe('dark')
  await page.reload()
  await expect(theme).toHaveValue('black')
  await expect(root).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await theme.selectOption('dark')
  await expect(root).toHaveCSS('background-color', 'rgb(28, 28, 32)')
  await page.getByRole('link', { name: 'Volver a ajustes' }).click()
  await page.getByRole('link', { name: 'Volver al perfil' }).click()
  await expect(page).toHaveURL('/perfil')
})

test('la reseña propia tiene acciones en ambas rutas y solo se elimina al confirmar', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context, second)
  const edit = page.getByRole('link', { name: 'Editar reseña', exact: true })
  const remove = page.getByRole('button', { name: 'Eliminar reseña', exact: true })
  for (const path of ['/actividad/resena/' + review, '/actividad/post/' + current]) {
    await page.goto(path)
    await expect(edit).toHaveAttribute('href', '/actividad/41?editar=' + review)
    await expect(page.getByRole('link', { name: 'Ver reseña' })).toHaveCount(0)
    await remove.click()
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
    expect(state.tables.reviews).toHaveLength(1)
  }
  await remove.click()
  await page.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await expect(page).toHaveURL('/actividad')
  expect(state.tables.reviews).toHaveLength(0)
})

test('la historia se puede pausar, valorar y comentar sin salir del visor', async ({ page, context }) => {
  const state = await socialFixture(context)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/actividad')
  await page.getByRole('button', { name: /Historia de Luis/ }).click()
  const viewer = page.getByRole('dialog')
  await viewer.getByRole('button', { name: 'Pausar' }).click()
  await viewer.getByRole('button', { name: 'Siguiente' }).click()
  await expect(viewer.getByText('Partida en equipo')).toBeVisible()
  await expect(viewer.locator('[data-phase=active]')).toHaveCSS('animation-play-state', 'paused')
  const like = viewer.getByRole('button', { name: 'Me gusta' })
  await like.click()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  await viewer.getByRole('textbox').fill('¡Qué final!')
  await viewer.getByRole('button', { name: 'Publicar comentario' }).click()
  await expect(viewer.getByText('Comentario publicado')).toBeVisible()
  expect(state.tables.review_comments).toContainEqual(
    expect.objectContaining({ post_id: current, user_id: first, content: '¡Qué final!' }),
  )
  await viewer.getByRole('link', { name: 'Ver publicación' }).click()
  await expect(page.getByText('¡Qué final!')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Editar reseña' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Eliminar reseña' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(page).toHaveURL('/actividad')
})

test('la portada de Inicio y la de la ficha conservan su caja al terminar la carga', async ({
  page,
  context,
}) => {
  await catalogFixture(context, true)
  await context.route('**/rest/v1/user_games?*', (route) =>
    route.request().url().includes('status=eq.playing')
      ? route.fulfill({
          json: [
            {
              game_id: 41,
              games: {
                igdb_id: 41,
                title: 'Horizonte II',
                cover_url: 'https://images.igdb.com/portrait.jpg',
              },
            },
          ],
        })
      : route.fallback(),
  )
  await context.route('**/rest/v1/reviews?*', (route) =>
    route.fulfill({
      json: [{ id: review, status: 'playing', completion_type: 'on_hold', created_at: '2026-01-02' }],
    }),
  )
  for (const [path, shape, name] of [
    ['/inicio', 'hero', 'Abrir Horizonte II'],
    ['/buscar/41', 'detail', 'Ampliar portada de Horizonte II'],
  ] as const) {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const pattern = /^https:\/\/supabase\.corpus\.test\/(?:rest|functions)\/v1\/(?!user_settings)/
    await context.route(pattern, async (route) => {
      await gate
      return route.fallback()
    })
    await page.goto(path)
    const bone = page.locator('[data-skeleton=' + shape + '] [data-poster]')
    const before = await bone.boundingBox().finally(release)
    const cover = page.getByRole(shape === 'detail' ? 'button' : 'link', { name, exact: true })
    await expect(cover).toBeVisible()
    const after = await cover.boundingBox()
    await context.unroute(pattern)
    for (const key of ['x', 'y', 'width', 'height'] as const)
      expect(Math.abs(before![key] - after![key]), key).toBeLessThan(3)
  }
  await expect(page.getByRole('button', { name: /En pausa · Registrar o editar partida/ })).toBeVisible()
})

test('las carátulas del perfil se elevan con la nota y sin recuadro al pasar el ratón', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.games![1]!.cover_url = 'https://images.igdb.com/profile.jpg'
  state.tables.hall_of_fame!.push({ user_id: first, game_id: 43, pin_order: 5 })
  await page.goto('/perfil')
  const hover = await page.evaluate(() => matchMedia('(hover: hover)').matches)
  for (const title of ['Hall of Fame', 'Terminados']) {
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) }).last()
    const game = section.getByTitle('Final Fantasy VII')
    const image = game.locator('img')
    await expect(image).toBeVisible()
    await image.scrollIntoViewIfNeeded()
    const offset = () => image.evaluate((img) => img.getBoundingClientRect().top + scrollY)
    const before = await offset()
    if (hover) {
      await image.hover()
      await expect.poll(offset).toBeCloseTo(before - 3, 1)
      await expect(image).toHaveCSS('box-shadow', 'none')
      if (title === 'Terminados') {
        const note = game.locator('b')
        await expect(note).toHaveText('8')
        expect((await note.boundingBox())!.y).toBeGreaterThanOrEqual((await image.boundingBox())!.y)
      }
      await page.mouse.move(0, 0)
      await expect.poll(offset).toBeCloseTo(before, 1)
    }
    await expect(game).toHaveAttribute('href', '/perfil/43')
  }
})

test('el avatar del perfil y la primera historia no desplazan el contenido al cargarse', async ({
  context,
  page,
}) => {
  await socialFixture(context)
  for (const [path, marker] of [
    ['/perfil', '[data-profile-avatar]'],
    ['/actividad', '[data-story-avatar]'],
  ] as const) {
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const pattern = /^https:\/\/supabase\.corpus\.test\/rest\/v1\/(?!user_settings)/
    await context.route(pattern, async (route) => {
      await gate
      return route.fallback()
    })
    await page.goto(path)
    const before = await page.locator(marker).first().boundingBox().finally(release)
    const avatar =
      path === '/perfil'
        ? page.locator('header[data-top-art] [data-profile-avatar]')
        : page
            .getByRole('button', { name: /Historia de Luis/ })
            .locator('[data-story-avatar]')
    await expect(avatar).toBeVisible()
    await page.evaluate(() => document.fonts.ready.then(() => true))
    const after = await avatar.boundingBox()
    await context.unroute(pattern)
    for (const key of ['x', 'y', 'width', 'height'] as const)
      expect(Math.abs(before![key] - after![key]), path + ' ' + key).toBeLessThan(5)
  }
})

test('Inicio mantiene a la misma altura el saludo, el título y los botones entre títulos cortos y largos', async ({
  page,
  context,
}) => {
  await catalogFixture(context, true)
  await context.route('**/rest/v1/user_games?*', (route) =>
    route.request().url().includes('status=eq.playing')
      ? route.fulfill({
          json: [
            {
              game_id: 41,
              games: { igdb_id: 41, title: 'Luz', cover_url: 'https://images.igdb.com/one.jpg' },
            },
            {
              game_id: 45,
              games: {
                igdb_id: 45,
                title: 'Crónicas del Horizonte Infinito: Edición Definitiva de Coleccionista',
                cover_url: 'https://images.igdb.com/two.jpg',
              },
            },
          ],
        })
      : route.fallback(),
  )
  await context.route('**/rest/v1/reviews?*', (route) =>
    new URL(route.request().url()).searchParams.get('select')?.startsWith('id,game_id,status,rating,completion_type')
      ? route.fulfill({ json: [] })
      : route.fallback(),
  )
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/inicio')
    const hero = page.getByRole('region', { name: 'Destacados' })
    const measure = async () => ({
      welcome: (await hero.getByText('Bienvenido, Ana').boundingBox())!.y,
      now: (await hero.getByText('Jugando actualmente').boundingBox())!.y,
      title: (await hero.getByRole('heading', { level: 2 }).boundingBox())!.y,
      edit: (await hero.getByRole('link', { name: 'Editar reseña' }).boundingBox())!.y,
      view: (await hero.getByRole('link', { name: 'Ver ficha' }).boundingBox())!.y,
    })
    await expect(hero.getByRole('heading', { level: 2 })).toHaveText('Luz')
    const shortPos = await measure()
    await hero.getByRole('button', { name: 'Imagen siguiente' }).click({ position: { x: 18, y: 47 } })
    await expect(hero.getByRole('heading', { level: 2 })).toContainText('Crónicas del Horizonte Infinito')
    const longPos = await measure()
    for (const key of ['welcome', 'now', 'title', 'edit', 'view'] as const) {
      expect(Math.abs(shortPos[key] - longPos[key]), viewport.width + ':' + key).toBeLessThan(1)
    }
  }
})
