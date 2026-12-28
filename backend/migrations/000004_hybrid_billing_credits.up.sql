ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS credit_balance INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grace_used_this_month INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS quota_month VARCHAR(7) NOT NULL DEFAULT to_char(now() AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM'),
  ADD COLUMN IF NOT EXISTS low_balance_alert_month VARCHAR(7);

UPDATE public.shops
  SET plan = 'free', monthly_slip_quota = 30
  WHERE plan IN ('basic', 'free') OR plan IS NULL;

UPDATE public.shops
  SET plan = 'pro', monthly_slip_quota = 1000
  WHERE plan IN ('professional', 'business', 'enterprise', 'starter', 'growth');

CREATE TABLE IF NOT EXISTS public.credit_topups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  pack_id VARCHAR(30) NOT NULL,
  credits INT NOT NULL,
  amount_thb NUMERIC(10,2) NOT NULL,
  slip_url TEXT,
  slip_trans_ref TEXT UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_topups_shop_created
  ON public.credit_topups (shop_id, created_at DESC);
