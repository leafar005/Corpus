import { useMemo } from 'react'
import { useAccount } from '../account/AccountLayout'
import { completions } from '../library/data'
import { completionByGame } from '../library/reviewModel'
import { useRead } from './CatalogUI'
import { userBadges } from './homeRepository'

export function useCoverMarks(enabled = true) {
  const owner = useAccount().user.id
  const states = useRead('badges', [owner], (signal) => userBadges(owner, signal), enabled)
  const history = useRead('completions', [owner], (signal) => completions(owner, signal), enabled)
  const types = useMemo(
    () => (enabled && history.data ? completionByGame(history.data) : undefined),
    [enabled, history.data],
  )
  return { badges: enabled ? states.data : undefined, types }
}
