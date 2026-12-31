import {
  IconBookmarkFilled,
  IconCircleCheck,
  IconCircleX,
  IconDeviceGamepadFilled,
  IconHeartFilled,
  IconTrophyFilled,
  IconBook,
  IconPuzzleFilled,
  IconInfinity,
  IconPlayerPause,
  IconPlayerPauseFilled,
} from '@tabler/icons-react'
import { completionTypes, statusOf } from '../library/reviewModel'
import { filterOptions } from './filterOptions'
import { statusLabels } from './model'
import s from './marks.module.css'

export const statusIcons = {
  playing: IconDeviceGamepadFilled,
  wishlist: IconHeartFilled,
  to_play: IconBookmarkFilled,
  abandoned: IconCircleX,
  beaten: IconCircleCheck,
  completed: IconTrophyFilled,
  on_hold: IconPlayerPause,
}
export const subIcons = {
  story: IconBook,
  story_extras: IconPuzzleFilled,
  endless: IconInfinity,
  on_hold: IconPlayerPauseFilled,
  '100_percent': IconTrophyFilled,
}
export type Badge = { status: string; rating?: number }
export function CoverMarks({
  category,
  badge,
  type,
  showStatus = false,
}: {
  category?: number
  badge?: Badge
  type?: string
  showStatus?: boolean
}) {
  const code = statusOf(badge?.status)
  const rating = badge?.rating
  const sub =
    code === 'completed'
      ? '100_percent'
      : code === 'on_hold'
        ? 'on_hold'
        : code === 'playing' && ['on_hold', 'endless'].includes(type ?? '')
          ? type
          : code === 'beaten' && ['story', 'story_extras', '100_percent'].includes(type ?? '')
            ? type
            : undefined
  const Extra = sub && subIcons[sub as keyof typeof subIcons]
  const label = category && filterOptions.game_type.find(([n]) => n === category)?.[1]
  const score = rating && rating > 0 ? Number(rating.toFixed(1)) : undefined
  const State =
    showStatus && code
      ? !['beaten', 'completed', 'on_hold'].includes(code)
        ? statusIcons[code]
        : code === 'beaten' && !score && !Extra
          ? statusIcons.beaten
          : undefined
      : undefined
  return (
    <>
      {Boolean(label) && (
        <span className={s.category} data-type={category} aria-hidden>
          {label}
        </span>
      )}
      {(score || State || Extra) && (
        <span className={s.marks} aria-hidden>
          {score && <b title={String(score)}>{score}</b>}
          {State && code && (
            <span data-state={code} title={statusLabels[code]}>
              <State size={15} stroke={2.25} />
            </span>
          )}
          {Extra && sub && (
            <span data-extra={sub} title={completionTypes[sub]}>
              <Extra size={16} stroke={2.4} />
            </span>
          )}
        </span>
      )}
    </>
  )
}
