export const corpusTabs = [
  { path: '/inicio', label: 'Inicio' },
  { path: '/buscar', label: 'Explorar' },
  { path: '/actividad', label: 'Actividad' },
  { path: '/mis-juegos', label: 'Mis juegos' },
  { path: '/perfil', label: 'Perfil' },
] as const

export type TabPath = (typeof corpusTabs)[number]['path']

export function tabForPath(pathname: string) {
  const root = pathname.split('/')[1]
  if (!root) return '/inicio'
  if (root === 'bundles') return '/buscar'
  return corpusTabs.find(tab => tab.path === '/' + root)?.path
}

export function bundleDestination(pathname: string) {
  const suffix = pathname.slice('/bundles'.length).replace(/^\/+|\/+$/g, '')
  return suffix ? '/buscar/bundle/' + suffix : '/buscar'
}
export function inSettings(pathname: string) {
  return pathname === '/informacion' || /^\/ajustes(?:\/|$)/.test(pathname)
}
