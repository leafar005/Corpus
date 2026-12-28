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
    review: { ...values, id: key, created_at: created },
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
}
async function saveBatch(owner: string, batch: Item[], signal: AbortSignal) {
  await assertOwner(owner)
  signal.throwIfAborted()
  await catalog(batch, signal)
  await assertOwner(owner)
  signal.throwIfAborted()
  // Finish a started transaction even when the user cancels the next batch.
  const db = getBackend()
  const { data: count } = await db.rpc('import_library_batch', {
    p_owner: owner,
    p_items: batch.map(({ review, game, steam }) => ({ review, steam, cover: game.cover })),
  }).throwOnError()
  // Detect unexpected triggers on an older deployment without deleting manual activity.
  const check = await db.from('activity_feed').select('review_id').eq('user_id', owner)
    .in('review_id', batch.map(i => i.review.id)).limit(1)
  return { count, cleaned: !check.error && check.data.length === 0 }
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
