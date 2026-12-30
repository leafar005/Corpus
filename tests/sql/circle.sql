BEGIN;
DO $$
DECLARE
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  r uuid;
  bucket text;
BEGIN
  INSERT INTO auth.users(id) VALUES (a),(b),(c);
  IF (SELECT xp FROM public.users WHERE id=a) IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'XP al alta'; END IF;
  INSERT INTO public.games(igdb_id,title) VALUES (9901144,'Prueba');
  INSERT INTO public.reviews(user_id,game_id,status) VALUES (a,9901144,'playing') RETURNING id INTO r;
  IF EXISTS(SELECT FROM storage.buckets WHERE id IN ('avatars','banners','user_uploads') AND public)
    THEN RAISE EXCEPTION 'Bucket público'; END IF;
  SET LOCAL ROLE anon;
  IF EXISTS(SELECT FROM public.users) OR EXISTS(SELECT FROM public.reviews)
      OR EXISTS(SELECT FROM public.user_games) THEN RAISE EXCEPTION 'Datos anónimos'; END IF;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  IF NOT EXISTS(SELECT FROM public.reviews WHERE id=r) THEN RAISE EXCEPTION 'Lectura propia'; END IF;
  BEGIN
    INSERT INTO public.friendships(requester_id,addressee_id,status) VALUES (a,b,'accepted');
    RAISE EXCEPTION 'Alta sin consentimiento';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  INSERT INTO public.friendships(requester_id,addressee_id) VALUES (a,b);
  PERFORM set_config('realtime.topic','corpus-presence:'||a,true);
  INSERT INTO realtime.messages VALUES ('presence');
  FOREACH bucket IN ARRAY ARRAY['avatars','banners','user_uploads'] LOOP
    INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES(bucket,a||'/photo.jpg',a::text);
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  IF EXISTS(SELECT FROM realtime.messages) THEN RAISE EXCEPTION 'Presencia visible en espera'; END IF;
  IF NOT EXISTS(SELECT FROM public.member_directory WHERE id=a) OR EXISTS(SELECT FROM public.users WHERE id=a)
    OR EXISTS(SELECT FROM public.reviews WHERE id=r) OR EXISTS(SELECT FROM public.user_games WHERE user_id=a)
    OR EXISTS(SELECT FROM storage.objects) OR public.ensure_review_post(r) IS NOT NULL
    THEN RAISE EXCEPTION 'Privacidad en espera'; END IF;
  BEGIN
    UPDATE public.friendships SET requester_id=c,status='accepted' WHERE requester_id=a;
    RAISE EXCEPTION 'Se cambiaron participantes';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    INSERT INTO public.friendships(requester_id,addressee_id) VALUES (b,a);
    RAISE EXCEPTION 'Solicitud cruzada';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  UPDATE public.friendships SET status='accepted' WHERE requester_id=a;
  IF NOT FOUND OR NOT EXISTS(SELECT FROM public.users WHERE id=a) OR NOT EXISTS(SELECT FROM public.reviews WHERE id=r)
    OR NOT EXISTS(SELECT FROM public.user_games WHERE user_id=a) OR (SELECT count(*) FROM storage.objects)<>3
    THEN RAISE EXCEPTION 'Lectura tras aceptar'; END IF;
  IF NOT EXISTS(SELECT FROM realtime.messages) THEN RAISE EXCEPTION 'Falta presencia de amigo'; END IF;
  BEGIN
    INSERT INTO realtime.messages VALUES ('presence');
    RAISE EXCEPTION 'Se publicó en un canal ajeno';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  UPDATE public.friendships SET status='accepted' WHERE requester_id=a;
  IF FOUND THEN RAISE EXCEPTION 'Doble transición'; END IF;
  UPDATE storage.objects SET name=b||'/photo.jpg';
  IF FOUND THEN RAISE EXCEPTION 'Cambio de ruta ajena'; END IF;
  DELETE FROM storage.objects;
  IF FOUND THEN RAISE EXCEPTION 'Borrado ajeno'; END IF;
  FOREACH bucket IN ARRAY ARRAY['avatars','banners','user_uploads'] LOOP
    BEGIN
      INSERT INTO storage.objects(bucket_id,name,owner_id) VALUES(bucket,a||'/bad.jpg',b::text);
      RAISE EXCEPTION 'Subida ajena';
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
  PERFORM set_config('request.jwt.claim.sub',c::text,true);
  IF EXISTS(SELECT FROM public.v_friend_pairs) OR EXISTS(SELECT FROM public.friendships)
    THEN RAISE EXCEPTION 'Grafo visible a terceros'; END IF;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  DELETE FROM public.friendships WHERE requester_id=a;
  IF EXISTS(SELECT FROM realtime.messages) THEN RAISE EXCEPTION 'Presencia tras romper amistad'; END IF;
  IF EXISTS(SELECT FROM public.users WHERE id=a) OR EXISTS(SELECT FROM storage.objects)
    OR EXISTS(SELECT FROM public.reviews WHERE id=r) OR EXISTS(SELECT FROM public.feed_posts WHERE user_id=a)
    OR public.current_post_for_review(r) IS NOT NULL THEN RAISE EXCEPTION 'Lectura tras romper vínculo'; END IF;
  RESET ROLE;
  DELETE FROM public.reviews WHERE id=r;
  IF (SELECT xp FROM public.users WHERE id=a) IS DISTINCT FROM 50 THEN RAISE EXCEPTION 'XP final'; END IF;
END $$;
ROLLBACK;
