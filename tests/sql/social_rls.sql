-- Ejecutar solo en una base desechable tras aplicar el esquema de Corpus.
BEGIN;
DO $$
DECLARE
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  p uuid;
  activity uuid;
  comment_a uuid;
  request_id uuid;
BEGIN
  INSERT INTO auth.users(id,email) VALUES (a,a||'@corpus.test'),(b,b||'@corpus.test');
  INSERT INTO public.users(id,username) VALUES (a,'a'||left(a::text,8)),(b,'b'||left(b::text,8)) ON CONFLICT DO NOTHING;
  INSERT INTO public.games(igdb_id,title) VALUES (9901111,'Fase 5');
  INSERT INTO public.reviews(user_id,game_id,status) VALUES (a,9901111,'playing');
  SELECT post_id,id INTO STRICT p,activity FROM public.activity_feed
    WHERE user_id=a AND action_type='status_change';
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  INSERT INTO public.notification_preferences(user_id,new_bundle) VALUES (a,false)
    ON CONFLICT (user_id) DO UPDATE SET new_bundle=false;
  INSERT INTO public.friendships(requester_id,addressee_id,status) VALUES(a,b,'pending');
  UPDATE public.friendships SET status='accepted' WHERE requester_id=a AND addressee_id=b;
  IF FOUND THEN RAISE EXCEPTION 'El solicitante pudo aceptar'; END IF;
  INSERT INTO public.review_comments(user_id,post_id,content) VALUES(a,p,'Autor') RETURNING id INTO comment_a;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  UPDATE public.users SET last_activity_read_at=now()-interval '1 day' WHERE id=b;
  IF EXISTS(SELECT FROM public.activity_feed WHERE id=activity) THEN RAISE EXCEPTION 'Actividad privada visible'; END IF;
  UPDATE public.notification_preferences SET new_bundle=true WHERE user_id=a;
  IF FOUND THEN RAISE EXCEPTION 'Cambio de preferencias ajenas'; END IF;
  SELECT id INTO STRICT request_id FROM public.notifications WHERE recipient_id=b AND actor_id=a AND type='friend_request';
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  IF EXISTS(SELECT FROM public.notifications WHERE id=request_id) THEN RAISE EXCEPTION 'Aviso ajeno visible'; END IF;
  PERFORM public.mark_notification_read(request_id);
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  IF NOT EXISTS(SELECT FROM public.notifications WHERE id=request_id AND read_at IS NULL) THEN RAISE EXCEPTION 'Aviso ajeno modificado'; END IF;
  PERFORM public.mark_notification_read(request_id);
  IF NOT EXISTS(SELECT FROM public.notifications WHERE id=request_id AND read_at IS NOT NULL) THEN RAISE EXCEPTION 'Lectura fallida'; END IF;
  UPDATE public.friendships SET status='accepted' WHERE requester_id=a AND addressee_id=b;
  IF NOT FOUND THEN RAISE EXCEPTION 'El destinatario no pudo aceptar'; END IF;
  IF (SELECT unread_count FROM public.get_unread_activity_summary()) <> 1 THEN RAISE EXCEPTION 'Contador de actividad erróneo'; END IF;
  PERFORM public.mark_activity_read();
  IF (SELECT unread_count FROM public.get_unread_activity_summary()) <> 0 THEN RAISE EXCEPTION 'Actividad sin marcar'; END IF;
  INSERT INTO public.story_views(user_id,activity_id) VALUES(b,activity) ON CONFLICT DO NOTHING;
  INSERT INTO public.review_likes(user_id,post_id) VALUES(b,p) ON CONFLICT DO NOTHING;
  INSERT INTO public.review_comments(user_id,post_id,parent_comment_id,content) VALUES(b,p,comment_a,'Respuesta');
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  IF NOT EXISTS(SELECT FROM public.notifications WHERE recipient_id=a AND type='reply' AND post_id=p AND comment_id IS NOT NULL)
    THEN RAISE EXCEPTION 'Falta aviso de respuesta'; END IF;
  IF NOT EXISTS(SELECT FROM public.notifications WHERE recipient_id=a AND type='like' AND post_id=p)
    THEN RAISE EXCEPTION 'Falta aviso de Me gusta'; END IF;
  PERFORM public.mark_all_notifications_read();
  IF public.get_unread_notifications_count() <> 0 THEN RAISE EXCEPTION 'Lectura global fallida'; END IF;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  DELETE FROM public.review_comments WHERE id=comment_a;
  IF FOUND THEN RAISE EXCEPTION 'Borrado ajeno'; END IF;
  BEGIN
    INSERT INTO public.review_comments(user_id,post_id,content) VALUES(a,p,'Suplantado');
    RAISE EXCEPTION 'Suplantación de autor';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub','',true);
  SET LOCAL ROLE anon;
  IF EXISTS(SELECT FROM public.notifications WHERE recipient_id IN(a,b)) OR EXISTS(SELECT FROM public.story_views WHERE user_id=b)
    THEN RAISE EXCEPTION 'Lectura privada anónima'; END IF;
  BEGIN
    INSERT INTO public.review_likes(user_id,post_id) VALUES(a,p);
    RAISE EXCEPTION 'Like anónimo';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.mark_all_notifications_read();
    RAISE EXCEPTION 'RPC privada accesible';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
ROLLBACK;
