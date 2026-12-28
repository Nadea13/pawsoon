export type BookingStatus = 'pending_payment' | 'confirmed' | 'cancelled' | 'completed' | 'no_show'
export type PlanType = 'free' | 'pro'
export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled'
export type ServiceMode = 'grooming' | 'boarding'
export type PetType = 'dog' | 'cat' | 'other'
export type PetSize = 'small' | 'medium' | 'large'

export interface BookingPet {
  name: string
  type: PetType | string
  size: PetSize | string
}

export interface Shop {
  id: string
  slug: string
  name: string
  logo_url?: string | null
  phone: string | null
  promptpay_id: string
  promptpay_name: string | null
  default_deposit: number
  open_time: string
  close_time: string
  has_break?: boolean
  break_start_time?: string | null
  break_end_time?: string | null
  closed_days?: number[]
  branch_name?: string | null
  branch_address?: string | null
  branch_phone?: string | null
  slot_interval_min: number
  enabled_services?: ServiceMode[]
  line_user_id: string | null
  line_notify_token: string | null
  admin_pin?: string
  plan?: PlanType
  subscription_status?: SubscriptionStatus
  stripe_customer_id?: string | null
  stripe_subscription_id?: string | null
  monthly_slip_quota?: number
  used_slips_this_month?: number
  credit_balance?: number
  grace_used_this_month?: number
  quota_month?: string
  current_period_end?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

// Backward-compatibility alias
export type Merchant = Shop

export interface Branch {
  id: string
  shop_id: string
  /** @deprecated use shop_id */
  merchant_id?: string
  name: string
  address: string | null
  phone: string | null
  promptpay_id?: string | null
  promptpay_name?: string | null
  open_time?: string | null
  close_time?: string | null
  has_break?: boolean
  break_start_time?: string | null
  break_end_time?: string | null
  closed_days?: number[]
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Staff {
  id: string
  shop_id: string
  /** @deprecated use shop_id */
  merchant_id?: string
  branch_id: string | null
  name: string
  nickname: string | null
  role_title: string | null
  avatar_url: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  // relations
  branch?: Branch | null
  staff_services?: StaffService[]
  services?: Service[]
}

export interface StaffService {
  id: string
  staff_id: string
  service_id: string
  price_override?: number | null
  duration_override?: number | null
  created_at: string
  service?: Service
}

export interface Service {
  id: string
  shop_id: string
  /** @deprecated use shop_id */
  merchant_id?: string
  title: string
  description: string | null
  service_type?: ServiceMode
  room_count?: number
  max_pets?: number
  pet_count_prices?: Record<string, number>
  duration_min: number
  price: number
  deposit_amount: number | null
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Slot {
  id: string
  shop_id: string
  service_id?: string | null
  /** @deprecated use shop_id */
  merchant_id?: string
  start_time: string
  end_time: string
  reason: string | null
  is_blocked: boolean
  created_at: string
}

export interface Booking {
  id: string
  shop_id: string
  /** @deprecated use shop_id */
  merchant_id?: string
  service_id: string
  branch_id?: string | null
  staff_id?: string | null
  customer_name: string
  customer_phone: string
  customer_line_id: string | null
  customer_notes: string | null
  booking_type?: ServiceMode
  check_in_date?: string | null
  check_out_date?: string | null
  nights?: number
  pet_name?: string | null
  pet_type?: PetType | string | null
  pet_size?: PetSize | string | null
  pet_count?: number
  pets?: BookingPet[]
  start_time: string
  end_time: string
  total_price: number
  deposit_amount: number
  status: BookingStatus
  slip_url: string | null
  slip_trans_ref: string | null
  slip_verified_at: string | null
  slip_raw_data: Record<string, unknown> | null
  created_at: string
  updated_at: string
  // joined relations
  service?: Service
  services?: Service
  shop?: Shop
  shops?: Shop
  merchant?: Shop
  merchants?: Shop
  branch?: Branch
  staff?: Staff
}

export interface TimeSlotOption {
  startTime: string // ISO string
  endTime: string   // ISO string
  displayTime: string // "10:00 - 11:00"
  isAvailable: boolean
  reason?: string
  capacity?: number
  bookedCount?: number
  remainingCapacity?: number
}

export interface BoardingRoomAvailability {
  service_id: string
  title: string
  description: string | null
  price: number
  max_pets?: number
  pet_count_prices?: Record<string, number>
  deposit_amount: number | null
  total_rooms: number
  booked_rooms: number
  blocked_rooms: number
  available_rooms: number
  nights: number
  total_price: number
}

export interface CreditTopup {
  id: string
  shop_id: string
  pack_id: string
  credits: number
  amount_thb: number
  slip_url: string | null
  slip_trans_ref: string | null
  status: string
  created_at: string
}

export interface BillingSummary {
  plan: PlanType | string
  subscription_status: string
  quota_month: string
  monthly_quota: number
  used_this_month: number
  monthly_remaining: number
  credit_balance: number
  grace_limit: number
  grace_used: number
  grace_remaining: number
  total_auto_remaining: number
  roi_deposit_total: number
  roi_verified_count: number
  suggest_pro: boolean
  platform_promptpay_id: string
  platform_promptpay_name: string
  topups: CreditTopup[]
}
