import { Capacitor, CapacitorHttp } from '@capacitor/core'

export function backendFetch(base: string, android = Capacitor.getPlatform() === 'android',
  nativeRequest = CapacitorHttp.request.bind(CapacitorHttp), web = globalThis.fetch.bind(globalThis)): typeof fetch {
  const functions = new URL(base.replace(/\/$/, '') + '/functions/v1/')
  return async (input, init) => {
    // Only the temporary iPhone preview has a same-origin catalog endpoint.
    // Auth, account data, other functions and release builds stay direct.
    if (import.meta.env.MODE === 'iphone' && !android && location.hostname.endsWith('.trycloudflare.com')) {
      const url = input instanceof Request ? input.url : String(input)
      if (url === functions.href + 'igdb-proxy') {
        const request = new Request(input, init)
        if (request.method === 'POST') {
          return web(functions.pathname + 'igdb-proxy', {
            method: 'POST', headers: request.headers, body: await request.text(), signal: request.signal,
            credentials: 'omit', redirect: 'error',
          })
        }
      }
    }
    if (!android) return web(input, init)
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (url.origin !== functions.origin || !url.pathname.startsWith(functions.pathname) ||
      request.method !== 'POST' || !request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return web(request)
    }
    request.signal.throwIfAborted()
    const data = await request.json()
    request.signal.throwIfAborted()
    // CapacitorHttp has no cancellation handle. Settle the caller immediately
    // and ignore either outcome of the outstanding native request. Never replay it.
    let abort: () => void
    const response = await new Promise<Awaited<ReturnType<typeof nativeRequest>>>((resolve, reject) => {
      abort = () => reject(request.signal.reason)
      request.signal.addEventListener('abort', abort, { once: true })
      nativeRequest({
        url: url.href, method: 'POST', headers: Object.fromEntries(request.headers), data,
        responseType: 'text', disableRedirects: true, connectTimeout: 15000, readTimeout: url.pathname === functions.pathname + 'steam-library-import' ? 130000 : 30000,
      }).then(resolve, reject)
    }).finally(() => request.signal.removeEventListener('abort', abort))
    request.signal.throwIfAborted()
    const body = response.status === 204 || response.status === 205 || response.status === 304 ? null :
      typeof response.data === 'string' ? response.data : JSON.stringify(response.data)
    return new Response(body, { status: response.status, headers: response.headers })
  }
}
