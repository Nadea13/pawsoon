import { apiFetch } from '@/lib/api-client'
import type { Shop } from '@/types/database'

interface CreateMerchantInput {
  name: string
  promptpay_id: string
  promptpay_name?: string
  default_deposit: number
  line_user_id?: string
  phone?: string
  logo_url?: string
  open_time?: string
  close_time?: string
  customSlug?: string
  branch_name?: string
  branch_address?: string
  branch_phone?: string
  branch_promptpay_id?: string
  branch_promptpay_name?: string
  plan?: string
  staff_name?: string
  staff_nickname?: string
  staff_role?: string
  service_title?: string
  service_duration?: number
  service_price?: number
  enabled_services?: ('grooming' | 'boarding')[]
  boarding_room_title?: string
  boarding_room_count?: number
  boarding_room_price?: number
  boarding_rooms?: {
    title: string
    room_count: number
    max_pets?: number
    pet_count_prices?: Record<string, number>
    price: number
  }[]
}

export async function createMerchantAction(input: CreateMerchantInput) {
  return apiFetch<{ success: boolean; merchant?: Shop; shop?: Shop; error?: string }>('/api/v1/shops', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function deleteMerchantAction(_shopId: string, slug: string) {
  return apiFetch<{ success: boolean; error?: string }>(`/api/v1/shops/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
  })
}
