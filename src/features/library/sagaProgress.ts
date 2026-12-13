import { sagaProgress } from './sagas'
import type { SagaInput } from './sagas'

export async function calculateProgress(input: SagaInput, signal: AbortSignal) {
  signal.throwIfAborted()
  if (input.games.length < 150 || typeof Worker === 'undefined') return sagaProgress(input)
  const worker = new Worker(new URL('../../workers/sagas.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Map<string, number[]>>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      worker.onmessage = ({ data }) => resolve(data)
      worker.onmessageerror = worker.onerror = () =>
        reject(new Error('No se pudo calcular el progreso de las sagas.'))
      worker.postMessage(input)
    })
  } finally {
    worker.terminate()
  }
}
