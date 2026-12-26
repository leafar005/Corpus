import { useState } from 'react'

// Preserve the outgoing DOM node and its running transform until the fade finishes.
export function SceneLayers({ source, className, onError }: {
  source?: string
  className?: string
  onError?: (url: string) => void
}) {
  const [shown, setShown] = useState<string>()
  if (!source) return null
  const layers = shown && shown !== source ? [shown, source] : [source]
  return layers.map((url) => (
    <img
      key={url}
      src={url}
      alt=""
      data-prev={url !== source || undefined}
      fetchPriority={url === source ? 'high' : 'auto'}
      decoding="async"
      className={className}
      onError={(event) => {
        event.currentTarget.hidden = true
        onError?.(url)
      }}
      onLoad={(event) => {
        event.currentTarget.dataset.ready = 'true'
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) setShown(url)
      }}
      onAnimationEnd={(event) => {
        if (url === source && event.elapsedTime < 1) setShown(url)
      }}
    />
  ))
}
