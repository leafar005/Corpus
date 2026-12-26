import { latestByGame, displayStatus } from '../library/reviewModel'
import type { Row } from './model'
import { getBackend } from '../../data/backend'
import { igdb } from './api'
import { bucketNow, cardFields } from './queries'
import { gameId, games, httpUrl, imageUrl, number, object, rows, str } from './model'

const bundleColumns = 'id,title,store_name,url,end_date,tiers'
function bundle(value: unknown) {
  const b = object(value)
  return { id: String(b.id), title: str(b.title) || 'Bundle', store: str(b.store_name), url: httpUrl(b.url), end: str(b.end_date),
    tiers: rows(b.tiers).map((tier, i) => ({ name: str(tier.name) || 'Nivel ' + (i + 1), items: rows(tier.games) })) }
}
export async function activeBundles(signal: AbortSignal, days?: number) {
  let query = getBackend().from('active_bundles').select(bundleColumns)
  const now = Date.now()
  if (days) query = query.gte('end_date', new Date(now).toISOString()).lte('end_date', new Date(now + days * 86400000).toISOString())
  const { data } = await query.order('end_date', { ascending: true, nullsFirst: false }).limit(50).abortSignal(signal).throwOnError()
  return data.map(bundle).filter(b => !Number.isFinite(Date.parse(b.end)) || Date.parse(b.end) > now)
}
export async function loadBundle(id: string, signal: AbortSignal) {
  const { data } = await getBackend().from('active_bundles').select(bundleColumns).eq('id', id).abortSignal(signal).maybeSingle().throwOnError()
  return data ? bundle(data) : null
}
export async function userBadges(owner: string, signal: AbortSignal) {
  const result = new Map<number, { status: string; rating?: number }>()
  for (let offset = 0; ; offset += 500) {
    const { data } = await getBackend().from('user_games').select('game_id,status,rating').eq('user_id', owner)
      .order('game_id').range(offset, offset + 499).abortSignal(signal).throwOnError()
    for (const row of data) result.set(row.game_id, { status: row.status, rating: number(row.rating) })
    if (data.length < 500) return result
  }
}
export async function playing(owner: string, signal: AbortSignal, references: Promise<Row[]>) {
  const db = getBackend()
  const [profile, items, history] = await Promise.all([
    db.from('users').select('display_name,username').eq('id',owner).abortSignal(signal).maybeSingle().throwOnError(),
    db.from('user_games').select('game_id,games(igdb_id,title,cover_url,release_date,genres,platforms,developer)').eq('user_id',owner).eq('status','playing').limit(100).abortSignal(signal).throwOnError(),
    references,
  ])
  const latest = latestByGame(history)
  const active = (row: Row) => displayStatus(row.status, row.completion_type) === 'playing'
  const records = new Map(rows(items.data).map((row) => [Number(row.game_id), row.games]))
  const missing: number[] = []
  for (const [id, row] of latest) {
    if (!active(row)) records.delete(id)
    else if (!records.has(id) && missing.length < 100) missing.push(id)
  }
  if (missing.length) {
    const { data } = await db.from('games').select('igdb_id,title,cover_url,release_date,genres,platforms,developer')
      .in('igdb_id', missing).abortSignal(signal).throwOnError()
    for (const game of data) records.set(game.igdb_id, game)
  }
  const list = games([...records.values()].slice(0, 100))
  return { name: str(profile.data?.display_name) || str(profile.data?.username), list }
}
export async function playingScenes(ids: number[], signal: AbortSignal) {
  const captures = new Map<number, string[]>()
  if (!ids.length) return captures
  // Let the query distinguish a failed request from a game with no media.
  const enriched = await igdb(
    'fields screenshots.image_id,artworks.image_id; where id = (' + ids.join(',') + '); limit ' + ids.length + ';',
    signal,
  )
  for (const row of enriched) {
    const id = gameId(row.id)
    if (!id) continue
    const urls = (items: unknown) => rows(items).map((item) => imageUrl(item, '1080p')).filter(Boolean)
    captures.set(id, [...urls(row.screenshots).slice(0, 3), ...urls(row.artworks).slice(0, 1)])
  }
  return captures
}
export async function anticipated(signal: AbortSignal, owner?: string, references?: Promise<Row[]>) {
  const fields = cardFields + ',artworks.image_id'
  if (!owner) return games(await igdb('fields ' + fields + '; where first_release_date > ' + bucketNow() + ' & hypes != null; sort hypes desc; limit 4;', signal))
  const [{ data }, history] = await Promise.all([
    getBackend().from('user_games').select('game_id').eq('user_id', owner).eq('status','wishlist').abortSignal(signal).throwOnError(),
    references,
  ])
  const wishes = new Set(data.map(row => row.game_id))
  for (const [id, row] of latestByGame(history ?? [])) {
    if (displayStatus(row.status, row.completion_type) === 'wishlist') wishes.add(id)
    else wishes.delete(id)
  }
  const ids = [...wishes].filter(id => id > 0)
  const result = []
  for (let i = 0; i < ids.length; i += 500) {
    const batch = ids.slice(i, i + 500)
    result.push(...games(await igdb('fields ' + fields + '; where id = (' + batch.join(',') + ') & first_release_date > ' + bucketNow() + '; sort first_release_date asc; limit 500;', signal)))
  }
  return result.sort((a,b) => a.release.localeCompare(b.release))
}
export async function globalReviews(signal: AbortSignal) {
  const { data } = await getBackend().from('stash_community_reviews').select('id,game_id,stash_user_display_name,stash_user_avatar_url,comment,rating,stash_created_at,games(title,cover_url)')
    .eq('source_context','recent_activity_feed').order('stash_created_at',{ ascending:false }).limit(25).abortSignal(signal).throwOnError()
  return rows(data)
}
