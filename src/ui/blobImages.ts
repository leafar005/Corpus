// Las fotos privadas comparten URL mientras estén en pantalla, incluidas
// las copias temporales que se muestran al cambiar de pestaña o página.
const visible = new WeakMap<Blob, { url: string; count: number }>()
const sources = new WeakMap<HTMLImageElement, Blob>()

function retain(blob: Blob) {
  const image = visible.get(blob) ?? { url: URL.createObjectURL(blob), count: 0 }
  visible.set(blob, image)
  image.count++
  return {
    url: image.url,
    release() {
      if (--image.count === 0) {
        visible.delete(blob)
        URL.revokeObjectURL(image.url)
      }
    },
  }
}

export function attachBlob(element: HTMLImageElement, blob: Blob) {
  const image = retain(blob)
  sources.set(element, blob)
  element.src = image.url
  return () => {
    sources.delete(element)
    image.release()
  }
}

export function retainSnapshotImages(panel: HTMLElement) {
  const releases: (() => void)[] = []
  for (const element of panel.querySelectorAll<HTMLImageElement>('img[src^="blob:"]')) {
    const blob = sources.get(element)
    if (blob) releases.push(retain(blob).release)
  }
  // Puede haber tanto un fin de animación como una interrupción al navegar.
  return () => releases.splice(0).forEach(release => release())
}
