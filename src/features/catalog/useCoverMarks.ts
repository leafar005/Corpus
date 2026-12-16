import { useMemo } from 'react'
import { useAccount } from '../account/AccountLayout'
import { completions } from '../library/data'
import { completionByGame } from '../library/reviewModel'
import { useRead } from './CatalogUI'
import { userBadges } from './homeRepository'

export function useCoverMarks(enabled = true) {
  const owner = useAccount().user?.id
  const active = Boolean(owner) && enabled
  const states = useRead('badges', [owner], (signal) => userBadges(owner!, signal), active)
  const history = useRead('completions', [owner], (signal) => completions(owner!, signal), active)
  const types = useMemo(
    () => (active && history.data ? completionByGame(history.data) : undefined),
    [active, history.data],
  )
  return { badges: active ? states.data : undefined, types }
}
