import { apiFetch } from '@/lib/api-client'
import type { Booking, BookingPet, BoardingRoomAvailability } from '@/types/database'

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
  bookingType?: 'grooming' | 'boarding'
  checkInDate?: string
  checkOutDate?: string
  petName?: string
  petType?: string
  petSize?: string
  pets?: BookingPet[]
  turnstileToken?: string
}

export async function getBoardingAvailabilityAction(
  merchantSlug: string,
  checkIn: string,
  checkOut: string
) {
  return apiFetch<{
    success: boolean
    rooms?: BoardingRoomAvailability[]
    error?: string
  }>(
    `/api/v1/shops/${encodeURIComponent(merchantSlug)}/boarding-availability?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}`,
    { method: 'GET' }
  )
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
    manualReview?: boolean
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
