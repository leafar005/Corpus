import { expect, test } from '../e2e/browser'
import { catalogFixture } from '../fixtures/catalog'
import { first } from '../fixtures/supabase'
import { libraryFixture } from '../fixtures/library'
import type { Locator, Page } from '@playwright/test'

// Keep the measurement independent of the animation implementation. Include
// the wait for the first frame and sample the same 450 ms even without motion.
async function follow(control: Locator, destination: string) {
  return control.evaluate(async (node, selector) => {
    const start = performance.now()
    let last = start
    let ready = 0
    const frames: number[] = []
    if (node instanceof HTMLElement) node.click()
    while (performance.now() - start < 450 || !ready) {
      await new Promise(requestAnimationFrame)
      const time = performance.now()
      if (!ready && document.querySelector(selector)) ready = time - start
      frames.push(time - last)
      last = time
      if (time - start > 3000) throw new Error('No aparece ' + selector)
    }
    return { ready, frames }
  }, destination)
}

function percentile(samples: number[], fraction: number) {
  return Math.round(samples.sort((a, b) => a - b)[Math.ceil(samples.length * fraction) - 1]!)
}

async function roundTrips(engine: string, route: string, page: Page, a: string, b: string) {
  const start = page.locator(a)
  const end = page.locator(b)
  await follow(start, b)
  await follow(end, a)
  const samples = []
  for (let i = 0; i < 8; i++) {
    samples.push(await follow(start, b))
    samples.push(await follow(end, a))
  }
  for (const [direction, name] of ['ida', 'vuelta'].entries()) {
    const group = samples.filter((_, i) => i % 2 === direction)
    const frames = group.flatMap(s => s.frames)
    const median = percentile(group.map(s => s.ready), .5)
    const p95 = percentile(frames, .95)
    const over50ms = frames.filter(interval => interval > 50).length
    console.log(JSON.stringify({ engine, route, direction: name, median, p95, over50ms, frames: frames.length }))
    expect(median).toBeLessThan(450)
    if (route === 'ajustes') {
      expect.soft(p95, name + ' · intervalo p95 en ms').toBeLessThanOrEqual(50)
      expect.soft(over50ms / frames.length, name + ' · cuadros de más de 50 ms').toBeLessThan(.05)
    }
  }
}

for (const mode of ['activas', 'desactivadas']) {
  test.describe(mode, () => {
    test.use({ reducedMotion: 'no-preference' })
    test.beforeEach(async ({ context }) => {
      if (mode === 'desactivadas') {
        await context.addInitScript(owner => localStorage.setItem('corpus.disableTransitions.' + owner, '1'), first)
      }
    })

    test('navegación de ida y vuelta a una ficha con la caché caliente', async ({ context, page }, info) => {
      await catalogFixture(context, true)
      await page.goto('/buscar?q=Horizonte')
      const game = 'a[href="/buscar/41"]'
      const back = 'button[aria-label="Volver"]'
      await page.locator(game + ' img[data-ready]').waitFor()
      await roundTrips(info.project.name + ' · ' + mode, 'ficha', page, game, back)
    })

    test('navegación entre perfil y ajustes', async ({ context, page }, info) => {
      await libraryFixture(context)
      await page.goto('/perfil')
      const settings = 'main a[aria-label="Ajustes"]'
      const back = 'main a[aria-label="Volver al perfil"]'
      await page.locator(settings).waitFor()
      await roundTrips(info.project.name + ' · ' + mode, 'ajustes', page, settings, back)
    })
  })
}
