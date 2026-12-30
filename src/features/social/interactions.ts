import { getBackend } from '../../data/backend'
import { assertOwner } from '../library/data'
import { uploadImages, removeImages, cleanAfterSave } from '../library/media'
import { uuid } from '../library/profileModel'
import type { Game } from '../catalog/model'
import { commentText } from './model'
export type Target = { postId: string; reviewId?: string; status?: string }
// With tied timestamps the legacy RPC can pick a different state of the same review.
export async function matchesPostStatus(postId: string, status: string, signal?: AbortSignal) {
  let query = getBackend().from('feed_posts').select('status').eq('id', postId)
  if (signal) query = query.abortSignal(signal)
  const { data } = await query.maybeSingle().throwOnError()
  return !!data && (!data.status || data.status === status)
}
async function writablePost(owner: string, { postId, reviewId, status }: Target) {
  await assertOwner(owner)
  if (uuid.test(postId)) return postId
  if (!reviewId || !uuid.test(reviewId)) throw new Error('Publicación no disponible')
  const { data } = await getBackend().rpc('ensure_review_post', { p_review_id: reviewId }).throwOnError()
  if (!uuid.test(data) || !status || !(await matchesPostStatus(data, status)))
    throw new Error('Publicación no disponible')
  return data
}
export async function like(owner: string, target: Target, liked: boolean) {
  const post_id = await writablePost(owner, target)
  const table = getBackend().from('review_likes')
  if (liked) await table.delete().eq('user_id', owner).eq('post_id', post_id).throwOnError()
  else
    await table
      .upsert({ user_id: owner, post_id }, { onConflict: 'user_id,post_id', ignoreDuplicates: true })
      .throwOnError()
}
export function createPublisher() {
  let pending: { id: string; key: string; photo: File | null } | undefined
  return async (...args: [string, Target, string, string | null, Game | null, File | null]) => {
    const [owner, target, text, parent, game, photo] = args
    const key = JSON.stringify([owner, target, text.trim(), parent, game?.id])
    if (!pending || pending.key !== key || pending.photo !== photo)
      pending = { id: crypto.randomUUID(), key, photo }
    await publish(...args, pending.id)
    pending = undefined
  }
}
async function publish(
  owner: string,
  target: Target,
  text: string,
  parent: string | null,
  game: Game | null,
  photo: File | null,
  id: string,
) {
  if (!text.trim() && !game && !photo) throw new Error('Comentario vacío')
  if (commentText(text).remaining < 0) throw new Error('El comentario supera el límite.')
  const post_id = await writablePost(owner, target)
  const uploaded = photo ? await uploadImages(owner, 'user_uploads', [{ file: photo }]) : []
  let rejected = false
  try {
    await assertOwner(owner)
    const result = await getBackend()
      .from('review_comments')
      .insert({
        id,
        post_id,
        user_id: owner,
        content: text.trim() || null,
        parent_comment_id: parent,
        image_url: uploaded[0] ?? null,
        attached_game: game
          ? { id: game.id, igdb_id: game.id, title: game.title, name: game.title, cover_url: game.cover }
          : null,
      })
    if (result.error) {
      rejected = result.status >= 400 && result.status < 500 && result.status !== 408
      throw result.error
    }
  } catch (error) {
    const saved = await getBackend().from('review_comments').select('id,image_url')
      .match({ id, user_id: owner, post_id }).maybeSingle()
    if (saved.error) throw error
    if (saved.data) {
      if (uploaded[0] !== saved.data.image_url) await cleanAfterSave(owner, 'user_uploads', uploaded)
      return
    }
    // A transport failure may precede the commit. Only compensate a definite rejection.
    if (rejected)
      await removeImages(owner, 'user_uploads', uploaded)
    throw error
  }
}
export async function removeComment(owner: string, post: string, id: string) {
  const { data } = await getBackend()
    .from('review_comments')
    .delete()
    .match({ user_id: owner, post_id: post, id })
    .select('image_url')
    .single()
    .throwOnError()
  if (data.image_url) return cleanAfterSave(owner, 'user_uploads', [data.image_url])
}
