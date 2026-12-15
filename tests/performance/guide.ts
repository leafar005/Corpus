import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { once } from 'node:events'
import {designSession} from '../fixtures/supabase'
import { chromium } from '@playwright/test'
import type { Browser } from '@playwright/test'

const types: Record<string, string> = {
  '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript',
  '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.webmanifest': 'application/manifest+json',
}

async function serveBuild(directory: string) {
  const root = resolve(directory)
  await readFile(resolve(root, 'index.html'))
  const cache = new Map<string, Buffer>()
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname
      const file = resolve(root, '.' + (path === '/' || path === '/design' ? '/index.html' : path))
      if (!file.startsWith(root + sep)) { res.writeHead(400).end(); return }
      let body = cache.get(file)
      if (!body) {
        body = gzipSync(await readFile(file))
        cache.set(file, body)
      }
      res.writeHead(200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Content-Encoding': 'gzip', 'Content-Length': body.length,
        'Cache-Control': 'public, max-age=3600',
      }).end(body)
    } catch { res.writeHead(404).end() }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Puerto de benchmark no disponible.')
  return { origin: 'http://127.0.0.1:' + address.port, server }
}

async function sample(browser: Browser, origin: string, flutter: boolean) {
  const context = await browser.newContext({ viewport: { width: 390, height: 520 }, colorScheme: 'light', deviceScaleFactor: 1 })
  try {
    if (!flutter) await designSession(context)
    const page = await context.newPage()
    // El runner aislado omite el arranque de Auth que normalmente descarta el splash.
    await page.addInitScript(() => {
      window.addEventListener('flutter-first-frame', () => {
        document.documentElement.dataset.firstFlutterFrame = 'true'
        window.dispatchEvent(new Event('corpus-ready'))
      }, { once: true })
    })
    const loads = []
    for (const warm of [false, true]) {
      if (warm) await page.reload({ waitUntil: 'commit' })
      else await page.goto(flutter ? origin : origin + '/design', { waitUntil: 'commit' })
      await page.waitForFunction(isFlutter => isFlutter
        ? document.documentElement.dataset.firstFlutterFrame === 'true'
        : !!document.querySelector('main h3'), flutter, { polling: 'raf' })
      loads.push(await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const ready = performance.now()
        const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')] as PerformanceResourceTiming[]
        return { ms: Math.round(ready), bytes: entries.reduce((sum, entry) => sum + entry.transferSize, 0) }
      }))
    }
    // Las dos implementaciones reciben la misma secuencia de rueda en el contenido.
    await page.mouse.move(220, 420)
    const frames = page.evaluate(() => new Promise<number[]>(resolve => {
      const intervals: number[] = []
      let last = 0
      let start = 0
      function frame(now: number) {
        if (!start) start = now
        if (last) intervals.push(now - last)
        last = now
        if (now - start < 1100) requestAnimationFrame(frame)
        else resolve(intervals)
      }
      requestAnimationFrame(frame)
    }))
    const before = await page.screenshot()
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(0, 40)
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    const after = await page.screenshot()
    if (before.equals(after)) throw new Error('El gesto no cambió el contenido visible.')
    const intervals = (await frames).sort((a, b) => a - b)
    return { cold: loads[0], warm: loads[1], scrollP95ms: intervals[Math.ceil(intervals.length * .95) - 1] }
  } finally { await context.close() }
}

// El modo fixture usa la misma clave de sesión ficticia que las pruebas del navegador.
const web = await serveBuild('scratch/web-fixture')
const flutter = await serveBuild('scratch/phase1/flutter-build')
try {
  // Chromium en Windows escribe los mensajes del proceso GPU en el directorio de trabajo.
  process.chdir('scratch/phase1')
  const browser = await chromium.launch()
  try {
    console.log('Chromium', browser.version(), '390×520, DPR 1')
    for (let run = 1; run <= 5; run++) {
      for (const name of run % 2 ? ['Flutter', 'TS'] : ['TS', 'Flutter']) {
        const isFlutter = name === 'Flutter'
        const result = await sample(browser, isFlutter ? flutter.origin : web.origin, isFlutter)
        console.log(JSON.stringify({ run, name, ...result }))
      }
    }
  } finally { await browser.close() }
} finally {
  web.server.close()
  flutter.server.close()
}
