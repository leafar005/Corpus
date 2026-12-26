import { lazy, Suspense, useEffect, useState, type MouseEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { GuestHome } from '../features/catalog/GuestHome'
import { publicStart } from './entry'
import { Startup } from './Startup'

const Session = lazy(async () => ({ default: (await import('./SessionLayout')).SessionLayout }))

export function GuestEntry() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [active, setActive] = useState(false)
  useEffect(() => {
    if (active) return
    // Another tab can sign in while this one is still on the landing screen.
    const check = () => { if (!publicStart()) setActive(true) }
    window.addEventListener('storage', check)
    window.addEventListener('pageshow', check)
    check()
    return () => {
      window.removeEventListener('storage', check)
      window.removeEventListener('pageshow', check)
    }
  }, [active, pathname])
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
  if (!active && pathname === '/') return <Navigate replace to="/inicio" />
  if (!active && pathname === '/inicio') return <GuestHome onLogin={handleLogin} />
  return <Suspense fallback={<Startup />}><Session /></Suspense>
}
