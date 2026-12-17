import { apiFetch } from '@/lib/api-client'
import type { PricingPlan } from '@/lib/stripe'
import type { PlanType } from '@/types/database'

interface CreateCheckoutInput {
  merchantSlug?: string
  planId: PlanType
  billingCycle?: 'monthly' | 'yearly'
  returnUrl?: string
  lineUserId?: string
  lineDisplayName?: string
  linePictureUrl?: string
}

export async function createStripeCheckoutSessionAction(input: CreateCheckoutInput) {
  return apiFetch<{
    success: boolean
    url?: string
    simulated?: boolean
    error?: string
  }>('/api/v1/stripe/checkout', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function createStripeCustomerPortalAction(merchantSlug: string) {
  return apiFetch<{ success: boolean; url?: string; error?: string }>('/api/v1/stripe/portal', {
    method: 'POST',
    body: JSON.stringify({ merchantSlug }),
  })
}

export async function upgradeMerchantPlanAction(merchantSlug: string, planId: PlanType) {
  return apiFetch<{ success: boolean; plan?: PricingPlan; error?: string }>('/api/v1/stripe/upgrade', {
    method: 'POST',
    body: JSON.stringify({ merchantSlug, planId }),
  })
}

export async function syncStripeSessionAction(sessionId: string, merchantSlug?: string) {
  if (!sessionId) {
    return { success: false, error: 'No session ID provided' }
  }
  return apiFetch<{ success: boolean; plan?: PricingPlan; error?: string }>('/api/v1/stripe/sync-session', {
    method: 'POST',
    body: JSON.stringify({ sessionId, merchantSlug }),
  })
}
