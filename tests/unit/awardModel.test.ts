import { describe, expect, it } from 'vitest'
import { awardProgress, awardTier, groupMilestones } from '../../src/features/library/awardModel'

describe('niveles de los logros', () => {
  it.each([
    ['Oro'],
    ['Bronce', 'Oro'],
    ['Bronce', 'Plata', 'Oro'],
    ['Bronce', 'Plata', 'Oro', 'Platino'],
    ['Bronce', 'Plata', 'Oro', 'Platino', 'Diamante'],
  ])('asigna los metales por posición del hito (%#)', (...expected) => {
    expect(expected.map((_, i) => awardTier(i + 1, expected.length))).toEqual(expected)
  })

  it('ordena por objetivo y usa el mayor hito obtenido, aunque falte otro de nivel inferior', () => {
    const groups = groupMilestones([
      { id: 'zelda_all', xp_reward: 50 },
      { id: 'zelda_1', xp_reward: 100 },
      { id: 'lone_wolf', xp_reward: 200 },
      { id: 'zelda_2', xp_reward: 80, saga_target: 3 },
    ])
    const items = groups.get('zelda')!
    expect(items.map(item => item.id)).toEqual(['zelda_1', 'zelda_2', 'zelda_all'])
    const earned = new Map([['lone_wolf', '2026-01-01']])
    expect(awardProgress(items, earned)).toMatchObject({ tier: 'Bloqueado', count: 0, total: 3 })
    earned.set('zelda_2', '2026-01-02')
    expect(awardProgress(items, earned)).toMatchObject({ tier: 'Plata', count: 1, top: { id: 'zelda_2' } })
    earned.set('zelda_all', '2026-01-03')
    earned.set('zelda_1', '2026-01-04')
    expect(awardProgress(items, earned)).toMatchObject({ tier: 'Oro', count: 3, top: { id: 'zelda_all' } })
  })
})
