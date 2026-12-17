import type { TabPath } from '../../app/navigation'
import type { Row } from '../catalog/model'
import { object, str } from '../catalog/model'
import { uuid } from '../library/profileModel'
import type { Cursor, Notice, Pair, Stats } from './tables'

export function before(cursor: Cursor) {
  // Preserve PostgreSQL microseconds. Millisecond rounding can skip a whole page.
  if (
    !uuid.test(cursor.id) ||
    !/^[-0-9T:.+Z]+$/.test(cursor.created_at) ||
    !Number.isFinite(Date.parse(cursor.created_at))
  )
    throw new Error('Página no válida.')
  return (
    'created_at.lt.' + cursor.created_at + ',and(created_at.eq.' + cursor.created_at + ',id.lt.' + cursor.id + ')'
  )
}
export function pageOf<T extends Cursor>(items: T[], size: number) {
  const last = items.at(-1)
  return { items, next: items.length === size && last ? { id: last.id, created_at: last.created_at } : undefined }
}
export const nameOf = (person: Row) => str(person.display_name) || str(person.username) || 'Perfil no disponible'
export function relationships(owner: string, pairs: Pair[]) {
  const map = new Map<string, Pair>()
  for (const pair of pairs) {
    const other =
      pair.requester_id === owner ? pair.addressee_id : pair.addressee_id === owner ? pair.requester_id : ''
    if (
      other &&
      other !== owner &&
      uuid.test(other) &&
      map.get(other)?.status !== 'accepted' &&
      ['pending', 'accepted'].includes(pair.status)
    )
      map.set(other, pair)
  }
  return map
}
export function destination(item: Notice, tab: TabPath = '/actividad') {
  if (item.type === 'friend_request') return tab + '/amigos?ver=recibidas'
  if (item.type === 'friend_request_accepted' && item.actor_id && uuid.test(item.actor_id))
    return tab + '/' + item.actor_id
  const post = item.post_id,
    review = item.review_id
  const path =
    post && uuid.test(post)
      ? tab + '/post/' + post
      : review && uuid.test(review)
        ? tab + '/resena/' + review
        : ''
  return path && item.comment_id && uuid.test(item.comment_id) ? path + '?comentario=' + item.comment_id : path
}

export type Activity = Cursor & {
  user_id: string
  game_id: number | null
  post_id: string
  action_type: string
  review_id: string | null
  metadata: Row | null
  users: Row | null
  games: Row | null
  review?: Row
  partners?: Row[]
  stats?: Stats
}
export const groupPreviewSize = 8
export type Post = { id: string; items: Activity[]; activities: string[]; previous: string[] }
export const statusOfEvent = (row: Activity) => str(row.metadata?.status) || str(row.review?.status)
export function matchesReview(row: Activity, review: Row, current?: string) {
  return (
    row.user_id === review.user_id &&
    row.game_id === review.game_id &&
    (!current || current === row.post_id) &&
    (row.action_type !== 'status_change' || !row.metadata?.status || row.metadata.status === review.status)
  )
}
// Input is newest first, including across page boundaries. Keep older threads addressable.
export function groupPosts(events: Activity[], mergeDay = true) {
  const posts = new Map<string, Post>()
  const seen = new Set<string>()
  for (const event of events) {
    if (!event.post_id || seen.has(event.id)) continue
    seen.add(event.id)
    let post = posts.get(event.post_id)
    if (!post) {
      post = { id: event.post_id, items: [], activities: [], previous: [] }
      posts.set(post.id, post)
    }
    post.activities.push(event.id)
    const index = post.items.findIndex((r) => r.game_id === event.game_id)
    if (index < 0) {
      post.items.push(event)
    } else if (event.action_type === 'status_change' && post.items[index]!.action_type !== 'status_change') {
      post.items[index] = { ...event, review: event.review ?? post.items[index]!.review }
    }
  }
  if (!mergeDay) return [...posts.values()]
  // Group by server id first. Otherwise a newer change to one game can split a whole batch.
  const result: Post[] = []
  const latest = new Map<string, { post: Post; time: number }>()
  for (const post of posts.values()) {
    const event = post.items[0]!
    const key = event.user_id + '/' + event.game_id
    const time = Date.parse(event.created_at)
    const recent = latest.get(key)
    if (post.items.length === 1 && event.game_id && event.action_type !== 'achievement') {
      if (recent && time <= recent.time && recent.time - time < 86400000) {
        recent.post.previous.push(post.id)
        recent.post.activities.push(...post.activities)
        continue
      }
      latest.set(key, { post, time })
    }
    result.push(post)
  }
  return result
}
export function threaded(comments: Row[]) {
  const byId = new Map(comments.map((c) => [str(c.id), c]))
  const byAuthor = new Map<string, string>()
  const children = new Map<string, string[]>()
  for (const [id, c] of byId) {
    const mention = /^@(\w+)/.exec(str(c.content))?.[1]?.toLowerCase()
    const direct = str(c.parent_comment_id)
    const parent = direct !== id && byId.has(direct) ? direct : mention && byAuthor.get(mention)
    const key = parent && parent !== id && byId.has(parent) ? parent : ''
    const list = children.get(key) ?? []
    list.push(id)
    children.set(key, list)
    const name = str(object(c.users).username)
    if (name) byAuthor.set(name.toLowerCase(), id)
  }
  const output: { comment: Row; depth: number }[] = []
  const visited = new Set<string>()
  // Iterative traversal also keeps malformed cycles and very deep replies finite.
  for (const root of [...(children.get('') ?? []), ...byId.keys()]) {
    const stack = [{ id: root, depth: 0 }]
    while (stack.length) {
      const { id, depth } = stack.pop()!
      if (visited.has(id)) continue
      visited.add(id)
      output.push({ comment: byId.get(id)!, depth })
      for (const child of [...(children.get(id) ?? [])].reverse()) stack.push({ id: child, depth: depth + 1 })
    }
  }
  return output
}
