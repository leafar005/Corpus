import { useLayoutEffect, useRef } from 'react'
import { Link, Outlet, useLocation, useOutletContext } from 'react-router'
import { IconArrowLeft, IconUsers, IconDeviceGamepad2, IconHome, IconCompass, IconUser } from '@tabler/icons-react'
import { corpusTabs, inSettings, tabForPath } from './navigation'
import type { useAccount } from '../features/account/AccountLayout'
import type { TabPath } from './navigation'
import { useCounts } from '../features/social/sync'
import { AppBar } from './AppBar'
import styles from './layout.module.css'

const icons = {
  '/inicio': IconHome,
  '/buscar': IconCompass,
  '/actividad': IconUsers,
  '/mis-juegos': IconDeviceGamepad2,
  '/perfil': IconUser,
}

export function TabLayout({ enabled }: { enabled: readonly TabPath[] }) {
  const account = useOutletContext<ReturnType<typeof useAccount>>()
  const { activity, notices, requests } = useCounts(account.user?.id)
  const floating = account.preferences.record?.values.floating_mobile_nav ?? true
  const { pathname, search, hash } = useLocation()
  const settings = inSettings(pathname)
  const rootSettings = /^\/ajustes\/?$/.test(pathname) && !new URLSearchParams(search).has('seccion')
  const active = tabForPath(pathname)
  const lastLocation = useRef(new Map<TabPath, string>())
  useLayoutEffect(() => {
    if (active) lastLocation.current.set(active, pathname + search + hash)
  }, [active, pathname, search, hash])

  return (
    <>
      <AppBar>
        <nav aria-label="Pestañas de Corpus" className={styles.tabNav} data-floating={floating}>
          {corpusTabs
            .filter((tab) => enabled.includes(tab.path))
            .map((tab) => {
              const Icon = icons[tab.path]
              const total = tab.path === '/actividad' ? activity + notices : tab.path === '/perfil' ? requests : 0
              return (
                <Link
                  key={tab.path}
                  aria-current={active === tab.path ? 'page' : undefined}
                  to={active === tab.path ? tab.path : (lastLocation.current.get(tab.path) ?? tab.path)}
                  onClick={() => {
                    if (pathname === tab.path) window.scrollTo(0, 0)
                  }}
                >
                  <span className={styles.tabIcon}>
                    <Icon size={20} stroke={1.85} aria-hidden="true" />
                    {total > 0 && (
                      <span className={styles.badge} role="img" aria-label={total + ' pendientes'}>
                        {total > 99 ? '99+' : total}
                      </span>
                    )}
                  </span>
                  <span>{tab.label}</span>
                </Link>
              )
            })}
        </nav>
      </AppBar>
      <div className={styles.tabContent} data-settings={settings}>
        {settings && (
          <Link className={styles.back} to={rootSettings ? '/perfil' : '/ajustes'}>
            <IconArrowLeft size={20} aria-hidden />
            {rootSettings ? 'Volver al perfil' : 'Volver a ajustes'}
          </Link>
        )}
        <Outlet context={account} />
      </div>
    </>
  )
}
