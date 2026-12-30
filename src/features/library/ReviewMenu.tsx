import { useId, useLayoutEffect, useRef, useState } from 'react'
import { IconDotsVertical, IconEdit, IconPlus, IconTrash } from '@tabler/icons-react'
import r from './review.module.css'

export function ReviewMenu({ add, edit, remove }: {
  add: () => void
  edit: () => void
  remove: () => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()

  useLayoutEffect(() => {
    const panel = menu.current
    const button = trigger.current
    if (!open || !panel || !button) return
    const { top, bottom } = button.getBoundingClientRect()
    const spaceBelow = window.innerHeight - bottom - (window.innerWidth < 800 ? 88 : 0)
    if (spaceBelow < panel.offsetHeight + 16 && top > panel.offsetHeight + 16)
      panel.dataset.above = 'true'
    panel.querySelector('button')?.focus({ preventScroll: true })
    function dismiss(event: Event) {
      if (event.target instanceof Node && !panel?.contains(event.target) && !button?.contains(event.target))
        setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('focusin', dismiss)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('focusin', dismiss)
    }
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  return (
    <div className={r.options}>
      <button
        type="button"
        ref={trigger}
        title="Opciones de reseñas"
        aria-label="Opciones de reseñas"
        aria-haspopup="menu"
        aria-controls={open ? id : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <IconDotsVertical size={21} aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          className={r.menu}
          role="menu"
          tabIndex={-1}
          aria-label="Opciones de reseñas"
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              setOpen(false)
              return
            }
            if (event.key === 'Escape') {
              event.preventDefault()
              close()
              return
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
            event.preventDefault()
            const items = Array.from(event.currentTarget.querySelectorAll('button'))
            const index = items.findIndex((item) => item === event.target)
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
              : (index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
            items[next]?.focus()
          }}
        >
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => { close(); add() }}>
            <IconPlus size={19} aria-hidden /> Añadir reseña
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => { close(); edit() }}>
            <IconEdit size={19} aria-hidden /> Editar reseña
          </button>
          <button type="button" role="menuitem" tabIndex={-1} onClick={() => { close(); remove() }}>
            <IconTrash size={19} aria-hidden /> Borrar juego
          </button>
        </div>
      )}
    </div>
  )
}
