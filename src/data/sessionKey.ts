const url = import.meta.env.VITE_SUPABASE_URL
export const sessionKey = url ? 'sb-' + new URL(url).hostname.split('.')[0] + '-auth-token' : ''
export const deviceKey = (key: string) => 'corpus.push.' + key
