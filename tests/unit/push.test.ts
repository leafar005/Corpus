import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { beforeLogout, deviceToken, observePush, testPush } from '../../src/platform/push'

const mock = vi.hoisted(() => {
  const account = { id: 'alice' }
  const eq = vi.fn()
  const pushTokens = {
    upsert: vi.fn(),
    delete: vi.fn(),
    eq,
    select: vi.fn(),
    throwOnError: vi.fn(async () => ({ data: [{ user_id: 'alice' }] })),
  }
  eq.mockReturnValue(pushTokens)
  pushTokens.select.mockReturnValue(pushTokens)
  pushTokens.upsert.mockReturnValue(pushTokens)
  pushTokens.delete.mockReturnValue(pushTokens)
  return {
    account,
    rpc: vi.fn(() => ({ throwOnError: async () => {} })),
    diagnostic: vi.fn(),
    pushTokens,
    unregisterNative: vi.fn(),
    nativeToken: vi.fn(async () => 'original'),
    nativePermission: vi.fn(async () => 'granted'),
    pendingPush: vi.fn(),
    finishPush: vi.fn(),
    invoke: vi.fn(),
    localTest: vi.fn(),
  }
})
vi.mock('../../src/data/backend', () => ({
  sessionKey: 'sb-fixture-auth-token',
  getBackend: () => ({
    auth: { getSession: async () => ({ data: { session: { user: mock.account } } }) },
    functions: { invoke: mock.invoke },
    rpc: mock.rpc,
    from: (table: string) => {
      if (table === 'client_error_log') return { insert: mock.diagnostic }
      expect(table).toBe('push_tokens')
      return mock.pushTokens
    },
  }),
}))
vi.mock('../../src/platform/session', () => ({
  android: true,
  pendingPush: mock.pendingPush,
  finishPush: mock.finishPush,
}))
vi.mock('../../src/platform/android', () => ({
  nativePermission: mock.nativePermission,
  nativeToken: mock.nativeToken,
  unregisterNative: mock.unregisterNative,
  localTest: mock.localTest,
}))

beforeEach(() => {
  vi.clearAllMocks()
  const local = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => local.get(key),
    setItem: (key: string, value: string) => local.set(key, value),
    removeItem: (key: string) => local.delete(key),
  })
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('navigator', {})
})
afterEach(() => vi.unstubAllGlobals())

it('reintenta la prueba solo ante un 404 y distingue la entrega local de la remota', async () => {
  localStorage.setItem('corpus.push.sb-fixture-auth-token', JSON.stringify({ owner: 'alice', token: 'own' }))
  const missing = { response: { status: 404 }, error: new Error() }
  mock.invoke.mockResolvedValueOnce(missing).mockResolvedValueOnce({ data: { sent: 1 } })
  expect(await testPush('alice')).toBe('remote')
  expect(mock.invoke).toHaveBeenLastCalledWith('send-push-notification', {
    body: { tokens: ['own'], data: { type: 'test' } },
    timeout: 15000,
  })
  mock.invoke.mockResolvedValueOnce({ error: new Error('timeout') })
  await expect(testPush('alice')).rejects.toThrow()
  await expect(testPush('bob')).rejects.toThrow()
  expect(mock.invoke).toHaveBeenCalledTimes(3)
  expect(mock.localTest).not.toHaveBeenCalled()
  mock.invoke.mockResolvedValueOnce(missing).mockResolvedValueOnce(missing)
  expect(await testPush('alice')).toBe('local')
  expect(mock.localTest).toHaveBeenCalledOnce()
})

it('Android recupera solo el alta de la sesión Flutter, rota su token y lo retira al salir', async () => {
  mock.pendingPush.mockResolvedValue('alice')
  const stop = observePush('alice')
  try {
    await vi.waitFor(() => expect(deviceToken('alice')).toBe('original'))
    expect(mock.nativePermission).toHaveBeenCalledWith(false)
    expect(mock.finishPush).toHaveBeenCalledWith('sb-fixture-auth-token')
    expect(deviceToken('bob')).toBeUndefined()
    window.dispatchEvent(new CustomEvent('corpus:token', { detail: 'new' }))
    await vi.waitFor(() => expect(deviceToken('alice')).toBe('new'))
    expect(mock.pushTokens.upsert).toHaveBeenLastCalledWith(
      { user_id: 'alice', platform: 'android', token: 'new' },
      { onConflict: 'token' },
    )
    expect(mock.pushTokens.eq).toHaveBeenCalledWith('token', 'original')
    await beforeLogout()
    expect(mock.pushTokens.eq).toHaveBeenLastCalledWith('token', 'new')
    expect(mock.unregisterNative).toHaveBeenCalledOnce()
    expect(deviceToken('alice')).toBeUndefined()
  } finally {
    stop()
  }
})
it('Android retira el alta pendiente si cambia la cuenta antes de acabar la migración', async () => {
  mock.pendingPush.mockResolvedValue('bob')
  const stop = observePush('alice')
  try {
    await vi.waitFor(() => expect(mock.unregisterNative).toHaveBeenCalledOnce())
    expect(mock.nativePermission).not.toHaveBeenCalled()
    expect(mock.pushTokens.upsert).not.toHaveBeenCalled()
  } finally {
    stop()
  }
})

it('diagnostica el fallo al registrar un dispositivo sin exponer el token', async () => {
  mock.pendingPush.mockResolvedValue('alice')
  mock.pushTokens.upsert.mockReturnValueOnce({
    throwOnError: async () => {
      throw { code: '42501', message: 'registro confidencial de original' }
    },
  })
  const stop = observePush('alice')
  try {
    await vi.waitFor(() =>
      expect(mock.diagnostic).toHaveBeenCalledWith({
        user_id: 'alice',
        source: 'saveFcmToken',
        platform: 'android',
        message: 'push_tokens.upsert 42501',
      }),
    )
    expect(deviceToken('alice')).toBeUndefined()
  } finally {
    stop()
  }
})

it('reintenta la baja interrumpida únicamente con la cuenta propietaria', async () => {
  mock.pendingPush.mockResolvedValue(undefined)
  localStorage.setItem('corpus.push.sb-fixture-auth-token', JSON.stringify({ owner: 'alice', token: 'old' }))
  mock.pushTokens.throwOnError.mockRejectedValueOnce(new Error('offline'))
  await beforeLogout()
  expect(deviceToken('alice')).toBeUndefined()
  mock.account.id = 'bob'
  const other = observePush('bob')
  await vi.waitFor(() => expect(mock.pendingPush).toHaveBeenCalled())
  other()
  expect(mock.pushTokens.delete).toHaveBeenCalledTimes(1)
  expect(mock.rpc).not.toHaveBeenCalled()
  const queued = localStorage.getItem('corpus.revocations.sb-fixture-auth-token.alice')
  expect(queued).toMatch(/^\["[a-f0-9]{64}"\]$/)
  mock.account.id = 'alice'
  const stop = observePush('alice')
  await vi.waitFor(() => expect(mock.rpc).toHaveBeenCalledWith('retire_push_token',
    { p_owner: 'alice', p_digest: JSON.parse(queued!)[0] }))
  expect(localStorage.getItem('corpus.revocations.sb-fixture-auth-token.alice')).toBeUndefined()
  stop()
})
