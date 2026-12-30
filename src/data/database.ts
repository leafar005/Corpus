import type { SocialTables, SocialFunctions } from '../features/social/tables'
import type { Settings } from './settingsModel'
import type { LibraryTables, LibraryFunctions } from '../features/library/tables'
import type { CatalogTables, FriendPairs } from '../features/catalog/readTypes'

// Proyección utilizada por el cliente sobre public.user_settings (migración 20260903).
export type Database = { public: {
  Tables: Omit<CatalogTables,keyof LibraryTables | keyof SocialTables> & Omit<LibraryTables,keyof SocialTables> & SocialTables & { user_settings: {
    Row: Settings & { user_id: string; updated_at: string }
    Insert: Partial<Settings> & { user_id: string }
    Update: Partial<Settings>
    Relationships: []
  } }
  Views: { v_friend_pairs: FriendPairs; member_directory: {
    Row: { id: string; username: string; display_name: string | null }; Relationships: []
  } }
  Functions: SocialFunctions & LibraryFunctions
  Enums: Record<never, never>
  CompositeTypes: Record<never, never>
} }
