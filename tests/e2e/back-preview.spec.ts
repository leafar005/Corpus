import type { Page } from '@playwright/test'
import { expect, test } from './browser'
import { catalogFixture } from '../fixtures/catalog'
import { socialFixture } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test.use({ viewport: { width: 390, height: 730 }, hasTouch: true, reducedMotion: 'no-preference' })

test('la barra instalada conserva el anclaje y los botones durante la contracción', async ({ context, page }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  await catalogFixture(context, true)
  await page.goto('/buscar')
  const bar = page.locator('[data-standalone] nav[data-floating]')
  await expect(bar).toBeVisible()
  await expect(page.getByRole('link', { name: /Horizonte II Jugando/ })).toBeVisible()
  if (await page.evaluate(() => CSS.supports('overscroll-behavior-y', 'none'))) {
    await expect(page.locator('html')).toHaveCSS('overscroll-behavior-y', 'none')
  }
  const trace = await bar.evaluate(async node => {
    if (!(node instanceof HTMLElement)) throw new Error('No se encontró la barra de navegación')
    await document.fonts.ready
    const sizes = new Set<string>()
    const bottoms: number[] = []
    for (let i = 0; i < 32; i++) {
      scrollTo(0, i * 9)
      await new Promise(requestAnimationFrame)
      sizes.add(node.offsetHeight + '/' + node.offsetWidth)
      bottoms.push(node.getBoundingClientRect().bottom)
    }
    return { sizes: sizes.size, travel: Math.max(...bottoms) - Math.min(...bottoms) }
  })
  expect(trace.sizes).toBe(1)
  expect(trace.travel).toBeLessThan(.5)
  await expect(bar).toHaveAttribute('data-compact', '')
  await bar.getByRole('link', { name: 'Perfil' }).click()
  await expect(page).toHaveURL('/perfil')
})

async function finger(page: Page, type: string, x: number) {
  return page.locator('#contenido').evaluate((target, { type, x }) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    const points = [{ identifier: 1, clientX: x, clientY: 310 }]
    Object.assign(event, {
      touches: type === 'touchend' || type === 'touchcancel' ? [] : points, changedTouches: points,
    })
    target.dispatchEvent(event)
    return event.defaultPrevented
  }, { type, x })
}

async function drag(page: Page) {
  const reserved = await finger(page, 'touchstart', 8)
  if (await page.evaluate(() => /iPhone/.test(navigator.userAgent))) expect(reserved).toBe(true)
  expect(await finger(page, 'touchmove', 212)).toBe(true)
  const layer = page.locator('[data-back-preview]')
  await expect(layer).toHaveAttribute('inert', '')
  await expect(layer).toHaveAttribute('aria-hidden', 'true')
  expect((await layer.boundingBox())!.y).toBe(0)
  expect((await page.locator('#contenido').boundingBox())!.x).toBe(204)
  return layer
}

for (const tab of ['/buscar', '/inicio']) {
  test('la ficha desplazada descubre las portadas de ' + tab + ' sin mover las barras', async ({ context, page }) => {
    await catalogFixture(context, true)
    await page.goto(tab)
    const cover = page.locator('#contenido a[href="' + tab + '/41"] img[data-ready]').first()
    await expect(cover).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await cover.evaluate(node => scrollBy(0, node.getBoundingClientRect().top - 95))
    await expect(cover).toBeInViewport()
    const before = await page.evaluate(() => scrollY)
    const box = (await cover.boundingBox())!
    const src = await cover.getAttribute('src')
    await cover.evaluate(node => node.closest('a')!.click())
    await expect(page).toHaveURL(tab + '/41')
    const sections = page.locator('#contenido [data-game-tabs]')
    await expect(sections).toBeVisible()
    await sections.evaluate(node => scrollBy(0, node.getBoundingClientRect().top + 90))
    await expect(sections).toHaveAttribute('data-pinned', '')
    const nav = page.locator('nav[data-floating]')
    await nav.evaluate(async node => { await Promise.all(node.getAnimations().map(anim => anim.finished)) })
    const baseline = await nav.boundingBox()
    const top = (await sections.boundingBox())!.y
    for (const cancel of [true, false]) {
      const y = await page.evaluate(() => scrollY)
      expect(y).toBeGreaterThan(100)
      const layer = await drag(page)
      expect(await layer.evaluate(el => el.scrollTop)).toBeCloseTo(before, 0)
      const image = layer.locator('img[src="' + src + '"]').first()
      await expect.poll(() => image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
      expect((await image.boundingBox())!.y).toBeCloseTo(box.y, 0)
      for (const x of [180, 246, 260]) {
        await finger(page, 'touchmove', x)
        expect(await nav.boundingBox()).toEqual(baseline)
        expect((await sections.boundingBox())!.y).toBeCloseTo(top, 0)
      }
      await finger(page, cancel ? 'touchcancel' : 'touchend', 260)
      await expect(layer).toHaveCount(0)
      if (cancel) expect(await page.evaluate(() => scrollY)).toBe(y)
    }
    await expect(page).toHaveURL(tab)
    await expect(cover).toBeInViewport()
    expect((await cover.boundingBox())!.y).toBeCloseTo(box.y, 0)
  })
}

test('cada nivel muestra su propio destino incluso al recuperar otra pestaña', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/actividad')
  await page.getByRole('link', { name: /^Amigos/ }).first().click()
  await page.locator('a[href="/actividad/' + second + '"]').first().click()
  await expect(page).toHaveURL('/actividad/' + second)
  const nav = page.locator('nav[data-floating]')
  await nav.getByRole('link', { name: 'Perfil' }).click()
  await page.getByRole('link', { name: 'Ajustes', exact: true }).click()
  await page.getByRole('link', { name: 'Apariencia', exact: true }).click()
  await expect(page).toHaveURL(/seccion=apariencia/)
  for (const dest of ['/ajustes', '/perfil', '/actividad/amigos', '/actividad']) {
    if (dest === '/actividad/amigos') {
      await nav.getByRole('link', { name: 'Actividad' }).click()
      await expect(page).toHaveURL('/actividad/' + second)
    }
    await expect(page.locator('[data-page-layer], [data-tab-exit]')).toHaveCount(0)
    const layer = await drag(page)
    await expect(layer.locator('[id], a[href], dialog')).toHaveCount(0)
    await expect(layer).toContainText(dest === '/perfil' ? 'Diario' : dest === '/ajustes' ? 'Apariencia' : 'Amigos')
    await finger(page, 'touchend', 212)
    await expect(page).toHaveURL(dest)
  }
})

test('el avatar del perfil sigue disponible al volver de Ajustes por gesto, flecha e historial', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  tables.users![0]!.avatar_url = 'https://supabase.corpus.test/storage/v1/object/public/avatars/' + first + '/foto.png'
  await page.goto('/perfil')
  const avatar = page.locator('#contenido [data-profile-avatar] img[src^="blob:"]')
  await expect(avatar).toBeVisible()
  const src = await avatar.getAttribute('src')
  for (const mode of ['gesture', 'arrow', 'browser']) {
    await page.locator('#contenido a[aria-label="Ajustes"]').click()
    await expect(page).toHaveURL('/ajustes')
    if (mode === 'gesture') {
      const layer = await drag(page)
      const photo = layer.locator('[data-profile-avatar] img')
      await expect(photo).toHaveAttribute('src', src!)
      await photo.evaluate(node => (node as HTMLImageElement).decode())
      await finger(page, 'touchend', 212)
    } else if (mode === 'arrow') await page.locator('#contenido [data-back-button]').click()
    else await page.goBack()
    await expect(page).toHaveURL('/perfil')
    await expect(page.locator('[data-back-preview]')).toHaveCount(0)
    await expect(avatar).toHaveAttribute('src', src!)
    expect(await avatar.evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  }
})
