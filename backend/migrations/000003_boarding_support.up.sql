ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS enabled_services TEXT[] NOT NULL DEFAULT ARRAY['grooming']::TEXT[];

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS service_type VARCHAR(20) NOT NULL DEFAULT 'grooming',
  ADD COLUMN IF NOT EXISTS room_count INT NOT NULL DEFAULT 1;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS booking_type VARCHAR(20) NOT NULL DEFAULT 'grooming',
  ADD COLUMN IF NOT EXISTS check_in_date DATE,
  ADD COLUMN IF NOT EXISTS check_out_date DATE,
  ADD COLUMN IF NOT EXISTS nights INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS pet_name TEXT,
  ADD COLUMN IF NOT EXISTS pet_type VARCHAR(30),
  ADD COLUMN IF NOT EXISTS pet_size VARCHAR(30);

ALTER TABLE public.slots
  ADD COLUMN IF NOT EXISTS service_id UUID REFERENCES public.services(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_bookings_boarding_dates
  ON public.bookings (shop_id, service_id, check_in_date, check_out_date)
  WHERE booking_type = 'boarding';
