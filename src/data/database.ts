import type { Settings } from './settingsModel'

// Proyección utilizada por el cliente sobre public.user_settings (migración 20260903).
export type Database = { public: {
  Tables: { user_settings: {
    Row: Settings & { user_id: string; updated_at: string }
    Insert: Partial<Settings> & { user_id: string }
    Update: Partial<Settings>
    Relationships: []
  } }
  Views: Record<never, never>
  Functions: Record<never, never>
  Enums: Record<never, never>
  CompositeTypes: Record<never, never>
} }
