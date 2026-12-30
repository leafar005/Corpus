import { useQuery } from '@tanstack/react-query'
import { useCallback, type ComponentProps } from 'react'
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
  return <PrivateImage {...props} alt={alt} {...object} />
}

function PrivateImage({ bucket, path, alt, ...props }: Props & { bucket: string; path: string }) {
  const image = useQuery({
    queryKey: ['catalog', 'private-media', bucket, path],
    queryFn: async ({ signal }) => {
      const { data, error } = await getBackend().storage.from(bucket).download(path, {}, { signal, cache: 'no-store' })
      if (error) throw error
      return data
    },
    gcTime: 30_000,
    staleTime: 30_000,
  })
  if (!image.data || image.isError) return <img {...props} alt={alt} />
  return <BlobImage {...props} alt={alt} blob={image.data} />
}

function BlobImage({ blob, alt, ref, ...props }: Props & { blob: Blob }) {
  const attach = useCallback((element: HTMLImageElement | null) => {
    if (!element) return
    const url = URL.createObjectURL(blob)
    element.src = url
    const dispose = typeof ref === 'function' ? ref(element) : undefined
    if (ref && typeof ref !== 'function') ref.current = element
    return () => {
      URL.revokeObjectURL(url)
      if (typeof dispose === 'function') dispose()
      else if (typeof ref === 'function') ref(null)
      else if (ref) ref.current = null
    }
  }, [blob, ref])
  return <img {...props} alt={alt} ref={attach} />
}
