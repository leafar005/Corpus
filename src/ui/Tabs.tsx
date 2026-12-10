import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import s from './components.module.css'

export function Tabs({ label, panels }: { label: string; panels: readonly { title: string; content: ReactNode }[] }) {
  const prefix = useId()
  const [active, setActive] = useState(0)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const keyboardMove = useRef(false)
  useLayoutEffect(() => {
    if (keyboardMove.current) refs.current[active]?.focus()
    keyboardMove.current = false
  }, [active])
  return <>
    <div role="tablist" aria-label={label} className={s.tabs}>{panels.map(({ title }, i) => (
      <button key={title} type="button" role="tab" id={prefix + '-tab-' + i} aria-controls={prefix + '-panel-' + i}
        aria-selected={i === active} tabIndex={i === active ? 0 : -1} ref={node => { refs.current[i] = node }}
        onClick={() => setActive(i)} onKeyDown={event => {
          const targets: Record<string, number> = { Home: 0, End: panels.length - 1, ArrowLeft: (i + panels.length - 1) % panels.length, ArrowRight: (i + 1) % panels.length }
          const next = targets[event.key]
          if (next === undefined) return
          event.preventDefault()
          keyboardMove.current = next !== i
          setActive(next)
        }}>{title}</button>
    ))}</div>
    {panels.map(({ title, content }, i) => <div key={title} role="tabpanel" hidden={i !== active} tabIndex={0}
      className={s.panel} aria-labelledby={prefix + '-tab-' + i} id={prefix + '-panel-' + i}>{content}</div>)}
  </>
}
