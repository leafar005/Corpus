import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import type { Locator } from '@playwright/test'
import { test, expect } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { libraryFixture } from '../fixtures/library'
import { socialFixture, current, review } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test('tarjetas sin bordes, píldoras de selección y acciones de reseña redondeadas', async ({ context, page }) => {
  await libraryFixture(context)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const checkButton = async (control: Locator, shape: 'pill' | 'rounded') => {
    await expect(control).toBeVisible()
    await expect(control).toHaveCSS('border-top-width', '0px')
    const { radius, height } = await control.evaluate(el => ({
      radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
      height: el.clientHeight,
    }))
    expect(radius).toBeGreaterThan(0)
    if (shape === 'pill') {
      expect(radius).toBeGreaterThanOrEqual(height / 2)
      expect(height).toBeLessThanOrEqual(34)
    } else expect(radius).toBeLessThan(height / 2)
  }
  await page.goto('/perfil')
  const card = page.getByRole('region', { name: 'Logros', exact: true })
  await expect(card).toBeVisible()
  await expect(card).toHaveCSS('border-top-width', '0px')
  await expect(card).toHaveCSS('box-shadow', 'none')
  await expect(card).not.toHaveCSS('border-top-left-radius', '0px')
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    const background = await page.locator('html').evaluate(el => getComputedStyle(el).backgroundColor)
    await expect(card).not.toHaveCSS('background-color', background)
    await expect(card).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  }
  await checkButton(page.getByRole('button', { name: 'Editar perfil' }), 'rounded')
  await checkButton(page.locator('[data-segments] a[aria-current]'), 'pill')
  await page.goto('/buscar')
  await page.locator('main summary').first().click()
  await page.getByRole('button', { name: /^Plataformas/ }).click()
  const platform = page.getByLabel('PlayStation 5', { exact: true })
  await checkButton(page.locator('label').filter({ has: platform }), 'pill')
  expect((await platform.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.goto('/mis-juegos/41')
  await checkButton(page.locator('[data-game-tabs] a[aria-current]'), 'pill')
  const manage = page.getByRole('button', { name: /Registrar o editar partida/ })
  await checkButton(manage, 'rounded')
  await manage.click()
  const dialog = page.getByRole('dialog')
  await checkButton(dialog.getByRole('button', { name: 'Jugando' }), 'pill')
  const add = dialog.getByRole('button', { name: 'Nueva reseña' })
  await checkButton(add, 'rounded')
  await add.click()
  await checkButton(dialog.getByRole('button', { name: 'Guardar reseña' }), 'rounded')
  const overall = dialog.getByRole('spinbutton', { name: 'Nota global' })
  const gameplay = dialog.getByRole('spinbutton', { name: 'Jugabilidad' })
  const fontSize = (input: Locator) => input.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  expect(await fontSize(overall)).toBeGreaterThanOrEqual(1.75 * await fontSize(gameplay))
  await overall.fill('8.7')
  await dialog.getByRole('slider', { name: 'Ajustar nota global' }).press('ArrowRight')
  await expect(overall).toHaveValue('8.8')
  await expect(gameplay).toHaveValue('')
})

test('Ajustes conserva las pestañas y distingue negro local, oscuro y sistema', async ({ page, context }) => {
  const { account } = await catalogFixture(context, true)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/ajustes?seccion=apariencia')
  const theme = page.getByRole('combobox', { name: 'Tema', exact: true })
  const root = page.locator('html')
  await expect(theme).toHaveValue('system')
  await expect(root).toHaveCSS('background-color', 'rgb(18, 18, 18)')
  await expect(page.getByRole('navigation', { name: 'Pestañas de Corpus' }).getByRole('link')).toHaveCount(5)
  await theme.selectOption('black')
  await expect(root).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect.poll(() => account.settings.get(first)?.theme_mode).toBe('dark')
  await page.reload()
  await expect(theme).toHaveValue('black')
  await expect(root).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await theme.selectOption('dark')
  await expect(root).toHaveCSS('background-color', 'rgb(18, 18, 18)')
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

test('el skeleton inicial y el de paginación de Explorar coinciden con las columnas de la cuadrícula', async ({
  context,
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await catalogFixture(context, true)
  let releaseFirst!: () => void
  const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve })
  let releaseSecond!: () => void
  const secondGate = new Promise<void>((resolve) => { releaseSecond = resolve })
  await context.route('**/functions/v1/igdb-proxy', async (route) => {
    const query = String(route.request().postDataJSON()?.query ?? '')
    if (query.includes('offset 0;')) {
      await firstGate
      return route.fallback()
    }
    if (query.includes('offset 35;')) {
      await secondGate
      return route.fallback()
    }
    return route.fallback()
  })
  await page.goto('/buscar')
  const skeletonGrid = page.locator('[data-skeleton="grid"] i')
  await expect(skeletonGrid.first()).toBeVisible()
  const skelBoxes = await skeletonGrid.evaluateAll((els) => {
    const firstY = els[0]!.getBoundingClientRect().top
    return els
      .map((el) => el.getBoundingClientRect())
      .filter((r) => Math.abs(r.top - firstY) < 2)
      .map((r) => ({ x: r.x, width: r.width }))
  })
  const cols = skelBoxes.length
  expect(cols).toBeGreaterThanOrEqual(5)
  releaseFirst()
  const firstRowCards = page.locator('#populares [data-index="0"] a[href^="/buscar/"]')
  await expect(firstRowCards).toHaveCount(cols)
  const realBoxes = await firstRowCards.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, width: r.width }
    }),
  )
  for (let i = 0; i < cols; i++) {
    expect(Math.abs(skelBoxes[i]!.x - realBoxes[i]!.x)).toBeLessThan(1.5)
    expect(Math.abs(skelBoxes[i]!.width - realBoxes[i]!.width)).toBeLessThan(1.5)
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const moreCards = page.locator('#populares [data-skeleton-card]')
  await expect(moreCards).toHaveCount(cols)
  await expect(page.getByRole('button', { name: 'Cargando…' })).toHaveCount(0)
  const moreBoxes = await moreCards.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, width: r.width }
    }),
  )
  for (let i = 0; i < cols; i++) {
    expect(Math.abs(moreBoxes[i]!.x - realBoxes[i]!.x)).toBeLessThan(1.5)
    expect(Math.abs(moreBoxes[i]!.width - realBoxes[i]!.width)).toBeLessThan(1.5)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  releaseSecond()
  await expect(moreCards).toHaveCount(0)
})

test('las colecciones muestran hasta cuatro portadas en fila horizontal y los bundles cuatro en escritorio y tres en móvil', async ({
  context,
  page,
}) => {
  const { tables } = await libraryFixture(context)
  const group_id = crypto.randomUUID()
  tables.game_groups!.push({ id: group_id, user_id: first, name: 'Saga completa', is_ranked: false, sort_order: 0 })
  for (const [igdb_id, title] of [[45, 'Juego 3'], [46, 'Juego 4'], [47, 'Juego 5']] as const) {
    tables.games!.push({ igdb_id, title })
  }
  for (const game of tables.games!) game.cover_url = 'https://images.igdb.com/' + game.igdb_id + '.jpg'
  tables.game_group_items = [41, 43, 45, 46, 47].map((game_id, sort_order) => ({
    id: crypto.randomUUID(),
    game_id,
    group_id,
    sort_order,
  }))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/mis-juegos?vista=colecciones')
  const card = page.getByRole('listitem').filter({ has: page.getByRole('button', { name: 'Saga completa', exact: true }) })
  const covers = card.locator('img')
  await expect(covers).toHaveCount(4)
  const boxes = await covers.evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.x, y: r.y, width: r.width, height: r.height }
    }),
  )
  for (let i = 0; i < 4; i++) {
    expect(Math.abs(boxes[i]!.y - boxes[0]!.y)).toBeLessThan(1.5)
    expect(Math.abs(boxes[i]!.height - boxes[0]!.height)).toBeLessThan(1.5)
    if (i > 0) {
      expect(boxes[i]!.x).toBeGreaterThan(boxes[i - 1]!.x)
      expect(boxes[i]!.x).toBeLessThan(boxes[i - 1]!.x + boxes[i - 1]!.width)
    }
  }

  await catalogFixture(context, true)
  const fiveGames = [1, 2, 3, 4, 5].map((id) => ({
    id,
    igdb_id: id,
    title: 'Oferta ' + id,
    cover_url: 'https://images.igdb.com/b' + id + '.jpg',
  }))
  await context.route('**/rest/v1/active_bundles?*', (route) =>
    route.fulfill({
      json: [
        {
          id: 'five-pack',
          title: 'Mega Pack',
          store_name: 'Humble Bundle',
          url: 'https://www.humblebundle.com/',
          end_date: new Date(Date.now() + 86400000).toISOString(),
          tiers: [{ name: 'Nivel 1', games: fiveGames }],
        },
      ],
    }),
  )
  await page.goto('/buscar')
  const bundleCovers = page.locator('#bundles li a[aria-label^="Abrir ficha de "]')
  await expect(bundleCovers).toHaveCount(4)
  for (let i = 0; i < 4; i++) await expect(bundleCovers.nth(i)).toBeVisible()

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 320, height: 800 },
  ]) {
    await page.setViewportSize(viewport)
    for (let i = 0; i < 3; i++) await expect(bundleCovers.nth(i)).toBeVisible()
    await expect(bundleCovers.nth(3)).toBeHidden()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
})

test('el perfil muestra las plataformas en mosaico y Editar perfil permite arrastrarlas en vivo', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.users![0]!.platforms = ['pc', 'playstation', 'xbox', 'switch', '3ds']
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/perfil')
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Plataformas', exact: true }) })
  const tiles = section.locator('li')
  await expect(tiles).toHaveCount(5)
  const expectedLabels = ['PC', 'PlayStation', 'Xbox', 'Nintendo Switch', 'Nintendo 3DS']
  for (let i = 0; i < expectedLabels.length; i++) {
    await expect(tiles.nth(i)).toHaveAttribute('title', expectedLabels[i]!)
    const box = (await tiles.nth(i).boundingBox())!
    expect(Math.abs(box.width - box.height)).toBeLessThanOrEqual(2)
    expect(box.width).toBeGreaterThanOrEqual(36)
    expect(box.width).toBeLessThanOrEqual(48)
  }
  const a11yProfile = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yProfile.violations).toEqual([])

  await page.getByRole('button', { name: 'Editar perfil' }).click()
  const source = page.getByRole('button', { name: 'Reordenar 3ds' })
  const target = page.getByRole('button', { name: 'Reordenar pc' })
  await source.scrollIntoViewIfNeeded()
  const from = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 })
  const pcTile = target.locator('..')
  await expect(pcTile).not.toHaveCSS('transform', 'none')
  await page.mouse.up()
  const a11yEdit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yEdit.violations).toEqual([])
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect.poll(() => state.tables.users![0]!.platforms).toEqual([
    '3ds',
    'pc',
    'playstation',
    'xbox',
    'switch',
  ])
  await expect(tiles.first()).toHaveAttribute('title', 'Nintendo 3DS')
})

test('Colecciones, juegos de una colección clasificada y Estantería tienen drag and drop en vivo persistente', async ({
  context,
  page,
}) => {
  test.slow()
  const { tables } = await libraryFixture(context)
  const rankedId = crypto.randomUUID()
  tables.game_groups = [
    { id: rankedId, user_id: first, name: 'Favoritos', description: 'Top', is_ranked: true, sort_order: 0 },
    { id: crypto.randomUUID(), user_id: first, name: 'Pendientes', sort_order: 1 },
    { id: crypto.randomUUID(), user_id: first, name: 'Sagas', sort_order: 2 },
  ]
  tables.games!.push({ igdb_id: 45, title: 'Chrono Trigger', cover_url: 'https://images.igdb.com/45.jpg' })
  tables.game_group_items = [41, 43, 45].map((game_id, sort_order) => ({
    id: crypto.randomUUID(),
    group_id: rankedId,
    game_id,
    sort_order,
  }))
  tables.user_game_platforms = [
    { user_id: first, game_id: 41, platform_name: 'SNES', created_at: '2026-01-03T10:00:00Z' },
    { user_id: first, game_id: 43, platform_name: 'PS5', created_at: '2026-01-02T10:00:00Z' },
    { user_id: first, game_id: 45, platform_name: 'Nintendo Switch', created_at: '2026-01-01T10:00:00Z' },
  ]
  await page.setViewportSize({ width: 1280, height: 900 })

  // 1. Mosaico de colecciones
  await page.goto('/mis-juegos?vista=colecciones')
  const colFrom = (await page.getByRole('button', { name: 'Reordenar Sagas' }).boundingBox())!
  const colTo = (await page.getByRole('button', { name: 'Reordenar Favoritos' }).boundingBox())!
  await page.mouse.move(colFrom.x + colFrom.width / 2, colFrom.y + colFrom.height / 2)
  await page.mouse.down()
  await page.mouse.move(colTo.x + colTo.width / 2, colTo.y + colTo.height / 2, { steps: 10 })
  await expect(page.locator('[data-drag-placeholder]')).toBeVisible()
  await expect(page.locator('ol > li[data-order="0"]')).not.toHaveCSS('transform', 'none')
  await page.mouse.up()
  await expect(page.locator('ol > li').first()).toContainText('Sagas')
  await page.reload()
  await expect(page.locator('ol > li').first()).toContainText('Sagas')
  const a11yGroups = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yGroups.violations).toEqual([])

  // 2. Juegos dentro de una colección clasificada
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Favoritos', exact: true })).toBeVisible()
  await expect(page.locator('[data-tab-exit], [data-page-layer="back"]')).toHaveCount(0)
  const itemGrip = page.getByRole('button', { name: 'Reordenar Chrono Trigger' })
  const firstItemCard = page.locator('ol > li[data-order="0"]')
  const iFrom = (await itemGrip.boundingBox())!
  const iTo = (await firstItemCard.boundingBox())!
  await page.mouse.move(iFrom.x + iFrom.width / 2, iFrom.y + iFrom.height / 2)
  await page.mouse.down()
  await page.mouse.move(iTo.x + iTo.width / 2, iTo.y + iTo.height / 2, { steps: 10 })
  await expect(page.locator('[data-drag-placeholder]')).toBeVisible()
  await expect(firstItemCard).not.toHaveCSS('transform', 'none')
  await expect(page.locator('ol > li[data-order="2"]')).toContainText('#1')
  await page.mouse.up()
  await expect(page.locator('ol > li').first()).toContainText('Chrono Trigger')
  await page.reload()
  await expect(page.locator('ol > li').first()).toContainText('Chrono Trigger')
  const a11yItems = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yItems.violations).toEqual([])

  // 3. Estantería (vista lomos)
  await page.goto('/mis-juegos?vista=estanteria')
  const spineFirst = page.locator('[data-reorderable] > [data-order="0"]')
  const spineThird = page.locator('[data-reorderable] > [data-order="2"]')
  const sFrom = (await spineThird.boundingBox())!
  const sTo = (await spineFirst.boundingBox())!
  await page.mouse.move(sFrom.x + sFrom.width / 2, sFrom.y + sFrom.height / 2)
  await page.mouse.down()
  await page.mouse.move(sTo.x + sTo.width / 2, sTo.y + sTo.height / 2, { steps: 10 })
  await expect(page.locator('[data-drag-placeholder]')).toBeVisible()
  await expect(spineFirst).not.toHaveCSS('transform', 'none')
  await page.mouse.up()
  await expect(spineFirst).toContainText('Chrono Trigger')
  await page.reload()
  await expect(page.locator('[data-reorderable] > [data-order="0"]')).toContainText('Chrono Trigger')

  // 4. Estantería (vista carátulas)
  await page.getByRole('button', { name: 'Ver carátulas' }).click()
  const boxFirst = page.locator('[data-reorderable] > [data-order="0"]')
  const boxThird = page.locator('[data-reorderable] > [data-order="2"]')
  const bFrom = (await boxThird.boundingBox())!
  const bTo = (await boxFirst.boundingBox())!
  await page.mouse.move(bFrom.x + bFrom.width / 2, bFrom.y + bFrom.height / 2)
  await page.mouse.down()
  await page.mouse.move(bTo.x + bTo.width / 2, bTo.y + bTo.height / 2, { steps: 10 })
  await expect(page.locator('[data-drag-placeholder]')).toBeVisible()
  await expect(boxFirst).not.toHaveCSS('transform', 'none')
  await page.mouse.up()
  await expect(boxFirst).toContainText('Final Fantasy VII')
  await page.reload()
  await expect(page.locator('[data-reorderable] > [data-order="0"]')).toContainText('Final Fantasy VII')
  const a11yShelf = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yShelf.violations).toEqual([])
})

test('la ficha usa los colores de marca de Flutter en Plataformas y la paleta de cuatro colores en Estadísticas de la comunidad', async ({
  context,
  page,
}) => {
  await catalogFixture(context, true)
  await context.route('**/functions/v1/igdb-proxy', async (route) => {
    const query = String(route.request().postDataJSON()?.query ?? '')
    if (query.includes('where id = 41;')) {
      return route.fulfill({
        json: [
          {
            id: 41,
            name: 'Horizonte II',
            game_type: 0,
            cover: { image_id: 'co41' },
            summary: 'Un mundo por descubrir.',
            platforms: [
              { name: 'Xbox Series X|S' },
              { name: 'PlayStation 5' },
              { name: 'Nintendo Switch' },
              { name: 'Android' },
              { name: 'Wii' },
            ],
          },
        ],
      })
    }
    return route.fallback()
  })
  await context.route('**/rest/v1/stash_game_stats?*', (route) =>
    route.fulfill({
      json: [
        {
          stash_rating: 8.3,
          want_count: 2566,
          playing_count: 3962,
          played_count: 7064,
          last_stats_checked_at: new Date().toISOString(),
        },
      ],
    }),
  )
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/buscar/41')
  const platformsSection = page.locator('section[data-field="platforms"]')
  const xbox = platformsSection.locator('[data-platform]').filter({ hasText: 'Xbox Series X|S' })
  const ps5 = platformsSection.locator('[data-platform]').filter({ hasText: 'PlayStation 5' })
  const sw = platformsSection.locator('[data-platform]').filter({ hasText: 'Nintendo Switch' })
  const android = platformsSection.locator('[data-platform]').filter({ hasText: 'Android' })
  const wii = platformsSection.locator('[data-platform]').filter({ hasText: 'Wii' })
  await expect(xbox).toHaveCSS('background-color', 'rgb(16, 124, 16)')
  await expect(xbox).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(ps5).toHaveCSS('background-color', 'rgb(0, 55, 145)')
  await expect(ps5).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(sw).toHaveCSS('background-color', 'rgb(230, 0, 18)')
  await expect(sw).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(android).toHaveCSS('background-color', 'rgb(61, 220, 132)')
  await expect(android).toHaveCSS('color', 'rgb(33, 33, 33)')
  await expect(android.locator('> [aria-hidden]')).toHaveCSS('color', 'rgb(33, 33, 33)')
  await expect(wii).toHaveCSS('background-color', 'rgb(158, 158, 158)')
  await expect(wii).toHaveCSS('color', 'rgb(33, 33, 33)')

  const stats = page.locator('section[data-field="stash_stats"] li[data-stat]')
  await expect(stats).toHaveCount(4)
  const colors = await stats.evaluateAll((els) =>
    els.map((el) => {
      const cs = getComputedStyle(el)
      return { key: el.getAttribute('data-stat'), color: cs.color, border: cs.borderTopWidth }
    }),
  )
  expect(colors.every((c) => c.border === '1px')).toBe(true)
  expect(new Set(colors.map((c) => c.color)).size).toBe(4)
  await expect(page.locator('li[data-stat="stash_rating"]')).toHaveCSS('color', 'rgb(255, 193, 7)')
  await expect(page.locator('li[data-stat="playing_count"]')).toHaveCSS('color', 'rgb(102, 187, 106)')
  await expect(page.locator('li[data-stat="played_count"]')).toHaveCSS('color', 'rgb(105, 161, 255)')

  const a11yDark = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yDark.violations).toEqual([])

  await page.emulateMedia({ colorScheme: 'light' })
  const a11yLight = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yLight.violations).toEqual([])
})

test('Actividad y Amigos toleran migraciones remotas pendientes, ordenan amigos por XP y aplican colores de estado', async ({
  context,
  page,
}) => {
  const { tables } = await socialFixture(context, first)
  const lowId = crypto.randomUUID()
  const highId = crypto.randomUUID()
  tables.users!.find((u) => u.id === second)!.xp = 400
  tables.users!.push(
    { id: lowId, username: 'bajo', display_name: 'Bajo', xp: 120 },
    { id: highId, username: 'alto', display_name: 'Alto', xp: 950 },
  )
  tables.v_friend_pairs!.push(
    { user_id: first, friend_id: lowId },
    { user_id: first, friend_id: highId },
  )
  tables.friendships!.push(
    { requester_id: first, addressee_id: lowId, status: 'accepted' },
    { requester_id: first, addressee_id: highId, status: 'accepted' },
  )
  tables.reviews!.push({
    id: crypto.randomUUID(),
    game_id: 43,
    user_id: first,
    status: 'playing',
    comment: 'Jugando en curso',
    created_at: new Date().toISOString(),
  })

  await context.route('**/rest/v1/activity_feed?*', (route) => {
    const url = new URL(route.request().url())
    if (
      url.searchParams.get('select')?.includes('event_order') ||
      url.searchParams.get('order')?.includes('event_order')
    ) {
      return route.fulfill({
        status: 400,
        json: { code: '42703', message: 'column activity_feed.event_order does not exist' },
      })
    }
    return route.fallback()
  })
  await context.route('**/rest/v1/member_directory?*', (route) =>
    route.fulfill({
      status: 404,
      json: { code: 'PGRST205', message: 'Could not find the table public.member_directory' },
    }),
  )

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/actividad')
  await expect(page.getByText('Partida en equipo')).toBeVisible()
  const beatenBadge = page.locator('strong[data-state="beaten"]').first()
  await expect(beatenBadge).toBeVisible()
  await expect(beatenBadge).toHaveCSS('color', 'rgb(236, 208, 111)')
  await expect(page.locator('article header span[data-state]')).toHaveCount(0)
  await expect(page.locator('article header div').filter({ hasText: 'ha completado' }).first()).toHaveCSS('color', 'rgb(193, 192, 200)')
  const a11yFeedDark = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yFeedDark.violations).toEqual([])

  await page.goto('/actividad/amigos')
  const friendArticles = page.locator('[data-section-panel] article')
  await expect(friendArticles).toHaveCount(3)
  await expect(friendArticles.nth(0)).toContainText('Alto')
  await expect(friendArticles.nth(0)).toContainText('950 XP')
  await expect(friendArticles.nth(1)).toContainText('Luis')
  await expect(friendArticles.nth(1)).toContainText('400 XP')
  await expect(friendArticles.nth(2)).toContainText('Bajo')
  await expect(friendArticles.nth(2)).toContainText('120 XP')

  await page.getByRole('searchbox', { name: 'Buscar usuario' }).fill('mar')
  await expect(page.getByText('Mar', { exact: true }).first()).toBeVisible()

  await page.goto('/perfil?vista=amigos')
  const profileFriends = page.locator('section ul li')
  await expect(profileFriends).toHaveCount(3)
  await expect(profileFriends.nth(0)).toContainText('Alto')
  await expect(profileFriends.nth(1)).toContainText('Luis')
  await expect(profileFriends.nth(2)).toContainText('Bajo')

  await page.goto('/perfil?vista=resenas')
  await expect(page.locator('article[data-state="playing"]').first()).toBeVisible()
  await expect(page.getByText('Jugando en curso')).toBeVisible()
  await expect(page.locator('strong[data-state="playing"]').first()).toHaveCSS('color', 'rgb(107, 168, 255)')

  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/perfil?vista=diario')
  await expect(page.locator('article[data-state="playing"]').first()).toBeVisible()
  await expect(page.getByText('Jugando en curso')).toHaveCount(0)
  await expect(page.locator('article[data-state="playing"] > time').first()).not.toHaveCSS('color', 'rgb(24, 81, 171)')
  await expect(page.locator('strong[data-state="playing"]').first()).toHaveCSS('color', 'rgb(24, 81, 171)')
  const a11yDiaryLight = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yDiaryLight.violations).toEqual([])
})

test('el editor de reseñas respeta los permisos por estado y mejora subestado, fotos, fechas y compañeros', async ({
  context,
  page,
}) => {
  const { tables } = await libraryFixture(context)
  const avatar = 'http://127.0.0.1:4173/icons/Icon-192.png'
  tables.users!.find((u) => u.id === second)!.avatar_url = avatar
  tables.reviews!.push({
    id: randomUUID(),
    user_id: first,
    game_id: 41,
    status: 'beaten',
    rating: 8,
    comment: 'Reseña inicial',
    completion_type: 'story',
    created_at: '2025-05-01T12:00:00Z',
    updated_at: '2025-05-01T12:00:00Z',
  })

  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/mis-juegos/41?editar=actual')
  const dialog = page.getByRole('dialog')
  const stateGroup = dialog.getByRole('group', { name: 'Estado' })
  await expect(stateGroup.getByRole('radio')).toHaveCount(5)
  await expect(stateGroup.getByRole('radio', { name: 'En pausa' })).toHaveCount(0)

  // Terminado: muestra Tipo de completado con botones e iconos, comentario alto, fotos proporcionadas, fechas anchas y compañeros con avatar
  const beatenSub = dialog.getByRole('group', { name: 'Tipo de completado' })
  await expect(beatenSub.getByRole('radio')).toHaveCount(4)
  await expect(beatenSub.getByRole('radio', { name: 'Historia', exact: true })).toBeChecked()

  const commentBox = (await dialog.getByLabel('Comentario').boundingBox())!
  expect(commentBox.height).toBeGreaterThanOrEqual(110)

  const photoBtn = (await dialog.locator('label', { hasText: 'Añadir fotos' }).boundingBox())!
  expect(photoBtn.width).toBeLessThan(240)
  expect(photoBtn.height).toBeLessThanOrEqual(52)

  const fromBox = (await dialog.getByLabel('Inicio de partida').boundingBox())!
  const untilBox = (await dialog.getByLabel('Fin de partida').boundingBox())!
  expect(fromBox.width).toBeGreaterThanOrEqual(165)
  expect(untilBox.width).toBeGreaterThanOrEqual(165)

  const search = dialog.getByRole('searchbox', { name: 'Buscar amigos' })
  const partnerOverflow = await search.evaluate((el) => getComputedStyle(el.parentElement!).overflow)
  expect(partnerOverflow).toBe('visible')

  await expect(dialog.getByRole('checkbox', { name: 'Luis' })).toHaveCount(0)
  await search.fill('lu')

  const luisCheckbox = dialog.getByRole('checkbox', { name: 'Luis' })
  await expect(luisCheckbox).toHaveCSS('opacity', '0')
  const luisChip = dialog.locator('label', { hasText: 'Luis' })
  await expect(luisChip).toHaveCSS('border-top-width', '0px')
  await expect(luisChip.locator('img')).toHaveAttribute('src', avatar)
  const [chipBox, imgBox, nameBox] = await Promise.all([
    luisChip.boundingBox(),
    luisChip.locator('img').boundingBox(),
    luisChip.locator('span').last().boundingBox(),
  ])
  expect(imgBox!.x - chipBox!.x).toBeGreaterThanOrEqual(7)
  expect((chipBox!.x + chipBox!.width) - (nameBox!.x + nameBox!.width)).toBeGreaterThanOrEqual(15)
  const beforeBg = await luisChip.evaluate((el) => getComputedStyle(el).backgroundColor)
  await luisCheckbox.check()
  const afterBg = await luisChip.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(afterBg).not.toBe(beforeBg)
  await search.fill('')
  await expect(luisCheckbox).toBeVisible()
  await expect(luisCheckbox).toBeChecked()

  const a11yBeaten = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yBeaten.violations).toEqual([])

  // Abandonado: oculta subestado
  await stateGroup.getByRole('radio', { name: 'Abandonado' }).check()
  await expect(dialog.getByRole('group', { name: /Tipo de completado|Modo de juego/ })).toHaveCount(0)

  // Wishlist y Por jugar: compactos y sin campos editables incluso al editar una reseña previa
  await stateGroup.getByRole('radio', { name: 'Wishlist' }).check()
  await expect(dialog.getByText('Guardado en tu Wishlist')).toBeVisible()
  await expect(dialog.getByLabel('Comentario', { exact: true })).toBeHidden()
  await expect(dialog.getByLabel('Horas jugadas')).toBeHidden()

  await stateGroup.getByRole('radio', { name: 'Por jugar' }).check()
  await expect(dialog.getByText('Guardado en Por jugar')).toBeVisible()
  await expect(dialog.getByLabel('Comentario', { exact: true })).toBeHidden()
  await expect(dialog.getByLabel('Horas jugadas')).toBeHidden()
  await expect(dialog.getByRole('group', { name: 'Compañeros' })).toBeHidden()

  // Jugando: oculta puntuación, comentario y fotos; permite Modo de juego (incluido En pausa) y partida
  await stateGroup.getByRole('radio', { name: 'Jugando' }).check()
  await expect(dialog.getByLabel('Comentario', { exact: true })).toBeHidden()
  await expect(dialog.getByRole('spinbutton', { name: 'Nota global' })).toBeHidden()
  await expect(dialog.locator('label', { hasText: 'Añadir fotos' })).toBeHidden()
  await expect(dialog.getByLabel('Horas jugadas')).toBeVisible()

  const playingSub = dialog.getByRole('group', { name: 'Modo de juego' })
  await expect(playingSub.getByRole('radio')).toHaveCount(3)
  await playingSub.getByRole('radio', { name: 'En pausa' }).check()
  await dialog.getByRole('checkbox', { name: /Acepto borrar/ }).check()
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(dialog).toHaveCount(0)

  expect(tables.reviews![0]).toMatchObject({
    status: 'playing',
    completion_type: 'on_hold',
    rating: null,
    comment: null,
    partner_ids: [second],
  })
})
