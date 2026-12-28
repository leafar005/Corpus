import { describe, it, expect } from 'vitest'
import {
  before,
  pageOf,
  groupPosts,
  threaded,
  relationships,
  destination,
  matchesReview,
  nameOf,
  splitMentions,
  type Activity,
} from '../../src/features/social/model'
import type { Notice } from '../../src/features/social/tables'

const a = '00000000-0000-4000-8000-000000000001',
  b = '00000000-0000-4000-8000-000000000002',
  c = '00000000-0000-4000-8000-000000000003'
const event: Activity = {
  id: a,
  created_at: '2026-03-15T12:15:00.001247+00:00',
  game_id: 9,
  user_id: a,
  post_id: a,
  review_id: b,
  metadata: { status: 'playing' },
  action_type: 'status_change',
  users: null,
  games: null,
}
const notification: Notice = {
  id: a,
  recipient_id: a,
  actor_id: b,
  review_id: b,
  post_id: a,
  comment_id: c,
  created_at: event.created_at,
  read_at: null,
  metadata: null,
  type: 'reply',
}
describe('Identidad y orden de las publicaciones', () => {
  it('preserva microsegundos e id de la última fila aunque el grupo tenga una sola tarjeta', () => {
    const last = { ...event, id: b, game_id: 10 }
    const page = pageOf([event, last], 2)
    expect(groupPosts(page.items)).toHaveLength(1)
    expect(before(page.next!)).toBe(
      'created_at.lt.' + event.created_at + ',and(created_at.eq.' + event.created_at + ',id.lt.' + b + ')',
    )
    expect(pageOf([event], 2).next).toBeUndefined()
    expect(() => before({ ...event, id: 'id,in.()' })).toThrow()
    expect(() => before({ ...event, created_at: event.created_at + ',id.eq.x' })).toThrow()
  })
  it('reconstruye los grupos aun con solapamiento de páginas y cambios recientes', () => {
    const older = { ...event, id: b, post_id: b }
    const list = groupPosts([event, older, older, { ...older, id: c, game_id: 10 }])
    expect(list.map((p) => p.activities)).toEqual([[a], [b, c]])
    expect(list[0]!.previous).toEqual([])
  })
  it('conserva el hilo anterior durante 24 horas y separa una partida de otro día', () => {
    const list = groupPosts([
      event,
      { ...event, id: b, post_id: b, created_at: '2026-03-14T13:00:00Z' },
      { ...event, id: c, post_id: c, created_at: '2026-03-14T12:00:00Z' },
    ])
    expect(list.map((p) => p.id)).toEqual([a, c])
    expect(list[0]!.previous).toEqual([b])
    expect(matchesReview(event, { user_id: a, game_id: 9, status: 'playing' }, a)).toBe(true)
    expect(matchesReview(event, { user_id: a, game_id: 9, status: 'beaten' }, a)).toBe(false)
    expect(matchesReview(event, { user_id: a, game_id: 9, status: 'playing' }, b)).toBe(false)
  })
  it('respeta la mención heredada, los padres explícitos y las respuestas anidadas', () => {
    const items = [
      { id: 'one', users: { username: 'ana' } },
      { id: 'two', users: { username: 'luis' } },
      { id: 'three', content: '@Ana hola' },
      { id: 'four', parent_comment_id: 'three', content: '@luis hola' },
      { id: 'five', content: '@ausente' },
    ]
    expect(threaded(items).map(({ comment, depth }) => [comment.id, depth])).toEqual([
      ['one', 0],
      ['three', 1],
      ['four', 2],
      ['two', 0],
      ['five', 0],
    ])
  })
  it('ordena respuestas, respeta el padre explícito y no infiere menciones simultáneas', () => {
    const time = '2026-01-02T03:04:05.000002Z'
    const result = threaded([
      { id: 'later', users: { username: 'ana' }, created_at: time },
      { id: 'reply', content: '@Ana hola', created_at: time },
      { id: 'first', users: { username: 'Ana' }, created_at: '2026-01-02T03:04:05.000001Z' },
      { id: 'other', users: { username: 'Luis' }, created_at: time },
      { id: 'explicit', parent_comment_id: 'other', content: '@ana hola', created_at: time },
    ])
    expect(result.map(({ comment, replyTo }) => [comment.id, replyTo])).toEqual([
      ['first', ''], ['reply', 'Ana'], ['later', ''], ['other', ''], ['explicit', 'Luis'],
    ])
  })
  it('un ciclo de comentarios no bloquea la visualización del resto', () => {
    expect(
      threaded([
        { id: 'one', parent_comment_id: 'two' },
        { id: 'two', parent_comment_id: 'one' },
        { id: 'three' },
      ]).map((x) => x.comment.id),
    ).toEqual(['three', 'one', 'two'])
  })
  it('usa la publicación de la notificación antes que la reseña y valida los enlaces', () => {
    expect(destination(notification)).toBe('/actividad/post/' + a + '?comentario=' + c)
    expect(destination({ ...notification, post_id: null })).toBe('/actividad/resena/' + b + '?comentario=' + c)
    expect(destination({ ...notification, post_id: null, review_id: '../' })).toBe('')
    expect(destination({ ...notification, type: 'friend_request' })).toBe('/actividad/amigos?ver=recibidas')
    expect(destination({ ...notification, type: 'friend_request_accepted' })).toBe('/actividad/' + b)
  })
  it('descarta relaciones de terceros y conserva perfiles incompletos', () => {
    const pairs = relationships(a, [
      { requester_id: a, addressee_id: b, status: 'accepted' },
      { requester_id: b, addressee_id: a, status: 'pending' },
      { requester_id: c, addressee_id: b, status: 'accepted' },
    ])
    expect(pairs.size).toBe(1)
    expect(pairs.get(b)?.status).toBe('accepted')
    expect(nameOf({ display_name: null, username: 'ana' })).toBe('ana')
    expect(nameOf({})).toBe('Perfil no disponible')
  })
  it('admite puntos y guiones en menciones sin resaltar correos electrónicos', () => {
    const items = [
      { id: 'one', users: { username: 'ana.garcia-1' } },
      { id: 'two', content: '@ana.garcia-1 hola' },
    ]
    expect(threaded(items).map(({ comment, depth }) => [comment.id, depth])).toEqual([
      ['one', 0],
      ['two', 1],
    ])
    expect(splitMentions('Hola @ana.garcia-1. Escribe a user@domain.com')).toEqual([
      { text: 'Hola ', mention: false },
      { text: '@ana.garcia-1', mention: true },
      { text: '. Escribe a user@domain.com', mention: false },
    ])
  })
})
