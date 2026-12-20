import type { RouteObject } from 'react-router'
import type { TabPath } from '../../app/navigation'
import { accountScreen } from '../../app/entry'

const gameRoute: RouteObject = { path: ':id', handle: { layout: 'banner' }, lazy: async () => ({ Component: (await import('./Detail')).Detail }) }
const bundleRoute: RouteObject = { path: 'bundle/:bundleId', lazy: async () => ({ Component: (await import('./Bundle')).Bundle }) }
const explore = async () => ({ Component: (await import('./Explore')).Explore })
const profileChildren: RouteObject[] = [
  {path:'amigos',lazy:async()=>({Component:(await import('../social/Friends')).Friends})},
  {path:'notificaciones',lazy:async()=>({Component:(await import('../social/Notices')).Inbox})},
  {path:'post/:postId',lazy:async()=>({Component:(await import('../social/Feed')).PostPage})},
  {path:'resena/:reviewId',lazy:async()=>({Component:(await import('../library/Profile')).ReviewPage})},
  ...['logros','logros/:achievementId',':userId/logros',':userId/logros/:achievementId'].map(path=>({path,lazy:async()=>({Component:(await import('../library/Achievements')).Achievements})})),
]
export const catalogRoutes: Record<TabPath, RouteObject[]> = {
  '/actividad': [
    {index:true,lazy:async()=>({Component:(await import('../social/Feed')).Feed})},
    ...profileChildren,gameRoute,bundleRoute,
  ],
  '/perfil': [{index:true,handle:{layout:'banner'},lazy:async()=>({Component:(await import('../library/Profile')).Profile})},...profileChildren,gameRoute,bundleRoute],
  '/mis-juegos': [{index:true,lazy:async()=>({Component:(await import('../library/Library')).Library})},...profileChildren,gameRoute,bundleRoute],
  '/inicio': [{ index: true, handle: { layout: 'home' }, ...accountScreen(async () => (await import('./Home')).Home) }, ...profileChildren, gameRoute, bundleRoute],
  '/buscar': [{ index: true, lazy: explore }, { path: 'grupo/:kind/:groupId', lazy: explore }, { path: 'seleccionar', lazy: explore }, ...profileChildren, gameRoute, bundleRoute],
}
