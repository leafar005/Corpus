import { randomUUID } from 'node:crypto'
import { expect, test } from './browser'
import { first, second } from '../fixtures/supabase'
import { current, now, review, socialFixture } from '../fixtures/social'

const cover = 'https://images.igdb.com/igdb/image/upload/t_cover_big/co41.jpg'
const avatar = 'avatars/' + second + '/avatar.png'

test('en móvil el nivel sigue siendo pulsable y las historias quedan junto a la actividad', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  tables.users![1]!.display_name = 'UnNombreMuyLargoParaLaHistoria'
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/perfil')
  const level = page.getByRole('link', { name: /Nivel .* XP/ }).first()
  const bar = page.locator('[data-profile-bar]')
  await expect(bar.getByText('Perfil', { exact: true })).toHaveCount(0)
  await expect(page.locator('[data-profile-avatar] [aria-label="En línea"]')).toBeVisible()
  await level.click({ trial: true })
  const progress = (await level.boundingBox())!
  const tabs = (await bar.getByRole('navigation').boundingBox())!
  expect(tabs.y - progress.y - progress.height).toBeGreaterThanOrEqual(0)
  expect(tabs.y - progress.y - progress.height).toBeLessThan(26)

  await page.goto('/actividad')
  const story = page.getByRole('button', { name: /Historia de UnNombre/ })
  await expect(story).toBeVisible()
  const last = (await story.boundingBox())!
  expect(last.height).toBeLessThan(110)
  const heading = (await page.getByRole('heading', { name: 'Última actividad' }).boundingBox())!
  expect(heading.y - last.y - last.height).toBeLessThan(21)
})

test('la bandeja separa los avisos antes y después de virtualizar la lista', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const notice = tables.notifications![0]!
  await page.emulateMedia({ colorScheme: 'dark' })
  tables.notifications = Array.from({ length: 48 }, () => ({
    ...notice, id: randomUUID(), read_at: now, metadata: { game_title: 'Horizonte II', game_cover_url: cover },
  }))
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/actividad/notificaciones')
  const items = page.locator('article[data-kind]')
  for (const more of [false, true]) {
    if (more) {
      await expect.poll(async () => {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
        return page.locator('[data-index] article[data-kind]').count()
      }).toBeGreaterThan(0)
    }
    await expect(items.nth(1)).toBeVisible()
    await expect.poll(async () => items.evaluateAll(nodes => {
      const [a, b] = nodes.map(node => node.getBoundingClientRect())
      return b!.top - a!.bottom
    })).toBeGreaterThan(10)
  }
})

test('reseñas y respuestas conservan autor, fecha y presencia en pantallas estrechas', async ({ context, page }) => {
  const { tables } = await socialFixture(context, second)
  tables.games![0]!.cover_url = cover
  tables.users![0]!.display_name = 'NombreExtremadamenteLargoSinEspacios'
  tables.users![1]!.username = 'luis_jugador_02'
  let parent = ''
  tables.review_comments = [first, second, first, second].map((user_id, index) => {
    const row = {
      id: randomUUID(), user_id, post_id: current, review_id: review, parent_comment_id: parent || null,
      content: 'Partida compartida ' + index, created_at: now,
    }
    parent = row.id
    return row
  })
  await page.emulateMedia({ colorScheme: 'dark' })
  for (const path of ['resena/' + review, 'post/' + current]) {
    await page.goto('/actividad/' + path)
    const headers = page.locator('[data-review-author]')
    await expect(headers).toHaveCount(5)
    await expect(headers.nth(2).getByText('Autor', { exact: true })).toBeVisible()
    await expect(headers.nth(1).locator('[aria-label="En línea"]')).toHaveCount(0)
    await expect(headers.first().getByRole('img', { name: 'En línea' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    for (const width of [320, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      expect(await headers.evaluateAll(nodes => nodes.every(node => {
        const name = node.querySelector('a')!.getBoundingClientRect()
        const time = node.querySelector('time')!.getBoundingClientRect()
        return name.right <= time.left && time.top >= name.top && time.bottom <= name.bottom + 2
          && node.scrollWidth <= node.clientWidth && document.documentElement.scrollWidth <= innerWidth
      })), path + ' · ' + width).toBe(true)
      const badge = headers.first().locator('[aria-label="En línea"]')
      const frame = (await badge.locator('..').boundingBox())!
      const dot = (await badge.boundingBox())!
      expect(dot.x + dot.width).toBeCloseTo(frame.x + frame.width, 0)
      expect(dot.y + dot.height).toBeCloseTo(frame.y + frame.height, 0)
    }
  }
})

test('actividad empieza a descargar la portada y el avatar antes de recibir las reacciones', async ({ context, page }) => {
  const { tables } = await socialFixture(context, second)
  tables.games![0]!.cover_url = cover
  tables.users![1]!.avatar_url = 'https://supabase.corpus.test/storage/v1/object/public/' + avatar
  tables.review_comments![0]!.post_id = current
  let release!: () => void
  const ready = new Promise<void>(resolve => { release = resolve })
  await context.route('**/rpc/get_post_stats', async route => {
    await ready
    await route.fallback()
  })
  const photos: string[] = []
  page.on('request', request => {
    if (request.method() === 'GET' && request.url().includes(avatar)) photos.push(request.url())
  })
  const poster = page.waitForRequest(cover, { timeout: 8000 })
  try {
    await page.goto('/actividad/post/' + current)
    await poster
    await expect.poll(() => photos.length).toBe(1)
  } finally {
    release()
  }
  const avatars = page.locator('[data-review-author] img[src^="blob:"]')
  await expect(avatars).toHaveCount(2)
  expect(await avatars.nth(1).getAttribute('src')).toBe(await avatars.first().getAttribute('src'))
  expect(photos).toHaveLength(1)
  expect(photos[0]).not.toContain('/public/')
})

test('la bandeja pospone fotos lejanas hasta acercarse a ellas', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const base = 'https://supabase.corpus.test/storage/v1/object/public/avatars/'
  const notice = tables.notifications![0]!
  tables.notifications = Array.from({ length: 28 }, (_, i) => {
    const id = randomUUID()
    tables.users!.push({ id, username: 'amigo' + i, avatar_url: base + id + '/foto-' + i + '.png' })
    return { ...notice, id: randomUUID(), actor_id: id, read_at: now, created_at: new Date(Date.now() - i * 10000).toISOString() }
  })
  const photos: string[] = []
  page.on('request', request => {
    if (request.method() === 'GET' && request.url().includes('/avatars/')) photos.push(request.url())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/actividad/notificaciones')
  const avatars = page.locator('article[data-kind] img:not([data-art])')
  await expect(avatars.first()).toHaveAttribute('src', /^blob:/)
  await expect(avatars).toHaveCount(28)
  expect(photos.some(url => url.includes('/foto-27.png'))).toBe(false)
  await avatars.last().scrollIntoViewIfNeeded()
  await expect(avatars.last()).toHaveAttribute('src', /^blob:/)
  expect(photos.some(url => url.includes('/foto-27.png'))).toBe(true)
})

test('los posts en actividad encuadran avatar, carátula y fotos y aprovechan el espacio en móvil', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const thumbCover = 'https://images.igdb.com/igdb/image/upload/t_thumb/co41.jpg'
  tables.games![0]!.cover_url = thumbCover
  tables.games![1]!.cover_url = cover
  tables.users![1]!.avatar_url = 'https://supabase.corpus.test/storage/v1/object/public/' + avatar
  tables.reviews![0]!.game_id = 43
  tables.reviews![0]!.image_urls = [cover]
  tables.activity_feed = [
    {
      id: randomUUID(),
      user_id: second,
      game_id: 41,
      post_id: randomUUID(),
      review_id: null,
      action_type: 'status_change',
      metadata: { status: 'playing' },
      created_at: now,
    },
    {
      id: randomUUID(),
      user_id: second,
      game_id: 43,
      post_id: current,
      review_id: review,
      action_type: 'status_change',
      metadata: { status: 'beaten' },
      created_at: now,
    },
  ]
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/actividad')
  const cards = page.locator('article[data-detail="false"]')
  await expect(cards).toHaveCount(2)

  const statusCard = cards.filter({ hasText: 'Horizonte II' })
  const header = statusCard.locator('header')
  const headerAvatar = header.locator('a[aria-label^="Perfil de "]')
  const cardCover = statusCard.locator('a[aria-label^="Abrir ficha de "] img')
  await expect(cardCover).toHaveAttribute('src', /\/t_cover_big\/co41\.jpg$/)

  const [cardBox, headerBox, avatarBox, coverBox] = await Promise.all([
    statusCard.boundingBox(),
    header.boundingBox(),
    headerAvatar.boundingBox(),
    cardCover.boundingBox(),
  ])
  expect(avatarBox!.y).toBeGreaterThanOrEqual(cardBox!.y + 8)
  expect(Math.abs((avatarBox!.y + avatarBox!.height / 2) - (headerBox!.y + headerBox!.height / 2))).toBeLessThanOrEqual(4)
  await expect(cardCover).toHaveCSS('object-position', '50% 50%')
  expect(coverBox!.height / coverBox!.width).toBeGreaterThan(1.38)
  expect(await statusCard.locator('a[aria-label^="Abrir ficha de "]').locator('..').evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px')
  const statusBadge = statusCard.locator('strong[data-state="playing"]')
  await expect(statusBadge).toBeVisible()
  await expect(statusBadge).toHaveCSS('border-top-width', '0px')
  await expect(statusBadge).toHaveCSS('box-shadow', 'none')

  const photoCard = cards.filter({ hasText: 'Final Fantasy VII' })
  const reviewBadge = photoCard.locator('strong[data-state="beaten"]')
  await expect(reviewBadge).toBeVisible()
  await expect(reviewBadge).toHaveCSS('border-top-width', '0px')
  await expect(reviewBadge).toHaveCSS('box-shadow', 'none')
  const photo = photoCard.getByAltText('Foto de la reseña')
  await expect(photo).toBeVisible()
  const [photoCardBox, photoBox] = await Promise.all([photoCard.boundingBox(), photo.boundingBox()])
  expect(photoBox!.width).toBeGreaterThan(photoCardBox!.width * 0.75)
  expect(Math.abs((photoBox!.x + photoBox!.width / 2) - (photoCardBox!.x + photoCardBox!.width / 2))).toBeLessThanOrEqual(4)

  await page.goto('/actividad/post/' + current)
  const detailBadge = page.locator('strong[data-state="beaten"]')
  await expect(detailBadge).toBeVisible()
  await expect(detailBadge).toHaveCSS('border-top-width', '0px')
})
