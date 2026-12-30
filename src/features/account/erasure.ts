import { getBackend, sessionKey } from '../../data/backend'
import { allPages } from '../../data/pages'
import { activateLibrary } from '../../data/offlineLibrary'
import { forgetPreferences } from '../../data/preferenceCache'
import { android, androidStorage } from '../../platform/session'

export async function exportDiary(owner: string) {
  const db = getBackend()
  const [library, reviews] = await Promise.all([
    allPages((a,b) => db.from('user_games').select('*,games(title)').eq('user_id', owner)
      .order('game_id').range(a,b)),
    allPages((a,b) => db.from('reviews').select('*,games(title)').eq('user_id', owner)
      .order('id').range(a,b)),
  ])
  const { data } = await db.auth.getSession()
  if (data.session?.user.id !== owner) throw new Error('Cambio de sesión')
  const link = document.createElement('a')
  link.download = 'corpus-diario.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ library, reviews }, null, 2)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}

export async function eraseAccount(owner: string, email: string, password: string) {
  const db = getBackend()
  const { data, error } = await db.auth.signInWithPassword({ email, password })
  if (error || data.user?.id !== owner || !data.session) throw new Error('No se pudo confirmar la contraseña.')
  const result = await db.functions.invoke('delete-account', {
    headers: { Authorization: 'Bearer ' + data.session.access_token },
    body: { owner, confirmation: 'ELIMINAR' },
  })
  if (result.error || result.data?.result !== 'deleted') {
    throw new Error('No se confirmó la baja. Puede que ya se hayan retirado algunas imágenes. Vuelve a intentarlo.')
  }
  await Promise.allSettled([forgetPreferences(owner), activateLibrary(null)])
  try {
    for (const setting of ['coverTitles', 'pureBlack', 'disableTransitions'])
      localStorage.removeItem('corpus.' + setting + '.' + owner)
  } catch { /* Almacenamiento restringido. */ }
  // No cerrar la sesión de otra cuenta que haya entrado mientras se completaba la baja.
  if ((await db.auth.getSession()).data.session?.user.id !== owner) return
  window.dispatchEvent(new Event('corpus:account-deleted'))
  const { error: logout } = await db.auth.signOut({ scope: 'local' })
  if (logout) {
    if (android) await androidStorage.removeItem(sessionKey)
    else localStorage.removeItem(sessionKey)
    location.replace('/inicio')
  }
}
