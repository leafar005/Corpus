import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import s from './carousel.module.css'
import { reduceMotion } from './motion'

export function Carousel({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState(0)
  const update = () => {
    const list = ref.current
    if (!list) return
    const before = list.scrollLeft > 2
    const after = list.scrollLeft + list.clientWidth < list.scrollWidth - 2
    list.toggleAttribute('data-start', before)
    list.toggleAttribute('data-end', after)
    const next = Number(before) + 2 * Number(after)
    setEdges((prev) => (prev === next ? prev : next))
  }
  useLayoutEffect(() => {
    const list = ref.current!
    const observer = new ResizeObserver(update)
    observer.observe(list)
    list.addEventListener('scroll', update, { passive: true })
    update()
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [])
  useLayoutEffect(() => {
    update()
  }, [children])
  function move(direction: number) {
    const list = ref.current!
    list.scrollBy({
      left: direction * list.clientWidth * 0.88,
      behavior: reduceMotion() ? 'instant' : 'smooth',
    })
  }
  return (
    <div className={s.carousel}>
      <ul className={className} ref={ref} data-carousel={label}>
        {children}
      </ul>
      {edges !== 0 && (
        <>
          <button
            type="button"
            aria-label={label + ' · Anterior'}
            disabled={!(edges & 1)}
            onClick={() => move(-1)}
          >
            <IconChevronLeft />
          </button>
          <button
            type="button"
            aria-label={label + ' · Siguiente'}
            disabled={!(edges & 2)}
            onClick={() => move(1)}
          >
            <IconChevronRight />
          </button>
        </>
      )}
    </div>
  )
}
