-- Solo para el esquema de prueba, sin Auth ni archivos reales.
BEGIN;
DO $$
DECLARE
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); sid uuid:=gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id) VALUES(a),(b);
  INSERT INTO auth.sessions(id,user_id) VALUES(sid,a);
  INSERT INTO public.games(igdb_id,title) VALUES(9901244,'Prueba');
  INSERT INTO public.friendships(requester_id,addressee_id,status) VALUES(a,b,'accepted');
  INSERT INTO public.reviews(user_id,game_id,status,partner_ids)
    VALUES(a,9901244,'playing',ARRAY[b]),(b,9901244,'playing',ARRAY[a]);
  INSERT INTO storage.objects(bucket_id,name,owner_id)
    VALUES('avatars',a||'/a.jpg',a::text),('banners',b||'/b.jpg',b::text);
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  BEGIN
    PERFORM public.account_media_batch(a,sid);
    RAISE EXCEPTION 'Lote accesible al cliente';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  SET LOCAL ROLE service_role;
  BEGIN
    PERFORM public.account_media_batch(b,sid);
    RAISE EXCEPTION 'Sesión incorrecta';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF (SELECT path FROM public.account_media_batch(a,sid)) IS DISTINCT FROM a||'/a.jpg'
    THEN RAISE EXCEPTION 'Lote incorrecto'; END IF;
  RESET ROLE;
  INSERT INTO storage.objects(bucket_id,name) VALUES ('avatars',a||'/legacy.jpg');
  BEGIN
    PERFORM public.account_media_batch(a,sid);
    RAISE EXCEPTION 'Se omitió un objeto sin propietario' USING ERRCODE='P0004';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  DELETE FROM storage.objects WHERE name=a||'/legacy.jpg';
  UPDATE auth.sessions SET created_at=now()-interval '1 hour';
  BEGIN
    PERFORM public.account_media_batch(a,sid);
    RAISE EXCEPTION 'Sesión antigua';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  -- Simular la respuesta exitosa de la API de Storage en su tabla ficticia.
  DELETE FROM storage.objects WHERE owner_id=a::text;
  DELETE FROM auth.users WHERE id=a;
  IF EXISTS(SELECT FROM public.users WHERE id=a) OR EXISTS(SELECT FROM public.friendships)
    OR EXISTS(SELECT FROM public.reviews WHERE user_id=a OR a=ANY(partner_ids))
    OR EXISTS(SELECT FROM public.user_games WHERE user_id=a OR a=ANY(partner_ids))
    OR NOT EXISTS(SELECT FROM public.reviews WHERE user_id=b)
    OR NOT EXISTS(SELECT FROM storage.objects WHERE owner_id=b::text)
    THEN RAISE EXCEPTION 'Baja incompleta o afectación a terceros'; END IF;
  SET LOCAL ROLE authenticated;
  IF EXISTS(SELECT FROM public.member_directory) THEN RAISE EXCEPTION 'Directorio tras la baja'; END IF;
  BEGIN
    INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES('avatars',a||'/after.jpg',a::text);
    RAISE EXCEPTION 'Subida tras la baja';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
