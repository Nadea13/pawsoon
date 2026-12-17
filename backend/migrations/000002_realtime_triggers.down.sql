DROP TRIGGER IF EXISTS trg_notify_staff ON public.staff;
DROP TRIGGER IF EXISTS trg_notify_branches ON public.branches;
DROP TRIGGER IF EXISTS trg_notify_services ON public.services;
DROP TRIGGER IF EXISTS trg_notify_slots ON public.slots;
DROP TRIGGER IF EXISTS trg_notify_bookings ON public.bookings;
DROP TRIGGER IF EXISTS trg_notify_shops ON public.shops;
DROP FUNCTION IF EXISTS public.notify_qflow_event();
