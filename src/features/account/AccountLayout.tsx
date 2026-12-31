import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react'
import type { Award } from '../library/Unlock'
import { useLocalToggle } from './display'
import { observePush } from '../../platform/push'
import { isAndroid } from '../../platform/runtime'
import type { User } from '@supabase/supabase-js'
import type { Dispatch, SetStateAction } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { Outlet, useLocation, useOutletContext } from 'react-router'
import { getBackend, initialOwner } from '../../data/backend'
import { initializeCache } from '../../data/preferenceCache'
import type { Settings } from '../../data/settingsModel'
import { actionColor, accents } from '../design/appearance'
import { Button } from '../../ui/Primitives'
import { AppBar } from '../../app/AppBar'
import { useSessionUser } from '../../app/SessionLayout'
import { tabForPath, inSettings } from '../../app/navigation'
import { useSettings } from './useSettings'
import { refreshLibrary } from '../library/cache'
import { friendIds } from '../catalog/detailRepository'
import { SocialSync } from '../social/sync'
import styles from './account.module.css'

const Unlock = lazy(async () => ({ default: (await import('../library/Unlock')).Unlock }))
type Account = {
  unlock: (items: Award[]) => void
  black: ReturnType<typeof useLocalToggle>
  titles: ReturnType<typeof useLocalToggle>
  disableTransitions: ReturnType<typeof useLocalToggle>
  user: User
  preferences: ReturnType<typeof useSettings>
  online: ReadonlySet<string>
  notify: (message: string) => void
}
export function useAccount() { return useOutletContext<Account>() }
function AccountScope({ user }: { user: User }) {
  const { id } = user
  useEffect(() => observePush(id), [id])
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
  const titles = useLocalToggle(id, 'coverTitles')
  const disableTransitions = useLocalToggle(id, 'disableTransitions')
  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-no-motion', disableTransitions.visible)
    return () => root.removeAttribute('data-no-motion')
  }, [disableTransitions.visible])
  useLayoutEffect(() => {
    document.documentElement.dataset.coverTitles = String(titles.visible)
    return () => { delete document.documentElement.dataset.coverTitles }
  }, [titles.visible])
  const preferences = useSettings(id)
  const black = useAppearance(id, preferences.record?.values)
  const { pathname } = useLocation()
  useEffect(() => () => { queries.clear() }, [queries])
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel('corpus.library')
    channel.onmessage = () => { void refreshLibrary(queries) }
    return () => channel.close()
  }, [queries])
  const withTabs = Boolean(tabForPath(pathname)) || inSettings(pathname)
  const Container = withTabs ? 'div' : 'main'
  return <QueryClientProvider client={queries}>
    {withTabs && !String(import.meta.env.VITE_SUPABASE_URL ?? '').includes('.corpus.test') &&
      <link rel="preconnect" href="https://images.igdb.com" />}
    <SocialSync owner={id} />
    <Presence owner={id} update={setOnline} />
    {awards[0] && <Suspense fallback={null}><Unlock key={awards[0].id} award={awards[0]} dismiss={dismiss} /></Suspense>}
    {!withTabs && <AppBar />}
    <Container id={withTabs ? undefined : 'contenido'} tabIndex={withTabs ? undefined : -1} className={styles.main} data-product={withTabs}>
      {notice && <div className={styles.notice} role="status">{notice} <Button variant="outline" onClick={()=>notify('')}>Cerrar aviso</Button></div>}
      <Outlet context={{ unlock, black, titles, disableTransitions, user, preferences, online, notify } satisfies Account} />
    </Container>
  </QueryClientProvider>
}

type SetPresence = Dispatch<SetStateAction<Set<string>>>
function Presence({ owner, update }: { owner: string; update: SetPresence }) {
  const { data: friends } = useQuery({
    queryKey: ['catalog', 'presence', owner],
    queryFn: ({ signal }) => friendIds(owner, signal),
  })
  return Array.from(new Set([owner, ...(friends ?? [])]), id =>
    <PresenceChannel key={id} id={id} mine={id === owner} update={update} />)
}

function PresenceChannel({ id, mine, update }: { id: string; mine: boolean; update: SetPresence }) {
  useEffect(() => {
    let active = true
    const sync = (present: boolean) => update(previous => {
      if (previous.has(id) === present) return previous
      const next = new Set(previous)
      if (present) next.add(id)
      else next.delete(id)
      return next
    })
    let leave: (() => void) | undefined
    queueMicrotask(() => {
      if (!active) return
      const channel = getBackend().channel('corpus-presence:' + id, { config: { private: true } })
      leave = () => { void getBackend().removeChannel(channel) }
      // Solo el propietario del canal puede publicar presencia.
      channel.on('presence', { event: 'sync' }, () => {
        if (active) sync(Object.keys(channel.presenceState()).length > 0)
      }).subscribe(status => {
        if (!active) return
        if (status !== 'SUBSCRIBED') sync(false)
        else if (mine) void channel.track({ user_id: id })
      })
    })
    return () => { active = false; leave?.(); sync(false) }
  }, [id, mine, update])
  return null
}

function useAppearance(owner: string, values?: Settings) {
  const black = useLocalToggle(owner, 'pureBlack')
  const theme = values?.theme_mode === 'dark' && black.visible ? 'black' : values?.theme_mode
  useLayoutEffect(() => {
    if (!theme) return
    const root = document.documentElement
    root.dataset.theme = theme
    // Keep browser chrome in sync when the app overrides the device theme.
    const colors = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
      (meta) => ({ meta, original: meta.content }))
    if (theme !== 'system') {
      const background = getComputedStyle(root).getPropertyValue('--bg').trim()
      for (const { meta } of colors) meta.content = background
    }
    if (isAndroid()) {
      void import('../../platform/session').then(({ setNativeTheme }) => setNativeTheme(theme)).catch(() => {})
    }
    return () => {
      delete root.dataset.theme
      for (const { meta, original } of colors) meta.content = original
    }
  }, [theme])
  useLayoutEffect(() => {
    if (!values) return
    const root = document.documentElement
    const seed = values.theme_color === null ? accents.violeta : '#' + (values.theme_color & 0xffffff).toString(16).padStart(6, '0')
    root.style.setProperty('--seed', seed)
    root.style.setProperty('--action', actionColor(seed))
    root.style.setProperty('--columns', String(values.mobile_grid_columns))
    return () => {
      root.style.removeProperty('--seed')
      root.style.removeProperty('--action')
      root.style.removeProperty('--columns')
    }
  }, [values])
  return black
}

function GuestForms() {
  // Keep the saved appearance without starting account sync or library subscriptions.
  const [values, setValues] = useState<Settings>()
  useEffect(() => {
    void initializeCache('guest', initialOwner).then(record => setValues(record.values)).catch(() => {})
  }, [])
  useAppearance('guest', values)
  return <>
    <AppBar />
    <main id="contenido" tabIndex={-1} className={styles.main} data-product="false">
      <Outlet context={{ user: null }} />
    </main>
  </>
}

export function AccountLayout() {
  const user = useSessionUser()
  const { pathname } = useLocation()
  useEffect(() => {
    const applyTitle = () => {
      const heading = document.querySelector('#contenido h1')?.textContent
      document.title = heading ? heading + ' · Corpus' : 'Corpus'
      return Boolean(heading)
    }
    if (applyTitle() || typeof MutationObserver === 'undefined') return
    const target = document.getElementById('contenido') ?? document.body
    const observer = new MutationObserver(() => {
      if (applyTitle()) observer.disconnect()
    })
    observer.observe(target, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [pathname])
  return user ? <AccountScope key={user.id} user={user} /> : <GuestForms />
}
