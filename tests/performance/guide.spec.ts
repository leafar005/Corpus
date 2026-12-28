import { expect, test } from '../e2e/browser'
import { designSession, mockSupabase } from '../fixtures/supabase'

test('guía de diseño en pantalla pequeña, primera carga, recarga y desplazamiento', async ({
  context, page, browserName,
}) => {
  await mockSupabase(context)
  await designSession(context)
  await page.setViewportSize({ width: 390, height: 520 })
  const loads = []
  for (const warm of [false, true]) {
    if (warm) await page.reload({ waitUntil: 'commit' })
    else await page.goto('/design', { waitUntil: 'commit' })
    await expect(page.getByRole('heading', { name: 'Fundamentos' })).toBeVisible()
    loads.push(await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const entries = [...performance.getEntriesByType('navigation'),
        ...performance.getEntriesByType('resource')] as PerformanceResourceTiming[]
      return { ms: Math.round(performance.now()), bytes: entries.reduce((sum, e) => sum + e.transferSize, 0) }
    }))
  }
  const stats = await page.evaluate(async () => {
    const ticks: number[] = []
    let previous = performance.now()
    const before = scrollY
    for (let frame = 0; frame < 60; frame++) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      ticks.push(now - previous)
      previous = now
      window.scrollBy({ top: 8, behavior: 'instant' })
    }
    return { distance: scrollY - before, scrollP95ms: ticks.sort((a, b) => a - b)[56] }
  })
  expect(stats.distance).toBeGreaterThan(0)
  console.log(JSON.stringify({ browserName, first: loads[0], reload: loads[1], ...stats }))
})
