-- Orden personalizado de ediciones en la estantería virtual.
ALTER TABLE public.user_game_platforms
  ADD COLUMN IF NOT EXISTS sort_order integer;

CREATE INDEX IF NOT EXISTS idx_user_game_platforms_user_order
  ON public.user_game_platforms (user_id, sort_order, created_at DESC);

CREATE OR REPLACE FUNCTION public.reorder_shelf(p_owner uuid, p_order jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  affected int;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR (SELECT auth.uid()) IS DISTINCT FROM p_owner OR
     jsonb_typeof(p_order) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Orden de estantería no válido';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_owner::text, 5));
  IF (SELECT count(*) FROM public.user_game_platforms WHERE user_id = p_owner) <> jsonb_array_length(p_order) THEN
    RAISE EXCEPTION 'La estantería ha cambiado';
  END IF;
  IF (SELECT count(DISTINCT ((item->>'game_id')::int, item->>'platform_name'))
      FROM jsonb_array_elements(p_order) AS t(item)
      WHERE item ? 'game_id' AND item ? 'platform_name') <> jsonb_array_length(p_order) THEN
    RAISE EXCEPTION 'Orden de estantería no válido';
  END IF;
  UPDATE public.user_game_platforms AS u
    SET sort_order = t.position - 1
    FROM jsonb_array_elements(p_order) WITH ORDINALITY AS t(item, position)
    WHERE u.user_id = p_owner
      AND u.game_id = (t.item->>'game_id')::int
      AND u.platform_name = (t.item->>'platform_name');
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> jsonb_array_length(p_order) THEN
    RAISE EXCEPTION 'La estantería ha cambiado';
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.reorder_shelf(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reorder_shelf(uuid, jsonb) TO authenticated;
