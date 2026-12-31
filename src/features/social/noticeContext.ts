import { getBackend } from '../../data/backend'
import { missingEventOrder } from './activity'
import { gameId, httpUrl, object, rows, str, type Row } from '../catalog/model'
import type { Notice } from './tables'

// Older notifications can lack the cover, title or comment excerpt. Resolve
// missing data in batches, without making the inbox depend on deleted posts.
export async function noticeContext<T extends Notice>(items: T[], signal: AbortSignal) {
  const posts = new Set<string>()
  const reviews = new Set<string>()
  const games = new Set<number>()
  const comments = new Set<string>()
  for (const item of items) {
    const meta = object(item.metadata)
    if (item.comment_id && !str(meta.comment_snippet)) comments.add(item.comment_id)
    if (httpUrl(meta.game_cover_url) && (str(meta.game_title) || Number(meta.games_count) > 1)) continue
    const id = gameId(meta.game_id)
    if (id) games.add(id)
    else if (item.post_id) posts.add(item.post_id)
    else if (item.review_id) reviews.add(item.review_id)
  }
  if (!posts.size && !reviews.size && !games.size && !comments.size) return items
  const db = getBackend()
  const [events, entries, titles, replies] = await Promise.all([
    posts.size
      ? (async () => {
          const read = (column: 'event_order' | 'id') =>
            db
              .from('activity_feed')
              .select('post_id,games!activity_feed_game_id_fkey(igdb_id,title,cover_url)')
              .in('post_id', [...posts])
              .order('created_at', { ascending: false })
              .order(column, { ascending: false })
              .abortSignal(signal)
          const first = await read('event_order')
          return first.error && missingEventOrder(first.error) ? read('id') : first
        })()
      : null,
    reviews.size ? db.from('reviews').select('id,games(igdb_id,title,cover_url)').in('id', [...reviews]).abortSignal(signal) : null,
    games.size ? db.from('games').select('igdb_id,title,cover_url').in('igdb_id', [...games]).abortSignal(signal) : null,
    comments.size ? db.from('review_comments').select('id,content,image_url,attached_game').in('id', [...comments]).abortSignal(signal) : null,
  ])
  const groups = new Map<string, Map<number, Row>>()
  for (const event of rows(events?.data)) {
    const game = object(event.games)
    const id = gameId(game.igdb_id)
    const post = str(event.post_id)
    if (!id || !post) continue
    const group = groups.get(post) ?? new Map<number, Row>()
    group.set(id, game)
    groups.set(post, group)
  }
  const byReview = new Map(rows(entries?.data).map(row => [row.id, object(row.games)]))
  const byGame = new Map(rows(titles?.data).map(row => [row.igdb_id, row]))
  const byComment = new Map(rows(replies?.data).map(row => [row.id, row]))
  return items.map(item => {
    const meta = object(item.metadata)
    const group = groups.get(item.post_id ?? '')
    const grouped = group && Array.from(group.values())
    const game = byGame.get(gameId(meta.game_id)) ?? grouped?.find(g => httpUrl(g.cover_url)) ?? grouped?.[0] ?? byReview.get(item.review_id)
    const reply = byComment.get(item.comment_id)
    const snippet = str(reply?.content).slice(0, 140) || (reply?.image_url ? 'Foto adjunta' : str(object(reply?.attached_game).title))
    return { ...item, metadata: {
      ...meta,
      game_title: str(meta.game_title) || str(game?.title),
      game_cover_url: httpUrl(meta.game_cover_url) || httpUrl(game?.cover_url),
      games_count: Number(meta.games_count) || group?.size,
      comment_snippet: str(meta.comment_snippet) || snippet,
    } }
  })
}
