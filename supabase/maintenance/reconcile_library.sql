-- Run inside a transaction with SET LOCAL corpus.reconcile_owner = '<uuid>'.
-- Use ROLLBACK for a preview. This script never inserts or deletes games or reviews.
DO $$
DECLARE
  target uuid := nullif(current_setting('corpus.reconcile_owner',true),'')::uuid;
  prior_flag text := current_setting('corpus.import_owner',true);
  item integer;
BEGIN
  IF target IS NULL THEN RAISE EXCEPTION 'Falta corpus.reconcile_owner'; END IF;
  PERFORM set_config('corpus.import_owner',target::text,true);
  FOR item IN SELECT game_id FROM public.user_games WHERE user_id=target ORDER BY game_id LOOP
    PERFORM pg_advisory_xact_lock(hashtext(target::text),item);
    WITH latest AS (
      SELECT * FROM public.reviews WHERE user_id=target AND game_id=item
        ORDER BY created_at DESC NULLS LAST,id DESC LIMIT 1
    )
    UPDATE public.user_games g SET
      status=r.status, rating=r.rating, rating_gameplay=r.rating_gameplay,
      rating_soundtrack=r.rating_soundtrack, rating_visuals=r.rating_visuals,
      rating_narrative=r.rating_narrative, comment=r.comment, partner_ids=r.partner_ids,
      play_time_hours=r.play_time_hours, last_played_at=coalesce(r.played_until,r.created_at)
    FROM latest r
    WHERE g.user_id=target AND g.game_id=item
      AND (g.status,g.rating,g.rating_gameplay,g.rating_soundtrack,g.rating_visuals,
           g.rating_narrative,g.comment,g.partner_ids,g.play_time_hours,g.last_played_at)
      IS DISTINCT FROM
          (r.status,r.rating::numeric(3,1),r.rating_gameplay::numeric(3,1),r.rating_soundtrack::numeric(3,1),
           r.rating_visuals::numeric(3,1),r.rating_narrative::real,r.comment,r.partner_ids,
           r.play_time_hours::numeric,coalesce(r.played_until,r.created_at));
    IF FOUND THEN RAISE NOTICE 'Biblioteca actualizada para el juego %',item; END IF;
  END LOOP;
  PERFORM set_config('corpus.import_owner',coalesce(prior_flag,''),true);
END $$;
