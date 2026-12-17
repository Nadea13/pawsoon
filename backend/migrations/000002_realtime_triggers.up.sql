-- Realtime LISTEN/NOTIFY trigger for SSE Hub
CREATE OR REPLACE FUNCTION public.notify_qflow_event()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_record JSONB;
  v_shop_id TEXT;
  v_slug TEXT;
  v_line_user_id TEXT;
  v_id TEXT;
  v_start_date TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_record := to_jsonb(OLD);
  ELSE
    v_record := to_jsonb(NEW);
  END IF;

  v_id := v_record->>'id';

  IF TG_TABLE_NAME = 'shops' THEN
    v_shop_id := v_id;
    v_slug := v_record->>'slug';
    v_line_user_id := v_record->>'line_user_id';
  ELSE
    v_shop_id := v_record->>'shop_id';
    IF v_shop_id IS NOT NULL THEN
      SELECT slug, line_user_id INTO v_slug, v_line_user_id
      FROM public.shops
      WHERE id = v_shop_id::uuid;
    END IF;
  END IF;

  IF v_record ? 'start_time' AND v_record->>'start_time' IS NOT NULL THEN
    v_start_date := to_char((v_record->>'start_time')::timestamptz AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD');
  END IF;

  PERFORM pg_notify(
    'qflow_events',
    json_build_object(
      'table', TG_TABLE_NAME,
      'op', TG_OP,
      'id', v_id,
      'shop_id', v_shop_id,
      'slug', v_slug,
      'line_user_id', v_line_user_id,
      'date', v_start_date
    )::text
  );

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_shops ON public.shops;
CREATE TRIGGER trg_notify_shops
  AFTER INSERT OR UPDATE OR DELETE ON public.shops
  FOR EACH ROW EXECUTE FUNCTION public.notify_qflow_event();

DROP TRIGGER IF EXISTS trg_notify_bookings ON public.bookings;
CREATE TRIGGER trg_notify_bookings
  AFTER INSERT OR UPDATE OR DELETE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.notify_qflow_event();

DROP TRIGGER IF EXISTS trg_notify_slots ON public.slots;
CREATE TRIGGER trg_notify_slots
  AFTER INSERT OR UPDATE OR DELETE ON public.slots
  FOR EACH ROW EXECUTE FUNCTION public.notify_qflow_event();

DROP TRIGGER IF EXISTS trg_notify_services ON public.services;
CREATE TRIGGER trg_notify_services
  AFTER INSERT OR UPDATE OR DELETE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.notify_qflow_event();

DROP TRIGGER IF EXISTS trg_notify_branches ON public.branches;
CREATE TRIGGER trg_notify_branches
  AFTER INSERT OR UPDATE OR DELETE ON public.branches
  FOR EACH ROW EXECUTE FUNCTION public.notify_qflow_event();

DROP TRIGGER IF EXISTS trg_notify_staff ON public.staff;
CREATE TRIGGER trg_notify_staff
  AFTER INSERT OR UPDATE OR DELETE ON public.staff
  FOR EACH ROW EXECUTE FUNCTION public.notify_qflow_event();
