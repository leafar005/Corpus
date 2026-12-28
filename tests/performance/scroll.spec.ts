import { test, expect } from '../e2e/browser'
import { first } from '../fixtures/supabase'
import { socialFixture, socialState } from '../fixtures/social'
import type { Page } from '@playwright/test'

async function sample(page: Page) {
  return page.evaluate(async () => {
    const height = () => document.documentElement.scrollHeight
    scrollTo(0, 0)
    await new Promise(requestAnimationFrame)
    const initial = height()
    const frames: number[] = []
    let last = 0
    for (let i = 0; i <= 90; i++) {
      const time = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
      if (last) frames.push(time - last)
      last = time
      if (i < 90) scrollBy(0, 65)
    }
    frames.sort((a, b) => a - b)
    return {
      initial, delta: height() - initial, y: scrollY,
      p50: Number(frames[44]!.toFixed(1)), p95: Number(frames[85]!.toFixed(1)),
    }
  })
}

test('desplazamiento con y sin carátulas y referencia estática', async ({ context, page }, info) => {
  const state = socialState()
  for (let id = 1000; id < 2200; id++) {
    state.tables.games!.push({ igdb_id: id, title: 'Colección ' + id })
    state.tables.user_games!.push({ user_id: first, game_id: id, status: 'beaten' })
  }
  await socialFixture(context, first, state)
  for (const covers of [false, true]) {
    // Reuse a single local fixture to isolate row geometry from network latency.
    if (covers) for (const game of state.tables.games!) game.cover_url = 'https://images.igdb.com/cover.jpg'
    await page.goto('/mis-juegos?vista=biblioteca')
    await page.getByRole('link', { name: /Colección 1000/ }).waitFor()
    if (covers) await page.locator('[data-index] img[data-ready]').first().waitFor()
    const result = await sample(page)
    console.log(JSON.stringify({ browser: info.project.name, sample: covers ? 'covers' : 'labels', ...result }))
    expect(result.y).toBe(5850)
    // Uniform rows should keep the estimated scrollbar within one row.
    expect(Math.abs(result.delta)).toBeLessThan(150)
    await expect(page.locator('[data-index]').first()).not.toHaveAttribute('data-index', '0')
    if (covers) {
      const size = page.viewportSize()!
      const visibleColumns = () => page.evaluate(() => {
        const rows = [...document.querySelectorAll<HTMLElement>('[data-index]')]
        const middle = rows.find((row) => {
          const box = row.getBoundingClientRect()
          return box.top <= innerHeight / 2 && box.bottom >= innerHeight / 2
        })
        return middle?.childElementCount ?? 0
      })
      await page.setViewportSize({ width: 390, height: size.height })
      await expect.poll(visibleColumns).toBe(3)
      await page.setViewportSize({ width: 1280, height: size.height })
      // The default 76px rail leaves room for one more card than the 244px sidebar.
      await expect.poll(visibleColumns).toBe(7)
      await page.getByRole('button', { name: 'Desplegar barra lateral' }).click()
      await expect.poll(visibleColumns).toBe(6)
      await page.getByRole('button', { name: 'Plegar barra lateral' }).click()
      await expect.poll(visibleColumns).toBe(7)
      await page.setViewportSize(size)
    }
    await page.evaluate(() => scrollTo(0, 0))
  }
  await page.goto('about:blank')
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<div style="height:100000px;background:repeating-linear-gradient(#eee,#fff 180px)"></div>')
  const control = await sample(page)
  expect(control.y).toBe(5850)
  console.log(JSON.stringify({ browser: info.project.name, sample: 'static', ...control }))
})
