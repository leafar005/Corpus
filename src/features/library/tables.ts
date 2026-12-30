import type { CatalogTables } from '../catalog/readTypes'
import type { Row } from '../catalog/model'

type Table<T extends Row> = { Row: T; Insert: Partial<T>; Update: Partial<T>; Relationships: [] }
type Existing<K extends keyof CatalogTables, Extra extends Row = Record<never, never>> = Table<
  CatalogTables[K]['Row'] & Extra
>
export type LibraryTables = {
  games: Existing<'games'>
  users: Existing<
    'users',
    {
      steam_id: string | null
      steam_name: string | null
      avatar_url: string | null
      banner_url: string | null
      bio: string
      platforms: string[]
      xp: number
      currently_playing_appid: number | null
      currently_playing_name: string | null
    }
  >
  reviews: Existing<
    'reviews',
    {
      id: string
      created_at: string
      updated_at: string
      partner_ids: string[]
      rating_gameplay: number | null
      rating_narrative: number | null
      rating_soundtrack: number | null
      rating_visuals: number | null
      played_from: string | null
      played_until: string | null
      progress_percent: number | null
      is_replay: boolean
      replay_number: number | null
    }
  >
  user_games: Existing<
    'user_games',
    {
      updated_at: string
      play_time_hours: number | null
      last_played_at: string | null
      steam_last_played_at: string | null
      steam_imported_at: string | null
      steam_owned: boolean
      steam_playtime_minutes: number
      is_steam_only: boolean
    }
  >
  user_game_platforms: Table<{ user_id: string; game_id: number; platform_name: string; sort_order: number | null; created_at: string }>
  game_groups: Table<{
    id: string
    user_id: string
    name: string
    description: string | null
    cover_game_id: number | null
    sort_order: number
    is_ranked: boolean
    created_at: string
  }>
  game_group_items: Table<{
    id: string
    group_id: string
    game_id: number
    sort_order: number
    note: string | null
    created_at: string
  }>
  hall_of_fame: Table<{ user_id: string; game_id: number; pin_order: number }>
  achievements: Table<{
    id: string
    name: string
    description: string
    xp_reward: number
    category: string
    rarity: string
    saga_target: number | null
    icon_name: string
  }>
  user_achievements: Table<{ user_id: string; achievement_id: string; unlocked_at: string }>
  activity_feed: Table<{
    id: string
    user_id: string
    game_id: number | null
    post_id: string
    review_id: string | null
    action_type: string
  }>
  review_comments: Table<{
    id: string
    user_id: string
    review_id: string | null
    post_id: string | null
    image_url: string | null
  }>
}

type OwnedRpc<Args, Returns = undefined> = { Args: { p_owner: string } & Args; Returns: Returns }
export type LibraryFunctions = {
  edit_library_review: OwnedRpc<{ p_game: number; p_id: string; p_version: string; p_changes: Row }, boolean>
  edit_library_group: OwnedRpc<{ p_group: string; p_item: string | null; p_before: Row; p_changes: Row }, boolean>
  track_library_media: OwnedRpc<{ p_bucket: string; p_paths: string[]; p_upload: boolean }, string[]>
  remove_library_reviews: OwnedRpc<{ p_game: number; p_expected: Row[]; p_all: boolean }>
  change_editions: OwnedRpc<{ p_game: number; p_add: string[]; p_remove: string[] }>
  reorder_library: OwnedRpc<{ p_group: string | null; p_order: { id: string; prior: number }[] }>
  reorder_shelf: OwnedRpc<{ p_order: { game_id: number; platform_name: string }[] }>
  import_library_batch: OwnedRpc<{ p_items: Row[] }, number>
}
