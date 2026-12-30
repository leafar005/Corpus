-- PostgreSQL efímero. Esquemas simulados sin conexión de red.
BEGIN;
CREATE SCHEMA cron;
CREATE SCHEMA net;
CREATE SCHEMA vault;
CREATE TABLE cron.job (jobid bigint GENERATED ALWAYS AS IDENTITY, jobname text, schedule text, command text);
CREATE FUNCTION cron.unschedule(bigint) RETURNS boolean LANGUAGE sql AS $$
  DELETE FROM cron.job WHERE jobid=$1 RETURNING true;
$$;
CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE sql AS $$
  INSERT INTO cron.job(jobname,schedule,command) VALUES ($1,$2,$3) RETURNING jobid;
$$;
CREATE TABLE vault.decrypted_secrets(name text, decrypted_secret text);
CREATE TABLE net.requests(url text, headers jsonb, body jsonb);
CREATE FUNCTION net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int)
RETURNS bigint LANGUAGE sql AS $$
  INSERT INTO net.requests VALUES ($1,$2,$3) RETURNING 1::bigint;
$$;
DO $$
DECLARE
  test_event uuid := gen_random_uuid();
BEGIN
  FOR i IN 1..12 LOOP
    IF NOT public.reserve_provider('metacritic', test_event) THEN RAISE EXCEPTION 'Cuota prematura'; END IF;
  END LOOP;
  IF public.reserve_provider('metacritic', test_event) OR NOT public.reserve_provider('duracionde', test_event)
    THEN RAISE EXCEPTION 'Presupuestos por usuario y proveedor'; END IF;
  PERFORM public.reserve_provider('duracionde', test_event, 120);
  IF public.reserve_provider('duracionde', gen_random_uuid()) THEN RAISE EXCEPTION 'No respetó la pausa'; END IF;
  PERFORM corpus_private.schedule_edge_jobs();
  PERFORM corpus_private.schedule_edge_jobs();
  IF (SELECT count(*) FROM cron.job)<>5 OR (SELECT count(DISTINCT jobname) FROM cron.job)<>5 THEN
    RAISE EXCEPTION 'Duplicados en cron';
  END IF;
  PERFORM corpus_private.edge_request('steam-presence-poll');
  IF EXISTS(SELECT FROM net.requests) THEN RAISE EXCEPTION 'Destino sin configurar'; END IF;
  INSERT INTO vault.decrypted_secrets VALUES
    ('project_url','https://fixture.supabase.co'),('cron_secret','synthetic-cron'),('webhook_secret','synthetic-hook');
  EXECUTE (SELECT command FROM cron.job WHERE jobname='notify-bundle-expiring-daily');
  PERFORM corpus_private.edge_request('notify-comment',test_event);
  IF NOT EXISTS(SELECT FROM net.requests WHERE url='https://fixture.supabase.co/functions/v1/notify-bundle-expiring'
      AND headers->>'x-cron-secret'='synthetic-cron')
      OR NOT EXISTS(SELECT FROM net.requests WHERE headers->>'x-webhook-secret'='synthetic-hook'
      AND body->'record'->>'id'=test_event::text) THEN RAISE EXCEPTION 'Petición sin credenciales correctas'; END IF;
  IF has_table_privilege('authenticated','public.edge_webhook_receipts','INSERT')
      OR has_function_privilege('anon','corpus_private.edge_request(text,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'Acceso de cliente a los avisos';
  END IF;
  INSERT INTO public.active_bundles(id,title,store_name,url,end_date)
    VALUES ('old','QA','QA','https://example.test',now()-interval '25 hours'),
           ('recent','QA','QA','https://example.test',now()-interval '1 hour'),
           ('unknown','QA','QA','https://example.test',NULL);
  EXECUTE (SELECT command FROM cron.job WHERE jobname='purge-expired-bundles');
  IF EXISTS(SELECT FROM public.active_bundles WHERE id='old')
     OR (SELECT count(*) FROM public.active_bundles WHERE id IN ('recent','unknown'))<>2
     OR EXISTS(SELECT FROM public.merge_active_bundles('[{"id":"recent","title":"QA","store_name":"QA","url":"https://example.test","tiers":[]}]'))
    THEN RAISE EXCEPTION 'Retención inferior a 24h o aviso duplicado'; END IF;
END $$;
ROLLBACK;
