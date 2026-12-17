import { useCallback, useEffect, useRef } from 'react'

// One timer per list. Scrolling, dragging off a target or unmounting cancels it.
export function useLongPress() {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef({ x: 0, y: 0 })
  const held = useRef(false)
  const cancel = useCallback(() => clearTimeout(timer.current), [])
  useEffect(() => cancel, [cancel])
  return (hold: () => void, tap?: () => void) => ({
    onPointerDown(e: React.PointerEvent) {
      cancel()
      held.current = false
      if (!e.isPrimary || e.button !== 0) return
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        held.current = true
        hold()
      }, 520)
    },
    onPointerMove(e: React.PointerEvent) {
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel()
    },
    onPointerLeave: cancel,
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onContextMenu(e: React.MouseEvent) {
      if (tap || held.current) e.preventDefault()
    },
    onClick(e: React.MouseEvent) {
      if (held.current && e.detail !== 0) e.preventDefault()
      else tap?.()
    },
  })
}
