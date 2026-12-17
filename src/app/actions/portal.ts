import { apiFetch } from '@/lib/api-client'

export interface PortalShopSummary {
  id: string
  name: string
  slug: string
  logo_url?: string | null
  plan?: string | null
  subscription_status?: string | null
  created_at?: string
}

export async function listShopsByLineUserIdAction(lineUserId: string) {
  if (!lineUserId) {
    return { success: false, error: 'Missing LINE User ID', shops: [] as PortalShopSummary[], merchants: [] as PortalShopSummary[] }
  }
  return apiFetch<{
    success: boolean
    error?: string
    shops: PortalShopSummary[]
    merchants: PortalShopSummary[]
  }>(`/api/v1/shops?line_user_id=${encodeURIComponent(lineUserId)}`, {
    method: 'GET',
  })
}

export async function findMerchantByLineUserIdAction(lineUserId: string) {
  const res = await listShopsByLineUserIdAction(lineUserId)
  if (!res.success || !res.shops || res.shops.length === 0) {
    return { success: false, error: 'ไม่พบร้านค้าที่เชื่อมต่อกับบัญชี LINE นี้' }
  }
  return { success: true, slug: res.shops[0].slug, name: res.shops[0].name }
}

export const findShopByLineUserIdAction = findMerchantByLineUserIdAction
export const listMerchantsByLineUserIdAction = listShopsByLineUserIdAction
