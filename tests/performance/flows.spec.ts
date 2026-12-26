import { test, expect } from '../e2e/browser'
import { first } from '../fixtures/supabase'
import { socialFixture, socialState } from '../fixtures/social'
import type { Page } from '@playwright/test'

async function scroll(page: Page) {
  return page.evaluate(async () => {
    const intervals: number[] = []
    let last = 0
    let cards = 0
    const times: number[] = []
    const supported = PerformanceObserver.supportedEntryTypes.includes('longtask')
    const observer = supported
      ? new PerformanceObserver((batch) => times.push(...batch.getEntries().map((e) => e.duration)))
      : null
    observer?.observe({ entryTypes: ['longtask'] })
    for (let i = 0; i < 90; i++) {
      const now = await new Promise<number>((done) => requestAnimationFrame(done))
      if (last) intervals.push(now - last)
      last = now
      scrollBy(0, 65)
      cards = Math.max(cards, document.querySelectorAll('a[href^="/mis-juegos/"]').length)
    }
    observer?.disconnect()
    return {
      p95: Number(intervals.sort((a, b) => a - b)[Math.ceil(0.95 * intervals.length) - 1]?.toFixed(1)),
      cards,
      longTasks: supported ? times.length : null,
      scroll: scrollY,
    }
  })
}
async function now(page: Page) {
  return page.evaluate(() => performance.now())
}
async function ready(page: Page) {
  return page.evaluate(() => new Promise<number>((done) => requestAnimationFrame(() => done(performance.now()))))
}

test('biblioteca, búsquedas, actividad e importación con datos locales', async ({ page, context }, info) => {
  const state = socialState()
  for (let id = 1000; id < 2200; id++) {
    state.tables.games!.push({ igdb_id: id, title: 'Colección ' + id })
    state.tables.user_games!.push({ user_id: first, game_id: id, status: 'beaten' })
  }
  await socialFixture(context, first, state)
  const start = Date.now()
  await page.goto('/mis-juegos?vista=biblioteca')
  const firstCard = page.getByRole('link', { name: /Colección 1000/ })
  await firstCard.waitFor()
  const cold = Date.now() - start
  const motion = await scroll(page)
  expect(motion.cards).toBeGreaterThan(0)
  expect(motion.cards).toBeLessThan(150)
  expect(motion.scroll).toBeGreaterThan(1000)
  await page.evaluate(() => scrollTo(0, 0))
  const warm: number[] = []
  const cdp = info.project.name === 'chromium' ? await context.newCDPSession(page) : undefined
  const heap = async () => {
    if (!cdp) return null
    await cdp.send('HeapProfiler.collectGarbage')
    return (await cdp.send('Runtime.getHeapUsage')).usedSize
  }
  const heapBefore = await heap()
  for (let i = 0; i < 5; i++) {
    await page.getByRole('link', { name: 'Estantería', exact: true }).click()
    await page.getByText('La estantería está vacía.').waitFor()
    const start = await now(page)
    await page.getByRole('link', { name: 'Mi biblioteca' }).click()
    await firstCard.waitFor()
    warm.push(Math.round((await ready(page)) - start))
  }
  expect(state.pages).toEqual([0, 500, 1000])
  const heapAfter = await heap()
  const libraryFilters = await page.locator('details input[type=checkbox]').count()
  const filter = page.getByRole('searchbox', { name: 'Filtrar por título' })
  const filterStart = await now(page)
  await filter.fill('Colección 21')
  await page.getByRole('link', { name: /Colección 2100/ }).waitFor()
  const filterMs = Math.round((await ready(page)) - filterStart)
  const activityStart = Date.now()
  await page.goto('/actividad')
  await page.getByText('Partida en equipo').waitFor()
  const activity = Date.now() - activityStart
  const exploreStart = Date.now()
  await page.goto('/buscar')
  await page.getByLabel('Buscar por título').waitFor()
  const explore = Date.now() - exploreStart
  const hiddenFilters = await page.locator('details input[type=checkbox]').count()
  expect(libraryFilters).toBe(0)
  expect(hiddenFilters).toBe(0)
  await page.getByLabel('Buscar por título').fill('Horizonte 2')
  const searchStart = await now(page)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await page.getByRole('heading', { name: 'Resultados' }).waitFor()
  await page.getByRole('link', { name: 'Horizonte II', exact: true }).waitFor()
  const search = Math.round((await ready(page)) - searchStart)
  await page.goto('/ajustes/integraciones')
  const file = page.getByLabel('Seleccionar archivo')
  await file.waitFor()
  await context.route('**/functions/v1/igdb-proxy', async (route) => {
    const query: string = route.request().postDataJSON().query
    const ids =
      query
        .match(/where id = \(([\d,]+)\)/)?.[1]
        ?.split(',')
        .map(Number) ?? []
    await route.fulfill({ json: ids.map((id) => ({ id, name: 'Juego ' + id })) })
  })
  // Construct the large file in the page to exclude the Playwright transport from the measurement.
  const bytes = 25 * 1024 * 1024 - 1
  const importStart = await file.evaluate((node: HTMLInputElement, size) => {
    const data = JSON.stringify([
      {
        items: Array.from({ length: 1000 }, (_, i) => ({
          game: { id: 3000 + i, name: 'Juego ' + (3000 + i), description: 'x'.repeat(25900) },
          review: { status: 'BEATEN', rating: 8 },
        })),
      },
    ])
    const mockFile = new File([data, ' '.repeat(size - data.length)], 'grande.json', { type: 'application/json' })
    const list = new DataTransfer()
    list.items.add(mockFile)
    node.files = list.files
    const start = performance.now()
    node.dispatchEvent(new Event('change', { bubbles: true }))
    return start
  }, bytes)
  await expect(page.getByText('1000 de 1000', { exact: true })).toBeVisible({ timeout: 20000 })
  const importMs = Math.round((await ready(page)) - importStart)
  const rows = await page.getByRole('article').count()
  expect(rows).toBeLessThan(45)
  console.log(
    JSON.stringify({
      engine: info.project.name,
      cold,
      warmMedian: warm.sort((a, b) => a - b)[2],
      motion,
      heapBefore,
      heapAfter,
      libraryFilters,
      filterMs,
      explore,
      hiddenFilters,
      activity,
      search,
      bytes,
      importMs,
      rows,
    }),
  )
})
