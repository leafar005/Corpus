import { observePush, retireSignedOutDevice } from '../../platform/push'
import { useEffect, useLayoutEffect, useState } from 'react'
import type { RealtimeChannel, User } from '@supabase/supabase-js'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, NavLink, Outlet, useLocation, useOutletContext } from 'react-router'
import { configured, getBackend } from '../../data/backend'
import { tabForPath } from '../../app/navigation'
import { useSettings } from './useSettings'
import {refreshLibrary} from '../library/cache'
import { SocialSync } from '../social/sync'
import styles from './account.module.css'

type Account = { user: User | null; preferences: ReturnType<typeof useSettings>; online: ReadonlySet<string>; notify:(message:string)=>void }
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
    root.dataset.theme = values.theme_mode
    if (values.theme_color !== null) root.style.setProperty('--seed', '#' + (values.theme_color & 0xffffff).toString(16).padStart(6, '0'))
    root.style.setProperty('--columns', String(values.mobile_grid_columns))
    return () => {
      delete root.dataset.theme
      root.style.removeProperty('--seed')
      root.style.removeProperty('--columns')
    }
  }, [values])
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
  return <QueryClientProvider client={queries}>
    <SocialSync owner={id} />
    <header className={styles.header}><div>
      <Link to="/inicio" className={styles.brand}><img src="/icons/Icon-192.png" width="32" height="32" alt="" />Corpus</Link>
      <nav aria-label="Cuenta y ajustes"><NavLink to="/cuenta" end>Cuenta</NavLink><NavLink to="/ajustes">Ajustes</NavLink><Link to="/design">Diseño</Link></nav>
    </div></header>
    <main id="contenido" tabIndex={-1} className={styles.main} data-product={Boolean(tabForPath(pathname))}>
      {notice && <div role="status">{notice} <button type="button" onClick={()=>notify('')}>Cerrar aviso</button></div>}
      <Outlet context={{ user, preferences, online,notify } satisfies Account} />
    </main>
  </QueryClientProvider>
}

export function AccountLayout() {
  const [user, setUser] = useState<User | null | undefined>(configured ? undefined : null)
  useEffect(() => {
    if (!configured) return
    const { data } = getBackend().auth.onAuthStateChange((_event, session) => { setUser(session?.user ?? null) })
    return () => data.subscription.unsubscribe()
  }, [])
  if (user === undefined) return <main className="missing"><p role="status">Cargando la sesión…</p></main>
  return <AccountScope key={user?.id ?? 'guest'} user={user} />
}
