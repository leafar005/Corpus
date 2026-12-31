import type { TabPath } from '../../app/navigation'
import type { Row } from '../catalog/model'
import { gameId, object, str } from '../catalog/model'
import { uuid } from '../library/profileModel'
import { createdAt } from '../library/reviewModel'
import type { Cursor, Notice, Pair, Stats } from './tables'

export const maxCommentLength = 500
export function commentText(text: string, username?: string) {
  const message = ((username ? '@' + username + ' ' : '') + text.trim()).trim()
  // char_length de PostgreSQL cuenta puntos de código, no unidades UTF-16.
  return { message, remaining: maxCommentLength - Array.from(message).length }
}

export function before(cursor: Cursor) {
  // Preserve PostgreSQL microseconds. Millisecond rounding can skip a whole page.
  if (
    !uuid.test(cursor.id) ||
    !/^[-0-9T:.+Z]+$/.test(cursor.created_at) ||
    !Number.isFinite(Date.parse(cursor.created_at)) ||
    (cursor.event_order !== undefined && (!Number.isSafeInteger(cursor.event_order) || cursor.event_order < 1))
  )
    throw new Error('Página no válida.')
  const tie = cursor.event_order === undefined ? 'id.lt.' + cursor.id : 'event_order.lt.' + cursor.event_order
  return 'created_at.lt.' + cursor.created_at + ',and(created_at.eq.' + cursor.created_at + ',' + tie + ')'
}
export function pageOf<T extends Cursor>(items: T[], size: number) {
  const last = items.at(-1)
  const next = items.length === size && last
    ? { id: last.id, created_at: last.created_at, event_order: last.event_order }
    : undefined
  return { items, next }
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
  const meta = object(item.metadata)
  if (item.type === 'new_bundle' || item.type === 'bundle_expiring') {
    const bundleId = str(meta.bundle_id)
    if (/^[a-z0-9_-]{1,160}$/i.test(bundleId)) return '/buscar/bundle/' + encodeURIComponent(bundleId)
    const bundleTitle = str(meta.bundle_title).slice(0, 256)
    return bundleTitle ? '/buscar?' + new URLSearchParams({ oferta: bundleTitle }) : '/buscar'
  }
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
  if (path) return item.comment_id && uuid.test(item.comment_id) ? path + '?comentario=' + item.comment_id : path
  const gid = gameId(meta.game_id)
  if (gid && (item.type === 'wishlist_release' || item.type === 'game_release' || gid > 0)) {
    return '/buscar/' + gid
  }
  return ''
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
export const verbs = {
  playing: 'está jugando a',
  beaten: 'ha completado',
  completed: 'ha conseguido el platino de',
  abandoned: 'ha dejado',
  wishlist: 'ha añadido a su wishlist',
  to_play: 'tiene pendiente',
  on_hold: 'ha pausado',
}

const relativeTime = new Intl.RelativeTimeFormat('es', { numeric: 'always' })

export function activityAge(value: string, now = Date.now()) {
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return ''
  const minutes = Math.floor((now - parsed) / 60000)
  if (minutes < 1) return 'ahora'
  if (minutes < 60) return relativeTime.format(-minutes, 'minute')
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return relativeTime.format(-hours, 'hour')
  const days = Math.floor(hours / 24)
  if (days < 7) return relativeTime.format(-days, 'day')
  if (days < 30) return relativeTime.format(-Math.floor(days / 7), 'week')
  if (days < 365) return relativeTime.format(-Math.floor(days / 30), 'month')
  return relativeTime.format(-Math.floor(days / 365), 'year')
}

export const statusOfEvent = (row: Activity) => str(row.metadata?.status) || str(row.review?.status)
export function matchesReview(row: Activity, review: Row, current?: string) {
  return (
    row.user_id === review.user_id &&
    row.game_id === review.game_id &&
    (!current || current === row.post_id) &&
    (row.action_type !== 'status_change' || !row.metadata?.status || row.metadata.status === review.status)
  )
}
// La secuencia de Postgres decide qué hilo es vigente incluso si se juntan
// páginas que se solapan. Las notificaciones siguen usando su propio UUID.
export function groupPosts(events: Activity[], mergeDay = true) {
  const posts = new Map<string, Post>()
  const seen = new Set<string>()
  const ordered = [...events].sort((a, b) =>
    createdAt(b) - createdAt(a) || (b.event_order ?? 0) - (a.event_order ?? 0))
  for (const event of ordered) {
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
export function splitMentions(text: string): { text: string; mention: boolean }[] {
  const parts: { text: string; mention: boolean }[] = []
  const pattern = /(^|[^\w.@+-])(@[a-zA-Z0-9_.-]*[a-zA-Z0-9_-])/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const start = (match.index ?? 0) + match[1]!.length
    if (start > last) parts.push({ text: text.slice(last, start), mention: false })
    parts.push({ text: match[2]!, mention: true })
    last = start + match[2]!.length
  }
  if (last < text.length) parts.push({ text: text.slice(last), mention: false })
  return parts
}
export function threaded(comments: Row[]) {
  const byId = new Map(comments.map((c) => [str(c.id), c]))
  const byAuthor = new Map<string, { id: string; date: number; prior?: string }>()
  const children = new Map<string, string[]>()
  const ordered = [...byId].map(([id, c]) => ({ id, c, date: createdAt(c) }))
    .sort((a, b) => a.date - b.date)
  for (const { id, c, date } of ordered) {
    const rawMention = /^@([a-zA-Z0-9_.-]+)/.exec(str(c.content))?.[1]?.toLowerCase()
    const mentioned =
      rawMention && (byAuthor.get(rawMention) ?? byAuthor.get(rawMention.replace(/\.+$/, '')))
    // A mention in a legacy comment can only refer to an earlier message.
    // Without timestamps, preserve the order supplied by the caller.
    const mentionId = mentioned && (mentioned.date === date && Number.isFinite(date) ? mentioned.prior : mentioned.id)
    const direct = str(c.parent_comment_id)
    const parent = direct !== id && byId.has(direct) ? direct : mentionId
    const key = parent && parent !== id && byId.has(parent) ? parent : ''
    const list = children.get(key) ?? []
    list.push(id)
    children.set(key, list)
    const name = str(object(c.users).username).toLowerCase()
    if (name) {
      const last = byAuthor.get(name)
      byAuthor.set(name, { id, date, prior: last?.date === date ? last.prior : last?.id })
    }
  }
  const output: { comment: Row; depth: number; replyTo: string }[] = []
  const visited = new Set<string>()
  // Iterative traversal also keeps malformed cycles and very deep replies finite.
  for (const root of [...(children.get('') ?? []), ...byId.keys()]) {
    const stack = [{ id: root, depth: 0, replyTo: '' }]
    while (stack.length) {
      const { id, depth, replyTo } = stack.pop()!
      if (visited.has(id)) continue
      visited.add(id)
      const comment = byId.get(id)!
      output.push({ comment, depth, replyTo })
      const username = str(object(comment.users).username)
      for (const child of [...(children.get(id) ?? [])].reverse())
        stack.push({ id: child, depth: depth + 1, replyTo: username })
    }
  }
  return output
}
