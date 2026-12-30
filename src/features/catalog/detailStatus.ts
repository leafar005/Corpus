import {
  IconBookmarkFilled,
  IconCircleCheck,
  IconCircleX,
  IconDeviceGamepadFilled,
  IconHeartFilled,
  IconPlayerPause,
  IconTrophyFilled,
} from '@tabler/icons-react'

export const detailStatusIcons = {
  wishlist: IconHeartFilled,
  to_play: IconBookmarkFilled,
  playing: IconDeviceGamepadFilled,
  beaten: IconCircleCheck,
  completed: IconTrophyFilled,
  abandoned: IconCircleX,
  on_hold: IconPlayerPause,
}
