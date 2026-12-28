import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { IconX } from '@tabler/icons-react'
import { SagaTrophy } from './SagaTrophy'
import { slugOf, type AwardTier } from './awardModel'
import s from './awards.module.css'

export type Award = { id: string; name: string; xp_reward: number; tier: AwardTier; complete: boolean }

export function Unlock({ award, dismiss }: { award: Award; dismiss: () => void }) {
  const [paused, pause] = useState(false)
  const slug = slugOf(award.id)
  useEffect(() => {
    if (paused) return
    const timeout = setTimeout(dismiss, 5500)
    return () => clearTimeout(timeout)
  }, [paused, dismiss])
  return (
    <aside
      className={s.unlock}
      aria-live="polite"
      onMouseEnter={() => pause(true)}
      onMouseLeave={() => pause(false)}
      onFocus={() => pause(true)}
      onBlur={() => pause(false)}
    >
      <Link to={'/perfil/logros/' + encodeURIComponent(award.id)} onClick={dismiss}>
        <SagaTrophy slug={slug} tier={award.tier} complete={award.complete} />
        <div>
          <small>Logro desbloqueado · {award.tier} · +{award.xp_reward} XP</small>
          <strong>{award.name}</strong>
        </div>
      </Link>
      <button type="button" aria-label="Cerrar logro" onClick={dismiss}>
        <IconX size={18} />
      </button>
    </aside>
  )
}
