import { isNative } from './runtime'
import { pushTarget } from './targets'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let install: InstallPrompt | undefined
let waiting: ServiceWorker | undefined
let applying: ServiceWorker | undefined
let registration: Promise<ServiceWorkerRegistration> | undefined
const change = () => window.dispatchEvent(new Event('corpus:install'))
export const standalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || Reflect.get(navigator, 'standalone') === true
export const appleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export function installation() {
  return { installed: standalone(), available: !!install, waiting: !!waiting, apple: appleMobile() }
}
export async function promptInstall() {
  const prompt = install
  if (!prompt) return
  install = undefined
  change()
  await prompt.prompt()
  await prompt.userChoice
}
export function updateBlocked() {
  return !!document.querySelector('dialog[open], [aria-busy="true"], form:focus-within')
}
export function activateUpdate() {
  if (!waiting || applying === waiting) return
  const worker = waiting
  const url = location.href
  applying = worker
  function activate(retry: boolean) {
    if (waiting !== worker || applying !== worker || worker.state !== 'installed') return
    if (location.href !== url || updateBlocked()) {
      applying = undefined
      return
    }
    worker.postMessage({ type: 'CORPUS_ACTIVATE' })
    // Retry once on the same safe screen, then allow a manual retry.
    if (!retry) window.setTimeout(() => activate(true), 650)
    else window.setTimeout(() => {
      if (waiting === worker && worker.state === 'installed') applying = undefined
    }, 1500)
  }
  // The update notice can be tapped while Settings is still replacing the
  // previous route. Let the outgoing view finish before changing controllers.
  const transition = document.getAnimations().find(a => a.id.startsWith('page-') && a.playState === 'running')
  if (!transition) return activate(false)
  const resume = () => requestAnimationFrame(() => activate(false))
  void transition.finished.then(resume, resume)
}
export function webRegistration() {
  if (!registration) {
    registration = navigator.serviceWorker
      .register('/firebase-messaging-sw.js', { scope: '/', updateViaCache: 'none' })
      .then(async (reg) => {
        const check = () => {
          if (reg.waiting && navigator.serviceWorker.controller) {
            waiting = reg.waiting
            change()
          }
        }
        const watch = () => {
          const worker = reg.installing
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed') check()
          })
          check()
        }
        reg.addEventListener('updatefound', watch)
        watch()
        let last = Date.now()
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden && Date.now() - last > 3600000) {
            last = Date.now()
            void reg.update().catch(() => {})
          }
        })
        return reg.active ? reg : navigator.serviceWorker.ready
      })
      .catch((error) => {
        registration = undefined
        throw error
      })
  }
  return registration
}

export function startWeb(navigate: (url: string) => void) {
  if (isNative()) return
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    install = event as InstallPrompt
    change()
  })
  window.addEventListener('appinstalled', () => {
    install = undefined
    change()
  })
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !isSecureContext) return
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.origin === location.origin && event.data?.type === 'CORPUS_NOTIFICATION_CLICK')
      navigate(pushTarget(event.data.data))
  })
  let first = !navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (first) {
      first = false
      // The first page may already have loaded its route before the worker took control.
      // Replay only public JS and CSS through the cache policy, using the HTTP cache.
      void (async () => {
        for (const resource of performance.getEntriesByType('resource')) {
          const url = new URL(resource.name, location.href)
          if (
            url.origin === location.origin &&
            !url.search &&
            /^\/assets\/[\w.-]+-[\w-]{8,}\.(?:js|css)$/.test(url.pathname)
          ) {
            if (await caches.match(url.href, { ignoreVary: true }).catch(() => undefined)) continue
            // Consume the response too. An unread stream can keep the
            // outgoing worker busy when a new version requests activation.
            void fetch(url, { cache: 'force-cache', credentials: 'omit' })
              .then(response => response.arrayBuffer())
              .catch(() => {})
          }
        }
      })()
    }
    waiting = undefined
    if (applying && navigator.serviceWorker.controller === applying) location.reload()
    else change()
  })
  const register = () => {
    const start = () =>
      void webRegistration().catch(() => window.dispatchEvent(new Event('corpus:worker-error')))
    if (typeof requestIdleCallback === 'function') requestIdleCallback(start, { timeout: 1200 })
    else window.setTimeout(start, 250)
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
