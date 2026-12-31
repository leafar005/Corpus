import type { ReactNode } from 'react'
import s from './components.module.css'

export function PresenceAvatar({ online, children }: { online: boolean; children: ReactNode }) {
  return (
    <span className={s.avatarFrame} data-avatar>
      {children}
      {online && <span className={s.online} role="img" aria-label="En línea" title="En línea" />}
    </span>
  )
}
