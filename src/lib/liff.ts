import liff from '@line/liff'

export interface LiffProfile {
  userId: string
  displayName: string
  pictureUrl?: string
  statusMessage?: string
}

export interface InitLiffResult {
  success: boolean
  profile?: LiffProfile
  idToken?: string
  isMock?: boolean
  error?: string
}

const DEV_MOCK_STORAGE_KEY = 'pawsoon_dev_line_profile'
const ADMIN_LINE_CACHE_KEY = 'pawsoon_admin_line_profile'

export const DEV_MOCK_PROFILES: LiffProfile[] = [
  { userId: 'Udev_owner_1', displayName: 'Owner 1 (Dev)' },
  { userId: 'Udev_owner_2', displayName: 'Owner 2 (Dev)' },
  { userId: 'Udev_customer_1', displayName: 'Customer (Dev)' },
]

let isInitialized = false

/**
 * Dev mock is strictly disabled outside development.
 * In dev, NEXT_PUBLIC_LINE_MOCK overrides auto-detection (http or missing LIFF ID -> mock; https + LIFF ID -> real LIFF).
 */
export function isDevLineMockEnabled(): boolean {
  if (process.env.NODE_ENV !== 'development' || typeof window === 'undefined') {
    return false
  }
  const flag = process.env.NEXT_PUBLIC_LINE_MOCK?.trim().toLowerCase()
  if (flag === 'true') return true
  if (flag === 'false') return false
  return !process.env.NEXT_PUBLIC_LINE_LIFF_ID || window.location.protocol !== 'https:'
}

export function getMockLiffProfile(): LiffProfile | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(DEV_MOCK_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LiffProfile>
    if (!parsed?.userId) return null
    return {
      userId: parsed.userId,
      displayName: parsed.displayName || parsed.userId,
      pictureUrl: parsed.pictureUrl,
      statusMessage: parsed.statusMessage,
    }
  } catch {
    return null
  }
}

export function setMockLiffProfile(profile: LiffProfile): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(DEV_MOCK_STORAGE_KEY, JSON.stringify(profile))
  window.localStorage.removeItem(ADMIN_LINE_CACHE_KEY)
}

export function clearMockLiffProfile(): void {
  if (typeof window === 'undefined') return
  window.localStorage.removeItem(DEV_MOCK_STORAGE_KEY)
  window.localStorage.removeItem(ADMIN_LINE_CACHE_KEY)
}

/**
 * Initializes LINE LIFF SDK in client environment, or returns the active dev mock profile on localhost.
 */
const LIFF_INIT_TIMEOUT_MS = 10_000

async function initLiffSdk(liffId: string): Promise<void> {
  if (isInitialized) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      liff.init({ liffId }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('LINE LIFF initialization timed out (check LIFF Endpoint URL)'))
        }, LIFF_INIT_TIMEOUT_MS)
      }),
    ])
    isInitialized = true
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export async function initLiff(): Promise<InitLiffResult> {
  if (typeof window === 'undefined') {
    return { success: false, error: 'Window not available' }
  }

  if (isDevLineMockEnabled()) {
    return {
      success: true,
      profile: getMockLiffProfile() ?? undefined,
      isMock: true,
    }
  }

  const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID
  if (!liffId) {
    return { success: false, error: 'NEXT_PUBLIC_LINE_LIFF_ID not configured' }
  }

  try {
    await initLiffSdk(liffId)

    if (liff.isLoggedIn()) {
      const profile = await liff.getProfile()
      const idToken = liff.getIDToken() || undefined
      return {
        success: true,
        profile: {
          userId: profile.userId,
          displayName: profile.displayName,
          pictureUrl: profile.pictureUrl,
          statusMessage: profile.statusMessage,
        },
        idToken,
      }
    }

    return { success: true }
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err)
    return { success: false, error: errorMsg }
  }
}

/**
 * Triggers LINE Login via LIFF SDK (or logs in with the selected/default dev mock account on localhost).
 */
export async function loginWithLine(redirectUri?: string): Promise<'redirected' | 'already_logged_in'> {
  if (typeof window === 'undefined') return 'redirected'

  if (isDevLineMockEnabled()) {
    if (!getMockLiffProfile()) {
      setMockLiffProfile(DEV_MOCK_PROFILES[0])
    }
    if (redirectUri && redirectUri !== window.location.href) {
      window.location.assign(redirectUri)
    } else {
      window.location.reload()
    }
    return 'redirected'
  }

  const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID
  if (!liffId) {
    throw new Error('NEXT_PUBLIC_LINE_LIFF_ID not configured')
  }

  await initLiffSdk(liffId)

  if (liff.isLoggedIn()) {
    return 'already_logged_in'
  }

  liff.login({ redirectUri: redirectUri || window.location.href })
  return 'redirected'
}
