import { encoding, sourceRect } from '../features/library/imageEncoding'
import type { Crop } from '../features/library/imageEncoding'

self.onmessage = async ({ data }: MessageEvent<{ id: number; file: File; crop?: Crop; maxEdge?: number }>) => {
  let image: ImageBitmap | undefined
  try {
    image = await createImageBitmap(data.file)
    const area = sourceRect(image.width, image.height, data.crop, data.maxEdge)
    const canvas = new OffscreenCanvas(area.width, area.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.drawImage(image, area.x, area.y, area.w, area.h, 0, 0, canvas.width, canvas.height)
    self.postMessage({ id: data.id, blob: await canvas.convertToBlob(await encoding(data.file)) })
  } catch {
    self.postMessage({ id: data.id, blob: null })
  } finally {
    image?.close()
  }
}
