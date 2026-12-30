import { createClient } from 'npm:@supabase/supabase-js@2.112.4'
import { corsHeadersForRequest, handleCorsPreflight } from '../_shared/cors.ts'
import { erase, recentPassword } from './erase.ts'

Deno.serve(async req => {
  const preflight = handleCorsPreflight(req)
  if (preflight) return preflight
  const headers = { ...corsHeadersForRequest(req), 'Cache-Control': 'no-store' }
  const reply = (status: number, result: string) => Response.json({ result }, { status, headers })
  if (req.method !== 'POST') return reply(405, 'method')
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return reply(401, 'reauthenticate')
  const body = await req.json().catch(() => null)
  if (body?.confirmation !== 'ELIMINAR') return reply(400, 'confirmation')
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const { data: verified, error } = await db.auth.getClaims(token)
    const claims = verified?.claims
    if (error || !claims?.sub || !claims.session_id || claims.role !== 'authenticated'
      || !recentPassword(claims.amr, Math.floor(Date.now() / 1000))) return reply(401, 'reauthenticate')
    const { data: { user } } = await db.auth.getUser(token)
    if (!user || user.id !== claims.sub || user.id !== body.owner || user.is_anonymous
      || (user.factors?.some(factor => factor.status === 'verified') && claims.aal !== 'aal2')) {
      return reply(403, 'reauthenticate')
    }
    await erase({
      async next() {
        const { data, error } = await db.rpc('account_media_batch', {
          p_owner: user.id, p_session: claims.session_id,
        })
        if (error || !Array.isArray(data)) throw new Error('Media lookup failed')
        return data
      },
      async remove(bucket, paths) {
        const { error } = await db.storage.from(bucket).remove(paths)
        if (error) throw error
      },
      async revoke() {
        const { error } = await db.auth.admin.signOut(token, 'others')
        if (error) throw error
      },
      async deleteUser() {
        const { error } = await db.auth.admin.deleteUser(user.id)
        if (error && error.code !== 'user_not_found') throw error
      },
    })
    return reply(200, 'deleted')
  } catch {
    // No exponer rutas, datos personales ni respuestas del administrador.
    return reply(503, 'retry')
  }
})
