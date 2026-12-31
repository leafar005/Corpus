import console from 'node:console'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { join, sep } from 'node:path'
import process from 'node:process'
import { URL } from 'node:url'
import { Script } from 'node:vm'
import { gzipSync } from 'node:zlib'
import { get as httpGet } from 'node:http'
import { get as httpsGet } from 'node:https'
import { text } from 'node:stream/consumers'
import { build } from 'esbuild'

const entries = await readdir('supabase/functions', { recursive: true })
const entryPoints = entries
  .filter((path) => path.endsWith(sep + 'index.ts') || (path.startsWith('_shared' + sep) && path.endsWith('.ts')))
  .map((path) => join('supabase/functions', path))
assert.ok(entryPoints.length)
await build({ entryPoints, outdir: 'scratch/functions', write: false, logLevel: 'warning' })
const read = (path) => readFile(join('dist', path))
const worker = (await read('firebase-messaging-sw.js')).toString()
new Script(worker)
const manifest = JSON.parse((await read('manifest.webmanifest')).toString())
assert.equal(manifest.start_url, '/')
for (const icon of manifest.icons) {
  const png = await read(icon.src)
  assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), icon.sizes)
}
const html = (await read('index.html')).toString()
const launches = [...html.matchAll(/<link rel="apple-touch-startup-image" href="\/([^"]+)" media="([^"]+)"/g)]
assert.equal(launches.length, 46)
for (const [, path, media] of launches) {
  const [width, height, ratio] = media.match(/\d+/g).map(Number)
  const expected = [width * ratio, height * ratio]
  if (media.includes('landscape')) expected.reverse()
  const png = await read(path)
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], expected, path)
}
const blocked = /\b(?:none|noindex)\b/i
function checkIndexing(document, source) {
  for (const [meta] of document.matchAll(/<meta\b[^>]*>/gi)) {
    if (/\bname\s*=\s*["']?(?:robots|googlebot)\b/i.test(meta)) {
      assert.doesNotMatch(meta, blocked, source + ' bloquea la indexación mediante ' + meta)
    }
  }
}
checkIndexing(html, 'index.html')
const robots = (await read('robots.txt')).toString().split(/\r?\n/)
for (const path of ['/', '/inicio', '/llms.txt', '/.well-known/ard.json', '/manifest.webmanifest']) {
  assert.ok(robots.includes('Allow: ' + path + '$'), 'Falta permiso de rastreo para ' + path)
}
assert.ok(robots.includes('Disallow: /'))
const summary = (await read('llms.txt')).toString()
assert.match(summary, /^# Corpus\r?\n/)
assert.match(summary, /\[[^\]\r\n]+\]\(https:\/\/corpus-games\.vercel\.app\/\)/)
const ard = JSON.parse((await read('.well-known/ard.json')).toString())
const app = ard.entries.find((entry) => entry.type === 'application/manifest+json')
assert.ok(app && !('data' in app), 'Falta la referencia al manifiesto web en ARD')
assert.equal(app.displayName, manifest.name)
assert.equal(app.url, 'https://corpus-games.vercel.app/manifest.webmanifest')
assert.match(app.identifier, /^urn:air:corpus-games\.vercel\.app:[\w-]+(:[\w-]+)?$/)
assert.ok(app.representativeQueries.length >= 2 && app.representativeQueries.length <= 5)

// Node fetch sends Sec-Fetch-Mode: cors. Vercel deliberately excludes CORS
// requests from the SPA fallback. Exercise the same path as a browser navigation.
function requestDocument(url, type) {
  const get = new URL(url).protocol === 'https:' ? httpsGet : httpGet
  const headers = { Accept: type }
  if (type === 'text/html') headers['Sec-Fetch-Mode'] = 'navigate'
  return new Promise((resolve, reject) => {
    get(url, { headers, signal: globalThis.AbortSignal.timeout(15000) }, resolve).on('error', reject)
  })
}

async function checkOrigin(origin) {
  for (const [path, type] of Object.entries({
    '/': 'text/html',
    '/inicio': 'text/html',
    '/cuenta/entrar': 'text/html',
    '/auth/confirmar': 'text/html',
    '/robots.txt': 'text/plain',
    '/llms.txt': 'text/plain',
    '/.well-known/ard.json': 'application/json',
    '/manifest.webmanifest': 'application/manifest+json',
  })) {
    const url = origin + path
    const response = await requestDocument(url, type)
    assert.ok(response.statusCode === 200, url + ' devolvió HTTP ' + response.statusCode)
    const received = response.headers['content-type']?.split(';')[0]
    assert.ok(received === type, url + ' devolvió ' + received + '. Se esperaba ' + type)
    const body = await text(response)
    if (type === 'text/html') {
      assert.equal(response.headers['x-frame-options'], 'DENY', url)
      assert.equal(response.headers['referrer-policy'], 'no-referrer', url)
      assert.equal(response.headers['x-content-type-options'], 'nosniff', url)
      const policy = response.headers['content-security-policy'] ?? ''
      assert.match(policy, /frame-ancestors 'none'(?:;|$)/, url)
      assert.match(policy, /script-src 'self'(?:;|$)/, url)
      const directive = response.headers['x-robots-tag'] ?? ''
      assert.doesNotMatch(directive, blocked, url + ' X-Robots-Tag: ' + directive)
      checkIndexing(body, url)
    } else {
      const expected = (await read(path.slice(1))).toString()
      assert.ok(body.replaceAll('\r\n', '\n') === expected.replaceAll('\r\n', '\n'), url + ' difiere de dist/')
    }
  }
}

const main = html.match(/<script[^>]+src="\/(assets\/index-[\w-]+\.js)"/)?.[1]
assert.ok(main && worker.includes(main), 'Falta la entrada de la aplicación en el precaché')
const size = gzipSync(await read(main)).length
assert.ok(size <= 115000, 'La entrada supera el objetivo de 115 kB gzip de la fase 1.')
const files = (await readdir('dist', { recursive: true, withFileTypes: true })).filter((f) => f.isFile())
const sums = []
const precache = []
for (const file of files) {
  const path = join(file.parentPath, file.name).split(sep).slice(1).join('/')
  assert.ok(
    /^(?:index\.html|(?:robots|llms)\.txt|manifest\.webmanifest|firebase-messaging-sw\.js|\.well-known\/(?:assetlinks|ard)\.json|icons\/[\w-]+\.png|assets\/[\w.-]+-[\w-]{8,}\.[\w]+)$/.test(
      path,
    ),
    'Salida inesperada: ' + path,
  )
  if (worker.includes('"' + path + '"')) {
    assert.ok(
      /^(?:index\.html|manifest\.webmanifest|icons\/Icon-192\.png|assets\/(?:index-[\w-]+\.(?:css|js)|(?:favicon|logo_full_light)-[\w-]+\.png))$/.test(
        path,
      ),
    )
    precache.push(path)
  }
  sums.push(
    createHash('sha256')
      .update(await read(path))
      .digest('hex') +
      '  ' +
      path,
  )
}
assert.ok(precache.includes('index.html') && precache.includes(main) && precache.length <= 8)
assert.ok(precache.some((name) => name.startsWith('assets/logo_full_light-') && html.includes(name)))
await mkdir('artifacts', { recursive: true })
await writeFile('artifacts/web-SHA256SUMS.txt', sums.sort().join('\n') + '\n')
console.log({ functions: entryPoints.length, files: files.length, entryGzipBytes: size, precache })

// An optional deployed origin also checks changes made by the CDN after the build.
if (process.argv[2]) {
  try {
    const origin = new URL(process.argv[2]).origin
    await checkOrigin(origin)
    console.log('Archivos de rastreo y cabeceras verificados en ' + origin)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
