import { useLayoutEffect, useRef } from 'react'
import { desktopColumns } from './gridColumns'
import s from './skeleton.module.css'

export type Shape = 'lines' | 'offers' | 'strip' | 'grid' | 'stories' | 'feed' | 'people' | 'button'
const repeat = (size: number) => Array.from({ length: size }, (_, i) => <i key={i} />)

export function Bone({ width, height, round = false }: { width?: string; height?: string; round?: boolean }) {
  return (
    <i aria-hidden className={s.bone} style={{ width, height, borderRadius: round ? '100%' : undefined }} />
  )
}

function Lines() {
  return <div className={s.lines}>{repeat(3)}</div>
}
function Person() {
  return (
    <div className={s.person}>
      <i />
      <Lines />
    </div>
  )
}
function Post() {
  return (
    <div className={s.post}>
      <Person />
      <div className={s.game}>
        <i />
        <Lines />
      </div>
      <Lines />
    </div>
  )
}
function Grid() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const grid = ref.current!
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const count = desktopColumns(entry.contentRect.width)
      if (count) grid.style.setProperty('--grid-count', String(count))
      else grid.style.removeProperty('--grid-count')
    })
    observer.observe(grid)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className={s.grid}>
      {repeat(24)}
    </div>
  )
}
function Blocks({ shape }: { shape: Shape }) {
  switch (shape) {
    case 'people':
      return (
        <div className={s.people}>
          {[0, 1, 2, 3].map((i) => (
            <Person key={i} />
          ))}
        </div>
      )
    case 'feed':
      return (
        <>
          <Post />
          <Post />
        </>
      )
    case 'stories':
    case 'offers':
    case 'strip':
      return <div className={s[shape]}>{repeat(shape === 'offers' ? 3 : 12)}</div>
    case 'grid':
      return <Grid />
    case 'button':
      return <i className={s.button} />
    default:
      return <Lines />
  }
}
export function Skeleton({ shape = 'lines', label = 'Cargando…' }: { shape?: Shape; label?: string }) {
  return (
    <div role="status" aria-busy="true" data-skeleton={shape} className={s.placeholder}>
      <span className="srOnly">{label}</span>
      <div aria-hidden="true">
        <Blocks shape={shape} />
      </div>
    </div>
  )
}
