/// <reference lib="webworker" />
import { clientsClaim, type WorkboxPlugin } from 'workbox-core'
import {
  precacheAndRoute,
  createHandlerBoundToURL,
  cleanupOutdatedCaches,
  type PrecacheEntry,
} from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { CacheFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'
import { appPath, notification, pushTarget } from './targets'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: PrecacheEntry[] }
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [], directoryIndex: '', cleanURLs: false })
registerRoute(
  ({ request, url, sameOrigin }) => sameOrigin && request.mode === 'navigate' && appPath(url.pathname),
  createHandlerBoundToURL('/index.html'),
)
const publicOnly: WorkboxPlugin = {
  cacheWillUpdate: async ({ response }) =>
    response.ok &&
    !response.redirected &&
    !/private|no-store/i.test(response.headers.get('cache-control') ?? '') &&
    /^(?:application\/javascript|text\/(?:javascript|css)|font\/|image\/)/i.test(
      response.headers.get('content-type') ?? '',
    )
      ? response
      : null,
}
// Only hashed resources emitted by Vite. Never handle Supabase, remote images or API requests.
registerRoute(
  ({ request, url, sameOrigin }) =>
    sameOrigin &&
    !url.search &&
    !request.headers.has('authorization') &&
    /^\/assets\/[\w.-]+-[\w-]{8,}\.(?:js|css|woff2?|ttf|webp|jpg|png)$/.test(url.pathname),
  new CacheFirst({
    cacheName: 'corpus-public-v1',
    // A module preload and a same-origin fetch can differ in Origin on Vite.
    // These content-hashed public files are identical across those requests.
    matchOptions: { ignoreVary: true },
    plugins: [
      publicOnly,
      new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 14 * 86400, purgeOnQuotaError: true }),
    ],
  }),
)
self.addEventListener('message', (event) => {
  if (event.data?.type === 'CORPUS_ACTIVATE') event.waitUntil(self.skipWaiting())
})
// Web FCM registers a token against this worker. One native listener also handles
// notification payloads without Firebase's second, automatic background display.
self.addEventListener('push', (event) => {
  let input: unknown
  try {
    input = event.data?.json()
  } catch {
    return
  }
  const { title, options } = notification(input)
  event.waitUntil(self.registration.showNotification(title, options))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data: unknown = event.notification.data
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const client =
        windows.find((c) => c.focused) ?? windows.find((c) => c.visibilityState === 'visible') ?? windows[0]
      if (client) {
        client.postMessage({ type: 'CORPUS_NOTIFICATION_CLICK', data })
        if (!client.focused) await client.focus().catch(() => undefined)
      } else await self.clients.openWindow(pushTarget(data))
    })(),
  )
})
