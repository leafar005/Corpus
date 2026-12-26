import { getBackend } from '../../data/backend'
import type { Game, Row } from '../catalog/model'
import { rows, str } from '../catalog/model'
import { assertOwner, reviewFields } from './data'
import { cleanAfterSave, removeImages, uploadImages } from './media'
import { reviewPayload } from './reviewModel'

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
  const { data } = await getBackend()
    .from('reviews')
    .select(reviewFields)
    .eq('user_id', owner)
    .eq('game_id', id)
    .order('created_at', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .abortSignal(signal)
    .throwOnError()
  return rows(data)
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
    .select('id,name,xp_reward')
    .in('id', added)
    .order('xp_reward')
  return data ?? []
}
function sameReview(saved: Row, payload: Row) {
  return Object.entries(payload).every(([key, value]) => {
    if (key === 'updated_at') return true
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
  const payload = reviewPayload(owner, game.id, draft, previous)
  await assertOwner(owner)
  const [unlocked] = await Promise.all([achievementIds(owner), ensureGame(game)])
  const added = await uploadImages(
    owner,
    'user_uploads',
    payload.status === 'wishlist' || (payload.status === 'to_play' && !previous)
      ? []
      : files.map((file) => ({ file })),
  )
  payload.image_urls.push(...added)
  // Una respuesta perdida se reconcilia con la misma identidad de reseña antes de limpiar fotos.
  try {
    await assertOwner(owner)
    if (previous) {
      // En esquemas antiguos updated_at solo cambiaba al pasar a otro estado.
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
      await update.select('id').single().throwOnError()
    } else
      await db
        .from('reviews')
        .insert({ ...payload, id })
        .select('id')
        .single()
        .throwOnError()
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
    await removeImages(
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
export async function removeReview(owner: string, gameId: number, reviewId?: string) {
  await assertOwner(owner)
  const db = getBackend()
  let selected = db.from('reviews').select('id,image_urls').eq('user_id', owner).eq('game_id', gameId)
  if (reviewId) selected = selected.eq('id', reviewId)
  const { data: before } = await selected.throwOnError()
  const urls = before.flatMap((row) => imageList(row.image_urls))
  const activity = await db
    .from('activity_feed')
    .select('review_id,post_id')
    .eq('user_id', owner)
    .eq('game_id', gameId)
    .throwOnError()
  const postIds = [
    ...new Set(
      activity.data
        .filter((row) => !reviewId || row.review_id === reviewId)
        .map((row) => row.post_id)
        .filter(Boolean),
    ),
  ]
  const comments = postIds.length
    ? (
        await db
          .from('review_comments')
          .select('id,image_url')
          .eq('user_id', owner)
          .in('post_id', postIds)
          .throwOnError()
      ).data
    : []
  let deletion = db.from('reviews').delete().eq('user_id', owner).eq('game_id', gameId)
  if (reviewId) deletion = deletion.eq('id', reviewId)
  await deletion.throwOnError()
  const { data: remaining } = await db
    .from('reviews')
    .select('id,image_urls')
    .eq('user_id', owner)
    .eq('game_id', gameId)
    .throwOnError()
  if (!remaining.length)
    await db.from('user_games').delete().eq('user_id', owner).eq('game_id', gameId).throwOnError()
  const retained = new Set(remaining.flatMap((row) => imageList(row.image_urls)))
  if (comments.length) {
    const { data: surviving } = await db
      .from('review_comments')
      .select('id,image_url')
      .in(
        'id',
        comments.map((c) => c.id),
      )
      .throwOnError()
    surviving.forEach((c) => retained.add(str(c.image_url)))
    urls.push(...comments.map((c) => str(c.image_url)))
  }
  return cleanAfterSave(
    owner,
    'user_uploads',
    urls.filter((url) => !retained.has(url)),
  )
}
