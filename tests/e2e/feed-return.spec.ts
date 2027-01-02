import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { test, expect } from './browser'
import { socialFixture, current } from '../fixtures/social'
import { second } from '../fixtures/supabase'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'no-preference' })

async function finger(page: Page, type: string, x: number) {
  return page.locator('#contenido').evaluate((target, { type, x }) => {
    const event = new Event(type, { bubbles: true, cancelable: true })
    const points = [{ identifier: 1, clientX: x, clientY: 320 }]
    Object.assign(event, {
      touches: type === 'touchend' || type === 'touchcancel' ? [] : points,
      changedTouches: points,
    })
    target.dispatchEvent(event)
    return event.defaultPrevented
  }, { type, x })
}

for (const scroll of [0, 620]) {
  test('Actividad conserva las imágenes durante el arrastre, la cancelación y la vuelta a ' + scroll + ' px del post', async ({ context, page }) => {
    const { tables } = await socialFixture(context)
    const coverUrl = 'https://images.igdb.com/igdb/image/upload/t_cover_big/co41.jpg'
    tables.games![0]!.cover_url = coverUrl
    await context.route(coverUrl, route => route.fulfill({ path: 'public/icons/Icon-192.png', contentType: 'image/png' }))
    tables.users![1]!.avatar_url = 'https://supabase.corpus.test/storage/v1/object/public/avatars/' + second + '/avatar.png'
    tables.review_comments = Array.from({ length: 42 }, (_, i) => ({
      ...tables.review_comments![0], id: randomUUID(), post_id: current, content: 'Comentario ' + i,
    }))
    const post = '/actividad/post/' + current
    await page.goto('/actividad')
    const open = page.locator('a[aria-label="Abrir publicación"][href="' + post + '"]').first()
    await expect(open).toBeVisible()
    const card = page.locator('article').filter({ has: open })
    const avatar = card.locator('header img[src^="blob:"]').first()
    const cover = card.locator('img[data-art]').first()
    await expect(avatar).toBeVisible()
    await expect(cover).toBeVisible()
    await page.evaluate(() => scrollTo(0, 96))
    const before = await page.evaluate(() => scrollY)
    expect(before).toBeGreaterThan(0)
    const original = await Promise.all([avatar, cover].map(async image => {
      const handle = await image.elementHandle()
      await handle.evaluate(el => (el as HTMLImageElement).decode())
      await handle.evaluate(el => el.addEventListener('load', () => el.setAttribute('data-reloaded', '')))
      const src = await handle.getAttribute('src')
      const box = (await handle.boundingBox())!
      return { handle, src, box }
    }))
    const checkImages = async () => {
      for (const { handle, src, box } of original) {
        expect(await handle.evaluate(node => {
          const image = node as HTMLImageElement
          return image.isConnected && !image.hasAttribute('data-reloaded') && image.complete && image.naturalWidth > 0 &&
            getComputedStyle(image).visibility === 'visible' && image.src
        })).toBe(src)
        expect(Math.abs((await handle.boundingBox())!.y - box.y)).toBeLessThan(2)
      }
    }

    await open.evaluate(link => (link as HTMLElement).click())
    await expect(page).toHaveURL(post)
    await expect(page.locator('[id^="comment-"]')).toHaveCount(42)
    await expect(page.locator('[data-page-layer]')).toHaveCount(0)
    await page.evaluate(y => scrollTo(0, y), scroll)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(scroll)
    const behind = page.locator('[data-feed-behind]')
    await expect(behind).toHaveAttribute('inert', '')
    for (const cancel of [true, false]) {
      const reserved = await finger(page, 'touchstart', 8)
      if (await page.evaluate(() => /iPhone/.test(navigator.userAgent))) expect(reserved).toBe(true)
      expect(await finger(page, 'touchmove', 236)).toBe(true)
      await expect(page).toHaveURL(post)
      expect((await page.locator('#contenido').boundingBox())!.x).toBeCloseTo(228, 0)
      await expect(behind).toHaveCSS('visibility', 'visible')
      expect(await behind.evaluate(node => node.scrollTop)).toBe(before)
      await checkImages()
      if (cancel) {
        await finger(page, 'touchcancel', 236)
        await expect(behind).toHaveCSS('visibility', 'hidden')
        expect(await page.evaluate(() => scrollY)).toBe(scroll)
        expect((await page.locator('#contenido').boundingBox())!.x).toBe(0)
      } else {
        expect(await finger(page, 'touchend', 236)).toBe(true)
      }
    }
    await expect(page).toHaveURL('/actividad')
    await expect(behind).toHaveCount(0)
    await expect(page.locator('[data-page-layer]')).toHaveCount(0)
    expect(await page.evaluate(() => scrollY)).toBe(before)
    await checkImages()

    // The toolbar and browser Back must preserve the same elements too.
    for (const browserBack of [false, true]) {
      await open.evaluate(link => (link as HTMLElement).click())
      await expect(page.locator('#contenido [data-back-button]')).toBeVisible()
      await page.evaluate(y => scrollTo(0, y), scroll)
      if (browserBack) await page.goBack()
      else await page.locator('#contenido [data-back-button]').first().click()
      await expect(page).toHaveURL('/actividad')
      await expect(page.locator('[data-page-layer]')).toHaveCount(0)
      await checkImages()
    }
  })
}

test('el desplazamiento del post no recicla las filas visibles de una actividad larga', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const event = tables.activity_feed![0]!
  tables.activity_feed = Array.from({ length: 60 }, (_, i) => ({
    ...event, id: randomUUID(), post_id: randomUUID(), review_id: null,
    // Activity groups repeated updates to the same game within a day.
    created_at: new Date(Date.now() - i * 2 * 86400000).toISOString(),
  }))
  await page.goto('/actividad')
  await expect(page.getByRole('article').first()).toBeVisible()
  await expect.poll(async () => {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('[data-index]').count()
  }).toBeGreaterThan(0)
  await page.evaluate(() => scrollTo(0, 4800))
  const row = page.locator('[data-index]').filter({ has: page.locator('article') })
  await expect.poll(() => row.first().getAttribute('data-index').then(Number)).toBeGreaterThan(0)
  // The virtualizer can advance the first index before measuring the new
  // rows. Pick the actual visible link, not an index it can recycle.
  const original = (await page.waitForFunction(() => {
    for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-index] article a[aria-label="Abrir publicación"]')) {
      const box = link.closest('[data-index]')!.getBoundingClientRect()
      if (box.height && box.top >= 0 && box.top < innerHeight) return link
    }
    return null
  })).asElement()!
  const y = await page.evaluate(() => scrollY)
  const top = (await original.boundingBox())!.y
  await original.evaluate(node => (node as HTMLAnchorElement).click())
  await expect(page.locator('#contenido [data-back-button]')).toBeVisible()
  await expect(page.locator('[data-page-layer]')).toHaveCount(0)
  await finger(page, 'touchstart', 35)
  await finger(page, 'touchmove', 190)
  const behind = page.locator('[data-feed-behind]')
  await expect(behind).toHaveCSS('visibility', 'visible')
  expect(await behind.evaluate(node => node.scrollTop)).toBe(y)
  expect((await original.boundingBox())!.y).toBeCloseTo(top, 0)
  await finger(page, 'touchend', 190)
  await expect(page).toHaveURL('/actividad')
  await expect(behind).toHaveCount(0)
  expect(await page.evaluate(() => scrollY)).toBe(y)
  expect((await original.boundingBox())!.y).toBeCloseTo(top, 0)
})
