import type { BrowserContext, Route } from '@playwright/test'
import { defaults } from '../../src/data/settingsModel'
import type { Settings } from '../../src/data/settingsModel'

export const first = '00000000-0000-4000-8000-000000000001'
export const second = '00000000-0000-4000-8000-000000000002'
const emailFor = (id: string) => (id === first ? 'ana' : 'luis') + '@corpus.test'
export function sessionFor(id: string, expired = false) {
  const exp = Math.floor(Date.now() / 1000) + (expired ? -60 : 3600)
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const user = { id, email: emailFor(id), aud: 'authenticated', role: 'authenticated', app_metadata: {},
    user_metadata: {}, identities: [], created_at: '2026-01-01T00:00:00Z' }
  return { access_token: [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: id, exp, role: 'authenticated' }), 'dGVzdA'].join('.'),
    token_type: 'bearer', refresh_token: 'fixture-' + id, expires_in: 3600, expires_at: exp, user }
}

export async function designSession(context: BrowserContext) {
  const session=sessionFor(first)
  session.user.email='test@gmail.com'
  await context.addInitScript(s=>localStorage.setItem('sb-supabase-auth-token',JSON.stringify(s)),session)
}

export type Change = (table: string, type: string, row: Record<string,unknown>)=>void
export async function mockSupabase(context: BrowserContext) {
  const state = {
    listeners:new Set<Change>(), socialJoins:0,
    settings: new Map<string, Settings>(), writes: [] as string[], errors: [] as string[], offline: false,
    refreshes: 0, verifiers: [] as string[], presence: [] as string[], joins: 0, leaves: 0,
    registration: {} as Record<string, unknown>, updates: [] as Record<string, unknown>[], recoveryRedirect: '',
    confirmRegistration: true, delayNextRead: undefined as Promise<void> | undefined,
  }
  await context.routeWebSocket(/^wss:\/\/supabase\.corpus\.test\//, socket => {
    const channels = new Map<string, Change>()
    function leave(topic: string) {
      const current = channels.get(topic)
      if (current) state.listeners.delete(current)
      channels.delete(topic)
    }
    socket.onClose(() => channels.forEach((_, topic) => leave(topic)))
    socket.onMessage(raw => {
      const [join, ref, topic, event, payload] = JSON.parse(String(raw))
      if (event === 'phx_join') {
        state.joins++
        if (topic.includes('corpus-presence:') && payload.config.private !== true)
          state.errors.push('La presencia debe usar un canal privado')
      }
      if (event === 'phx_leave') state.leaves++
      if (event === 'presence' && payload.event === 'track') state.presence.push(payload.payload.user_id)
      const bindings = payload?.config?.postgres_changes?.map((b: {table:string}, i:number)=>({...b,id:i+1}))
      if(event==='phx_join'&&bindings?.length){
        if (topic.includes('social-')) state.socialJoins++
        leave(topic)
        const listener: Change = (table,type,row)=>{
          const binding=bindings.find((b:{table:string;filter?:string})=>{
            if (b.table !== table) return false
            if (b.filter?.startsWith('id=eq.')) return row.id === b.filter.slice(6)
            if (b.filter?.startsWith('id=in.(')) return b.filter.slice(7, -1).split(',').includes(String(row.id))
            return true
          })
          if(binding)socket.send(JSON.stringify([join,null,topic,'postgres_changes',{ids:[binding.id],data:{
            table,schema:'public',type,commit_timestamp:new Date().toISOString(),columns:[],record:row,old_record:row,
          }}]))
        }
        channels.set(topic, listener)
        state.listeners.add(listener)
      }
      if(event==='phx_leave')leave(topic)
      socket.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response: bindings?.length?{postgres_changes:bindings}:{} }]))
      if (event === 'presence' && payload.event === 'track') {
        socket.send(JSON.stringify([join, null, topic, 'presence_state', { test: { metas: [{ phx_ref: 'test', user_id: payload.payload.user_id }] } }]))
      }
    })
  })
  await context.route(/^https:\/\/supabase\.corpus\.test\//, async (route: Route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const payload = request.postDataJSON() ?? {}
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status })
    if (url.pathname === '/auth/v1/token') {
      const grant = url.searchParams.get('grant_type')
      if (grant === 'refresh_token') {
        state.refreshes++
        return reply(sessionFor(payload.refresh_token.slice('fixture-'.length)))
      }
      if (grant === 'pkce') {
        state.verifiers.push(payload.code_verifier)
        if (payload.auth_code !== 'valid') return reply({ error: 'invalid_grant', error_description: 'Expired link' }, 400)
        return reply(sessionFor(first))
      }
      if (payload.password !== 'prueba-corpus') return reply({ message: 'Invalid login credentials' }, 400)
      return reply(sessionFor(payload.email === emailFor(first) ? first : second))
    }
    if (url.pathname === '/auth/v1/signup') {
      state.registration = payload
      return reply(state.confirmRegistration ? sessionFor(first).user : sessionFor(first))
    }
    if (url.pathname === '/auth/v1/recover') { state.recoveryRedirect = url.searchParams.get('redirect_to') ?? ''; return reply({}) }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })
    const bearer = request.headers().authorization?.split('.')[1]
    const id: string | undefined = bearer && JSON.parse(Buffer.from(bearer, 'base64url').toString()).sub
    if (url.pathname === '/auth/v1/user' && id) {
      if (method === 'PUT') state.updates.push(payload)
      return reply(sessionFor(id).user)
    }
    if (url.pathname === '/rest/v1/rpc/get_unread_activity_summary') return reply([{unread_count:0}])
    if (url.pathname === '/rest/v1/rpc/get_unread_notifications_count') return reply(0)
    if (url.pathname === '/rest/v1/rpc/current_post_for_review') return reply(null)
    if (url.pathname === '/rest/v1/friendships' || url.pathname === '/rest/v1/v_friend_pairs') return reply([])
    if (url.pathname === '/rest/v1/user_settings') {
      if (state.offline) return route.abort('internetdisconnected')
      if (!id || (method === 'GET' ? url.searchParams.get('user_id') !== 'eq.' + id : payload.user_id !== id)) {
        state.errors.push('Propietario incorrecto'); return reply({ message: 'Forbidden' }, 403)
      }
      if (method === 'GET') {
        const delay = state.delayNextRead
        state.delayNextRead = undefined
        const snapshot = state.settings.has(id) ? [state.settings.get(id)] : []
        if (delay) await delay
        return reply(snapshot)
      }
      if (method === 'POST' && url.searchParams.get('on_conflict') === 'user_id') {
        if (!(state.settings.has(id) && request.headers().prefer?.includes('ignore-duplicates'))) {
          state.writes.push(id)
          state.settings.set(id, { ...defaults, ...state.settings.get(id), ...payload })
        }
        return route.fulfill({ status: 201 })
      }
    }
    state.errors.push(method + ' ' + url.pathname)
    return reply({ message: 'Contrato no contemplado' }, 404)
  })
  return state
}
