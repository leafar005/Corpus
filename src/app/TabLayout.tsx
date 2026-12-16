import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router'
import { IconArrowLeft, IconUsers, IconDeviceGamepad2, IconHome, IconCompass, IconUser } from '@tabler/icons-react'
import { corpusTabs, inSettings, tabForPath } from './navigation'
import type { useAccount } from '../features/account/AccountLayout'
import type { TabPath } from './navigation'
import { useCounts } from '../features/social/sync'
import { Sidebar } from './Sidebar'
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
const mode = () => wide.matches ? 'wide' : desktop.matches ? 'compact' : 'mobile'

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

export function TabLayout({ enabled }: { enabled: readonly TabPath[] }) {
  const account = useOutletContext<ReturnType<typeof useAccount>>()
  const { activity, notices, requests } = useCounts(account.user?.id)
  const screen = useSyncExternalStore(subscribe, mode)
  const [preference, setPreference] = useState(storedPreference)
  const expanded = preference ?? screen === 'wide'
  function toggle() {
    setPreference(!expanded)
    try {
      localStorage.setItem(sidebarKey, expanded ? 'compact' : 'expanded')
    } catch {
      // Keep the change for this session.
    }
  }
  const floating = account.preferences.record?.values.floating_mobile_nav ?? true
  const { pathname, search, hash } = useLocation()
  const settings = inSettings(pathname)
  const rootSettings = /^\/ajustes\/?$/.test(pathname) && !new URLSearchParams(search).has('seccion')
  const active = tabForPath(pathname)
  const lastLocation = useRef(new Map<TabPath, string>())
  useLayoutEffect(() => {
    if (active) lastLocation.current.set(active, pathname + search + hash)
  }, [active, pathname, search, hash])

  const tabs = corpusTabs.filter((tab) => enabled.includes(tab.path)).map(({ path, label }) => {
    const Icon = icons[path]
    const total = path === '/actividad' ? activity + notices : path === '/perfil' ? requests : 0
    return {
      path,
      label,
      active: active === path,
      to: active === path ? path : (lastLocation.current.get(path) ?? path),
      onClick: () => {
        if (pathname === path) window.scrollTo(0, 0)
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
    <div className={styles.shell}>
      {screen === 'mobile' ? (
        <nav aria-label="Pestañas de Corpus" className={styles.tabNav} data-floating={floating}>
          {tabs.map(({ path, label, active, icon, to, onClick }) => (
            <Link key={path} to={to} aria-current={active ? 'page' : undefined} onClick={onClick}>
              {icon}
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      ) : (
        <Sidebar tabs={tabs} signed={!!account.user} settings={settings} expanded={expanded} toggle={toggle} />
      )}
      <main id="contenido" tabIndex={-1} className={styles.stage}>
        <div className={styles.tabContent} data-settings={settings}>
          {settings && (
            <Link className={styles.back} to={rootSettings ? '/perfil' : '/ajustes'}>
              <IconArrowLeft size={20} aria-hidden />
              {rootSettings ? 'Volver al perfil' : 'Volver a ajustes'}
            </Link>
          )}
          <Outlet context={account} />
        </div>
      </main>
    </div>
  )
}
