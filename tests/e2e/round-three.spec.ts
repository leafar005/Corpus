import type { Locator } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { test, expect } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { socialFixture, current, review, now } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

async function centerY(target: Locator) {
  await expect(target).toBeVisible()
  const box = (await target.boundingBox())!
  return box.y + box.height / 2
}

test('la flecha de acceso está alineada con el título', async ({ context, page }) => {
  await catalogFixture(context)
  await page.goto('/cuenta/entrar')
  const heading = page.getByRole('heading', { name: 'Iniciar sesión' })
  expect(await centerY(page.getByRole('link', { name: 'Volver al inicio' }))).toBeCloseTo(await centerY(heading), 0)
})

test('búsqueda de amigos y cabecera de actividad con estado y tiempo relativo', async ({ context, page }) => {
  const { tables } = await socialFixture(context, second)
  tables.activity_feed![0]!.created_at = new Date(Date.now() - 20 * 3600000).toISOString()
  await page.goto('/actividad/amigos')
  const search = page.getByRole('searchbox')
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Borrar texto', exact: true })).toHaveCount(0)
  await search.fill('prueba')
  const clearFriends = page.getByRole('button', { name: 'Borrar texto', exact: true })
  await expect(clearFriends).toBeVisible()
  await clearFriends.click()
  await expect(search).toHaveValue('')
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toHaveCount(0)
  await search.fill('ana')
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toHaveCount(0)
  await expect(page.getByText('Ana', { exact: true }).first()).toBeVisible()
  await page.goto('/actividad')
  const header = page.locator('article header').filter({ hasText: 'ha completado' }).first()
  await expect(header).toContainText('Luis ha completado Horizonte II')
  await expect(header.locator('time')).toHaveText('hace 20 horas')
  await expect(header.locator('time svg')).toBeVisible()
  await page.goto('/actividad/post/' + current)
  await page.getByRole('button', { name: 'Citar juego' }).click()
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel('Nombre del juego')
  await expect(dialog.getByRole('button', { name: 'Buscar', exact: true })).toHaveCount(0)
  await field.fill('Horizonte')
  await expect(dialog.getByRole('button', { name: 'Buscar', exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Horizonte II' })).toBeVisible()
})

test('el resumen muestra una insignia por saga y abre la progresión de su propietario', async ({ context, page }) => {
  const { tables } = await socialFixture(context, second)
  for (const [id, name, rarity, xp_reward] of [
    ['mario_1', 'Aventura', 'rare', 90],
    ['zelda_1', 'Colección', 'epic', 50],
    ['sonic_1', 'Velocidad', 'epic', 80],
    ['sonic_3', 'Velocidad 3', 'legendary', 100],
  ] as const) {
    tables.achievements!.push({ id, name, rarity, xp_reward, description: 'Completa el juego' })
    tables.user_achievements!.push({ user_id: second, achievement_id: id, unlocked_at: now })
  }
  tables.achievements!.push({
    id: 'final_fantasy_3', name: 'Final Fantasy 3', rarity: 'epic', xp_reward: 120, saga_target: 3,
    description: 'Termina tres juegos.',
  })
  await page.goto('/perfil')
  const panel = page.getByRole('region', { name: 'Logros', exact: true })
  const badges = panel.getByRole('list', { name: 'Logros obtenidos' })
  const all = panel.getByRole('link', { name: 'Ver todos' })
  const level = page.getByRole('link', { name: /Nivel .*XP/ })
  await expect(page.getByRole('heading', { name: 'Luis', exact: true })).toBeVisible()
  await expect(badges.getByRole('link')).toHaveCount(3)
  await expect(badges.locator('[data-saga] > svg')).toHaveCount(3)
  await expect(badges.locator('[data-saga] > span')).toHaveCount(0)
  await expect(page.locator('[data-profile-bar]').getByRole('link', { name: 'Logros' })).toHaveCount(0)
  expect(await badges.locator('[data-saga]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-saga'))))
    .toEqual(['sonic', 'zelda', 'mario'])
  await expect(badges.getByRole('link', { name: 'Velocidad 3 · Oro · 2 de 2 hitos' })).toHaveAttribute('href', '/perfil/logros/sonic')
  await expect(all).toHaveAttribute('href', '/perfil/logros')
  await expect(level).toHaveAttribute('href', '/perfil/logros')
  await all.click()
  await expect(page).toHaveURL('/perfil/logros')
  const search = page.getByRole('searchbox', { name: 'Buscar logro' })
  await search.fill('coleccion')
  await expect(page.getByRole('link', { name: 'Colección', exact: true })).toBeVisible()
  await search.fill('epico')
  await expect(page.getByRole('link', { name: 'Velocidad', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Aventura', exact: true })).toHaveCount(0)

  const profile = '/actividad/' + first
  await page.goto(profile)
  await expect(badges.getByRole('link')).toHaveCount(1)
  await expect(badges.locator('[data-saga="final_fantasy"]')).toHaveAttribute('data-award-state', 'progress')
  await badges.getByRole('link', { name: 'Final Fantasy 1 · Bronce · 1 de 2 hitos' }).click()
  await expect(page).toHaveURL(profile + '/logros/final_fantasy')
  await expect(page.getByRole('link', { name: '@ana', exact: true })).toHaveAttribute('href', profile)
  await expect(page.getByText('Progreso · 1 / 3')).toBeVisible()
  await expect(page.locator('[data-saga="final_fantasy"] > span')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: 'Final Fantasy 3' })).toContainText('Pendiente')
  await page.getByRole('link', { name: 'Volver al perfil' }).click()
  await expect(page).toHaveURL(profile)
  await expect(all).toHaveAttribute('href', profile + '/logros')
  await expect(level).toHaveAttribute('href', profile + '/logros')
  await all.click()
  await expect(page).toHaveURL(profile + '/logros')
  await expect(page.getByRole('heading', { name: 'Progresión y logros' })).toBeVisible()
  await expect(page.getByText('1 de 6 hitos desbloqueados')).toBeVisible()
})

test('el panel de logros va justo debajo de Plataformas y muestra hasta veinte sagas', async ({ context, page, hasTouch }) => {
  const { tables } = await socialFixture(context, second)
  tables.users![1]!.bio = 'Un perfil de prueba'
  tables.users![1]!.platforms = ['PS5', 'Nintendo Switch', 'PC']
  for (let i = 1; i <= 21; i++) {
    const id = 'saga' + i + '_1'
    tables.achievements!.push({ id, name: 'Saga ' + i, rarity: 'rare', xp_reward: i })
    tables.user_achievements!.push({ user_id: second, achievement_id: id, unlocked_at: now })
  }
  await page.goto('/perfil')
  const grid = page.getByRole('list', { name: 'Logros obtenidos' })
  await expect(grid.getByRole('link')).toHaveCount(20)
  await expect(grid.getByRole('link').first()).toHaveAttribute('href', '/perfil/logros/saga21')
  const checkPosition = async () => {
    const platforms = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Plataformas' }) })
    const above = (await platforms.boundingBox())!
    const below = (await page.getByRole('region', { name: 'Logros', exact: true }).boundingBox())!
    expect(below.x).toBeCloseTo(above.x, 0)
    const gap = below.y - above.y - above.height
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBeLessThan(32)
  }
  await checkPosition()
  if (!hasTouch) {
    expect(await grid.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(4)
  }
  await page.setViewportSize({ width: 320, height: 760 })
  await expect.poll(() => grid.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await checkPosition()
  await page.getByRole('link', { name: 'Ver todos', exact: true }).click()
  await expect(page.getByText('21 de 22 hitos desbloqueados')).toBeVisible()
})

test('Logros queda accesible sin desbloqueos y redirige los antiguos enlaces de la pestaña', async ({ page, context }) => {
  await socialFixture(context, second)
  await page.goto('/perfil')
  await expect(page.getByText('Aún no hay logros desbloqueados.')).toBeVisible()
  await page.getByRole('link', { name: 'Ver todos', exact: true }).click()
  await expect(page).toHaveURL('/perfil/logros')
  for (const path of ['/perfil', '/actividad/' + first]) {
    await page.goto(path + '?vista=logros')
    await expect(page).toHaveURL(path + '/logros')
    await expect(page.getByRole('searchbox', { name: 'Buscar logro' })).toBeVisible()
  }
})

async function switchInPlace(bar: Locator, name: string) {
  const page = bar.page()
  const y = await page.evaluate(() => scrollY)
  const before = await centerY(bar)
  const link = bar.getByRole('link', { name, exact: true })
  // Locator.click can scroll sticky links into the middle before dispatching.
  const box = (await link.boundingBox())!
  const x = box.x + box.width / 2
  const cy = box.y + box.height / 2
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, cy)
  else await page.mouse.click(x, cy)
  await expect(link).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('[data-tab-exit]')).toHaveCount(0)
  expect(await page.evaluate(() => scrollY)).toBe(y)
  expect(await centerY(bar)).toBeCloseTo(before, 0)
}

test('el perfil mantiene la altura al repetir una sección y al pasar de muchas reseñas a pocos juegos', async ({ context, page }) => {
  const { tables } = await socialFixture(context, second)
  for (let i = 0; i < 16; i++) tables.reviews!.push({ ...tables.reviews![0], id: randomUUID() })
  await page.goto('/perfil?vista=resenas')
  const bar = page.locator('[data-profile-bar]')
  await expect(bar).toBeVisible()
  await page.evaluate(() => scrollTo(0, 120))
  await switchInPlace(bar, 'Juegos')
  await switchInPlace(bar, 'Reseñas')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(1800)
  await page.evaluate(() => scrollTo(0, 900))
  await expect(bar).toHaveAttribute('data-pinned', '')
  await switchInPlace(bar, 'Juegos')
  await expect(page.locator('[data-section-body]')).toBeInViewport()
  await switchInPlace(bar, 'Reseñas')
  await page.getByRole('navigation', { name: 'Pestañas de Corpus' }).getByRole('link', { name: 'Perfil', exact: true }).click()
  await expect(page).toHaveURL('/perfil?vista=resenas')
  expect(await page.evaluate(() => scrollY)).toBe(900)
})

test('la ficha fija las secciones junto al título en escritorio y debajo en móvil', async ({ context, page }) => {
  await catalogFixture(context, true)
  await page.goto('/buscar/41')
  const bar = page.locator('[data-game-tabs]')
  const title = page.locator('[data-page-bar]').first()
  await expect(bar).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await bar.evaluate(el => scrollBy(0, el.getBoundingClientRect().top + 80))
  await expect(bar).toHaveAttribute('data-pinned', '')
  const gap = page.viewportSize()!.width < 800 ? 56 : 0
  expect(await centerY(bar)).toBeCloseTo(await centerY(title) + gap, 0)
  await switchInPlace(bar, 'Medios')
  await switchInPlace(bar, 'Información')
  await title.getByRole('button').first().click({ trial: true })
})

test('las barras comparten posición y dejan operables las pestañas y el menú', async ({
  context, page, hasTouch,
}) => {
  const { tables } = await socialFixture(context, second)
  for (let i = 0; i < 12; i++) {
    tables.reviews!.push({ ...tables.reviews![0], id: randomUUID() })
    tables.review_comments!.push({
      id: randomUUID(), user_id: first, post_id: current, review_id: review, content: 'Buen juego', created_at: now,
    })
  }
  const sidebar = page.getByRole('complementary', { name: 'Barra lateral' })
  // Pulsar el botón fijo sin que scrollIntoView recentre la página antes del clic.
  const toggleMenu = async (name: string) => {
    const button = sidebar.getByRole('button', { name, exact: true })
    await expect(button).toBeVisible()
    const { x, y, width, height } = (await button.boundingBox())!
    await page.mouse.click(x + width / 2, y + height / 2)
  }
  const scroll = () => page.evaluate(() => window.scrollTo(0, 620))
  await page.goto('/perfil?vista=resenas')
  const profile = page.locator('[data-profile-bar]')
  await expect(profile).toBeVisible()
  const tabs = profile.getByRole('navigation')
  const tabStart = (await tabs.boundingBox())!.x
  if (!hasTouch) {
    await sidebar.getByRole('link', { name: 'Perfil', exact: true }).hover()
    const shortcut = sidebar.getByRole('link', { name: 'Logros', exact: true })
    await shortcut.click({ trial: true })
    await page.mouse.move(900, 600)
  }
  await scroll()
  await expect(profile.getByText('@luis')).toBeVisible()
  await expect(profile).toHaveCSS('height', hasTouch ? '112px' : '56px')
  expect(await centerY(tabs)).toBeCloseTo(await centerY(profile) + (hasTouch ? 28 : 0), 0)
  expect((await tabs.boundingBox())!.x).toBeCloseTo(tabStart, 0)
  if (!hasTouch) {
    const logo = sidebar.getByRole('link', { name: 'Corpus', exact: true })
    const toggle = sidebar.getByRole('button', { name: 'Desplegar barra lateral' })
    expect(await centerY(toggle)).toBeCloseTo(await centerY(logo), 0)
    expect(await centerY(toggle)).toBeCloseTo(await centerY(profile), 0)
  }
  let left: number | undefined
  for (const path of ['/actividad/resena/' + review, '/actividad/post/' + current, '/mis-juegos/41']) {
    await page.goto(path)
    await expect(page.locator('[data-state=beaten]').first()).toBeVisible()
    if (path.startsWith('/actividad/')) await expect(page.getByText('Buen juego').first()).toBeVisible()
    const bar = page.locator('[data-page-bar]')
    const arrow = bar.getByRole('button', { name: 'Volver' })
    const checkInitialPosition = async () => {
      await expect(bar).not.toHaveAttribute('data-pinned')
      await expect(bar.locator('[data-caption]')).toBeHidden()
      const expected = hasTouch ? 28 : await centerY(sidebar.getByRole('link', { name: 'Corpus', exact: true }))
      expect(await centerY(arrow)).toBeCloseTo(expected, 0)
    }
    await checkInitialPosition()
    const x = (await arrow.boundingBox())!.x
    left ??= x
    expect(x).toBeCloseTo(left, 0)
    await scroll()
    await expect(bar).toHaveAttribute('data-pinned')
    await expect(bar.locator('[data-caption]')).toHaveText('Horizonte II')
    expect((await arrow.boundingBox())!.x).toBeCloseTo(x, 0)
    expect(await centerY(arrow)).toBeCloseTo(28, 0)
    if (!hasTouch) {
      await toggleMenu('Desplegar barra lateral')
      await expect(sidebar).toHaveCSS('width', '244px')
      await expect(bar).toHaveAttribute('data-pinned')
      expect((await arrow.boundingBox())!.x).toBeCloseTo(x + 168, 0)
      await toggleMenu('Plegar barra lateral')
      await expect(sidebar).toHaveCSS('width', '76px')
      await expect(bar).toHaveAttribute('data-pinned')
      expect((await arrow.boundingBox())!.x).toBeCloseTo(x, 0)
    }
    await page.evaluate(() => window.scrollTo(0, 0))
    await checkInitialPosition()
  }
})
