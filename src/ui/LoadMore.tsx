import { useEffect, useRef, type RefObject } from 'react'
import { Button } from './Primitives'
import styles from './components.module.css'

type Props = {
  hasMore: boolean
  loading?: boolean
  blocked?: boolean
  failed?: boolean
  hideSpinner?: boolean
  count: number
  root?: RefObject<HTMLElement | null>
  onLoadMore: () => void
}

export function LoadMore({
  hasMore,
  loading = false,
  blocked = false,
  failed = false,
  hideSpinner = false,
  count,
  root,
  onLoadMore,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const load = useRef(onLoadMore)
  useEffect(() => {
    load.current = onLoadMore
  })
  useEffect(() => {
    const node = ref.current
    if (!node || !hasMore || loading || blocked || failed || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) load.current()
      },
      { root: root?.current ?? null, rootMargin: '280px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, loading, blocked, failed, count, root])

  if (!hasMore) return null
  return (
    <div ref={ref} style={{ gridColumn: '1 / -1', minHeight: 1 }}>
      {failed ? (
        <Button variant="outline" onClick={onLoadMore}>
          Reintentar
        </Button>
      ) : loading && !hideSpinner ? (
        <p role="status" className={styles.row}>
          <span aria-hidden="true" className={styles.spinner} />
          Cargando más…
        </p>
      ) : null}
    </div>
  )
}
