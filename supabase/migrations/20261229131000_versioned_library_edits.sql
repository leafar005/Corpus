-- Desplegar junto al cliente que usa edit_library_review. Los clientes anteriores
-- deben actualizarse antes de volver a guardar o borrar partidas.
CREATE FUNCTION public.edit_library_review(
  p_owner uuid, p_game integer, p_id uuid, p_version timestamptz, p_changes jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  item public.reviews;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR
     p_game IS NULL OR p_id IS NULL OR p_version IS NULL OR
     jsonb_typeof(p_changes) IS DISTINCT FROM 'object' OR
     p_changes - ARRAY['status','rating','rating_gameplay','rating_narrative','rating_soundtrack',
       'rating_visuals','comment','platform','completion_type','play_time_hours','is_replay',
       'replay_number','played_from','played_until','progress_percent','image_urls',
       'partner_ids','created_at'] <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Edición no válida';
  END IF;

  -- Mismo orden de bloqueo que import_library_batch y remove_library_reviews.
  PERFORM pg_advisory_xact_lock(hashtext(p_owner::text),p_game);
  SELECT * INTO item FROM public.reviews
    WHERE id=p_id AND user_id=p_owner AND game_id=p_game AND updated_at=p_version FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_changes='{}'::jsonb THEN RETURN true; END IF;

  -- jsonb_populate_record conserva los campos omitidos, incluidos los históricos.
  item := jsonb_populate_record(item,p_changes);
  UPDATE public.reviews SET
    status=item.status, rating=item.rating, rating_gameplay=item.rating_gameplay,
    rating_narrative=item.rating_narrative, rating_soundtrack=item.rating_soundtrack,
    rating_visuals=item.rating_visuals, comment=item.comment, platform=item.platform,
    completion_type=item.completion_type, play_time_hours=item.play_time_hours,
    is_replay=item.is_replay, replay_number=item.replay_number, played_from=item.played_from,
    played_until=item.played_until, progress_percent=item.progress_percent,
    image_urls=item.image_urls, partner_ids=item.partner_ids, created_at=item.created_at
    WHERE id=p_id AND user_id=p_owner AND game_id=p_game AND updated_at=p_version;
  RETURN FOUND;
END $$;

-- El borrado ya comprueba propietario, juego, identificadores y versiones bajo
-- el bloqueo. Solo los dos RPC pueden mutar partidas existentes desde la API.
ALTER FUNCTION public.remove_library_reviews(uuid,int,jsonb,boolean) SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.edit_library_review(uuid,int,uuid,timestamptz,jsonb),
  public.remove_library_reviews(uuid,int,jsonb,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.edit_library_review(uuid,int,uuid,timestamptz,jsonb),
  public.remove_library_reviews(uuid,int,jsonb,boolean) TO authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.reviews FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_games FROM PUBLIC, anon, authenticated;

-- Los valores iniciales de descripciones y notas viajan en el cuerpo de la
-- petición. Una actualización concurrente de otro campo no causa conflicto.
CREATE FUNCTION public.edit_library_group(
  p_owner uuid, p_group uuid, p_item uuid, p_before jsonb, p_changes jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_owner OR
     jsonb_typeof(p_before) IS DISTINCT FROM 'object' OR
     jsonb_typeof(p_changes) IS DISTINCT FROM 'object' OR
     p_changes='{}'::jsonb OR NOT (p_before ?& ARRAY(SELECT jsonb_object_keys(p_changes))) THEN
    RAISE EXCEPTION 'Edición no válida';
  END IF;
  IF p_item IS NULL THEN
    IF p_changes - ARRAY['name','description','cover_game_id','is_ranked'] <> '{}'::jsonb THEN
      RAISE EXCEPTION 'Campo no editable';
    END IF;
    UPDATE public.game_groups AS g SET
      name=CASE WHEN p_changes ? 'name' THEN p_changes->>'name' ELSE g.name END,
      description=CASE WHEN p_changes ? 'description' THEN p_changes->>'description' ELSE g.description END,
      cover_game_id=CASE WHEN p_changes ? 'cover_game_id' THEN (p_changes->>'cover_game_id')::int ELSE g.cover_game_id END,
      is_ranked=CASE WHEN p_changes ? 'is_ranked' THEN (p_changes->>'is_ranked')::boolean ELSE g.is_ranked END
      WHERE g.id=p_group AND g.user_id=p_owner AND to_jsonb(g) @> p_before;
  ELSE
    IF p_changes - 'note' <> '{}'::jsonb THEN RAISE EXCEPTION 'Campo no editable'; END IF;
    UPDATE public.game_group_items AS i SET note=p_changes->>'note'
      WHERE i.group_id=p_group AND i.id=p_item AND to_jsonb(i) @> p_before
        AND EXISTS (SELECT FROM public.game_groups WHERE id=p_group AND user_id=p_owner);
  END IF;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.edit_library_group(uuid,uuid,uuid,jsonb,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.edit_library_group(uuid,uuid,uuid,jsonb,jsonb) TO authenticated;
