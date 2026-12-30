import { useEffect } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { corpusRoutes } from './routes'

const router = createBrowserRouter(corpusRoutes())

export function navigateApp(path: string, replace = false) {
  const { pathname, search, hash } = router.state.navigation.location ?? router.state.location
  if (path === pathname + search + hash) return
  // React Router strips the hash from loader requests. Publish the callback once,
  // before the loader reads it, without leaving credentials in the back stack.
  const callback = path.startsWith('/auth/confirmar')
  if (callback) history.replaceState(history.state, '', path)
  return router.navigate(path, { replace: callback || replace })
}

export function RouterApp({ initialPath }: { initialPath?: string }) {
  useEffect(() => {
    if (initialPath) navigateApp(initialPath, true)
  }, [initialPath])
  return <RouterProvider router={router} />
}
