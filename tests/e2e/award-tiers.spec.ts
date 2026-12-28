import type { Locator } from '@playwright/test'
import { test, expect } from './browser'
import { libraryFixture } from '../fixtures/library'
import { first } from '../fixtures/supabase'

test('el nivel conserva su color entre perfil y progresión y el candado contrasta en ambos temas', async ({
  page, context,
}) => {
  const { tables } = await libraryFixture(context)
  const sagas = ['mario', 'zelda', 'sonic', 'halo', 'persona']
  const tiers = ['Bronce', 'Plata', 'Oro', 'Platino', 'Diamante']
  for (const [level, slug] of [...sagas, 'kirby'].entries()) {
    for (let i = 1; i <= 5; i++) {
      const id = slug + '_' + i
      tables.achievements!.push({ id, name: slug + ' ' + i, xp_reward: i * 10, rarity: 'rare' })
      if (level < sagas.length && i <= level + 1) {
        tables.user_achievements!.push({ achievement_id: id, user_id: first, unlocked_at: '2026-01-01' })
      }
    }
  }
  await page.goto('/perfil')
  const panel = page.getByRole('region', { name: 'Logros', exact: true })
  const colors = (parent: Locator) => Promise.all(sagas.map(async (slug, i) => {
    const badge = parent.locator('[data-saga="' + slug + '"]')
    await expect(badge).toHaveAttribute('data-tier', tiers[i]!)
    return badge.evaluate(el => getComputedStyle(el).backgroundImage)
  }))
  const profileColors = await colors(panel)
  expect(new Set(profileColors).size).toBe(5)
  await expect(panel.locator('[data-award-state="locked"]')).toHaveCount(0)
  await panel.getByRole('link', { name: 'Ver todos' }).click()
  const cards = page.locator('article[data-detail="false"]')
  const locked = cards.locator('[data-saga="kirby"]')
  await expect(locked).toHaveAttribute('data-award-state', 'locked')
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme })
    expect(await colors(cards)).toEqual(profileColors)
    await expect(locked.locator('span svg')).toHaveCSS('color', 'rgb(255, 255, 255)')
    await expect(locked.locator('span')).toHaveCSS('background-color', 'rgb(17, 18, 26)')
    await expect(locked).toHaveCSS('background-image', 'none')
  }
  await page.getByRole('link', { name: 'halo', exact: true }).click()
  const steps = page.locator('li[data-tier]')
  await expect(steps).toHaveCount(5)
  expect(await steps.evaluateAll(list => list.map(el => el.getAttribute('data-tier'))))
    .toEqual(['Bronce', 'Plata', 'Oro', 'Platino', 'Bloqueado'])
  await expect(steps.last()).toContainText('Diamante')
  await expect(steps.last()).toContainText('Pendiente')
})
