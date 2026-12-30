import { expect, it } from 'vitest'
import { getTransformedRoutes, type GetRoutesProps, type RouteWithSrc } from '@vercel/routing-utils'
import config from '../../vercel.json'
import { appPath } from '../../src/platform/targets'

const { routes, error } = getTransformedRoutes(config as GetRoutesProps)
const rules = (routes ?? []).filter((route): route is RouteWithSrc => !('handle' in route))
const matches = (src: string, url: string) => new RegExp(src).test(new URL(url, 'https://corpus.test').pathname)

it('Vercel y la PWA solo recuperan el HTML de navegación para rutas del cliente', () => {
  expect(error).toBeNull()
  const rewrite = rules.find((r) => r.dest === '/index.html')!
  expect(rewrite.has).toEqual([{ type: 'header', key: 'accept', value: '.*text/html.*' }])
  expect(rewrite.missing).toEqual([
    { type: 'header', key: 'sec-fetch-mode', value: 'cors|no-cors|same-origin|websocket' },
  ])
  for (const path of [
    '/inicio',
    '/buscar/3',
    '/perfil/id/logros',
    '/actividad/post/id',
    '/mis-juegos',
    '/bundles/pack',
    '/design/inputs',
    '/cuenta',
    '/ajustes',
    '/informacion',
    '/auth/confirmar?code=example',
  ]) {
    expect(matches(rewrite.src, path)).toBe(true)
    expect(appPath(path.split('?')[0]!)).toBe(true)
  }
  for (const path of [
    '/rpc',
    '/rest/v1/users',
    '/api/demo',
    '/auth/v1/token',
    '/functions/v1/igdb-proxy',
    '/storage/v1/a',
    '/assets/error.js',
    '/inicio/error.css',
    '/design/style.css',
    '/icon.png',
    '/robots.txt',
    '/llms.txt',
    '/manifest.webmanifest',
    '/.well-known/ard.json',
    '/.well-known/assetlinks.json',
  ]) {
    expect(matches(rewrite.src, path)).toBe(false)
    expect(appPath(path)).toBe(false)
  }
})

it('la portada permite la indexación y los archivos de descubrimiento conservan su formato', () => {
  const headers = (path: string) => rules
    .filter((rule) => rule.headers && matches(rule.src, path))
    .flatMap((rule) => Object.entries(rule.headers!))
  for (const path of ['/', '/inicio', '/index.html']) {
    for (const [name, value] of headers(path)) {
      if (name.toLowerCase() === 'x-robots-tag') expect(value).not.toMatch(/\b(noindex|none)\b/i)
    }
  }
  for (const path of ['/robots.txt', '/llms.txt']) {
    expect(headers(path)).toContainEqual(['Content-Type', 'text/plain; charset=utf-8'])
  }
  expect(headers('/.well-known/ard.json')).toContainEqual(['Content-Type', 'application/json; charset=utf-8'])
})

it('solo los recursos con hash son inmutables', () => {
  const header = (path: string) => rules.find((r) => r.headers && matches(r.src, path))?.headers?.['Cache-Control']
  for (const path of ['/', '/index.html', '/ajustes', '/firebase-messaging-sw.js', '/manifest.webmanifest'])
    expect(header(path)).toContain('no-cache')
  expect(header('/assets/fuente-DU9U8wxQ.woff2')).toContain('immutable')
  expect(header('/assets/index.js')).toBeUndefined()
  expect(header('/icons/Icon-192.png')).not.toContain('immutable')
})

it.each(['/', '/index.html', '/inicio', '/perfil', '/auth/confirmar?code=example', '/assets/index-ABCD1234.js'])(
  'protege marcos, scripts y referencias de %s', path => {
    const headers = Object.assign({}, ...rules.filter(rule => rule.headers && matches(rule.src, path)).map(rule => rule.headers))
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers['Referrer-Policy']).toBe('no-referrer')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Content-Security-Policy'].split('; ')).toEqual(expect.arrayContaining([
      "script-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "worker-src 'self'",
    ]))
  },
)
