self.onmessage = ({ data }: MessageEvent<{ id: number; bytes: ArrayBuffer }>) => {
  try {
    self.postMessage({ id: data.id, value: JSON.parse(new TextDecoder().decode(data.bytes)) })
  } catch {
    self.postMessage({ id: data.id, error: 'El catálogo devolvió JSON no válido.' })
  }
}
