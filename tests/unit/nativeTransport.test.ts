import { expect, it, vi } from 'vitest'
import { backendFetch } from '../../src/platform/transport'
import fixture from '../fixtures/config.json'

const base = fixture.VITE_SUPABASE_URL
const url = base + '/functions/v1/igdb-proxy'
const request = { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }

it.each(['AbortError', 'TimeoutError'])('libera la espera antes de la respuesta nativa al recibir %s', async name => {
  let release!: () => void
  let started!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  const sent = new Promise<void>(resolve => { started = resolve })
  const native = vi.fn(async () => {
    started()
    await pending
    if (name === 'TimeoutError') throw new Error('Respuesta tardía del puente')
    return { status: 200, headers: {}, url, data: '{}' }
  })
  const controller = new AbortController()
  const call = backendFetch(base, true, native, vi.fn())(url, { ...request, signal: controller.signal })
  await sent
  const reason = new DOMException('Cancelada', name)
  try {
    controller.abort(reason)
    await expect(Promise.race([call, new Promise(resolve => setTimeout(resolve, 100))])).rejects.toBe(reason)
  } finally { release() }
  expect(native).toHaveBeenCalledOnce()
})

it('no inicia un envío nativo cancelado de antemano', async () => {
  const native = vi.fn()
  const call = backendFetch(base, true, native)(url, { ...request, signal: AbortSignal.abort() })
  await expect(call).rejects.toMatchObject({ name: 'AbortError' })
  expect(native).not.toHaveBeenCalled()
})
