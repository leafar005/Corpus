import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { IconChevronLeft, IconChevronRight, IconX, IconZoomIn, IconZoomOut } from '@tabler/icons-react'
import s from './gallery.module.css'

type Point = { x: number; y: number }
const center = { x: 0, y: 0, scale: 1 }
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function Viewer({
  urls,
  initial,
  title,
  close,
}: {
  urls: string[]
  initial: number
  title: string
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const [index, setIndex] = useState(initial)
  const [view, setView] = useState(center)
  const points = useRef(new Map<number, Point>())
  const swipe = useRef<Point | null>(null)
  const current = Math.min(index, urls.length - 1)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const reset = () => setView(center)
    window.addEventListener('resize', reset)
    return () => {
      window.removeEventListener('resize', reset)
      dialog.close()
    }
  }, [])
  function step(dir: number) {
    setIndex(Math.max(0, Math.min(urls.length - 1, current + dir)))
    setView(center)
    points.current.clear()
    swipe.current = null
  }
  function transform(factor: number, dx = 0, dy = 0, anchor?: Point) {
    const rect = frame.current!.getBoundingClientRect()
    const { naturalWidth, naturalHeight } = image.current!
    const fit =
      naturalWidth && naturalHeight ? Math.min(rect.width / naturalWidth, rect.height / naturalHeight) : 0
    setView((old) => {
      const scale = Math.max(1, Math.min(4, old.scale * factor))
      const bound = (value: number, size: number, pixels: number, origin: number) => {
        const max = Math.max(0, (pixels * fit * scale - size) / 2)
        return Math.max(-max, Math.min(max, origin + ((value - origin) * scale) / old.scale))
      }
      return {
        scale,
        x: bound(old.x + dx, rect.width, naturalWidth, anchor ? anchor.x - rect.left - rect.width / 2 : 0),
        y: bound(old.y + dy, rect.height, naturalHeight, anchor ? anchor.y - rect.top - rect.height / 2 : 0),
      }
    })
  }
  function move(e: PointerEvent) {
    const prev = points.current.get(e.pointerId)
    if (!prev) return
    const next = { x: e.clientX, y: e.clientY }
    points.current.set(e.pointerId, next)
    const second = Array.from(points.current.values()).find((p) => p !== next)
    if (second) {
      transform(distance(next, second) / Math.max(1, distance(prev, second)), 0, 0, second)
    } else if (!swipe.current) transform(1, next.x - prev.x, next.y - prev.y)
  }
  return createPortal(
    <dialog
      ref={ref}
      className={s.viewer}
      aria-label={title + ' · ' + (current + 1) + ' / ' + urls.length}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') step(-1)
        if (e.key === 'ArrowRight') step(1)
        if (e.key === '+' || e.key === '=') transform(1.5)
        if (e.key === '-') transform(1 / 1.5)
      }}
    >
      <header>
        <span aria-live="polite">
          {current + 1} / {urls.length}
        </span>
        <button type="button" aria-label="Cerrar" onClick={close}>
          <IconX />
        </button>
      </header>
      <div
        ref={frame}
        className={s.frame}
        data-zoomed={view.scale > 1}
        onDoubleClick={(e) => transform(view.scale > 1 ? 0 : 2, 0, 0, { x: e.clientX, y: e.clientY })}
        onPointerDown={(e) => {
          if (e.button !== 0 || points.current.size >= 2) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const point = { x: e.clientX, y: e.clientY }
          points.current.set(e.pointerId, point)
          swipe.current = points.current.size === 1 && view.scale === 1 ? point : null
        }}
        onPointerMove={move}
        onLostPointerCapture={(e) => {
          points.current.delete(e.pointerId)
          swipe.current = null
        }}
        onPointerUp={(e) => {
          if (swipe.current) {
            const dx = e.clientX - swipe.current.x
            if (Math.abs(dx) > Math.max(40, Math.abs(e.clientY - swipe.current.y))) step(dx > 0 ? -1 : 1)
          }
          points.current.delete(e.pointerId)
          swipe.current = null
        }}
      >
        <img
          ref={image}
          key={urls[current]}
          src={urls[current]}
          draggable={false}
          alt={title + ' · Imagen ' + (current + 1)}
          style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')' }}
        />
      </div>
      <footer>
        {urls.length > 1 && (
          <button type="button" aria-label="Anterior" disabled={!current} onClick={() => step(-1)}>
            <IconChevronLeft />
          </button>
        )}
        <button
          type="button"
          aria-label="Reducir"
          disabled={view.scale === 1}
          onClick={() => transform(1 / 1.5)}
        >
          <IconZoomOut />
        </button>
        <button type="button" aria-label="Restablecer zoom" onClick={() => setView(center)}>
          {Math.round(view.scale * 100)}%
        </button>
        <button type="button" aria-label="Ampliar" disabled={view.scale === 4} onClick={() => transform(1.5)}>
          <IconZoomIn />
        </button>
        {urls.length > 1 && (
          <button
            type="button"
            aria-label="Siguiente"
            disabled={current === urls.length - 1}
            onClick={() => step(1)}
          >
            <IconChevronRight />
          </button>
        )}
      </footer>
    </dialog>,
    document.body,
  )
}

export function Gallery({ urls, title, photo }: { urls: string[]; title: string; photo?: string }) {
  const [open, setOpen] = useState<number>()
  if (!urls.length) return null
  return (
    <>
      {urls.map((url, i) => (
        <button
          key={url + i}
          type="button"
          className={s.thumb}
          aria-label={'Ampliar imagen ' + (i + 1)}
          onClick={() => setOpen(i)}
        >
          <img src={url} alt={title} className={photo} loading="lazy" />
        </button>
      ))}
      {open !== undefined && (
        <Viewer title={title} urls={urls} initial={open} close={() => setOpen(undefined)} />
      )}
    </>
  )
}
