export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
).replace(/\/$/, '')

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${API_BASE_URL}${normalized}`
}

export function resolveMediaUrl(url?: string | null): string | undefined {
  if (!url) return undefined
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url
  }
  if (url.startsWith('/api/slips/view')) {
    return `${API_BASE_URL}${url.replace('/api/slips/view', '/api/v1/slips/view')}`
  }
  if (url.startsWith('/api/')) {
    return `${API_BASE_URL}${url}`
  }
  return url
}

export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers)
  const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData
  if (!isFormData && init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      ...init,
      headers,
      credentials: 'include',
    })
  } catch {
    return {
      success: false,
      error: `ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Backend ได้ กรุณาตรวจสอบว่า Docker / Go API ทำงานอยู่ที่ ${API_BASE_URL}`,
    } as T
  }

  const text = await res.text()
  if (!text) {
    return { success: res.ok } as T
  }

  try {
    return JSON.parse(text) as T
  } catch {
    return { success: false, error: `Invalid server response (${res.status})` } as T
  }
}
