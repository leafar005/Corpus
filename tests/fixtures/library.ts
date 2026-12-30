import type { BrowserContext } from '@playwright/test'
import { catalogFixture } from './catalog'
import { first, second, sessionFor } from './supabase'
import type { Row } from '../../src/features/catalog/model'
import { randomUUID } from 'node:crypto'

const date = '2024-06-02T12:00:00Z'
export function libraryState() {
  const tables: Record<string, Row[]> = {
    games: [
      { igdb_id: 41, title: 'Horizonte II' },
      { igdb_id: 43, title: 'Final Fantasy VII' },
    ].map((g) => ({
      ...g,
      genres: ['Aventura', 'Indie'],
      platforms: ['PC'],
      release_date: '2020-01-01',
      game_type: 0,
      metacritic_score: 86,
      metacritic_updated_at: new Date().toISOString(),
    })),
    users: [
      { id: first, username: 'ana', display_name: 'Ana', xp: 300 },
      { id: second, username: 'luis', display_name: 'Luis', xp: 50 },
    ],
    v_friend_pairs: [
      { user_id: first, friend_id: second },
      { user_id: second, friend_id: first },
    ],
    user_games: [
      { user_id: first, game_id: 43, status: 'beaten', rating: 8, play_time_hours: 16, last_played_at: date },
      { user_id: second, game_id: 41, status: 'playing' },
    ].map((row) => ({ ...row, updated_at: date })),
    achievements: [
      {
        id: 'final_fantasy_1',
        name: 'Final Fantasy 1',
        description: 'Termina un juego.',
        rarity: 'rare',
        xp_reward: 50,
        saga_target: 1,
      },
    ],
    user_achievements: [{ user_id: first, achievement_id: 'final_fantasy_1', unlocked_at: date }],
    user_game_platforms: [],
    reviews: [],
    review_comments: [],
    activity_feed: [],
    game_groups: [],
    game_group_items: [],
    hall_of_fame: [],
  }
  return {
    connections: new Map<string,Awaited<ReturnType<typeof catalogFixture>>['account']>(),
    tables,
    legacy: false,
    rejectReview: false,
    failUpload: 0,
    uploads: 0,
    objects: new Set<string>(),
    dimensions: new Map<string, number[]>(),
    uploading: 0,
    peak: 0,
    unlockNext: false,
    failCleanup: false,
    loseImportResponse: false,
    unexpectedImportEvent: false,
    pages: [] as number[],
    problems: [] as string[],
  }
}
export async function libraryFixture(context: BrowserContext, owner = first, state = libraryState()) {
  const {account: connection} = await catalogFixture(context)
  state.connections.set(owner,connection)
  await context.addInitScript((session) => {
    if (!localStorage.getItem('sb-supabase-auth-token'))
      localStorage.setItem('sb-supabase-auth-token', JSON.stringify(session))
  }, sessionFor(owner))
  // WebKit omite los binarios multipart al interceptar la petición. Observamos el Blob del SDK.
  await context.exposeFunction('recordImageSize', (key: string, width: number, height: number) => {
    state.dimensions.set(key, [width, height])
  })
  await context.addInitScript(() => {
    const fetch = globalThis.fetch.bind(globalThis)
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href)
      const prefix = '/storage/v1/object/'
      if (url.pathname.startsWith(prefix) && init?.body instanceof FormData) {
        for (const entry of init.body.values()) {
          if (!(entry instanceof Blob) || entry.type !== 'image/png') continue
          const data = new DataView(await entry.slice(0, 24).arrayBuffer())
          if (data.getUint32(0) !== 0x89504e47) throw new Error('PNG inválido')
          const target = window as Window & {
            recordImageSize?: (key: string, w: number, h: number) => Promise<void>
          }
          await target.recordImageSize?.(
            decodeURIComponent(url.pathname.slice(prefix.length)),
            data.getUint32(16),
            data.getUint32(20),
          )
        }
      }
      return fetch(input, init)
    }
  })
  await context.route(/^https:\/\/supabase\.corpus\.test\/storage\/v1\/object\//, async (route) => {
    const req = route.request()
    const key = decodeURIComponent(new URL(req.url()).pathname.split('/object/')[1]!)
    if (req.method() === 'GET')
      return route.fulfill({ path: 'public/icons/Icon-192.png', contentType: 'image/png' })
    if (req.method() === 'DELETE') {
      if (state.failCleanup) return route.fulfill({ status: 400, json: { message: 'No disponible' } })
      for (const path of req.postDataJSON().prefixes) state.objects.delete(key + '/' + path)
    } else {
      state.uploads++
      if (state.failUpload === state.uploads)
        return route.fulfill({ status: 400, json: { message: 'Error de subida simulado' } })
      state.uploading++
      state.peak = Math.max(state.peak, state.uploading)
      await new Promise((resolve) => setTimeout(resolve, state.uploads % 2 === 1 ? 80 : 10))
      state.uploading--
      state.objects.add(key)
    }
    await route.fulfill({ json: { Key: key } })
  })
  const { tables } = state
  await context.route('**/functions/v1/ensure-catalog', async route => {
    const { ids } = route.request().postDataJSON()
    for (const id of ids) {
      if (!tables.games!.some(g => g.igdb_id === id))
        tables.games!.push({ igdb_id: id, title: 'Juego ' + id })
    }
    await route.fulfill({ json: { ok: true } })
  })
  await context.route(/^https:\/\/supabase\.corpus\.test\/rest\/v1\//, async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      p = url.searchParams
    const rpc = url.pathname.split('/').at(-1)!
    const edit = rpc === 'edit_library_review' ? req.postDataJSON() : undefined
    const name = edit ? 'reviews' : rpc
    const table = name === 'member_directory'
      ? tables.users?.map(({ id, username, display_name }): Row => ({ id, username, display_name }))
      : name === 'activity_feed' && req.method() === 'GET'
        ? tables.activity_feed?.map((row, i): Row => ({ event_order: i + 1, ...row }))
        : tables[name]
    const method = edit ? 'PATCH' : req.method()
    const body = edit ? edit.p_changes : req.postDataJSON()
    const respond = (json: unknown, status = 200) => route.fulfill({ status, json })
    if (name === 'reviews') {
      for (const row of tables.reviews!) row.updated_at ??= date
      if (edit) {
        p.set('id', 'eq.' + edit.p_id)
        p.set('game_id', 'eq.' + edit.p_game)
        p.set('user_id', 'eq.' + edit.p_owner)
        p.set('updated_at', 'eq.' + edit.p_version)
      } else if (method === 'PATCH' || method === 'DELETE') return respond({ code: '42501' }, 403)
    }
    if (url.pathname.includes('/rpc/') && body?.p_owner) {
      const jwt = req.headers().authorization?.split('.')[1]
      const owner = jwt && JSON.parse(Buffer.from(jwt, 'base64url').toString()).sub
      const changed = () => respond({ code: 'P0001', message: 'La fila ha cambiado' }, 400)
      if (!owner || owner !== body.p_owner) return respond({ message: 'Cuenta incorrecta' }, 403)
      const sameGame = (row: Row) => row.user_id === owner && row.game_id === body.p_game
      if (name === 'edit_library_group') {
        const group = tables.game_groups!.find(g => g.id === body.p_group && g.user_id === owner)
        const row = group && (body.p_item == null ? group :
          tables.game_group_items!.find(item => item.group_id === group.id && item.id === body.p_item))
        if (!row || Object.entries(body.p_before).some(([k,v]) => (row[k] ?? null) !== v)) return respond(false)
        Object.assign(row, body.p_changes)
        return respond(true)
      }
      if (name === 'track_library_media') {
        const used = [...tables.reviews!.flatMap(r => Array.isArray(r.image_urls) ? r.image_urls : []),
          ...tables.review_comments!.map(r => r.image_url),
          ...tables.users!.flatMap(r => [r.avatar_url, r.banner_url])]
        return respond(body.p_paths.filter((path: string) => !used.some(url => String(url).endsWith('/' + path))))
      }
      if (name === 'remove_library_reviews') {
        const expected: Row[] = body.p_expected
        const current = tables.reviews!.filter(sameGame)
        const removed = current.filter(row => expected.some(e => e.id === row.id &&
          (e.updated_at ?? null) === (row.updated_at ?? null)))
        if (removed.length !== expected.length || body.p_all && current.length !== removed.length) return changed()
        tables.reviews = tables.reviews!.filter(r => !removed.includes(r))
        tables.activity_feed = tables.activity_feed!.filter(r => !removed.some(e => e.id === r.review_id))
        const next = tables.reviews.filter(sameGame).sort((a,b) =>
          String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')) || String(b.id).localeCompare(String(a.id)))[0]
        if (!next) {
          tables.user_games = tables.user_games!.filter(r => !sameGame(r))
          tables.hall_of_fame = tables.hall_of_fame!.filter(r => !sameGame(r))
        } else {
          const lib = tables.user_games!.find(sameGame)
          if (lib) Object.assign(lib, { rating: next.rating, status: next.status, play_time_hours: next.play_time_hours })
        }
        return respond(null)
      }
      if (name === 'change_editions') {
        const editions = tables.user_game_platforms!
        const removed = editions.filter(r => sameGame(r) && body.p_remove.includes(r.platform_name))
        if (removed.length !== body.p_remove.length) return changed()
        tables.user_game_platforms = editions.filter(r => !removed.includes(r))
        for (const platform_name of body.p_add)
          if (!editions.some(r => sameGame(r) && r.platform_name === platform_name))
            tables.user_game_platforms.push({ user_id: owner, game_id: body.p_game, platform_name })
        return respond(null)
      }
      if (name === 'reorder_library') {
        const source = body.p_group ? tables.game_group_items!.filter(i => i.group_id === body.p_group) :
          tables.game_groups!.filter(r => r.user_id === owner)
        const targets = (body.p_order as Row[]).map(r => source.find(t => t.id === r.id && t.sort_order === r.prior))
        if (targets.includes(undefined)) return changed()
        targets.forEach((r, i) => { r!.sort_order = i })
        return respond(null)
      }
      if (name === 'reorder_shelf') {
        const source = tables.user_game_platforms!.filter((r) => r.user_id === owner)
        const order = body.p_order as Row[]
        if (source.length !== order.length) return changed()
        const targets = order.map((r) =>
          source.find(
            (t) =>
              Number(t.game_id) === Number(r.game_id) &&
              String(t.platform_name) === String(r.platform_name),
          ),
        )
        if (targets.includes(undefined) || new Set(targets).size !== source.length) return changed()
        targets.forEach((r, i) => {
          r!.sort_order = i
        })
        return respond(null)
      }
      if (name === 'import_library_batch') {
        let added = 0
        for (const { review, steam } of body.p_items) {
          const matches = (r: Row) => r.user_id === owner && r.game_id === review.game_id
          const existing = tables.reviews!.find(matches)
          let lib = tables.user_games!.find(matches)
          if (existing?.id === review.id) added++
          if (!existing && !lib) {
            const updated_at = new Date().toISOString()
            tables.reviews!.push({ ...review, updated_at })
            lib = { user_id: owner, game_id: review.game_id, status: review.status, rating: review.rating,
              play_time_hours: review.play_time_hours, updated_at }
            tables.user_games!.push(lib)
            if (state.unexpectedImportEvent) tables.activity_feed!.push({ user_id: owner, review_id: review.id })
            added++
          }
          if (lib && steam) Object.assign(lib, { steam_owned: true, steam_playtime_minutes: steam.minutes,
            steam_last_played_at: steam.last, steam_imported_at: steam.imported, is_steam_only: review.game_id < 0 })
        }
        if (state.loseImportResponse) {
          state.loseImportResponse = false
          return route.abort('failed')
        }
        return respond(added)
      }
    }
    if (!table) return route.fallback()
    if (
      name === 'game_groups' &&
      state.legacy &&
      (p.get('select')?.includes('is_ranked') || body?.is_ranked !== undefined)
    )
      return respond({ message: 'column is_ranked does not exist', code: '42703' }, 400)
    if (name === 'reviews' && state.rejectReview && ['PATCH', 'POST'].includes(method)) {
      state.rejectReview = false
      return respond({ message: 'Guardado interrumpido' }, 400)
    }
    const selected = table.filter((row) =>
      [...p.entries()].every(([k, v]) => {
        if (v === 'is.null') return row[k] == null
        if (v.startsWith('neq.')) return String(row[k]) !== v.slice(4)
        if (v.startsWith('ilike.')) return String(row[k]).toLowerCase().includes(v.slice(7,-1).toLowerCase())
        if (v.startsWith('gte.')) return String(row[k]) >= v.slice(4)
        if (v.startsWith('gt.')) return String(row[k]) > v.slice(3)
        if (v.startsWith('lte.')) return String(row[k]) <= v.slice(4)
        if (k==='or' && v.startsWith('(created_at.lt.')){
          const activity = v.match(/created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),event_order\.lt\.(\d+)/)
          if (activity) return String(row.created_at)<activity[1]! ||
            (row.created_at===activity[2] && Number(row.event_order)<Number(activity[3]))
          const [,date,,id]=v.match(/created_at\.lt\.([^,]+),and\(created_at\.eq\.([^,]+),id\.lt\.([\w-]+)/)??[]
          return !!date && !!id && (String(row.created_at)<date || (row.created_at===date&&String(row.id)<id))
        }
        if (v.startsWith('eq.')) return (Array.isArray(row[k]) ? JSON.stringify(row[k]) : String(row[k])) === v.slice(3)
        if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(String(row[k]))
        return true
      }),
    )
    let result = selected
    if (method === 'GET') {
      for (const part of (p.get('order') ?? '').split(',').reverse()) {
        if (!part) continue
        const [key, direction, nulls] = part.split('.')
        const nullsLast = nulls ? nulls === 'nullslast' : direction !== 'desc'
        result.sort((a, b) => {
          const av = a[key!]
          const bv = b[key!]
          if (av == null && bv == null) return 0
          if (av == null) return nullsLast ? 1 : -1
          if (bv == null) return nullsLast ? -1 : 1
          return (
            String(av).localeCompare(String(bv), 'en', { numeric: key !== 'id' || typeof a.id === 'number' }) *
            (direction === 'desc' ? -1 : 1)
          )
        })
      }
      const offset = Number(p.get('offset')) || 0
      if (name === 'user_games' && p.has('limit')) state.pages.push(offset)
      result = result.slice(offset, offset + Number(p.get('limit') ?? 1000))
      const join = (row: Row) => ({
        ...row,
        games: tables.games!.find((g) => g.igdb_id === row.game_id),
        users: tables.users!.find((u) => u.id === (row.actor_id ?? row.user_id)),
      })
      result = result.map((row) =>
        name === 'game_groups'
          ? { ...row, game_group_items: tables.game_group_items!.filter((i) => i.group_id === row.id).map(join) }
          : join(row),
      )
    } else {
      const jwt = req.headers().authorization?.split('.')[1]
      const account = jwt && JSON.parse(Buffer.from(jwt, 'base64url').toString()).sub
      const payload: Row[] = method === 'POST' ? (Array.isArray(body) ? body : [body]) : selected
      const rowOwner = (r: Row) =>
        name === 'users'
          ? r.id
          : name === 'game_group_items'
            ? tables.game_groups!.find((g) => g.id === r.group_id)?.user_id
            : r.user_id
      if (!account || (name !== 'games' && payload.some((r) => rowOwner(r) !== account))) {
        state.problems.push(name)
        return respond({ message: 'Cuenta incorrecta' }, 403)
      }
      if (method === 'POST') {
        const keys = (p.get('on_conflict') ?? 'id').split(',')
        result = payload.map((r) => {
          const duplicate = table.find((old) => keys.every((k) => r[k] != null && old[k] === r[k]))
          if (duplicate) {
            if (!req.headers().prefer?.includes('ignore-duplicates')) Object.assign(duplicate, r)
            return duplicate
          }
          const row = {
            id: randomUUID(),
            created_at: new Date().toISOString(),
            ...(name === 'reviews' ? { completion_type: 'none' } : {}),
            ...r,
          }
          table.push(row)
          return row
        })
      } else if (method === 'PATCH') selected.forEach((r) => Object.assign(r, body))
      else if (method === 'DELETE') {
        tables[name] = table.filter((r) => !selected.includes(r))
        if (name === 'game_groups')
          tables.game_group_items = tables.game_group_items!.filter(
            (r) => !selected.some((g) => g.id === r.group_id),
          )
        if (name === 'reviews')
          tables.activity_feed = tables.activity_feed!.filter(
            (r) => !selected.some((rev) => rev.id === r.review_id),
          )
      }
      if (name === 'reviews' && method !== 'DELETE')
        for (const r of result) {
          r.updated_at = new Date().toISOString()
          const lib = tables.user_games!.find((g) => g.game_id === r.game_id && g.user_id === r.user_id)
          const game = {
            user_id: r.user_id,
            game_id: r.game_id,
            status: r.status,
            rating: r.rating,
            play_time_hours: r.play_time_hours,
            updated_at: r.updated_at,
          }
          if (lib?.status !== r.status)
            tables.activity_feed!.push({
              ...game,
              action_type: 'status_change',
              created_at: r.created_at,
              review_id: r.id,
              post_id: randomUUID(),
            })
          if (lib) Object.assign(lib, game)
          else tables.user_games!.push(game)
          if (state.unlockNext) {
            state.unlockNext = false
            tables.achievements!.push({ id: 'first_run', name: 'Primera partida', xp_reward: 10 })
            tables.user_achievements!.push({
              user_id: r.user_id,
              achievement_id: 'first_run',
              unlocked_at: r.updated_at,
            })
          }
        }
    }
    if (edit) return respond(result.length === 1)
    if (req.headers().accept?.includes('vnd.pgrst.object')) {
      if (result.length !== 1) return respond({ code: 'PGRST116', message: 'La fila ha cambiado' }, 406)
      return respond(result[0])
    }
    return respond(result, method === 'POST' ? 201 : 200)
  })
  return state
}
