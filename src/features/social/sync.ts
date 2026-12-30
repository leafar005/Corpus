import { useEffect, useRef, useState } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { getBackend } from '../../data/backend'
import { useRead } from '../catalog/CatalogUI'
import { assertOwner } from '../library/data'
import { reviewBatch } from '../library/cache'
import { useAccount } from '../account/AccountLayout'
import type { RealtimeChannel } from '@supabase/supabase-js'

const scopes = {
  friends: [
    'presence',
    'private-media',
    'pending-users',
    'comments',
    'requests',
    'relationships',
    'friend-list',
    'friends-game',
    'stories',
    'activity',
    'activity-count',
    'post',
  ],
  notices: ['notices', 'notice-count'],
  feed: [
    'friend-review',
    'review-counts',
    'activity-count',
    'activity',
    'stories',
    'post',
    'review-page',
    'review-post',
  ],
  threads: ['review-counts', 'comments', 'activity', 'post', 'stories', 'review-post'],
  settings: ['notification-settings'],
}
type Scope = keyof typeof scopes
export function refresh(client: QueryClient, ...names: Scope[]) {
  return invalidate(client, names, reviewBatch())
}
function invalidate(client: QueryClient, names: Scope[], changes: ReturnType<typeof reviewBatch>) {
  // Al reanudar o al cambiar una amistad, también puede cambiar la visibilidad.
  if (names.includes('friends')) changes.add({})
  const keys = new Set(names.flatMap((name) => scopes[name]))
  return client.invalidateQueries({
    queryKey: ['catalog'],
    predicate: (q) => keys.has(String(q.queryKey[1])) || changes.matches(q.queryKey),
  })
}
export function SocialSync({ owner }: { owner: string }) {
  const client = useQueryClient()
  useEffect(() => {
    let active = true
    let subscription: RealtimeChannel | undefined
    const queued = new Set<Scope>()
    let changes = reviewBatch()
    let connected = false
    let timer: number | undefined
    let lastFlush = 0
    function flush() {
      timer = undefined
      if (!active || document.visibilityState !== 'visible') return
      lastFlush = Date.now()
      void invalidate(client, [...queued], changes)
      changes = reviewBatch()
      queued.clear()
    }
    function schedule(...names: Scope[]) {
      if (!active) return
      names.forEach((name) => queued.add(name))
      if (document.visibilityState !== 'visible') return
      if (timer === undefined) {
        const delay = Date.now() - lastFlush < 1500 ? 1200 : 120
        timer = window.setTimeout(flush, delay)
      }
    }
    function resume() {
      if (document.visibilityState === 'visible')
        schedule('friends', 'feed', 'notices', 'threads', 'settings')
    }
    queueMicrotask(() => {
      if (!active) return
      subscription = getBackend()
        .channel('social-' + owner)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'activity_feed' }, () =>
          schedule('feed'),
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, ({ new: next, old }) => {
          changes.add('user_id' in next ? next : old)
          schedule('feed')
        })
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'friendships' },
          ({ new: next, old }) => {
            const row: Partial<{ requester_id: string; addressee_id: string }> =
              'requester_id' in next ? next : old
            if (!('requester_id' in row) || row.requester_id === owner || row.addressee_id === owner)
              schedule('friends', 'notices')
          },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications', filter: 'recipient_id=eq.' + owner },
          ({ eventType }) => {
            schedule('notices')
            if (eventType !== 'UPDATE') schedule('threads')
          },
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            if (connected) resume()
            connected = true
          }
        })
    })
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('online', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
      window.removeEventListener('pageshow', resume)
      if (subscription) void getBackend().removeChannel(subscription)
    }
  }, [client, owner])
  return null
}
export function useCounts(owner: string) {
  const activity = useRead(
    'activity-count',
    [owner],
    async (signal) => {
      const { data } = await getBackend()
        .rpc('get_unread_activity_summary')
        .abortSignal(signal)
        .throwOnError()
      return Number(data[0]?.unread_count) || 0
    },
  )
  const notices = useRead(
    'notice-count',
    [owner],
    async (signal) => {
      const { data } = await getBackend()
        .rpc('get_unread_notifications_count')
        .abortSignal(signal)
        .throwOnError()
      return Number(data) || 0
    },
  )
  const requests = useRead(
    'requests',
    [owner],
    async (signal) => {
      const { count } = await getBackend()
        .from('friendships')
        .select('requester_id', { head: true, count: 'exact' })
        .eq('addressee_id', owner)
        .eq('status', 'pending')
        .abortSignal(signal)
        .throwOnError()
      return count ?? 0
    },
  )
  return { activity: activity.data ?? 0, notices: notices.data ?? 0, requests: requests.data ?? 0 }
}
export function useAction(owner: string, ...names: Scope[]) {
  const client = useQueryClient()
  const { notify } = useAccount()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<unknown>, done?: () => void) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      await assertOwner(owner)
      const result = await action()
      await assertOwner(owner)
      if (typeof result === 'string' && result) notify(result)
      done?.()
    } catch {
      setError('No se pudo completar la acción. Comprueba la conexión e inténtalo de nuevo.')
    } finally {
      await refresh(client, ...names)
      pending.current = false
      setBusy(false)
    }
  }
  return { run, busy, error }
}
