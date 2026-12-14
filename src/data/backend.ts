import { android, androidStorage } from '../platform/session'
import { createClient } from '@supabase/supabase-js'
import type { Database } from './database'
import { backendFetch } from '../platform/transport'
import { legacyOwner } from './preferenceCache'
import { CatalogResponse } from '../platform/catalogResponse'

const url: string = import.meta.env.VITE_SUPABASE_URL
export const redirectUrl: string = import.meta.env.VITE_APP_REDIRECT_URL
export const configured = Boolean(url)
export const sessionKey = url ? 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token' : ''
function readInitialOwner() {
  try { return sessionKey ? legacyOwner(localStorage, sessionKey) : null } catch { return null }
}
export const initialOwner = readInitialOwner()
const transport = configured ? backendFetch(url) : undefined
const client = configured && transport ? createClient<Database>(url, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { ...(android ? { storage: androidStorage } : {}), storageKey: sessionKey, flowType: 'pkce', detectSessionInUrl: false },
  global: { fetch: async (input, init) => {
    const response = await transport(input, init)
    const endpoint = input instanceof Request ? input.url : String(input)
    return response.ok && (endpoint.endsWith('/functions/v1/igdb-proxy') || endpoint.endsWith('/functions/v1/steam-library-import')) && response.headers.get('content-type')?.includes('application/json')
      ? new CatalogResponse(response, init?.signal) : response
  } },
}) : null
export function getBackend() {
  if (!client) throw new Error('Para conectar tu cuenta, configura las variables públicas de Supabase en .env.local.')
  return client
}
