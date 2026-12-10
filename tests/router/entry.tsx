import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Link, RouterProvider, useLocation } from 'react-router'
import { corpusRoutes } from '../../src/app/routes'
import { corpusTabs } from '../../src/app/navigation'
import '../../src/ui/tokens.css'

function Fixture() {
  const { pathname } = useLocation()
  return <main id="contenido" tabIndex={-1} style={{ minHeight: 1800 }}>
    <h1>{pathname}</h1><Link to="/buscar/1942">Abrir ficha de prueba</Link>
  </main>
}
const pages = Object.fromEntries(corpusTabs.map(tab => [tab.path, [
  { index: true, element: <Fixture /> }, { path: '*', element: <Fixture /> },
]]))
const root = document.getElementById('root')
if (root) createRoot(root).render(<RouterProvider router={createBrowserRouter(corpusRoutes(pages))} />)
