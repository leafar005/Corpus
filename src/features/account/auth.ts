import { android } from '../../platform/session'
import { beforeLogout } from '../../platform/push'
import { getBackend, redirectUrl, sessionKey } from '../../data/backend'

export async function signIn(email: string, password: string) {
  const { error } = await getBackend().auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw error
}
export async function register(email: string, password: string, username: string) {
  const { data, error } = await getBackend().auth.signUp({ email: email.trim(), password,
    options: { data: { username: username.trim() }, emailRedirectTo: redirectUrl } })
  if (error) throw error
  return Boolean(data.session)
}
export async function requestPassword(email: string) {
  const { error } = await getBackend().auth.resetPasswordForEmail(email.trim(), { redirectTo: redirectUrl })
  if (error) throw error
}
export async function updateAccount(attributes: { password: string } | { email: string }) {
  const { error } = await getBackend().auth.updateUser(attributes, { emailRedirectTo: redirectUrl })
  if (error) throw error
}
export async function signOut() {
  await beforeLogout()
  const { error } = await getBackend().auth.signOut({ scope: 'local' })
  if (error) throw error
  try { localStorage.setItem('corpus.lastTab', '/inicio') } catch { /* Optional preference. */ }
}

function importFlutterVerifier() {
  const old = 'flutter.supabase.auth.token-code-verifier'
  const target = sessionKey + '-code-verifier'
  if (localStorage.getItem(target)) return
  const verifier: unknown = JSON.parse(localStorage.getItem(old) ?? 'null')
  if (typeof verifier !== 'string' || !/^[\w.~-]{43,128}(\/passwordRecovery)?$/.test(verifier)) return
  localStorage.setItem(target, JSON.stringify(verifier.replace('/passwordRecovery', '/recovery')))
  localStorage.removeItem(old)
}

export async function completeEmailLink(url: URL) {
  const params = new URLSearchParams(url.hash.slice(1))
  url.searchParams.forEach((value, key) => params.set(key, value))
  if (params.has('error') || params.has('error_code')) throw new Error('El enlace ha caducado o ya se ha utilizado.')
  const code = params.get('code')
  if (code) {
    if (!android && !params.has('sb_flow_id')) importFlutterVerifier()
    const flowId = params.get('sb_flow_id')
    const auth = getBackend().auth
    let recovering = false
    const { data: { subscription } } = auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') recovering = true
    })
    try {
      const { error } = await auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined)
      if (error) throw error
      return recovering
    } finally { subscription.unsubscribe() }
  }
  const type = params.get('type')
  const hash = params.get('token_hash')
  if (hash && (type === 'recovery' || type === 'signup' || type === 'email_change' || type === 'email' || type === 'invite' || type === 'magiclink')) {
    const { error } = await getBackend().auth.verifyOtp({ type, token_hash: hash })
    if (error) throw error
    return type === 'recovery'
  }
  const access = params.get('access_token')
  const refresh = params.get('refresh_token')
  if (!access || !refresh) throw new Error('El enlace está incompleto.')
  const { error } = await getBackend().auth.setSession({ access_token: access, refresh_token: refresh })
  if (error) throw error
  return type === 'recovery'
}
