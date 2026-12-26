type WorkerResult = { id: number; value?: unknown; error?: string }

let sharedWorker: Worker | undefined
let nextId = 1
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()

function parseInWorker(bytes: ArrayBuffer, signal?: AbortSignal | null) {
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('../workers/catalogJson.worker.ts', import.meta.url), { type: 'module' })
    sharedWorker.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
      const entry = pending.get(data.id)
      if (!entry) return
      pending.delete(data.id)
      if (data.error) entry.reject(new Error(data.error))
      else entry.resolve(data.value)
    }
    sharedWorker.onerror = () => {
      const failure = new Error('No se pudo leer el catálogo.')
      for (const entry of pending.values()) entry.reject(failure)
      pending.clear()
      sharedWorker?.terminate()
      sharedWorker = undefined
    }
  }
  const id = nextId++
  return new Promise((resolve, reject) => {
    const abort = () => {
      pending.delete(id)
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', abort, { once: true })
    pending.set(id, {
      resolve: (value) => {
        signal?.removeEventListener('abort', abort)
        resolve(value)
      },
      reject: (error) => {
        signal?.removeEventListener('abort', abort)
        reject(error)
      },
    })
    sharedWorker!.postMessage({ id, bytes }, [bytes])
  })
}

// El SDK llama a Response.json() cuando la función devuelve application/json.
export class CatalogResponse extends Response {
  constructor(response: Response, private readonly signal?: AbortSignal | null) {
    super(response.body, { status: response.status, statusText: response.statusText, headers: response.headers })
  }
  override async json(): Promise<unknown> {
    const bytes = await this.arrayBuffer()
    this.signal?.throwIfAborted()
    if (bytes.byteLength < 65536) return JSON.parse(new TextDecoder().decode(bytes))
    return parseInWorker(bytes, this.signal)
  }
}
