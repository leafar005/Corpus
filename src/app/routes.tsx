import {SystemNotice} from '../platform/Install'
import { Link, Navigate, Outlet, replace, ScrollRestoration, useLocation } from 'react-router'
import type { RouteObject } from 'react-router'
import { bundleDestination, tabForPath } from './navigation'
import type { TabPath } from './navigation'
import { bundleRoute, catalogRoutes, gameRoute, profileChildren } from '../features/catalog/routes'
import { guideSections } from '../features/design/sections'
import { Startup } from './Startup'

function Shell() {
  return <>
    <a className="skip" href="#contenido">Saltar al contenido</a>
    <SystemNotice />
    <Outlet />
    <ScrollRestoration getKey={location => location.pathname + location.search + location.hash} />
  </>
}

function PreserveLocationRedirect({ path }: { path: string }) {
  const location = useLocation()
  return <Navigate replace to={{ pathname: path, search: location.search, hash: location.hash }} />
}

function Start({ enabled }: { enabled: TabPath[] }) {
  const { search, hash } = useLocation()
  let path: string = enabled.includes('/inicio') ? '/inicio' : '/cuenta'
  if (!search && !hash && matchMedia('(min-width: 800px)').matches) {
    try {
      const last = localStorage.getItem('corpus.lastTab')
      path = enabled.find((tab) => tab === last) ?? path
    } catch { /* Storage is optional. */ }
  }
  return <PreserveLocationRedirect path={path} />
}

function LegacyBundle() {
  const location = useLocation()
  return <PreserveLocationRedirect path={bundleDestination(location.pathname)} />
}

export function MissingPage() {
  return <main className="missing" id="contenido" tabIndex={-1}>
    <h1>Página no disponible</h1>
    <p>Este enlace no tiene una pantalla disponible en esta versión de Corpus.</p>
    <Link to="/inicio">Volver a Inicio</Link>
  </main>
}

export function corpusRoutes(features: Partial<Record<TabPath, RouteObject[]>> = catalogRoutes): RouteObject[] {
  const enabled = Object.keys(features).filter((key): key is TabPath => tabForPath(key) === key)
  return [{
    element: <Shell />,
    HydrateFallback: Startup,
    errorElement: <Startup failed />,
    children: [
      { index: true, element: <Start enabled={enabled} /> },
      { path: 'auth/confirmar', loader: async () => {
        try {
          const { completeEmailLink } = await import('../features/account/auth')
          const recovery = await completeEmailLink(new URL(window.location.href))
          return replace(recovery ? '/cuenta/contrasena' : '/cuenta')
        } catch { return replace('/cuenta/enlace-invalido') }
      } },
      {
        lazy: async () => ({ Component: (await import('../features/account/AccountLayout')).AccountLayout }),
        children: [
          ...(['/perfil', '/actividad', '/mis-juegos'] as const).filter(path => !features[path]).map(path => ({
            path, lazy: async () => ({ Component: (await import('../features/account/AccountPages')).PrivateEntry }),
          })),
          ...(['/perfil', '/actividad', '/mis-juegos'] as const).filter(path => !features[path]).map(path => ({ path, children: [...profileChildren,gameRoute, bundleRoute] })),
          { lazy: async () => {
            const { TabLayout } = await import('./TabLayout')
            return { element: <TabLayout enabled={enabled} /> }
          }, children: [
            ...enabled.map(path => ({ path: path.slice(1), children: features[path] })),
            { path: 'ajustes/integraciones', lazy: async () => ({ Component: (await import('../features/imports/Imports')).Imports }) },
            { path: 'ajustes/notificaciones', lazy: async () => ({ Component: (await import('../features/social/Notices')).NotificationSettings }) },
            { path: 'ajustes', lazy: async () => ({ Component: (await import('../features/account/Settings')).Settings }) },
            { path: 'informacion', lazy: async () => ({ Component: (await import('../features/account/AccountPages')).Info }) },
          ] },
          { path: 'cuenta', lazy: async () => ({ Component: (await import('../features/account/AccountPages')).AccountHome }) },
          ...['entrar', 'registro', 'recuperar', 'contrasena', 'correo'].map(form => ({
            path: 'cuenta/' + form, lazy: async () => ({ Component: (await import('../features/account/AccountPages')).AccountForm }),
          })),
          { path: 'cuenta/enlace-invalido', lazy: async () => ({ Component: (await import('../features/account/AccountPages')).InvalidLink }) },
        ],
      },
      {
        path: 'design',
        lazy: async () => ({ Component: (await import('../features/design/Guide')).Guide }),
        children: [
          { index: true, lazy: guideSections[0].load },
          ...guideSections.map(section => ({ path: section.slug, lazy: section.load })),
        ],
      },
      { path: 'bundles/*', element: <LegacyBundle /> },
      { path: '*', element: <MissingPage /> },
    ],
  }]
}
