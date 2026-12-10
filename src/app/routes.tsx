import { Link, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router'
import type { RouteObject } from 'react-router'
import { bundleDestination, tabForPath } from './navigation'
import type { TabPath } from './navigation'
import { TabLayout } from './TabLayout'
import { guideSections } from '../features/design/sections'

function Shell() {
  return <>
    <a className="skip" href="#contenido">Saltar al contenido</a>
    <Outlet />
    <ScrollRestoration getKey={location => location.pathname + location.search} />
  </>
}

function PreserveLocationRedirect({ path }: { path: string }) {
  const location = useLocation()
  return <Navigate replace to={{ pathname: path, search: location.search, hash: location.hash }} />
}

function LegacyBundle() {
  const location = useLocation()
  return <PreserveLocationRedirect path={bundleDestination(location.pathname)} />
}

export function MissingPage() {
  return <main className="missing" id="contenido" tabIndex={-1}>
    <h1>Página no disponible</h1>
    <p>Este enlace no tiene una pantalla disponible en esta versión de Corpus.</p>
    <Link to="/design">Abrir el sistema de diseño</Link>
  </main>
}

export function corpusRoutes(features: Partial<Record<TabPath, RouteObject[]>> = {}): RouteObject[] {
  const enabled = Object.keys(features).filter((key): key is TabPath => tabForPath(key) === key)
  return [{
    element: <Shell />,
    HydrateFallback: () => <main className="missing"><p role="status">Cargando Corpus…</p></main>,
    errorElement: <main id="contenido" tabIndex={-1} className="missing"><h1>No se pudo cargar la pantalla</h1>
      <p>Comprueba la conexión e inténtalo de nuevo.</p>
      <button type="button" onClick={() => window.location.reload()}>Reintentar</button>
    </main>,
    children: [
      { index: true, element: <PreserveLocationRedirect path={features['/inicio'] ? '/inicio' : '/design'} /> },
      {
        path: 'design',
        lazy: async () => ({ Component: (await import('../features/design/Guide')).Guide }),
        children: [
          { index: true, lazy: guideSections[0].load },
          ...guideSections.map(section => ({ path: section.slug, lazy: section.load })),
        ],
      },
      { path: 'bundles/*', element: <LegacyBundle /> },
      {
        element: <TabLayout enabled={enabled} />,
        children: enabled.map(path => ({ path: path.slice(1), children: features[path] })),
      },
      { path: '*', element: <MissingPage /> },
    ],
  }]
}
