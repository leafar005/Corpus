-- Solo la función de baja, tras reautenticar, puede pedir un lote de objetos.
-- La API de Storage se encarga de los bytes. Repetir desde el principio es seguro.
CREATE FUNCTION public.account_media_batch(p_owner uuid,p_session uuid)
RETURNS TABLE(bucket text,path text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_owner
    AND s.created_at >= now()-interval '5 minutes') THEN
    RAISE EXCEPTION 'Se necesita una sesión reciente' USING ERRCODE='42501';
  END IF;
  -- No borrar un objeto ajeno por coincidir su nombre con la carpeta de la cuenta.
  -- Tampoco confirmar una baja si queda un archivo huérfano sin atribución fiable.
  IF EXISTS (SELECT FROM storage.objects o
    WHERE o.bucket_id IN ('avatars','banners','user_uploads')
      AND split_part(o.name,'/',1)=p_owner::text
      AND coalesce(o.owner_id,o.owner::text) IS DISTINCT FROM p_owner::text) THEN
    RAISE EXCEPTION 'Revisar la propiedad de las imágenes antes de la baja';
  END IF;
  IF EXISTS (SELECT FROM storage.objects o
    WHERE coalesce(o.owner_id,o.owner::text)=p_owner::text
      AND (o.bucket_id NOT IN ('avatars','banners','user_uploads')
        OR o.name IS NULL OR o.name ~ '(^|/)\.\.?(/|$)' OR position(chr(92) IN o.name)>0)) THEN
    RAISE EXCEPTION 'Revisar objetos heredados antes de eliminar la cuenta';
  END IF;
  RETURN QUERY SELECT o.bucket_id,o.name FROM storage.objects o
    WHERE coalesce(o.owner_id,o.owner::text)=p_owner::text
      AND o.bucket_id IN ('avatars','banners','user_uploads')
    ORDER BY o.bucket_id,o.name LIMIT 100;
END $$;
REVOKE ALL ON FUNCTION public.account_media_batch(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.account_media_batch(uuid,uuid) TO service_role;

-- Las claves externas ya eliminan en cascada el perfil y las publicaciones.
-- Las referencias sin clave externa se retiran dentro de la misma transacción.
CREATE FUNCTION corpus_private.erase_account_links() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  DELETE FROM public.client_error_log WHERE user_id=OLD.id;
  DELETE FROM public.notifications WHERE actor_id=OLD.id;
  UPDATE public.reviews SET partner_ids=array_remove(partner_ids,OLD.id)
    WHERE user_id<>OLD.id AND OLD.id=ANY(partner_ids);
  UPDATE public.user_games SET partner_ids=array_remove(partner_ids,OLD.id)
    WHERE user_id<>OLD.id AND OLD.id=ANY(partner_ids);
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION corpus_private.erase_account_links() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER corpus_erase_account_links BEFORE DELETE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION corpus_private.erase_account_links();
