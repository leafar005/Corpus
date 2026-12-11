import { createClient } from '@supabase/supabase-js'
import type { Database } from './database'
import { backendFetch } from '../platform/transport'
import { legacyOwner } from './preferenceCache'

const url: string = import.meta.env.VITE_SUPABASE_URL
export const redirectUrl: string = import.meta.env.VITE_APP_REDIRECT_URL
export const configured = Boolean(url)
export const sessionKey = url ? 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token' : ''
function readInitialOwner() {
  try { return sessionKey ? legacyOwner(localStorage, sessionKey) : null } catch { return null }
}
export const initialOwner = readInitialOwner()
const client = configured ? createClient<Database>(url, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: { storageKey: sessionKey, flowType: 'pkce', detectSessionInUrl: false },
  global: { fetch: backendFetch(url) },
}) : null
export function getBackend() {
  if (!client) throw new Error('Para conectar tu cuenta, configura las variables públicas de Supabase en .env.local.')
  return client
}
