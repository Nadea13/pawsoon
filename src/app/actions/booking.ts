import { apiFetch } from '@/lib/api-client'
import type { Booking } from '@/types/database'

interface CreateBookingInput {
  merchantSlug: string
  serviceId: string
  branchId?: string
  staffId?: string
  startTime: string
  endTime: string
  customerName: string
  customerPhone: string
  customerLineId?: string
  customerNotes?: string
  turnstileToken?: string
}

export async function createBookingAction(input: CreateBookingInput) {
  return apiFetch<{
    success: boolean
    bookingId?: string
    merchantSlug?: string
    isConfirmed?: boolean
    error?: string
  }>(`/api/v1/shops/${encodeURIComponent(input.merchantSlug)}/bookings`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function verifyAndConfirmBookingAction(bookingId: string, formData: FormData) {
  return apiFetch<{
    success: boolean
    message?: string
    transRef?: string
    error?: string
  }>(`/api/v1/bookings/${encodeURIComponent(bookingId)}/verify-slip`, {
    method: 'POST',
    body: formData,
  })
}

export async function expireBookingAction(bookingId: string) {
  return apiFetch<{ success: boolean }>(`/api/v1/bookings/${encodeURIComponent(bookingId)}/expire`, {
    method: 'POST',
  })
}

export async function searchCustomerBookingsAction(merchantSlug: string, rawQuery: string) {
  const q = rawQuery.trim().replace(/^#/, '')
  if (!q) {
    return { success: false, error: 'กรุณากรอกเบอร์โทรศัพท์หรือรหัสคิว' }
  }
  return apiFetch<{
    success: boolean
    bookings?: Booking[]
    error?: string
  }>(`/api/v1/shops/${encodeURIComponent(merchantSlug)}/bookings/search?q=${encodeURIComponent(q)}`, {
    method: 'GET',
  })
}
