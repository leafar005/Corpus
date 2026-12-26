import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import s from './components.module.css'

export function Dialog({ title, children, onCancel }: { title: string; children: ReactNode; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef(onCancel)
  cancelRef.current = onCancel
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    let downOutside = false
    const isOutside = (target: EventTarget | null, clientX: number, clientY: number) => {
      if (target !== dialog) return false
      const rect = dialog.getBoundingClientRect()
      return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom
    }
    const onPointerDown = (event: PointerEvent) => {
      downOutside = isOutside(event.target, event.clientX, event.clientY)
    }
    const onClick = (event: MouseEvent) => {
      const outside = event.detail > 0 && downOutside && isOutside(event.target, event.clientX, event.clientY)
      downOutside = false
      if (outside) cancelRef.current()
    }
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('click', onClick)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('click', onClick)
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={s.dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
    >
      <h3 id={id}>{title}</h3>
      {children}
    </dialog>
  )
}
