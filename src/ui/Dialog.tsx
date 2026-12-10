import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import s from './components.module.css'

export function Dialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} className={s.dialog} aria-labelledby={id} onCancel={event => {
    event.preventDefault()
    onCancel()
  }}><h3 id={id}>{title}</h3>{children}</dialog>
}
