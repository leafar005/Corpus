-- Catalog metadata is supplied by IGDB in Edge or by a saved server-side Steam page.
DROP POLICY IF EXISTS "Users can insert games" ON public.games;
DROP POLICY IF EXISTS "Allow all for authenticated" ON public.games;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES ON public.games FROM PUBLIC,anon,authenticated;
REVOKE UPDATE,TRUNCATE,TRIGGER,REFERENCES ON public.users FROM PUBLIC,anon,authenticated;
GRANT UPDATE(username,display_name,bio,avatar_url,banner_url,platforms,last_activity_read_at) ON public.users TO authenticated;

-- One receipt per verified database event. Only Edge may claim one.
CREATE TABLE public.edge_webhook_receipts (
  source text NOT NULL CHECK (source IN ('review_comments','activity_feed')),
  event_id uuid NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source,event_id)
);
ALTER TABLE public.edge_webhook_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.edge_webhook_receipts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.edge_webhook_receipts TO service_role;
CREATE INDEX edge_webhook_receipt_expiry ON public.edge_webhook_receipts(claimed_at);

-- No credentials in SQL text or cron.job. Vault belongs to this project.
CREATE OR REPLACE FUNCTION corpus_private.edge_request(endpoint text, event_id uuid DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  origin text;
  secret text;
  hook boolean := endpoint IN ('notify-comment','notify-friend-activity');
BEGIN
  IF endpoint NOT IN ('notify-comment','notify-friend-activity','steam-presence-poll',
      'notify-bundle-expiring','fetch-stash-feed','sync-bundles') OR hook <> (event_id IS NOT NULL)
    THEN RAISE EXCEPTION 'Invalid Edge job'; END IF;
  IF to_regclass('vault.decrypted_secrets') IS NULL THEN RETURN NULL; END IF;
  SELECT rtrim(decrypted_secret,'/') INTO origin FROM vault.decrypted_secrets WHERE name='project_url';
  SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets
    WHERE name=CASE WHEN hook THEN 'webhook_secret' ELSE 'cron_secret' END;
  IF origin IS NULL OR origin !~ '^https://[a-z0-9-]+[.]supabase[.]co$' OR nullif(btrim(secret),'') IS NULL
    THEN RETURN NULL; END IF;
  RETURN net.http_post(
    url := origin || '/functions/v1/' || endpoint,
    headers := jsonb_build_object('Content-Type','application/json',
      CASE WHEN hook THEN 'x-webhook-secret' ELSE 'x-cron-secret' END,secret),
    body := CASE WHEN hook THEN jsonb_build_object('record',jsonb_build_object('id',event_id))
      ELSE '{}'::jsonb END,
    timeout_milliseconds := 120000
  );
END $$;
REVOKE ALL ON FUNCTION corpus_private.edge_request(text,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION corpus_private.emit_edge_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME IN ('review_comments','activity_feed') THEN
    PERFORM corpus_private.edge_request(
      CASE WHEN TG_TABLE_NAME='review_comments' THEN 'notify-comment' ELSE 'notify-friend-activity' END,NEW.id);
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Notification transport must not roll back a library write or expose credentials.
  RAISE WARNING 'Notification enqueue failed (%)',SQLSTATE;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION corpus_private.emit_edge_event() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER corpus_comment_event AFTER INSERT ON public.review_comments
  FOR EACH ROW EXECUTE FUNCTION corpus_private.emit_edge_event();
CREATE TRIGGER corpus_activity_event AFTER INSERT ON public.activity_feed
  FOR EACH ROW WHEN (NEW.action_type='status_change') EXECUTE FUNCTION corpus_private.emit_edge_event();

CREATE OR REPLACE FUNCTION corpus_private.purge_expired_bundles()
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('corpus.bundles',0));
  DELETE FROM public.active_bundles WHERE end_date<now()-interval '24 hours';
  DELETE FROM public.edge_webhook_receipts WHERE claimed_at<now()-interval '48 hours';
END $$;
REVOKE ALL ON FUNCTION corpus_private.purge_expired_bundles() FROM PUBLIC,anon,authenticated;

-- Fresh installations and upgrades converge on exactly one job per name.
CREATE OR REPLACE FUNCTION corpus_private.schedule_edge_jobs()
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item record;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RETURN; END IF;
  FOR item IN SELECT * FROM (VALUES
      ('steam-presence-poll-job','* * * * *','steam-presence-poll'),
      ('fetch-stash-feed-every-4-hours','0 */4 * * *','fetch-stash-feed'),
      ('notify-bundle-expiring-daily','0 10 * * *','notify-bundle-expiring'),
      ('sync-bundles-cron','0 * * * *','sync-bundles'),
      ('purge-expired-bundles','0 3 * * *',NULL)
    ) AS jobs(jobname,schedule,endpoint)
  LOOP
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname=item.jobname;
    PERFORM cron.schedule(item.jobname,item.schedule,CASE WHEN item.endpoint IS NULL
      THEN 'SELECT corpus_private.purge_expired_bundles()'
      ELSE format('SELECT corpus_private.edge_request(%L)',item.endpoint) END);
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION corpus_private.schedule_edge_jobs() FROM PUBLIC,anon,authenticated;
SELECT corpus_private.schedule_edge_jobs();

CREATE OR REPLACE FUNCTION public.import_library_batch(p_owner uuid,p_items jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item jsonb;
  r public.reviews;
  steam jsonb;
  steam_game jsonb;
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
    IF jsonb_typeof(steam)='object' THEN
      -- A client cannot supply game identity or a cover, even for Steam-only entries.
      SELECT game INTO steam_game FROM public.steam_import_jobs j
        JOIN public.users u ON u.id=j.user_id
        JOIN public.steam_import_pages p ON p.job_id=j.id AND p.start_at>=0
        CROSS JOIN LATERAL jsonb_array_elements(p.payload->'catalogGames') AS entries(game)
        WHERE j.id=(steam->>'jobId')::uuid AND j.user_id=p_owner AND j.steam_id=u.steam_id
          AND j.status='completed' AND (game->>'igdb_id')::integer=r.game_id
          AND (game->>'steam_app_id')::integer=(steam->>'appId')::integer
        LIMIT 1 FOR SHARE OF u,j;
      IF NOT FOUND THEN RAISE EXCEPTION 'Steam ha cambiado. Repite la consulta.'; END IF;
      INSERT INTO public.games(igdb_id,title,cover_url,release_date,genres,steam_app_id,
        summary,platforms,developer,category,parent_game,themes,game_modes,player_perspectives,
        collection,franchises,game_engines,metacritic_score,metacritic_url)
      SELECT g.igdb_id,g.title,g.cover_url,g.release_date,g.genres,g.steam_app_id,
        g.summary,g.platforms,g.developer,g.category,g.parent_game,g.themes,g.game_modes,g.player_perspectives,
        g.collection,g.franchises,g.game_engines,g.metacritic_score,g.metacritic_url
      FROM jsonb_populate_record(NULL::public.games,steam_game) g
      ON CONFLICT(igdb_id) DO NOTHING;
    ELSIF r.game_id<0 THEN
      RAISE EXCEPTION 'Falta la página de Steam';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext(p_owner::text),r.game_id);
    IF NOT EXISTS (SELECT FROM public.user_games WHERE user_id=p_owner AND game_id=r.game_id)
       AND NOT EXISTS (SELECT FROM public.reviews WHERE user_id=p_owner AND game_id=r.game_id) THEN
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

-- Shared cool-down across isolates. Calls for cached results do not consume provider quota.
CREATE TABLE corpus_private.provider_cooldowns (
  provider text PRIMARY KEY, resume_at timestamptz NOT NULL
);
REVOKE ALL ON corpus_private.provider_cooldowns FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.reserve_provider(p_provider text,p_owner uuid,p_pause integer DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  personal int;
  shared int;
BEGIN
  IF p_owner IS NULL AND p_provider NOT IN ('igdb','stash') THEN RETURN false; END IF;
  CASE p_provider
    WHEN 'metacritic' THEN personal:=12; shared:=48;
    WHEN 'duracionde' THEN personal:=12; shared:=48;
    WHEN 'stash' THEN personal:=10; shared:=20;
    WHEN 'steam-link' THEN personal:=5; shared:=60;
    WHEN 'igdb' THEN personal:=60; shared:=180;
    ELSE RETURN false;
  END CASE;
  IF p_pause IS NOT NULL THEN
    INSERT INTO corpus_private.provider_cooldowns AS c(provider,resume_at)
      VALUES (p_provider,now()+make_interval(secs=>least(86400,greatest(60,p_pause))))
      ON CONFLICT(provider) DO UPDATE SET resume_at=greatest(c.resume_at,excluded.resume_at);
    RETURN false;
  END IF;
  IF EXISTS(SELECT FROM corpus_private.provider_cooldowns WHERE provider=p_provider AND resume_at>now())
     OR (p_owner IS NOT NULL AND NOT public.check_igdb_rate_limit(p_provider||':'||p_owner,personal,60))
    THEN RETURN false; END IF;
  RETURN public.check_igdb_rate_limit(p_provider||':global',shared,60);
END $$;
REVOKE ALL ON FUNCTION public.reserve_provider(text,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_provider(text,uuid,integer) TO service_role;
