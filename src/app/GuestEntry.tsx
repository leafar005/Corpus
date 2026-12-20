import { lazy, Suspense, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { GuestHome } from '../features/catalog/Showcase'
import { publicStart } from './entry'
import { Startup } from './Startup'

const Session = lazy(async () => ({ default: (await import('./SessionLayout')).SessionLayout }))

export function GuestEntry() {
  const { pathname } = useLocation()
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
  if (!active && pathname === '/') return <Navigate replace to="/inicio" />
  if (!active && pathname === '/inicio') return <GuestHome />
  return <Suspense fallback={<Startup />}><Session /></Suspense>
}
