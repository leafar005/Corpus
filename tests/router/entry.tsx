import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Link, RouterProvider, useLocation } from 'react-router'
import { corpusRoutes } from '../../src/app/routes'
import { corpusTabs, type TabPath } from '../../src/app/navigation'
import type { RouteObject } from 'react-router'
import '../../src/ui/tokens.css'

function Fixture() {
  const { pathname } = useLocation()
  return <section style={{ minHeight: 1800 }}>
    <h1>{pathname}</h1><Link to="/buscar/1942">Abrir ficha de prueba</Link>
  </section>
}
const pages = Object.fromEntries(corpusTabs.map(tab => [tab.path, [
  { index: true, element: <Fixture /> }, { path: '*', element: <Fixture /> },
]])) as Record<TabPath, RouteObject[]>
const root = document.getElementById('root')
if (root) createRoot(root).render(<RouterProvider router={createBrowserRouter(corpusRoutes(pages))} />)
