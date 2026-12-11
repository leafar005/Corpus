import { useLayoutEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router'
import { IconActivity, IconDeviceGamepad2, IconHome, IconSearch, IconUser } from '@tabler/icons-react'
import { corpusTabs, tabForPath } from './navigation'
import type { useAccount } from '../features/account/AccountLayout'
import type { TabPath } from './navigation'
import styles from './layout.module.css'

const icons = { '/inicio': IconHome, '/buscar': IconSearch, '/actividad': IconActivity, '/mis-juegos': IconDeviceGamepad2, '/perfil': IconUser }

export function TabLayout({ enabled }: { enabled: readonly TabPath[] }) {
  const account = useOutletContext<ReturnType<typeof useAccount>>()
  const floating = account.preferences.record?.values.floating_mobile_nav ?? true
  const { pathname, search, hash } = useLocation()
  const active = tabForPath(pathname)
  const lastLocation = useRef(new Map<TabPath, string>())
  useLayoutEffect(() => {
    if (active) lastLocation.current.set(active, pathname + search + hash)
  }, [active, pathname, search, hash])

  return <>
    <nav aria-label="Pestañas de Corpus" className={styles.tabNav} data-floating={floating}>
      {corpusTabs.filter(tab => enabled.includes(tab.path)).map(tab => {
        const Icon = icons[tab.path]
        return <Link key={tab.path} aria-current={active === tab.path ? 'page' : undefined}
          to={active === tab.path ? tab.path : lastLocation.current.get(tab.path) ?? tab.path}
          onClick={() => { if (pathname === tab.path) window.scrollTo(0, 0) }}>
          <Icon size={20} aria-hidden="true" /><span>{tab.label}</span>
        </Link>
      })}
    </nav>
    <div className={styles.tabContent}><Outlet context={account} /></div>
  </>
}
