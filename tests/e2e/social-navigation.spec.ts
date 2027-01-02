import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { expect, test } from './browser'
import { earlier, historical, now, socialFixture, third } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test('sin historias recientes se abre el perfil y el avatar queda sin aro', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const old = new Date(Date.now() - 8 * 86400000).toISOString()
  tables.activity_feed!.forEach((row) => { row.created_at = old })
  await page.goto('/actividad')
  const profile = page.getByRole('link', { name: 'Ver perfil de Luis', exact: true })
  await expect(profile).toHaveAttribute('href', '/actividad/' + second)
  await expect(profile.locator('[data-new]')).toHaveCount(0)
  await expect(profile.locator('[data-story-avatar]')).toHaveCSS('outline-style', 'none')
  await profile.click()
  await expect(page).toHaveURL('/actividad/' + second)
  await expect(page.getByRole('heading', { name: 'Luis', exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const avatar = page.locator('header[data-top-art] [data-profile-avatar]')
  await expect(avatar).toHaveCSS('border-top-style', 'none')
  await expect(page.getByRole('button', { name: 'Historia de Luis' })).toHaveCount(0)
  await page.goto('/actividad/amigos')
  await expect(page.getByRole('link', { name: /Luis/ }).first()).toHaveAttribute('href', '/actividad/' + second)
  await expect(page.getByRole('button', { name: 'Historia de Luis' })).toHaveCount(0)
})

test('el aro visto caduca al cumplirse siete días aunque la pestaña siga abierta', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const clock = new Date()
  await page.clock.install({ time: clock })
  const last = tables.activity_feed![0]!
  last.created_at = new Date(clock.getTime() - 7 * 86400000 + 60000).toISOString()
  tables.activity_feed = [last]
  tables.story_views!.push({ user_id: first, activity_id: last.id })
  await page.goto('/actividad')
  const seen = page.getByRole('button', { name: 'Historia de Luis vista' })
  await expect(seen.locator('[data-new="false"]')).toBeVisible()
  await page.clock.fastForward(61000)
  await expect(seen).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Ver perfil de Luis' })).toBeVisible()
})

test('las historias de otro amigo siguen visibles si uno llena la primera página', async ({ page, context }) => {
  const { tables } = await socialFixture(context)
  tables.v_friend_pairs!.push({ user_id: first, friend_id: third })
  const recent = tables.activity_feed![0]!
  for (let i = 0; i < 50; i++) {
    tables.activity_feed!.push({ ...recent, id: randomUUID() })
  }
  tables.activity_feed!.push({
    ...recent, id: randomUUID(), user_id: third, created_at: earlier, post_id: randomUUID(), review_id: null,
  })
  await page.goto('/actividad')
  const story = page.getByRole('button', { name: 'Historia de Mar sin ver' })
  await expect(story.locator('[data-new="true"]')).toBeVisible()
  await story.click()
  await expect(page.getByRole('dialog').getByRole('link', { name: /Mar/ })).toBeVisible()
})

test('una publicación grande muestra ocho juegos en portada y todos en detalle', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  const grouped = tables.activity_feed!.find((item) => item.post_id === historical && !item.review_id)!
  for (let id = 100; id < 110; id++) {
    tables.games!.push({ igdb_id: id, title: 'En lote ' + id })
    tables.activity_feed!.push({ ...grouped, id: randomUUID(), game_id: id })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/actividad')
  const article = page.getByRole('article').filter({ hasText: '12 juegos' })
  const games = 'a[href^="/actividad/"]:not([href*="/post/"])'
  await expect(article.locator(games).filter({ hasText: /En lote|Final Fantasy VII|Horizonte II/ })).toHaveCount(8)
  await page.getByRole('button', { name: 'Historia de Luis sin ver' }).click()
  const story = page.getByRole('dialog')
  await expect(story.getByRole('link', { name: /Abrir ficha de/ })).toHaveCount(8)
  await story.getByRole('button', { name: 'Cerrar' }).click()
  await article.getByRole('link', { name: 'Ver los 12 juegos' }).click()
  await expect(page).toHaveURL('/actividad/post/' + historical)
  await expect(page.getByRole('link', { name: /^En lote / })).toHaveCount(10)
})

async function swipe(page: Page, back: boolean) {
  const side = page.getByRole('dialog').getByRole('button', { name: back ? 'Anterior' : 'Siguiente' })
  const bounds = (await side.boundingBox())!
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + (back ? 100 : -100), y, { steps: 4 })
  await page.mouse.up()
}

test('deslizar con un solo amigo reinicia hacia la derecha y cierra hacia la izquierda', async ({ context, page }) => {
  await socialFixture(context)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/actividad')
  await page.getByRole('button', { name: 'Historia de Luis sin ver' }).click()
  const viewer = page.getByRole('dialog')
  await viewer.getByRole('button', { name: 'Siguiente' }).click()
  const last = viewer.getByRole('img', { name: 'Historia 2 de 2' })
  await expect(last).toBeVisible()
  await swipe(page, true)
  await expect(last).toBeVisible()
  await viewer.getByRole('button', { name: 'Anterior' }).click()
  await expect(viewer.getByRole('img', { name: 'Historia 1 de 2' })).toBeVisible()
  await swipe(page, false)
  await expect(viewer).toBeHidden()
})

test('deslizar cambia de amigo y entra por su primera historia pendiente', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  tables.v_friend_pairs!.push({ user_id: first, friend_id: third })
  const seen = randomUUID()
  tables.story_views!.push({ user_id: first, activity_id: seen })
  for (const [id, game_id, created_at] of [[seen, 43, earlier], [randomUUID(), 41, now]] as const) {
    tables.activity_feed!.push({
      id, user_id: third, game_id, created_at, post_id: randomUUID(), review_id: null,
      action_type: 'status_change', metadata: { status: 'playing' },
    })
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/actividad')
  await page.getByRole('button', { name: 'Historia de Luis sin ver' }).click()
  const viewer = page.getByRole('dialog')
  const progress = viewer.getByRole('img', { name: 'Historia 2 de 2' })
  const author = (name: string) => viewer.getByRole('link', { name: new RegExp(name) })
  await expect(author('Luis')).toBeVisible()
  await expect(viewer.getByRole('img', { name: 'Historia 1 de 2' })).toBeVisible()
  await swipe(page, false)
  await expect(author('Mar')).toBeVisible()
  await expect(progress).toBeVisible()
  await swipe(page, true)
  await expect(author('Luis')).toBeVisible()
  await expect(progress).toBeVisible()
  await expect(viewer.getByText('Partida en equipo')).toBeVisible()
})

test('el marcado automático de avisos termina antes de pedir la página siguiente', async ({ context, page }) => {
  const { tables } = await socialFixture(context)
  for (let i = 0; i < 50; i++) {
    tables.notifications!.push({ ...tables.notifications![0], id: randomUUID(), created_at: earlier })
  }
  let release!: () => void
  const pending = new Promise<void>((resolve) => { release = resolve })
  await context.route('**/rest/v1/rpc/mark_all_notifications_read', async (route) => {
    await pending
    await route.fallback()
  })
  try {
    const marking = page.waitForRequest('**/rest/v1/rpc/mark_all_notifications_read')
    await page.goto('/actividad/notificaciones')
    await marking
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    await expect(page.locator('[data-index]')).toHaveCount(0)
  } finally {
    release()
  }
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('[data-index]').count()
  }).toBeGreaterThan(0)
  await expect(page.getByRole('button', { name: 'Mostrar más avisos' })).toHaveCount(0)
  await expect(page.getByText('Nueva', { exact: true }).first()).toBeVisible()
})
