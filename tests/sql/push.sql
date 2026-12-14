-- Ejecutar solo en una copia de pruebas de las migraciones de Corpus.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  old_token text := 'web-' || gen_random_uuid();
  new_token text := 'web-' || gen_random_uuid();
  mobile text := 'android-' || gen_random_uuid();
BEGIN
  INSERT INTO auth.users(id,email) VALUES (owner_id,owner_id||'@corpus.test'),(other_id,other_id||'@corpus.test');
  INSERT INTO public.users(id,username) VALUES (owner_id,'a'||left(owner_id::text,8)),(other_id,'b'||left(other_id::text,8)) ON CONFLICT DO NOTHING;
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub',owner_id::text,true);
  INSERT INTO public.push_tokens(user_id,token,platform) VALUES (owner_id,old_token,'web'),(owner_id,mobile,'android');
  INSERT INTO public.push_tokens(user_id,token,platform) VALUES (owner_id,old_token,'web')
    ON CONFLICT (token) DO UPDATE SET user_id=excluded.user_id, platform=excluded.platform;
  PERFORM set_config('request.jwt.claim.sub',other_id::text,true);
  IF EXISTS (SELECT FROM public.push_tokens WHERE token IN (old_token,mobile))
    THEN RAISE EXCEPTION 'Lectura de tokens de otra cuenta'; END IF;
  DELETE FROM public.push_tokens WHERE token=mobile;
  IF FOUND THEN RAISE EXCEPTION 'Baja de un dispositivo de otra cuenta'; END IF;
  BEGIN
    INSERT INTO public.push_tokens(user_id,token,platform) VALUES (other_id,old_token,'web')
      ON CONFLICT (token) DO UPDATE SET user_id=excluded.user_id;
    RAISE EXCEPTION 'Transferencia de un token ajeno';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub',owner_id::text,true);
  INSERT INTO public.push_tokens(user_id,token,platform) VALUES (owner_id,new_token,'web');
  DELETE FROM public.push_tokens WHERE user_id=owner_id AND token=old_token;
  IF (SELECT count(*) FROM public.push_tokens WHERE user_id=owner_id) <> 2
    THEN RAISE EXCEPTION 'Rotación incorrecta'; END IF;
  DELETE FROM public.push_tokens WHERE user_id=owner_id AND token=new_token;
  IF (SELECT count(*) FROM public.push_tokens WHERE user_id=owner_id) <> 1
      OR NOT EXISTS (SELECT FROM public.push_tokens WHERE user_id=owner_id AND token=mobile)
    THEN RAISE EXCEPTION 'La baja web ha afectado al móvil'; END IF;
END $$;
ROLLBACK;
