import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { IconAdjustmentsHorizontal } from '@tabler/icons-react'
import { reduceMotion, slideEasing } from '../../ui/motion'
import s from './catalog.module.css'

type Props = { ref?: Ref<HTMLDetailsElement>; count: number; children: () => ReactNode }

export function FilterPanel({ ref, count, children }: Props) {
  const [phase, setPhase] = useState<'closed' | 'open' | 'closing'>('closed')
  const body = useRef<HTMLDivElement>(null)
  const motion = useRef<Animation | null>(null)
  useLayoutEffect(() => () => { motion.current?.cancel() }, [])
  useLayoutEffect(() => {
    const panel = body.current
    const closing = phase === 'closing'
    if (!panel) return
    // Measure the visible height before interrupting an earlier click.
    const from = closing || motion.current ? panel.getBoundingClientRect().height : 0
    motion.current?.cancel()
    motion.current = null
    if (reduceMotion() || !panel.animate) return
    const height = panel.getBoundingClientRect().height
    const animation = panel.animate([
      { height: from + 'px', overflow: 'hidden' },
      { height: (closing ? 0 : height) + 'px', overflow: 'hidden' },
    ], {
      id: closing ? 'filters-close' : 'filters-open',
      duration: closing ? 220 : 420,
      easing: closing ? slideEasing : 'cubic-bezier(.32,.08,.28,1)',
      fill: 'both',
    })
    motion.current = animation
    animation.onfinish = () => {
      if (motion.current !== animation) return
      motion.current = null
      if (closing) setPhase('closed')
      else animation.cancel() // Return to auto height for wrapping and filter changes.
    }
  }, [phase])

  return (
    <details ref={ref} className={s.filters} open={phase !== 'closed'}>
      <summary title="Filtros y orden" aria-label="Filtros y orden" onClick={event => {
        event.preventDefault()
        setPhase(phase !== 'open' ? 'open' : reduceMotion() || !body.current?.animate ? 'closed' : 'closing')
      }}>
        <IconAdjustmentsHorizontal size={17} aria-hidden />
        <span>Filtros y orden</span>{count > 0 && ' · ' + count}
      </summary>
      {phase !== 'closed' && (
        <div ref={body} className={s.filterPanel} inert={phase === 'closing'}>
          <div className={s.filterCard}>{children()}</div>
        </div>
      )}
    </details>
  )
}
