import { useLayoutEffect } from 'react'
import { reduceMotion, slideEasing } from '../ui/motion'
import { appleMobile } from '../platform/pwa'
import type { BackPreviews } from './backPreviews'

// The document keeps its scroll offset. The parent has a separate viewport,
// so the gesture only changes the foreground's horizontal transform.
function pagePreview(reader: HTMLElement, show: () => () => void) {
  let hide: (() => void) | undefined
  let animation: Animation | undefined
  let timeout: number | undefined
  let distance = 0
  function reset() {
    window.clearTimeout(timeout)
    if (animation) {
      animation.onfinish = null
      animation.cancel()
      animation = undefined
    }
    if (!distance) return
    distance = 0
    hide?.()
    hide = undefined
    delete reader.dataset.backSwipe
    reader.style.removeProperty('transform')
  }
  function drag(dx: number) {
    if (!distance) {
      // A restored tab can still be entering from either side. Its animation
      // would override the inline transform until the next animation frame.
      for (const motion of reader.getAnimations()) {
        if (['page-forward', 'page-next', 'page-previous'].includes(motion.id)) motion.finish()
      }
      hide = show()
      reader.dataset.backSwipe = ''
    }
    distance = Math.min(innerWidth, dx)
    reader.style.transform = 'translate3d(' + distance + 'px,0,0)'
  }
  function finish(back: () => void) {
    const remaining = innerWidth - distance
    animation = reader.animate([
      { transform: reader.style.transform }, { transform: 'translate3d(100%,0,0)' },
    ], { duration: Math.min(165, remaining * .55), easing: slideEasing, fill: 'forwards' })
    animation.onfinish = () => {
      // Leave the parent visible until React commits the POP. Recover if the
      // browser declines to navigate, for example after an interrupted swipe.
      timeout = window.setTimeout(reset, 1000)
      back()
    }
  }
  return { drag, finish, reset, busy: () => !!animation }
}

// Keep native scrolling passive until a single finger starts near the left
// edge. A cancelled gesture (including Safari taking over) must never go back.
export function useBackSwipe(mobile: boolean, key: string, parentKey: () => string | undefined, previews: BackPreviews) {
  useLayoutEffect(() => {
    const root = document.getElementById('contenido')
    if (!mobile || !root) return
    const feed = document.querySelector<HTMLElement>('[data-feed-behind]')
    const show = feed ? () => {
      feed.dataset.preview = ''
      return () => { delete feed.dataset.preview }
    } : previews.find(root, key, parentKey())
    const preview = show && !reduceMotion() && typeof root.animate === 'function' ? pagePreview(root, show) : undefined
    const reserveEdge = appleMobile()
    let start: Pick<Touch, 'identifier' | 'clientX' | 'clientY'> | undefined
    let button: HTMLElement | null = null
    let horizontal = false
    let scroll = 0
    function detach() {
      start = undefined
      horizontal = false
      button = null
      root?.removeEventListener('touchmove', move)
      root?.removeEventListener('touchend', end)
    }
    function cancel() {
      detach()
      preview?.reset()
    }
    function begin(event: TouchEvent) {
      if (preview?.busy()) return
      cancel()
      const finger = event.touches[0]
      if (!finger || event.touches.length !== 1 || finger.clientX > Math.min(innerWidth * .25, 96) ||
        event.defaultPrevented || !(event.target instanceof Element) ||
        event.target.closest('dialog, input, textarea, select, [contenteditable], [role="slider"], [data-carousel], [data-segments], [data-stories]') ||
        document.querySelector('dialog[open]') || (window.visualViewport?.scale ?? 1) > 1) return
      button = root!.querySelector<HTMLElement>('[data-back-button]:not([inert] *)')
      if (!button && !parentKey()) return
      const { identifier, clientX, clientY } = finger
      // Safari can take the edge before the first move. Even after a reload
      // or eviction, keep the current page visible until Back can commit.
      if (reserveEdge && clientX < 20 && event.cancelable && !event.target.closest('a,button')) {
        event.preventDefault()
      }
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
      preview?.drag(dx)
    }
    function end(event: TouchEvent) {
      const touch = event.changedTouches[0]
      const origin = start
      const control = button
      const claimed = horizontal
      detach()
      if (!origin || !touch || touch.identifier !== origin.identifier || event.touches.length ||
        !claimed || event.defaultPrevented || document.querySelector('dialog[open]')) return cancel()
      const dx = touch.clientX - origin.clientX
      if (dx < Math.max(50, Math.min(84, innerWidth * .16)) || dx < 1.6 * Math.abs(touch.clientY - origin.clientY)) return cancel()
      if (event.cancelable) event.preventDefault()
      // Respect page-specific returns, e.g. closing an editor or a collection.
      const back = () => {
        if (control?.isConnected) control.click()
        else if (parentKey() && history.state?.idx > 0) history.back()
      }
      if (preview) preview.finish(back)
      else back()
    }
    function onPop() {
      if (!preview?.busy()) cancel()
    }
    root.addEventListener('touchstart', begin, { passive: !reserveEdge })
    root.addEventListener('touchcancel', cancel)
    window.addEventListener('popstate', onPop)
    return () => {
      cancel()
      root.removeEventListener('touchstart', begin)
      root.removeEventListener('touchcancel', cancel)
      window.removeEventListener('popstate', onPop)
    }
  }, [mobile, key, parentKey, previews])
}
