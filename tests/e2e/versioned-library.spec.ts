import { randomUUID } from 'node:crypto'
import { expect, test } from './browser'
import { libraryFixture } from '../fixtures/library'
import { historical, socialFixture } from '../fixtures/social'
import { first, second } from '../fixtures/supabase'

test('cambiar solo la fecha conserva los campos ocultos de Wishlist y Por jugar', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  for (const [status, game_id] of [['wishlist', 41], ['to_play', 43]] as const) {
    const saved = {
      status, game_id, id: randomUUID(), user_id: first, comment: 'Mantener', rating: 6,
      play_time_hours: 3, platform: 'PC', completion_type: 'story', rating_gameplay: 8,
      partner_ids: [second], progress_percent: 67, image_urls: ['https://images.igdb.com/old.png'],
    }
    tables.reviews!.push({ ...saved, created_at: '2021-01-03T12:00:00Z' })
    await page.goto('/mis-juegos/' + game_id + '?editar=actual')
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Fecha de la reseña').fill('2025-03-02')
    const edit = page.waitForRequest('**/rpc/edit_library_review')
    await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
    const { p_changes } = (await edit).postDataJSON()
    expect(Object.keys(p_changes)).toEqual(['created_at'])
    await expect(dialog).toHaveCount(0)
    await page.reload()
    await page.getByRole('button', { name: /Registrar o editar partida/ }).click()
    await expect(dialog.getByLabel('Fecha de la reseña')).toHaveValue('2025-03-02')
    expect(tables.reviews!.find(row => row.id === saved.id)).toMatchObject(saved)
  }
})

test('pasar a Wishlist exige confirmar el descarte de una partida con datos', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const row = { user_id: first, id: randomUUID(), game_id: 43, status: 'playing', comment: 'Original' }
  tables.reviews!.push(row)
  await page.goto('/mis-juegos/43?editar=actual')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'Wishlist' }).check()
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  const confirm = dialog.getByRole('checkbox', { name: /Acepto borrar/ })
  await expect(confirm).toBeVisible()
  expect(row.comment).toBe('Original')
  await confirm.check()
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(dialog).toHaveCount(0)
  expect(row).toMatchObject({ status: 'wishlist', comment: null })
})

test('dos pestañas guardan campos distintos de la colección y conservan el borrador si coinciden', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const group = { id: randomUUID(), user_id: first, name: 'Grupo', description: 'Original', is_ranked: false, sort_order: 0 }
  tables.game_groups!.push(group)
  const secondTab = await context.newPage()
  const open = async () => {
    for (const tab of [page, secondTab]) {
      await tab.goto('/mis-juegos?vista=colecciones')
      await tab.getByRole('button', { name: 'Opciones de ' + group.name }).click()
      await tab.getByRole('button', { name: 'Editar colección' }).click()
    }
  }
  await open()
  await page.getByLabel('Nombre de la colección').fill('Nuevo')
  await secondTab.locator('textarea[name=description]').fill('Segunda')
  for (const tab of [page, secondTab]) {
    await tab.getByRole('button', { name: 'Guardar colección' }).click()
    await expect(tab.getByRole('dialog')).toHaveCount(0)
  }
  expect(group).toMatchObject({ name: 'Nuevo', description: 'Segunda' })
  await open()
  await page.getByLabel('Nombre de la colección').fill('Definitivo')
  const draft = secondTab.getByLabel('Nombre de la colección')
  await draft.fill('Mi borrador')
  await page.getByRole('button', { name: 'Guardar colección' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await secondTab.getByRole('button', { name: 'Guardar colección' }).click()
  await expect(secondTab.getByRole('dialog').getByRole('alert')).toContainText('Otra sesión')
  await expect(draft).toHaveValue('Mi borrador')
  expect(group.name).toBe('Definitivo')
})

test('la mención cuenta antes de subir la foto y cancelar la respuesta conserva el borrador', async ({ context, page }) => {
  const state = await socialFixture(context)
  state.tables.users!.find(u => u.id === second)!.username = 'juego'
  await page.goto('/actividad/post/' + historical)
  const input = page.getByRole('textbox', { name: 'Comentario', exact: true })
  const send = page.getByRole('button', { name: 'Publicar' })
  await input.fill('🎮'.repeat(500))
  await expect(send).toBeEnabled()
  await page.getByRole('button', { name: 'Responder' }).click()
  await page.getByLabel('Adjuntar foto').setInputFiles('public/icons/Icon-192.png')
  await expect(send).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('Sobran 7')
  await page.getByRole('button', { name: 'Cancelar respuesta' }).click()
  await expect(input).toHaveValue('🎮'.repeat(500))
  await expect(send).toBeEnabled()
  await page.getByRole('button', { name: 'Responder' }).click()
  await input.fill('🎮'.repeat(494))
  await expect(send).toBeDisabled()
  await input.press('Enter')
  expect(state.objects.size).toBe(0)
  await input.fill('🎮'.repeat(493))
  await send.click()
  await expect(input).toHaveValue('')
  expect(state.tables.review_comments!.at(-1)?.content).toBe('@juego ' + '🎮'.repeat(493))
  expect(state.objects.size).toBe(1)
})

test('la edición de otra sesión se refleja en Perfil con una sola lectura por ráfaga', async ({ context, page, browser, baseURL }) => {
  const state = await socialFixture(context)
  await page.goto('/perfil/' + second + '?vista=resenas')
  await expect(page.getByText('Partida en equipo', { exact: true })).toBeVisible()
  await expect.poll(() => state.connections.get(first)!.socialJoins).toBe(1)
  const editor = await browser.newContext({ baseURL, serviceWorkers: 'block' })
  try {
    await editor.route(/^https?:\/\//, route =>
      new URL(route.request().url()).origin === baseURL ? route.fallback() : route.abort())
    await socialFixture(editor, second, state)
    const other = await editor.newPage()
    await other.goto('/mis-juegos/41?editar=actual')
    await other.locator('textarea[name=comment]').fill('Editado fuera')
    await other.getByRole('button', { name: 'Guardar reseña' }).click()
    await expect(other.getByRole('dialog')).toHaveCount(0)
    let reads = 0
    page.on('request', request => {
      const url = new URL(request.url())
      if (url.pathname === '/rest/v1/reviews' && url.searchParams.get('user_id') === 'eq.' + second) reads++
    })
    for (let i = 0; i < 3; i++) state.emit('reviews', 'UPDATE', state.tables.reviews![0]!)
    await expect(page.getByText('Editado fuera', { exact: true })).toBeVisible()
    expect(reads).toBe(1)
  } finally {
    await editor.close()
  }
})
