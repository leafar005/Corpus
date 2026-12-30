import { lazy, StrictMode, Suspense, useEffect, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { publicStart } from './app/entry'
import { LoadNotice, Startup } from './app/Startup'
import { GuestHome } from './features/catalog/GuestHome'
import { isAndroid } from './platform/runtime'
import { startWeb } from './platform/pwa'
import './ui/tokens.css'

const loadRouter = () => import('./app/routerApp')
const RouterApp = lazy(async () => {
  try {
    return { default: (await loadRouter()).RouterApp }
  } catch {
    // The route errorElement is inside this chunk and cannot handle its own absence.
    return { default: () => <Startup failed /> }
  }
})

const root = document.getElementById('root')
if (!root) throw new Error('Falta el contenedor de Corpus.')

const url = new URL(window.location.href)
const fragment = new URLSearchParams(url.hash.slice(1))
const callbackPath = new URL(import.meta.env.VITE_APP_REDIRECT_URL).pathname
if (
  (url.pathname === '/' || url.pathname === callbackPath) &&
  url.pathname !== '/auth/confirmar' &&
  ['code', 'error_code', 'token_hash', 'access_token', 'error'].some(
    (key) => url.searchParams.has(key) || fragment.has(key),
  )
) {
  window.history.replaceState(window.history.state, '', '/auth/confirmar' + url.search + url.hash)
}

const guestLanding = publicStart()
if (guestLanding && window.location.pathname === '/') {
  window.history.replaceState(window.history.state, '', '/inicio')
}

function open(path: string, replace = false) {
  void loadRouter().then(({ navigateApp }) => navigateApp(path, replace)).catch(reportLoadError)
}

function reportLoadError() {
  window.dispatchEvent(new Event('corpus:load-error'))
}
window.addEventListener('vite:preloadError', reportLoadError)

function Bootstrap() {
  const [bootRouter, setBootRouter] = useState(!guestLanding)
  const [initialPath, setInitialPath] = useState<string>()

  useEffect(() => {
    if (bootRouter) return
    const check = () => {
      if (!publicStart()) {
        setBootRouter(true)
      }
    }
    const onPop = () => {
      if (!['/', '/inicio'].includes(location.pathname)) {
        setBootRouter(true)
      }
    }
    window.addEventListener('storage', check)
    window.addEventListener('pageshow', check)
    window.addEventListener('popstate', onPop)
    check()
    return () => {
      window.removeEventListener('storage', check)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('popstate', onPop)
    }
  }, [bootRouter])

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
    window.history.pushState(null, '', '/cuenta/entrar')
    setInitialPath('/cuenta/entrar')
    setBootRouter(true)
  }

  if (!bootRouter) return <GuestHome onLogin={handleLogin} />
  return (
    <Suspense fallback={<Startup />}>
      <RouterApp initialPath={initialPath} />
    </Suspense>
  )
}

createRoot(root).render(
  <StrictMode>
    <Bootstrap />
    <LoadNotice />
  </StrictMode>,
)

if (isAndroid()) void import('./platform/android').then(({ startAndroid }) => startAndroid(open)).catch(reportLoadError)
else startWeb(open)
