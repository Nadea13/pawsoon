'use client'

import { useEffect, useState } from 'react'
import { LogOut, User, X } from 'lucide-react'
import {
  DEV_MOCK_PROFILES,
  clearMockLiffProfile,
  getMockLiffProfile,
  isDevLineMockEnabled,
  setMockLiffProfile,
  type LiffProfile,
} from '@/lib/liff'

export function DevLineSwitcher() {
  const [enabled, setEnabled] = useState(false)
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState<LiffProfile | null>(null)
  const [customId, setCustomId] = useState('')

  useEffect(() => {
    const active = isDevLineMockEnabled()
    setEnabled(active)
    if (active) {
      setProfile(getMockLiffProfile())
    }
  }, [])

  if (!enabled) return null

  function selectProfile(next: LiffProfile) {
    setMockLiffProfile(next)
    setProfile(next)
    setOpen(false)
    window.location.reload()
  }

  function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault()
    const id = customId.trim()
    if (!id) return
    selectProfile({ userId: id, displayName: `Custom (${id})` })
  }

  function handleLogout() {
    clearMockLiffProfile()
    setProfile(null)
    setOpen(false)
    window.location.reload()
  }

  return (
    <div className="fixed bottom-4 right-4 z-[60] font-sans">
      {open && (
        <div className="mb-2 w-72 rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 shadow-xl p-3.5 space-y-3 text-stone-900 dark:text-stone-100">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">Dev LINE Mock Switcher</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="w-6 h-6 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center text-stone-500 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            {DEV_MOCK_PROFILES.map((item) => {
              const active = profile?.userId === item.userId
              return (
                <button
                  key={item.userId}
                  type="button"
                  onClick={() => selectProfile(item)}
                  className={`w-full px-3 py-2 rounded-xl border text-left text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#06C755]/10 border-[#06C755] text-stone-900 dark:text-stone-100 font-semibold'
                      : 'bg-[#FAF7F2] dark:bg-[#161412] border-stone-900/10 dark:border-stone-100/10 hover:border-stone-900/25'
                  }`}
                >
                  <span>{item.displayName}</span>
                  <span className="font-mono text-[11px] text-stone-500">{item.userId}</span>
                </button>
              )
            })}
          </div>

          <form onSubmit={handleCustomSubmit} className="flex gap-1.5 pt-2 border-t border-stone-900/8 dark:border-stone-100/8">
            <input
              type="text"
              value={customId}
              onChange={(e) => setCustomId(e.target.value)}
              placeholder="Custom userId (e.g. U123...)"
              className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 text-xs font-mono focus:outline-none focus:border-[#06C755]"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-lg bg-[#06C755] hover:bg-[#05b34c] text-white text-xs font-medium cursor-pointer shrink-0"
            >
              ใช้
            </button>
          </form>

          {profile && (
            <button
              type="button"
              onClick={handleLogout}
              className="w-full h-9 rounded-xl border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ Mock</span>
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-9 px-3 rounded-full bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-medium shadow-lg inline-flex items-center gap-2 cursor-pointer hover:opacity-90 transition-opacity"
      >
        <span
          className={`w-2 h-2 rounded-full ${profile ? 'bg-[#06C755]' : 'bg-stone-400'}`}
          aria-hidden="true"
        />
        <User className="w-3.5 h-3.5" />
        <span>{profile ? profile.displayName : 'LINE Mock: Logged out'}</span>
      </button>
    </div>
  )
}
