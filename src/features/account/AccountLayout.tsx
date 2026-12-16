import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import type { Award } from '../library/Unlock'
import { useLocalToggle } from './display'
import { observePush, retireSignedOutDevice } from '../../platform/push'
import type { RealtimeChannel, User } from '@supabase/supabase-js'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, useLocation, useOutletContext } from 'react-router'
import { configured, getBackend } from '../../data/backend'
import { actionColor, accents } from '../design/appearance'
import { Button } from '../../ui/Primitives'
import { AppBar } from '../../app/AppBar'
import { Startup } from '../../app/Startup'
import { tabForPath, inSettings } from '../../app/navigation'
import { useSettings } from './useSettings'
import {refreshLibrary} from '../library/cache'
import { SocialSync } from '../social/sync'
import styles from './account.module.css'

const Unlock = lazy(async () => ({ default: (await import('../library/Unlock')).Unlock }))
type Account = { unlock: (items: Award[]) => void; black: ReturnType<typeof useLocalToggle>; titles: ReturnType<typeof useLocalToggle>; user: User | null; preferences: ReturnType<typeof useSettings>; online: ReadonlySet<string>; notify:(message:string)=>void }
export function useAccount() { return useOutletContext<Account>() }
function AccountScope({ user }: { user: User | null }) {
  const id = user?.id
  useEffect(() => {
    if (id) return observePush(id)
    if (configured) retireSignedOutDevice()
  }, [id])
  const [queries] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 600000, gcTime: 600000, retry: false } } })
    const cache = client.getQueryCache()
    cache.subscribe(event => {
      if ((event.type === 'added' || event.type === 'observerRemoved') && cache.getAll().length > 150) {
        const oldest = cache.findAll({ type: 'inactive', fetchStatus: 'idle' }).filter(q => q !== event.query)
          .sort((a,b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt)[0]
        if (oldest) cache.remove(oldest)
      }
    })
    return client
  })
  const [online, setOnline] = useState<Set<string>>(new Set())
  const [notice,notify]=useState('')
  const [awards, setAwards] = useState<Award[]>([])
  const unlock = useCallback((items: Award[]) => setAwards((queue) => [...queue, ...items]), [])
  const dismiss = useCallback(() => setAwards((queue) => queue.slice(1)), [])
  const titles = useLocalToggle(id ?? 'guest', 'coverTitles')
  const black = useLocalToggle(id ?? 'guest', 'pureBlack')
  useLayoutEffect(() => {
    document.documentElement.dataset.coverTitles = String(titles.visible)
    return () => { delete document.documentElement.dataset.coverTitles }
  }, [titles.visible])
  const preferences = useSettings(id ?? 'guest')
  const values = preferences.record?.values
  const { pathname } = useLocation()
  useEffect(() => {
    const heading = document.querySelector('#contenido h1')?.textContent
    document.title = heading ? heading + ' · Corpus' : 'Corpus'
  }, [pathname])
  useLayoutEffect(() => {
    if (!values) return
    const root = document.documentElement
    root.dataset.theme = values.theme_mode === 'dark' && black.visible ? 'black' : values.theme_mode
    const seed = values.theme_color === null ? accents.violeta : '#' + (values.theme_color & 0xffffff).toString(16).padStart(6, '0')
    root.style.setProperty('--seed', seed)
    root.style.setProperty('--action', actionColor(seed))
    root.style.setProperty('--columns', String(values.mobile_grid_columns))
    return () => {
      delete root.dataset.theme
      root.style.removeProperty('--seed')
      root.style.removeProperty('--action')
      root.style.removeProperty('--columns')
    }
  }, [values, black.visible])
  useEffect(() => () => { queries.clear() }, [queries])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel('corpus.library')
    channel.onmessage = () => { void refreshLibrary(queries) }
    return () => channel.close()
  }, [queries])
  useEffect(() => {
    if (!id) return
    let active = true
    let subscription: RealtimeChannel | undefined
    queueMicrotask(() => {
      if (!active) return
      const channel = getBackend().channel('online-users')
      subscription = channel
      channel.on('presence', { event: 'sync' }, () => {
        if (!active) return
        const state = Object.values(channel.presenceState<{ user_id: string }>()).flat()
        setOnline(new Set(state.map(person => person.user_id).filter(uid => typeof uid === 'string')))
      }).subscribe(status => {
        if (!active) return
        if (status === 'SUBSCRIBED') void channel.track({ user_id: id })
        else setOnline(new Set())
      })
    })
    return () => { active = false; if (subscription) void getBackend().removeChannel(subscription) }
  }, [id])
  const withTabs = Boolean(tabForPath(pathname)) || inSettings(pathname)
  const Container = withTabs ? 'div' : 'main'
  return <QueryClientProvider client={queries}>
    <SocialSync owner={id} />
    {awards[0] && <Suspense fallback={null}><Unlock key={awards[0].id} award={awards[0]} dismiss={dismiss} /></Suspense>}
    {!withTabs && <AppBar />}
    <Container id={withTabs ? undefined : 'contenido'} tabIndex={withTabs ? undefined : -1} className={styles.main} data-product={withTabs}>
      {notice && <div className={styles.notice} role="status">{notice} <Button variant="outline" onClick={()=>notify('')}>Cerrar aviso</Button></div>}
      <Outlet context={{ unlock, black, titles, user, preferences, online,notify } satisfies Account} />
    </Container>
  </QueryClientProvider>
}

export function AccountLayout() {
  const [user, setUser] = useState<User | null | undefined>(configured ? undefined : null)
  useEffect(() => {
    if (!configured) return
    const { data } = getBackend().auth.onAuthStateChange((_event, session) => { setUser(session?.user ?? null) })
    return () => data.subscription.unsubscribe()
  }, [])
  if (user === undefined) return <Startup session />
  return <AccountScope key={user?.id ?? 'guest'} user={user} />
}
