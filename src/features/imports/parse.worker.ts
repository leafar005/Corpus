import { parse, type Source } from './parser'
self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    let batch: Source[] = []
    for (const item of parse(new Uint8Array(await file.arrayBuffer()), file.name)) {
      batch.push(item)
      if (batch.length === 500) {
        self.postMessage({ batch })
        batch = []
      }
    }
    self.postMessage({ batch, done: true })
  } catch (error) {
    self.postMessage({
      issue: error instanceof Error && error.constructor === Error ? error.message : 'No se pudo leer el archivo.',
    })
  }
}
