CREATE SCHEMA IF NOT EXISTS corpus_private;
-- Source snapshot and acknowledged chunks stay out of Realtime. Clients only see job progress.
CREATE TABLE public.steam_import_pages (
  job_id uuid REFERENCES public.steam_import_jobs(id) ON DELETE CASCADE,
  start_at integer NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(job_id,start_at)
);
ALTER TABLE public.steam_import_pages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.steam_import_pages FROM public, anon, authenticated;
GRANT SELECT ON public.steam_import_pages TO service_role;
CREATE INDEX steam_import_pages_expiry ON public.steam_import_pages(created_at);

CREATE FUNCTION public.start_steam_snapshot(p_owner uuid,p_job uuid,p_steam text,p_min int,p_source jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM FROM public.users WHERE id=p_owner AND steam_id=p_steam FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'STEAM_CHANGED'; END IF;
  INSERT INTO public.steam_import_jobs(id,user_id,steam_id,min_playtime_minutes,total_games,status)
    VALUES(p_job,p_owner,p_steam,p_min,jsonb_array_length(p_source),'running');
  INSERT INTO public.steam_import_pages(job_id,start_at,payload) VALUES(p_job,-1,p_source);
END $$;

CREATE FUNCTION public.save_steam_page(p_job uuid,p_cursor int,p_next int,p_matched int,p_unmatched int,p_payload jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.steam_import_jobs SET resume_cursor=p_next,processed_games=p_next,matched_games=p_matched,
    unmatched_games=p_unmatched,updated_at=now(),
    status=CASE WHEN total_games=p_next THEN 'completed' ELSE 'running' END
  WHERE id=p_job AND status='running' AND resume_cursor=p_cursor
    AND p_next<=total_games AND (p_next>p_cursor OR total_games=0);
  IF NOT FOUND THEN RAISE EXCEPTION 'STEAM_JOB_CHANGED'; END IF;
  INSERT INTO public.steam_import_pages(job_id,start_at,payload) VALUES(p_job,p_cursor,p_payload);
END $$;

REVOKE ALL ON FUNCTION public.start_steam_snapshot(uuid,uuid,text,int,jsonb),
  public.save_steam_page(uuid,int,int,int,int,jsonb) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.start_steam_snapshot(uuid,uuid,text,int,jsonb),
  public.save_steam_page(uuid,int,int,int,int,jsonb) TO service_role;

CREATE FUNCTION corpus_private.reset_steam_link() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF new.steam_id IS DISTINCT FROM old.steam_id THEN
    -- resolve-steam-id provides a fresh presence in the same update as the link.
    IF new.steam_id IS NULL OR new.steam_presence_updated_at IS NOT DISTINCT FROM old.steam_presence_updated_at THEN
      new.steam_presence_updated_at := NULL;
      new.currently_playing_appid := NULL;
      new.currently_playing_name := NULL;
      new.currently_playing_since := NULL;
    END IF;
    new.steam_linked_at := CASE WHEN new.steam_id IS NOT NULL THEN clock_timestamp() END;
    new.steam_profile_public := new.steam_id IS NOT NULL;
    IF new.steam_id IS NULL THEN new.steam_name := NULL; END IF;
    UPDATE public.steam_import_jobs SET steam_id=NULL,
      status=CASE WHEN status='completed' THEN status ELSE 'failed' END,
      error_message=CASE WHEN status='completed' THEN NULL ELSE 'STEAM_CHANGED' END
      WHERE user_id=new.id AND (status IN ('pending','running') OR steam_id IS NOT NULL);
    DELETE FROM public.steam_import_pages WHERE job_id IN
      (SELECT id FROM public.steam_import_jobs WHERE user_id=new.id);
  END IF;
  RETURN new;
END $$;
CREATE TRIGGER reset_steam_link BEFORE UPDATE OF steam_id ON public.users
  FOR EACH ROW EXECUTE FUNCTION corpus_private.reset_steam_link();

-- Service-only retry queue. Never delete or update storage.objects via SQL.
REVOKE ALL ON SCHEMA corpus_private FROM public, anon, authenticated;
CREATE TABLE corpus_private.media_cleanup (
  bucket text NOT NULL CHECK (bucket IN ('user_uploads','avatars','banners')),
  path text NOT NULL,
  owner_id uuid NOT NULL,
  retry_at timestamptz NOT NULL,
  PRIMARY KEY(bucket,path)
);
CREATE INDEX media_cleanup_due ON corpus_private.media_cleanup(retry_at);

CREATE FUNCTION corpus_private.referenced(bucket text,path text)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH target AS (SELECT '/storage/v1/object/public/' || bucket || '/' || path AS suffix)
  SELECT EXISTS (
    SELECT FROM public.reviews r, target WHERE EXISTS (
      SELECT FROM unnest(r.image_urls) u WHERE right(split_part(u,'?',1),length(suffix))=suffix)
    UNION ALL SELECT FROM public.review_comments c, target
      WHERE right(split_part(c.image_url,'?',1),length(suffix))=suffix
    UNION ALL SELECT FROM public.users u, target
      WHERE right(split_part(u.avatar_url,'?',1),length(suffix))=suffix
         OR right(split_part(u.banner_url,'?',1),length(suffix))=suffix
  )
$$;

CREATE FUNCTION corpus_private.track(who uuid,b text,p text)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF split_part(p,'/',1)=who::text AND p ~ '^[0-9a-f-]+/[A-Za-z0-9_.-]+$'
     AND split_part(p,'/',2) NOT IN ('.','..') THEN
    INSERT INTO corpus_private.media_cleanup(bucket,path,owner_id,retry_at)
      VALUES (b,p,who,now()+interval '24 hours')
      ON CONFLICT(bucket,path) DO UPDATE SET retry_at=excluded.retry_at;
  END IF;
END $$;

CREATE FUNCTION public.track_library_media(p_owner uuid,p_bucket text,p_paths text[],p_upload boolean)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  p text;
  unused text[] := '{}';
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR cardinality(p_paths)>50 OR
     p_bucket NOT IN ('user_uploads','avatars','banners') THEN RAISE EXCEPTION 'Archivos no válidos'; END IF;
  FOREACH p IN ARRAY p_paths LOOP
    IF split_part(p,'/',1)<>p_owner::text OR p !~ '^[0-9a-f-]+/[A-Za-z0-9_.-]+$'
       OR split_part(p,'/',2) IN ('.','..') THEN CONTINUE; END IF;
    PERFORM corpus_private.track(p_owner,p_bucket,p);
    IF NOT p_upload AND NOT corpus_private.referenced(p_bucket,p) THEN
      unused := array_append(unused,p);
    END IF;
  END LOOP;
  RETURN unused;
END $$;
REVOKE ALL ON FUNCTION public.track_library_media(uuid,text,text[],boolean) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.track_library_media(uuid,text,text[],boolean) TO authenticated;

-- Includes cascades, even replies owned by a different account.
CREATE FUNCTION corpus_private.track_detached() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE u text;
BEGIN
  IF TG_TABLE_NAME='users' THEN
    IF old.avatar_url IS DISTINCT FROM new.avatar_url THEN
      PERFORM corpus_private.track(old.id,'avatars',split_part(split_part(old.avatar_url,'/object/public/avatars/',2),'?',1));
    END IF;
    IF old.banner_url IS DISTINCT FROM new.banner_url THEN
      PERFORM corpus_private.track(old.id,'banners',split_part(split_part(old.banner_url,'/object/public/banners/',2),'?',1));
    END IF;
  ELSIF TG_TABLE_NAME='reviews' THEN
    FOREACH u IN ARRAY coalesce(old.image_urls,'{}') LOOP
      IF NOT (u=ANY(coalesce(new.image_urls,'{}'))) THEN
        PERFORM corpus_private.track(old.user_id,'user_uploads',split_part(split_part(u,'/object/public/user_uploads/',2),'?',1));
      END IF;
    END LOOP;
  ELSE
    PERFORM corpus_private.track(old.user_id,'user_uploads',split_part(split_part(old.image_url,'/object/public/user_uploads/',2),'?',1));
  END IF;
  RETURN old;
END $$;
CREATE TRIGGER track_review_media AFTER DELETE OR UPDATE OF image_urls ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION corpus_private.track_detached();
CREATE TRIGGER track_comment_media AFTER DELETE OR UPDATE OF image_url ON public.review_comments
  FOR EACH ROW EXECUTE FUNCTION corpus_private.track_detached();
CREATE TRIGGER track_profile_media AFTER DELETE OR UPDATE OF avatar_url,banner_url ON public.users
  FOR EACH ROW EXECUTE FUNCTION corpus_private.track_detached();

-- A worker leases a bounded set. Success is confirmed by object absence on
-- the next sweep. Failed removals and lost HTTP responses are safe to retry.
CREATE FUNCTION public.claim_unused_media()
RETURNS TABLE(bucket text,path text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE job corpus_private.media_cleanup;
BEGIN
  FOR job IN SELECT * FROM corpus_private.media_cleanup WHERE retry_at<=now()
      ORDER BY retry_at LIMIT 25 FOR UPDATE SKIP LOCKED LOOP
    IF NOT EXISTS (SELECT FROM storage.objects o WHERE o.bucket_id=job.bucket AND o.name=job.path
          AND coalesce(o.owner_id,o.owner::text)=job.owner_id::text)
       OR corpus_private.referenced(job.bucket,job.path) THEN
      DELETE FROM corpus_private.media_cleanup m WHERE m.bucket=job.bucket AND m.path=job.path;
    ELSE
      UPDATE corpus_private.media_cleanup m SET retry_at=now()+interval '1 hour'
        WHERE m.bucket=job.bucket AND m.path=job.path;
      bucket := job.bucket;
      path := job.path;
      RETURN NEXT;
    END IF;
  END LOOP;
  DELETE FROM public.steam_import_pages WHERE created_at<now()-interval '24 hours';
  UPDATE public.steam_import_jobs SET status='failed',error_message='EXPIRED'
    WHERE status='running' AND created_at<now()-interval '24 hours';
END $$;
REVOKE ALL ON FUNCTION public.claim_unused_media() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_unused_media() TO service_role;

CREATE FUNCTION public.merge_active_bundles(p_rows jsonb) RETURNS TABLE(title text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows)=0 THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('corpus.bundles',0));
  UPDATE public.active_bundles b SET title=r.title,store_name=r.store_name,url=r.url,
      end_date=coalesce(r.end_date,b.end_date),tiers=r.tiers,updated_at=now()
    FROM jsonb_populate_recordset(NULL::public.active_bundles,p_rows) r WHERE b.id=r.id;
  RETURN QUERY INSERT INTO public.active_bundles AS b(id,title,store_name,url,end_date,tiers)
    SELECT r.id,r.title,r.store_name,r.url,r.end_date,r.tiers
      FROM jsonb_populate_recordset(NULL::public.active_bundles,p_rows) r
    ON CONFLICT(id) DO NOTHING RETURNING b.title;
  DELETE FROM public.active_bundles WHERE end_date<now()-interval '24 hours';
END $$;
REVOKE ALL ON FUNCTION public.merge_active_bundles(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.merge_active_bundles(jsonb) TO service_role;

-- Retry a missed revocation without persisting the old device token on logout.
CREATE FUNCTION public.retire_push_token(p_owner uuid,p_digest text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner THEN RAISE EXCEPTION 'Cuenta incorrecta'; END IF;
  DELETE FROM public.push_tokens WHERE user_id=p_owner
    AND encode(sha256(convert_to(token,'UTF8')),'hex')=p_digest;
  IF EXISTS (SELECT FROM public.push_tokens WHERE user_id=p_owner
    AND encode(sha256(convert_to(token,'UTF8')),'hex')=p_digest) THEN
    RAISE EXCEPTION 'No se pudo retirar el dispositivo';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.retire_push_token(uuid,text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.retire_push_token(uuid,text) TO authenticated;
