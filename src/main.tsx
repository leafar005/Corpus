import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { corpusRoutes } from './app/routes'
import './ui/tokens.css'

const root = document.getElementById('root')
if (!root) throw new Error('Falta el contenedor de Corpus.')
const router = createBrowserRouter(corpusRoutes())
createRoot(root).render(<StrictMode><RouterProvider router={router} /></StrictMode>)
