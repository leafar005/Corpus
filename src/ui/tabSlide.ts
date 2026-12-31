import { slideEasing } from './motion'
import { retainSnapshotImages } from './blobImages'

const strips = '[data-carousel], [data-segments]'

// Capture the outgoing DOM before React replaces it. The copy has no React
// components, subscriptions or interactive controls and never affects layout.
export function captureTab(panel: HTMLElement, shared?: HTMLImageElement) {
  const box = panel.getBoundingClientRect()
  if (!box.width || box.bottom <= 0 || box.top >= innerHeight) return null
  // WebKit has to lay out and composite both trees for the duration of a
  // slide. Skip the copy for long pages, even if most cards are offscreen.
  if (!shared && matchMedia('(max-width: 799px)').matches &&
    (box.height > innerHeight * 3 || panel.getElementsByTagName('*').item(450))) return null
  const copy = document.createElement('div')
  copy.className = panel.className
  for (const child of panel.childNodes) copy.append(child.cloneNode(true))
  // Match by position before sanitizing the copy. A game can appear in several rows.
  const poster = shared && copy.getElementsByTagName('img')[Array.from(panel.getElementsByTagName('img')).indexOf(shared)]
  for (const node of copy.querySelectorAll('dialog, iframe, video, audio, [data-tab-exit]')) node.remove()
  for (const node of copy.querySelectorAll('[id], [name], a[href], [data-section-panel], [data-game-cover]')) {
    node.removeAttribute('id')
    node.removeAttribute('name')
    if (node.tagName === 'A') node.removeAttribute('href')
    node.removeAttribute('data-section-panel')
    node.removeAttribute('data-game-cover')
  }
  const scroll = Array.from(panel.querySelectorAll(strips), strip => strip.scrollLeft)
  return { copy, box, scroll, poster, releaseImages: retainSnapshotImages(panel) }
}

export type TabSnapshot = ReturnType<typeof captureTab>

export function mountSnapshot(panel: HTMLElement, { copy, box, scroll }: NonNullable<TabSnapshot>) {
  const layer = document.createElement('div')
  layer.dataset.tabExit = ''
  layer.inert = true
  layer.setAttribute('aria-hidden', 'true')
  // Keep the same container queries and inherited grid sizes as the live panel.
  // A containing block for fixed elements can shift the origin on mobile.
  const top = Math.max(0, box.top)
  layer.style.width = box.width + 'px'
  layer.style.height = innerHeight - top + 'px'
  layer.append(copy)
  panel.after(layer)
  const origin = layer.getBoundingClientRect()
  layer.style.left = box.left - origin.left + 'px'
  layer.style.top = top - origin.top + 'px'
  layer.scrollTop = top - box.top
  copy.querySelectorAll(strips).forEach((strip, i) => { strip.scrollLeft = scroll[i] ?? 0 })
  return layer
}

export function slideTab(panel: HTMLElement, snapshot: TabSnapshot, fromRight: boolean, id: string) {
  if (!snapshot) return
  const timing = { duration: 280, easing: slideEasing }
  const layer = mountSnapshot(panel, snapshot)
  let exit: Animation | undefined = snapshot.copy.animate([
    { transform: 'translateX(0)' },
    { transform: `translateX(${fromRight ? -100 : 100}%)` },
  ], { ...timing, id: 'tab-exit', fill: 'forwards' })

  // Clip the moving edge at the panel boundary to leave adjacent columns still.
  const enter = panel.animate([
    { transform: `translateX(${fromRight ? 100 : -100}%)`, clipPath: fromRight ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)' },
    { transform: 'translateX(0)', clipPath: 'inset(0 0 0 0)' },
  ], { ...timing, id })
  const stop = () => {
    enter.onfinish = enter.oncancel = null
    enter.cancel()
    exit?.cancel()
    exit = undefined
    layer.remove()
    layer.replaceChildren()
    snapshot.releaseImages()
    window.removeEventListener('resize', stop)
  }
  enter.onfinish = enter.oncancel = stop
  window.addEventListener('resize', stop)
  return stop
}
