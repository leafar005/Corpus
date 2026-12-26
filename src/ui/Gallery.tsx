import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconChevronLeft, IconChevronRight, IconX } from '@tabler/icons-react'
import s from './gallery.module.css'

type Point = { x: number; y: number }
type GalleryProps = {
  urls: string[]
  title: string
  fullSize?: (url: string) => string
  photo?: string
  cover?: { className?: string; art: ReactNode }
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

function Viewer({
  urls,
  fullSize,
  initial,
  title,
  close,
}: GalleryProps & {
  initial: number
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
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
    const size = fittedSize(image.current, previewRef.current, {
      width: bounds.clientWidth - 2 * parseFloat(style.paddingLeft),
      height: bounds.clientHeight - 2 * parseFloat(style.paddingTop),
    })
    frame.current!.style.setProperty('--photo-width', size.width + 'px')
    frame.current!.style.setProperty('--photo-height', size.height + 'px')
  }
  const swipe = useRef<Point | null>(null)
  const tapStart = useRef<{ point: Point; moved: boolean } | null>(null)
  const backdropTap = useRef<Point | null>(null)
  const current = Math.min(index, urls.length - 1)
  const preview = urls[current]!
  const original = fullSize?.(preview) ?? preview
  const src = original === failedSrc ? preview : original
  const showPreviewBackdrop = src !== preview && loadedSrc !== src
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const reset = () => { setView(center); fit() }
    window.addEventListener('resize', reset)
    return () => {
      window.removeEventListener('resize', reset)
      dialog.close()
    }
  }, [])
  useLayoutEffect(() => {
    fit()
    if (image.current?.complete && image.current.naturalWidth > 0) setLoadedSrc(src)
  }, [src])
  function step(dir: number) {
    setIndex(Math.max(0, Math.min(urls.length - 1, current + dir)))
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
        {showPreviewBackdrop && (
          <img ref={previewRef} onLoad={fit} src={preview} alt="" aria-hidden className={s.preview} draggable={false} />
        )}
        <img
          ref={image}
          key={src}
          src={src}
          fetchPriority="high"
          onLoad={() => { fit(); setLoadedSrc(src) }}
          onError={() => {
            if (src !== preview) setFailedSrc(src)
          }}
          draggable={false}
          alt={title + ' · Imagen ' + (current + 1)}
          style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')' }}
        />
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

export function Gallery({ urls, title, fullSize, photo, cover }: GalleryProps) {
  const [open, setOpen] = useState<number>()
  if (!urls.length) return null
  return (
    <>
      {urls.map((url, i) => (
        <button
          key={url + i}
          data-detail-cover={cover ? '' : undefined}
          type="button"
          className={cover ? s.thumb + ' ' + cover.className : s.thumb}
          aria-label={cover ? 'Ampliar portada de ' + title : 'Ampliar imagen ' + (i + 1)}
          onClick={() => setOpen(i)}
        >
          {cover?.art ?? <img src={url} alt={title} className={photo} loading="lazy" />}
        </button>
      ))}
      {open !== undefined && (
        <Viewer title={title} urls={urls} fullSize={fullSize} initial={open} close={() => setOpen(undefined)} />
      )}
    </>
  )
}
