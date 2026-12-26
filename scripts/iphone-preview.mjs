// Private test server for a single HTTPS preview. Run after building with
// --mode iphone and copying the verified web output to scratch/iphone-pwa/dist.
import { Buffer } from 'node:buffer'
import process from 'node:process'
import { URL } from 'node:url'
import { loadEnv, preview } from 'vite'

const { AbortController, AbortSignal, fetch } = globalThis
const origin = process.argv[2]
const port = Number(process.argv[3] || 4173)
if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(origin)) throw new Error('Falta el origen HTTPS de prueba.')
const config = loadEnv('iphone', process.cwd(), 'VITE_')
const path = '/functions/v1/igdb-proxy'
const upstream = new URL(path, config.VITE_SUPABASE_URL)
if (upstream.protocol !== 'https:' || !config.VITE_SUPABASE_ANON_KEY) throw new Error('Falta la configuración web.')

// Keep the normal function contract and user rate limits. No caller-supplied
// destination, redirects, cookies or credentials from the server.
async function catalog(req, res, next) {
  if (req.url !== path) return next()
  res.setHeader('Cache-Control', 'no-store')
  const reject = (status) => res.writeHead(status).end()
  if (req.method !== 'POST') return reject(405)
  const { authorization, apikey } = req.headers
  if (
    req.headers.origin !== origin ||
    !authorization?.startsWith('Bearer ') ||
    apikey !== config.VITE_SUPABASE_ANON_KEY ||
    req.headers['content-type']?.split(';')[0] !== 'application/json'
  ) return reject(403)

  const cancel = new AbortController()
  res.on('close', () => cancel.abort())
  try {
    let size = 0
    const body = []
    for await (const chunk of req) {
      size += chunk.length
      if (size > 128 * 1024) return reject(413)
      body.push(chunk)
    }
    const result = await fetch(upstream, {
      method: 'POST',
      redirect: 'error',
      headers: { authorization, apikey, 'content-type': 'application/json' },
      body: Buffer.concat(body),
      signal: AbortSignal.any([cancel.signal, AbortSignal.timeout(15000)]),
    })
    const data = await result.bytes()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (result.headers.has('retry-after')) res.setHeader('Retry-After', result.headers.get('retry-after'))
    res.writeHead(result.status).end(data)
  } catch {
    if (!res.destroyed) reject(502)
  }
}

function staticHeaders(req, res, next) {
  const path = (req.url || '/').split('?')[0]
  if (/^\/assets\/[\w.-]+-[\w-]{8,}\.[\w]+$/.test(path)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  } else if (path.startsWith('/icons/')) {
    res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate')
  } else if (path === '/manifest.webmanifest') {
    res.setHeader('Content-Type', 'application/manifest+json')
    res.setHeader('Cache-Control', 'no-cache, must-revalidate')
  } else if (path === '/.well-known/ard.json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Cache-Control', 'no-cache, must-revalidate')
  } else if (path === '/robots.txt' || path === '/llms.txt') {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, must-revalidate')
  } else if (path === '/' || !path.includes('.')) {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate')
  }
  next()
}

await preview({
  configFile: false,
  build: { outDir: 'scratch/iphone-pwa/dist' },
  preview: { host: '127.0.0.1', port, strictPort: true, cors: false, allowedHosts: [new URL(origin).hostname] },
  plugins: [{
    name: 'corpus-preview-catalog',
    configurePreviewServer(server) {
      server.middlewares.use(staticHeaders)
      server.middlewares.use(catalog)
    },
  }],
})
