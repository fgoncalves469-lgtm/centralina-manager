CREATE TABLE public.parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  model text,
  category text,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  location text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_movement_at timestamptz
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parts TO authenticated;
GRANT ALL ON public.parts TO service_role;
ALTER TABLE public.parts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin manage parts" ON public.parts FOR ALL TO authenticated
  USING (public.is_editor(auth.uid())) WITH CHECK (public.is_editor(auth.uid()));

CREATE TABLE public.part_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  part_id uuid,
  part_name text NOT NULL,
  type text NOT NULL CHECK (type IN ('in','out','adjust','delete')),
  quantity integer NOT NULL,
  stock_after integer NOT NULL,
  note text,
  user_email text DEFAULT (auth.jwt() ->> 'email'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.part_movements TO authenticated;
GRANT ALL ON public.part_movements TO service_role;
ALTER TABLE public.part_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read movements" ON public.part_movements FOR SELECT TO authenticated
  USING (public.is_editor(auth.uid()));

CREATE OR REPLACE FUNCTION public.register_part_movement(_part_id uuid, _type text, _quantity integer, _note text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p public.parts; newq integer;
BEGIN
  IF NOT public.is_editor(auth.uid()) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT * INTO p FROM public.parts WHERE id = _part_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Part not found'; END IF;
  IF _type = 'in' THEN
    IF _quantity < 1 THEN RAISE EXCEPTION 'Quantity must be at least 1'; END IF;
    newq := p.quantity + _quantity;
  ELSIF _type = 'out' THEN
    IF _quantity < 1 THEN RAISE EXCEPTION 'Quantity must be at least 1'; END IF;
    IF _quantity > p.quantity THEN RAISE EXCEPTION 'Not enough stock'; END IF;
    newq := p.quantity - _quantity;
  ELSIF _type = 'adjust' THEN
    IF _quantity < 0 THEN RAISE EXCEPTION 'Stock cannot be negative'; END IF;
    newq := _quantity;
  ELSE RAISE EXCEPTION 'Invalid movement type';
  END IF;
  UPDATE public.parts SET quantity = newq, last_movement_at = now() WHERE id = _part_id;
  INSERT INTO public.part_movements(part_id, part_name, type, quantity, stock_after, note)
  VALUES (_part_id, p.name, _type, _quantity, newq, NULLIF(trim(_note), ''));
  RETURN newq;
END $$;
REVOKE ALL ON FUNCTION public.register_part_movement(uuid,text,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_part_movement(uuid,text,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.log_part_delete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.part_movements(part_id, part_name, type, quantity, stock_after, note)
  VALUES (OLD.id, OLD.name, 'delete', OLD.quantity, 0, NULL);
  RETURN OLD;
END $$;
CREATE TRIGGER parts_log_delete BEFORE DELETE ON public.parts FOR EACH ROW EXECUTE FUNCTION public.log_part_delete();