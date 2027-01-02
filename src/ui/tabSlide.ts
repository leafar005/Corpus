import { slideEasing } from './motion'
import { retainSnapshotImages } from './blobImages'

export const strips = '[data-carousel], [data-segments], [data-stories]'

// Keep the geometry of offscreen rows without copying long threads, artwork
// and their descendants. Sticky bars are measured at their painted position.
function copyViewport(node: Node, offsets: number[]): Node {
  if (!(node instanceof HTMLElement)) return node.cloneNode(true)
  const copy = node.cloneNode(false) as HTMLElement
  if (node.matches(strips)) offsets.push(node.scrollLeft)
  if (node.childElementCount) {
    const box = node.getBoundingClientRect()
    if (box.height && (box.bottom < -32 || box.top > innerHeight + 32)) {
      Object.assign(copy.style, {
        visibility: 'hidden', height: box.height + 'px', width: box.width + 'px',
      })
      return copy
    }
  }
  for (const child of node.childNodes) copy.append(copyViewport(child, offsets))
  return copy
}

// Capture the outgoing DOM before React replaces it. The copy has no React
// components, subscriptions or interactive controls and never affects layout.
export function captureTab(panel: HTMLElement, shared?: HTMLImageElement, preview = false) {
  const box = panel.getBoundingClientRect()
  if (!box.width || box.bottom <= 0 || box.top >= innerHeight) return null
  if (panel.hasAttribute('data-feed-behind')) {
    box.y = -panel.scrollTop
    box.height = panel.scrollHeight
  }
  // WebKit has to lay out and composite both trees for the duration of a
  // slide. Skip the copy for long pages, even if most cards are offscreen.
  const large = !shared && matchMedia('(max-width: 799px)').matches &&
    (box.height > innerHeight * 3 || !!panel.getElementsByTagName('*').item(450))
  if (large && !preview) return null
  const copy = document.createElement('div')
  copy.className = panel.className
  const offsets: number[] = []
  for (const child of panel.childNodes) copy.append(large ? copyViewport(child, offsets) : child.cloneNode(true))
  // Match by position before sanitizing the copy. A game can appear in several rows.
  const poster = shared && copy.getElementsByTagName('img')[Array.from(panel.getElementsByTagName('img')).indexOf(shared)]
  for (const node of copy.querySelectorAll('dialog, iframe, video, audio, [data-tab-exit], input[type=password]')) node.remove()
  for (const node of copy.querySelectorAll('[id], [name], a[href], [data-section-panel], [data-game-cover]')) {
    node.removeAttribute('id')
    node.removeAttribute('name')
    if (node.tagName === 'A') node.removeAttribute('href')
    node.removeAttribute('data-section-panel')
    node.removeAttribute('data-game-cover')
  }
  const scroll = Array.from(panel.querySelectorAll(strips), strip => strip.scrollLeft)
  if (preview) {
    // A detached lazy image would otherwise wait for IntersectionObserver
    // on the first frame of the gesture, even if it is already in memory.
    for (const img of copy.querySelectorAll<HTMLImageElement>('img[loading=lazy]:is([data-ready], [src^="blob:"])')) {
      img.loading = 'eager'
    }
  }
  return { copy, box, scroll, offsets: large ? offsets : scroll, poster, large, releaseImages: retainSnapshotImages(panel, copy) }
}

export type TabSnapshot = ReturnType<typeof captureTab>

export function mountSnapshot(panel: HTMLElement, { copy, box, offsets }: NonNullable<TabSnapshot>) {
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
  copy.querySelectorAll(strips).forEach((strip, i) => { strip.scrollLeft = offsets[i] ?? 0 })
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
