import console from 'node:console'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { Script } from 'node:vm'
import { gzipSync } from 'node:zlib'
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
    /^(?:index\.html|robots\.txt|manifest\.webmanifest|firebase-messaging-sw\.js|\.well-known\/assetlinks\.json|icons\/[\w-]+\.png|assets\/[\w.-]+-[\w-]{8,}\.[\w]+)$/.test(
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
