import { maxBytes, type Source } from './parser'
export function read(file: File, signal: AbortSignal, onCount: (n: number) => void) {
  return new Promise<Source[]>((resolve, reject) => {
    signal.throwIfAborted()
    if (file.size > maxBytes) throw new Error('El archivo supera el límite de 25 MiB.')
    if (!/\.(csv|json|har)$/i.test(file.name)) throw new Error('Selecciona un archivo CSV, JSON o HAR.')
    const worker = new Worker(new URL('./parse.worker.ts', import.meta.url), { type: 'module' })
    const result: Source[] = []
    const stop = () => {
      worker.terminate()
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      stop()
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onerror = () => {
      stop()
      reject(new Error('No se pudo procesar el archivo.'))
    }
    worker.onmessage = ({ data }: MessageEvent<{ batch?: Source[]; issue?: string; done?: boolean }>) => {
      if (data.issue) {
        stop()
        reject(new Error(data.issue))
        return
      }
      if (data.batch) result.push(...data.batch)
      onCount(result.length)
      if (data.done) {
        stop()
        if (result.length) resolve(result)
        else reject(new Error('No se encontraron juegos. Comprueba el formato del archivo.'))
      }
    }
    worker.postMessage(file)
  })
}
