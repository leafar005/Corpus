/* global window, document, navigator, caches, localStorage, location */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { URL } from 'node:url'
import process from 'node:process'
import console from 'node:console'
import { chromium, expect } from '@playwright/test'
import { build } from 'esbuild'

const fallback = process.argv[2]
assert.ok(fallback, 'Indica la copia preparada por scripts/prepare-rollback.mjs')
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
}
let root = resolve('dist')
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const file = resolve(root, '.' + (['/', '/design'].includes(url.pathname) ? '/index.html' : url.pathname))
  if (!file.startsWith(root + sep)) return res.writeHead(400).end()
  try {
    const body = await readFile(file)
    res
      .writeHead(200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-cache',
      })
      .end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = 'http://127.0.0.1:' + server.address().port
const browser = await chromium.launch()
try {
  const context = await browser.newContext()
  await context.route('**/*', (r) => (new URL(r.request().url()).origin === origin ? r.continue() : r.abort()))
  // Supply FlutterFire's two modules from the pinned SDK without contacting its CDN.
  const sdk = await build({
    stdin: {
      contents:
        "import * as app from 'firebase/app'; import * as messaging from 'firebase/messaging'; window.firebase_core=app; window.firebase_messaging=messaging",
      resolveDir: process.cwd(),
    },
    bundle: true,
    format: 'iife',
    write: false,
  })
  await context.routeWebSocket(/^wss?:/, (socket) => socket.close())
  const page = await context.newPage()
  await page.addInitScript(() =>
    window.addEventListener('flutter-first-frame', () => {
      document.documentElement.dataset.legacy = 'first-frame'
    }),
  )
  await page.goto(origin + '/design')
  await page.getByRole('heading', { name: 'Fundamentos' }).waitFor()
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    await caches.open('unrelated')
    localStorage.setItem('test-preservation', 'yes')
  })
  assert.ok((await page.evaluate(() => caches.keys())).some((k) => k.startsWith('workbox-precache')))
  root = resolve(fallback)
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.ready).update()
  })
  await expect
    .poll(
      () =>
        page.evaluate(async () => ({
          rootRegistered: (await navigator.serviceWorker.getRegistrations()).some(
            (r) => r.scope === location.origin + '/',
          ),
          caches: await caches.keys(),
        })),
      { timeout: 10000 },
    )
    .toEqual({ rootRegistered: false, caches: ['unrelated'] })
  await page.addInitScript({ content: sdk.outputFiles[0].text })
  await page.goto(origin)
  await page.waitForFunction(() => document.documentElement.dataset.legacy === 'first-frame')
  assert.equal(await page.evaluate(() => localStorage.getItem('test-preservation')), 'yes')
  console.log(
    'PASS Chromium. Flutter first frame, root worker removed, unrelated cache and local storage preserved.',
  )
} finally {
  await browser.close()
  server.close()
}
