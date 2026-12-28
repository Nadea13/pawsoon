DROP INDEX IF EXISTS public.idx_bookings_boarding_dates;

ALTER TABLE public.slots
  DROP COLUMN IF EXISTS service_id;

ALTER TABLE public.bookings
  DROP COLUMN IF EXISTS pet_size,
  DROP COLUMN IF EXISTS pet_type,
  DROP COLUMN IF EXISTS pet_name,
  DROP COLUMN IF EXISTS nights,
  DROP COLUMN IF EXISTS check_out_date,
  DROP COLUMN IF EXISTS check_in_date,
  DROP COLUMN IF EXISTS booking_type;

ALTER TABLE public.services
  DROP COLUMN IF EXISTS room_count,
  DROP COLUMN IF EXISTS service_type;

ALTER TABLE public.shops
  DROP COLUMN IF EXISTS enabled_services;
