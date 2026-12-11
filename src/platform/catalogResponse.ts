// El SDK llama a Response.json() cuando la función devuelve application/json.
export class CatalogResponse extends Response {
  constructor(response: Response, private readonly signal?: AbortSignal | null) {
    super(response.body, { status: response.status, statusText: response.statusText, headers: response.headers })
  }
  override async json(): Promise<unknown> {
    const bytes = await this.arrayBuffer()
    this.signal?.throwIfAborted()
    if (bytes.byteLength < 10000) return JSON.parse(new TextDecoder().decode(bytes))
    const worker = new Worker(new URL('../workers/catalogJson.worker.ts', import.meta.url), { type: 'module' })
    return new Promise((resolve, reject) => {
      const stop = () => { worker.terminate(); this.signal?.removeEventListener('abort', abort) }
      const abort = () => { stop(); reject(this.signal?.reason) }
      this.signal?.addEventListener('abort', abort, { once: true })
      worker.onmessage = ({ data }) => { stop(); if (data.error) reject(new Error(data.error)); else resolve(data.value) }
      worker.onerror = () => { stop(); reject(new Error('No se pudo leer el catálogo.')) }
      worker.postMessage(bytes, [bytes])
    })
  }
}
