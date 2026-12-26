const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const id = (value: unknown) => (typeof value === 'string' && uuid.test(value) ? value : '')
export function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}
export function pushTarget(input: unknown) {
  const data = object(input)
  if (data.type === 'test') return '/ajustes/notificaciones'
  if (data.type === 'friend_request') return '/actividad/amigos?ver=recibidas'
  if (data.type === 'friend_request_accepted' && id(data.actor_id)) return '/perfil/' + id(data.actor_id)
  const post = id(data.post_id),
    review = id(data.review_id),
    comment = id(data.comment_id)
  if (post || review)
    return '/actividad/' + (post ? 'post/' + post : 'resena/' + review) + (comment ? '?comentario=' + comment : '')
  if (data.type === 'new_bundle' || data.type === 'bundle_expiring') {
    if (typeof data.bundle_id === 'string' && /^[a-z0-9_-]{1,160}$/i.test(data.bundle_id))
      return '/buscar/bundle/' + data.bundle_id
    const title = typeof data.bundle_title === 'string' ? data.bundle_title.trim().slice(0, 256) : ''
    return title ? '/buscar?' + new URLSearchParams({ oferta: title }) : '/buscar'
  }
  const game = String(data.game_id)
  if (/^-?[1-9]\d*$/.test(game) && Number.isSafeInteger(Number(game))) return '/buscar/' + game
  return '/actividad/notificaciones'
}
export function appPath(path: string) {
  return (
    path === '/' ||
    !path.includes('.') &&
    /^\/(?:inicio|buscar|mis-juegos|actividad|perfil|cuenta|informacion|ajustes|design|bundles|auth\/confirmar)(?:\/|$)/.test(
      path,
    )
  )
}
export function nativeTarget(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  const custom = url.protocol === 'corpus:' && url.host === 'app'
  if (!custom && url.origin !== 'https://corpus-games.vercel.app') return null
  if (!appPath(url.pathname) || url.username || url.password || url.pathname.includes('\\')) return null
  const path = url.pathname
  if (
    custom &&
    (path.startsWith('/auth/') ||
      url.hash ||
      url.searchParams.has('code') ||
      url.searchParams.has('token_hash') ||
      url.searchParams.has('access_token'))
  )
    return null
  if (
    path === '/' &&
    (url.searchParams.has('code') || url.searchParams.has('token_hash') || url.hash.includes('access_token='))
  )
    return '/auth/confirmar' + url.search + url.hash
  return path + url.search + url.hash
}
export function foregroundNotificationId(rawId: unknown, seen: Set<string>, now = Date.now()): number | null {
  const key = typeof rawId === 'string' ? rawId.trim() : ''
  if (key) {
    if (seen.has(key)) return null
    seen.add(key)
    if (seen.size > 100) seen.delete(seen.values().next().value!)
    return Array.from(key).reduce((n, c) => (n * 31 + c.charCodeAt(0)) & 0x7fffffff, 7) || 1
  }
  return (now & 0x7fffffff) || 1
}
export function notification(input: unknown) {
  const payload = object(input)
  const data = object(payload.data),
    content = object(payload.notification)
  const value = (field: string) =>
    [content[field], data[field]].find((x) => typeof x === 'string' && x.trim()) as string | undefined
  const key = payload.fcmMessageId ?? payload.messageId ?? payload['google.message_id'] ?? data.notification_id
  return {
    title: value('title') || 'Corpus',
    options: {
      body: value('body') || '',
      icon: '/icons/Icon-192.png',
      badge: '/icons/Icon-192.png',
      tag: typeof key === 'string' ? 'corpus-' + key : undefined,
      data: {
        type: data.type,
        post_id: data.post_id,
        review_id: data.review_id,
        comment_id: data.comment_id,
        actor_id: data.actor_id,
        game_id: data.game_id,
        bundle_id: data.bundle_id,
        bundle_title: typeof data.bundle_title === 'string' ? data.bundle_title.slice(0, 256) : undefined,
      },
    },
  }
}
