import AxeBuilder from '@axe-core/playwright'
import type { BrowserContext, Page } from '@playwright/test'
import { expect, test } from './browser'
import { libraryFixture } from '../fixtures/library'
import { first } from '../fixtures/supabase'
import type { Row } from '../../src/features/catalog/model'

const path = '/ajustes/integraciones'
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const file = (page: Page, content: string, name = 'prueba.csv') =>
  page.getByLabel('Seleccionar archivo').setInputFiles({
    name,
    mimeType: name.endsWith('csv') ? 'text/csv' : 'application/json',
    buffer: Buffer.from(content),
  })
const proxy = '**/functions/v1/igdb-proxy'
async function setup(context: BrowserContext) {
  const state = await libraryFixture(context)
  await context.route(proxy, async (route) => {
    const query: string = route.request().postDataJSON().query
    const ids = query
      .match(/where id = \(([\d,]+)\)/)?.[1]
      ?.split(',')
      .map(Number)
    const json = ids
      ? ids.map((id) => ({ id, name: 'Juego ' + id, cover: { image_id: 'fake' } }))
      : query.includes('duda')
        ? [
            { id: 7, name: 'Sol' },
            { id: 8, name: 'Luna' },
          ]
        : query.includes('manual')
          ? [{ id: 50, name: 'Elegido' }]
          : []
    await route.fulfill({ json })
  })
  return state
}
function gate() {
  let open!: () => void
  const pause = new Promise<void>((resolve) => {
    open = resolve
  })
  return { pause, open }
}
test('CSV, corrección de coincidencias, edición local y reimportación segura', async ({ context, page }) => {
  const state = await setup(context)
  const tables = state.tables
  const manual = { game_id: 43, user_id: first, id: 'manual', comment: 'conservar', status: 'beaten' }
  tables.reviews!.push(manual)
  tables.activity_feed!.push({ user_id: first, review_id: manual.id, game_id: 43 })
  await page.goto('/ajustes')
  await page.getByRole('link', { name: 'Importar juegos' }).click()
  await file(page, 'id,x\n1,y')
  await expect(page.getByRole('alert')).toContainText('título')
  const csv =
    'juego,id,estado,nota,horas\nUno,41,BEATEN,80,10\nOtro,43,ARCHIVED,3,200\nDuda,,playing,,\nAusente,,WANT,,\nDuplicado,41,ARCHIVED,,'
  await file(page, csv)
  await expect(page.getByText('2 de 5', { exact: true })).toBeVisible()
  await expect(page.getByText(/Ya seleccionado en otra/)).toBeVisible()
  await page.getByLabel('Coincidencias').selectOption('ambiguous')
  await click(page, 'Elegir juego')
  await page.getByRole('button', { name: /Luna/ }).click()
  await page.getByLabel('Coincidencias').selectOption('missing')
  await click(page, 'Elegir juego')
  await page.getByLabel('Título en IGDB').fill('manual')
  await click(page, 'Buscar en IGDB')
  await page.getByRole('button', { name: /Elegido/ }).click()
  await page.getByLabel('Coincidencias').selectOption('all')
  await expect(page.getByText('4 de 5', { exact: true })).toBeVisible()
  await page.getByLabel('Estado de partida').selectOption('playing')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByLabel('Estado de partida').selectOption('')
  await page.getByRole('button', { name: 'Editar reseña' }).first().click()
  await page.getByLabel('Comentario', { exact: true }).fill('Partida editada')
  await page.getByLabel('Jugabilidad',{exact:true}).fill('9')
  await page.getByLabel('Fecha de la reseña').fill('2025-01-03')
  await page.getByLabel('Inicio de partida').fill('2025-01-04')
  await page.getByLabel('Fin de partida').fill('2025-01-02')
  await click(page, 'Aplicar cambios')
  await expect(page.getByRole('alert')).toContainText('posterior')
  await page.getByLabel('Inicio de partida').fill('2025-01-01')
  await click(page, 'Aplicar cambios')
  expect(tables.reviews).toHaveLength(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(audit.violations.map((v) => v.id)).toEqual([])
  await click(page, 'Importar selección')
  await expect(page.getByText('3 reseñas nuevas · 1 juego ya registrado')).toBeVisible()
  expect(tables.reviews!.find((r) => r.game_id === 41)).toMatchObject({
    user_id: first,
    comment: 'Partida editada',
    rating: 8,
    rating_gameplay: 9,
    play_time_hours: 10,
    created_at: expect.stringMatching(/^2025-01-03/),
  })
  expect(tables.user_games!.find((r) => r.game_id === 43)).toMatchObject({
    status: 'beaten',
    rating: 8,
    play_time_hours: 16,
  })
  expect(tables.activity_feed).toEqual([{ user_id: first, review_id: 'manual', game_id: 43 }])
  await click(page, 'Otra importación')
  await file(page, csv)
  await click(page, 'Importar selección')
  await expect(page.getByText(/0 reseñas nuevas/)).toBeVisible()
  expect(tables.reviews).toHaveLength(4)
  expect(state.problems).toEqual([])
})

test('vista virtual, cancelación y reintento tras perder la respuesta de un lote confirmado', async ({ context, page }) => {
  const state = await setup(context)
  const write = gate()
  const batches: number[] = []
  state.loseImportResponse = true
  await context.route('**/rest/v1/rpc/import_library_batch*', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const n = route.request().postDataJSON().p_items.length
    batches.push(n)
    if (batches.length === 2) await write.pause
    return route.fallback()
  })
  await page.goto(path)
  const data = Array.from({ length: 260 }, (_, i) => ({
    game: { id: 1000 + i, name: 'Juego ' + (1000 + i) },
    review: { status: 'BEATEN', played_time: 3 },
  }))
  await file(page, JSON.stringify([{ items: data }]), 'stash.json')
  await expect(page.getByText('260 de 260')).toBeVisible()
  expect(await page.getByRole('article').count()).toBeLessThan(45)
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.getByText('Juego 1259', { exact: true })).toBeVisible()
  await page.evaluate(() => scrollTo(0, 0))
  await click(page, 'Desmarcar visibles')
  await page.getByLabel('Buscar en la lista').fill('Juego 10')
  await click(page, 'Seleccionar visibles')
  await expect(page.getByText('100 de 260')).toBeVisible()
  await click(page, 'Importar selección')
  await expect(page.getByRole('alert')).toContainText('guardado')
  expect(state.tables.reviews).toHaveLength(25)
  await click(page, 'Reintentar')
  await expect.poll(() => batches.length).toBe(2)
  await click(page, 'Cancelar')
  write.open()
  await expect(page.getByRole('alert')).toContainText('interrumpida')
  expect(state.tables.reviews).toHaveLength(25)
  await click(page, 'Reintentar')
  await expect(page.getByText(/100 reseñas nuevas/)).toBeVisible()
  const tables = state.tables
  expect(batches).toEqual([25, 25, 25, 25, 25])
  expect(tables.reviews).toHaveLength(100)
  expect(new Set(tables.reviews!.map((r) => r.game_id)).size).toBe(100)
  expect(tables.activity_feed).toHaveLength(0)
  expect(tables.user_games!.filter((r) => r.play_time_hours === 3)).toHaveLength(100)
})

test('HAR local, cancelación de IGDB y aviso si el feed sigue visible', async ({ context, page }) => {
  const state = await setup(context)
  const pending = gate()
  let count = 0
  await context.route(proxy, async (route) => {
    const payload = route.request().postDataJSON()
    expect(JSON.stringify(payload)).not.toContain('NO_ENVIAR')
    if (++count === 1) await pending.pause
    await route.fallback()
  })
  state.unexpectedImportEvent = true
  await page.goto(path)
  const text = Buffer.from(
    JSON.stringify({
      items: [{ game: { id: 62, name: 'Viaje' }, review: { status: 'PLAYING', comment: 'NO_ENVIAR' } }],
    }),
  ).toString('base64')
  await file(
    page,
    JSON.stringify({
      log: {
        entries: [{ request: { headers: ['NO_ENVIAR'] }, response: { content: { encoding: 'base64', text } } }],
      },
    }),
    'ejemplo.har',
  )
  await expect.poll(() => count).toBe(1)
  await click(page, 'Cancelar')
  await expect(page.getByRole('alert')).toContainText('cancelada')
  pending.open()
  expect(state.tables.reviews).toHaveLength(0)
  await click(page, 'Reintentar')
  await click(page, 'Importar selección')
  await expect(page.getByRole('alert')).toContainText('Actividad')
  expect(state.tables.reviews).toHaveLength(1)
})

test('Steam privado, progreso Realtime, varios lotes y un juego sin IGDB', async ({ context, page }) => {
  const state = await setup(context)
  const user = state.tables.users![0]!
  const pause = gate()
  const calls: Row[] = []
  await context.route('**/functions/v1/resolve-steam-id', async (route) => {
    if (route.request().postDataJSON().unlink) {
      expect(route.request().postDataJSON()).toEqual({ owner: first, unlink: true })
      Object.assign(user, { steam_id: null, steam_name: null })
      return route.fulfill({ json: { success: true } })
    }
    expect(route.request().postDataJSON()).toEqual({ owner: first, urlOrId: 'https://steamcommunity.com/id/ana' })
    Object.assign(user, { steam_id: '76561190000000321', steam_name: 'Ana Steam' })
    await route.fulfill({ json: { success: true, steamName: user.steam_name, steamId: user.steam_id } })
  })
  await context.route('**/functions/v1/steam-library-import', async (route) => {
    calls.push(route.request().postDataJSON())
    if (calls.length === 1) return route.fulfill({ status: 403, json: { error: 'PRIVATE_PROFILE' } })
    if (calls.length === 2) await pause.pause
    const done = calls.length === 3
    const id = done ? -42 : 43
    await route.fulfill({
      json: {
        done,
        resumeAt: 1,
        catalogGames: [{ igdb_id: id, title: done ? 'Exclusivo' : 'Existente', steam_app_id: done ? 42 : 99 }],
        userGames: [
          {
            game_id: id,
            user_id: first,
            steam_playtime_minutes: 555,
            steam_last_played_at: '2025-02-01T10:00:00Z',
          },
        ],
      },
    })
  })
  await page.goto(path)
  await page.getByLabel('URL de perfil o ID de Steam').fill('https://steamcommunity.com/id/ana')
  await click(page, 'Vincular Steam')
  await click(page, '5 h')
  await click(page, 'Consultar Steam')
  await expect(page.getByRole('alert')).toContainText('Biblioteca privada')
  await click(page, 'Reintentar')
  await expect.poll(() => calls.length).toBe(2)
  await expect(async () => {
    state.connections
      .get(first)!
      .listeners.forEach((send) =>
        send('steam_import_jobs', 'UPDATE', { id: calls[1]!.jobId, user_id: first, processed_games: 1, total_games: 2 }),
      )
    await expect(page.getByText('Consultando Steam · 1 de 2')).toBeVisible({ timeout: 400 })
  }).toPass({ timeout: 5000 })
  pause.open()
  await expect(page.getByText(/Solo en Steam/)).toBeVisible()
  expect(calls[0]!.jobId).toBeTruthy()
  expect(calls).toEqual([0, 0, 1].map(cursor => ({ minPlaytimeMinutes: 300, jobId: calls[0]!.jobId, cursor })))
  await click(page, 'Importar selección')
  await expect(page.getByText(/1 reseña nueva/)).toBeVisible()
  expect(state.tables.user_games!.find((r) => r.game_id === -42)).toMatchObject({
    user_id: first,
    steam_owned: true,
    steam_playtime_minutes: 555,
    steam_last_played_at: '2025-02-01T10:00:00.000Z',
    is_steam_only: true,
  })
  expect(state.tables.user_games!.find((r) => r.game_id === 43)).toMatchObject({
    rating: 8,
    play_time_hours: 16,
    steam_playtime_minutes: 555,
  })
  expect(state.tables.reviews![0]).toMatchObject({ game_id: -42, status: 'beaten' })
  await click(page, 'Otra importación')
  await click(page, 'Desvincular')
  await click(page, 'Confirmar desvinculación')
  await expect(page.getByRole('button', { name: 'Vincular Steam' })).toBeVisible()
  expect(user.steam_id).toBeNull()
  expect(state.problems).toEqual([])
})
