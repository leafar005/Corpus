export type Crop = { ratio: number; x: number; y: number; zoom: number }

// Convert a drag in CSS pixels into the same normalized offset used by sourceRect.
export function moveCrop(crop: Crop, imageRatio: number, width: number, dx: number, dy: number): Crop {
  const scale = width / Math.min(crop.ratio, imageRatio) * crop.zoom
  const move = (start: number, delta: number, overflow: number) =>
    overflow < 1 ? start : Math.max(0, Math.min(1, start - delta / overflow))
  return {
    ...crop,
    x: move(crop.x, dx, imageRatio * scale - width),
    y: move(crop.y, dy, scale - width / crop.ratio),
  }
}

export function sourceRect(width: number, height: number, crop?: Crop, maxEdge = 1600) {
  const w = crop ? Math.min(width, height * crop.ratio) / crop.zoom : width
  const h = crop ? w / crop.ratio : height
  const scale = Math.min(1, maxEdge / Math.max(w, h))
  return {
    x: (width - w) * (crop?.x ?? 0.5),
    y: (height - h) * (crop?.y ?? 0.5),
    w,
    h,
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  }
}

// La extensión y el MIME suministrados por el selector pueden no corresponder al archivo.
export async function encoding(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer())
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  return { type: jpeg ? 'image/jpeg' : 'image/png', quality: file.size < 50 * 1024 ? 0.95 : 0.75 }
}
