import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { IconX } from '@tabler/icons-react'
import { reduceMotion } from '../../ui/motion'
import { PlatformMosaicIcon, platformMosaicMeta } from '../catalog/FilterChoices'
import { platforms } from './platforms'
import { platformId } from './shelfModel'
import { moveItem } from './moveItem'
import s from './library.module.css'

type DragState = {
  pointerId: number
  from: number
  over: number
  startX: number
  startY: number
  dx: number
  dy: number
  moved: boolean
  boardRect: DOMRect
  rects: DOMRect[]
}

export function FavoritePlatforms({ initial }: { initial: string[] }) {
  const [picked, setPicked] = useState(() => [...new Set(initial)])
  const [drag, setDrag] = useState<DragState | null>(null)
  const boardRef = useRef<HTMLOListElement>(null)
  const selectedIds = new Set(picked.map((name) => platformId(name) ?? name.trim().toLowerCase()))
  const selectedLabels = new Set(picked.map((name) => platformMosaicMeta(name).label.toLowerCase()))

  function startDrag(index: number, e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || picked.length < 2) return
    const board = boardRef.current
    if (!board) return
    const boardRect = board.getBoundingClientRect()
    const rects = [...board.querySelectorAll<HTMLLIElement>('[data-order]')].map((el) => el.getBoundingClientRect())
    if (rects.length !== picked.length) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({
      pointerId: e.pointerId,
      from: index,
      over: index,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      moved: false,
      boardRect,
      rects,
    })
  }

  function updateDrag(e: PointerEvent<HTMLButtonElement>) {
    setDrag((current) => {
      if (!current || current.pointerId !== e.pointerId) return current
      const dx = e.clientX - current.startX
      const dy = e.clientY - current.startY
      const moved = current.moved || Math.hypot(dx, dy) > 4
      if (!moved) return { ...current, dx, dy }
      const origin = current.rects[current.from]!
      const cx = origin.left + origin.width / 2 + dx
      const cy = origin.top + origin.height / 2 + dy
      let over = current.over
      let best = Infinity
      for (let i = 0; i < current.rects.length; i++) {
        const r = current.rects[i]!
        const dist = Math.hypot(cx - (r.left + r.width / 2), cy - (r.top + r.height / 2))
        if (dist < best) {
          best = dist
          over = i
        }
      }
      return { ...current, dx, dy, moved, over }
    })
  }

  function finishDrag(e: PointerEvent<HTMLButtonElement>, commit: boolean) {
    setDrag((current) => {
      if (!current || current.pointerId !== e.pointerId) return current
      if (commit && current.moved && current.over !== current.from) {
        setPicked((prev) => moveItem(prev, current.from, current.over))
      }
      return null
    })
  }

  const slotFor = (i: number) => {
    if (!drag?.moved) return i
    const { from, over } = drag
    if (i === from) return over
    if (from < over && i > from && i <= over) return i - 1
    if (from > over && i >= over && i < from) return i + 1
    return i
  }

  return (
    <fieldset className={s.favorites}>
      <legend>Plataformas favoritas</legend>
      {picked.length > 1 && <small className={s.favoritesHint}>Arrastra los mosaicos para cambiar su orden.</small>}
      <input type="hidden" name="platforms" value={picked.join(', ')} />
      <ol ref={boardRef} className={s.favoritesMosaic} data-dragging={drag?.moved || undefined}>
        {drag?.moved && drag.rects[drag.over] && (
          <li
            aria-hidden="true"
            className={s.favoritePlaceholder}
            style={{
              left: drag.rects[drag.over]!.left - drag.boardRect.left,
              top: drag.rects[drag.over]!.top - drag.boardRect.top,
              width: drag.rects[drag.over]!.width,
              height: drag.rects[drag.over]!.height,
            }}
          />
        )}
        {picked.map((name, i) => {
          const meta = platformMosaicMeta(name)
          const isDragged = Boolean(drag?.moved && drag.from === i)
          const visualSlot = slotFor(i)
          let transform: string | undefined
          if (drag?.moved) {
            if (isDragged) {
              transform = reduceMotion()
                ? `translate3d(${drag.dx}px, ${drag.dy}px, 0)`
                : `translate3d(${drag.dx}px, ${drag.dy}px, 0) scale(1.07)`
            } else if (visualSlot !== i && drag.rects[visualSlot] && drag.rects[i]) {
              const shiftX = drag.rects[visualSlot]!.left - drag.rects[i]!.left
              const shiftY = drag.rects[visualSlot]!.top - drag.rects[i]!.top
              transform = `translate3d(${shiftX}px, ${shiftY}px, 0)`
            }
          }
          const tileStyle = { ...meta.style, transform } as CSSProperties
          return (
            <li
              key={name}
              data-order={i}
              data-neutral={meta.neutral || undefined}
              data-dragging={isDragged || undefined}
              className={s.favoriteTile}
              style={tileStyle}
            >
              <button
                type="button"
                className={s.favoriteGrab}
                aria-label={'Reordenar ' + name}
                onKeyDown={(e) => {
                  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
                  e.preventDefault()
                  const next = i + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1)
                  if (next >= 0 && next < picked.length) setPicked(moveItem(picked, i, next))
                }}
                onPointerDown={(e) => startDrag(i, e)}
                onPointerMove={updateDrag}
                onPointerUp={(e) => finishDrag(e, true)}
                onPointerCancel={(e) => finishDrag(e, false)}
                onLostPointerCapture={(e) => finishDrag(e, false)}
              >
                <span className={s.favoritePos} aria-hidden>#{visualSlot + 1}</span>
                <span className={s.favoriteGlyph} aria-hidden>
                  <PlatformMosaicIcon name={name} size={26} />
                </span>
                <span className={s.favoriteLabel} aria-hidden>{meta.short}</span>
              </button>
              <button
                type="button"
                className={s.favoriteRemove}
                aria-label={'Quitar ' + name}
                onClick={() => setPicked(picked.filter((p) => p !== name))}
              >
                <IconX size={13} aria-hidden />
              </button>
            </li>
          )
        })}
      </ol>
      <select
        aria-label="Añadir plataforma favorita"
        value=""
        onChange={(e) => {
          if (e.target.value) setPicked([...picked, e.target.value])
        }}
      >
        <option value="">Añadir plataforma…</option>
        {platforms
          .filter((p) => !selectedIds.has(p.id) && !selectedLabels.has(platformMosaicMeta(p.id).label.toLowerCase()))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
      </select>
    </fieldset>
  )
}
