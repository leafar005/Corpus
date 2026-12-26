import { useMemo } from 'react'
import { useAccount } from '../account/AccountLayout'
import { reviewReferences } from '../library/data'
import { latestByGame, displayStatus, effectiveRating } from '../library/reviewModel'
import { useRead } from './CatalogUI'
import { userBadges } from './homeRepository'

export function useCoverMarks(enabled = true) {
  const owner = useAccount().user.id
  const states = useRead('badges', [owner], (signal) => userBadges(owner, signal), enabled)
  const history = useRead('completions', [owner], (signal) => reviewReferences(owner, signal), enabled)
  return useMemo(() => {
    if (!enabled) return {}
    const badges = new Map(states.data)
    const types = new Map<number, string>()
    for (const [id, row] of latestByGame(history.data ?? [])) {
      badges.set(id, { status: displayStatus(row.status, row.completion_type) ?? String(row.status), rating: effectiveRating(row) })
      types.set(id, String(row.completion_type ?? ''))
    }
    return { badges, types }
  }, [enabled, history.data, states.data])
}
