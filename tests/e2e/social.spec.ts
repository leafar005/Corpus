import { randomUUID } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { test, expect } from './browser'
import { first, second } from '../fixtures/supabase'
import {
  socialFixture,
  socialState,
  historical,
  current,
  review,
  comment,
  now,
  earlier,
} from '../fixtures/social'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function accessible(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map(
      (v) => v.id,
    ),
  ).toEqual([])
}
test('actividad, historias agrupadas, co-op y lectura al volver a primer plano', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  await page.goto('/actividad')
  await expect(page.getByText('Partida en equipo')).toBeVisible()
  await expect(page.getByText(/En compañía de/)).toHaveCount(1)
  await expect(page.getByText('Jugando · 2 juegos')).toBeVisible()
  await expect.poll(() => state.unread).toBe(0)
  await button(page, 'Historia de Luis sin ver').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Jugando · 2 juegos')).toBeVisible()
  await expect.poll(() => state.tables.story_views!.length).toBe(2)
  await button(page, 'Siguiente').click()
  await expect(dialog.getByText('Partida en equipo')).toBeVisible()
  await expect.poll(() => state.tables.story_views!.length).toBe(3)
  await button(page, 'Terminar').click()
  await expect(button(page, 'Historia de Luis vista')).toBeVisible()
  state.tables.reviews![0]!.comment = 'Actualización recibida'
  state.emit('reviews', 'UPDATE', state.tables.reviews![0]!)
  await expect(page.getByText('Actualización recibida')).toBeVisible()
  state.tables.reviews![0]!.comment = 'Reconexión sin duplicados'
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByText('Reconexión sin duplicados')).toBeVisible()
  expect(state.connections.get(first)!.socialJoins).toBe(1)
  await page.setViewportSize({ width: 320, height: 780 })
  await accessible(page)
})
test('un aviso conserva post y comentario históricos, incluso si la reseña ha cambiado', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  await page.goto('/actividad/notificaciones')
  await button(page, 'Abrir').click()
  await expect(page).toHaveURL('/actividad/post/' + historical + '?comentario=' + comment)
  await expect(page.locator('#comment-' + comment)).toBeFocused()
  await expect(page.locator('#comment-' + comment).getByText('Autor', { exact: true })).toBeVisible()
  await expect(page.getByText('Partida en equipo')).toHaveCount(0)
  await expect(button(page, 'Borrar comentario')).toHaveCount(0)
  expect(state.tables.notifications![0]!.read_at).toBeTruthy()
  await button(page, 'Me gusta · 0').click()
  await expect(button(page, 'Me gusta · 1')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Responder').click()
  await page.getByLabel('Comentario', { exact: true }).fill('¡Qué partida!')
  await button(page, 'Citar juego').click()
  await page.getByLabel('Nombre del juego').fill('Horizonte')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Horizonte II/ })
    .first()
    .click()
  await page.getByLabel('Adjuntar foto').setInputFiles('public/icons/Icon-192.png')
  state.rejectNext = true
  await button(page, 'Publicar').click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(state.objects.size).toBe(0)
  await button(page, 'Publicar').click()
  await expect(page.getByText('@luis ¡Qué partida!')).toBeVisible()
  await expect(page.getByText('En respuesta a @luis', { exact: true })).toBeVisible()
  await expect(page.getByText('Autor', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('link', { name: /Juego citado/ })).toHaveAttribute('href', '/actividad/41')
  await expect(page.getByAltText('Foto del comentario')).toBeVisible()
  expect(state.tables.review_comments![1]).toMatchObject({
    post_id: historical,
    parent_comment_id: comment,
    user_id: first,
  })
  await page.goto('/actividad/resena/' + review)
  await expect(page.getByText('Partida en equipo')).toBeVisible()
  await expect(button(page, 'Me gusta · 0')).toBeVisible()
  await expect(page.getByText('Hilo del grupo')).toHaveCount(0)
  await page.getByLabel('Comentario', { exact: true }).fill('Hilo nuevo')
  await button(page, 'Publicar').click()
  await expect(page.getByText('Hilo nuevo')).toBeVisible()
  expect(state.tables.review_comments![2]!.post_id).toBe(current)
  await page.goto('/actividad/post/' + historical)
  await expect(page.getByText('Hilo nuevo')).toHaveCount(0)
  const rootComment = page.locator('#comment-' + comment)
  const replyComment = page.locator('article[data-reply="true"]').first()
  const rootBg = await rootComment.evaluate((el) => getComputedStyle(el).backgroundColor)
  const replyBg = await replyComment.evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(replyBg).toBe(rootBg)
  const rootBox = (await rootComment.boundingBox())!
  const replyBox = (await replyComment.boundingBox())!
  expect(replyBox.x - rootBox.x).toBeGreaterThanOrEqual(20)
  const rootHeader = rootComment.locator('header')
  const authorLinkBox = (await rootHeader.locator('a').first().boundingBox())!
  const autorBox = (await rootHeader.getByText('Autor', { exact: true }).boundingBox())!
  const timeBox = (await rootHeader.locator('time').boundingBox())!
  expect(autorBox.x).toBeGreaterThanOrEqual(authorLinkBox.x + authorLinkBox.width - 2)
  expect(autorBox.x + autorBox.width).toBeLessThanOrEqual(timeBox.x + 2)
  await expect(rootHeader.locator('time')).toHaveText(/^(ahora|hace \d+ )/)
  const replyBtn = replyComment.getByRole('button', { name: 'Responder', exact: true })
  const replyBtnBox = (await replyBtn.boundingBox())!
  expect(replyBtnBox.x).toBeGreaterThan(replyBox.x + replyBox.width * 0.6)
  expect(Math.abs(replyBtnBox.y - (await replyComment.locator('header').boundingBox())!.y)).toBeLessThan(16)
  await button(page, 'Me gusta · 1').click()
  await expect(button(page, 'Me gusta · 0')).toBeVisible()
  await button(page, 'Borrar comentario').click()
  await button(page, 'Borrar').click()
  await expect(page.getByText('@luis ¡Qué partida!')).toHaveCount(0)
  expect(state.objects.size).toBe(0)
  expect(state.calls).not.toContain('ensure_review_post')
  expect(state.problems).toEqual([])
})
test('dos cuentas reciben, rechazan, cancelan y aceptan solicitudes en vivo', async ({
  page,
  context,
  browser,
}) => {
  const state = socialState()
  state.tables.friendships = []
  state.tables.v_friend_pairs = []
  await socialFixture(context, first, state)
  const other = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', serviceWorkers: 'block' })
  try {
    await other.route(/^https?:\/\/(?!127\.0\.0\.1:4173\/)/, (route) => route.abort())
    await other.routeWebSocket(/^wss?:\/\//, (socket) => socket.close())
    await socialFixture(other, second, state)
    const friend = await other.newPage()
    await Promise.all([page.goto('/actividad/amigos'), friend.goto('/actividad/amigos?ver=recibidas')])
    await page.getByLabel('Buscar usuario').fill('luis')
    await button(page, 'Enviar solicitud').click()
    await expect(button(friend, 'Aceptar')).toBeVisible()
    await button(friend, 'Rechazar').click()
    await button(page, 'Enviar solicitud').click()
    await expect(button(friend, 'Aceptar')).toBeVisible()
    await page.getByRole('link', { name: /Enviadas/ }).click()
    await button(page, 'Cancelar solicitud').click()
    await expect(button(friend, 'Aceptar')).toHaveCount(0)
    await page.goto('/actividad/' + second)
    await button(page, 'Enviar solicitud').click()
    await button(friend, 'Aceptar').click()
    await expect(button(page, 'Eliminar amistad')).toBeVisible()
    await page.getByRole('link', { name: 'Amigos', exact: true }).click()
    await expect(page.getByRole('list').getByRole('link', { name: 'Ana' })).toBeVisible()
    await button(page, 'Eliminar amistad').click()
    await button(page, 'Eliminar').click()
    await expect(button(page, 'Enviar solicitud')).toBeVisible()
    await friend.getByRole('link', { name: 'Mis amigos' }).click()
    await expect(friend.getByText(/Busca a alguien/)).toBeVisible()
    expect(state.tables.friendships).toHaveLength(0)
  } finally {
    await other.close()
  }
})
test('paginación estable de avisos y preferencias de la cuenta', async ({ page, context }) => {
  const state = await socialFixture(context)
  const base = state.tables.notifications![0]!
  for (let i = 0; i < 30; i++)
    state.tables.notifications!.push({
      ...base,
      id: randomUUID(),
      metadata: { comment_snippet: 'Otro aviso ' + i },
    })
  await page.goto('/actividad/notificaciones')
  await expect(page.getByText('Nueva', { exact: true })).toHaveCount(30)
  expect(state.tables.notifications!.every((item) => !!item.read_at)).toBe(true)
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.getByText('Nueva', { exact: true }).count()
  }).toBe(31)
  await page.reload()
  await expect(button(page, 'Abrir').first()).toBeVisible()
  await expect(page.getByText('Nueva', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Sin leer')).toHaveCount(0)
  await page.getByRole('link', { name: 'Preferencias de avisos' }).click()
  await expect(page.getByRole('checkbox')).toHaveCount(7)
  await page.getByLabel('Nuevos bundles').uncheck()
  await button(page, 'Guardar preferencias').click()
  await expect(page.getByRole('status')).toContainText('guardadas')
  await page.reload()
  await expect(page.getByLabel('Nuevos bundles')).not.toBeChecked()
  await button(page, 'Probar aviso interno').click()
  await expect(page.getByRole('status')).toContainText('Aviso de prueba')
  await accessible(page)
})
test('el cursor usa filas originales y recompone grupos en el límite de página', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  for (let i = 0; i < 28; i++)
    state.tables.activity_feed!.push({
      id: randomUUID(),
      user_id: second,
      game_id: 100 + i,
      post_id: randomUUID(),
      created_at: now,
      action_type: 'status_change',
      metadata: { status: 'playing' },
    })
  await page.goto('/actividad')
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.getByText('Jugando · 2 juegos').count()
  }).toBe(1)
  await expect(button(page, 'Mostrar más actividad')).toHaveCount(0)
  expect(state.tables.activity_feed![1]!.created_at).toBe(earlier)
})
test('reseña sin publicación se resuelve en lectura y se crea solo al interactuar', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  const id = randomUUID()
  state.tables.reviews!.push({ ...state.tables.reviews![0], id })
  await page.goto('/perfil/resena/' + id)
  await expect(button(page, 'Me gusta · 0')).toBeVisible()
  expect(state.calls).not.toContain('ensure_review_post')
  await button(page, 'Me gusta · 0').click()
  await expect(button(page, 'Me gusta · 1')).toBeVisible()
  expect(state.calls.filter((c) => c === 'ensure_review_post')).toHaveLength(1)
})
test('un nuevo aviso llega con la bandeja abierta y destaca el comentario en un hilo largo', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  state.tables.notifications = []
  for (let i = 0; i < 515; i++)
    state.tables.review_comments!.push({
      id: randomUUID(),
      user_id: second,
      post_id: historical,
      content: 'Mensaje ' + i,
      created_at: '2025-01-01T12:00:00Z',
    })
  await page.goto('/actividad/notificaciones')
  await expect(page.getByText('No hay notificaciones.')).toBeVisible()
  await expect.poll(() => state.connections.get(first)!.listeners.size).toBe(1)
  const item = {
    id: randomUUID(),
    actor_id: second,
    recipient_id: first,
    type: 'comment',
    comment_id: comment,
    review_id: review,
    post_id: historical,
    created_at: now,
  }
  state.tables.notifications.push(item)
  state.emit('notifications', 'INSERT', item)
  await expect(page.getByText('Sin leer')).toBeVisible()
  await button(page, 'Abrir').click()
  const target = page.locator('#comment-' + comment)
  await expect(target).toBeFocused()
  await expect(target).toBeInViewport()
  await expect(page.getByRole('heading', { name: 'Comentarios · 516' })).toBeVisible()
  expect(await page.getByRole('article').count()).toBeLessThan(40)
  await expect(target.getByText('Hilo del grupo')).toBeVisible()
})
test('listas largas de actividad y avisos mantienen un número acotado de elementos', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  for (let i = 0; i < 90; i++) {
    state.tables.activity_feed!.push({
      id: randomUUID(),
      user_id: second,
      game_id: 100 + i,
      post_id: randomUUID(),
      created_at: now,
      action_type: 'status_change',
      metadata: { status: 'playing' },
    })
    state.tables.notifications!.push({
      ...state.tables.notifications![0],
      id: randomUUID(),
      created_at: earlier,
    })
  }
  await page.goto('/actividad')
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('[data-index]').count()
  }).toBeGreaterThan(0)
  expect(await page.getByRole('article').count()).toBeLessThan(35)
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.getByText('Jugando · 2 juegos').count()
  }).toBe(1)
  await expect(button(page, 'Mostrar más actividad')).toHaveCount(0)
  await page.goto('/actividad/notificaciones')
  await expect.poll(async () => {
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    return page.locator('[data-index]').count()
  }).toBeGreaterThan(0)
  expect(await page.getByRole('article').count()).toBeLessThan(35)
})
test('un empate de fecha entre estados no permite reaccionar sobre el hilo equivocado', async ({
  page,
  context,
}) => {
  const state = await socialFixture(context)
  state.tables.feed_posts![0]!.status = 'playing'
  await page.goto('/actividad/resena/' + review)
  await expect(page.getByText(/No se puede identificar el hilo/)).toBeVisible()
  await expect(page.getByLabel('Comentario', { exact: true })).toHaveCount(0)
  expect(state.calls).not.toContain('ensure_review_post')
  await page.goto('/actividad/post/' + historical)
  await expect(page.getByText('Hilo del grupo')).toBeVisible()
})

test('los enlaces internos de amigos y avisos conservan la pestaña de origen', async ({ context, page }) => {
  await socialFixture(context)
  await page.goto('/perfil/amigos')
  await expect(page.getByRole('heading', { name: 'Amigos' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Luis/ })).toHaveAttribute('href', '/perfil/' + second)
  await page.goto('/buscar/notificaciones')
  await button(page, 'Abrir').click()
  await expect(page).toHaveURL('/buscar/post/' + historical + '?comentario=' + comment)
  await expect(page.locator('#comment-' + comment)).toBeFocused()
  await expect(page.getByRole('link', { name: 'Explorar', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('una actividad sin juego admite un perfil incompleto', async ({ context, page }) => {
  const state = await socialFixture(context)
  state.tables.activity_feed = [
    {
      id: randomUUID(),
      user_id: randomUUID(),
      game_id: null,
      post_id: randomUUID(),
      created_at: now,
      action_type: 'achievement',
      metadata: { achievement_name: 'Nuevo comienzo' },
    },
  ]
  await page.goto('/actividad')
  await expect(page.getByText('Logro desbloqueado')).toBeVisible()
  await expect(page.getByText('Nuevo comienzo')).toBeVisible()
  await expect(page.getByText('Perfil no disponible')).toBeVisible()
  expect(state.calls).not.toContain('user_games')
})
test('pulsar el texto abre el post y la portada y el título conservan la ficha', async ({
  page,
  context,
}) => {
  const state = socialState()
  state.tables.games![0]!.cover_url = 'https://images.igdb.com/game.jpg'
  Object.assign(state.tables.reviews![0]!, { rating_gameplay: 9, rating: 7 })
  await socialFixture(context, first, state)
  await page.goto('/actividad')
  const body = page.getByText('Partida en equipo', { exact: true })
  const post = page.getByRole('article').filter({ has: body }).last()
  await expect(post.getByRole('link', { name: 'Horizonte II', exact: true })).toHaveAttribute(
    'href',
    '/actividad/41',
  )
  await expect(post.getByRole('link', { name: 'Abrir ficha de Horizonte II' })).toHaveAttribute(
    'href',
    '/actividad/41',
  )
  await body.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const rect = (await body.boundingBox())!
  await page.mouse.click(rect.x + 15, rect.y + rect.height / 2)
  await expect(page).toHaveURL('/actividad/post/' + current)
  await expect(page.getByRole('meter', { name: 'Jugabilidad' })).toHaveAttribute('value', '9')
  await expect(page.getByLabel('Comentario', { exact: true })).toBeVisible()
})
