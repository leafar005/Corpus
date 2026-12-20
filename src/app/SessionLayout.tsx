import { lazy, Suspense, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { Navigate, Outlet, ScrollRestoration, useLocation, useMatches, useOutletContext } from 'react-router'
import { configured, getBackend } from '../data/backend'
import { SystemNotice } from '../platform/Install'
import { retireSignedOutDevice } from '../platform/push'
import { Startup } from './Startup'

const GuestHome = lazy(async () => ({ default: (await import('../features/catalog/Showcase')).GuestHome }))

export function useSessionUser() {
  return useOutletContext<{ user: User | null }>().user
}

export function SessionLayout() {
  const [user, setUser] = useState<User | null | undefined>(configured ? undefined : null)
  const { pathname } = useLocation()
  const route = useMatches().at(-1)?.handle as { guest?: boolean } | undefined
  useEffect(() => {
    if (!configured) return
    const { data } = getBackend().auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (configured && user === null) retireSignedOutDevice()
  }, [user])

  if (user === undefined) return <Startup session />
  // Keep the entire tab layout and its data subscriptions outside the guest view.
  if (!user && !route?.guest) {
    if (pathname !== '/inicio') return <Navigate replace to="/inicio" />
    return <Suspense fallback={<Startup />}><GuestHome /></Suspense>
  }
  return <>
    <a className="skip" href="#contenido">Saltar al contenido</a>
    {user && <SystemNotice />}
    <Outlet context={{ user }} />
    <ScrollRestoration getKey={location => location.pathname + location.search + location.hash} />
  </>
}
