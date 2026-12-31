import { randomUUID } from 'node:crypto'
import type { Locator } from '@playwright/test'
import { expect, test } from './browser'
import { current, socialFixture } from '../fixtures/social'
import { second } from '../fixtures/supabase'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

async function swipe(target: Locator, dx: number, dy = 0, cancel = false) {
  return target.evaluate((node, { dx, dy, cancel }) => {
    function send(type: string, x: number, y: number) {
      const event = new Event(type, { bubbles: true, cancelable: true })
      const points = [{ identifier: 1, clientX: 38 + x, clientY: 210 + y }]
      const ended = type === 'touchcancel' || type === 'touchend'
      Object.assign(event, { touches: ended ? [] : points, changedTouches: points })
      node.dispatchEvent(event)
      return event.defaultPrevented
    }
    send('touchstart', 0, 0)
    send('touchmove', dx, dy)
    return send(cancel ? 'touchcancel' : 'touchend', dx, dy)
  }, { dx, dy, cancel })
}

test('volver recorre las secciones de la pestaña restaurada con sus filtros y no otras pestañas', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad')
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  const switchTab = async (name: string) => {
    const link = tabs.getByRole('link', { name })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
  }
  await page.getByRole('link', { name: /^Amigos/ }).first().click()
  await expect(page).toHaveURL('/actividad/amigos')
  await page.locator('a[href="/actividad/' + second + '"]').first().click()
  await expect(page).toHaveURL('/actividad/' + second)
  await switchTab('Perfil')
  await page.getByRole('link', { name: 'Diario', exact: true }).click()
  await expect(page).toHaveURL('/perfil?vista=diario')
  await page.getByRole('link', { name: /Nivel .* XP/ }).first().click()
  await expect(page).toHaveURL('/perfil/logros')
  await switchTab('Actividad')
  await expect(page).toHaveURL('/actividad/' + second)
  await page.getByRole('button', { name: 'Volver', exact: true }).first().click()
  await expect(page).toHaveURL('/actividad/amigos')
  await page.goBack()
  await expect(page).toHaveURL('/actividad')
  await page.goForward()
  await expect(page).toHaveURL('/actividad/amigos')
  await switchTab('Perfil')
  await expect(page).toHaveURL('/perfil/logros')
  await expect(page.getByRole('link', { name: 'Volver al perfil' })).toBeVisible()
  expect(await swipe(page.locator('#contenido'), 104, 8)).toBe(true)
  await expect(page).toHaveURL('/perfil?vista=diario')
  await page.goBack()
  await expect(page).toHaveURL('/perfil')
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
})

test('deslizar vuelve una sola sección y respeta los gestos cortos, verticales o cancelados', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad')
  await page.getByRole('link', { name: /^Amigos/ }).first().click()
  await expect(page.locator('#contenido [data-back-button]')).toBeVisible()
  const main = page.locator('#contenido')
  expect(await swipe(main, 26)).toBe(false)
  expect(await swipe(main, 85, -140)).toBe(false)
  expect(await swipe(main, 118, 4, true)).toBe(false)
  expect(await swipe(main.locator('input').first(), 115)).toBe(false)
  await expect(page).toHaveURL('/actividad/amigos')
  expect(await swipe(main, 105, -4)).toBe(true)
  await expect(page).toHaveURL('/actividad')
  await expect(page.getByRole('link', { name: /^Amigos/ }).first()).toBeVisible()
  expect(await swipe(main, 105)).toBe(false)
})

test('en una sección sin flecha, el gesto respeta el selector y vuelve dentro de Perfil', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/perfil')
  const sections = page.getByRole('navigation', { name: 'Secciones del perfil' })
  await sections.getByRole('link', { name: 'Diario', exact: true }).click()
  await expect(page).toHaveURL('/perfil?vista=diario')
  expect(await swipe(sections, 135)).toBe(false)
  expect(await swipe(page.locator('#contenido'), 135)).toBe(true)
  await expect(page).toHaveURL('/perfil')
})

test('cambiar de pestaña desde Ajustes conserva el diario y su pantalla anterior', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/perfil')
  await page.getByRole('link', { name: 'Diario', exact: true }).click()
  await expect(page).toHaveURL('/perfil?vista=diario')
  await page.locator('main a[aria-label="Ajustes"]').click()
  await expect(page).toHaveURL('/ajustes')
  const tabs = page.getByRole('navigation', { name: 'Pestañas de Corpus' })
  await tabs.getByRole('link', { name: 'Actividad' }).click()
  await expect(page).toHaveURL('/actividad')
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
  await tabs.getByRole('link', { name: 'Perfil' }).click()
  await expect(page).toHaveURL('/perfil?vista=diario')
  await page.goBack()
  await expect(page).toHaveURL('/perfil')
  expect(await page.evaluate(() => history.state.idx)).toBe(0)
})

test('una vista larga evita duplicar el hilo al volver', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  tables.review_comments = Array.from({ length: 42 }, (_, i) => ({
    ...tables.review_comments![0], id: randomUUID(), post_id: current, content: 'Comentario ' + i,
  }))
  await page.goto('/actividad/post/' + current)
  await expect(page.locator('[id^="comment-"]')).toHaveCount(42)
  await page.evaluate(() => {
    const original = Node.prototype.cloneNode
    Node.prototype.cloneNode = function (deep) {
      if (deep && this instanceof Element && this.querySelector('[id^="comment-"]')) {
        document.documentElement.dataset.clonedThread = 'true'
      }
      return original.call(this, deep)
    }
  })
  expect(await swipe(page.locator('#contenido'), 114)).toBe(true)
  await expect(page).toHaveURL('/actividad')
  await expect(page.getByRole('link', { name: /^Amigos/ }).first()).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-cloned-thread', 'true')
})
