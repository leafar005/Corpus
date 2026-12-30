type AccountMedia = { bucket: string; path: string }
export interface Deletion {
  next(): Promise<AccountMedia[]>
  remove(bucket: string, paths: string[]): Promise<void>
  revoke(): Promise<void>
  deleteUser(): Promise<void>
}

// Se comprueba sobre claims ya verificados. Renovar un token no equivale a
// volver a autenticar con contraseña.
export function recentPassword(amr: unknown, now: number) {
  return Array.isArray(amr) && amr.some(entry => entry?.method === 'password'
    && Number.isInteger(entry.timestamp) && entry.timestamp <= now && now - entry.timestamp < 300)
}

export async function erase(actions: Deletion) {
  let previous: string | undefined
  for (let i = 0; i <= 30; i++) {
    const rows = await actions.next()
    if (i === 0) await actions.revoke()
    if (!rows.length) {
      await actions.deleteUser()
      return
    }
    const key = JSON.stringify(rows)
    if (previous === key || i === 30) throw new Error('Pending media')
    previous = key
    for (const bucket of new Set(rows.map(row => row.bucket))) {
      await actions.remove(bucket, rows.filter(row => row.bucket === bucket).map(row => row.path))
    }
  }
}
