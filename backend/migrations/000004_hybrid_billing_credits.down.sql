DROP INDEX IF EXISTS public.idx_credit_topups_shop_created;
DROP TABLE IF EXISTS public.credit_topups;

ALTER TABLE public.shops
  DROP COLUMN IF EXISTS low_balance_alert_month,
  DROP COLUMN IF EXISTS quota_month,
  DROP COLUMN IF EXISTS grace_used_this_month,
  DROP COLUMN IF EXISTS credit_balance;
