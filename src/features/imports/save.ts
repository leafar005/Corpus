import { getBackend } from '../../data/backend'
import { str, type Game } from '../catalog/model'
import { assertOwner } from '../library/data'
import { catalogPayload } from '../library/reviewRepository'
import { importedReview } from '../library/reviewModel'
import type { Entry, Progress } from './match'

type Ready = Entry & { game: Game }
export function selected(entries: Entry[]) {
  const seen = new Set<number>()
  return entries.filter((entry): entry is Ready => {
    if (!entry.selected || !entry.game || seen.has(entry.game.id)) return false
    seen.add(entry.game.id)
    return true
  })
}
function prepare(owner: string, entry: Ready) {
  const { game, steam, review, key } = entry
  const values = importedReview(owner, game.id, review, steam?.appId)
  const created = str(review.review_date)
    ? values.created_at!
    : (steam?.last ?? entry.date ?? new Date(Date.now() - (steam ? 0 : 7200000)).toISOString())
  return {
    game,
    steam,
    review: { ...values, id: key, created_at: created, updated_at: created },
  }
}
type Item = ReturnType<typeof prepare>
async function catalog(batch: Item[], signal: AbortSignal) {
  const db = getBackend()
  await db
    .from('games')
    .upsert(
      batch.map(({ game }) => catalogPayload(game)),
      { onConflict: 'igdb_id', ignoreDuplicates: true },
    )
    .abortSignal(signal)
    .throwOnError()
  const covers = batch.filter((item) => item.game.cover)
  if (!covers.length) return
  const { data } = await db
    .from('games')
    .select('igdb_id')
    .in(
      'igdb_id',
      covers.map((i) => i.game.id),
    )
    .is('cover_url', null)
    .abortSignal(signal)
  const missing = covers.filter((item) => data?.some((row) => row.igdb_id === item.game.id))
  for (let i = 0; i < missing.length; i += 4) {
    signal.throwIfAborted()
    await Promise.all(
      missing
        .slice(i, i + 4)
        .map(({ game }) =>
          db
            .from('games')
            .update({ cover_url: game.cover })
            .eq('igdb_id', game.id)
            .is('cover_url', null)
            .abortSignal(signal),
        ),
    )
  }
}
async function cleanFeed(owner: string, ids: string[]) {
  if (!ids.length) return true
  const db = getBackend()
  const { error } = await db.from('activity_feed').delete().eq('user_id', owner).in('review_id', ids)
  if (error) return false
  // A successful HTTP status can still mean RLS allowed zero deletions.
  const check = await db
    .from('activity_feed')
    .select('review_id')
    .eq('user_id', owner)
    .in('review_id', ids)
    .limit(1)
  return !check.error && check.data?.length === 0
}
async function saveBatch(owner: string, batch: Item[], signal: AbortSignal) {
  const db = getBackend()
  const ids = batch.map((i) => i.game.id)
  await assertOwner(owner)
  signal.throwIfAborted()
  const [prior, library] = await Promise.all([
    db
      .from('reviews')
      .select('id,game_id')
      .eq('user_id', owner)
      .in('game_id', ids)
      .abortSignal(signal)
      .throwOnError(),
    db
      .from('user_games')
      .select('game_id')
      .eq('user_id', owner)
      .in('game_id', ids)
      .abortSignal(signal)
      .throwOnError(),
  ])
  const existing = new Set([...prior.data, ...library.data].map((row) => row.game_id))
  const own = new Set(prior.data.map((row) => row.id))
  const fresh = batch.filter((i) => !existing.has(i.game.id))
  const ours = batch.filter((i) => !existing.has(i.game.id) || own.has(i.review.id))
  if (fresh.length) await catalog(fresh, signal)
  await assertOwner(owner)
  signal.throwIfAborted()
  // Finish the current write group on cancellation. Stable review UUIDs identify
  // a committed insert even if the client lost its response before the upsert.
  if (fresh.length)
    await db
      .from('reviews')
      .insert(fresh.map((i) => i.review))
      .throwOnError()
  const cleaned = await cleanFeed(
    owner,
    ours.map((i) => i.review.id),
  )
  const values = batch.flatMap(({ review, steam, game }) => {
    const imported = !existing.has(game.id) || own.has(review.id)
    if (!imported && !steam) return []
    return [
      {
        user_id: owner,
        game_id: game.id,
        ...(imported ? { play_time_hours: review.play_time_hours } : {}),
        ...(steam
          ? {
              steam_owned: true,
              steam_playtime_minutes: steam.minutes,
              steam_last_played_at: steam.last,
              steam_imported_at: steam.imported,
              is_steam_only: game.id < 0,
            }
          : {}),
      },
    ]
  })
  // PostgREST fills missing columns with null in heterogeneous payloads.
  for (const includeHours of [true, false]) {
    const group = values.filter((row) => 'play_time_hours' in row === includeHours)
    if (group.length) await db.from('user_games').upsert(group, { onConflict: 'user_id,game_id' }).throwOnError()
  }
  return { count: ours.length, cleaned }
}
export function createPlan(owner: string, entries: Entry[]) {
  const items = selected(entries).map((entry) => prepare(owner, entry))
  return { owner, items, offset: 0, added: 0, cleaned: true }
}
export type Plan = ReturnType<typeof createPlan>
export async function save(plan: Plan, signal: AbortSignal, progress: Progress) {
  const { owner, items } = plan
  progress('Guardando juegos', plan.offset, items.length)
  while (plan.offset < items.length) {
    signal.throwIfAborted()
    const batch = items.slice(plan.offset, plan.offset + 25)
    const result = await saveBatch(owner, batch, signal)
    plan.added += result.count
    plan.cleaned &&= result.cleaned
    plan.offset += batch.length
    progress('Guardando juegos', plan.offset, items.length)
  }
  return { added: plan.added, existing: items.length - plan.added, cleaned: plan.cleaned }
}
