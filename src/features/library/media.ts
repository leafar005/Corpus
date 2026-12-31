import { getBackend } from '../../data/backend'
import { assertOwner } from './data'
import { encoding, sourceRect } from './imageEncoding'
import type { Crop } from './imageEncoding'
export type { Crop } from './imageEncoding'
export type Bucket = 'avatars' | 'banners' | 'user_uploads'

let imageWorker: Worker | undefined
let imageJobId = 1
const imageJobs = new Map<number, (blob: Blob | null) => void>()

function encodeInWorker(file: File, crop?: Crop, maxEdge?: number) {
  if (!imageWorker) {
    imageWorker = new Worker(new URL('../../workers/image.worker.ts', import.meta.url), { type: 'module' })
    imageWorker.onmessage = ({ data }: MessageEvent<{ id: number; blob: Blob | null }>) => {
      const done = imageJobs.get(data.id)
      if (!done) return
      imageJobs.delete(data.id)
      done(data.blob)
    }
    const failAll = () => {
      for (const done of imageJobs.values()) done(null)
      imageJobs.clear()
      imageWorker?.terminate()
      imageWorker = undefined
    }
    imageWorker.onerror = failAll
    imageWorker.onmessageerror = failAll
  }
  const id = imageJobId++
  return new Promise<Blob | null>((resolve) => {
    imageJobs.set(id, resolve)
    imageWorker!.postMessage({ id, file, crop, maxEdge })
  })
}

export async function encodeImage(file: File, crop?: Crop, maxEdge?: number) {
  if (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap === 'function'
  ) {
    const result = await encodeInWorker(file, crop, maxEdge)
    if (result) return result
  }
  // Algunos navegadores solo exponen ciertos decodificadores a HTMLImageElement.
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const area = sourceRect(image.naturalWidth, image.naturalHeight, crop, maxEdge)
    const canvas = document.createElement('canvas')
    canvas.width = area.width
    canvas.height = area.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No se pudo procesar la imagen.')
    ctx.drawImage(image, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height)
    const { type, quality } = await encoding(file)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Imagen no válida.'))), type, quality),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
export function ownedPath(value: string, base: string, bucket: Bucket, owner: string) {
  try {
    const url = new URL(value)
    const prefix = '/storage/v1/object/public/' + bucket + '/' + owner + '/'
    if (url.origin !== new URL(base).origin || !url.pathname.startsWith(prefix)) return null
    const name = decodeURIComponent(url.pathname.slice(prefix.length))
    if (!name || /[/\\]/.test(name) || name === '.' || name === '..') return null
    return owner + '/' + name
  } catch {
    return null
  }
}
export async function removeImages(owner: string, bucket: Bucket, urls: string[]) {
  const paths = urls
    .map((url) => ownedPath(url, import.meta.env.VITE_SUPABASE_URL, bucket, owner))
    .filter((path): path is string => Boolean(path))
  if (!paths.length) return
  await assertOwner(owner)
  const db = getBackend()
  const unique = [...new Set(paths)]
  for (let i = 0; i < unique.length; i += 50) {
    const { data: unused } = await db.rpc('track_library_media', {
      p_owner: owner, p_bucket: bucket, p_paths: unique.slice(i, i + 50), p_upload: false,
    }).throwOnError()
    if (!unused.length) continue
    const { error } = await db.storage.from(bucket).remove(unused)
    if (error) throw error
  }
}
export async function cleanAfterSave(owner: string, bucket: Bucket, urls: string[]) {
  try {
    await removeImages(owner, bucket, urls)
  } catch {
    return 'Cambios guardados. Quedaron archivos antiguos pendientes de eliminar.'
  }
}
export async function uploadImages(owner: string, bucket: Bucket, files: { file: File; crop?: Crop }[]) {
  const uploaded: string[] = []
  const storage = getBackend().storage.from(bucket)
  try {
    for (let i = 0; i < files.length; i += 3) {
      const results = await Promise.allSettled(
        files.slice(i, i + 3).map(async (item) => {
          const blob = await encodeImage(item.file, item.crop, bucket === 'avatars' ? 512 : undefined)
          const path = owner + '/' + crypto.randomUUID() + (blob.type === 'image/png' ? '.png' : '.jpg')
          await assertOwner(owner)
          // Register the path before Storage can accept bytes and lose the response.
          await getBackend().rpc('track_library_media', {
            p_owner: owner, p_bucket: bucket, p_paths: [path], p_upload: true,
          }).throwOnError()
          const { error } = await storage.upload(path, blob, { contentType: blob.type, upsert: false })
          if (error) throw error
          return storage.getPublicUrl(path).data.publicUrl
        }),
      )
      for (const result of results) if (result.status === 'fulfilled') uploaded.push(result.value)
      const failed = results.find((result) => result.status === 'rejected')
      if (failed) throw failed.reason
    }
    return uploaded
  } catch (error) {
    await removeImages(owner, bucket, uploaded)
    throw error
  }
}
