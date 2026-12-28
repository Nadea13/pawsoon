import { apiFetch } from '@/lib/api-client'

export async function verifyMerchantPinAction(slug: string, pin: string) {
  return apiFetch<{ success: boolean; error?: string }>(`/api/v1/auth/${encodeURIComponent(slug)}/pin`, {
    method: 'POST',
    body: JSON.stringify({ pin }),
  })
}

export async function verifyMerchantLiffAction(slug: string, lineUserId: string, idToken?: string) {
  if (!lineUserId && !idToken) return { success: false, error: 'Missing LINE User ID' }
  return apiFetch<{ success: boolean; error?: string }>(`/api/v1/auth/${encodeURIComponent(slug)}/liff`, {
    method: 'POST',
    body: JSON.stringify({ lineUserId, idToken }),
  })
}

export async function checkMerchantAuthAction(slug: string) {
  return apiFetch<{ isAuthenticated: boolean }>(`/api/v1/auth/${encodeURIComponent(slug)}/session`, {
    method: 'GET',
  })
}

export async function logoutMerchantAction(slug: string) {
  return apiFetch<{ success: boolean }>(`/api/v1/auth/${encodeURIComponent(slug)}/logout`, {
    method: 'POST',
  })
}
