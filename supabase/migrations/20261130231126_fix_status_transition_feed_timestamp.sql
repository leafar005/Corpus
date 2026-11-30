-- =============================================================================
-- Fix: alinear timestamp de status_change y post_id en transiciones de estado
-- =============================================================================
-- 1. on_user_game_status_change(): prioriza reviews.created_at (con la reseña
--    del estado actual primero) en lugar de user_games.last_played_at, que
--    procede de COALESCE(played_until, created_at) y trunca played_until a
--    medianoche, rompiendo las notificaciones push (>1h) y separando las
--    entradas status_change y reviewed si played_until es >=24h anterior.
-- 2. compute_feed_post(): al asignar post_id a un evento 'reviewed', exige que
--    el status_change hermano tenga el mismo estado que la reseña para no
--    engancharse a un post anterior (p. ej. 'playing').
-- =============================================================================

CREATE OR REPLACE FUNCTION public.on_user_game_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    latest_review_id uuid;
    latest_review_created_at timestamptz;
    already_exists boolean;
BEGIN
    -- Solo registramos si el estado realmente cambió o es una inserción nueva
    IF (TG_OP = 'INSERT') OR (OLD.status IS DISTINCT FROM NEW.status) THEN

        -- Dedup: no crear entrada si ya existe una idéntica reciente (5 min)
        SELECT EXISTS (
            SELECT 1 FROM public.activity_feed
            WHERE user_id = NEW.user_id
              AND game_id = NEW.game_id
              AND action_type = 'status_change'
              AND (metadata->>'status') = NEW.status::text
              AND created_at > now() - interval '5 minutes'
        ) INTO already_exists;

        IF already_exists THEN
            RETURN NEW;
        END IF;

        -- Buscar el id y created_at de la reseña más reciente (priorizando la del
        -- estado actual) para enlazarla y usar la fecha real de la reseña/transición
        -- en lugar de played_until (last_played_at) que viene truncado a medianoche.
        SELECT id, created_at
        INTO latest_review_id, latest_review_created_at
        FROM public.reviews
        WHERE user_id = NEW.user_id AND game_id = NEW.game_id
        ORDER BY (status = NEW.status) DESC, created_at DESC, id DESC
        LIMIT 1;

        INSERT INTO public.activity_feed (user_id, action_type, game_id, review_id, metadata, created_at)
        VALUES (
            NEW.user_id,
            'status_change',
            NEW.game_id,
            latest_review_id,
            jsonb_build_object('status', NEW.status),
            COALESCE(latest_review_created_at, NEW.last_played_at, NEW.updated_at, now())
        );
    END IF;
    RETURN NEW;
END;
$$;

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
         ORDER BY af.created_at DESC, af.id DESC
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

REVOKE ALL ON FUNCTION public.on_user_game_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.compute_feed_post(public.activity_feed) FROM PUBLIC, anon, authenticated;
