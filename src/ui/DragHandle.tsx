import { useRef, type PointerEvent } from 'react'
import { IconGripVertical } from '@tabler/icons-react'
import s from './dragHandle.module.css'

export function DragHandle({
  label,
  index,
  move,
  disabled,
}: {
  label: string
  index: number
  move: (target: number) => void
  disabled?: boolean
}) {
  const target = useRef<HTMLElement | null>(null)
  function clear() {
    target.current?.removeAttribute('data-dropping')
    target.current = null
  }
  function locate(e: PointerEvent<HTMLButtonElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const list = e.currentTarget.closest('ol')
    const item = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-order]')
    clear()
    if (item && item.closest('ol') === list && Number(item.dataset.order) !== index) {
      target.current = item
      item.dataset.dropping = ''
    }
  }
  return (
    <button
      type="button"
      className={s.grip}
      aria-label={'Reordenar ' + label}
      disabled={disabled}
      title="Arrastra o usa las flechas para reordenar"
      onKeyDown={(e) => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
        e.preventDefault()
        move(index + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1))
      }}
      onPointerDown={(e) => {
        if (e.isPrimary && e.button === 0) e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        const list = e.currentTarget.closest('dialog ol')
        if (list) {
          const bounds = list.getBoundingClientRect()
          if (e.clientY < bounds.top + 32 || e.clientY > bounds.bottom - 32)
            list.scrollBy(0, e.clientY < bounds.top + 32 ? -20 : 20)
        } else if (e.clientY < 48 || e.clientY > window.innerHeight - 60)
          window.scrollBy(0, e.clientY < 48 ? -20 : 20)
        locate(e)
      }}
      onLostPointerCapture={clear}
      onPointerCancel={clear}
      onPointerUp={(e) => {
        locate(e)
        const to = target.current?.dataset.order
        clear()
        if (to !== undefined) move(Number(to))
      }}
    >
      <IconGripVertical size={19} aria-hidden />
    </button>
  )
}
