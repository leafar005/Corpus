import type { BrowserContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { first, second } from './supabase'
import { libraryFixture, libraryState } from './library'
import type { Row } from '../../src/features/catalog/model'

export const review = '00000000-0000-4000-8000-000000000101'
export const current = '00000000-0000-4000-8000-000000000102'
export const historical = '00000000-0000-4000-8000-000000000103'
export const comment = '00000000-0000-4000-8000-000000000104'
export const third = '00000000-0000-4000-8000-000000000003'
export const now = new Date().toISOString()
export const earlier = new Date(Date.now() - 2 * 86400000).toISOString()
export function socialState() {
  const state = libraryState()
  const { tables } = state
  tables.users!.push({ id: third, username: 'mar', display_name: 'Mar' })
  tables.friendships = [{ requester_id: second, addressee_id: first, status: 'accepted' }]
  tables.reviews = [
    {
      id: review,
      game_id: 41,
      user_id: second,
      status: 'beaten',
      comment: 'Partida en equipo',
      created_at: now,
      partner_ids: [first],
    },
  ]
  tables.activity_feed = [
    {
      id: randomUUID(),
      user_id: second,
      game_id: 41,
      post_id: current,
      review_id: review,
      action_type: 'status_change',
      metadata: { status: 'beaten' },
      created_at: now,
    },
    {
      id: randomUUID(),
      user_id: second,
      game_id: 41,
      post_id: historical,
      review_id: review,
      action_type: 'status_change',
      metadata: { status: 'playing' },
      created_at: earlier,
    },
    {
      id: randomUUID(),
      user_id: second,
      game_id: 43,
      post_id: historical,
      review_id: null,
      action_type: 'status_change',
      metadata: { status: 'playing' },
      created_at: earlier,
    },
  ]
  tables.review_comments = [
    {
      id: comment,
      user_id: second,
      post_id: historical,
      review_id: review,
      content: 'Hilo del grupo',
      created_at: earlier,
    },
  ]
  tables.notifications = [
    {
      id: randomUUID(),
      recipient_id: first,
      actor_id: second,
      type: 'reply',
      review_id: review,
      post_id: historical,
      comment_id: comment,
      metadata: { comment_snippet: 'Hilo del grupo' },
      created_at: now,
      read_at: null,
    },
  ]
  tables.notification_preferences = []
  tables.story_views = []
  tables.review_likes = []
  tables.feed_posts = [
    { id: current, user_id: second, status: 'beaten' },
    { id: historical, user_id: second, status: 'playing' },
  ]
  return {
    ...state,
    unread: 2,
    calls: [] as string[],
    rejectNext: false,
    implicit: '',
    emit(table: string, type: string, row: Row) {
      for (const conn of state.connections.values()) for (const send of conn.listeners) send(table, type, row)
    },
  }
}
export async function socialFixture(context: BrowserContext, owner = first, state = socialState()) {
  await libraryFixture(context, owner, state)
  const { tables: t, emit } = state
  await context.route(/^https:\/\/supabase\.corpus\.test\/rest\/v1\//, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const name = url.pathname.split('/').at(-1)!
    const p = url.searchParams
    const method = req.method()
    const body = req.postDataJSON() ?? {}
    const ok = (json: unknown) => route.fulfill({ json })
    const reject = () => route.fulfill({ status: 403, json: { message: 'No autorizado' } })
    const jwt = req.headers().authorization?.split('.')[1]
    if (!jwt || JSON.parse(Buffer.from(jwt, 'base64url').toString()).sub !== owner) return reject()
    state.calls.push(name)
    const notices = t.notifications!.filter((n) => n.recipient_id === owner)
    switch (name) {
      case 'get_unread_notifications_count':
        return ok(notices.filter((n) => !n.read_at).length)
      case 'get_unread_activity_summary':
        return ok([{ unread_count: state.unread }])
      case 'mark_activity_read':
        state.unread = 0
        return ok(null)
      case 'mark_notification_read':
      case 'mark_all_notifications_read':
        for (const n of notices)
          if (name === 'mark_all_notifications_read' || n.id === body.p_notification_id) n.read_at = now
        return ok(null)
      case 'get_post_stats':
        return ok(
          body.p_post_ids.map((id: string) => ({
            post_id: id,
            likes_count: t.review_likes!.filter((r) => r.post_id === id).length,
            liked_by_me: t.review_likes!.some((r) => r.post_id === id && r.user_id === owner),
            comments_count: t.review_comments!.filter((r) => r.post_id === id).length,
          })),
        )
      case 'get_review_post_stats':
        return ok([{ review_id: review, post_id: current }])
      case 'current_post_for_review':
        return ok(body.p_review_id === review ? current : state.implicit || null)
      case 'ensure_review_post':
        if (!state.implicit) {
          state.implicit = randomUUID()
          t.feed_posts!.push({ id: state.implicit, review_id: body.p_review_id, status: 'beaten', user_id: second })
        }
        return ok(state.implicit)
      case 'friendships': {
        const table = t.friendships!
        if (method === 'HEAD')
          return route.fulfill({
            headers: {
              'content-range':
                '0-0/' + table.filter((r) => r.status === 'pending' && r.addressee_id === owner).length,
            },
          })
        if (method === 'GET') return ok(table.filter((r) => r.requester_id === owner || r.addressee_id === owner))
        const row: Row =
          method === 'POST'
            ? body
            : table.find((r) => [...p.entries()].every(([key, v]) => !v.startsWith('eq.') || v === 'eq.' + r[key]))
        if (!row || ![row.requester_id, row.addressee_id].includes(owner)) return reject()
        if (method === 'POST') {
          if (row.requester_id !== owner || row.status !== 'pending') return reject()
          table.push(row)
        }
        if (method === 'PATCH') {
          if (row.addressee_id !== owner || row.status !== 'pending') return reject()
          row.status = 'accepted'
        }
        if (method === 'DELETE') table.splice(table.indexOf(row), 1)
        t.v_friend_pairs = table
          .filter((r) => r.status === 'accepted')
          .flatMap((r) => [
            { user_id: r.requester_id, friend_id: r.addressee_id },
            { user_id: r.addressee_id, friend_id: r.requester_id },
          ])
        emit('friendships', method === 'POST' ? 'INSERT' : method === 'PATCH' ? 'UPDATE' : 'DELETE', row)
        return ok(row)
      }
      case 'review_comments':
        if (method === 'POST' && state.rejectNext) {
          state.rejectNext = false
          return reject()
        }
        break
    }
    return route.fallback()
  })
  return state
}
