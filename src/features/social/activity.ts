import { getBackend } from '../../data/backend'
import type { QueryClient } from '@tanstack/react-query'
import { previewImages } from './previewImages'
import { allPages, reviewFields, assertOwner } from '../library/data'
import { uuid } from '../library/profileModel'
import { str, rows, type Row } from '../catalog/model'
import { before, groupPosts, matchesReview, pageOf, type Activity } from './model'
import type { Cursor } from './tables'
export const activityFields =
  'id,user_id,game_id,action_type,review_id,post_id,metadata,created_at,event_order,users!activity_feed_user_id_fkey(id,username,display_name,avatar_url),games!activity_feed_game_id_fkey(igdb_id,title,cover_url)'
export const legacyActivityFields =
  'id,user_id,game_id,action_type,review_id,post_id,metadata,created_at,users!activity_feed_user_id_fkey(id,username,display_name,avatar_url),games!activity_feed_game_id_fkey(igdb_id,title,cover_url)'
const isTestEnv = () => String(import.meta.env.VITE_SUPABASE_URL ?? '').includes('.corpus.test')
let legacyEventOrder = false
let legacyDirectory = false
export const missingEventOrder = (error: unknown) =>
  Boolean(error && (str((error as Row).code) === '42703' || /\bevent_order\b/.test(str((error as Row).message))))
const missingDirectory = (error: unknown) =>
  Boolean(
    error &&
      (/PGRST205|42P01/.test(str((error as Row).code)) || /\bmember_directory\b/.test(str((error as Row).message))),
  )
export async function directoryByIds(ids: string[], signal: AbortSignal): Promise<Row[]> {
  const db = getBackend()
  const load = (legacy: boolean) =>
    batches(ids, (chunk) =>
      legacy
        ? db.from('users').select('id,username,display_name,avatar_url').in('id', chunk).abortSignal(signal).throwOnError()
        : db.from('member_directory').select('id,username,display_name').in('id', chunk).abortSignal(signal).throwOnError(),
    )
  try {
    return await load(legacyDirectory)
  } catch (error) {
    if (legacyDirectory || !missingDirectory(error)) throw error
    if (!isTestEnv()) legacyDirectory = true
    return load(true)
  }
}
export async function directorySearch(owner: string, needle: string, signal: AbortSignal): Promise<Row[]> {
  const db = getBackend()
  const escaped = '%' + needle.replace(/[\\%_]/g, '\\$&') + '%'
  const load = async (legacy: boolean): Promise<Row[]> => {
    if (legacy) {
      const { data } = await db
        .from('users')
        .select('id,display_name,username,avatar_url,xp')
        .ilike('username', escaped)
        .neq('id', owner)
        .order('xp', { ascending: false })
        .order('username')
        .limit(20)
        .abortSignal(signal)
        .throwOnError()
      return data
    }
    const { data } = await db
      .from('member_directory')
      .select('id,display_name,username')
      .ilike('username', escaped)
      .neq('id', owner)
      .order('username')
      .limit(20)
      .abortSignal(signal)
      .throwOnError()
    return data
  }
  try {
    return await load(legacyDirectory)
  } catch (error) {
    if (legacyDirectory || !missingDirectory(error)) throw error
    if (!isTestEnv()) legacyDirectory = true
    return load(true)
  }
}
const distinct = <T>(values: T[]) => [...new Set(values)]
async function batches<T, R>(values: T[], read: (ids: T[]) => PromiseLike<{ data: R[] }>) {
  const results: R[] = []
  const unique = distinct(values)
  for (let i = 0; i < unique.length; i += 75) results.push(...(await read(unique.slice(i, i + 75))).data)
  return results
}
export async function statsFor(ids: string[], signal: AbortSignal) {
  const stats = await batches(ids, (group) =>
    getBackend().rpc('get_post_stats', { p_post_ids: group }).abortSignal(signal).throwOnError(),
  )
  return new Map(stats.map((item) => [item.post_id, item]))
}
function partnerIds(row?: Row) {
  return Array.isArray(row?.partner_ids) ? row.partner_ids.map(str).filter((id) => uuid.test(id)) : []
}
async function hydrate(data: unknown, signal: AbortSignal) {
  const events = rows(data) as Activity[]
  const db = getBackend()
  const reviewId = (event: Activity) => event.review_id || str(event.metadata?.review_id)
  const ids = events.map(reviewId).filter((id) => uuid.test(id))
  const withGame = events.filter((event) => event.game_id != null)
  const authors = distinct(withGame.map((e) => e.user_id))
  const [stats, reviews, current, played] = await Promise.all([
    statsFor(events.map((e) => e.post_id).filter(Boolean), signal),
    batches(ids, (batch) =>
      db.from('reviews').select(reviewFields).in('id', batch).abortSignal(signal).throwOnError(),
    ),
    batches(ids, (batch) =>
      db.rpc('get_review_post_stats', { p_review_ids: batch }).abortSignal(signal).throwOnError(),
    ),
    batches(authors, (batch) =>
      db
        .from('user_games')
        .select('user_id,game_id,partner_ids')
        .in('user_id', batch)
        .in('game_id', distinct(withGame.filter((e) => batch.includes(e.user_id)).map((e) => e.game_id!)))
        .abortSignal(signal)
        .throwOnError(),
    ),
  ])
  const byReview = new Map(reviews.map((r) => [r.id, r]))
  const canonical = new Map(current.map((r) => [r.review_id, r.post_id]))
  const coops = new Map(played.map((r) => [r.user_id + '/' + r.game_id, partnerIds(r)]))
  const users = await batches([...reviews, ...played].flatMap(partnerIds), (batch) =>
    db
      .from('users')
      .select('id,display_name,username,avatar_url')
      .in('id', batch)
      .abortSignal(signal)
      .throwOnError(),
  )
  const byId = new Map<string, Row>(users.map((p) => [p.id, p]))
  return events.map((event) => {
    const id = reviewId(event)
    const review = byReview.get(id)
    const superseded = !!review && !matchesReview(event, review, canonical.get(id) ?? undefined)
    const ids = superseded
      ? []
      : partnerIds(review).length
        ? partnerIds(review)
        : (coops.get(event.user_id + '/' + event.game_id) ?? [])
    return {
      ...event,
      review: superseded ? undefined : review,
      stats: stats.get(event.post_id),
      partners: rows(ids.map((id) => byId.get(id))),
    }
  })
}
export async function activityPage(cursor: Cursor | null, signal: AbortSignal, client: QueryClient) {
  const run = async (withOrder: boolean) => {
    let query = getBackend()
      .from('activity_feed')
      .select(withOrder ? activityFields : legacyActivityFields)
    if (cursor) {
      query = query.or(before(withOrder ? cursor : { id: cursor.id, created_at: cursor.created_at }))
    }
    const { data } = await query
      .order('created_at', { ascending: false })
      .order(withOrder ? 'event_order' : 'id', { ascending: false })
      .limit(30)
      .abortSignal(signal)
      .throwOnError()
    return data
  }
  let data
  try {
    data = await run(!legacyEventOrder)
  } catch (error) {
    if (legacyEventOrder || !missingEventOrder(error)) throw error
    if (!isTestEnv()) legacyEventOrder = true
    data = await run(false)
  }
  if (!cursor) previewImages(client, rows(data))
  return pageOf(await hydrate(data, signal), 30)
}
export async function postById(id: string, signal: AbortSignal, client: QueryClient) {
  const load = (withOrder: boolean) =>
    allPages((a, b) =>
      getBackend()
        .from('activity_feed')
        .select(withOrder ? activityFields : legacyActivityFields)
        .eq('post_id', id)
        .order('created_at', { ascending: false })
        .order(withOrder ? 'event_order' : 'id', { ascending: false })
        .range(a, b)
        .abortSignal(signal),
    )
  let data
  try {
    data = await load(!legacyEventOrder)
  } catch (error) {
    if (legacyEventOrder || !missingEventOrder(error)) throw error
    if (!isTestEnv()) legacyEventOrder = true
    data = await load(false)
  }
  if (data.length) {
    previewImages(client, data)
    return groupPosts(await hydrate(data, signal), false).find((p) => p.id === id) ?? null
  }
  // Implicit posts and posts outside the viewer's feed still have a public thread.
  const { data: post } = await getBackend()
    .from('feed_posts')
    .select('id,user_id,status,review_id,created_at,users(id,username,display_name,avatar_url)')
    .eq('id', id)
    .abortSignal(signal)
    .maybeSingle()
    .throwOnError()
  if (!post) return null
  if (post.review_id) {
    const { data: review } = await getBackend()
      .from('reviews')
      .select('id,user_id,game_id,games(igdb_id,title,cover_url)')
      .eq('id', post.review_id)
      .abortSignal(signal)
      .maybeSingle()
      .throwOnError()
    if (review) {
      const event = {
        ...post,
        post_id: id,
        game_id: review.game_id,
        games: review.games,
        metadata: { status: post.status },
        action_type: 'status_change',
      }
      return groupPosts(await hydrate([event], signal), false)[0] ?? null
    }
  }
  const fallback: Activity = {
    ...post,
    post_id: id,
    game_id: null,
    users: post.users as unknown as Row,
    games: null,
    metadata: { status: post.status },
    action_type: 'status_change',
  }
  return { id, items: [fallback], activities: [], previous: [] }
}
const storyLifetime = 7 * 86400000
export async function stories(owner: string, ids: string[], signal: AbortSignal) {
  const now = Date.now()
  const since = new Date(now - storyLifetime).toISOString()
  const db = getBackend()
  const recent = await batches(ids, async (batch) => {
    const data: Row[] = []
    let remaining = batch
    // A very active friend can fill the page before anyone else's stories appear.
    while (remaining.length) {
      const limit = Math.min(300, Math.max(50, remaining.length * 10))
      const fetchPage = async (withOrder: boolean): Promise<Row[]> => {
        const query = withOrder
          ? db.from('activity_feed').select(activityFields)
          : db.from('activity_feed').select(legacyActivityFields)
        const { data: page } = await query
          .in('user_id', remaining)
          .gt('created_at', since)
          .lte('created_at', new Date(now).toISOString())
          .order('created_at', { ascending: false })
          .order(withOrder ? 'event_order' : 'id', { ascending: false })
          .limit(limit)
          .abortSignal(signal)
          .throwOnError()
        return rows(page)
      }
      let page
      try {
        page = await fetchPage(!legacyEventOrder)
      } catch (error) {
        if (legacyEventOrder || !missingEventOrder(error)) throw error
        if (!isTestEnv()) legacyEventOrder = true
        page = await fetchPage(false)
      }
      data.push(...page)
      if (page.length < limit) break
      const found = new Set(page.map((entry) => entry.user_id))
      const missing = remaining.filter((id) => !found.has(id))
      if (missing.length === remaining.length) break
      remaining = missing
    }
    return { data }
  })
  const [events, views] = await Promise.all([
    hydrate(recent, signal),
    batches(
      recent.map((e) => str(e.id)),
      (batch) =>
        db
          .from('story_views')
          .select('activity_id')
          .eq('user_id', owner)
          .in('activity_id', batch)
          .abortSignal(signal)
          .throwOnError(),
    ),
  ])
  return { events, viewed: new Set(views.map((v) => v.activity_id)) }
}

export function activeStories(data: Awaited<ReturnType<typeof stories>>, now: number) {
  const grouped = new Map<string, Activity[]>()
  let expires = Infinity
  for (const event of data.events) {
    const created = Date.parse(event.created_at)
    if (!(created <= now && created + storyLifetime > now)) continue
    expires = Math.min(expires, created + storyLifetime)
    const list = grouped.get(event.user_id) ?? []
    list.push(event)
    grouped.set(event.user_id, list)
  }
  return {
    posts: new Map(
      [...grouped].map(([key, list]) => [
        key,
        groupPosts(list.map((e) => (e.post_id ? e : { ...e, post_id: 'activity/' + e.id })))
          .slice(0, 15)
          .reverse(),
      ]),
    ),
    viewed: data.viewed,
    expires,
  }
}
export async function viewSlide(owner: string, ids: string[]) {
  await assertOwner(owner)
  await getBackend()
    .from('story_views')
    .upsert(
      ids.map((activity_id) => ({ user_id: owner, activity_id })),
      { onConflict: 'user_id,activity_id', ignoreDuplicates: true },
    )
    .throwOnError()
}
