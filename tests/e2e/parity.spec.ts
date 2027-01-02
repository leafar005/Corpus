import { randomUUID } from 'node:crypto'
import { test, expect } from './browser'
import { first, second } from '../fixtures/supabase'
import { libraryFixture } from '../fixtures/library'
import { socialFixture, review, now } from '../fixtures/social'
import { catalogFixture } from '../fixtures/catalog'

test('Quién lo tiene abre la reseña del amigo y explica los estados sin reseña', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  await page.goto('/buscar/41')
  await page.getByRole('button', { name: /Luis.*Terminado/ }).click()
  await expect(page).toHaveURL('/buscar/resena/' + review)
  await expect(page.getByText('Partida en equipo')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Eliminar reseña' })).toHaveCount(0)
  state.tables.activity_feed = []
  state.tables.reviews = []
  await page.goto('/buscar/41')
  await page.getByRole('button', { name: /Luis.*Jugando/ }).click()
  await expect(page.getByText('Este estado no tiene una reseña asociada.')).toBeVisible()
  await expect(page).toHaveURL('/buscar/41')
})

test('los avatares de la ficha distinguen las notas finales y los estados de cada amigo', async ({
  context, page,
}) => {
  const { tables } = await libraryFixture(context)
  const avatar = 'http://127.0.0.1:4173/icons/Icon-192.png'
  tables.users!.find((u) => u.id === second)!.avatar_url = avatar
  tables.reviews!.push(
    { id: randomUUID(), game_id: 41, user_id: second, status: 'playing', rating: 7, created_at: '2021-01-01' },
    { id: randomUUID(), game_id: 41, user_id: second, status: 'beaten', rating: 9, created_at: '2024-01-02' },
  )
  const icons = [
    ['wishlist', 'Wishlist', 'heart-filled'],
    ['to_play', 'Por jugar', 'bookmark-filled'],
    ['playing', 'Jugando', 'device-gamepad-filled'],
    ['abandoned', 'Abandonado', 'circle-x'],
    ['on_hold', 'En pausa', 'player-pause'],
    ['beaten', 'Terminado', 'circle-check'],
  ] as const
  for (const status of [...icons.map(([code]) => code), 'completed']) {
    const id = randomUUID()
    tables.users!.push({ id, username: status, avatar_url: avatar })
    tables.v_friend_pairs!.push({ user_id: first, friend_id: id })
    const rating = status === 'beaten' ? null : status === 'completed' ? 8.5 : 6
    tables.user_games!.push({ user_id: id, game_id: 41, status, rating })
  }
  await page.goto('/buscar/41')
  const luis = page.getByRole('button', { name: 'Luis · Terminado · 9' })
  await expect(luis.locator('img')).toHaveAttribute('src', avatar)
  await expect(luis.locator('span')).toHaveText('9')
  await expect(page.getByRole('button', { name: /completed · Platino/ }).locator('span')).toHaveText('8,5')
  const colors = new Set<string>()
  for (const [status, name, icon] of icons) {
    const friend = page.getByRole('button', { name: status + ' · ' + name, exact: true })
    const badge = friend.locator('[data-state="' + status + '"]')
    await expect(badge.locator('svg')).toHaveClass(new RegExp('tabler-icon-' + icon))
    await expect(badge).toHaveText('')
    colors.add(await badge.evaluate((el) => getComputedStyle(el).backgroundColor))
  }
  expect(colors.size).toBe(icons.length)
  const photo = (await luis.boundingBox())!
  const score = (await luis.locator('span').boundingBox())!
  expect(score.x).toBeGreaterThan(photo.x + photo.width / 2)
  expect(score.y).toBeGreaterThan(photo.y + photo.height / 2)
})

test('Mis reseñas permite editar y eliminar desde la ficha sin alterar la pestaña', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.reviews!.push({
    id: review,
    user_id: first,
    game_id: 43,
    status: 'beaten',
    comment: 'Antes',
    created_at: now,
  })
  await page.goto('/mis-juegos/43?vista=enlaces')
  await page.getByRole('link', { name: 'Editar reseña', exact: true }).click()
  await expect(page.getByLabel('Comentario')).toHaveValue('Antes')
  await page.getByLabel('Comentario').fill('Después de editar')
  await page.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Después de editar')).toBeVisible()
  await expect(page).toHaveURL('/mis-juegos/43?vista=enlaces')
  const remove = page.getByRole('button', { name: 'Eliminar reseña', exact: true })
  await remove.click()
  await page.getByRole('button', { name: 'Cancelar' }).click()
  expect(state.tables.reviews).toHaveLength(1)
  await remove.click()
  await page.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Mis reseñas' })).toHaveCount(0)
  expect(state.tables.reviews).toHaveLength(0)
  await expect(page).toHaveURL('/mis-juegos/43?vista=enlaces')
})

test('Steam actualiza el perfil abierto, abre la ficha por appid y desaparece al salir del juego', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  const person = state.tables.users!.find((u) => u.id === second)!
  state.tables.games![0]!.steam_app_id = 900
  await page.goto('/actividad/' + second)
  await expect(page.getByRole('heading', { name: 'Luis' })).toBeVisible()
  await expect.poll(() => state.connections.get(first)!.listeners.size).toBeGreaterThanOrEqual(2)
  Object.assign(person, { currently_playing_appid: 900, currently_playing_name: 'Horizonte II' })
  state.emit('users', 'UPDATE', person)
  const link = page.getByRole('link', { name: 'Jugando en Steam · Horizonte II' })
  await expect(link).toHaveAttribute('href', '/actividad/41')
  await link.click()
  await expect(page).toHaveURL('/actividad/41')
  await page.goBack()
  await expect(link).toBeVisible()
  Object.assign(person, { currently_playing_appid: null, currently_playing_name: null })
  state.emit('users', 'UPDATE', person)
  await expect(link).toHaveCount(0)
})

test('estantería inteligente oculta duplicados, limita estados y añade varias ediciones', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.user_games![0]!.steam_owned = true
  state.tables.user_games!.push({ user_id: first, game_id: 41, status: 'playing', steam_owned: true })
  state.tables.reviews!.push({
    id: review,
    user_id: first,
    game_id: 43,
    status: 'beaten',
    platform: 'PlayStation 5',
    created_at: now,
  })
  await page.goto('/mis-juegos?vista=estanteria')
  const add = page.getByRole('button', { name: 'Añadir juegos a la estantería' })
  const select = page.getByRole('combobox', { name: 'Plataforma' })
  const save = page.getByRole('button', { name: 'Guardar estantería' })
  await add.click()
  await select.selectOption('Steam')
  await expect(page.getByLabel('Horizonte II')).toHaveCount(0)
  await expect(page.getByLabel('Final Fantasy VII')).toBeChecked()
  await page.getByRole('button', { name: 'Limpiar' }).click()
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: 'Seleccionar visibles (1)' }).click()
  await save.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await add.click()
  await select.selectOption('Steam')
  await expect(page.getByText('No hay juegos disponibles.')).toBeVisible()
  await page.getByLabel('Ocultar ediciones que ya tengo').uncheck()
  await expect(page.getByRole('checkbox', { name: 'Final Fantasy VII' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Seleccionar visibles (0)' })).toBeDisabled()
  await expect(save).toBeDisabled()
  await page.getByRole('button', { name: 'Por juego' }).click()
  await page.getByRole('radio', { name: 'Final Fantasy VII' }).check()
  await expect(page.getByRole('checkbox', { name: /PlayStation 5/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Steam/ })).toBeDisabled()
  await page.getByRole('checkbox', { name: /PlayStation 4/ }).check()
  await save.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(state.tables.user_game_platforms!.map((r) => r.platform_name).sort()).toEqual([
    'PS4',
    'PS5',
    'Steam',
  ])
})

test('visor a pantalla completa con zoom, arrastre y teclado', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.goto('/buscar/41?vista=medios')
  await page.getByRole('button', { name: 'Ampliar imagen 1' }).click()
  const viewer = page.getByRole('dialog')
  const { width, height } = page.viewportSize()!
  const zoom = () => page.mouse.click(width / 2, height / 2)
  await zoom()
  await expect(viewer.locator('[data-zoomed]')).toHaveAttribute('data-zoomed', 'true')
  await expect(viewer.getByRole('button', {name: /Ampliar|Reducir/})).toHaveCount(0)
  const swipe = async () => {
    await page.mouse.move(width * 0.65, height / 2)
    await page.mouse.down()
    await page.mouse.move(width * 0.25, height / 2, { steps: 4 })
    await page.mouse.up()
  }
  await swipe()
  await expect(viewer).toHaveAccessibleName(/1 \/ 2/)
  await zoom()
  await expect(viewer.locator('[data-zoomed]')).toHaveAttribute('data-zoomed', 'false')
  await swipe()
  await expect(viewer).toHaveAccessibleName(/2 \/ 2/)
  await page.keyboard.press('ArrowLeft')
  await expect(viewer).toHaveAccessibleName(/1 \/ 2/)
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
})

test('pulsación larga abre el perfil y las historias conservan horas y rejugadas', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  Object.assign(state.tables.reviews![0]!, { play_time_hours: 14, is_replay: true, replay_number: 2 })
  await page.goto('/actividad')
  const avatar = page.getByRole('button', { name: /Historia de Luis/ })
  await avatar.click()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('14 h')).toBeVisible()
  await expect(dialog.getByText('Rejugada 2')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cerrar' }).click()
  await avatar.click({ delay: 650 })
  await expect(page).toHaveURL('/actividad/' + second)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('las plataformas se reordenan y el Hall of Fame admite buscar por título', async ({ context, page }) => {
  const state = await libraryFixture(context)
  await page.goto('/perfil')
  await page.getByRole('button', { name: 'Editar perfil' }).click()
  const picker = page.getByLabel('Añadir plataforma favorita')
  await picker.selectOption('Steam')
  await picker.selectOption('PS4')
  await page.getByRole('button', { name: 'Reordenar PS4' }).press('ArrowLeft')
  await page.getByRole('button', { name: 'Editar puesto 1' }).click()
  const search = page.getByRole('searchbox', { name: 'Buscar por título' })
  await search.fill('inexistente')
  await expect(page.getByRole('option', { name: 'Final Fantasy VII' })).toHaveCount(0)
  await search.fill('fantasy')
  await expect(page.getByRole('option', { name: 'Final Fantasy VII' })).toHaveCount(1)
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect.poll(() => state.tables.users![0]!.platforms).toEqual(['PS4', 'Steam'])
})

test('arrastrar una colección la inserta en el destino y conserva las demás', async ({ context, page }) => {
  const state = await libraryFixture(context)
  state.tables.game_groups = ['Mar', 'Sol', 'Bosque'].map((name, sort_order) => ({
    name,
    sort_order,
    id: randomUUID(),
    user_id: first,
  }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/mis-juegos?vista=colecciones')
  const grip = (name: string) => page.getByRole('button', { name: 'Reordenar ' + name })
  await grip('Bosque').dragTo(grip('Mar'))
  await expect(page.getByRole('button', { name: 'Subir Bosque' })).toBeDisabled()
  await page.reload()
  await expect(page.locator('ol > li').first()).toContainText('Bosque')
  await expect(page.locator('ol > li').nth(1)).toContainText('Mar')
  await expect(page.locator('ol > li').last()).toContainText('Sol')
})

test('la bandeja reconoce avisos antiguos sin leer aunque la primera página ya se leyó', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  const base = state.tables.notifications![0]!
  base.created_at = '2024-01-01T10:00:00Z'
  for (let i = 0; i < 30; i++)
    state.tables.notifications!.push({ ...base, id: randomUUID(), created_at: now, read_at: now })
  await page.goto('/actividad/notificaciones')
  await expect
    .poll(() => state.calls.filter((name) => name === 'mark_all_notifications_read'))
    .toHaveLength(1)
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.getByText('Nueva', { exact: true }).count()
  }).toBe(1)
})

test('Comentarios enfoca el editor y las fotos de la reseña se ven en el mismo visor', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  state.tables.reviews![0]!.image_urls = ['https://images.igdb.com/comment.png']
  await page.goto('/actividad')
  await page.getByRole('button', { name: 'Ampliar imagen 1' }).click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName(/Foto de la reseña/)
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page
    .getByRole('link', { name: /Comentarios ·/ })
    .first()
    .click()
  await expect(page.getByLabel('Comentario', { exact: true })).toBeFocused()
})

test('restaura la pestaña en escritorio y compacta la barra móvil solo al bajar', async ({
  context,
  page,
}) => {
  await catalogFixture(context, true)
  await page.setViewportSize({ width: 1200, height: 780 })
  await page.goto('/buscar')
  await expect(page.getByRole('heading', { name: 'Explorar', exact: true })).toBeVisible()
  await page.goto('/')
  await expect(page).toHaveURL('/buscar')
  await page.setViewportSize({ width: 390, height: 685 })
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  await expect(tabs).toHaveAttribute('data-floating', 'true')
  await expect(page.getByRole('heading', { name: 'Juegos populares' })).toBeVisible()
  // The heading is already visible while the skeleton and desktop layout are being replaced.
  await expect(page.getByRole('link', { name: /Horizonte II Jugando/ })).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 320))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(80)
  await expect(tabs).toHaveAttribute('data-compact', '')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(tabs).not.toHaveAttribute('data-compact')
})

test('la barra flotante ignora gestos cortos y el rebote al final de la página', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.setViewportSize({ width: 390, height: 685 })
  await page.goto('/buscar')
  await expect(page.getByRole('link', { name: /Horizonte II Jugando/ })).toBeVisible()
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  await expect(tabs).toHaveAttribute('data-floating', 'true')

  // scrollTo clamps positions. Replay the out-of-range values Safari reports on a real phone.
  const states = await tabs.evaluate((bar) => {
    const root = document.scrollingElement!
    const bottom = root.scrollHeight - root.clientHeight
    const original = Object.getOwnPropertyDescriptor(window, 'scrollY')!
    const move = (...positions: number[]) => positions.map((y) => {
      Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
      window.dispatchEvent(new Event('scroll'))
      return bar.hasAttribute('data-compact')
    })
    try {
      return {
        start: move(-70, 0, 60, 120),
        jitter: move(140, 123, 137, 110),
        up: move(100, 92),
        down: move(105, 120, 139, 140),
        bounce: move(bottom, bottom + 45, bottom + 130, bottom + 20, bottom, bottom - 4),
        leaveBottom: move(bottom - 25, bottom - 50),
      }
    } finally {
      Object.defineProperty(window, 'scrollY', original)
    }
  })
  expect(states).toEqual({
    start: [false, false, false, true],
    jitter: [true, true, true, true],
    up: [true, false],
    down: [false, false, false, true],
    bounce: [true, true, true, true, true, true],
    leaveBottom: [true, false],
  })
})

test('deslizar hacia abajo vuelve a consultar Mis juegos', async ({ context, page }) => {
  const state = await libraryFixture(context)
  await page.goto('/mis-juegos?vista=biblioteca')
  await expect(page.getByLabel('Filtrar por título')).toBeVisible()
  const before = state.pages.length
  await page.locator('#contenido').evaluate((root) => {
    for (const [type, y] of [
      ['touchstart', 10],
      ['touchmove', 155],
      ['touchend', 155],
    ] as const) {
      const touch = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(touch, 'touches', { value: [{ clientY: y, clientX: 35 }] })
      root.dispatchEvent(touch)
    }
  })
  await expect.poll(() => state.pages.length).toBeGreaterThan(before)
})

test('el diario muestra solo juego, estado y nota y las reseñas incluyen texto, fotos y reacciones', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  Object.assign(state.tables.reviews![0]!, {
    rating: 9,
    platform: 'PS5',
    is_replay: true,
    replay_number: 3,
    image_urls: ['https://images.igdb.com/igdb/image/upload/t_cover_big/co41.jpg'],
  })
  await context.route('**/rest/v1/rpc/get_review_post_stats', (route) =>
    route.fulfill({ json: [{ review_id: review, likes_count: 7, comments_count: 4 }] }),
  )
  for (let i = 0; i < 34; i++) {
    state.tables.reviews!.push({
      id: randomUUID(),
      game_id: 43,
      user_id: second,
      status: 'playing',
      created_at: new Date(Date.now() - (i + 2) * 86400000).toISOString(),
    })
  }
  await page.goto('/perfil/' + second + '?vista=diario')
  await expect(page.getByText('Horizonte II', { exact: true })).toBeVisible()
  await expect(page.getByText('Terminado', { exact: true })).toBeVisible()
  await expect(page.getByText('9', { exact: true })).toBeVisible()
  await expect(page.getByText('Partida en equipo')).toHaveCount(0)
  await expect(page.getByText('PS5', { exact: true })).toHaveCount(0)
  await expect(page.getByText(/Rejugada/)).toHaveCount(0)
  await expect(page.getByAltText('Foto de la reseña')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Mostrar más' })).toHaveCount(0)
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('[data-section-panel] article').count()
  }).toBe(35)
  await page.getByRole('link', { name: 'Reseñas', exact: true }).last().click()
  await expect(page.getByText('Partida en equipo')).toBeVisible()
  await expect(page.getByAltText('Foto de la reseña')).toBeVisible()
  const reaction = page.locator('small').filter({ has: page.getByLabel('Me gusta', { exact: true }) })
  await expect(reaction).toHaveText(/7\s*4/)
})

test('dos logros en una partida se muestran de uno en uno y enlazan con su saga', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.user_achievements = []
  state.tables.achievements!.push(
    { id: 'final_fantasy_3', name: 'Final Fantasy 3', xp_reward: 80 },
    { id: 'final_fantasy_7', name: 'Final Fantasy 7', xp_reward: 100 },
  )
  state.unlockNext = true
  await context.route('**/rest/v1/reviews?*', async (route) => {
    if (route.request().method() === 'POST') {
      state.tables.user_achievements!.push({
        user_id: first,
        achievement_id: 'final_fantasy_1',
        unlocked_at: now,
      })
    }
    await route.fallback()
  })
  await page.goto('/mis-juegos/41')
  await page.getByRole('button', { name: /Registrar o editar partida/ }).click()
  await page.getByRole('button', { name: 'Nueva reseña' }).click()
  await page.getByRole('button', { name: 'Guardar reseña' }).click()
  const banner = page.getByRole('link', { name: /Logro desbloqueado/ })
  await expect(banner).toHaveCount(1)
  await expect(banner).toContainText('Primera partida')
  await page.getByRole('button', { name: 'Cerrar logro' }).click()
  await expect(banner).toContainText('Final Fantasy 1')
  await expect(banner.locator('[data-saga="final_fantasy"]')).toHaveAttribute('data-tier', 'Bronce')
  await banner.click()
  await expect(page).toHaveURL('/perfil/logros/final_fantasy_1')
  await expect(page.getByRole('heading', { name: 'Progreso de la saga' })).toBeVisible()
})

test('ficha resume Mis reseñas, enlaces con nombre, géneros en español y oculta Quién lo tiene vacío', async ({
  context,
  page,
}) => {
  const state = await libraryFixture(context)
  state.tables.v_friend_pairs = []
  state.tables.reviews!.push({
    id: review,
    user_id: first,
    game_id: 41,
    status: 'playing',
    platform: 'PS5',
    play_time_hours: 18,
    progress_percent: 65,
    is_replay: true,
    replay_number: 2,
    played_from: '2026-01-01',
    played_until: '2026-01-10',
    rating_gameplay: 9,
    rating_narrative: 8,
    comment: 'Gran partida',
    image_urls: ['http://127.0.0.1:4173/icons/Icon-192.png'],
    created_at: now,
  })
  await page.goto('/mis-juegos/41')
  await expect(page.getByRole('heading', { name: 'Quién lo tiene' })).toHaveCount(0)
  await expect(page.getByText('18 h')).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Jugabilidad' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Ampliar imagen 1' })).toHaveCount(0)
  await page.getByText('Gran partida').click()
  for (const text of ['18 h', '65 %', 'Rejugada 2']) await expect(page.getByText(text, { exact: true })).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Jugabilidad' })).toHaveAttribute('value','9')
  await expect(page.getByRole('button', { name: 'Ampliar imagen 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Volver', exact: true }).click()
  await expect(page.locator('[data-tag="genre"]', { hasText: 'Aventura' })).toBeVisible()
  await page.getByRole('link', { name: 'Enlaces', exact: true }).click()
  await expect(page.getByRole('link', { name: /Steam.*store\.steampowered\.com/ })).toBeVisible()
})

test('Inicio permite restablecer secciones, avisos de sistema muestran Corpus y el compositor sugiere juegos del grupo', async ({
  context,
  page,
}) => {
  const state = await socialFixture(context)
  const postId = state.tables.activity_feed![0]!.post_id as string
  state.tables.notifications!.push({
    id: randomUUID(),
    recipient_id: first,
    actor_id: null,
    type: 'new_bundle',
    metadata: { bundle_id: 'pack', bundle_title: 'Paquete de aventuras' },
    created_at: now,
    read_at: null,
  })
  await page.goto('/ajustes?seccion=inicio')
  await page.getByRole('checkbox', { name: 'Más anticipados' }).uncheck()
  const reset = page.getByRole('button', { name: 'Restablecer por defecto' })
  await expect(reset).toBeEnabled()
  await reset.click()
  await expect(reset).toBeDisabled()

  await page.goto('/actividad/notificaciones')
  await expect(page.getByText(/Corpus nuevo bundle disponible: Paquete de aventuras/i)).toBeVisible()

  await page.goto('/actividad/post/' + postId)
  await page.getByRole('button', { name: 'Citar juego' }).click()
  await expect(page.getByText('Juegos de esta publicación')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Horizonte II' }).click()
  await expect(page.getByText('Horizonte II').first()).toBeVisible()
})
