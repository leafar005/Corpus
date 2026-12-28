import { getBackend } from '../../data/backend'
import type { Game, Row } from '../catalog/model'
import { str } from '../catalog/model'
import { allPages, assertOwner, reviewFields } from './data'
import { cleanAfterSave, removeImages, uploadImages } from './media'
import { reviewPayload } from './reviewModel'
import { awardTier, groupMilestones, slugOf } from './awardModel'

export function catalogPayload(game: Game) {
  return {
    igdb_id: game.id,
    title: game.title,
    cover_url: game.cover || null,
    release_date: game.release || null,
    summary: game.summary || null,
    developer: game.developer.name || null,
    publisher: game.publisher.name || null,
    publisher_id: game.publisher.id,
    category: game.category,
    game_type: game.category,
    platforms: game.platforms,
    genres: game.genres,
    themes: game.themes,
    game_modes: game.modes,
    parent_game: game.parent,
    version_parent: game.version,
    player_perspectives: game.perspectives,
    collection: game.collections[0] ? JSON.stringify(game.collections[0]) : null,
    franchises: game.franchises.map((item) => item.name),
    steam_app_id: game.steam,
    game_engines: game.engines,
  }
}
async function ensureGame(game: Game) {
  await getBackend()
    .from('games')
    .upsert(catalogPayload(game), { onConflict: 'igdb_id', ignoreDuplicates: true })
    .throwOnError()
}
export async function gameReviews(owner: string, id: number, signal: AbortSignal) {
  return allPages((a,b) => getBackend()
    .from('reviews')
    .select(reviewFields)
    .eq('user_id', owner)
    .eq('game_id', id)
    .order('created_at', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .range(a,b)
    .abortSignal(signal))
}
const imageList = (raw: unknown): string[] => (Array.isArray(raw) ? raw.map(str).filter(Boolean) : [])
async function achievementIds(owner: string) {
  const { data } = await getBackend().from('user_achievements').select('achievement_id').eq('user_id', owner)
  return data?.map((r) => r.achievement_id)
}
async function achievementNotice(owner: string, before?: string[]) {
  if (!before) return
  const after = await achievementIds(owner)
  const added = after?.filter((id) => !before.includes(id))
  if (!added?.length) return
  const { data } = await getBackend()
    .from('achievements')
    .select('id,name,xp_reward,saga_target')
    .order('xp_reward')
    .limit(500)
  if (!data) return []
  const groups = groupMilestones(data)
  return data.filter(item => added.includes(item.id)).map(item => {
    const group = groups.get(slugOf(item.id))!
    const level = group.indexOf(item) + 1
    return { ...item, tier: awardTier(level, group.length), complete: level === group.length }
  })
}
function sameReview(saved: Row, payload: Row) {
  return Object.entries(payload).every(([key, value]) => {
    if (saved[key] === value) return true
    if (key === 'created_at') return Date.parse(str(saved[key])) === Date.parse(str(value))
    return JSON.stringify(saved[key]) === JSON.stringify(value)
  })
}
export async function saveReview(
  owner: string,
  game: Game,
  draft: Row,
  id: string,
  files: File[],
  previous?: Row,
) {
  const db = getBackend()
  const payload = reviewPayload(owner, game.id, draft, previous, new Date(), game.steam)
  await assertOwner(owner)
  const [unlocked] = await Promise.all([achievementIds(owner), game.id > 0 && ensureGame(game)])
  const added = await uploadImages(
    owner,
    'user_uploads',
    payload.status === 'wishlist' || (payload.status === 'to_play' && !previous)
      ? []
      : files.map((file) => ({ file })),
  )
  payload.image_urls.push(...added)
  let uncertain = false
  // Una respuesta perdida se reconcilia con la misma identidad de reseña antes de limpiar fotos.
  try {
    await assertOwner(owner)
    if (previous) {
      const { data: current } = await db
        .from('reviews')
        .select(reviewFields)
        .eq('id', id)
        .eq('user_id', owner)
        .single()
        .throwOnError()
      if (!sameReview(current, previous))
        throw new Error(
          'Esta reseña ha cambiado en otra sesión. Vuelve a abrirla para editar la versión actual.',
        )
      let update = db.from('reviews').update(payload).eq('id', id).eq('user_id', owner).eq('game_id', game.id)
      if (previous.updated_at) update = update.eq('updated_at', str(previous.updated_at))
      uncertain = true
      const result = await update.select('id').single()
      if (result.error) {
        uncertain = result.status === 0 || result.status >= 500 || result.status === 408
        throw result.error
      }
    } else {
      uncertain = true
      const result = await db
        .from('reviews')
        .insert({ ...payload, id })
        .select('id')
        .single()
      if (result.error) {
        uncertain = result.status === 0 || result.status >= 500 || result.status === 408
        throw result.error
      }
    }
  } catch (error) {
    const saved = await db
      .from('reviews')
      .select(reviewFields)
      .eq('id', id)
      .eq('user_id', owner)
      .maybeSingle()
    if (saved.error) throw error
    const row = saved.data
    const persistedImages = imageList(row?.image_urls)
    if (!uncertain) await removeImages(
      owner,
      'user_uploads',
      added.filter((url) => !persistedImages.includes(url)),
    )
    if (!row || !sameReview(row, payload)) throw error
  }
  const removed = imageList(previous?.image_urls).filter((url) => !payload.image_urls.includes(url))
  const [message, awards] = await Promise.all([
    cleanAfterSave(owner, 'user_uploads', removed),
    achievementNotice(owner, unlocked),
  ])
  return { message, awards: awards ?? [] }
}
export async function removeReview(owner: string, gameId: number, expected: Row[], all: boolean) {
  await assertOwner(owner)
  const { error } = await getBackend().rpc('remove_library_reviews', {
    p_owner: owner,
    p_game: gameId,
    p_expected: expected.map(row => ({ id: row.id, updated_at: row.updated_at ?? null })),
    p_all: all,
  })
  if (error) {
    if (error.code === 'P0001') throw new Error('La biblioteca ha cambiado. Vuelve a abrir la ficha.')
    throw error
  }
  // Cascaded comment files and shared images are reconciled on the server.
  return cleanAfterSave(owner, 'user_uploads', expected.flatMap(row => imageList(row.image_urls)))
}
