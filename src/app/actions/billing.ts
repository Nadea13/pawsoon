import { apiFetch } from '@/lib/api-client'
import type { BillingSummary, CreditTopup } from '@/types/database'

export async function getBillingSummaryAction(merchantSlug: string) {
  return apiFetch<{ success: boolean; summary?: BillingSummary; error?: string }>(
    `/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/billing/summary`,
    { method: 'GET' }
  )
}

export async function verifyTopupSlipAction(merchantSlug: string, formData: FormData) {
  return apiFetch<{
    success: boolean
    topup?: CreditTopup
    credits?: number
    message?: string
    error?: string
  }>(`/api/v1/dashboard/${encodeURIComponent(merchantSlug)}/billing/topup/verify-slip`, {
    method: 'POST',
    body: formData,
  })
}

export async function createProCheckoutAction(merchantSlug: string, billingCycle: 'monthly' | 'yearly') {
  return apiFetch<{
    success: boolean
    url?: string
    simulated?: boolean
    error?: string
  }>('/api/v1/billing/pro/checkout', {
    method: 'POST',
    body: JSON.stringify({ merchantSlug, billingCycle }),
  })
}

export async function createProPortalAction(merchantSlug: string) {
  return apiFetch<{ success: boolean; url?: string; error?: string }>('/api/v1/billing/pro/portal', {
    method: 'POST',
    body: JSON.stringify({ merchantSlug }),
  })
}

export async function syncProSessionAction(sessionId: string, merchantSlug?: string) {
  if (!sessionId) return { success: false, error: 'No session ID provided' }
  return apiFetch<{ success: boolean; error?: string }>('/api/v1/billing/pro/sync', {
    method: 'POST',
    body: JSON.stringify({ sessionId, merchantSlug }),
  })
}
