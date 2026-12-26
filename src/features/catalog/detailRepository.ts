import { getBackend } from '../../data/backend'
import { CatalogError, edge, igdb } from './api'
import { gameId, games, number, object, rows, str } from './model'
import type { Game, Row } from './model'
import { cardFields } from './queries'

export function recent(value: unknown, hours: number) {
  const elapsed = Date.now() - Date.parse(str(value))
  return elapsed >= 0 && elapsed < hours * 3600000
}
export async function backfill(game: Game, stored: Row | null, signal: AbortSignal) {
  if (game.id <= 0 || !stored || (!game.cover && !game.platforms.length)) return null
  if (
    stored.cover_url &&
    Array.isArray(stored.platforms) &&
    stored.platforms.length &&
    Array.isArray(stored.genres) &&
    stored.genres.length &&
    stored.developer &&
    !['Desconocido', 'Desarrollador desconocido'].includes(str(stored.developer))
  )
    return null
  const fields = {
    igdb_id: game.id,
    cover_url: game.cover,
    release_date: game.release,
    summary: game.summary,
    developer: game.developer.name,
    genres: game.genres,
    themes: game.themes,
    game_modes: game.modes,
    platforms: game.platforms,
    player_perspectives: game.perspectives,
    category: game.category,
  }
  const payload = Object.fromEntries(
    Object.entries(fields).filter(([, v]) => (Array.isArray(v) ? v.length : v !== '')),
  )
  return edge('igdb-proxy', { endpoint: 'backfill_game', game: payload }, signal)
}
export async function related(game: Game, signal: AbortSignal) {
  const listed = [
    game.parent,
    game.version,
    ...(Array.isArray(game.raw.remakes) ? game.raw.remakes : []),
    ...(Array.isArray(game.raw.remasters) ? game.raw.remasters : []),
  ]
    .map(gameId)
    .filter((id): id is number => id !== undefined && id > 0 && id !== game.id)
  const id = game.id
  const conditions = ['(parent_game = ' + id + ')', '(version_parent = ' + id + ')', '(bundles = ' + id + ')']
  if (listed.length) conditions.push('(id = (' + [...new Set(listed)].join(',') + '))')
  return games(
    await igdb(
      'fields ' +
        cardFields +
        '; where ' +
        conditions.join(' | ') +
        '; sort first_release_date asc; limit 100;',
      signal,
    ),
  )
}
export async function meta(game: Game, signal: AbortSignal) {
  const raw = game.raw
  const userScore = number(raw.metacritic_user_score)
  const cached = {
    metascore: number(raw.metacritic_score),
    user_score: userScore !== undefined && userScore > 10 ? userScore / 10 : userScore,
    url: raw.metacritic_url,
    critic_review_count: number(raw.metacritic_critic_count),
    user_rating_count: number(raw.metacritic_user_rating_count),
  }
  if (
    game.id <= 0 ||
    ((cached.metascore != null || cached.user_score != null) && recent(raw.metacritic_updated_at, 720))
  )
    return cached as Row
  try {
    const fresh = object(
      await edge(
        'get-metacritic-score',
        {
          gameId: String(game.id),
          gameTitle: game.title,
          ...(raw.metacritic_slug ? { metacriticSlug: raw.metacritic_slug } : {}),
        },
        signal,
      ),
    )
    const score = number(fresh.user_score)
    return {
      metascore: number(fresh.metascore) ?? cached.metascore,
      user_score: score == null ? cached.user_score : score > 10 ? score / 10 : score,
      url: str(fresh.url) || cached.url,
      critic_review_count: number(fresh.critic_review_count) ?? cached.critic_review_count,
      user_rating_count: number(fresh.user_rating_count) ?? cached.user_rating_count,
    }
  } catch (error) {
    signal.throwIfAborted()
    if (cached.metascore != null || cached.user_score != null) return cached
    if (error instanceof CatalogError && (error.status === 400 || error.status === 404)) return cached
    throw error
  }
}
export async function timeToBeat(game: Game, source: string, signal: AbortSignal) {
  if (game.id <= 0) return null
  if (source === 'duracionde') {
    let cached = object(game.raw.duracionde_time)
    if (typeof game.raw.duracionde_time === 'string') {
      try {
        cached = object(JSON.parse(game.raw.duracionde_time))
      } catch {
        cached = {}
      }
    }
    if (!recent(cached.checked_at, 720)) {
      try {
        cached = object(await edge('fetch-duracionde-time', { igdb_id: game.id, title: game.title }, signal))
      } catch {
        signal.throwIfAborted()
        cached = {}
      }
    }
    if (
      cached.found !== false &&
      [cached.main, cached.main_extra, cached.completionist].some((v) => typeof v === 'number')
    ) {
      return { source: 'Duración de', values: [cached.main, cached.main_extra, cached.completionist] }
    }
  }
  const [ttb] = await igdb(
    'fields *; where game_id = ' + game.id + '; limit 1;',
    signal,
    'game_time_to_beats',
  )
  return ttb
    ? {
        source: 'IGDB',
        values: [ttb.hastily, ttb.normally, ttb.completely].map((v) =>
          typeof v === 'number' ? v / 3600 : null,
        ),
      }
    : null
}
export async function ownReviews(id: number, owner: string, signal: AbortSignal) {
  const { data } = await getBackend()
    .from('reviews')
    .select(
      'id,comment,rating,platform,play_time_hours,status,completion_type,created_at',
    )
    .eq('user_id', owner)
    .eq('game_id', id)
    .order('created_at', { ascending: false, nullsFirst: false })
    .order('id', { ascending: false })
    .limit(200)
    .abortSignal(signal)
    .throwOnError()
  return rows(data)
}
export async function friendIds(owner: string, signal: AbortSignal) {
  const db = getBackend()
  const pairs = await db
    .from('v_friend_pairs')
    .select('friend_id')
    .eq('user_id', owner)
    .limit(1000)
    .abortSignal(signal)
  let ids = (pairs.data ?? []).map((r) => r.friend_id)
  if (pairs.error) {
    signal.throwIfAborted()
    const [sent, received] = await Promise.all([
      db
        .from('friendships')
        .select('addressee_id')
        .eq('requester_id', owner)
        .eq('status', 'accepted')
        .limit(1000)
        .abortSignal(signal)
        .throwOnError(),
      db
        .from('friendships')
        .select('requester_id')
        .eq('addressee_id', owner)
        .eq('status', 'accepted')
        .limit(1000)
        .abortSignal(signal)
        .throwOnError(),
    ])
    ids = [...new Set([...sent.data.map((r) => r.addressee_id), ...received.data.map((r) => r.requester_id)])]
  }
  return ids
}
export async function friendsWithGame(id: number, owner: string, signal: AbortSignal) {
  const ids = await friendIds(owner, signal)
  if (!ids.length) return []
  const { data } = await getBackend()
    .from('user_games')
    .select('status,rating,users!user_games_user_id_fkey(id,username,display_name,avatar_url)')
    .eq('game_id', id)
    .in('user_id', ids)
    .limit(500)
    .abortSignal(signal)
    .throwOnError()
  const owners = rows(data)
  const latest = new Map<string, Row>()
  for (let offset = 0; offset < owners.length; offset += 75) {
    const batch = owners.slice(offset, offset + 75).map((row) => str(object(row.users).id)).filter(Boolean)
    if (!batch.length) continue
    for (let start = 0; ; start += 500) {
      const result = await getBackend().from('reviews')
        .select('user_id,status,rating,completion_type')
        .eq('game_id', id).in('user_id', batch)
        .order('created_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false })
        .range(start, start + 499).abortSignal(signal).throwOnError()
      for (const row of result.data) if (!latest.has(row.user_id)) latest.set(row.user_id, row)
      if (result.data.length < 500) break
    }
  }
  return owners.map((row): Row => ({ ...row, ...latest.get(str(object(row.users).id)) }))
    .filter((row) => row.status !== 'wishlist' && row.status !== 'abandoned')
}
export async function friendReview(game: number, friend: string, signal: AbortSignal) {
  const result = await getBackend().from('reviews').select('id').eq('user_id', friend).eq('game_id', game)
    .order('created_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false })
    .limit(1)
    .abortSignal(signal)
    .maybeSingle()
    .throwOnError()
  return result.data?.id ?? null
}
export async function stashStats(
  id: number,
  signal: AbortSignal,
  onFresh?: (fresh: Row | null) => void,
) {
  const read = () =>
    getBackend()
      .from('stash_game_stats')
      .select('stash_rating,want_count,playing_count,played_count,reviews_count,last_stats_checked_at')
      .eq('game_id', id)
      .abortSignal(signal)
      .maybeSingle()
      .throwOnError()
  const { data } = await read()
  if (recent(data?.last_stats_checked_at, 6)) return data
  if (data) {
    void (async () => {
      try {
        await edge('fetch-stash-game-stats', { igdb_id: id }, signal)
        const fresh = (await read()).data
        if (fresh) onFresh?.(fresh)
      } catch {
        /* Keep cached stats on background refresh failure. */
      }
    })()
    return data
  }
  await edge('fetch-stash-game-stats', { igdb_id: id }, signal)
  return (await read()).data
}
export async function stashReviews(
  id: number,
  signal: AbortSignal,
  onFresh?: (fresh: Row[]) => void,
) {
  const db = getBackend()
  const read = () =>
    db
      .from('stash_community_reviews')
      .select('id,game_id,stash_user_display_name,stash_user_avatar_url,comment,rating,stash_created_at')
      .eq('game_id', id)
      .order('stash_created_at', { ascending: false })
      .limit(20)
      .abortSignal(signal)
      .throwOnError()
  const [cached, sync] = await Promise.all([
    read(),
    db
      .from('stash_sync_metadata')
      .select('last_checked_at')
      .eq('game_id', id)
      .abortSignal(signal)
      .maybeSingle()
      .throwOnError(),
  ])
  if (recent(sync.data?.last_checked_at, 7 * 24)) return rows(cached.data)
  if (cached.data.length) {
    void (async () => {
      try {
        await edge('fetch-stash-reviews', { igdb_id: id }, signal)
        onFresh?.(rows((await read()).data))
      } catch {
        /* Keep cached reviews on background refresh failure. */
      }
    })()
    return rows(cached.data)
  }
  await edge('fetch-stash-reviews', { igdb_id: id }, signal)
  return rows((await read()).data)
}
