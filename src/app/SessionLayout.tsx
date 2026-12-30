import { lazy, Suspense, useEffect, useState, type MouseEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { Navigate, Outlet, ScrollRestoration, useLocation, useMatches, useNavigate, useOutletContext } from 'react-router'
import { activateLibrary } from '../data/offlineLibrary'
import { configured, getBackend } from '../data/backend'
import { SystemNotice } from '../platform/Install'
import { retireSignedOutDevice } from '../platform/push'
import { Startup } from './Startup'
import { Dialog } from '../ui/Dialog'
import { Button } from '../ui/Primitives'

const GuestHome = lazy(async () => ({ default: (await import('../features/catalog/GuestHome')).GuestHome }))

export function useSessionUser() {
  return useOutletContext<{ user: User | null }>().user
}

export function SessionLayout() {
  const [deleted, setDeleted] = useState(false)
  useEffect(() => {
    const receipt = () => setDeleted(true)
    window.addEventListener('corpus:account-deleted', receipt)
    return () => window.removeEventListener('corpus:account-deleted', receipt)
  }, [])
  const [user, setUser] = useState<User | null | undefined>(configured ? undefined : null)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const route = useMatches().at(-1)?.handle as { guest?: boolean } | undefined
  useEffect(() => {
    if (!configured) return
    const { data } = getBackend().auth.onAuthStateChange((_event, session) => {
      void activateLibrary(session?.user.id ?? null).catch(() => {})
      setUser(session?.user ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (configured && user === null) retireSignedOutDevice()
  }, [user])

  function handleLogin(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return
    event.preventDefault()
    void navigate('/cuenta/entrar')
  }

  if (user === undefined) return <Startup session />
  // Keep the entire tab layout and its data subscriptions outside the guest view.
  if (!user && !route?.guest) {
    if (pathname !== '/inicio') return <Navigate replace to="/inicio" />
    return <Suspense fallback={<Startup />}>
      <GuestHome onLogin={handleLogin} />
      {deleted && <Dialog title="Cuenta eliminada" onCancel={() => setDeleted(false)}>
        <p>Corpus ha confirmado la eliminación de tu cuenta.</p>
        <Button onClick={() => setDeleted(false)}>Entendido</Button>
      </Dialog>}
    </Suspense>
  }
  return <>
    <a className="skip" href="#contenido">Saltar al contenido</a>
    {user && <SystemNotice />}
    <Outlet context={{ user }} />
    <ScrollRestoration getKey={location => location.state?.sectionSwitch
      ? location.key
      : location.pathname + location.search + location.hash} />
  </>
}
