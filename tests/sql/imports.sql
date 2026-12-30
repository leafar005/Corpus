-- Prueba transaccional sobre una copia desechable del esquema.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  manual_id uuid := gen_random_uuid();
  imported_id uuid := gen_random_uuid();
  game integer := -9912222;
BEGIN
  INSERT INTO auth.users(id,email) VALUES (owner_id,owner_id||'@corpus.test'),(other_id,other_id||'@corpus.test');
  INSERT INTO public.users(id,username) VALUES (owner_id,'a'||left(owner_id::text,8)),(other_id,'b'||left(other_id::text,8)) ON CONFLICT DO NOTHING;
  INSERT INTO public.steam_import_jobs(user_id,status) VALUES (owner_id,'running'),(other_id,'running');
  INSERT INTO public.games(igdb_id,title,steam_app_id) VALUES (game,'Solo Steam',-game),(9912221,'Partida anterior',NULL)
    ON CONFLICT(igdb_id) DO NOTHING;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub',owner_id::text,true);
  IF (SELECT count(*) FROM public.steam_import_jobs WHERE user_id IN (owner_id,other_id)) <> 1
     OR NOT EXISTS (SELECT FROM public.steam_import_jobs WHERE user_id=owner_id)
    THEN RAISE EXCEPTION 'No se ha aislado el trabajo de Steam'; END IF;

  INSERT INTO public.reviews(id,user_id,game_id,status,rating,comment,created_at)
    VALUES (manual_id,owner_id,9912221,'playing',8,'Manual',now()),
           (imported_id,owner_id,game,'beaten',9,'Importada','2025-01-02T03:04:00Z');
  IF EXISTS (SELECT FROM public.reviews WHERE id IN (manual_id,imported_id) AND completion_type<>'none')
    THEN RAISE EXCEPTION 'El tipo de partida por defecto debe ser none'; END IF;
  -- Simular la sincronización de Steam desde el servidor.
  RESET ROLE;
  INSERT INTO public.user_games(user_id,game_id,steam_owned,steam_playtime_minutes,steam_last_played_at,is_steam_only,play_time_hours)
    VALUES (owner_id,game,true,555,'2025-01-02T03:04:00Z',true,9.3)
    ON CONFLICT(user_id,game_id) DO UPDATE SET steam_owned=excluded.steam_owned,
      steam_playtime_minutes=excluded.steam_playtime_minutes,steam_last_played_at=excluded.steam_last_played_at,
      is_steam_only=excluded.is_steam_only,play_time_hours=excluded.play_time_hours;
  SET LOCAL ROLE authenticated;
  IF NOT EXISTS (SELECT FROM public.user_games WHERE user_id=owner_id AND game_id=game
      AND status='beaten' AND rating=9 AND is_steam_only AND steam_playtime_minutes=555
      AND steam_last_played_at='2025-01-02T03:04:00Z' AND play_time_hours=9.3)
    THEN RAISE EXCEPTION 'Faltan datos de la partida importada'; END IF;

  DELETE FROM public.activity_feed WHERE user_id=owner_id AND review_id IN (imported_id);
  IF NOT EXISTS (SELECT FROM public.activity_feed WHERE user_id=owner_id AND review_id=manual_id)
    THEN RAISE EXCEPTION 'Falta actividad manual'; END IF;
  IF EXISTS (SELECT FROM public.activity_feed WHERE user_id=owner_id AND review_id=imported_id)
    THEN RAISE NOTICE 'El cliente debe advertir que la actividad sigue visible'; END IF;
  IF (SELECT count(*) FROM public.reviews WHERE user_id=owner_id AND game_id=game)<>1
    THEN RAISE EXCEPTION 'Fallo al comprobar la reseña previa al reintento'; END IF;
END $$;
ROLLBACK;
