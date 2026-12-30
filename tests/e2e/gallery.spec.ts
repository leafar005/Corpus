import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './browser'
import { catalogFixture, sample } from '../fixtures/catalog'

test.beforeEach(async ({ context }) => {
  await catalogFixture(context, true)
  await context.route('https://images.igdb.com/**', (route) => route.fulfill({ path: 'public/icons/Icon-192.png' }))
})

test('Inicio amplía la carátula guardada y recupera su URL si falla el original', async ({ context, page }) => {
  const cover = 'https://images.igdb.com/igdb/image/upload/t_cover_big/co41.jpg'
  await context.route('**/rest/v1/user_games?*', (route) => {
    if (new URL(route.request().url()).searchParams.get('status') !== 'eq.playing') return route.fallback()
    return route.fulfill({ json: [{ game_id: 41, games: { igdb_id: 41, title: sample.name, cover_url: cover } }] })
  })
  await page.goto('/inicio')
  const poster = page.getByRole('link', { name: 'Abrir ' + sample.name, exact: true }).locator('img')
  await expect(poster).toHaveAttribute('src', /\/t_original\/co41\.jpg$/)
  await context.route('**/t_original/co41.jpg', (route) => route.fulfill({ status: 404 }))
  await page.reload()
  await expect(poster).toHaveAttribute('src', cover)
  await expect(poster).toBeVisible()
})

test('la ficha mejora la portada y mantiene la miniatura si la versión 2x falla', async ({ page, context }) => {
  const cover = page.locator('[data-detail-cover] img')
  await page.goto('/buscar/41')
  await expect(cover).toHaveAttribute('src', /\/t_cover_big_2x\/co41\.jpg$/)
  await context.route('**/t_cover_big_2x/co41.jpg', route => route.fulfill({ status: 404 }))
  const failed = page.waitForResponse(response => response.url().includes('t_cover_big_2x/co41.jpg') && response.status() === 404)
  await page.reload()
  await failed
  await expect(cover).toHaveAttribute('src', /\/t_cover_big\/co41\.jpg$/)
  await expect(cover).toHaveAttribute('data-ready', 'true')
})

test('la portada se mueve al centro sobre la ficha oscurecida y regresa al cerrar', async ({ page }) => {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options)
      if (animation.id === 'photo-open' || animation.id === 'photo-close') {
        animation.pause()
        animation.currentTime = 0
      }
      return animation
    }
  })
  await page.goto('/buscar/41')
  const thumbnail = page.locator('[data-detail-cover]')
  await expect(thumbnail.locator('img')).toHaveAttribute('src', /t_cover_big_2x/)
  await thumbnail.locator('img').evaluate((img: HTMLImageElement) => img.decode())
  await thumbnail.click()
  const viewer = page.getByRole('dialog')
  const photo = viewer.getByRole('img')
  const source = (await thumbnail.boundingBox())!
  const start = (await photo.boundingBox())!
  expect(start.x + start.width / 2).toBeCloseTo(source.x + source.width / 2, 0)
  expect(start.y + start.height / 2).toBeCloseTo(source.y + source.height / 2, 0)
  await expect(viewer).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await viewer.evaluate(el => getComputedStyle(el, '::backdrop').backgroundColor)).toMatch(/rgba\(.*0\.6/)
  const finish = (id: string) => page.evaluate(name => document.getAnimations().find(a => a.id === name)!.finish(), id)
  await finish('photo-open')
  const end = (await photo.boundingBox())!
  const viewport = page.viewportSize()!
  expect(end.x + end.width / 2).toBeCloseTo(viewport.width / 2, 0)
  expect(end.y + end.height / 2).toBeCloseTo(viewport.height / 2, 0)
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveAttribute('data-closing', '')
  await finish('photo-close')
  await expect(viewer).toHaveCount(0)
  await expect(thumbnail).toHaveCSS('opacity', '1')
})

test('sin movimiento se abre la portada directamente y se conserva la versión 2x si falla el original', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await context.route('**/t_original/co41.jpg', route => route.fulfill({ status: 404 }))
  await page.goto('/buscar/41')
  const thumbnail = page.locator('[data-detail-cover]')
  await expect(thumbnail.locator('img')).toHaveAttribute('src', /t_cover_big_2x/)
  await thumbnail.click()
  const viewer = page.getByRole('dialog')
  await expect(viewer.getByRole('img')).toHaveAttribute('src', /t_cover_big_2x/)
  expect(await page.evaluate(() => document.getAnimations().some(a => a.id === 'photo-open'))).toBe(false)
  await page.keyboard.press('Escape')
  await expect(viewer).toHaveCount(0)
  await expect(thumbnail).not.toHaveAttribute('data-viewing')
})

test('el visor conserva la vista previa hasta que el original se puede pintar', async ({ page }) => {
  await page.addInitScript(() => {
    const decode = HTMLImageElement.prototype.decode
    const ready = new Promise<void>(resolve => window.addEventListener('show-original', () => resolve(), { once: true }))
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this)
      if (this.src.includes('/t_original/')) await ready
    }
  })
  await page.goto('/buscar/41?vista=medios')
  await page.getByRole('button', { name: 'Ampliar imagen 1' }).click()
  const viewer = page.getByRole('dialog')
  const original = viewer.getByRole('img')
  const preview = viewer.locator('img[aria-hidden]')
  await expect.poll(() => original.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expect(original).toHaveCSS('opacity', '0')
  await expect(preview).toBeVisible()
  await expect(preview).toHaveCSS('opacity', '1')
  await page.evaluate(() => window.dispatchEvent(new Event('show-original')))
  await expect(original).toHaveCSS('opacity', '1')
  await expect(preview).toHaveCSS('visibility', 'hidden')
})

test('el visor pide solo el original abierto y recupera la vista previa si falla', async ({ context, page }) => {
  const originals: string[] = []
  await context.route('**/t_original/**', (route) => {
    const url = route.request().url()
    originals.push(url.split('/').at(-1)!)
    return url.endsWith('/art41.jpg') ? route.fulfill({ status: 404 }) : route.fallback()
  })
  await page.goto('/buscar/41?vista=medios')
  const thumbnail = page.getByRole('button', { name: 'Ampliar imagen 1' })
  await expect(thumbnail.locator('img')).toHaveAttribute('src', /\/t_screenshot_big\/sc41\.jpg$/)
  expect(originals).toEqual([])
  await thumbnail.click()
  const viewer = page.getByRole('dialog')
  const image = viewer.getByRole('img')
  await expect(image).toHaveAttribute('src', /\/t_original\/sc41\.jpg$/)
  await image.evaluate((img: HTMLImageElement) => img.decode())
  expect(originals).toEqual(['sc41.jpg'])
  await viewer.getByRole('button', { name: 'Siguiente' }).click()
  await expect(thumbnail).not.toHaveAttribute('data-viewing')
  await expect(page.locator('[data-viewing] img')).toHaveAttribute('src', /art41\.jpg$/)
  await expect(image).toHaveAttribute('src', /\/t_1080p\/art41\.jpg$/)
  await image.evaluate((img: HTMLImageElement) => img.decode())
  expect(originals).toEqual(['sc41.jpg', 'art41.jpg'])
})

test('las dos fotos se deslizan juntas en ambos sentidos sin cambiar de tamaño', async ({ context, page }) => {
  await context.route('**/sc41.jpg', route => route.fulfill({ path: 'src/features/catalog/cyberpunk-portrait.webp' }))
  await context.route('**/art41.jpg', route => route.fulfill({ path: 'src/features/catalog/cyberpunk-wide.webp' }))
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options)
      if (animation.id === 'photo-slide') {
        animation.playbackRate = 0
        animation.currentTime = 48
      }
      return animation
    }
  })
  await page.goto('/buscar/41?vista=medios')
  await page.getByRole('button', { name: 'Ampliar imagen 1' }).click()
  const viewer = page.getByRole('dialog')
  const photo = viewer.getByRole('img')
  const outgoing = viewer.locator('div[aria-hidden="true"] > img:not([aria-hidden])')
  const width = page.viewportSize()!.width
  const checkSlide = async (direction: 1 | -1) => {
    await expect(photo).toHaveCount(1)
    await photo.evaluate((img: HTMLImageElement) => img.decode())
    const from = (await outgoing.boundingBox())!
    const to = (await photo.boundingBox())!
    const oldCenter = from.x + from.width / 2
    const newCenter = to.x + to.width / 2
    expect(direction * (oldCenter - width / 2)).toBeLessThan(0)
    expect(direction * (newCenter - width / 2)).toBeGreaterThan(0)
    expect(newCenter - oldCenter).toBeCloseTo(direction * width, 0)
    expect(from.width > from.height).toBe(direction < 0)
    expect(to.width > to.height).toBe(direction > 0)
    await page.evaluate(() => {
      const slide = document.getAnimations().find(a => a.id === 'photo-slide')!
      slide.playbackRate = 1
      slide.finish()
    })
    await expect(outgoing).toHaveCount(0)
    const final = (await photo.boundingBox())!
    expect(final.x + final.width / 2).toBeCloseTo(width / 2, 0)
    expect(final.width).toBeCloseTo(to.width, 0)
  }
  await photo.evaluate((img: HTMLImageElement) => img.decode())
  await viewer.getByRole('button', { name: 'Siguiente' }).click()
  await checkSlide(1)
  await page.keyboard.press('ArrowLeft')
  await checkSlide(-1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.keyboard.press('ArrowRight')
  await expect(viewer).toHaveAccessibleName(/2 \/ 2/)
  await expect(outgoing).toHaveCount(0)
  expect(await page.evaluate(() => document.getAnimations().some(a => a.id === 'photo-slide'))).toBe(false)
})

test('solo un clic o toque fuera de la foto cierra el visor, también con zoom', async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/buscar/41?vista=medios')
  const thumbnail = page.getByRole('button', { name: 'Ampliar imagen 1' })
  await thumbnail.click()
  const viewer = page.getByRole('dialog')
  const image = viewer.getByRole('img')
  await image.evaluate((img: HTMLImageElement) => img.decode())
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.id === 'photo-open').map(a => a.finished)))
  const { x, y, width, height } = (await image.boundingBox())!
  const cx = x + width / 2
  const cy = y + height / 2
  const viewport = page.viewportSize()!
  expect(cx).toBeCloseTo(viewport.width / 2, 0)
  expect(cy).toBeCloseTo(viewport.height / 2, 0)
  expect(y).toBeGreaterThan(0)
  expect(x).toBeGreaterThan(0)
  const tap = (x: number, y: number) => hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  // La imagen de prueba es cuadrada. En móvil quedan franjas arriba y abajo, en escritorio a los lados.
  const checkMargin = async () => {
    const pos = (await image.boundingBox())!
    const { width: w, height: h } = page.viewportSize()!
    const margins = [
      {x: pos.x - 4, y: cy}, {x: pos.x + pos.width + 4, y: cy},
      {x: cx, y: pos.y - 4}, {x: cx, y: pos.y + pos.height + 4},
    ].filter(p => p.x > 0 && p.x < w && p.y > 0 && p.y < h)
    for (const point of margins) {
      const cursor = await page.evaluate(({x,y}) => getComputedStyle(document.elementFromPoint(x,y)!).cursor, point)
      expect(cursor).not.toMatch(/zoom/)
    }
  }
  await checkMargin()
  await expect(viewer.locator('output')).toHaveCount(0)
  for (const name of ['Anterior', 'Siguiente']) {
    const arrow = (await viewer.getByRole('button', { name }).boundingBox())!
    expect(arrow.y + arrow.height / 2).toBeCloseTo(cy, 0)
    expect(arrow.x < cx).toBe(name === 'Anterior')
  }
  await tap(cx, cy)
  await expect(viewer.locator('[data-zoomed]')).toHaveAttribute('data-zoomed', 'true')
  await expect(image).toHaveCSS('cursor','zoom-out')
  await expect.poll(async () => (await image.boundingBox())!.width / width).toBeCloseTo(2, 2)
  await page.keyboard.press('-')
  await expect(viewer.locator('[data-zoomed]')).toHaveAttribute('data-zoomed', 'true')
  await tap(cx, cy)
  await expect(viewer.locator('[data-zoomed]')).toHaveAttribute('data-zoomed', 'false')
  await expect(image).toHaveCSS('cursor','zoom-in')
  const vertical = page.viewportSize()!.height > page.viewportSize()!.width
  if (vertical) await tap(cx, y - 10)
  else await tap(x - 10, cy)
  await expect(viewer).toHaveCount(0)
  await thumbnail.click()
  await tap(cx, cy)
  await expect(viewer.locator('header span').first()).toBeHidden()
  await expect(viewer.locator('header span').last()).toBeHidden()
  const zoomed = (await image.boundingBox())!
  if (zoomed.y <= 0) {
    // At 200%, even the pixels formerly reserved for the header belong to the photo.
    expect(await image.evaluate(el => document.elementFromPoint(innerWidth / 2, 10) === el)).toBe(true)
    await viewer.getByRole('button', { name: 'Cerrar' }).click()
  } else {
    await tap(cx, zoomed.y / 2)
  }
  await expect(viewer).toHaveCount(0)
})

test('la cabecera empieza en negro, elige el key art panorámico y etiqueta los medios', async ({ context, page }) => {
  const cover = 'https://images.igdb.com/igdb/image/upload/t_cover_big/co41.jpg'
  let releaseIgdb!: () => void
  const igdbGate = new Promise<void>(resolve => { releaseIgdb = resolve })
  await context.route('**/rest/v1/games?*', route => route.fulfill({
    json: [{ igdb_id: 41, title: sample.name, cover_url: cover, summary: sample.summary }],
  }))
  await context.route('**/functions/v1/igdb-proxy', async route => {
    await igdbGate
    return route.fulfill({
      json: [{
        ...sample,
        artworks: [
          { image_id: 'ar4dxp', width: 1000, height: 1000, alpha_channel: false, artwork_type: 1 },
          { image_id: 'ar4dxo', width: 1920, height: 620, alpha_channel: false, artwork_type: 2 },
          { image_id: 'ar4dxv', width: 1000, height: 1000, alpha_channel: false, artwork_type: 3 },
          { image_id: 'ar77ub', width: 3840, height: 1240, alpha_channel: false, artwork_type: 2 },
          { image_id: 'ar67f3', width: 640, height: 360, alpha_channel: true, artwork_type: 7 },
        ],
      }],
    })
  })
  await page.goto('/buscar/41?vista=medios')
  const scenery = page.locator('[data-bleed] > div').first()
  await expect(scenery).toHaveCSS('background-color', 'rgb(0, 0, 0)')
  await expect(scenery.locator('img')).toHaveCount(0)
  releaseIgdb()
  const hero = scenery.locator('img')
  await expect(hero).toHaveAttribute('src', /\/t_1080p\/ar77ub\.jpg$/)
  await expect(hero).toHaveAttribute('data-ready', 'true')
  const headings = page.locator('article h3')
  await expect(headings).toHaveText(['Capturas', 'Tráilers', 'Ilustraciones'])
  const capturasSection = page.locator('article section section', { has: page.getByRole('heading', { level: 3, name: 'Capturas' }) })
  const trailersSection = page.locator('article section section', { has: page.getByRole('heading', { level: 3, name: 'Tráilers' }) })
  const ilustracionesSection = page.locator('article section section', { has: page.getByRole('heading', { level: 3, name: 'Ilustraciones' }) })
  await expect(capturasSection.locator('[data-media-tag]')).toHaveCount(0)
  const capturasBox = (await capturasSection.boundingBox())!
  const trailersBox = (await trailersSection.boundingBox())!
  const ilustracionesBox = (await ilustracionesSection.boundingBox())!
  expect(trailersBox.y).toBeGreaterThan(capturasBox.y)
  expect(ilustracionesBox.y).toBeGreaterThan(trailersBox.y)
  await expect(page.locator('[data-media-tag]')).toHaveCount(0)
  const a11yAll = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11yAll.violations).toEqual([])
  await page.getByRole('button', { name: 'Ilustraciones' }).click()
  await expect(headings).toHaveText(['Key art sin logo', 'Key art con logo', 'Artwork', 'Logo (color)'])
  await expect(page.locator('[data-media-tag]')).toHaveCount(0)
  const keyArtSection = page.locator('article section section', { has: page.getByRole('heading', { level: 3, name: 'Key art sin logo' }) })
  const artworkSection = page.locator('article section section', { has: page.getByRole('heading', { level: 3, name: 'Artwork' }) })
  await expect(keyArtSection.getByRole('button')).toHaveCount(2)
  await expect(keyArtSection.locator('img').nth(0)).toHaveAttribute('src', /ar4dxo\.jpg$/)
  await expect(keyArtSection.locator('img').nth(1)).toHaveAttribute('src', /ar77ub\.jpg$/)
  await expect(artworkSection.getByRole('button')).toHaveCount(1)
  await expect(artworkSection.locator('img')).toHaveAttribute('src', /ar4dxp\.jpg$/)
  await page.getByRole('button', { name: 'Ampliar imagen 1' }).click()
  const viewer = page.getByRole('dialog')
  await expect(viewer.locator('header')).toContainText('Key art sin logo')
  await viewer.getByRole('button', { name: 'Cerrar' }).click()
  await expect(viewer).toHaveCount(0)
  const a11y = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(a11y.violations).toEqual([])
  await page.getByRole('button', { name: 'Capturas' }).click()
  await expect(page.locator('[data-media-tag]')).toHaveCount(0)
})
