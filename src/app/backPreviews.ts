import { captureTab, mountSnapshot, strips, type TabSnapshot } from '../ui/tabSlide'

type Snapshot = NonNullable<TabSnapshot>
type Entry = { child: string; snapshot: Snapshot }

function show(stage: HTMLElement, snapshot: Snapshot) {
  const layer = mountSnapshot(stage, snapshot)
  layer.dataset.backPreview = ''
  return () => {
    layer.remove()
    layer.replaceChildren()
  }
}

function pending(stage: HTMLElement) {
  for (const node of stage.querySelectorAll('img, [data-skeleton]')) {
    if (node instanceof HTMLImageElement && node.complete && node.naturalWidth) continue
    const r = node.getBoundingClientRect()
    if (r.width && r.height && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) return true
  }
  return false
}

// Detached visual copies, never a second active router, form or subscription.
// Keys survive rebuilding the browser history when switching mobile tabs.
export class BackPreviews {
  private entries = new Map<string, Entry>()
  private stop?: () => void

  remember(stage: HTMLElement, parent: string, child: string) {
    const snapshot = captureTab(stage, undefined, true)
    if (!snapshot) return
    this.discard(parent)
    this.entries.set(parent, { child, snapshot })
    if (this.entries.size > 5) this.discard(this.entries.keys().next().value!)
    // The entrance animation borrows the same tree. Its end detaches the
    // layer, but the blob URLs still belong to this history entry.
    return { ...snapshot, releaseImages: () => {} }
  }

  replace(from: string, to: string) {
    for (const entry of this.entries.values()) if (entry.child === from) entry.child = to
  }

  find(stage: HTMLElement, child: string, parent?: string) {
    const entry = parent ? this.entries.get(parent) : [...this.entries.values()].find(e => e.child === child)
    if (entry && Math.abs(entry.snapshot.box.width - innerWidth) < 1) {
      return () => show(stage, entry.snapshot)
    }
  }

  finish() {
    this.stop?.()
  }

  restore(stage: HTMLElement, key: string, reveal: boolean) {
    const entry = this.entries.get(key)
    if (!entry) return
    this.entries.delete(key)
    const { snapshot } = entry
    if (Math.abs(snapshot.box.width - innerWidth) >= 1) return snapshot.releaseImages()
    // An ordinary Back already has an outgoing animation. Don't paint a
    // third layer over the live destination or obscure the returning cover.
    const hide = reveal ? show(stage, snapshot) : undefined
    // Let ScrollRestoration, virtual lists and lazy avatars settle underneath
    // the same pixels. A failed image must never hold up navigation.
    let frame = 0
    const stop = () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      hide?.()
      snapshot.releaseImages()
      this.stop = undefined
    }
    this.stop = stop
    const timeout = window.setTimeout(stop, 450)
    function check() {
      if (pending(stage)) frame = requestAnimationFrame(check)
      else stop()
    }
    frame = requestAnimationFrame(() => {
      stage.querySelectorAll(strips).forEach((strip, i) => { strip.scrollLeft = snapshot.scroll[i] ?? 0 })
      frame = requestAnimationFrame(check)
    })
  }

  private discard(key: string) {
    this.entries.get(key)?.snapshot.releaseImages()
    this.entries.delete(key)
  }

  clear() {
    this.finish()
    for (const key of this.entries.keys()) this.discard(key)
  }
}
