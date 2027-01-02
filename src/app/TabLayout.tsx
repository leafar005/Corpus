import { PullRefresh } from '../features/social/PullRefresh'
import { useLayoutEffect, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { Link, useLocation, useMatches, useOutlet } from 'react-router'
import { NavigationStage } from './NavigationStage'
import {
  IconUsers,
  IconDeviceGamepad2,
  IconHome,
  IconCompass,
  IconUser,
} from '@tabler/icons-react'
import { corpusTabs, inSettings, tabForPath } from './navigation'
import { useAccount } from '../features/account/AccountLayout'
import { useTabHistory } from './tabHistory'
import { useCounts } from '../features/social/sync'
import { PageBar } from '../ui/BackButton'
import { useTabIndicator } from '../ui/SectionNav'
import { Sidebar } from './Sidebar'
import { standalone } from '../platform/pwa'
import styles from './layout.module.css'

const icons = {
  '/inicio': IconHome,
  '/buscar': IconCompass,
  '/actividad': IconUsers,
  '/mis-juegos': IconDeviceGamepad2,
  '/perfil': IconUser,
}

const desktop = matchMedia('(min-width: 800px)')
const wide = matchMedia('(min-width: 1100px)')
const mode = () => (wide.matches ? 'wide' : desktop.matches ? 'compact' : 'mobile')
const navTravel = 48
const navTopZone = 80

function subscribe(onChange: () => void) {
  desktop.addEventListener('change', onChange)
  wide.addEventListener('change', onChange)
  return () => {
    desktop.removeEventListener('change', onChange)
    wide.removeEventListener('change', onChange)
  }
}

const sidebarKey = 'corpus.sidebar'
function storedPreference() {
  try {
    const value = localStorage.getItem(sidebarKey)
    if (value) return value === 'expanded'
  } catch {
    // The automatic layout also works without browser storage.
  }
}

export function TabLayout() {
  const location = useLocation()
  const account = useAccount()
  // Capture the matched element. A retained <Outlet> would follow the new
  // route and render a second copy of the post instead of the timeline.
  const outlet = useOutlet(account)
  const { activity, notices, requests } = useCounts(account.user.id)
  const screen = useSyncExternalStore(subscribe, mode)
  const [preference, setPreference] = useState(storedPreference)
  const expanded = preference ?? false
  function toggle() {
    setPreference(!expanded)
    try {
      localStorage.setItem(sidebarKey, expanded ? 'compact' : 'expanded')
    } catch {
      // Keep the change for this session.
    }
  }
  const floating = account.preferences.record?.values.floating_mobile_nav ?? true
  const { pathname, search, hash } = location
  const route = useMatches().at(-1)?.handle as { layout?: 'home' | 'banner' } | undefined
  const settings = inSettings(pathname)
  const rootSettings = /^\/ajustes\/?$/.test(pathname) && !new URLSearchParams(search).has('seccion')
  const returnTo: string = location.state?.settingsFrom ?? (rootSettings ? '/perfil' : '/ajustes')
  const returnLabel = returnTo === '/ajustes' ? 'Volver a ajustes'
    : returnTo === '/perfil' || returnTo.startsWith('/perfil?') ? 'Volver al perfil'
    : returnTo === '/cuenta' ? 'Volver a mi cuenta'
    : returnTo.endsWith('/notificaciones') ? 'Volver a notificaciones' : 'Volver'
  const active = tabForPath(pathname)
  const refresh = pathname.endsWith('/amigos')
    ? 'amigos'
    : ['/inicio', '/buscar', '/mis-juegos'].includes(pathname)
      ? pathname
      : undefined
  const nav = useTabIndicator(screen === 'mobile' ? active : undefined)
  useLayoutEffect(() => {
    if (screen !== 'mobile' && active) {
      try {
        localStorage.setItem('corpus.lastTab', active)
      } catch {
        /* Optional preference */
      }
    }
    const element = nav.current
    if (!element || !floating || pathname !== active) return
    const root = document.scrollingElement ?? document.documentElement
    let compact = false
    let anchor = Math.max(0, window.scrollY)
    function scroll() {
      // Safari reports positions beyond both ends during elastic scrolling.
      const bottom = Math.max(0, root.scrollHeight - root.clientHeight)
      const y = Math.min(bottom, Math.max(0, window.scrollY))
      // Measure from the last high or low point, not from the previous event.
      if (compact) {
        anchor = Math.min(bottom, Math.max(anchor, y))
        if (y > 0 && anchor - y < navTravel) return
      } else {
        anchor = Math.min(anchor, y)
        if (y <= navTopZone || y - anchor < navTravel) return
      }
      anchor = y
      compact = !compact
      element?.toggleAttribute('data-compact', compact)
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      element.removeAttribute('data-compact')
      window.removeEventListener('scroll', scroll)
    }
  }, [screen, active, floating, pathname, search, nav])
  const history = useTabHistory(screen === 'mobile')

  const tabs = corpusTabs.map(({ path, label }) => {
    const Icon = icons[path]
    const here = pathname === path
    const total = path === '/actividad' ? activity + notices : path === '/perfil' ? requests : 0
    return {
      path,
      label,
      active: active === path,
      to: here ? pathname + search + hash : active === path ? path : history.last(path),
      onClick: (event: MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        if (here || history.select) event.preventDefault()
        if (!here) history.select?.(path)
      },
      icon: (
        <span className={styles.tabIcon}>
          <Icon size={21} stroke={1.85} aria-hidden />
          {total > 0 && (
            <span className={styles.badge} role="img" aria-label={total + ' pendientes'}>
              {total > 99 ? '99+' : total}
            </span>
          )}
        </span>
      ),
    }
  })

  return (
    <div className={styles.shell} data-standalone={standalone() || undefined}>
      {screen === 'mobile' ? (
        <nav ref={nav} aria-label="Pestañas de Corpus" className={styles.tabNav} data-floating={floating}>
          {tabs.map(({ path, label, active, icon, to, onClick }) => (
            <Link key={path} to={to} state={{ tabFrom: location.key }} aria-current={active ? 'page' : undefined} onClick={onClick}>
              {icon}
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      ) : (
        <Sidebar
          tabs={tabs}
          settings={settings}
          expanded={expanded}
          toggle={toggle}
        />
      )}
      <NavigationStage key={account.user.id} location={location} mobile={screen === 'mobile'} previews={history.previews}>
        {refresh && <PullRefresh key={refresh} section={refresh} />}
        <div className={styles.tabContent} data-settings={settings} data-layout={route?.layout}>
          {settings && <PageBar historyBack to={returnTo} label={returnLabel} />}
          {outlet}
        </div>
      </NavigationStage>
    </div>
  )
}
