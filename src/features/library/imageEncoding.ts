export type Crop = { ratio: number; x: number; y: number; zoom: number }

export function sourceRect(width: number, height: number, crop?: Crop) {
  const w = crop ? Math.min(width, height * crop.ratio) / crop.zoom : width
  const h = crop ? w / crop.ratio : height
  const scale = Math.min(1, 1600 / Math.max(w, h))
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
