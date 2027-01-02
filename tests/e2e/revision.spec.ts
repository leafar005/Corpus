import { test, expect } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { socialFixture } from '../fixtures/social'
import { first, second, designSession, mockSupabase } from '../fixtures/supabase'

test('el título se oculta en los mosaicos, se recuerda por usuario y la carátula abre la ficha', async ({
  page,
  context,
}) => {
  await catalogFixture(context, true)
  await page.goto('/buscar')
  const cover = page
    .locator('a[href="/buscar/41"]')
    .filter({ has: page.locator('[data-cover-title]') })
    .first()
  await expect(cover.locator('strong')).toHaveCSS('clip-path', 'inset(50%)')
  await cover.locator('img').click()
  await expect(page).toHaveURL(/\/buscar\/41$/)
  await page.goto('/design')
  await expect(page).toHaveURL(/\/ajustes$/)
  await expect(page.getByRole('link', { name: 'Sistema de diseño' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Apariencia' }).click()
  await page.getByLabel('Títulos bajo las carátulas').check()
  await page.reload()
  await expect(page.getByLabel('Títulos bajo las carátulas')).toBeChecked()
  await page.goto('/buscar')
  await expect(cover.locator('strong')).toHaveCSS('clip-path', 'none')
  await page.goto('/ajustes?seccion=cuenta')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL('/inicio')
  await page.getByRole('link', { name: 'Iniciar sesión' }).click()
  await page.getByLabel('Correo electrónico').fill('luis@corpus.test')
  await page.getByLabel('Contraseña', { exact: true }).fill('prueba-corpus')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page).toHaveURL('/inicio')
  await page.goto('/cuenta')
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
  await page.getByRole('link', { name: 'Apariencia' }).click()
  await expect(page.getByLabel('Títulos bajo las carátulas')).not.toBeChecked()
})

test('la guía se abre desde Ajustes en una cuenta de prueba', async ({ context, page }) => {
  await mockSupabase(context)
  await designSession(context)
  await page.goto('/ajustes')
  await page.getByRole('link', { name: 'Sistema de diseño' }).click()
  await expect(page.getByRole('heading', { name: 'Fundamentos' })).toBeVisible()
})

test('se puede entrar en la ficha desde Inicio mientras IGDB todavía prepara el fondo', async ({
  context,
  page,
}) => {
  await catalogFixture(context, true)
  let release!: () => void
  const pause = new Promise<void>((resolve) => {
    release = resolve
  })
  await context.route('**/functions/v1/igdb-proxy', async (route) => {
    if (route.request().postData()?.includes('fields screenshots.image_id,artworks.image_id;')) await pause
    return route.fallback()
  })
  await page.goto('/inicio')
  try {
    await expect(page.getByRole('region', { name: 'Destacados' }).locator(':scope > img')).toHaveCount(0)
    await expect(
      page.getByRole('region', { name: 'Destacados' }).getByRole('link', { name: 'Ver ficha' }),
    ).toHaveAttribute('href', '/inicio/41')
  } finally {
    release()
  }
})

test('el hero con sesión reintenta un fallo temporal y muestra la siguiente captura si falla la primera', async ({
  context,
  page,
}) => {
  await catalogFixture(context, true)
  let attempts = 0
  await context.route('**/functions/v1/igdb-proxy', (route) => {
    if (!route.request().postData()?.includes('fields screenshots.image_id,artworks.image_id;')) return route.fallback()
    if (++attempts === 1) return route.fulfill({ status: 503, json: { error: 'Temporal' } })
    return route.fulfill({ json: [{ id: 41, screenshots: [{ image_id: 'broken' }, { image_id: 'second' }] }] })
  })
  await context.route('**/t_1080p/broken.jpg', (route) => route.fulfill({ status: 404 }))
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  await expect(hero.getByRole('link', { name: 'Ver ficha' })).toBeVisible()
  const image = hero.locator(':scope > img[data-ready=true]')
  await expect(image).toHaveAttribute('src', /second\.jpg$/)
  await expect(image).toHaveCSS('opacity', '1')
  expect(attempts).toBe(2)
})

test('el perfil muestra historias propias y ajenas y distingue una historia de un enlace al perfil', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  state.tables.activity_feed!.push({
    ...state.tables.activity_feed![0],
    id: '00000000-0000-4000-8000-000000000041',
    user_id: first,
    post_id: null,
    review_id: null,
  })
  await page.goto('/perfil')
  await page.getByRole('button', { name: 'Historia de Ana' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Horizonte II', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  expect(state.tables.story_views).toHaveLength(0)
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
  await page.getByRole('link', { name: 'Mi cuenta' }).click()
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  await page.goto('/actividad/' + second)
  await page.getByRole('button', { name: 'Historia de Luis' }).click()
  await expect(dialog.getByText('Jugando · 2 juegos')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await page.goto('/actividad/amigos')
  await page.getByRole('button', { name: 'Historia de Luis' }).click()
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/\/actividad\/amigos$/)
})

test('deslizar hacia abajo al comienzo del feed vuelve a cargar la actividad', async ({ context, page }) => {
  const state = await socialFixture(context)
  await page.goto('/actividad')
  await expect(page.getByText('Partida en equipo')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Actualizar', exact: true })).toHaveCount(0)
  state.tables.reviews![0]!.comment = 'Actualizada mediante el gesto'
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.getByRole('heading', { name: 'Última actividad' }).evaluate((el) => {
    for (const [type, clientY] of [
      ['touchstart', 40],
      ['touchmove', 190],
      ['touchend', 0],
    ] as const) {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'touches', { value: clientY ? [{ clientX: 50, clientY }] : [] })
      el.dispatchEvent(event)
    }
  })
  await expect(page.getByText('Actualizada mediante el gesto')).toBeVisible()
})

test('en curso, por jugar y wishlist mantienen las columnas de la biblioteca', async ({ context, page }) => {
  const state = await socialFixture(context)
  for (const [i, status] of ['playing', 'to_play', 'wishlist'].entries()) {
    const id = 450 + i
    state.tables.games!.push({ igdb_id: id, title: 'Juego ' + i, cover_url: 'https://images.igdb.com/one.jpg' })
    state.tables.user_games!.push({ user_id: first, game_id: id, status })
    state.tables.hall_of_fame!.push({ user_id: first, game_id: id, pin_order: i + 1 })
  }
  state.tables.reviews!.push({
    id: '00000000-0000-4000-8000-000000000450',
    user_id: first,
    game_id: 450,
    status: 'playing',
    completion_type: 'on_hold',
    created_at: '2026-01-01T12:00:00Z',
  })
  await page.goto('/mis-juegos')
  for (const title of ['En curso', 'Por jugar', 'Wishlist'])
    await expect(page.getByRole('heading', { name: title + ' 1' })).toBeVisible()
  await expect(page.locator('[title="Jugando"], [title="Por jugar"], [title="Wishlist"]')).toHaveCount(0)
  await expect(page.locator('a[href="/mis-juegos/450"] [data-extra="on_hold"]')).toHaveCount(1)
  const columns = () =>
    page
      .locator('a[href="/mis-juegos/450"]')
      .locator('..')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
  // Let the first ResizeObserver pass replace the initial mobile column
  // count before comparing the overview with the filtered library.
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
  })
  const before = await columns()
  expect(before).toBeGreaterThan(1)
  await page.getByRole('link', { name: 'Mi biblioteca' }).click()
  await page.getByRole('combobox', { name: 'Estado', exact: true }).selectOption('playing')
  await expect.poll(columns).toBe(before)
  await page.goto('/perfil')
  await expect(page.getByRole('heading', { name: 'Hall of Fame' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByRole('link', { name: /1 Wishlist/ }).click()
  await expect(page.getByRole('combobox', { name: 'Estado', exact: true })).toHaveValue('wishlist')
  await expect(page.locator('a[href="/perfil/452"]')).toBeVisible()
})
test('Inicio de invitado cambia de fondo automáticamente sin controles y conserva el fundido', async ({
  context,
  page,
}) => {
  await catalogFixture(context)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install()
  await page.goto('/inicio')
  const hero = page.getByRole('region', { name: 'Destacados' })
  const picture = hero.locator('img[fetchpriority=high]')
  await expect(picture).toHaveAttribute('data-ready', 'true')
  await expect.poll(() => picture.evaluate((el) => getComputedStyle(el).opacity)).toBe('1')
  const old = await picture.getAttribute('src')
  const shift = await picture.evaluate((el) => {
    const pan = el.getAnimations().find((a) => Number(a.effect?.getTiming().duration) > 5000)!
    pan.currentTime = 1000
    const before = el.getBoundingClientRect().x
    pan.currentTime = 6000
    return el.getBoundingClientRect().x - before
  })
  expect(shift).toBeGreaterThan(1)
  await expect(hero.getByRole('button')).toHaveCount(0)
  await expect(hero.locator('[data-phase]')).toHaveCount(0)
  await page.clock.fastForward(10000)
  await expect(picture).not.toHaveAttribute('src', old!)
  await expect(hero.locator('img[data-prev]')).toHaveCount(0)
})

test('el estado rápido abre el editor y conserva tanto el desglose como las fotos pendientes', async ({
  context,
  page,
}) => {
  await socialFixture(context)
  await page.goto('/mis-juegos/41')
  await page.getByRole('button', { name: 'Registrar o editar partida' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('button', { name: 'Terminado', exact: true }).click()
  await expect(modal.getByRole('radio', { name: 'Terminado', exact: true })).toBeChecked()
  await modal.getByRole('slider', { name: 'Ajustar gráficos' }).fill('8.7')
  await modal.getByLabel('Añadir fotos').setInputFiles('public/icons/Icon-192.png')
  await modal.getByRole('radio', { name: 'Wishlist' }).check()
  await modal.getByRole('radio', { name: 'Terminado' }).check()
  await expect(modal.getByRole('spinbutton', { name: 'Gráficos' })).toHaveValue('8.7')
  await expect(modal.getByAltText('Foto 1')).toBeVisible()
  await modal.getByRole('button', { name: 'Quitar foto 1' }).click()
  await expect(modal.getByAltText('Foto 1')).toHaveCount(0)
})
test('un bundle antiguo puede resolver una carátula sin ID al pulsarla', async ({ context, page }) => {
  await catalogFixture(context, true)
  await context.route('**/rest/v1/active_bundles?*', (route) =>
    route.fulfill({
      json: [
        {
          id: 'early',
          title: 'Histórico',
          tiers: [
            { name: 'PC', games: [{ title: 'Horizonte II', cover_url: 'https://images.igdb.com/one.jpg' }] },
          ],
        },
      ],
    }),
  )
  await page.goto('/buscar/bundle/early')
  await page.getByRole('link', { name: 'Horizonte II' }).click()
  await expect(page).toHaveURL(/\/buscar\/41$/)
  await expect(page.getByRole('heading', { name: 'Horizonte II' })).toBeVisible()
})
test('la ficha llega a los bordes, gira entre capturas y mantiene el resumen sobre las pestañas en móvil', async ({
  page,
  context,
}) => {
  await catalogFixture(context, true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install()
  await page.goto('/buscar/41')
  const backdrop = page.locator('article[data-bleed] > div:first-child')
  await expect(backdrop.locator('img')).toHaveAttribute('data-ready', 'true')
  await expect(page.getByRole('link', { name: 'Corpus', exact: true })).toHaveCount(0)
  const box = await backdrop.boundingBox()
  expect(box?.x).toBeCloseTo(0)
  expect(box?.y).toBeCloseTo(0)
  expect(box?.width).toBeCloseTo(390, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const before = await backdrop.locator('img').getAttribute('src')
  await page.clock.fastForward(9000)
  await expect(backdrop.locator('img').last()).not.toHaveAttribute('src', before!)
  await expect(backdrop.locator('img').last()).toHaveAttribute('data-ready', 'true')
  const mine = page.getByRole('heading', { name: 'Mis reseñas' })
  const who = page.getByRole('heading', { name: 'Quién lo tiene' })
  await expect(mine).toBeVisible()
  await expect(who).toBeVisible()
  const y = (await mine.boundingBox())!.y
  // Las reseñas detalladas necesitan el ancho completo en móvil.
  expect((await mine.boundingBox())!.width).toBeGreaterThan(300)
  expect(y).toBeLessThan((await who.boundingBox())!.y)
  expect((await who.boundingBox())!.y).toBeLessThan(
    (await page.getByRole('link', { name: 'Información', exact: true }).boundingBox())!.y,
  )
  expect(y).toBeGreaterThan(
    (await page.getByRole('button', { name: 'Registrar o editar partida' }).boundingBox())!.y,
  )
  expect(y).toBeLessThan((await page.getByRole('link', { name: 'Información', exact: true }).boundingBox())!.y)
})
