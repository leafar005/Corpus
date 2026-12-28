import { milestone } from './profileModel'

export const slugOf = (id: string) => id.replace(/_(\d+|all)$/, '')

const tiers = ['Bronce', 'Plata', 'Oro', 'Platino', 'Diamante'] as const
export type AwardTier = typeof tiers[number] | 'Bloqueado'

export function awardTier(level: number, total: number): AwardTier {
  if (level <= 0) return 'Bloqueado'
  if (total <= 2 && level === total) return 'Oro'
  return tiers[Math.min(level, tiers.length) - 1]!
}

// A target is a game count, not the ordinal of its milestone. Use the same
// order for the profile, the progression page and the unlock notification.
export function groupMilestones<T extends { id: string }>(definitions: T[]) {
  const grouped = new Map<string, T[]>()
  for (const item of definitions) {
    const slug = slugOf(item.id)
    const group = grouped.get(slug) ?? []
    group.push(item)
    grouped.set(slug, group)
  }
  for (const group of grouped.values()) group.sort((a, b) => milestone(a) - milestone(b))
  return grouped
}

export function awardProgress<T extends { id: string }>(items: T[], unlocked: ReadonlyMap<string, unknown>) {
  const earned = items.filter(item => unlocked.has(item.id))
  const top = earned.at(-1)
  const level = top ? items.indexOf(top) + 1 : 0
  return { top, count: earned.length, total: items.length, tier: awardTier(level, items.length) }
}
