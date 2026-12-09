ALTER TABLE public.job_history ADD COLUMN actor_email text DEFAULT (auth.jwt() ->> 'email');
ALTER TABLE public.file_history ADD COLUMN actor_email text DEFAULT (auth.jwt() ->> 'email');

UPDATE public.job_history h
SET actor_email = p.email
FROM public.profiles p
WHERE p.id = h.actor_id AND h.actor_email IS NULL;

UPDATE public.file_history h
SET actor_email = p.email
FROM public.profiles p
WHERE p.id = h.actor_id AND h.actor_email IS NULL;

CREATE TABLE public.app_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area text NOT NULL,
  entity_id uuid,
  entity_name text NOT NULL,
  action text NOT NULL,
  actor_id uuid DEFAULT auth.uid(),
  actor_email text DEFAULT (auth.jwt() ->> 'email'),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.app_history TO authenticated;
GRANT ALL ON public.app_history TO service_role;

ALTER TABLE public.app_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin read application history"
ON public.app_history FOR SELECT TO authenticated
USING (public.is_editor(auth.uid()));

CREATE INDEX app_history_created_idx ON public.app_history (created_at DESC);
CREATE INDEX app_history_area_created_idx ON public.app_history (area, created_at DESC);

CREATE OR REPLACE FUNCTION public.audit_app_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_row jsonb;
  new_row jsonb;
  row_data jsonb;
  history_area text;
  history_entity_id uuid;
  history_entity_name text;
  related_name text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    old_row := to_jsonb(OLD);
    row_data := old_row;
  ELSIF TG_OP = 'INSERT' THEN
    new_row := to_jsonb(NEW);
    row_data := new_row;
  ELSE
    old_row := to_jsonb(OLD);
    new_row := to_jsonb(NEW);
    row_data := new_row;
  END IF;

  history_area := CASE TG_TABLE_NAME
    WHEN 'jobs' THEN 'Jobs'
    WHEN 'job_assignees' THEN 'Jobs'
    WHEN 'cars' THEN 'My Garage'
    WHEN 'job_files' THEN 'Files'
    WHEN 'file_logs' THEN 'Files'
    WHEN 'test_sessions' THEN 'Files'
    WHEN 'vehicles' THEN 'ECU Database'
    WHEN 'user_roles' THEN 'Users'
    ELSE TG_TABLE_NAME
  END;

  history_entity_id := COALESCE(row_data ->> 'id', row_data ->> 'job_id', row_data ->> 'file_id')::uuid;

  IF TG_TABLE_NAME IN ('jobs', 'cars') THEN
    history_entity_name := NULLIF(trim(concat_ws(' ', row_data ->> 'brand', row_data ->> 'model', row_data ->> 'plate')), '');
  ELSIF TG_TABLE_NAME = 'vehicles' THEN
    history_entity_name := NULLIF(trim(concat_ws(' ', row_data ->> 'brand', row_data ->> 'model', row_data ->> 'engine')), '');
  ELSIF TG_TABLE_NAME IN ('job_files', 'file_logs') THEN
    history_entity_name := row_data ->> 'file_name';
  ELSIF TG_TABLE_NAME = 'test_sessions' THEN
    SELECT file_name INTO related_name FROM public.job_files WHERE id = (row_data ->> 'file_id')::uuid;
    history_entity_name := COALESCE(related_name, 'Test session');
  ELSIF TG_TABLE_NAME = 'user_roles' THEN
    SELECT email INTO related_name FROM public.profiles WHERE id = (row_data ->> 'user_id')::uuid;
    history_entity_name := COALESCE(related_name, row_data ->> 'user_id');
  ELSIF TG_TABLE_NAME = 'job_assignees' THEN
    SELECT NULLIF(trim(concat_ws(' ', brand, model, plate)), '') INTO related_name
    FROM public.jobs WHERE id = (row_data ->> 'job_id')::uuid;
    history_entity_name := COALESCE(related_name, row_data ->> 'job_id');
  END IF;

  INSERT INTO public.app_history (area, entity_id, entity_name, action, actor_id, actor_email, details)
  VALUES (
    history_area,
    history_entity_id,
    COALESCE(history_entity_name, history_area),
    TG_TABLE_NAME || '_' || lower(TG_OP),
    auth.uid(),
    auth.jwt() ->> 'email',
    jsonb_build_object('before', old_row, 'after', new_row)
  );

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER audit_job_insert
AFTER INSERT ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.audit_job_change();

CREATE TRIGGER audit_job_delete
AFTER DELETE ON public.jobs
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_job_file_delete
AFTER DELETE ON public.job_files
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_job_assignment
AFTER INSERT OR DELETE ON public.job_assignees
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_file_log
AFTER INSERT OR UPDATE OR DELETE ON public.file_logs
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_test_session
AFTER INSERT OR UPDATE OR DELETE ON public.test_sessions
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_car
AFTER INSERT OR UPDATE OR DELETE ON public.cars
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_vehicle
AFTER INSERT OR UPDATE OR DELETE ON public.vehicles
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();

CREATE TRIGGER audit_user_role
AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
FOR EACH ROW EXECUTE FUNCTION public.audit_app_change();