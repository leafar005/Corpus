import { getBackend } from '../../data/backend'
import type { Game, Row } from '../catalog/model'
import { str } from '../catalog/model'
import { allPages, assertOwner, reviewFields } from './data'
import { cleanAfterSave, removeImages, uploadImages } from './media'
import { reviewChanges, reviewPayload } from './reviewModel'
import { awardTier, groupMilestones, slugOf } from './awardModel'

export async function ensureCatalog(ids: number[], signal?: AbortSignal) {
  if (!ids.length) return
  const { data, error } = await getBackend().functions.invoke<{ ok?: boolean }>('ensure-catalog', {
    body: { ids }, signal,
  })
  signal?.throwIfAborted()
  if (error || data?.ok !== true) throw new Error('No se pudo verificar el juego en el catálogo. Vuelve a intentarlo.')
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
  touched: ReadonlySet<string> = new Set(),
) {
  const db = getBackend()
  if (previous && !str(previous.updated_at))
    throw new Error('Falta la versión de la reseña. Actualiza la aplicación y vuelve a abrir la ficha.')
  const payload = reviewPayload(owner, game.id, draft, previous, new Date(), game.steam)
  await assertOwner(owner)
  const [unlocked] = await Promise.all([achievementIds(owner), !previous && game.id > 0 && ensureCatalog([game.id])])
  const added = await uploadImages(
    owner,
    'user_uploads',
    payload.status === 'wishlist' || payload.status === 'to_play' || payload.status === 'playing'
      ? []
      : files.map((file) => ({ file })),
  )
  payload.image_urls.push(...added)
  const changes = previous ? reviewChanges(previous, payload, touched) : payload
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
      uncertain = true
      const result = await db.rpc('edit_library_review', {
        p_owner: owner, p_game: game.id, p_id: id, p_version: str(previous.updated_at), p_changes: changes,
      })
      if (result.error) {
        uncertain = result.status === 0 || result.status >= 500 || result.status === 408
        throw result.error
      }
      if (result.data !== true) {
        uncertain = false
        throw new Error('Esta reseña ha cambiado en otra sesión. Vuelve a abrirla para editar la versión actual.')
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
    if (!row || !Object.keys(changes).length || !sameReview(row, changes)) throw error
  }
  const removed = 'image_urls' in changes
    ? imageList(previous?.image_urls).filter((url) => !payload.image_urls.includes(url))
    : []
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
