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
  await search.fill('ana')
  const submit = page.getByRole('button', { name: 'Buscar', exact: true })
  expect(await centerY(submit)).toBeCloseTo(await centerY(search), 0)
  await submit.click()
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
  const find = dialog.getByRole('button', { name: 'Buscar', exact: true })
  expect(await centerY(find)).toBeCloseTo(await centerY(field), 0)
})

test('Logros se limita al perfil consultado y ordena los desbloqueos por rareza y XP', async ({ context, page, hasTouch }) => {
  const { tables } = await socialFixture(context, second)
  for (const [id, name, rarity, xp_reward] of [
    ['mario_1', 'Aventura', 'rare', 90],
    ['zelda_1', 'Colección', 'epic', 50],
    ['sonic_1', 'Velocidad', 'epic', 80],
  ] as const) {
    tables.achievements!.push({ id, name, rarity, xp_reward, description: 'Completa el juego' })
    tables.user_achievements!.push({ user_id: second, achievement_id: id, unlocked_at: now })
  }
  await page.goto('/perfil')
  await page.locator('[data-profile-bar]').getByRole('link', { name: 'Logros' }).click()
  await expect(page).toHaveURL('/perfil?vista=logros')
  const names = page.getByRole('list', { name: 'Logros obtenidos' }).getByRole('heading')
  await expect(names).toHaveText(['Velocidad', 'Colección', 'Aventura'])
  const awards = page.getByRole('list', { name: 'Logros obtenidos' })
  const columns = await awards.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(hasTouch ? 2 : 3)
  expect(await awards.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  const search = page.getByRole('searchbox', { name: 'Buscar logro' })
  await search.fill('coleccion')
  await expect(names).toHaveText(['Colección'])
  await search.fill('epico')
  await expect(names).toHaveText(['Velocidad', 'Colección'])
  await page.getByRole('link', { name: /Nivel .*XP/ }).click()
  await expect(page.getByRole('heading', { name: 'Progresión y logros' })).toBeVisible()
  await page.goto('/actividad/' + first + '?vista=logros')
  await expect(names).toHaveText(['Final Fantasy 1'])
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
