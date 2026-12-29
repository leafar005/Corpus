import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconChevronLeft, IconChevronRight, IconX } from '@tabler/icons-react'
import { reduceMotion, slideEasing } from './motion'
import s from './gallery.module.css'

type Point = { x: number; y: number }
type ViewerPhoto = { index: number; src: string; preview?: string; ready: boolean }
type GalleryProps = {
  urls: string[]
  labels?: (string | undefined)[]
  title: string
  fullSize?: (url: string) => string
  photo?: string
  cover?: { className?: string; art: ReactNode }
  children?: (renderItems: (start: number, count: number) => ReactNode) => ReactNode
}
const center = { x: 0, y: 0, scale: 1 }
const tapSlop = 16
const dragThreshold = 6
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// Size the element itself to the visible photo. Its box is also the cursor target.
function fittedSize(main: HTMLImageElement | null, fallback: HTMLImageElement | null, rect: Pick<DOMRect, 'width' | 'height'>) {
  const source = main?.naturalWidth && main.naturalHeight ? main : fallback
  const naturalWidth = source?.naturalWidth ?? 0
  const naturalHeight = source?.naturalHeight ?? 0
  if (!naturalWidth || !naturalHeight) return { width: rect.width, height: rect.height }
  const fit = Math.min(rect.width / naturalWidth, rect.height / naturalHeight)
  return { width: naturalWidth * fit, height: naturalHeight * fit }
}

function movePhoto(photo: HTMLElement, thumb: HTMLImageElement | null, closing = false) {
  if (!thumb?.naturalWidth || !photo.animate || reduceMotion()) return
  const box = thumb.getBoundingClientRect()
  const viewport = photo.parentElement!.getBoundingClientRect()
  if (!box.width || !box.height || box.bottom <= 0 || box.top >= viewport.bottom ||
    box.right <= 0 || box.left >= viewport.right || !photo.offsetWidth || !photo.offsetHeight) return

  // Match a cropped thumbnail with a uniform scale, then reveal the full image.
  const x = box.left + box.width / 2 - (viewport.left + viewport.width / 2)
  const y = box.top + box.height / 2 - (viewport.top + viewport.height / 2)
  const scale = Math.max(box.width / photo.offsetWidth, box.height / photo.offsetHeight)
  const insetX = Math.max(0, (photo.offsetWidth - box.width / scale) / 2)
  const insetY = Math.max(0, (photo.offsetHeight - box.height / scale) / 2)
  const radius = parseFloat(getComputedStyle(thumb).borderTopLeftRadius) / scale
  const frames = [
    { transform: `translate(${x}px, ${y}px) scale(${scale})`, clipPath: `inset(${insetY}px ${insetX}px round ${radius}px)` },
    { transform: photo.style.transform, clipPath: 'inset(0px 0px round 0px)' },
  ]
  return photo.animate(closing ? frames.reverse() : frames, {
    id: closing ? 'photo-close' : 'photo-open', duration: closing ? 220 : 300, easing: slideEasing,
    fill: closing ? 'forwards' : 'none',
  })
}

function Viewer({
  urls,
  labels,
  fullSize,
  initial,
  title,
  thumbnails,
  close: dismiss,
}: GalleryProps & {
  initial: number
  thumbnails: RefObject<(HTMLButtonElement | null)[]>
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const slide = useRef<Animation | null>(null)
  const [leaving, setLeaving] = useState<ViewerPhoto & { start: number }>()
  const photo = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLImageElement | null>(null)
  const motion = useRef<Animation | undefined>(undefined)
  const image = useRef<HTMLImageElement>(null)
  const previewRef = useRef<HTMLImageElement>(null)
  const [index, setIndex] = useState(initial)
  const [view, setView] = useState(center)
  const [dragging, setDragging] = useState(false)
  const [loadedSrc, setLoadedSrc] = useState('')
  const [failedSrc, setFailedSrc] = useState('')
  const pointer = useRef<{ id: number; point: Point } | null>(null)
  function fit() {
    const bounds = frame.current!
    const style = getComputedStyle(bounds)
    // Keep the 100% image centered in the viewport. The padding reserves
    // space for controls only during fitting, never while panning.
    const size = fittedSize(image.current, previewRef.current?.naturalWidth ? previewRef.current : thumb.current, {
      width: bounds.clientWidth - 2 * parseFloat(style.paddingLeft),
      height: bounds.clientHeight - 2 * parseFloat(style.paddingTop),
    })
    // Keep the outgoing photo's dimensions when the next one has a different aspect ratio.
    photo.current!.style.width = size.width + 'px'
    photo.current!.style.height = size.height + 'px'
  }
  const swipe = useRef<Point | null>(null)
  const tapStart = useRef<{ point: Point; moved: boolean } | null>(null)
  const backdropTap = useRef<Point | null>(null)
  const current = Math.min(index, urls.length - 1)
  const preview = urls[current]!
  const original = fullSize?.(preview) ?? preview
  const src = original === failedSrc ? preview : original
  const active: ViewerPhoto = { index: current, src, preview: src !== preview ? preview : undefined, ready: loadedSrc === src }
  const direction = leaving ? Math.sign(current - leaving.index) : 0
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const reset = () => { slide.current?.finish(); motion.current?.finish(); setView(center); fit() }
    window.addEventListener('resize', reset)
    return () => {
      window.removeEventListener('resize', reset)
      motion.current?.cancel()
      dialog.close()
    }
  }, [])
  useLayoutEffect(() => {
    const button = thumbnails.current[current]
    thumb.current = button?.querySelector('img') ?? null
    if (!button) return
    button.dataset.viewing = ''
    return () => { delete button.dataset.viewing }
  }, [current, preview, thumbnails])
  useLayoutEffect(() => {
    fit()
    const img = image.current!
    // Loading the bytes doesn't guarantee the browser can paint the next frame.
    // Keep the preview underneath until the original has decoded and faded in.
    const reveal = () => {
      if (img !== image.current || !img.naturalWidth) return
      fit()
      setLoadedSrc(src)
    }
    void img.decode().then(reveal, () => {
      if (img === image.current && src !== preview) setFailedSrc(src)
    })
  }, [src, current, preview])
  useLayoutEffect(() => {
    motion.current = movePhoto(photo.current!, thumb.current)
  }, [])
  useLayoutEffect(() => {
    if (!leaving || !direction) return
    // Move both photos on one track so their spacing stays constant throughout the slide.
    const animation = track.current!.animate(
      [{ transform: `translateX(${leaving.start}px)` }, { transform: 'translateX(0)' }],
      { id: 'photo-slide', duration: 280, easing: slideEasing },
    )
    slide.current = animation
    animation.onfinish = () => setLeaving(undefined)
    // Keep the old photo in place until either the preview or the original can be shown.
    const images = previewRef.current ? [image.current!, previewRef.current] : [image.current!]
    if (!images.some(img => img.naturalWidth)) {
      animation.pause()
      const resume = () => {
        if (slide.current === animation && animation.playState === 'paused') animation.play()
      }
      void Promise.any(images.map(img => img.decode())).then(resume, resume)
    }
    return () => {
      animation.onfinish = null
      animation.cancel()
      slide.current = null
    }
  }, [leaving, direction])
  function close() {
    const dialog = ref.current!
    if (dialog.hasAttribute('data-closing')) return
    slide.current?.finish()
    const opening = motion.current
    if (opening?.playState === 'running') opening.reverse()
    else motion.current = movePhoto(photo.current!, thumb.current, true)
    if (!motion.current) return dismiss()
    dialog.dataset.closing = ''
    motion.current.onfinish = dismiss
  }
  function step(dir: number) {
    const next = current + dir
    if (next < 0 || next >= urls.length || ref.current?.hasAttribute('data-closing')) return
    // At either end the pressed arrow becomes disabled. Keep key events in the dialog.
    if ((next === 0 || next === urls.length - 1) && document.activeElement?.closest('.' + s.arrows)) {
      ref.current?.focus({ preventScroll: true })
    }
    motion.current?.cancel()
    motion.current = undefined
    const strip = track.current
    if (strip?.animate && !reduceMotion()) {
      // Reversing mid-slide starts where the two photos are already visible.
      const offset = leaving?.index === next ? strip.getBoundingClientRect().left : 0
      setLeaving({ ...active, start: dir * strip.clientWidth + offset })
    } else setLeaving(undefined)
    setIndex(next)
    setView(center)
    setDragging(false)
    pointer.current = null
    swipe.current = null
    tapStart.current = null
  }
  function transform(dx = 0, dy = 0, anchor?: Point) {
    const rect = frame.current!.getBoundingClientRect()
    const fitted = { width: image.current!.offsetWidth, height: image.current!.offsetHeight }
    setView((old) => {
      const scale = 2
      const bound = (value: number, size: number, pixels: number, origin: number) => {
        const max = Math.max(0, (pixels * scale - size) / 2)
        return Math.max(-max, Math.min(max, origin + ((value - origin) * scale) / old.scale))
      }
      return {
        scale,
        x: bound(old.x + dx, rect.width, fitted.width, anchor ? anchor.x - rect.left - rect.width / 2 : 0),
        y: bound(old.y + dy, rect.height, fitted.height, anchor ? anchor.y - rect.top - rect.height / 2 : 0),
      }
    })
  }
  function isBackdrop(target: EventTarget, point: Point) {
    if (!(target instanceof Element) || target.closest('button')) return false
    if (!frame.current!.contains(target)) return true
    const rect = image.current!.getBoundingClientRect()
    return point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom
  }
  function move(e: PointerEvent) {
    if (pointer.current?.id !== e.pointerId) return
    const prev = pointer.current.point
    const next = { x: e.clientX, y: e.clientY }
    if (backdropTap.current && distance(backdropTap.current, next) > tapSlop) backdropTap.current = null
    if (tapStart.current && !tapStart.current.moved && distance(tapStart.current.point, next) > dragThreshold) {
      tapStart.current.moved = true
      if (view.scale > 1) setDragging(true)
    }
    pointer.current.point = next
    if (view.scale > 1 && tapStart.current?.moved) {
      transform(next.x - prev.x, next.y - prev.y)
    }
  }
  return createPortal(
    <dialog
      ref={ref}
      className={s.viewer}
      aria-label={title + ' · ' + (current + 1) + ' / ' + urls.length}
      onPointerDownCapture={(e) => {
        // A quick tap to zoom should target the centered image, even mid-flight.
        if (frame.current?.contains(e.target as Node) && !ref.current?.hasAttribute('data-closing')) {
          slide.current?.finish()
          if (motion.current?.playState === 'running') motion.current.finish()
        }
      }}
      onPointerDown={(e) => {
        const point = { x: e.clientX, y: e.clientY }
        backdropTap.current = e.isPrimary && e.button === 0 && isBackdrop(e.target, point) ? point : null
      }}
      onClickCapture={(e) => {
        const start = backdropTap.current
        backdropTap.current = null
        const end = { x: e.clientX, y: e.clientY }
        if (start && distance(start, end) <= tapSlop && isBackdrop(e.target, end)) close()
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') step(-1)
        if (e.key === 'ArrowRight') step(1)
      }}
    >
      <header>
        {urls.length > 1 && <span aria-live="polite">{current + 1} / {urls.length}</span>}
        {labels?.[current] && <span>{labels[current]}</span>}
        <button type="button" aria-label="Cerrar" onClick={close}>
          <IconX aria-hidden />
        </button>
      </header>
      <div
        ref={frame}
        className={s.frame}
        data-zoomed={view.scale > 1}
        data-dragging={dragging}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) {
            tapStart.current = null
            swipe.current = null
            return
          }
          const point = { x: e.clientX, y: e.clientY }
          if (isBackdrop(e.target, point)) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current = { id: e.pointerId, point }
          swipe.current = view.scale === 1 ? point : null
          tapStart.current = { point, moved: false }
        }}
        onPointerMove={move}
        onLostPointerCapture={() => {
          pointer.current = null
          swipe.current = null
          tapStart.current = null
          setDragging(false)
        }}
        onPointerUp={(e) => {
          if (pointer.current?.id !== e.pointerId) return
          const end = { x: e.clientX, y: e.clientY }
          let handled = false
          if (swipe.current) {
            const dx = end.x - swipe.current.x
            if (Math.abs(dx) > Math.max(40, Math.abs(end.y - swipe.current.y))) {
              step(dx > 0 ? -1 : 1)
              handled = true
            }
          }
          if (
            !handled &&
            tapStart.current &&
            !tapStart.current.moved &&
            distance(tapStart.current.point, end) <= tapSlop &&
            !isBackdrop(e.target, end)
          ) {
            if (view.scale > 1) setView(center)
            else transform(0, 0, end)
          }
          pointer.current = null
          swipe.current = null
          tapStart.current = null
          setDragging(false)
        }}
      >
        <div ref={track} className={s.track}>
          {(leaving && direction ? [leaving, active] : [active]).map(item => {
            const outgoing = item === leaving
            return (
              <div key={item.index} ref={outgoing ? null : photo} className={s.photo} aria-hidden={outgoing} data-loaded={item.ready}
                style={{ transform: outgoing
                  ? `translateX(${-direction * 100}vw)`
                  : `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
                {item.preview && (
                  <img ref={outgoing ? null : previewRef} onLoad={outgoing ? undefined : fit} src={item.preview}
                    alt="" aria-hidden className={s.preview} draggable={false} />
                )}
                <img
                  ref={outgoing ? null : image}
                  key={item.src}
                  src={item.src}
                  fetchPriority="high"
                  onError={outgoing ? undefined : () => {
                    if (src !== preview) setFailedSrc(src)
                  }}
                  draggable={false}
                  alt={title + ' · Imagen ' + (item.index + 1)}
                />
              </div>
            )
          })}
        </div>
      </div>
      {urls.length > 1 && (
        <div className={s.arrows}>
          <button type="button" aria-label="Anterior" disabled={!current} onClick={() => step(-1)}>
            <IconChevronLeft aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Siguiente"
            disabled={current === urls.length - 1}
            onClick={() => step(1)}
          >
            <IconChevronRight aria-hidden />
          </button>
        </div>
      )}
    </dialog>,
    document.body,
  )
}

export function Gallery({ urls, labels, title, fullSize, photo, cover, children }: GalleryProps) {
  const [open, setOpen] = useState<number>()
  const thumbnails = useRef<(HTMLButtonElement | null)[]>([])
  if (!urls.length && !children) return null
  const renderItems = (start = 0, count = urls.length) =>
    urls.slice(start, start + count).map((url, offset) => {
      const i = start + offset
      return (
        <button
          ref={node => { thumbnails.current[i] = node }}
          key={cover ? i : url + i}
          data-detail-cover={cover ? '' : undefined}
          type="button"
          className={cover ? s.thumb + ' ' + cover.className : s.thumb}
          aria-label={(cover ? 'Ampliar portada de ' + title : 'Ampliar imagen ' + (i + 1)) + (labels?.[i] ? ' · ' + labels[i] : '')}
          onClick={() => setOpen(i)}
        >
          {cover?.art ?? <img src={url} alt={title} className={photo} loading="lazy" />}
          {labels?.[i] && <span className={s.tag} data-media-tag="">{labels[i]}</span>}
        </button>
      )
    })
  return (
    <>
      {children ? children(renderItems) : renderItems()}
      {open !== undefined && urls.length > 0 && (
        <Viewer title={title} urls={urls} labels={labels} fullSize={fullSize} initial={open} thumbnails={thumbnails}
          close={() => setOpen(undefined)} />
      )}
    </>
  )
}
