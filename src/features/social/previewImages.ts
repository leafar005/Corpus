import type { QueryClient } from '@tanstack/react-query'
import { prefetchAvatar } from '../../ui/MediaImage'
import { httpUrl, normalizeCoverUrl, object, type Row } from '../catalog/model'

// Las primeras imágenes ya se conocen antes de consultar reacciones,
// compañeros y comentarios. No anticipamos páginas enteras ni URLs de terceros.
export function previewImages(client: QueryClient, items: Row[]) {
  const covers = new Set<string>()
  for (const item of items.slice(0, 3)) {
    prefetchAvatar(client, httpUrl(object(item.users).avatar_url))
    const cover = normalizeCoverUrl(httpUrl(object(item.games).cover_url ?? object(item.metadata).game_cover_url))
    if (!cover.startsWith('https://images.igdb.com/igdb/image/upload/t_cover_') || covers.has(cover)) continue
    covers.add(cover)
    const image = new Image()
    image.decoding = 'async'
    image.src = cover
  }
}
