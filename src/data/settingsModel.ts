import { z } from 'zod'

// Skip Zod's new Function probe under the web script-src 'self' policy.
z.config({ jitless: true })

export const sectionLabels: Record<string, string> = {
  hero: 'Destacados y jugando actualmente', bundles_ending_soon: 'Ofertas que terminan pronto',
  stash_activity: 'Actividad global de Stash', wishlist_anticipated: 'Próximos en tu wishlist',
  anticipated_games: 'Más anticipados', franchise: 'Franquicia y colección', genres_themes: 'Géneros y temáticas',
  platforms: 'Plataformas', metacritic: 'Nota crítica', stash_stats: 'Estadísticas de la comunidad',
  summary: 'Sinopsis', hltb: 'Tiempo estimado', engine: 'Motor gráfico',
}
const strings = z.array(z.string())
const countdown = z.enum(['days_only', 'full'])
export const settingsSchema = z.object({
  theme_mode: z.enum(['system', 'light', 'dark']), theme_color: z.number().int().min(0).max(0xffffffff).nullable(),
  mobile_grid_columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  floating_mobile_nav: z.boolean(), localize_links: z.boolean(), time_source_pref: z.enum(['igdb', 'duracionde']),
  home_sections_order: strings, home_sections_hidden: strings, info_tab_order: strings, info_tab_hidden: strings,
  anticipated_countdown_style: countdown, wishlist_countdown_style: countdown,
  home_bundles_ending_soon_days: z.number().int().min(1).max(30),
})
export type Settings = z.infer<typeof settingsSchema>
export type Changes = Partial<Settings>
export const defaults: Settings = {
  theme_mode: 'system', theme_color: null, mobile_grid_columns: 3, floating_mobile_nav: true,
  localize_links: true, time_source_pref: 'igdb',
  home_sections_order: ['hero', 'bundles_ending_soon', 'stash_activity', 'wishlist_anticipated', 'anticipated_games'],
  home_sections_hidden: [], info_tab_order: ['franchise', 'genres_themes', 'platforms', 'metacritic', 'stash_stats', 'summary', 'hltb', 'engine'],
  info_tab_hidden: [], anticipated_countdown_style: 'days_only', wishlist_countdown_style: 'days_only',
  home_bundles_ending_soon_days: 3,
}
export const settingsKeys = settingsSchema.keyof().options

export function readChanges(value: unknown): Changes {
  if (!value || typeof value !== 'object') return {}
  const result: Changes = {}
  for (const key of settingsKeys) {
    const parsed = settingsSchema.shape[key].safeParse(Reflect.get(value, key))
    if (parsed.success) Object.assign(result, { [key]: parsed.data })
  }
  return result
}

export function normalizedOrder(saved: string[], standard: string[]) {
  const result = [...new Set(saved.filter(key => standard.includes(key)))]
  standard.forEach((key, index) => {
    if (!result.includes(key)) result.splice(index, 0, key)
  })
  return result
}
