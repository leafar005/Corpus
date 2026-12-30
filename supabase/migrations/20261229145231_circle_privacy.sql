-- El directorio permite encontrar a alguien por su alias sin abrir su perfil.
-- No exponer este esquema con PostgREST ni dar acceso a corpus_private.
CREATE SCHEMA corpus_access;
REVOKE ALL ON SCHEMA corpus_access FROM PUBLIC;
GRANT USAGE ON SCHEMA corpus_access TO authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can view accepted friendships" ON public.friendships;
DROP POLICY "Users can send friend requests" ON public.friendships;
DROP POLICY "Users can update friendships they are part of" ON public.friendships;
CREATE POLICY request_friend ON public.friendships FOR INSERT TO authenticated
  WITH CHECK (requester_id=(SELECT auth.uid()) AND addressee_id<>requester_id AND status='pending');
CREATE POLICY accept_friend ON public.friendships FOR UPDATE TO authenticated
  USING (addressee_id=(SELECT auth.uid()) AND status='pending')
  WITH CHECK (addressee_id=(SELECT auth.uid()) AND status='accepted');
REVOKE INSERT,UPDATE ON public.friendships FROM PUBLIC, anon, authenticated;
GRANT INSERT(requester_id,addressee_id,status),UPDATE(status) ON public.friendships TO authenticated;
-- Detenerse ante solicitudes cruzadas heredadas. No elegir ni borrar un vínculo por el usuario.
DO $$
BEGIN
  IF EXISTS (SELECT FROM public.friendships WHERE requester_id=addressee_id)
    OR EXISTS (SELECT FROM public.friendships GROUP BY least(requester_id,addressee_id),
      greatest(requester_id,addressee_id) HAVING count(*)>1) THEN
    RAISE EXCEPTION 'Revisar amistades duplicadas o propias antes de continuar';
  END IF;
END $$;
CREATE UNIQUE INDEX friendships_one_pair ON public.friendships
  (least(requester_id,addressee_id),greatest(requester_id,addressee_id));

CREATE FUNCTION corpus_access.circle() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
  SELECT auth.uid() WHERE auth.uid() IS NOT NULL
  UNION ALL SELECT friend_id FROM public.v_friend_pairs WHERE user_id=(SELECT auth.uid())
$$;
REVOKE ALL ON FUNCTION corpus_access.circle() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION corpus_access.circle() TO authenticated, service_role;
GRANT SELECT ON public.v_friend_pairs TO authenticated;

-- Cada persona emite solo en su canal. Escuchar requiere estar en su círculo.
CREATE POLICY circle_presence ON realtime.messages FOR SELECT TO authenticated
  USING (extension='presence' AND (SELECT realtime.topic()) IN
    (SELECT 'corpus-presence:' || corpus_access.circle()::text));
CREATE POLICY own_presence ON realtime.messages FOR INSERT TO authenticated
  WITH CHECK (extension='presence' AND (SELECT realtime.topic())='corpus-presence:' || (SELECT auth.uid()::text)
    AND EXISTS (SELECT FROM public.users WHERE id=(SELECT auth.uid())));

REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.friendships, public.users, public.user_games,
  public.reviews, public.feed_posts, public.activity_feed, public.game_groups, public.game_group_items,
  public.user_achievements, public.hall_of_fame, public.user_game_platforms, public.review_likes,
  public.review_comments, public.notifications, public.story_views FROM PUBLIC, anon, authenticated;

CREATE FUNCTION corpus_access.directory() RETURNS TABLE(id uuid,username text,display_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT u.id,u.username,u.display_name FROM public.users u
  WHERE EXISTS (SELECT FROM public.users me WHERE me.id=(SELECT auth.uid()))
$$;
REVOKE ALL ON FUNCTION corpus_access.directory() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION corpus_access.directory() TO authenticated;
CREATE VIEW public.member_directory WITH (security_invoker=true) AS
  SELECT id,username,display_name FROM corpus_access.directory();
REVOKE ALL ON public.member_directory FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.member_directory TO authenticated;

DROP POLICY "Users can view all users" ON public.users;
DROP POLICY "Users can view all user_games" ON public.user_games;
DROP POLICY "Anyone can read reviews" ON public.reviews;
DROP POLICY "Anyone can view hall_of_fame" ON public.hall_of_fame;
DROP POLICY "Usuarios pueden ver todos los logros desbloqueados" ON public.user_achievements;
DROP POLICY "anyone can view game platforms" ON public.user_game_platforms;
DROP POLICY "Anyone can view game groups" ON public.game_groups;
DROP POLICY "Anyone can view game group items" ON public.game_group_items;
DROP POLICY "Anyone can view feed posts" ON public.feed_posts;
CREATE POLICY circle_profiles ON public.users FOR SELECT TO authenticated
  USING (id IN (SELECT corpus_access.circle()));
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['user_games','reviews','hall_of_fame','user_achievements',
      'user_game_platforms','game_groups','feed_posts'] LOOP
    EXECUTE format('CREATE POLICY circle_read ON public.%I FOR SELECT TO authenticated
      USING (user_id IN (SELECT corpus_access.circle()))', t);
  END LOOP;
END $$;
CREATE POLICY circle_items ON public.game_group_items FOR SELECT TO authenticated
  USING (group_id IN (SELECT id FROM public.game_groups));
DROP POLICY "Anyone can view comments" ON public.review_comments;
DROP POLICY "Anyone can view likes" ON public.review_likes;
CREATE POLICY visible_post ON public.review_comments FOR SELECT TO authenticated
  USING (post_id IN (SELECT id FROM public.feed_posts));
CREATE POLICY visible_post ON public.review_likes FOR SELECT TO authenticated
  USING (post_id IN (SELECT id FROM public.feed_posts));
CREATE POLICY visible_post_insert ON public.review_comments AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (post_id IN (SELECT id FROM public.feed_posts));
CREATE POLICY visible_post_insert ON public.review_likes AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (post_id IN (SELECT id FROM public.feed_posts));
CREATE POLICY visible_story_insert ON public.story_views AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (activity_id IN (SELECT id FROM public.activity_feed));

ALTER FUNCTION public.current_post_for_review(uuid) SECURITY INVOKER;
-- La creación del hilo implícito necesita INSERT privilegiado, solo tras comprobar la reseña.
ALTER FUNCTION public.ensure_review_post(uuid) SET SCHEMA corpus_private;
REVOKE ALL ON FUNCTION corpus_private.ensure_review_post(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.ensure_review_post(p_review_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT FROM public.reviews r WHERE r.id=p_review_id AND r.user_id IN (SELECT corpus_access.circle())
  ) THEN RETURN NULL; END IF;
  RETURN corpus_private.ensure_review_post(p_review_id);
END $$;
REVOKE ALL ON FUNCTION public.ensure_review_post(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.ensure_review_post(uuid) TO authenticated,service_role;

-- Sustituir ambos juegos de políticas históricas. Mantener intactos objetos y referencias.
DO $$
DECLARE policy_name text;
BEGIN
  FOREACH policy_name IN ARRAY ARRAY[
    'Avatar images are publicly accessible','Banner images are publicly accessible',
    'Users can upload their own avatars','Users can update their own avatars','Users can delete their own avatars',
    'Users can upload their own banners','Users can update their own banners','Users can delete their own banners',
    'Avatars Upload Policy','Avatars Update Policy','Avatars Delete Policy','Avatars Select Policy',
    'Banners Upload Policy','Banners Update Policy','Banners Delete Policy','Banners Select Policy',
    'Public Access to user_uploads','Authenticated users can upload to user_uploads','Users can delete their own uploads'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects',policy_name);
  END LOOP;
END $$;
UPDATE storage.buckets SET public=false WHERE id IN ('avatars','banners','user_uploads');
CREATE POLICY corpus_media_read ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id IN ('avatars','banners','user_uploads')
  AND coalesce(owner_id,owner::text) IN (SELECT corpus_access.circle()::text)
  AND split_part(name,'/',1)=coalesce(owner_id,owner::text)
);
CREATE POLICY corpus_media_write ON storage.objects FOR ALL TO authenticated USING (
  bucket_id IN ('avatars','banners','user_uploads')
  AND coalesce(owner_id,owner::text)=(SELECT auth.uid()::text)
  AND split_part(name,'/',1)=(SELECT auth.uid()::text)
) WITH CHECK (
  bucket_id IN ('avatars','banners','user_uploads')
  AND EXISTS (SELECT FROM public.users WHERE id=(SELECT auth.uid()))
  AND coalesce(owner_id,owner::text)=(SELECT auth.uid()::text)
  AND split_part(name,'/',1)=(SELECT auth.uid()::text)
  AND name ~ '^[0-9a-f-]+/[A-Za-z0-9_.-]+$' AND split_part(name,'/',2) NOT IN ('.','..')
);

-- El alta y los recálculos usan el mismo valor base.
CREATE FUNCTION corpus_access.initial_xp() RETURNS integer
  LANGUAGE sql IMMUTABLE SET search_path='' AS $$ SELECT 50 $$;
REVOKE ALL ON FUNCTION corpus_access.initial_xp() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION corpus_access.initial_xp() TO authenticated,service_role;
ALTER TABLE public.users ALTER COLUMN xp SET DEFAULT corpus_access.initial_xp();
CREATE OR REPLACE FUNCTION public.calculate_user_xp(uid uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
  UPDATE public.users SET xp=corpus_access.initial_xp()
    + coalesce((SELECT sum(CASE WHEN status='beaten' THEN 20 ELSE 5 END)
        FROM public.user_games WHERE user_id=uid),0)
    + coalesce((SELECT sum((CASE WHEN length(trim(comment))>0 THEN 10 ELSE 0 END)
        + (CASE WHEN completion_type IN ('100%','100_percent') THEN 50 ELSE 0 END))
        FROM public.reviews WHERE user_id=uid),0)
    + coalesce((SELECT sum(a.xp_reward) FROM public.user_achievements ua
        JOIN public.achievements a ON ua.achievement_id=a.id WHERE ua.user_id=uid),0)
  WHERE id=uid
$$;
SELECT public.calculate_user_xp(id) FROM public.users WHERE xp<corpus_access.initial_xp();
