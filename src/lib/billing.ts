export const FREE_MONTHLY_QUOTA = 30
export const PRO_MONTHLY_QUOTA = 1000
export const GRACE_BUFFER_LIMIT = 3
export const LOW_BALANCE_THRESHOLD = 5
export const BREAK_EVEN_MONTHLY_BOOKINGS = 250

export interface CreditPack {
  id: 'starter' | 'value' | 'bulk'
  name: string
  credits: number
  amountTHB: number
  pricePerQueue: string
  popular?: boolean
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: 'starter', name: 'Starter Pack', credits: 50, amountTHB: 99, pricePerQueue: '฿1.98' },
  { id: 'value', name: 'Value Pack', credits: 120, amountTHB: 199, pricePerQueue: '฿1.66', popular: true },
  { id: 'bulk', name: 'Bulk Pack', credits: 350, amountTHB: 499, pricePerQueue: '฿1.43' },
]

export const PRO_PLAN = {
  id: 'pro' as const,
  name: 'PawSoon Pro',
  priceTHB: 490,
  priceYearlyTHB: 4900,
  quota: PRO_MONTHLY_QUOTA,
}
