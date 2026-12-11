import type { RouteObject } from 'react-router'
import type { TabPath } from '../../app/navigation'

export const gameRoute: RouteObject = { path: ':id', lazy: async () => ({ Component: (await import('./Detail')).Detail }) }
export const bundleRoute: RouteObject = { path: 'bundle/:bundleId', lazy: async () => ({ Component: (await import('./Bundle')).Bundle }) }
const explore = async () => ({ Component: (await import('./Explore')).Explore })
export const catalogRoutes: Partial<Record<TabPath, RouteObject[]>> = {
  '/inicio': [{ index: true, lazy: async () => ({ Component: (await import('./Home')).Home }) }, gameRoute, bundleRoute],
  '/buscar': [{ index: true, lazy: explore }, { path: 'grupo/:kind/:groupId', lazy: explore }, { path: 'seleccionar', lazy: explore }, gameRoute, bundleRoute],
}
