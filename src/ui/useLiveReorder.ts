import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { reduceMotion } from './motion'

type Box = { left: number; top: number; width: number; height: number }

type RowGroup = {
  indices: number[]
  minTop: number
  maxBottom: number
  midY: number
}

type InternalDrag = {
  pointerId: number
  pointerType: string
  fromGrip: boolean
  from: number
  over: number
  startX: number
  startY: number
  scrollX: number
  scrollY: number
  dx: number
  dy: number
  moved: boolean
  slots: Box[]
  rows: RowGroup[]
  rowOf: number[]
  boardWidth: number
  colGap: number
  rowGap: number
  firstLeft: number
  maxRight: number
  row0MinTop: number
}

type ShelfLayout = {
  rects: Box[]
  placeholder: Box
}

function groupRows(slots: Box[]): { rows: RowGroup[]; rowOf: number[] } {
  const rows: RowGroup[] = []
  const rowOf = new Array<number>(slots.length).fill(0)
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]!
    const prev = slots[i - 1]
    if (i === 0 || (prev && slot.left <= prev.left + 1)) {
      rows.push({ indices: [], minTop: slot.top, maxBottom: slot.top + slot.height, midY: 0 })
    }
    const rowIndex = rows.length - 1
    const row = rows[rowIndex]!
    row.indices.push(i)
    row.minTop = Math.min(row.minTop, slot.top)
    row.maxBottom = Math.max(row.maxBottom, slot.top + slot.height)
    rowOf[i] = rowIndex
  }
  for (const row of rows) row.midY = (row.minTop + row.maxBottom) / 2
  return { rows, rowOf }
}

function moveOrder(count: number, from: number, to: number): number[] {
  const order = Array.from({ length: count }, (_, i) => i)
  const [moved] = order.splice(from, 1)
  if (moved !== undefined) order.splice(to, 0, moved)
  return order
}

function simulateShelf(drag: InternalDrag): ShelfLayout {
  const order = moveOrder(drag.slots.length, drag.from, drag.over)
  const rects = new Array<Box>(drag.slots.length)
  const simRows: { indices: number[]; x: number[]; maxHeight: number }[] = []

  let row: { indices: number[]; x: number[]; maxHeight: number } = { indices: [], x: [], maxHeight: 0 }
  let x = drag.firstLeft
  for (const index of order) {
    const slot = drag.slots[index]!
    if (row.indices.length > 0 && x + slot.width > drag.maxRight + 1) {
      simRows.push(row)
      row = { indices: [], x: [], maxHeight: 0 }
      x = drag.firstLeft
    }
    row.indices.push(index)
    row.x.push(x)
    row.maxHeight = Math.max(row.maxHeight, slot.height)
    x += slot.width + drag.colGap
  }
  if (row.indices.length > 0) simRows.push(row)

  let bottom = drag.row0MinTop
  for (let r = 0; r < simRows.length; r++) {
    const current = simRows[r]!
    bottom = r === 0 ? drag.row0MinTop + current.maxHeight : bottom + drag.rowGap + current.maxHeight
    for (let k = 0; k < current.indices.length; k++) {
      const idx = current.indices[k]!
      const slot = drag.slots[idx]!
      rects[idx] = {
        left: current.x[k]!,
        top: bottom - slot.height,
        width: slot.width,
        height: slot.height,
      }
    }
  }
  return {
    rects,
    placeholder: rects[drag.from] ?? drag.slots[drag.over]!,
  }
}

export function useLiveReorder<T extends HTMLElement>({
  mode,
  count,
  enabled,
  onMove,
}: {
  mode: 'grid' | 'shelf'
  count: number
  enabled: boolean
  onMove: (from: number, to: number) => void
}) {
  const boardRef = useRef<T>(null)
  const dragRef = useRef<InternalDrag | null>(null)
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove
  const suppressClickUntilRef = useRef(0)
  const [drag, setDrag] = useState<InternalDrag | null>(null)

  function project(current: InternalDrag, clientX: number, clientY: number): InternalDrag {
    const dx = clientX - current.startX + (window.scrollX - current.scrollX)
    const dy = clientY - current.startY + (window.scrollY - current.scrollY)
    let moved = current.moved
    if (!moved) {
      if (current.fromGrip) {
        moved = Math.hypot(dx, dy) > 3
      } else if (mode === 'shelf' && current.pointerType !== 'mouse') {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          return current
        }
        moved = Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)
      } else {
        moved = Math.hypot(dx, dy) > 6
      }
    }
    if (!moved) return { ...current, dx, dy }
    const origin = current.slots[current.from]!
    const originRow = current.rows[current.rowOf[current.from] ?? 0]
    const cx = origin.left + origin.width / 2 + dx
    const cy = (mode === 'shelf' && originRow ? originRow.midY : origin.top + origin.height / 2) + dy
    let over = current.over
    let best = Infinity
    for (let i = 0; i < current.slots.length; i++) {
      const slot = current.slots[i]!
      const siteX = slot.left + slot.width / 2
      const siteY = mode === 'shelf' ? (current.rows[current.rowOf[i] ?? 0]?.midY ?? slot.top + slot.height / 2) : slot.top + slot.height / 2
      const dist = Math.hypot(cx - siteX, cy - siteY)
      if (dist < best) {
        best = dist
        over = i
      }
    }
    return { ...current, dx, dy, moved, over }
  }

  useEffect(() => {
    function handleMove(e: globalThis.PointerEvent) {
      const current = dragRef.current
      if (!current || current.pointerId !== e.pointerId) return
      if (
        !current.moved &&
        !current.fromGrip &&
        mode === 'shelf' &&
        current.pointerType !== 'mouse'
      ) {
        const dy = e.clientY - current.startY + (window.scrollY - current.scrollY)
        const dx = e.clientX - current.startX + (window.scrollX - current.scrollX)
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          dragRef.current = null
          setDrag(null)
          return
        }
      }
      const next = project(current, e.clientX, e.clientY)
      dragRef.current = next
      setDrag(next)
      if (next.moved) {
        if (e.cancelable) e.preventDefault()
        if (e.clientY < 56 || e.clientY > window.innerHeight - 64) {
          window.scrollBy(0, e.clientY < 56 ? -18 : 18)
        }
      }
    }

    function finish(e: globalThis.PointerEvent, commit: boolean) {
      const current = dragRef.current
      if (!current || current.pointerId !== e.pointerId) return
      const final = commit ? project(current, e.clientX, e.clientY) : current
      dragRef.current = null
      setDrag(null)
      if (final.moved) {
        suppressClickUntilRef.current = performance.now() + 250
      }
      if (commit && final.moved && final.over !== final.from) {
        onMoveRef.current(final.from, final.over)
      }
    }

    const handleUp = (e: globalThis.PointerEvent) => finish(e, true)
    const handleCancel = (e: globalThis.PointerEvent) => finish(e, false)

    window.addEventListener('pointermove', handleMove, { passive: false })
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleCancel)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleCancel)
    }
  })

  function start(index: number, e: PointerEvent<HTMLElement>, fromGrip: boolean) {
    if (!enabled || count < 2 || !e.isPrimary || e.button !== 0) return
    if (!fromGrip) {
      if (mode === 'grid' && e.pointerType !== 'mouse') return
      const target = e.target as HTMLElement | null
      if (target?.closest('button:not([data-drag-grip]):not([data-card-open]), input, select, textarea, [data-no-drag]')) return
    }
    const board = boardRef.current
    if (!board) return
    const elements = [...board.querySelectorAll<HTMLElement>('[data-order]')]
    if (elements.length !== count) return
    const slots: Box[] = elements.map((el) => ({
      left: el.offsetLeft,
      top: el.offsetTop,
      width: el.offsetWidth,
      height: el.offsetHeight,
    }))
    const { rows, rowOf } = groupRows(slots)
    const firstLeft = slots[0]!.left
    const maxRight = Math.max(board.clientWidth - firstLeft, ...slots.map((r) => r.left + r.width))
    let colGap = 4
    if (rows[0] && rows[0].indices.length > 1) {
      const a = slots[rows[0].indices[0]!]!
      const b = slots[rows[0].indices[1]!]!
      colGap = Math.max(0, b.left - (a.left + a.width))
    }
    const rowGap = rows.length > 1 ? Math.max(0, rows[1]!.minTop - rows[0]!.maxBottom) : 28
    const row0MinTop = rows[0]?.minTop ?? 0
    const next: InternalDrag = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      fromGrip,
      from: index,
      over: index,
      startX: e.clientX,
      startY: e.clientY,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      dx: 0,
      dy: 0,
      moved: false,
      slots,
      rows,
      rowOf,
      boardWidth: board.clientWidth,
      colGap,
      rowGap,
      firstLeft,
      maxRight,
      row0MinTop,
    }
    dragRef.current = next
    setDrag(next)
  }

  function onKeyReorder(index: number, e: KeyboardEvent<HTMLElement>) {
    if (!enabled || e.altKey || e.ctrlKey || e.metaKey) return
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    const next = index + (e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1)
    if (next >= 0 && next < count) onMoveRef.current(index, next)
  }

  function onClickCapture(e: MouseEvent<HTMLElement>) {
    if (performance.now() < suppressClickUntilRef.current) {
      suppressClickUntilRef.current = 0
      e.preventDefault()
      e.stopPropagation()
    }
  }

  function onDragStart(e: DragEvent<HTMLElement>) {
    if (enabled) e.preventDefault()
  }

  const slotFor = (index: number) => {
    if (!drag?.moved) return index
    const { from, over } = drag
    if (index === from) return over
    if (from < over && index > from && index <= over) return index - 1
    if (from > over && index >= over && index < from) return index + 1
    return index
  }

  const shelfLayout = drag?.moved && mode === 'shelf' ? simulateShelf(drag) : null

  const placeholderStyle: CSSProperties | undefined = (() => {
    if (!drag?.moved) return undefined
    const box = mode === 'shelf' ? shelfLayout?.placeholder : drag.slots[drag.over]
    if (!box) return undefined
    return {
      left: box.left,
      top: box.top,
      width: box.width,
      height: box.height,
    }
  })()

  function itemStyle(index: number): CSSProperties | undefined {
    if (!drag?.moved) return undefined
    if (drag.from === index) {
      const scale = mode === 'shelf' ? ' scale(1.05)' : ' scale(1.03)'
      return {
        transform: `translate3d(${drag.dx}px, ${drag.dy}px, 0)${reduceMotion() ? '' : scale}`,
      }
    }
    if (mode === 'shelf' && shelfLayout) {
      const target = shelfLayout.rects[index]
      const origin = drag.slots[index]
      if (!target || !origin) return undefined
      const shiftX = target.left - origin.left
      const shiftY = target.top - origin.top
      if (shiftX === 0 && shiftY === 0) return undefined
      return { transform: `translate3d(${shiftX}px, ${shiftY}px, 0)` }
    }
    const visualSlot = slotFor(index)
    if (visualSlot === index) return undefined
    const target = drag.slots[visualSlot]
    const origin = drag.slots[index]
    if (!target || !origin) return undefined
    return {
      transform: `translate3d(${target.left - origin.left}px, ${target.top - origin.top}px, 0)`,
    }
  }

  return {
    boardRef,
    dragging: Boolean(drag?.moved),
    isDragged: (index: number) => Boolean(drag?.moved && drag.from === index),
    slotFor,
    placeholderStyle,
    itemStyle,
    onClickCapture,
    onKeyReorder,
    itemProps: (index: number) => ({
      'data-reorder-item': enabled || undefined,
      onPointerDown: (e: PointerEvent<HTMLElement>) => start(index, e, false),
      onDragStart,
    }),
    gripProps: (index: number) => ({
      onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => onKeyReorder(index, e),
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation()
        start(index, e, true)
      },
      onDragStart,
    }),
  }
}
