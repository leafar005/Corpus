import { randomUUID } from 'node:crypto'
import { test, expect } from '../e2e/browser'
import { libraryFixture } from '../fixtures/library'
import { socialFixture, current, review } from '../fixtures/social'
import { first, mockSupabase } from '../fixtures/supabase'

test('W01 una respuesta perdida no rompe la imagen del comentario ya guardado', async ({ context, page }) => {
  const state = await socialFixture(context)
  let committed = false
  await page.route('**/rest/v1/review_comments*', async route => {
    if (committed || route.request().method() !== 'POST') return route.fallback()
    const row = route.request().postDataJSON()
    state.tables.review_comments!.push({ id: randomUUID(), created_at: new Date().toISOString(), ...row })
    committed = true
    await route.abort('failed')
  })
  await page.goto('/actividad/resena/' + review)
  await page.getByLabel('Comentario', { exact: true }).fill('QA W01')
  await page.getByLabel('Adjuntar foto').setInputFiles('public/icons/Icon-192.png')
  await page.getByRole('button', { name: 'Publicar' }).click()
  await expect.poll(() => committed).toBe(true)
  await expect(page.getByRole('alert').or(page.getByText('QA W01', { exact: true })).first()).toBeVisible()
  const records = state.tables.review_comments!.filter(r => r.post_id === current && r.content === 'QA W01')
  expect(records).toHaveLength(1)
  const key = new URL(String(records[0]!.image_url)).pathname.split('/public/')[1]
  expect([...state.objects]).toContain(key)
})

test('W02 el usuario puede gestionar un juego importado solo de Steam', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.games!.push({ igdb_id: -42, title: 'Solo en Steam', steam_app_id: 42 })
  tables.user_games!.push({ user_id: first, game_id: -42, status: 'beaten', is_steam_only: true })
  tables.reviews!.push({ id: randomUUID(), user_id: first, game_id: -42, status: 'beaten',
    created_at: new Date().toISOString(), platform: 'Steam' })
  await page.goto('/mis-juegos/-42')
  await expect(page.getByRole('heading', { name: 'Solo en Steam', exact: true })).toBeVisible()
  const open = page.getByRole('button', { name: /Registrar o editar partida/ })
  await open.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Editar reseña' }).click()
  await dialog.locator('textarea[name=comment]').fill('Editado desde Steam')
  await dialog.getByRole('button', { name: 'Guardar reseña' }).click()
  await expect(dialog).toHaveCount(0)
  expect(tables.reviews![0]!.comment).toBe('Editado desde Steam')
  await open.click()
  await dialog.getByRole('button', { name: 'Eliminar reseña' }).click()
  await dialog.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await expect(dialog).toHaveCount(0)
  expect(tables.reviews!.filter(r => r.game_id === -42)).toHaveLength(0)
  expect(tables.user_games!.filter(r => r.game_id === -42)).toHaveLength(0)
})

test('W03 dos pestañas importando el mismo CSV no duplican la reseña', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  await context.route('**/functions/v1/igdb-proxy', route => route.fulfill({ json: [{ id: 41, name: 'Horizonte II' }] }))
  const other = await context.newPage()
  const pages = [page, other]
  await Promise.all(pages.map(async p => {
    await p.goto('/ajustes/integraciones')
    await p.getByLabel('Seleccionar archivo').setInputFiles({
      name: 'qa.csv', mimeType: 'text/csv', buffer: Buffer.from('juego,id,estado\nHorizonte II,41,BEATEN'),
    })
    await expect(p.getByRole('button', { name: 'Importar selección' })).toBeEnabled()
  }))
  // Both attempts have read the initial state when the first two catalog writes arrive.
  let writes = 0
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await context.route('**/rest/v1/games*', async route => {
    if (route.request().method() === 'POST') {
      if (++writes === 2) release()
      await Promise.race([gate, new Promise(resolve => setTimeout(resolve, 3000))])
    }
    await route.fallback()
  })
  await Promise.all(pages.map(async p => {
    await p.getByRole('button', { name: 'Importar selección' }).click()
    await expect(p.getByText(/reseñas? nuevas?/)).toBeVisible({ timeout: 10000 })
  }))
  expect(tables.reviews!.filter(r => r.user_id === first && r.game_id === 41)).toHaveLength(1)
})

test('W04 el registro aplica el mismo mínimo de nombre que Editar perfil', async ({ context, page }) => {
  const api = await mockSupabase(context)
  await page.goto('/cuenta/registro')
  await page.getByLabel('Nombre de usuario').fill('x')
  await page.getByLabel('Correo electrónico').fill('alta@corpus.test')
  await page.getByLabel('Contraseña', { exact: true }).fill('solo-prueba-local')
  await page.getByRole('button', { name: 'Crear cuenta' }).click()
  await expect.poll(async () => Object.keys(api.registration).length > 0 ||
    await page.getByRole('alert').isVisible() || await page.locator('input:invalid').count() > 0).toBe(true)
  expect(Object.keys(api.registration)).toHaveLength(0)
})

test('W05 una confirmación antigua no elimina la edición de otra sesión', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const id = randomUUID()
  tables.reviews!.push({ id, user_id: first, game_id: 43, status: 'beaten', comment: 'Antes',
    created_at: '2025-01-02T00:00:00Z', updated_at: '2025-01-02T00:00:00Z' })
  await page.goto('/mis-juegos/43')
  await page.getByRole('button', { name: /Registrar o editar partida/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Eliminar reseña' }).click()
  const confirm = dialog.getByRole('button', { name: 'Confirmar eliminación' })
  await expect(confirm).toBeVisible()
  Object.assign(tables.reviews![0]!, { comment: 'Después', updated_at: '2026-01-02T00:00:00Z' })
  await confirm.click()
  await expect.poll(async () => await dialog.getByRole('alert').isVisible() || !await dialog.isVisible()).toBe(true)
  expect(tables.reviews!.find(r => r.id === id)?.comment).toBe('Después')
})

test('W06 una nota no se da por guardada si el juego ya salió del grupo', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const group = randomUUID()
  tables.game_groups!.push({ id: group, user_id: first, name: 'QA W06', sort_order: 0 })
  tables.game_group_items!.push({ id: randomUUID(), group_id: group, game_id: 43, sort_order: 0 })
  await page.goto('/mis-juegos?vista=colecciones')
  await page.getByRole('button', { name: 'QA W06', exact: true }).click()
  await page.getByRole('button', { name: 'Añadir nota' }).click()
  await page.getByLabel('Nota en la colección').fill('Mi texto')
  tables.game_group_items = []
  await page.getByRole('button', { name: 'Guardar nota' }).click()
  const dialog = page.getByRole('dialog')
  await expect.poll(async () => await dialog.getByRole('alert').isVisible() || !await dialog.isVisible()).toBe(true)
  await expect(dialog.getByRole('alert')).toBeVisible()
})

test('W07 los cambios de perfil en otra sesión sobreviven a guardar una biografía', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const user = tables.users!.find(r => r.id === first)!
  await page.goto('/perfil')
  await page.getByRole('button', { name: 'Editar perfil' }).click()
  await page.locator('textarea[name=bio]').fill('Biografía local')
  user.display_name = 'Cambio remoto'
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect.poll(async () => user.bio === 'Biografía local' || await page.getByRole('alert').isVisible()).toBe(true)
  expect(user.display_name).toBe('Cambio remoto')
})

test('W08 editar una reseña histórica sin fecha no genera un falso conflicto', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const id = randomUUID()
  tables.reviews!.push({ id, user_id: first, game_id: 43, status: 'beaten', comment: null,
    created_at: null, updated_at: '2025-01-02T00:00:00Z' })
  await page.goto('/mis-juegos/43?editar=actual')
  await page.locator('textarea[name=comment]').fill('Comentario nuevo')
  await page.getByRole('button', { name: 'Guardar reseña' }).click()
  const dialog = page.getByRole('dialog')
  await expect.poll(async () => await dialog.getByRole('alert').isVisible() || !await dialog.isVisible()).toBe(true)
  expect(await dialog.getByRole('alert').allTextContents()).toEqual([])
  expect(tables.reviews!.find(r => r.id === id)?.comment).toBe('Comentario nuevo')
  expect(tables.reviews!.find(r => r.id === id)?.created_at).toBeNull()
})

test('W09 dos ediciones de la misma biografía conservan el borrador y la primera escritura', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const user = tables.users!.find(r => r.id === first)!
  user.bio = 'Original'
  await page.goto('/perfil')
  await page.getByRole('button', { name: 'Editar perfil' }).click()
  const bio = page.locator('textarea[name=bio]')
  await bio.fill('Mi borrador')
  user.bio = 'Ya guardada'
  await page.getByRole('button', { name: 'Guardar perfil' }).click()
  await expect(page.getByRole('alert')).toContainText('Otra sesión')
  await expect(bio).toHaveValue('Mi borrador')
  expect(user.bio).toBe('Ya guardada')
})

test('W10 un comentario con foto sobrevive a perder el POST y la relectura y pulsar Publicar de nuevo', async ({ context, page }) => {
  const state = await socialFixture(context)
  const rows = state.tables.review_comments!
  let id = ''
  let rejectRead = true
  await page.route('**/rest/v1/review_comments*', async route => {
    const req = route.request()
    if (req.method() === 'POST') {
      const row = req.postDataJSON()
      if (id) {
        expect(row.id).toBe(id)
        rejectRead = false
        return route.fulfill({ status: 409, json: { code: '23505', message: 'Duplicado' } })
      }
      id = row.id
      rows.push({ created_at: new Date().toISOString(), ...row })
      return route.abort('failed')
    }
    if (id && rejectRead && new URL(req.url()).searchParams.get('id') === 'eq.' + id)
      return route.fulfill({ status: 400, json: { message: 'Relectura interrumpida' } })
    return route.fallback()
  })
  await page.goto('/actividad/resena/' + review)
  await page.getByLabel('Comentario', { exact: true }).fill('QA W10')
  await page.getByLabel('Adjuntar foto').setInputFiles('public/icons/Icon-192.png')
  const publish = page.getByRole('button', { name: 'Publicar' })
  await publish.click()
  await expect(page.getByRole('alert').first()).toBeVisible()
  expect(id).toBeTruthy()
  const firstUrl = String(rows.find(r => r.id === id)!.image_url)
  await publish.click()
  await expect.poll(() => rejectRead).toBe(false)
  await expect.poll(() => [...state.objects]).toEqual([new URL(firstUrl).pathname.split('/public/')[1]])
  expect(rows.filter(r => r.content === 'QA W10')).toHaveLength(1)
})

test('W11 corte antes de confirmar el cambio de plataforma, reintento y alta concurrente', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  tables.user_game_platforms = [{ user_id: first, game_id: 43, platform_name: 'PS5' }]
  await page.route('**/rest/v1/rpc/change_editions*', route => route.abort('failed'), { times: 1 })
  await page.goto('/mis-juegos?vista=estanteria')
  await page.getByRole('link', { name: 'Final Fantasy VII · PS5' }).click({ delay: 660 })
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('checkbox', { name: /PlayStation 5/ }).uncheck()
  await dialog.getByRole('checkbox', { name: /PlayStation 4/ }).check()
  const confirm = dialog.getByRole('button', { name: 'Confirmar cambios' })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  expect(tables.user_game_platforms.map(r => r.platform_name)).toEqual(['PS5'])
  tables.user_game_platforms.push({ user_id: first, game_id: 43, platform_name: 'Steam' })
  await confirm.click()
  await expect(dialog).toHaveCount(0)
  expect(tables.user_game_platforms.map(r => r.platform_name).sort()).toEqual(['PS4', 'Steam'])
})

test('W12 al retirar todo se detecta una partida nueva tras abrir la confirmación', async ({ context, page }) => {
  const { tables } = await libraryFixture(context)
  const row = { user_id: first, game_id: 43, status: 'beaten', created_at: '2025-01-02T00:00:00Z' }
  tables.reviews!.push({ ...row, id: randomUUID() })
  await page.goto('/mis-juegos/43')
  await page.getByRole('button', { name: /Registrar o editar partida/ }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Retirar de mi biblioteca' }).click()
  const confirm = dialog.getByRole('button', { name: 'Confirmar eliminación' })
  await expect(confirm).toBeVisible()
  tables.reviews!.push({ ...row, id: randomUUID() })
  await confirm.click()
  await expect(dialog.getByRole('alert')).toContainText('cambiado')
  expect(tables.reviews).toHaveLength(2)
})
