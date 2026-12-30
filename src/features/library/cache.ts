import type { QueryClient } from '@tanstack/react-query'

const dependent = new Set([
  'activity',
  'stories',
  'post',
  'review-post',
  'library',
  'profile',
  'profile-reviews',
  'completions',
  'library-game-reviews',
  'library-entry',
  'groups',
  'shelf',
  'friend-review',
  'review-counts',
  'fame',
  'awards',
  'review-page',
  'badges',
  'playing',
  'own-reviews',
  'friends-game',
  'friend-list',
  'anticipated',
  'global-reviews',
])
export function refreshLibrary(client: QueryClient) {
  return client.invalidateQueries({
    queryKey: ['catalog'],
    predicate: (query) => dependent.has(String(query.queryKey[1])),
  })
}

// Las ráfagas de Realtime se consolidan antes de invalidar la caché. Los
// borrados pueden traer solo la clave primaria y obligan a revisar todas las vistas.
export function reviewBatch() {
  const owners = new Map<string, Set<number>>()
  const games = new Set<number>()
  let all = false
  return {
    add(row: { user_id?: unknown; game_id?: unknown }) {
      if (typeof row.user_id !== 'string' || typeof row.game_id !== 'number') {
        all = true
        return
      }
      if (!owners.has(row.user_id)) owners.set(row.user_id, new Set())
      owners.get(row.user_id)!.add(row.game_id)
      games.add(row.game_id)
    },
    matches([, field, first, second]: readonly unknown[]) {
      const name = String(field)
      if (!dependent.has(name)) return false
      if (all) return true
      if (!owners.size) return false
      if (name === 'own-reviews') return owners.get(String(second))?.has(Number(first)) ?? false
      if (name === 'library-game-reviews' || name === 'library-entry')
        return owners.get(String(first))?.has(Number(second)) ?? false
      if (name === 'friends-game' || name === 'friend-review') return games.has(Number(first))
      if (name === 'global-reviews') return true
      return owners.has(String(first))
    },
  }
}
