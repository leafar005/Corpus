import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'
import { useCallback, useState, type ComponentProps } from 'react'
import { getBackend } from '../data/backend'

type Props = ComponentProps<'img'>

// Los registros históricos conservan su identificador de objeto. La descarga pasa
// por RLS con la sesión actual, nunca persistimos enlaces firmados ni los blobs.
export function mediaObject(src: string | undefined, base: string | undefined) {
  if (!src || !base) return
  try {
    const url = new URL(src)
    if (url.origin !== new URL(base).origin) return
    const match = /^\/storage\/v1\/object\/public\/(avatars|banners|user_uploads)\/(.+)$/.exec(url.pathname)
    if (match) return { bucket: match[1]!, path: decodeURIComponent(match[2]!) }
  } catch { /* Una URL de otro proveedor no es un objeto de Corpus. */ }
}

export function MediaImage({ src, alt, ...props }: Props) {
  const object = mediaObject(src, import.meta.env.VITE_SUPABASE_URL)
  if (!object) return <img {...props} src={src} alt={alt} />
  return <PrivateImage key={src} {...props} alt={alt} {...object} />
}

function mediaQuery(bucket: string, path: string) {
  return queryOptions({
    queryKey: ['catalog', 'private-media', bucket, path],
    queryFn: async ({ signal }) => {
      const { data, error } = await getBackend().storage.from(bucket).download(path, {}, { signal, cache: 'no-store' })
      if (error) throw error
      return data
    },
    gcTime: 30_000,
    staleTime: 30_000,
  })
}

export function prefetchAvatar(client: QueryClient, src: string) {
  const object = mediaObject(src, import.meta.env.VITE_SUPABASE_URL)
  if (object?.bucket === 'avatars') void client.prefetchQuery(mediaQuery(object.bucket, object.path))
}

function PrivateImage({ bucket, path, alt, ...props }: Props & { bucket: string; path: string }) {
  // El navegador solo puede diferir la URL blob. Difiere también la descarga
  // autenticada para las filas y las historias alejadas de la pantalla.
  const [near, setNear] = useState(props.loading !== 'lazy' || bucket !== 'avatars' || !globalThis.IntersectionObserver)
  const observe = useCallback((element: HTMLImageElement | null) => {
    if (!element) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        setNear(true)
      }
    }, { rootMargin: '400px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const image = useQuery({ ...mediaQuery(bucket, path), enabled: near })
  if (!near) return <img {...props} alt={alt} ref={observe} />
  if (!image.data || image.isError) return <img {...props} alt={alt} />
  return <BlobImage {...props} loading={bucket === 'avatars' ? 'eager' : props.loading} alt={alt} blob={image.data} />
}

// Un mismo autor puede aparecer en varias historias, comentarios y avisos.
// Comparte la imagen decodificable solo mientras haya elementos que la usen.
const visibleImages = new WeakMap<Blob, { url: string; count: number }>()

function BlobImage({ blob, alt, ref, ...props }: Props & { blob: Blob }) {
  const attach = useCallback((element: HTMLImageElement | null) => {
    if (!element) return
    const image = visibleImages.get(blob) ?? { url: URL.createObjectURL(blob), count: 0 }
    visibleImages.set(blob, image)
    image.count++
    element.src = image.url
    const dispose = typeof ref === 'function' ? ref(element) : undefined
    if (ref && typeof ref !== 'function') ref.current = element
    return () => {
      if (--image.count === 0) {
        visibleImages.delete(blob)
        URL.revokeObjectURL(image.url)
      }
      if (typeof dispose === 'function') dispose()
      else if (typeof ref === 'function') ref(null)
      else if (ref) ref.current = null
    }
  }, [blob, ref])
  return <img {...props} alt={alt} ref={attach} />
}
