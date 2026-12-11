import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { corpusRoutes } from './app/routes'
import './ui/tokens.css'

const root = document.getElementById('root')
if (!root) throw new Error('Falta el contenedor de Corpus.')
const url = new URL(window.location.href)
const fragment = new URLSearchParams(url.hash.slice(1))
const callbackPath = new URL(import.meta.env.VITE_APP_REDIRECT_URL).pathname
if ((url.pathname === '/' || url.pathname === callbackPath) && url.pathname !== '/auth/confirmar' && ['code', 'error_code', 'token_hash', 'access_token', 'error'].some(key =>
  url.searchParams.has(key) || fragment.has(key))) {
  window.history.replaceState(window.history.state, '', '/auth/confirmar' + url.search + url.hash)
}
const router = createBrowserRouter(corpusRoutes())
createRoot(root).render(<StrictMode><RouterProvider router={router} /></StrictMode>)
