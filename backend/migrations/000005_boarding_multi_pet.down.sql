ALTER TABLE public.bookings
  DROP COLUMN IF EXISTS pets,
  DROP COLUMN IF EXISTS pet_count;

ALTER TABLE public.services
  DROP COLUMN IF EXISTS pet_count_prices,
  DROP COLUMN IF EXISTS max_pets;
