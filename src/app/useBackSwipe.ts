import { useEffect } from 'react'

// Keep native scrolling passive until a single finger starts near the left
// edge. A cancelled gesture (including Safari taking over) must never go back.
export function useBackSwipe(mobile: boolean, key: string, hasParent: () => boolean) {
  useEffect(() => {
    const root = document.getElementById('contenido')
    if (!mobile || !root) return
    let start: Pick<Touch, 'identifier' | 'clientX' | 'clientY'> | undefined
    let button: HTMLElement | null = null
    let horizontal = false
    let scroll = 0
    function cancel() {
      start = undefined
      horizontal = false
      button = null
      root?.removeEventListener('touchmove', move)
      root?.removeEventListener('touchend', end)
    }
    function begin(event: TouchEvent) {
      cancel()
      const finger = event.touches[0]
      if (!finger || event.touches.length !== 1 || finger.clientX > Math.min(innerWidth * .25, 96) ||
        event.defaultPrevented || !(event.target instanceof Element) ||
        event.target.closest('dialog, input, textarea, select, [contenteditable], [role="slider"], [data-carousel], [data-segments], [data-stories]') ||
        document.querySelector('dialog[open]') || (window.visualViewport?.scale ?? 1) > 1) return
      button = root!.querySelector<HTMLElement>('[data-back-button]:not([inert] *)')
      if (!button && !hasParent()) return
      const { identifier, clientX, clientY } = finger
      start = { identifier, clientX, clientY }
      scroll = window.scrollY
      root!.addEventListener('touchmove', move, { passive: false })
      root!.addEventListener('touchend', end, { passive: false })
    }
    function move(event: TouchEvent) {
      const touch = event.touches[0]
      if (!start || !touch || touch.identifier !== start.identifier || event.touches.length !== 1) return cancel()
      const dx = touch.clientX - start.clientX
      const dy = Math.abs(touch.clientY - start.clientY)
      if (!horizontal && Math.max(Math.abs(dx), dy) < 8) return
      if (dx <= 0 || dy > dx || Math.abs(window.scrollY - scroll) > 6) return cancel()
      horizontal = true
      if (event.cancelable) event.preventDefault()
    }
    function end(event: TouchEvent) {
      const touch = event.changedTouches[0]
      const origin = start
      const control = button
      const claimed = horizontal
      cancel()
      if (!origin || !touch || touch.identifier !== origin.identifier || event.touches.length ||
        !claimed || event.defaultPrevented || document.querySelector('dialog[open]')) return
      const dx = touch.clientX - origin.clientX
      if (dx < Math.max(50, Math.min(84, innerWidth * .16)) || dx < 1.6 * Math.abs(touch.clientY - origin.clientY)) return
      if (event.cancelable) event.preventDefault()
      // Respect page-specific returns, e.g. closing an editor or a collection.
      if (control?.isConnected) control.click()
      else if (hasParent() && history.state?.idx > 0) history.back()
    }
    root.addEventListener('touchstart', begin, { passive: true })
    root.addEventListener('touchcancel', cancel)
    window.addEventListener('popstate', cancel)
    return () => {
      cancel()
      root.removeEventListener('touchstart', begin)
      root.removeEventListener('touchcancel', cancel)
      window.removeEventListener('popstate', cancel)
    }
  }, [mobile, key, hasParent])
}
