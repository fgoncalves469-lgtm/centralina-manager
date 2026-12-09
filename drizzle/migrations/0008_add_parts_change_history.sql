CREATE TABLE public.part_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_id uuid,
  part_name text NOT NULL,
  action text NOT NULL,
  actor_id uuid DEFAULT auth.uid(),
  actor_email text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.part_history TO authenticated;
GRANT ALL ON public.part_history TO service_role;

ALTER TABLE public.part_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin read part history"
ON public.part_history FOR SELECT TO authenticated
USING (public.is_editor(auth.uid()));

CREATE INDEX part_history_part_created_idx ON public.part_history (part_id, created_at DESC);
CREATE INDEX part_history_created_idx ON public.part_history (created_at DESC);

CREATE OR REPLACE FUNCTION public.audit_part_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  field text;
  changes jsonb := '{}'::jsonb;
  old_row jsonb;
  new_row jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.part_history (part_id, part_name, action, actor_id, actor_email, details)
    VALUES (NEW.id, NEW.name, 'created', auth.uid(), auth.jwt() ->> 'email', jsonb_build_object('quantity', NEW.quantity));
    RETURN NEW;
  END IF;

  old_row := to_jsonb(OLD);
  new_row := to_jsonb(NEW);
  FOREACH field IN ARRAY ARRAY['name', 'model', 'category', 'location', 'notes'] LOOP
    IF new_row -> field IS DISTINCT FROM old_row -> field THEN
      changes := changes || jsonb_build_object(field, jsonb_build_object('from', old_row -> field, 'to', new_row -> field));
    END IF;
  END LOOP;

  IF changes <> '{}'::jsonb THEN
    INSERT INTO public.part_history (part_id, part_name, action, actor_id, actor_email, details)
    VALUES (NEW.id, NEW.name, 'updated', auth.uid(), auth.jwt() ->> 'email', jsonb_build_object('changes', changes));
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.audit_part_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.part_history (part_id, part_name, action, actor_id, actor_email, details, created_at)
  VALUES (
    NEW.part_id,
    NEW.part_name,
    NEW.type,
    auth.uid(),
    COALESCE(auth.jwt() ->> 'email', NEW.user_email),
    jsonb_build_object('quantity', NEW.quantity, 'stock_after', NEW.stock_after, 'note', NEW.note),
    NEW.created_at
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_part_insert
AFTER INSERT ON public.parts
FOR EACH ROW EXECUTE FUNCTION public.audit_part_change();

CREATE TRIGGER audit_part_update
AFTER UPDATE OF name, model, category, location, notes ON public.parts
FOR EACH ROW EXECUTE FUNCTION public.audit_part_change();

CREATE TRIGGER audit_part_movement
AFTER INSERT ON public.part_movements
FOR EACH ROW EXECUTE FUNCTION public.audit_part_movement();

INSERT INTO public.part_history (part_id, part_name, action, actor_id, actor_email, details, created_at)
SELECT
  part_id,
  part_name,
  type,
  NULL,
  user_email,
  jsonb_build_object('quantity', quantity, 'stock_after', stock_after, 'note', note),
  created_at
FROM public.part_movements;