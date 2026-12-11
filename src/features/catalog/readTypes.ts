type ReadTable<Row> = { Row: Row; Insert: never; Update: never; Relationships: [] }
type Fields<K extends string> = Record<K, unknown>
export type CatalogTables = {
  games: ReadTable<{ igdb_id: number } & Fields<'title'|'cover_url'|'release_date'|'genres'|'steam_app_id'|'summary'|'platforms'|'developer'|'publisher'|'publisher_id'|'category'|'game_type'|'parent_game'|'version_parent'|'themes'|'game_modes'|'player_perspectives'|'collection'|'franchises'|'game_engines'|'metacritic_score'|'metacritic_url'|'metacritic_user_score'|'metacritic_slug'|'metacritic_updated_at'|'duracionde_time'>>
  active_bundles: ReadTable<{ id: string; title: string; store_name: string; url: string; end_date: string | null; tiers: unknown }>
  users: ReadTable<{ id: string; username: string; display_name: string | null }>
  user_games: ReadTable<{ user_id: string; game_id: number; status: string; rating: number | null }>
  reviews: ReadTable<{ user_id: string; game_id: number; status: string; completion_type: string | null } & Fields<'id'|'created_at'|'comment'|'rating'|'platform'|'play_time_hours'|'image_urls'>>
  friendships: ReadTable<{ requester_id: string; addressee_id: string; status: string }>
  stash_community_reviews: ReadTable<{ game_id: number; source_context: string } & Fields<'id'|'stash_user_display_name'|'stash_user_avatar_url'|'comment'|'rating'|'stash_created_at'|'imported_at'>>
  stash_game_stats: ReadTable<{ game_id: number } & Fields<'stash_rating'|'want_count'|'playing_count'|'played_count'|'reviews_count'|'last_stats_checked_at'>>
  stash_sync_metadata: ReadTable<{ game_id: number; last_checked_at: string }>
}
export type FriendPairs = { Row: { user_id: string; friend_id: string }; Relationships: [] }
