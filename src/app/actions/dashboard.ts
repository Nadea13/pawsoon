import { apiFetch } from '@/lib/api-client'
import type { Booking, BookingPet, BookingStatus, Slot } from '@/types/database'

export async function updateBookingStatusAction(
  bookingId: string,
  status: BookingStatus,
  merchantSlug: string
) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/bookings/${encodeURIComponent(bookingId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  )
}

export async function createManualBookingAction(input: {
  merchantId: string
  merchantSlug: string
  serviceId: string
  branchId?: string
  staffId?: string
  startTime: string
  endTime: string
  customerName: string
  customerPhone?: string
  customerLineId?: string
  notes?: string
  bookingType?: 'grooming' | 'boarding'
  checkInDate?: string
  checkOutDate?: string
  petName?: string
  petType?: string
  petSize?: string
  pets?: BookingPet[]
  depositAmount: number
  status: BookingStatus
}) {
  return apiFetch<{ success: boolean; booking?: Booking; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/bookings/manual`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  )
}

export async function createBlockedSlotAction(input: {
  merchantId: string
  merchantSlug: string
  serviceId?: string
  startTime: string
  endTime: string
  reason?: string
}) {
  return apiFetch<{ success: boolean; slot?: Slot; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/slots`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  )
}

export async function deleteBlockedSlotAction(slotId: string, merchantSlug: string) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/slots/${encodeURIComponent(slotId)}`,
    {
      method: 'DELETE',
    }
  )
}

export async function saveServiceAction(input: {
  id?: string
  merchantId: string
  merchantSlug: string
  title: string
  description?: string
  service_type?: 'grooming' | 'boarding'
  room_count?: number
  max_pets?: number
  pet_count_prices?: Record<string, number>
  duration_min: number
  price: number
  deposit_amount?: number
  is_active?: boolean
}) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/services`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  )
}

export async function deleteServiceAction(serviceId: string, merchantSlug: string) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/services/${encodeURIComponent(serviceId)}`,
    {
      method: 'DELETE',
    }
  )
}

export async function updateMerchantBranchAction(input: {
  merchantId: string
  merchantSlug: string
  branch_name: string
  branch_address?: string
  branch_phone?: string
}) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/branch-legacy`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  )
}

export async function updateMerchantSettingsAction(input: {
  merchantId: string
  merchantSlug: string
  name: string
  logo_url?: string | null
  phone?: string
  promptpay_id: string
  promptpay_name?: string
  default_deposit: number
  open_time: string
  close_time: string
  has_break?: boolean
  break_start_time?: string | null
  break_end_time?: string | null
  closed_days?: number[]
  slot_interval_min: number
  enabled_services?: ('grooming' | 'boarding')[]
  line_notify_token?: string
}) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/settings`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        ...input,
        has_logo_url: input.logo_url !== undefined,
      }),
    }
  )
}

export async function uploadMerchantLogoAction(formData: FormData) {
  const merchantSlug = String(formData.get('merchantSlug') || '')
  if (!merchantSlug) {
    return { success: false, error: 'Merchant identifier missing' }
  }
  return apiFetch<{ success: boolean; url?: string; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/logo`,
    {
      method: 'POST',
      body: formData,
    }
  )
}

export async function saveBranchAction(input: {
  id?: string
  merchantId: string
  merchantSlug: string
  name: string
  address?: string
  phone?: string
  promptpay_id?: string
  promptpay_name?: string
  open_time?: string
  close_time?: string
  has_break?: boolean
  break_start_time?: string | null
  break_end_time?: string | null
  closed_days?: number[]
  is_active?: boolean
}) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/branches`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  )
}

export async function deleteBranchAction(branchId: string, merchantSlug: string) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/branches/${encodeURIComponent(branchId)}`,
    {
      method: 'DELETE',
    }
  )
}

export async function saveStaffAction(input: {
  id?: string
  merchantId: string
  merchantSlug: string
  branchId?: string | null
  name: string
  nickname?: string
  role_title?: string
  avatar_url?: string
  is_active?: boolean
  serviceIds?: string[]
}) {
  return apiFetch<{ success: boolean; staffId?: string; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(input.merchantSlug)}/staff`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  )
}

export async function deleteStaffAction(staffId: string, merchantSlug: string) {
  return apiFetch<{ success: boolean; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/staff/${encodeURIComponent(staffId)}`,
    {
      method: 'DELETE',
    }
  )
}
