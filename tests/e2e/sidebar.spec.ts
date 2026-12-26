import AxeBuilder from '@axe-core/playwright'
import { test, expect } from './browser'
import { libraryFixture } from '../fixtures/library'
import { catalogFixture } from '../fixtures/catalog'

test('los atajos laterales se pliegan, abren destinos directos y conservan la selección', async ({
  context,
  page,
}) => {
  // Esta ruta incluye tres auditorías de accesibilidad y una recarga completa.
  test.setTimeout(60_000)
  await libraryFixture(context)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/inicio')
  const sidebar = page.getByRole('complementary', { name: 'Barra lateral' })
  await expect(page.locator('main#contenido')).toHaveAttribute('tabindex', '-1')
  const checkSidebar = async () => {
    const audit = await new AxeBuilder({ page })
      .include('aside[aria-label="Barra lateral"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze()
    expect(audit.violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)])).toEqual([])
  }
  const profile = sidebar.getByRole('button', { name: 'Atajos de Perfil' })
  const games = sidebar.getByRole('button', { name: 'Atajos de Mis juegos' })
  const achievements = sidebar.getByRole('link', { name: 'Logros' })
  await expect(sidebar).toHaveCSS('width', '76px')
  await expect(games).toBeHidden()
  await checkSidebar()
  await sidebar.getByRole('button', { name: 'Desplegar barra lateral' }).click()
  await expect(sidebar).toHaveCSS('width', '244px')
  await expect(profile).toHaveAttribute('aria-expanded', 'false')
  await profile.click()
  await achievements.click()
  await expect(page).toHaveURL('/perfil?vista=logros')
  await expect(page.getByRole('heading', { name: 'Logros', exact: true })).toBeVisible()
  await expect(achievements).toHaveAttribute('aria-current', 'page')
  await checkSidebar()
  await games.click()
  await expect(profile).toHaveAttribute('aria-expanded', 'false')
  await sidebar.getByRole('link', { name: 'Mi biblioteca' }).click()
  await expect(page).toHaveURL('/mis-juegos?vista=biblioteca')
  await expect(page.getByLabel('Filtrar por título')).toBeVisible()
  const logo = sidebar.getByRole('link', { name: 'Corpus', exact: true })
  const homeIcon = sidebar.getByRole('link', { name: 'Inicio' }).locator('svg')
  const openLogo = (await logo.boundingBox())!
  await sidebar.getByRole('button', { name: 'Plegar barra lateral' }).click()
  await expect(sidebar).toHaveCSS('width', '76px')
  await expect(games).toBeHidden()
  const closedLogo = (await logo.boundingBox())!
  const iconBox = (await homeIcon.boundingBox())!
  expect(Math.abs(openLogo.x - closedLogo.x)).toBeLessThan(0.5)
  expect(Math.abs((closedLogo.x + closedLogo.width * (67.3 / 140)) - (iconBox.x + iconBox.width / 2))).toBeLessThan(1.5)
  await checkSidebar()
  await page.reload()
  await expect(sidebar).toHaveCSS('width', '76px')
  await sidebar.getByRole('link', { name: 'Ajustes de Corpus' }).click()
  await expect(page).toHaveURL('/ajustes')
  await sidebar.getByRole('button', { name: 'Desplegar barra lateral' }).click()
  await expect(sidebar).toHaveCSS('width', '244px')
  await sidebar.getByRole('link', { name: 'Mis juegos' }).click()
  await expect(page).toHaveURL('/mis-juegos?vista=biblioteca')
})

test('la barra compacta permite usar el teclado y el ratón en ventanas de poca altura', async ({
  context,
  page,
}) => {
  await libraryFixture(context)
  await page.setViewportSize({ width: 940, height: 404 })
  await page.goto('/mis-juegos')
  const sidebar = page.getByRole('complementary', { name: 'Barra lateral' })
  const profile = sidebar.getByRole('link', { name: 'Perfil' })
  const diary = sidebar.getByRole('link', { name: 'Diario' })
  await expect(profile).toBeVisible()
  await profile.scrollIntoViewIfNeeded()
  await profile.focus()
  await page.keyboard.press('ArrowRight')
  await expect(sidebar.getByRole('link', { name: 'Logros' })).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(diary).toBeFocused()
  await expect(diary).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(profile).toBeFocused()
  await expect(diary).toHaveCount(0)
  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
    await profile.hover()
    await expect(diary).toBeInViewport()
    const position = await diary.boundingBox()
    await page.mouse.move(position!.x + 25, position!.y + 18, { steps: 12 })
    await expect(diary).toBeVisible()
    await diary.click()
  } else {
    await page.keyboard.press('ArrowRight')
    await expect(sidebar.getByRole('link', { name: 'Logros' })).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(diary).toBeFocused()
    await page.keyboard.press('Enter')
  }
  await expect(page).toHaveURL('/perfil?vista=diario')
  await expect(diary).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Ana' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(940)
})

test('Explorar enlaza las ofertas y los juegos desde la barra lateral', async ({
  context,
  page,
}) => {
  await catalogFixture(context, true)
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/inicio')
  const sidebar = page.getByRole('complementary', { name: 'Barra lateral' })
  await expect(sidebar).toHaveCSS('width', '76px')
  await sidebar.getByRole('button', { name: 'Desplegar barra lateral' }).click()
  await expect(sidebar.getByRole('button', { name: 'Atajos de Perfil' })).toBeVisible()
  await sidebar.getByRole('button', { name: 'Atajos de Explorar' }).click()
  await sidebar.getByRole('link', { name: 'Juegos populares' }).click()
  await expect(page).toHaveURL('/buscar#populares')
  const popular = page.getByRole('heading', { name: 'Juegos populares' })
  await expect.poll(async () => (await popular.boundingBox())?.y).toBeLessThan(40)
  await sidebar.getByRole('link', { name: 'Bundles activos' }).click()
  await expect(page).toHaveURL('/buscar#bundles')
  await expect.poll(async () => (await page.locator('#bundles').boundingBox())?.y).toBeLessThan(40)
  await sidebar.getByRole('button', { name: 'Plegar barra lateral' }).click()
  await expect(sidebar).toHaveCSS('transition-duration', '0s')
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(sidebar).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Pestañas de Corpus' }).getByRole('link')).toHaveCount(5)
})
