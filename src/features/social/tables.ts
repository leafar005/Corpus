import type { LibraryTables } from '../library/tables'
import type { Row } from '../catalog/model'

type Table<T extends Row, I = never, U = never> = { Row: T; Insert: I; Update: U; Relationships: [] }
export type Pair = { requester_id: string; addressee_id: string; status: string }
export type Cursor = { id: string; created_at: string; event_order?: number }
export type Reaction = { user_id: string; post_id: string }
export type StoryView = { user_id: string; activity_id: string }
export type CommentBody = {
  content: string | null
  image_url: string | null
  attached_game: Row | null
  parent_comment_id: string | null
}
export type Notice = Cursor & {
  recipient_id: string
  actor_id: string | null
  type: string
  review_id: string | null
  post_id: string | null
  comment_id: string | null
  metadata: Row | null
  read_at: string | null
}
export type Stats = { post_id: string; likes_count: number; comments_count: number; liked_by_me: boolean }
export const options = {
  friend_started_playing: 'Un amigo empieza a jugar',
  friend_finished_game: 'Un amigo termina un juego',
  friend_wishlisted_game: 'Un amigo añade un juego a su wishlist',
  new_bundle: 'Nuevos bundles',
  bundle_expiring: 'Bundles a punto de terminar',
  comment_on_review: 'Comentarios en mis publicaciones',
  reply_to_comment: 'Respuestas a mis comentarios',
}
export type Preferences = Record<keyof typeof options, boolean>
type PrefRow = Preferences & { user_id: string; updated_at: string }
type PushToken = {user_id:string; token:string; platform:string}
type PushDiagnostic = { user_id: string; source: 'saveFcmToken'; message: string; platform: 'android' | 'web' }
export type SocialTables = {
  client_error_log: Table<PushDiagnostic, PushDiagnostic>
  push_tokens: Table<PushToken,PushToken,PushToken>
  feed_posts: Table<Cursor & { user_id: string; status: string | null; review_id: string | null }>
  friendships: Table<Pair, Pair, { status: 'accepted' }>
  user_games: LibraryTables['user_games'] & { Row: { partner_ids: string[] | null } }
  activity_feed: LibraryTables['activity_feed'] & { Row: Cursor & { metadata: Row | null; event_order: number } }
  story_views: Table<StoryView, StoryView>
  review_comments: Table<LibraryTables['review_comments']['Row'] & Cursor & CommentBody, Reaction & CommentBody & { id: string }>
  review_likes: Table<Reaction, Reaction>
  notifications: Table<Notice>
  notification_preferences: Table<PrefRow, PrefRow>
}
type Rpc<Returns, Args = never> = { Args: Args; Returns: Returns }
export type SocialFunctions = {
  retire_push_token: Rpc<undefined, { p_owner: string; p_digest: string }>
  current_post_for_review: Rpc<string | null, { p_review_id: string }>
  ensure_review_post: Rpc<string, { p_review_id: string }>
  get_post_stats: Rpc<Stats[], { p_post_ids: string[] }>
  get_review_post_stats: Rpc<
    (Omit<Stats, 'post_id'> & { review_id: string; post_id: string | null })[],
    { p_review_ids: string[] }
  >
  get_unread_activity_summary: Rpc<{ unread_count: number }[]>
  mark_activity_read: Rpc<undefined>
  get_unread_notifications_count: Rpc<number>
  mark_notification_read: Rpc<undefined, { p_notification_id: string }>
  mark_all_notifications_read: Rpc<undefined>
}
