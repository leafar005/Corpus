import { useEffect } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { corpusRoutes } from './routes'

const router = createBrowserRouter(corpusRoutes())

export function navigateApp(path: string, replace = false) {
  if (path === location.pathname + location.search + location.hash) return
  // Email confirmation reads the hash as well as the query before the router commits the navigation.
  if (path.startsWith('/auth/confirmar')) history.replaceState(history.state, '', path)
  void router.navigate(path, { replace })
}

export function RouterApp({ initialPath }: { initialPath?: string }) {
  useEffect(() => {
    if (initialPath) navigateApp(initialPath, true)
  }, [initialPath])
  return <RouterProvider router={router} />
}
