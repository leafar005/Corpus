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
  'shelf-platforms',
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
