import { PageBar } from '../ui/BackButton'
import { Navigate, replace, useLocation } from 'react-router'
import type { RouteObject } from 'react-router'
import { bundleDestination, corpusTabs } from './navigation'
import type { TabPath } from './navigation'
import { catalogRoutes } from '../features/catalog/routes'
import { guideSections } from '../features/design/sections'
import { Startup } from './Startup'
import { accountScreen, publicStart } from './entry'

function PreserveLocationRedirect({ path }: { path: string }) {
  const location = useLocation()
  return <Navigate replace to={{ pathname: path, search: location.search, hash: location.hash }} />
}

function Start() {
  const { search, hash } = useLocation()
  let path: TabPath = '/inicio'
  if (!search && !hash && matchMedia('(min-width: 800px)').matches) {
    try {
      const last = localStorage.getItem('corpus.lastTab')
      path = corpusTabs.find((tab) => tab.path === last)?.path ?? path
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
    <PageBar to="/inicio" label="Volver a Inicio" />
    <h1>Página no disponible</h1>
    <p>Este enlace no tiene una pantalla disponible en esta versión de Corpus.</p>
  </main>
}

export function corpusRoutes(features: Record<TabPath, RouteObject[]> = catalogRoutes): RouteObject[] {
  return [{
    lazy: publicStart()
      ? async () => ({ Component: (await import('./GuestEntry')).GuestEntry })
      : async () => ({ Component: (await import('./SessionLayout')).SessionLayout }),
    HydrateFallback: Startup,
    errorElement: <Startup failed />,
    children: [
      { index: true, element: <Start /> },
      { path: 'auth/confirmar', loader: async () => {
        try {
          const { completeEmailLink } = await import('../features/account/auth')
          const recovery = await completeEmailLink(new URL(window.location.href))
          return replace(recovery ? '/cuenta/contrasena' : '/inicio')
        } catch { return replace('/cuenta/enlace-invalido') }
      } },
      {
        ...accountScreen(async () => (await import('../features/account/AccountLayout')).AccountLayout),
        children: [
          { ...accountScreen(async () => (await import('./TabLayout')).TabLayout), children: [
            ...corpusTabs.map(({ path }) => ({ path: path.slice(1), children: features[path] })),
            { path: 'ajustes/integraciones', lazy: async () => ({ Component: (await import('../features/imports/Imports')).Imports }) },
            { path: 'ajustes/notificaciones', lazy: async () => ({ Component: (await import('../features/social/Notices')).NotificationSettings }) },
            { path: 'ajustes', lazy: async () => ({ Component: (await import('../features/account/Settings')).Settings }) },
            { path: 'informacion', lazy: async () => ({ Component: (await import('../features/account/AccountPages')).Info }) },
          ] },
          { path: 'cuenta', lazy: async () => ({ Component: (await import('../features/account/AccountPages')).AccountHome }) },
          ...['entrar', 'registro', 'recuperar', 'contrasena', 'correo'].map(form => ({
            path: 'cuenta/' + form,
            handle: { guest: ['entrar', 'registro', 'recuperar'].includes(form) },
            lazy: async () => ({ Component: (await import('../features/account/AccountPages')).AccountForm }),
          })),
          { path: 'cuenta/enlace-invalido', handle: { guest: true }, lazy: async () => ({ Component: (await import('../features/account/AccountPages')).InvalidLink }) },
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
