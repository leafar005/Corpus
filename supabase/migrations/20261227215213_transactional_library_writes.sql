-- The old auth hook is absent in a fresh restore. Keep existing project hooks
-- intact and tolerate concurrent registration and an already provisioned profile.
CREATE OR REPLACE FUNCTION public.provision_signup_profile() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  chosen text := btrim(new.raw_user_meta_data->>'username');
BEGIN
  IF chosen ~ '^[a-zA-Z0-9_.-]{3,30}$' THEN
    INSERT INTO public.users(id,username) VALUES (new.id,chosen) ON CONFLICT DO NOTHING;
  END IF;
  IF NOT EXISTS (SELECT FROM public.users WHERE id=new.id) THEN
    INSERT INTO public.users(id,username)
      VALUES (new.id, 'user_' || substr(replace(new.id::text,'-',''),1,25))
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.provision_signup_profile() FROM public, anon, authenticated;
CREATE TRIGGER zz_corpus_signup AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.provision_signup_profile();

-- Recovery of older accounts cannot set XP, Steam IDs or other derived fields.
REVOKE INSERT ON public.users FROM public, anon, authenticated;
GRANT INSERT(id,username) ON public.users TO authenticated;
CREATE POLICY provision_own_profile ON public.users FOR INSERT TO authenticated
  WITH CHECK (id=(SELECT auth.uid()) AND username ~ '^[a-zA-Z0-9_.-]{3,30}$');

CREATE OR REPLACE FUNCTION public.version_library_review() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  who uuid := coalesce(new.user_id,old.user_id);
  game integer := coalesce(new.game_id,old.game_id);
BEGIN
  IF TG_OP='UPDATE' AND (new.id,new.user_id,new.game_id) IS DISTINCT FROM
                         (old.id,old.user_id,old.game_id) THEN
    RAISE EXCEPTION 'No se puede mover una reseña entre juegos o cuentas';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(who::text),game);
  IF TG_OP='DELETE' THEN RETURN old; END IF;
  new.updated_at := greatest(clock_timestamp(),old.updated_at + interval '1 microsecond');
  RETURN new;
END $$;
CREATE TRIGGER version_library_review BEFORE INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.version_library_review();

CREATE INDEX IF NOT EXISTS reviews_library_latest_idx
  ON public.reviews(user_id,game_id,created_at DESC NULLS LAST,id DESC);

CREATE OR REPLACE FUNCTION public.sync_user_games_rating_from_review()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  target_user_id uuid := COALESCE(NEW.user_id, OLD.user_id);
  target_game_id integer := COALESCE(NEW.game_id, OLD.game_id);
  latest RECORD;
BEGIN
  -- La reseña vigente es la más reciente para ese (user_id, game_id).
  SELECT r.status, r.rating, r.rating_gameplay, r.rating_narrative,
         r.rating_soundtrack, r.rating_visuals, r.comment, r.partner_ids, r.play_time_hours,
         COALESCE(r.played_until, r.created_at) AS last_played_at
    INTO latest
    FROM public.reviews r
   WHERE r.user_id = target_user_id AND r.game_id = target_game_id
   ORDER BY r.created_at DESC NULLS LAST, r.id DESC
   LIMIT 1;

  IF NOT FOUND THEN
    DELETE FROM public.user_games WHERE user_id = target_user_id AND game_id = target_game_id;
    RETURN COALESCE(NEW, OLD);
  END IF;

  INSERT INTO public.user_games (
    user_id, game_id, status, rating,
    rating_gameplay, rating_narrative, rating_soundtrack, rating_visuals,
    comment, partner_ids, updated_at, last_played_at, is_steam_only, play_time_hours
  ) VALUES (
    target_user_id, target_game_id, latest.status, latest.rating,
    latest.rating_gameplay, latest.rating_narrative, latest.rating_soundtrack,
    latest.rating_visuals, latest.comment, latest.partner_ids, now(),
    latest.last_played_at, target_game_id < 0, latest.play_time_hours
  )
  ON CONFLICT (user_id, game_id) DO UPDATE SET
    status = EXCLUDED.status,
    play_time_hours = EXCLUDED.play_time_hours,
    rating = EXCLUDED.rating,
    rating_gameplay = EXCLUDED.rating_gameplay,
    rating_narrative = EXCLUDED.rating_narrative,
    rating_soundtrack = EXCLUDED.rating_soundtrack,
    rating_visuals = EXCLUDED.rating_visuals,
    comment = EXCLUDED.comment,
    partner_ids = EXCLUDED.partner_ids,
    updated_at = EXCLUDED.updated_at,
    last_played_at = EXCLUDED.last_played_at;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE OR REPLACE FUNCTION public.unpin_removed_game() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.hall_of_fame WHERE user_id=old.user_id AND game_id=old.game_id;
  RETURN old;
END $$;
REVOKE ALL ON FUNCTION public.unpin_removed_game() FROM public, anon, authenticated;
CREATE TRIGGER unpin_removed_game AFTER DELETE ON public.user_games
  FOR EACH ROW EXECUTE FUNCTION public.unpin_removed_game();

-- Resolve same-instant events in insertion order, independent of random UUIDs.
ALTER TABLE public.activity_feed ADD COLUMN event_order bigint GENERATED ALWAYS AS IDENTITY;
CREATE INDEX activity_feed_game_event_idx ON public.activity_feed(user_id,game_id,event_order DESC)
  WHERE action_type='status_change';
CREATE INDEX activity_feed_review_event_idx ON public.activity_feed
  (review_id,created_at DESC,event_order DESC) WHERE review_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.current_post_for_review(p_review_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_id        uuid;
  v_game_id        int;
  v_latest_af_post uuid;
  v_latest_af_ts   timestamptz;
  v_is_grouped     boolean := false;
  v_implicit_post  uuid;
BEGIN
  IF p_review_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT r.user_id, r.game_id
    INTO v_user_id, v_game_id
    FROM public.reviews r
   WHERE r.id = p_review_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT af.post_id, af.created_at
    INTO v_latest_af_post, v_latest_af_ts
    FROM public.activity_feed af
   WHERE af.review_id = p_review_id
     AND af.post_id IS NOT NULL
   ORDER BY af.created_at DESC, af.event_order DESC
   LIMIT 1;

  IF v_latest_af_post IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
        FROM public.activity_feed af_other
       WHERE af_other.post_id = v_latest_af_post
         AND (
              af_other.user_id IS DISTINCT FROM v_user_id
           OR af_other.game_id IS DISTINCT FROM v_game_id
           OR (af_other.review_id IS NOT NULL AND af_other.review_id IS DISTINCT FROM p_review_id)
         )
    ) INTO v_is_grouped;

    IF NOT v_is_grouped THEN
      RETURN v_latest_af_post;
    END IF;
  END IF;

  SELECT p.id
    INTO v_implicit_post
    FROM public.feed_posts p
   WHERE p.review_id = p_review_id
     AND (
          v_latest_af_ts IS NULL
       OR p.created_at >= v_latest_af_ts
     )
   ORDER BY p.created_at DESC, p.id DESC
   LIMIT 1;

  RETURN v_implicit_post;
END;
$$;


-- Use the same tie-break when a reviewed event looks for its status change.
CREATE OR REPLACE FUNCTION public.compute_feed_post(p_row public.activity_feed)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status text;
  v_bare   boolean := false;
  v_post   uuid;
  v_ts     timestamptz := coalesce(p_row.created_at, now());
  c_groupable text[] := ARRAY['wishlist', 'playing', 'to_play', 'beaten', 'completed'];
  c_gap    interval := interval '60 minutes';
BEGIN
  IF p_row.post_id IS NOT NULL THEN
    RETURN p_row.post_id;
  END IF;

  IF p_row.action_type = 'status_change' THEN
    v_status := p_row.metadata->>'status';
    v_bare := v_status = ANY (c_groupable)
              AND public.is_bare_activity(p_row.user_id, p_row.game_id, p_row.review_id);

    -- Serializa altas concurrentes del mismo usuario y estado (importaciones, doble toque).
    PERFORM pg_advisory_xact_lock(
      hashtextextended(p_row.user_id::text || ':' || coalesce(v_status, ''), 0)
    );

    IF v_bare THEN
      SELECT p.id INTO v_post
        FROM public.feed_posts p
       WHERE p.user_id = p_row.user_id
         AND p.status = v_status
         AND p.groupable
         AND v_ts BETWEEN p.starts_at - c_gap AND p.ends_at + c_gap
       ORDER BY p.ends_at DESC
       LIMIT 1;
    END IF;

    IF v_post IS NULL THEN
      INSERT INTO public.feed_posts (user_id, status, groupable, starts_at, ends_at, created_at)
      VALUES (p_row.user_id, v_status, v_bare, v_ts, v_ts, v_ts)
      RETURNING id INTO v_post;
    ELSE
      UPDATE public.feed_posts
         SET starts_at = LEAST(starts_at, v_ts),
             ends_at   = GREATEST(ends_at, v_ts)
       WHERE id = v_post;
    END IF;

  ELSIF p_row.action_type = 'reviewed' THEN
    IF p_row.review_id IS NOT NULL THEN
      SELECT af.post_id INTO v_post
        FROM public.activity_feed af
       WHERE af.review_id = p_row.review_id
         AND af.action_type = 'reviewed'
         AND af.post_id IS NOT NULL
       LIMIT 1; -- caso ON CONFLICT DO UPDATE

      IF v_post IS NULL THEN
        SELECT af.post_id INTO v_post
          FROM public.activity_feed af
         WHERE af.review_id = p_row.review_id
           AND af.action_type = 'status_change'
           AND af.post_id IS NOT NULL
           AND (af.metadata->>'status') IS NOT DISTINCT FROM (
             SELECT r.status::text FROM public.reviews r WHERE r.id = p_row.review_id
           )
         ORDER BY af.created_at DESC, af.event_order DESC
         LIMIT 1;
      END IF;
    END IF;

    IF v_post IS NULL THEN -- sin hermano: post propio
      INSERT INTO public.feed_posts (user_id, status, groupable, starts_at, ends_at, created_at)
      VALUES (
        p_row.user_id,
        (SELECT r.status FROM public.reviews r WHERE r.id = p_row.review_id),
        false,
        v_ts,
        v_ts,
        v_ts
      )
      RETURNING id INTO v_post;
    END IF;

  ELSE -- achievement
    INSERT INTO public.feed_posts (user_id, status, groupable, starts_at, ends_at, created_at)
    VALUES (p_row.user_id, NULL, false, v_ts, v_ts, v_ts)
    RETURNING id INTO v_post;
  END IF;

  RETURN v_post;
END;
$$;

-- A null creation time cannot supersede a dated review in the activity stream.
CREATE OR REPLACE FUNCTION public.on_user_game_status_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  latest_id uuid;
  latest_time timestamptz;
BEGIN
  IF TG_OP='UPDATE' AND old.status IS NOT DISTINCT FROM new.status THEN RETURN new; END IF;
  IF current_setting('corpus.import_owner',true)=new.user_id::text THEN RETURN new; END IF;
  SELECT id, created_at INTO latest_id, latest_time FROM public.reviews
    WHERE user_id=new.user_id AND game_id=new.game_id
    ORDER BY (status = new.status) DESC, created_at DESC NULLS LAST, id DESC LIMIT 1;
  IF EXISTS (
    SELECT FROM (SELECT metadata,created_at,review_id FROM public.activity_feed
      WHERE user_id=new.user_id AND game_id=new.game_id AND action_type='status_change'
      ORDER BY event_order DESC LIMIT 1) last_event
    WHERE last_event.metadata->>'status'=new.status::text
      AND last_event.review_id IS NOT DISTINCT FROM latest_id
      AND last_event.created_at > now()-interval '5 minutes'
  ) THEN RETURN new; END IF;
  INSERT INTO public.activity_feed(user_id,action_type,game_id,review_id,metadata,created_at)
    VALUES(new.user_id,'status_change',new.game_id,latest_id,jsonb_build_object('status',new.status),
      coalesce(latest_time,new.last_played_at,new.updated_at,now()));
  RETURN new;
END;
$$;

CREATE FUNCTION public.remove_library_reviews(p_owner uuid,p_game integer,p_expected jsonb,p_all boolean)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  affected int;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR
     jsonb_typeof(p_expected) IS DISTINCT FROM 'array' OR p_all IS NULL OR
     (NOT p_all AND jsonb_array_length(p_expected)<>1) THEN
    RAISE EXCEPTION 'Solicitud de borrado no válida';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_owner::text),p_game);
  DELETE FROM public.reviews r USING jsonb_to_recordset(p_expected) AS e(id uuid,updated_at timestamptz)
    WHERE r.user_id=p_owner AND r.game_id=p_game AND r.id=e.id
      AND r.updated_at IS NOT DISTINCT FROM e.updated_at;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected<>jsonb_array_length(p_expected) OR
     (p_all AND EXISTS (SELECT FROM public.reviews WHERE user_id=p_owner AND game_id=p_game)) THEN
    RAISE EXCEPTION 'Las reseñas han cambiado. Vuelve a abrir la ficha.';
  END IF;
  IF affected=0 THEN
    DELETE FROM public.user_games WHERE user_id=p_owner AND game_id=p_game;
    IF NOT FOUND THEN RAISE EXCEPTION 'El juego ya no está en la biblioteca'; END IF;
  END IF;
END $$;

CREATE FUNCTION public.change_editions(p_owner uuid,p_game integer,p_add text[],p_remove text[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE removed int;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR p_add && p_remove THEN
    RAISE EXCEPTION 'Solicitud de ediciones no válida';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_owner::text),p_game);
  DELETE FROM public.user_game_platforms
    WHERE user_id=p_owner AND game_id=p_game AND platform_name=ANY(p_remove);
  GET DIAGNOSTICS removed = ROW_COUNT;
  IF removed<>cardinality(p_remove) THEN RAISE EXCEPTION 'Las ediciones han cambiado'; END IF;
  INSERT INTO public.user_game_platforms(user_id,game_id,platform_name)
    SELECT p_owner,p_game,unnest(p_add) ON CONFLICT DO NOTHING;
END $$;

CREATE FUNCTION public.reorder_library(p_owner uuid,p_group uuid,p_order jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE affected int;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR
     jsonb_typeof(p_order) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Orden no válido'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_owner::text, 4));
  IF p_group IS NULL THEN
    IF (SELECT count(*) FROM public.game_groups WHERE user_id=p_owner)<>jsonb_array_length(p_order) THEN
      RAISE EXCEPTION 'Las colecciones han cambiado';
    END IF;
    UPDATE public.game_groups g SET sort_order=t.position-1
    FROM jsonb_array_elements(p_order) WITH ORDINALITY AS t(item,position)
    WHERE g.user_id=p_owner AND g.id=(t.item->>'id')::uuid
      AND g.sort_order=(t.item->>'prior')::int;
  ELSE
    IF (SELECT count(*) FROM public.game_group_items WHERE group_id=p_group)<>jsonb_array_length(p_order) THEN
      RAISE EXCEPTION 'La colección ha cambiado';
    END IF;
    UPDATE public.game_group_items i SET sort_order=t.position-1
    FROM jsonb_array_elements(p_order) WITH ORDINALITY AS t(item,position)
    WHERE i.group_id=p_group AND i.id=(t.item->>'id')::uuid
      AND i.sort_order=(t.item->>'prior')::int
      AND EXISTS(SELECT FROM public.game_groups WHERE user_id=p_owner AND id=p_group);
  END IF;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected<>jsonb_array_length(p_order) THEN RAISE EXCEPTION 'La colección ha cambiado'; END IF;
END $$;

-- Skip the insert before feed post assignment, notifications and Realtime.
CREATE FUNCTION public.skip_import_event() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF current_setting('corpus.import_owner',true)=new.user_id::text THEN RETURN NULL; END IF;
  RETURN new;
END $$;
CREATE TRIGGER aa_skip_import_event BEFORE INSERT ON public.activity_feed
  FOR EACH ROW EXECUTE FUNCTION public.skip_import_event();

ALTER TABLE public.steam_import_jobs ADD COLUMN steam_id text;

-- Only the caller's library can be changed. The single shared field this
-- function may fill is a missing catalogue cover from the IGDB image host.
CREATE FUNCTION public.import_library_batch(p_owner uuid,p_items jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item jsonb;
  r public.reviews;
  steam jsonb;
  imported int := 0;
  prior_flag text := current_setting('corpus.import_owner',true);
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR
     jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items)>25 THEN
    RAISE EXCEPTION 'Lote no válido';
  END IF;
  -- Avoid two Steam imports upgrading the same shared profile lock for XP.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_owner::text, 5));
  PERFORM set_config('corpus.import_owner',p_owner::text,true);
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY (value->'review'->>'game_id')::int LOOP
    r := jsonb_populate_record(NULL::public.reviews,item->'review');
    steam := item->'steam';
    IF r.user_id IS DISTINCT FROM p_owner OR r.id IS NULL OR r.game_id IS NULL OR r.game_id=0 OR
       (r.game_id<0 AND (steam->>'appId')::bigint IS DISTINCT FROM -r.game_id::bigint) THEN
      RAISE EXCEPTION 'Juego o cuenta no válidos';
    END IF;
    IF jsonb_typeof(steam)='object' AND NOT EXISTS (
      SELECT FROM public.steam_import_jobs j JOIN public.users u ON u.id=j.user_id
      WHERE j.id=(steam->>'jobId')::uuid AND j.user_id=p_owner AND j.steam_id=u.steam_id
        AND j.status='completed' FOR SHARE OF u,j
    ) THEN RAISE EXCEPTION 'Steam ha cambiado. Repite la consulta.'; END IF;
    PERFORM pg_advisory_xact_lock(hashtext(p_owner::text),r.game_id);
    IF NOT EXISTS (SELECT FROM public.user_games WHERE user_id=p_owner AND game_id=r.game_id)
       AND NOT EXISTS (SELECT FROM public.reviews WHERE user_id=p_owner AND game_id=r.game_id) THEN
      IF item->>'cover' ~ '^https://images[.]igdb[.]com/igdb/image/upload/t_[a-z0-9_]+/[A-Za-z0-9_-]+[.](jpg|png|webp)$' THEN
        UPDATE public.games SET cover_url=item->>'cover' WHERE igdb_id=r.game_id AND cover_url IS NULL;
      END IF;
      INSERT INTO public.reviews(id,user_id,game_id,status,rating,comment,platform,completion_type,
        rating_gameplay,rating_narrative,rating_soundtrack,rating_visuals,progress_percent,
        play_time_hours,is_replay,replay_number,played_from,played_until,created_at)
      VALUES (r.id,p_owner,r.game_id,r.status,r.rating,r.comment,r.platform,coalesce(r.completion_type,'none'),
        r.rating_gameplay,r.rating_narrative,r.rating_soundtrack,r.rating_visuals,r.progress_percent,
        r.play_time_hours,coalesce(r.is_replay,false),r.replay_number,r.played_from,r.played_until,coalesce(r.created_at,now()));
      imported := imported+1;
    ELSIF EXISTS (SELECT FROM public.reviews WHERE id=r.id AND user_id=p_owner AND game_id=r.game_id) THEN
      imported := imported+1;
    END IF;
    IF jsonb_typeof(steam)='object' THEN
      UPDATE public.user_games SET steam_owned=true,steam_playtime_minutes=(steam->>'minutes')::integer,
        steam_last_played_at=(steam->>'last')::timestamptz,steam_imported_at=(steam->>'imported')::timestamptz,
        is_steam_only=(r.game_id<0)
      WHERE user_id=p_owner AND game_id=r.game_id
        AND (steam_imported_at IS NULL OR steam_imported_at<=(steam->>'imported')::timestamptz);
    END IF;
  END LOOP;
  PERFORM set_config('corpus.import_owner',coalesce(prior_flag,''),true);
  RETURN imported;
END $$;

REVOKE ALL ON FUNCTION public.remove_library_reviews(uuid,int,jsonb,boolean),
  public.change_editions(uuid,int,text[],text[]), public.reorder_library(uuid,uuid,jsonb),
  public.import_library_batch(uuid,jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_library_reviews(uuid,int,jsonb,boolean),
  public.change_editions(uuid,int,text[],text[]), public.reorder_library(uuid,uuid,jsonb),
  public.import_library_batch(uuid,jsonb) TO authenticated;
