-- Contratos de convivencia, sin acceder a perfiles existentes.
BEGIN;
DO $$
DECLARE
  me uuid := gen_random_uuid();
  other_user uuid := gen_random_uuid();
  review uuid := gen_random_uuid();
  collection uuid := gen_random_uuid();
  member uuid := gen_random_uuid();
  game integer := 9912223;
  stamp timestamptz;
  snapshot jsonb;
BEGIN
  INSERT INTO auth.users(id) VALUES (me),(other_user);
  INSERT INTO public.games(igdb_id,title) VALUES (game,'Versión');
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub',me::text,true);
  INSERT INTO public.reviews(id,user_id,game_id,status,comment,rating,play_time_hours,platform)
    VALUES (review,me,game,'wishlist','Antes',6,3,'PC') RETURNING updated_at INTO stamp;
  snapshot := jsonb_build_array(jsonb_build_object('id',review,'updated_at',stamp));
  IF NOT public.edit_library_review(me,game,review,stamp,'{"created_at":"2025-03-02","comment":"Web"}')
     THEN RAISE EXCEPTION 'No se pudo editar'; END IF;
  IF public.edit_library_review(me,game,review,stamp,'{"comment":"Antes"}')
     THEN RAISE EXCEPTION 'Se admitió una versión antigua'; END IF;
  BEGIN
    UPDATE public.reviews SET comment='Antes' WHERE id=review;
    RAISE EXCEPTION 'Se admitió edición directa';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.reviews WHERE id=review;
    RAISE EXCEPTION 'Se admitió borrado directo';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    DELETE FROM public.user_games WHERE game_id=game;
    RAISE EXCEPTION 'Se admitió retirada directa';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.remove_library_reviews(me,game,snapshot,false);
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Se admitió borrado antiguo';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  SELECT updated_at INTO STRICT stamp FROM public.reviews
    WHERE id=review AND comment='Web' AND platform='PC' AND rating=6 AND play_time_hours=3;
  BEGIN
    PERFORM public.edit_library_review(me,game,review,stamp,jsonb_build_object('user_id',other_user));
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Se admitió cambio de propietario';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub',other_user::text,true);
  IF public.edit_library_review(other_user,game,review,stamp,'{"comment":"Ajena"}')
     THEN RAISE EXCEPTION 'Se admitió edición ajena'; END IF;
  BEGIN
    PERFORM public.edit_library_review(me,game,review,stamp,'{"comment":"Ajena"}');
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='Se admitió suplantación';
  EXCEPTION WHEN raise_exception THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub',me::text,true);
  INSERT INTO public.game_groups(id,user_id,name,description) VALUES (collection,me,'Grupo',NULL);
  INSERT INTO public.game_group_items(id,group_id,game_id,sort_order) VALUES (member,collection,game,0);
  IF NOT public.edit_library_group(me,collection,NULL,'{"name":"Grupo"}','{"name":"Nuevo"}')
    THEN RAISE EXCEPTION 'Fallo en cambio de nombre'; END IF;
  IF NOT public.edit_library_group(me,collection,NULL,'{"description":null}','{"description":"Descripción"}')
    THEN RAISE EXCEPTION 'Falso conflicto en campo independiente'; END IF;
  IF public.edit_library_group(me,collection,NULL,'{"name":"Grupo"}','{"name":"Viejo"}')
    THEN RAISE EXCEPTION 'Se admitió nombre obsoleto'; END IF;
  IF NOT public.edit_library_group(me,collection,member,'{"note":null}','{"note":"Nota"}')
    THEN RAISE EXCEPTION 'Fallo al guardar nota'; END IF;
  IF public.edit_library_group(me,collection,member,'{"note":null}','{"note":"Antigua"}')
    THEN RAISE EXCEPTION 'Se admitió nota obsoleta'; END IF;
  IF NOT EXISTS (SELECT FROM public.game_groups WHERE id=collection AND name='Nuevo' AND description='Descripción')
    THEN RAISE EXCEPTION 'Cambios independientes perdidos'; END IF;
END $$;
ROLLBACK;
