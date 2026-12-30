import { erase, recentPassword } from './erase.ts'

Deno.test('La baja exige una contraseña reciente', () => {
  if (!recentPassword([{ method: 'password', timestamp: 990 }], 1000)) throw new Error()
  for (const method of [null, [], [{ method: 'otp', timestamp: 999 }],
    [{ method: 'password', timestamp: 700 }], [{ method: 'password', timestamp: 1001 }]]) {
    if (recentPassword(method, 1000)) throw new Error()
  }
})

Deno.test('Reanuda una baja interrumpida sin confirmar antes de vaciar los medios', async () => {
  const media = new Set(['avatars','user_uploads'])
  let revoked = false, deleted = false, interrupt = true
  const actions = {
    next: () => Promise.resolve([...media].map(bucket => ({ bucket, path: 'a/x.png' }))),
    revoke: () => { revoked = true; return Promise.resolve() },
    remove(bucket: string) {
      if (!revoked) throw new Error()
      if (interrupt && bucket === 'user_uploads') return Promise.reject(new Error('interrupted'))
      media.delete(bucket)
      return Promise.resolve()
    },
    deleteUser() {
      if (media.size) throw new Error()
      deleted = true
      return Promise.resolve()
    },
  }
  await erase(actions).catch(() => {})
  if (deleted || media.size !== 1) throw new Error()
  interrupt = false
  await erase(actions)
  if (!deleted) throw new Error()
})
