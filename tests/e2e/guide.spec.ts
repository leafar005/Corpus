import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './browser'
import { guideSections } from '../../src/features/design/sections'

import {designSession,mockSupabase} from '../fixtures/supabase'

test.beforeEach(async({context})=>{
  await mockSupabase(context)
  await designSession(context)
})

test('guía, preferencias, recursos selectivos y retorno de historial', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await page.goto('/design')
  await expect(page.getByRole('heading', { name: 'Fundamentos' })).toBeVisible()
  expect(requests.some(url => /eldenring|\.m4a|splash|canvaskit/i.test(url))).toBe(false)
  await page.getByLabel('Tema', { exact: true }).selectOption('dark')
  await page.getByRole('radio', { name: 'azul' }).check()
  await page.getByRole('radio', { name: '4', exact: true }).check()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('radio', { name: 'azul' })).toBeChecked()
  await expect(page.getByRole('radio', { name: '4', exact: true })).toBeChecked()
  await page.getByRole('link', { name: 'Feedback' }).click()
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goForward()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeFocused()
})

test('formularios, selección, teclado y galería', async ({ page }) => {
  await page.goto('/design/inputs')
  await page.getByLabel('Correo electrónico').fill('incorrecto')
  await page.getByLabel('Contraseña', { exact: true }).focus()
  await expect(page.getByRole('alert')).toContainText('correo válido')
  await page.getByRole('link', { name: 'Selección' }).click()
  await page.getByLabel('Wishlist').check()
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Wishlist' })).toBeVisible()
  await page.getByRole('link', { name: 'Navegación' }).click()
  await page.getByRole('tab', { name: 'Info' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tabpanel')).toContainText('Reseñas')
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: 'Relacionados' })).toBeFocused()
  await page.getByRole('link', { name: 'Superficies' }).click()
  await page.getByRole('button', { name: 'Captura siguiente' }).click()
  await expect(page.getByRole('img', { name: 'Captura 2 de Elden Ring' })).toBeVisible()
})

test('siete secciones accesibles en tema claro y oscuro', async ({ page }) => {
  test.setTimeout(150_000)
  for (const mode of ['light', 'dark']) {
    for (const section of guideSections) {
      await page.goto('/design/' + section.slug)
      await page.getByLabel('Tema', { exact: true }).selectOption(mode)
      await expect(page.getByRole('heading', { level: 2 })).toHaveText(section.label)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
      expect(violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) }))).toEqual([])
    }
  }
})

test('zoom, safe areas y tamaños de la navegación', async ({ page }) => {
  for (const width of [390, 800, 1280, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/design')
    await expect(page.getByRole('heading', { name: 'Fundamentos' })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    expect(await page.locator('meta[name=viewport]').getAttribute('content')).toContain('viewport-fit=cover')
    expect(await page.locator('aside').evaluate(node => getComputedStyle(node).position)).toBe(width >= 800 ? 'sticky' : 'static')
  }
  await page.setViewportSize({ width: 640, height: 844 })
  await page.evaluate(() => document.documentElement.style.fontSize = '200%')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('tema del sistema, selección de texto y manifest de instalación', async ({ page, request }) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/design')
  const heading = page.getByRole('heading', { name: 'Fundamentos' })
  await expect(heading).toBeVisible()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  const selection = await heading.evaluate(node => {
    const range = document.createRange()
    range.selectNodeContents(node)
    const selected = window.getSelection()
    selected?.removeAllRanges()
    selected?.addRange(range)
    return selected?.toString()
  })
  expect(selection).toBe('Fundamentos')
  const manifestUrl = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = await (await request.get(manifestUrl!)).json()
  expect(manifest).toMatchObject({ name: 'Corpus', start_url: '/', display: 'standalone' })
  for (const icon of manifest.icons) {
    const response = await request.get(new URL(icon.src, new URL(manifestUrl!, page.url())).href)
    expect(response.headers()['content-type']).toContain('image/png')
  }
})

test('el arranque ofrece reintento incluso si no llega el módulo principal', async ({ page }) => {
  await page.route('**/assets/index-*.js', route => route.abort())
  await page.goto('/design/botones')
  await expect(page.getByRole('img', { name: 'Corpus' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Cargando Corpus…')
  const retry = page.getByText('Reintentar', { exact: true })
  await expect(retry).toBeHidden()
  await retry.evaluate(node => node.getAnimations().forEach(animation => animation.finish()))
  await page.unroute('**/assets/index-*.js')
  await retry.click()
  await expect(page.getByRole('button', { name: 'Primario', exact: true })).toBeVisible()
})

test('recuperación de un módulo tras una interrupción de red', async ({ page }) => {
  await page.route('**/assets/Controls-*.js', route => route.abort())
  await page.goto('/design/botones')
  await expect(page.getByRole('heading', { name: 'No se pudo cargar la pantalla' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Corpus' })).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
  await page.unroute('**/assets/Controls-*.js')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('button', { name: 'Primario', exact: true })).toBeVisible()
})
