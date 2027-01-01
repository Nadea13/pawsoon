'use client'

import { useEffect, useState, use, useRef } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  Clock,
  Settings,
  Coffee,
  KeyRound,
  LogOut,
  CreditCard,
  Building2,
  CalendarDays,
  Globe,
  Store,
  ArrowLeft,
  Plus,
  Trash2,
  Sun,
  Moon,
  User,
  Share2,
  Camera,
  Upload,
  Copy,
  Check,
  Scissors,
  Home,
  Calendar as CalendarIcon,
  Lock,
  Users
} from 'lucide-react'
import { PawSoonLogo } from '@/components/PawSoonLogo'
import { Tabs } from '@/components/Tabs'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { apiFetch, resolveMediaUrl } from '@/lib/api-client'
import {
  updateMerchantSettingsAction,
  uploadMerchantLogoAction,
  saveBranchAction,
  deleteBranchAction
} from '@/app/actions/dashboard'
import { deleteMerchantAction } from '@/app/actions/merchant'
import {
  checkMerchantAuthAction,
  verifyMerchantPinAction,
  verifyMerchantLiffAction,
  logoutMerchantAction
} from '@/app/actions/auth'
import { BillingHub } from '@/components/BillingHub'
import { useLanguage } from '@/context/LanguageContext'
import { useTheme } from '@/context/ThemeContext'
import { CustomDropdown } from '@/components/CustomDropdown'
import { ConfirmModal } from '@/components/ConfirmModal'
import { TimeRangePicker24h } from '@/components/TimePicker24h'
import { ThaiAddressSelector } from '@/components/ThaiAddressSelector'
import { FloatingInput } from '@/components/FloatingInput'
import type { Merchant, Branch, Staff } from '@/types/database'

interface PageProps {
  params: Promise<{ slug: string }>
}

export default function SettingsPage({ params }: PageProps) {
  const resolvedParams = use(params)
  const slug = resolvedParams.slug
  const router = useRouter()
  const searchParams = useSearchParams()
  const { t, lang, toggleLang } = useLanguage()
  const { theme, toggleTheme } = useTheme()

  // Authentication State
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null)
  const [pinInput, setPinInput] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [verifyingPin, setVerifyingPin] = useState(false)
  const [lineProfile, setLineProfile] = useState<{
    displayName: string
    pictureUrl?: string
    userId: string
  } | null>(null)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  // Core Data
  const [merchant, setMerchant] = useState<Merchant | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [loading, setLoading] = useState(true)

  // Selected branch state (always points to a concrete branch when branches exist)
  const [selectedBranchId, setSelectedBranchId] = useState<string>('')
  const [branchForm, setBranchForm] = useState({
    id: '',
    name: '',
    phone: '',
    address: '',
    promptpay_id: '',
    promptpay_name: '',
    open_time: '10:00',
    close_time: '20:00',
  })
  const [savingShop, setSavingShop] = useState(false)
  const [savingBranchInline, setSavingBranchInline] = useState(false)
  const [savingRules, setSavingRules] = useState(false)

  // Delete Shop Confirmation Modal state
  const [isDeleteShopModalOpen, setIsDeleteShopModalOpen] = useState(false)
  const [isDeletingShop, setIsDeletingShop] = useState(false)

  // Active Sub-Tab synced with URL: 'shop' (ตั้งค่าร้าน) | 'billing' (แพ็กเกจ & บิลลิ่ง)
  const tabParam = searchParams.get('tab')
  const initialTab: 'shop' | 'billing' = tabParam === 'billing' ? 'billing' : 'shop'
  const [activeTab, setActiveTabState] = useState<'shop' | 'billing'>(initialTab)

  // Ensure default URL query ?tab=shop if no tab param is present or if URL changes
  useEffect(() => {
    if (!tabParam) {
      const params = new URLSearchParams(searchParams.toString())
      params.set('tab', 'shop')
      router.replace(`/${slug}/settings?${params.toString()}`, { scroll: false })
      setActiveTabState('shop')
    } else if (tabParam === 'shop' || tabParam === 'billing') {
      setActiveTabState(tabParam)
    }
  }, [tabParam, router, slug, searchParams])

  function setActiveTab(tab: 'shop' | 'billing') {
    setActiveTabState(tab)
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', tab)
    router.replace(`/${slug}/settings?${params.toString()}`, { scroll: false })
  }

  // Handle Stripe Session Return / Upgraded query params
  const sessionIdParam = searchParams.get('session_id')
  const upgradedParam = searchParams.get('upgraded')
  const topupParam = searchParams.get('topup')
  const [billingRefreshKey, setBillingRefreshKey] = useState(0)
  const hasHandledSessionRef = useRef(false)

  useEffect(() => {
    if (hasHandledSessionRef.current) return

    async function handleSessionSync() {
      if (sessionIdParam) {
        hasHandledSessionRef.current = true
        const { syncProSessionAction } = await import('@/app/actions/billing')
        const res = await syncProSessionAction(sessionIdParam, slug)
        if (res.success) {
          if (res.type === 'credit_topup' || topupParam === '1') {
            toast.success(
              lang === 'th'
                ? `เติมเครดิต +${res.credits ?? ''} คิวเรียบร้อยแล้ว!`
                : `Added +${res.credits ?? ''} credits!`
            )
          } else {
            toast.success(lang === 'th' ? 'อัปเกรดเป็น PawSoon Pro เรียบร้อยแล้ว!' : 'Upgraded to PawSoon Pro!')
          }
        }
        setBillingRefreshKey((k) => k + 1)
        await loadSettingsData()
        router.replace(`/${slug}/settings?tab=billing`, { scroll: false })
      } else if (upgradedParam) {
        hasHandledSessionRef.current = true
        toast.success(lang === 'th' ? 'อัปเดตแพ็กเกจเรียบร้อยแล้ว!' : 'Plan updated successfully!')
        setBillingRefreshKey((k) => k + 1)
        await loadSettingsData()
        router.replace(`/${slug}/settings?tab=billing`, { scroll: false })
      }
    }

    handleSessionSync()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionIdParam, upgradedParam, topupParam, slug, lang])

  // Branch Edit/New Modal state
  const [editingBranch, setEditingBranch] = useState<Partial<Branch> | null>(null)
  const [isBranchModalOpen, setIsBranchModalOpen] = useState(false)

  // Scroll state for sticky navbar styling
  const [isScrolled, setIsScrolled] = useState(false)
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Lock background scroll when any modal is open
  const isAnyModalOpen = Boolean(isBranchModalOpen)
  useEffect(() => {
    if (isAnyModalOpen) {
      const originalStyle = window.getComputedStyle(document.body).overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = originalStyle
      }
    }
  }, [isAnyModalOpen])

  // Settings form state
  const [settingsForm, setSettingsForm] = useState({
    name: '',
    logo_url: '',
    phone: '',
    promptpay_id: '',
    promptpay_name: '',
    default_deposit: '100',
    open_time: '10:00',
    close_time: '20:00',
    has_break: true,
    break_start_time: '12:00',
    break_end_time: '13:00',
    closed_days: [] as number[],
    branch_name: '',
    branch_address: '',
    branch_phone: '',
    slot_interval_min: '30',
    enabled_services: ['grooming'] as ('grooming' | 'boarding')[],
    line_notify_token: '',
  })
  const [savedSettingsForm, setSavedSettingsForm] = useState<typeof settingsForm | null>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !merchant) return

    setUploadingLogo(true)
    const formData = new FormData()
    formData.append('merchantId', merchant.id)
    formData.append('merchantSlug', slug)
    formData.append('logo', file)

    const res = await uploadMerchantLogoAction(formData)
    setUploadingLogo(false)

    if (res.success && res.url) {
      toast.success(lang === 'th' ? 'อัปเดตรูปโปรไฟล์ร้านเรียบร้อยแล้ว!' : 'Shop profile photo updated!')
      setSettingsForm((prev) => ({ ...prev, logo_url: res.url || '' }))
      setMerchant((prev) => prev ? { ...prev, logo_url: res.url } : null)
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาดในการอัปโหลดรูป')
    }

    if (logoInputRef.current) {
      logoInputRef.current.value = ''
    }
  }

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    if (userMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [userMenuOpen])

  // Check Authentication & Load initial data
  useEffect(() => {
    async function initAuthAndData() {
      try {
        const cachedProfile = localStorage.getItem('pawsoon_admin_line_profile')
        if (cachedProfile) {
          setLineProfile(JSON.parse(cachedProfile))
        }
      } catch { }

      const authStatus = await checkMerchantAuthAction(slug)
      if (authStatus.isAuthenticated) {
        setIsAuthenticated(true)
        await loadSettingsData()
        return
      }

      try {
        const { initLiff } = await import('@/lib/liff')
        const liffRes = await initLiff()
        if (liffRes.success && liffRes.profile?.userId) {
          const profileData = {
            displayName: liffRes.profile.displayName,
            pictureUrl: liffRes.profile.pictureUrl,
            userId: liffRes.profile.userId,
          }
          setLineProfile(profileData)
          localStorage.setItem('pawsoon_admin_line_profile', JSON.stringify(profileData))

          const liffAuth = await verifyMerchantLiffAction(slug, liffRes.profile.userId, liffRes.idToken)
          if (liffAuth.success) {
            setIsAuthenticated(true)
            await loadSettingsData()
            return
          }
        }
      } catch { }

      setIsAuthenticated(false)
      setLoading(false)
    }

    initAuthAndData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  async function loadSettingsData() {
    setLoading(true)
    const res = await apiFetch<{
      success: boolean
      shop?: Merchant
      branches?: Branch[]
      staff?: Staff[]
    }>(`/api/v1/dashboard/${encodeURIComponent(slug)}/overview`)

    if (!res.success || !res.shop) {
      setLoading(false)
      return
    }

    const mData = res.shop
    setMerchant(mData)
    const nextSettingsForm = {
      name: mData.name || '',
      logo_url: mData.logo_url || '',
      phone: mData.phone || '',
      promptpay_id: mData.promptpay_id || '',
      promptpay_name: mData.promptpay_name || '',
      default_deposit: String(mData.default_deposit !== undefined && mData.default_deposit !== null ? mData.default_deposit : 100),
      open_time: mData.open_time?.slice(0, 5) || '10:00',
      close_time: mData.close_time?.slice(0, 5) || '20:00',
      has_break: mData.has_break ?? true,
      break_start_time: mData.break_start_time?.slice(0, 5) || '12:00',
      break_end_time: mData.break_end_time?.slice(0, 5) || '13:00',
      closed_days: mData.closed_days || [],
      branch_name: mData.branch_name || 'สาขาหลัก (Main Branch)',
      branch_address: mData.branch_address || '',
      branch_phone: mData.branch_phone || '',
      slot_interval_min: String(mData.slot_interval_min || 30),
      enabled_services: (
        Array.isArray(mData.enabled_services) && mData.enabled_services.length > 0
          ? mData.enabled_services
          : ['grooming']
      ) as ('grooming' | 'boarding')[],
      line_notify_token: mData.line_notify_token || '',
    }
    setSettingsForm(nextSettingsForm)
    setSavedSettingsForm(nextSettingsForm)

    const loadedBranches = res.branches || []
    setBranches(loadedBranches)
    setSelectedBranchId((prev) =>
      prev && loadedBranches.some((b) => b.id === prev) ? prev : loadedBranches[0]?.id || ''
    )
    setStaffList(res.staff || [])
    setLoading(false)
  }

  // Keep inline branch form synced to selected branch
  useEffect(() => {
    const active = branches.find((b) => b.id === selectedBranchId) || branches[0]
    if (!active) return
    setBranchForm({
      id: active.id,
      name: active.name || '',
      phone: active.phone || '',
      address: active.address || '',
      promptpay_id: active.promptpay_id || '',
      promptpay_name: active.promptpay_name || '',
      open_time: (active.open_time || merchant?.open_time || '10:00').slice(0, 5),
      close_time: (active.close_time || merchant?.close_time || '20:00').slice(0, 5),
    })
  }, [selectedBranchId, branches, merchant?.open_time, merchant?.close_time])

  // Handle Delete Entire Shop
  async function handleDeleteShop() {
    if (!merchant) return
    setIsDeletingShop(true)
    try {
      const res = await deleteMerchantAction(merchant.id, slug)
      if (res.success) {
        toast.success(lang === 'th' ? `ลบร้านค้า "${merchant.name}" เรียบร้อยแล้ว` : `Shop "${merchant.name}" deleted successfully`)
        setIsDeleteShopModalOpen(false)
        router.push('/shops')
      } else {
        toast.error(res.error || 'เกิดข้อผิดพลาดในการลบร้านค้า')
      }
    } finally {
      setIsDeletingShop(false)
    }
  }

  // Handle PIN Login
  async function handleVerifyPin(e: React.FormEvent) {
    e.preventDefault()
    setVerifyingPin(true)
    setPinError(null)

    const res = await verifyMerchantPinAction(slug, pinInput)
    setVerifyingPin(false)

    if (!res.success) {
      setPinError(res.error || 'รหัส PIN ไม่ถูกต้อง')
      return
    }

    setIsAuthenticated(true)
    await loadSettingsData()
  }

  // Handle LINE Login on Desktop / Web
  const [loggingInWithLine, setLoggingInWithLine] = useState(false)
  async function handleLineLogin() {
    try {
      setLoggingInWithLine(true)
      const { loginWithLine } = await import('@/lib/liff')
      await loginWithLine()
    } catch (err: unknown) {
      setLoggingInWithLine(false)
      const msg = err instanceof Error ? err.message : String(err)
      toast.error('ไม่สามารถเปิดหน้า LINE Login ได้: ' + msg)
    }
  }

  // Handle Logout
  async function handleLogout() {
    await logoutMerchantAction(slug)
    localStorage.removeItem('pawsoon_admin_line_profile')
    setIsAuthenticated(false)
  }

  // Handle Save Settings (per-card dirty-tracked saves)
  async function handleSaveSettings(e: React.FormEvent, section?: 'shop' | 'rules') {
    e.preventDefault()
    if (!merchant) return

    if (section === 'shop') setSavingShop(true)
    if (section === 'rules') setSavingRules(true)
    try {
      const res = await updateMerchantSettingsAction({
        merchantId: merchant.id,
        merchantSlug: slug,
        name: settingsForm.name,
        logo_url: settingsForm.logo_url || null,
        phone: settingsForm.phone,
        promptpay_id: settingsForm.promptpay_id,
        promptpay_name: settingsForm.promptpay_name,
        default_deposit: Number(settingsForm.default_deposit),
        open_time: `${settingsForm.open_time}:00`,
        close_time: `${settingsForm.close_time}:00`,
        has_break: settingsForm.has_break,
        break_start_time: settingsForm.has_break ? `${settingsForm.break_start_time}:00` : null,
        break_end_time: settingsForm.has_break ? `${settingsForm.break_end_time}:00` : null,
        closed_days: settingsForm.closed_days,
        slot_interval_min: Number(settingsForm.slot_interval_min),
        enabled_services: settingsForm.enabled_services,
        line_notify_token: settingsForm.line_notify_token,
      })

      if (res.success) {
        toast.success(t('settingsSaved'))
        await loadSettingsData()
      } else {
        toast.error(res.error || 'เกิดข้อผิดพลาดในการบันทึก')
      }
    } finally {
      if (section === 'shop') setSavingShop(false)
      if (section === 'rules') setSavingRules(false)
    }
  }

  // Handle inline Save for currently selected branch
  async function handleSaveInlineBranch(e: React.FormEvent) {
    e.preventDefault()
    const targetBranch = branches.find((b) => b.id === selectedBranchId) || branches[0]
    if (!merchant || !targetBranch) return
    if (!branchForm.name.trim()) {
      toast.error('กรุณากรอกชื่อสาขา')
      return
    }

    setSavingBranchInline(true)
    try {
      const res = await saveBranchAction({
        id: targetBranch.id,
        merchantId: merchant.id,
        merchantSlug: slug,
        name: branchForm.name,
        address: branchForm.address || undefined,
        phone: branchForm.phone || undefined,
        promptpay_id: branchForm.promptpay_id || undefined,
        promptpay_name: branchForm.promptpay_name || undefined,
        open_time: branchForm.open_time || '10:00',
        close_time: branchForm.close_time || '20:00',
        has_break: targetBranch.has_break ?? true,
        break_start_time: targetBranch.break_start_time || '12:00',
        break_end_time: targetBranch.break_end_time || '13:00',
        closed_days: targetBranch.closed_days || [],
        is_active: targetBranch.is_active ?? true,
      })

      if (res.success) {
        toast.success(t('settingsSaved'))
        await loadSettingsData()
      } else {
        toast.error(res.error || 'เกิดข้อผิดพลาด')
      }
    } finally {
      setSavingBranchInline(false)
    }
  }

  // Handle Save Branch
  async function handleSaveBranch(e: React.FormEvent) {
    e.preventDefault()
    if (!merchant || !editingBranch) return
    if (!editingBranch.name?.trim()) {
      toast.error('กรุณากรอกชื่อสาขา')
      return
    }

    const res = await saveBranchAction({
      id: editingBranch.id,
      merchantId: merchant.id,
      merchantSlug: slug,
      name: editingBranch.name,
      address: editingBranch.address || undefined,
      phone: editingBranch.phone || undefined,
      promptpay_id: editingBranch.promptpay_id || undefined,
      promptpay_name: editingBranch.promptpay_name || undefined,
      open_time: editingBranch.open_time || '10:00',
      close_time: editingBranch.close_time || '20:00',
      has_break: editingBranch.has_break ?? true,
      break_start_time: editingBranch.break_start_time || '12:00',
      break_end_time: editingBranch.break_end_time || '13:00',
      closed_days: editingBranch.closed_days || [],
      is_active: editingBranch.is_active ?? true,
    })

    if (res.success) {
      toast.success(t('settingsSaved'))
      setIsBranchModalOpen(false)
      setEditingBranch(null)
      loadSettingsData()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาด')
    }
  }

  // Handle Delete Branch
  async function handleDeleteBranch(branchId: string) {
    if (confirm('ต้องการลบสาขานี้หรือไม่?')) {
      const res = await deleteBranchAction(branchId, slug)
      if (res.success) {
        toast.success(t('delete'))
        loadSettingsData()
      } else {
        toast.error(res.error || 'เกิดข้อผิดพลาด')
      }
    }
  }

  // Open Add New Branch modal with defaults from shop
  function handleOpenNewBranch() {
    if (!merchant) return
    setEditingBranch({
      open_time: merchant.open_time || '10:00',
      close_time: merchant.close_time || '20:00',
      has_break: merchant.has_break ?? true,
      break_start_time: merchant.break_start_time || '12:00',
      break_end_time: merchant.break_end_time || '13:00',
      closed_days: merchant.closed_days || [],
      is_active: true,
    })
    setIsBranchModalOpen(true)
  }

  if (loading || isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-primary/10 flex items-center justify-center p-4">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-primary/10 text-stone-900 dark:text-stone-100 flex flex-col justify-center items-center p-4 font-sans antialiased">
        <div className="max-w-md w-full bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-3xl p-8 shadow-sm space-y-6">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 flex items-center justify-center mx-auto">
              <KeyRound className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-extrabold text-stone-900 dark:text-white">เข้าสู่ระบบหลังร้าน</h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">กรุณากรอกรหัส PIN 4 หลัก เพื่อจัดการร้านค้า</p>
          </div>

          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div>
              <input
                type="password"
                maxLength={6}
                autoFocus
                pattern="[0-9]*"
                inputMode="numeric"
                placeholder="••••"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                className="w-full text-center tracking-[0.5em] text-2xl font-bold py-3 bg-stone-50 dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-2xl text-stone-900 dark:text-white"
              />
              {pinError && <p className="text-xs text-rose-500 text-center mt-2 font-medium">{pinError}</p>}
            </div>

            <button
              type="submit"
              disabled={pinInput.length < 4 || verifyingPin}
              className="w-full py-3 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition active:scale-98 shadow-2xs cursor-pointer"
            >
              {verifyingPin ? 'กำลังตรวจสอบ...' : (lang === 'th' ? 'เข้าสู่ระบบด้วยรหัส PIN' : 'Sign in with PIN')}
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
            <span className="bg-white dark:bg-stone-900 px-3 text-[11px] font-semibold text-stone-400 dark:text-stone-500 uppercase tracking-wider">
              {lang === 'th' ? 'หรือ' : 'OR'}
            </span>
            <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
          </div>

          {/* LINE Login Button */}
          <button
            type="button"
            onClick={handleLineLogin}
            disabled={loggingInWithLine}
            className="w-full py-3 bg-[#06C755] hover:bg-[#05b34c] active:bg-[#049f43] text-white font-bold rounded-2xl transition shadow-md shadow-[#06C755]/20 active:scale-98 cursor-pointer text-xs sm:text-sm flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            {loggingInWithLine ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>กำลังเชื่อมต่อ LINE...</span>
              </span>
            ) : (
              <>
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M24 10.304c0-5.369-5.383-9.738-12-9.738-6.616 0-12 4.369-12 9.738 0 4.814 4.269 8.846 10.035 9.608.391.082.922.258 1.057.592.122.303.079.778.039 1.085l-.171 1.027c-.053.303-.242 1.186 1.039.647 1.281-.54 6.911-4.069 9.428-6.967 1.739-1.907 2.573-3.844 2.573-5.292z" />
                </svg>
                <span>{lang === 'th' ? 'เข้าสู่ระบบด้วย LINE' : 'Log in with LINE'}</span>
              </>
            )}
          </button>

          <div className="pt-2 text-center">
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              {lang === 'th'
                ? 'เข้าสู่ระบบสะดวกด้วยการสแกน QR Code ผ่านแอป LINE บนมือถือ'
                : 'Scan QR code with your LINE app to log in instantly'}
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (!merchant) return null

  const selectedBranch =
    branches.find((b) => b.id === selectedBranchId) || branches[0] || null
  const telemetryStaffCount = selectedBranch
    ? staffList.filter((s) => s.branch_id === selectedBranch.id).length
    : staffList.length
  const telemetryOpenTime = (selectedBranch?.open_time || settingsForm.open_time || '10:00').slice(0, 5)
  const telemetryCloseTime = (selectedBranch?.close_time || settingsForm.close_time || '20:00').slice(0, 5)

  const isShopProfileDirty = Boolean(
    savedSettingsForm && (
      settingsForm.name !== savedSettingsForm.name ||
      settingsForm.phone !== savedSettingsForm.phone ||
      settingsForm.promptpay_id !== savedSettingsForm.promptpay_id ||
      settingsForm.promptpay_name !== savedSettingsForm.promptpay_name ||
      [...settingsForm.enabled_services].sort().join(',') !==
        [...savedSettingsForm.enabled_services].sort().join(',')
    )
  )

  const isBranchDirty = Boolean(
    selectedBranch && (
      branchForm.name !== (selectedBranch.name || '') ||
      branchForm.phone !== (selectedBranch.phone || '') ||
      branchForm.address.trim() !== (selectedBranch.address || '').trim() ||
      branchForm.promptpay_id !== (selectedBranch.promptpay_id || '') ||
      branchForm.promptpay_name !== (selectedBranch.promptpay_name || '') ||
      branchForm.open_time !== (selectedBranch.open_time || merchant.open_time || '10:00').slice(0, 5) ||
      branchForm.close_time !== (selectedBranch.close_time || merchant.close_time || '20:00').slice(0, 5)
    )
  )

  const isRulesDirty = Boolean(
    savedSettingsForm && (
      [...settingsForm.closed_days].sort((a, b) => a - b).join(',') !==
        [...savedSettingsForm.closed_days].sort((a, b) => a - b).join(',') ||
      settingsForm.has_break !== savedSettingsForm.has_break ||
      settingsForm.break_start_time !== savedSettingsForm.break_start_time ||
      settingsForm.break_end_time !== savedSettingsForm.break_end_time ||
      settingsForm.default_deposit !== savedSettingsForm.default_deposit ||
      settingsForm.slot_interval_min !== savedSettingsForm.slot_interval_min
    )
  )

  function resetShopProfile() {
    if (!savedSettingsForm) return
    setSettingsForm((prev) => ({
      ...prev,
      name: savedSettingsForm.name,
      phone: savedSettingsForm.phone,
      promptpay_id: savedSettingsForm.promptpay_id,
      promptpay_name: savedSettingsForm.promptpay_name,
      enabled_services: savedSettingsForm.enabled_services,
    }))
  }

  function resetInlineBranch() {
    if (!selectedBranch || !merchant) return
    setBranchForm({
      id: selectedBranch.id,
      name: selectedBranch.name || '',
      phone: selectedBranch.phone || '',
      address: selectedBranch.address || '',
      promptpay_id: selectedBranch.promptpay_id || '',
      promptpay_name: selectedBranch.promptpay_name || '',
      open_time: (selectedBranch.open_time || merchant.open_time || '10:00').slice(0, 5),
      close_time: (selectedBranch.close_time || merchant.close_time || '20:00').slice(0, 5),
    })
  }

  function resetRules() {
    if (!savedSettingsForm) return
    setSettingsForm((prev) => ({
      ...prev,
      closed_days: savedSettingsForm.closed_days,
      has_break: savedSettingsForm.has_break,
      break_start_time: savedSettingsForm.break_start_time,
      break_end_time: savedSettingsForm.break_end_time,
      default_deposit: savedSettingsForm.default_deposit,
      slot_interval_min: savedSettingsForm.slot_interval_min,
    }))
  }

  const branchDropdownOptions = branches.map((b) => ({
    value: b.id,
    label: b.name,
    sublabel: b.phone || b.address || undefined,
    icon: <Building2 className="w-4 h-4 text-stone-400" strokeWidth={1.5} />,
  }))

  const copyBookingLink = () => {
    const bookUrl = `${window.location.origin}/${slug}/book`
    navigator.clipboard.writeText(bookUrl)
    setCopiedLink(true)
    toast.success(lang === 'th' ? 'คัดลอกลิงก์จองคิวเรียบร้อยแล้ว!' : 'Booking link copied to clipboard!')
    setTimeout(() => setCopiedLink(false), 2000)
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 pb-16 sm:pb-0 transition-colors font-sans antialiased">
      {/* DESKTOP LEFT SIDEBAR */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-40 bg-[#F5F0E8] dark:bg-[#1A1714] border-r border-stone-900/8 dark:border-stone-100/8">
        <div className="h-16 px-5 flex items-center border-b border-stone-900/8 dark:border-stone-100/8">
          <Link href="/" aria-label="กลับสู่หน้าแรก PawSoon" className="inline-flex items-center rounded-lg">
            <PawSoonLogo size="md" />
          </Link>
        </div>

        <nav aria-label="Dashboard Navigation" className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          <Link
            href={`/${slug}/dashboard?tab=bookings`}
            className="w-full h-11 flex items-center gap-3 px-3.5 rounded-xl text-sm text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 transition-colors border border-transparent"
          >
            <CalendarIcon className="w-4 h-4 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
            <span className="truncate">{t('tabBookings')}</span>
          </Link>

          <Link
            href={`/${slug}/dashboard?tab=block-slots`}
            className="w-full h-11 flex items-center gap-3 px-3.5 rounded-xl text-sm text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 transition-colors border border-transparent"
          >
            <Lock className="w-4 h-4 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
            <span className="truncate">{t('tabBlockSlots')}</span>
          </Link>

          <Link
            href={`/${slug}/dashboard?tab=services`}
            className="w-full h-11 flex items-center gap-3 px-3.5 rounded-xl text-sm text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 transition-colors border border-transparent"
          >
            <Users className="w-4 h-4 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
            <span className="truncate">{lang === 'th' ? 'ช่าง และบริการ' : 'Staff & Services'}</span>
          </Link>

          <div className="pt-3 mt-3 border-t border-stone-900/8 dark:border-stone-100/8">
            <Link
              href={`/${slug}/settings`}
              className="w-full h-11 flex items-center gap-3 px-3.5 rounded-xl text-sm bg-white dark:bg-[#24201C] text-stone-900 dark:text-stone-100 font-medium border border-stone-900/8 dark:border-stone-100/8 shadow-[0_1px_2px_rgba(28,25,23,0.05)]"
            >
              <Settings className="w-4 h-4 shrink-0 text-[#C2410C] dark:text-[#FB923C]" strokeWidth={1.5} />
              <span className="truncate">{lang === 'th' ? 'ตั้งค่าร้าน & แพ็กเกจ' : 'Settings & Plans'}</span>
            </Link>
          </div>
        </nav>

        <div className="p-4 border-t border-stone-900/8 dark:border-stone-100/8 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="h-11 flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 transition-colors cursor-pointer"
            >
              <Globe className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
              <span>{lang === 'th' ? 'TH' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="h-11 flex items-center justify-center gap-2 px-3 rounded-xl text-xs font-medium text-stone-600 dark:text-stone-300 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
              ) : (
                <Sun className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
              )}
              <span>{theme === 'dark' ? (lang === 'th' ? 'มืด' : 'Dark') : (lang === 'th' ? 'สว่าง' : 'Light')}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-1 pt-3 border-t border-stone-900/8 dark:border-stone-100/8">
            <div className="flex items-center gap-2.5 min-w-0">
              {lineProfile?.pictureUrl ? (
                <img
                  src={lineProfile.pictureUrl}
                  alt={lineProfile.displayName || 'LINE Profile'}
                  className="w-9 h-9 rounded-xl object-cover shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center font-medium text-xs shrink-0">
                  {lineProfile?.displayName ? lineProfile.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" strokeWidth={1.5} />}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">
                  {lineProfile?.displayName || merchant?.name || 'Admin'}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] shrink-0" aria-hidden="true" />
                  <span className="text-xs text-stone-500 dark:text-stone-400 truncate">
                    {lineProfile ? 'LINE Connected' : merchant?.line_user_id ? 'LINE Linked' : 'Signed In'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="ออกจากระบบ"
              title="ออกจากระบบ"
              className="w-9 h-9 rounded-xl text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE / TABLET HEADER */}
      <header
        className={`lg:hidden fixed top-0 inset-x-0 z-40 transition-[background-color,border-color,box-shadow] duration-200 ${
          isScrolled
            ? 'bg-[#FAF7F2]/92 dark:bg-[#161412]/92 backdrop-blur-md border-b border-stone-900/10 dark:border-stone-100/10 shadow-[0_4px_20px_-12px_rgba(28,25,23,0.12)]'
            : 'bg-transparent border-b border-transparent'
        }`}
      >
        <div
          className={`w-full px-[var(--gutter-x)] flex items-center justify-between gap-3 transition-[height] duration-200 ${
            isScrolled ? 'h-16' : 'h-20'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" aria-label="กลับสู่หน้าแรก PawSoon" className="shrink-0 rounded-lg">
              <PawSoonLogo size={isScrolled ? 'md' : 'lg'} />
            </Link>
            <span className="h-4 w-px bg-stone-900/12 dark:bg-stone-100/12 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-stone-800 dark:text-stone-200 truncate font-heading">
              {merchant.name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/${slug}/dashboard`}
              className="w-11 h-11 rounded-xl bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] text-stone-700 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 flex items-center justify-center shrink-0 transition-colors"
              title="กลับหน้าแดชบอร์ด"
              aria-label="กลับหน้าแดชบอร์ด"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
            </Link>

            <button
              type="button"
              onClick={copyBookingLink}
              aria-label={lang === 'th' ? 'คัดลอกลิงก์จองคิว' : 'Copy Booking Link'}
              className={`w-11 h-11 rounded-xl border transition-colors shrink-0 flex items-center justify-center cursor-pointer ${
                copiedLink
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border-teal-700/30 dark:border-teal-400/30'
                  : 'bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] text-stone-700 dark:text-stone-200 border-stone-900/12 dark:border-stone-100/12'
              }`}
            >
              {copiedLink ? <Check className="w-4 h-4" strokeWidth={1.5} /> : <Copy className="w-4 h-4" strokeWidth={1.5} />}
            </button>

            {/* Profile Dropdown Menu */}
            <div className="relative shrink-0" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="w-11 h-11 rounded-xl bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 transition-colors flex items-center justify-center cursor-pointer"
                aria-label="User Profile Menu"
              >
                {lineProfile?.pictureUrl ? (
                  <img
                    src={lineProfile.pictureUrl}
                    alt={lineProfile.displayName || 'LINE Profile'}
                    className="w-8 h-8 rounded-lg object-cover"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-[#0F766E] text-white flex items-center justify-center font-medium text-xs">
                    {lineProfile?.displayName ? lineProfile.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" strokeWidth={1.5} />}
                  </div>
                )}
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 5, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 3, scale: 0.96 }}
                    transition={{ duration: 0.12, ease: 'easeOut' }}
                    className="absolute right-0 top-full mt-2 w-60 max-w-[90vw] bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl shadow-xl z-50 p-2 text-stone-800 dark:text-stone-200 divide-y divide-stone-900/8 dark:divide-stone-100/8"
                  >
                    <div className="px-2 py-2 mb-1">
                      <div className="flex items-center gap-2.5">
                        {lineProfile?.pictureUrl ? (
                          <img
                            src={lineProfile.pictureUrl}
                            alt={lineProfile.displayName || 'LINE Profile'}
                            className="w-9 h-9 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center font-medium text-sm shrink-0">
                            {lineProfile?.displayName ? lineProfile.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" strokeWidth={1.5} />}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {lineProfile?.displayName || merchant?.name || 'Admin'}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] shrink-0" aria-hidden="true" />
                            <span className="text-xs text-stone-500 dark:text-stone-400 truncate">
                              {lineProfile ? 'LINE Connected' : merchant?.line_user_id ? 'LINE Linked' : 'Signed In'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-1 space-y-1">
                      <button
                        type="button"
                        onClick={copyBookingLink}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Share2 className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'แชร์ลิงก์จองคิว' : 'Share Booking Link'}</span>
                        </div>
                        {copiedLink ? (
                          <span className="text-[11px] font-medium text-[#0F766E] dark:text-[#2DD4BF]">คัดลอกแล้ว</span>
                        ) : null}
                      </button>

                      <button
                        type="button"
                        onClick={toggleLang}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'ภาษา (Language)' : 'Language'}</span>
                        </div>
                        <span className="text-xs font-mono text-stone-500">{lang === 'th' ? 'TH' : 'EN'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          {theme === 'dark' ? <Sun className="w-4 h-4 text-stone-500" strokeWidth={1.5} /> : <Moon className="w-4 h-4 text-stone-500" strokeWidth={1.5} />}
                          <span>{theme === 'dark' ? (lang === 'th' ? 'โหมดสว่าง' : 'Light Mode') : (lang === 'th' ? 'โหมดมืด' : 'Dark Mode')}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false)
                          handleLogout()
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" strokeWidth={1.5} />
                        <span>ออกจากระบบ</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>

      <div className="lg:pl-64 min-h-screen flex flex-col">
        {/* DESKTOP OPERATIONAL TOP BAR */}
        <div className="hidden lg:flex sticky top-0 z-30 h-16 px-[var(--gutter-x)] items-center justify-between gap-4 bg-[#FAF7F2]/92 dark:bg-[#161412]/92 backdrop-blur-md border-b border-stone-900/8 dark:border-stone-100/8">
          <div className="min-w-0">
            <h1 className="text-base font-semibold text-stone-900 dark:text-stone-100 font-heading truncate">
              {activeTab === 'shop'
                ? (lang === 'th' ? 'ตั้งค่าร้านค้า & สาขา' : 'Shop & Branch Settings')
                : (lang === 'th' ? 'แพ็กเกจ & บิลลิ่ง' : 'Plans & Billing')}
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
              {merchant.name}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Tabs<'shop' | 'billing'>
              ariaLabel={lang === 'th' ? 'เมนูตั้งค่าร้าน' : 'Settings Navigation'}
              size="md"
              value={activeTab}
              onChange={(tab) => setActiveTab(tab)}
              items={[
                {
                  id: 'shop',
                  label: lang === 'th' ? 'ตั้งค่าร้านค้า & สาขา' : 'Shop & Branches',
                  icon: <Settings className="w-4 h-4" strokeWidth={1.5} />,
                },
                {
                  id: 'billing',
                  label: lang === 'th' ? 'แพ็กเกจ & บิลลิ่ง' : 'Plans & Billing',
                  icon: <CreditCard className="w-4 h-4" strokeWidth={1.5} />,
                },
              ]}
            />

            {branches.length > 0 && (
              <CustomDropdown
                size="md"
                value={selectedBranch?.id || ''}
                onChange={(val) => setSelectedBranchId(val)}
                prefixIcon={<Building2 className="w-4 h-4 text-stone-500 shrink-0" strokeWidth={1.5} />}
                dropdownWidth="w-60"
                options={branchDropdownOptions}
              />
            )}

            <button
              type="button"
              onClick={copyBookingLink}
              className={`h-11 px-4 rounded-xl border text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                copiedLink
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border-teal-700/30 dark:border-teal-400/30'
                  : 'bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] text-stone-700 dark:text-stone-200 border-stone-900/12 dark:border-stone-100/12'
              }`}
            >
              {copiedLink ? <Check className="w-4 h-4" strokeWidth={1.5} /> : <Copy className="w-4 h-4" strokeWidth={1.5} />}
              <span>{copiedLink ? (lang === 'th' ? 'คัดลอกแล้ว' : 'Copied') : (lang === 'th' ? 'คัดลอกลิงก์จอง' : 'Copy Link')}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenNewBranch}
              className="h-11 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{lang === 'th' ? 'เพิ่มสาขาใหม่' : 'New Branch'}</span>
            </button>
          </div>
        </div>

        {/* Main Container */}
        <main className="flex-1 ps-app-main pt-24 lg:pt-[var(--app-y)] pb-20 sm:pb-[var(--app-y)] ps-stack">
          {/* Tablet-Only Tab Bar */}
          <div className="hidden sm:flex lg:hidden items-center justify-between gap-3">
            <Tabs<'shop' | 'billing'>
              ariaLabel={lang === 'th' ? 'เมนูตั้งค่าร้าน' : 'Settings Navigation'}
              size="md"
              value={activeTab}
              onChange={(tab) => setActiveTab(tab)}
              items={[
                {
                  id: 'shop',
                  label: lang === 'th' ? 'ตั้งค่าร้านค้า & สาขา' : 'Shop & Branches',
                  icon: <Settings className="w-4 h-4" strokeWidth={1.5} />,
                },
                {
                  id: 'billing',
                  label: lang === 'th' ? 'แพ็กเกจ & บิลลิ่ง' : 'Plans & Billing',
                  icon: <CreditCard className="w-4 h-4" strokeWidth={1.5} />,
                },
              ]}
            />
            <button
              type="button"
              onClick={handleOpenNewBranch}
              className="h-11 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{lang === 'th' ? 'เพิ่มสาขาใหม่' : 'New Branch'}</span>
            </button>
          </div>

          {/* TAB 1: SHOP & BRANCH SETTINGS */}
          {activeTab === 'shop' && (
            <div className="ps-stack w-full">
              {/* Unified Telemetry Bar (matching Dashboard & Billing) */}
              <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
                {/* 1. Enabled Services */}
                <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                      {lang === 'th' ? 'บริการที่เปิดใช้งาน' : 'Enabled Services'}
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl font-semibold text-stone-900 dark:text-stone-100 font-heading tabular-nums leading-tight">
                        {settingsForm.enabled_services.length}
                      </span>
                      <span className="text-xs text-stone-400 dark:text-stone-500">
                        {lang === 'th' ? 'บริการ' : 'active'}
                      </span>
                    </div>
                  </div>
                  <div className="flex sm:flex-col sm:items-end gap-1.5 sm:gap-0.5 shrink-0 text-xs">
                    {settingsForm.enabled_services.includes('grooming') && (
                      <span className="text-stone-500 dark:text-stone-400">{lang === 'th' ? 'อาบน้ำ' : 'Grooming'}</span>
                    )}
                    {settingsForm.enabled_services.includes('boarding') && (
                      <span className="text-stone-500 dark:text-stone-400">{lang === 'th' ? 'รับฝาก' : 'Boarding'}</span>
                    )}
                  </div>
                </div>

                {/* 2. Branches & Staff */}
                <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                      {selectedBranch ? selectedBranch.name : (lang === 'th' ? 'สาขา & ทีมงาน' : 'Branches & Staff')}
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl font-semibold text-[#0F766E] dark:text-[#2DD4BF] font-heading tabular-nums leading-tight">
                        {selectedBranch ? telemetryStaffCount : branches.length}
                      </span>
                      <span className="text-xs text-stone-400 dark:text-stone-500">
                        {selectedBranch ? (lang === 'th' ? 'ช่าง' : 'staff') : (lang === 'th' ? 'สาขา' : 'branches')}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end gap-0.5 shrink-0 text-xs tabular-nums">
                    <span className="text-stone-500 dark:text-stone-400">
                      {selectedBranch
                        ? (lang === 'th' ? `จาก ${branches.length} สาขา` : `of ${branches.length} branches`)
                        : (lang === 'th' ? `${staffList.length} ช่าง` : `${staffList.length} staff`)}
                    </span>
                  </div>
                </div>

                {/* 3. Default Deposit & Slot Interval */}
                <div className="px-4 sm:px-5 py-3.5 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                      {lang === 'th' ? 'มัดจำเริ่มต้น' : 'Default Deposit'}
                    </div>
                    <div className="text-2xl font-semibold text-stone-900 dark:text-stone-100 font-heading tabular-nums leading-tight mt-0.5">
                      ฿{Number(settingsForm.default_deposit || 0).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end gap-0.5 shrink-0 text-xs tabular-nums">
                    <span className="text-stone-500 dark:text-stone-400">
                      {lang === 'th' ? `ทุก ${settingsForm.slot_interval_min} นาที` : `Every ${settingsForm.slot_interval_min}m`}
                    </span>
                  </div>
                </div>

                {/* 4. Operating Hours */}
                <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                      {lang === 'th' ? 'เวลาทำการ' : 'Operating Hours'}
                    </div>
                    <div className="text-lg font-semibold text-stone-900 dark:text-stone-100 font-mono tabular-nums leading-tight mt-1">
                      {telemetryOpenTime}–{telemetryCloseTime}
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end gap-0.5 shrink-0 text-xs tabular-nums">
                    {settingsForm.has_break ? (
                      <span className="text-stone-500 dark:text-stone-400 font-mono">
                        {lang === 'th'
                          ? `พัก ${(settingsForm.break_start_time || '12:00').slice(0, 5)}–${(settingsForm.break_end_time || '13:00').slice(0, 5)}`
                          : `Break ${(settingsForm.break_start_time || '12:00').slice(0, 5)}–${(settingsForm.break_end_time || '13:00').slice(0, 5)}`}
                      </span>
                    ) : settingsForm.closed_days.length > 0 ? (
                      <span className="text-stone-500 dark:text-stone-400">
                        {lang === 'th' ? `หยุด ${settingsForm.closed_days.length} วัน/สัปดาห์` : `${settingsForm.closed_days.length} day(s) off`}
                      </span>
                    ) : (
                      <span className="text-stone-400 dark:text-stone-500">
                        {lang === 'th' ? 'เปิดทุกวัน' : 'Open daily'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 1: Shop Profile, PromptPay & Enabled Services */}
              <form
                onSubmit={(e) => handleSaveSettings(e, 'shop')}
                className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-900/8 dark:border-stone-100/8">
                  <div>
                    <h3 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Settings className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                      <span>{lang === 'th' ? 'ข้อมูลร้านค้า & พร้อมเพย์' : 'Shop Info & PromptPay'}</span>
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {lang === 'th' ? 'รูปโปรไฟล์ร้าน ชื่อ เบอร์โทร บัญชีพร้อมเพย์ และบริการที่เปิดรับจอง' : 'Profile photo, contact details, PromptPay account, and enabled services'}
                    </p>
                  </div>

                  {branches.length > 0 && (
                    <div className="lg:hidden">
                      <CustomDropdown
                        size="md"
                        value={selectedBranch?.id || ''}
                        onChange={(val) => setSelectedBranchId(val)}
                        prefixIcon={<Building2 className="w-4 h-4 text-stone-500 shrink-0" strokeWidth={1.5} />}
                        dropdownWidth="w-60"
                        options={branchDropdownOptions}
                      />
                    </div>
                  )}
                </div>

                {/* Compact Logo Row */}
                <div className="bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="relative group shrink-0">
                      {settingsForm.logo_url || merchant?.logo_url ? (
                        <img
                          src={resolveMediaUrl(settingsForm.logo_url || merchant?.logo_url) || ''}
                          alt={settingsForm.name}
                          className="w-14 h-14 aspect-square rounded-xl object-cover border border-stone-900/10 dark:border-stone-100/10 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 aspect-square rounded-xl bg-white dark:bg-[#1E1B18] text-stone-400 flex items-center justify-center border border-stone-900/10 dark:border-stone-100/10 shrink-0">
                          <Store className="w-6 h-6" strokeWidth={1.5} />
                        </div>
                      )}
                      {uploadingLogo && (
                        <div className="absolute inset-0 bg-black/60 rounded-xl flex items-center justify-center text-white">
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                        <Camera className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                        <span>{t('shopLogoLabel')}</span>
                      </h4>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 max-w-md">
                        {lang === 'th'
                          ? 'แสดงในหน้าจองคิวลูกค้า ตั๋วคิว และแดชบอร์ด (JPG, PNG สูงสุด 5MB)'
                          : 'Shown on booking, ticket, and dashboard pages (JPG, PNG up to 5MB)'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/jpg"
                      onChange={handleLogoUpload}
                      disabled={uploadingLogo}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingLogo}
                      onClick={() => logoInputRef.current?.click()}
                      className="w-full sm:w-auto h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] text-stone-800 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                      <span>{uploadingLogo ? t('uploadingLogo') : t('uploadLogoBtn')}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <FloatingInput
                    type="text"
                    required
                    label={t('shopName')}
                    value={settingsForm.name}
                    onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })}
                  />

                  <FloatingInput
                    type="text"
                    label={t('shopPhone')}
                    value={settingsForm.phone}
                    onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                    inputClassName="font-mono tabular-nums"
                  />

                  <FloatingInput
                    type="text"
                    required
                    label={t('promptpayNumber')}
                    value={settingsForm.promptpay_id}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promptpay_id: e.target.value })}
                    inputClassName="font-mono tabular-nums"
                  />

                  <FloatingInput
                    type="text"
                    label={t('promptpayAccountName')}
                    value={settingsForm.promptpay_name}
                    onChange={(e) => setSettingsForm({ ...settingsForm, promptpay_name: e.target.value })}
                  />
                </div>

                {/* Enabled Services Toggle */}
                <div className="space-y-2.5 pt-4 border-t border-stone-900/8 dark:border-stone-100/8">
                  <label className="text-sm font-semibold text-stone-900 dark:text-stone-100 block">
                    {lang === 'th' ? 'บริการที่เปิดใช้งาน (อย่างน้อย 1 บริการ)' : 'Enabled Services (at least 1)'}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        id: 'grooming' as const,
                        icon: Scissors,
                        title: lang === 'th' ? 'อาบน้ำ - ตัดขน' : 'Grooming',
                        desc: lang === 'th' ? 'จองคิวเป็นรอบเวลาตามช่าง' : 'Time-slot appointments',
                      },
                      {
                        id: 'boarding' as const,
                        icon: Home,
                        title: lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Pet Boarding',
                        desc: lang === 'th' ? 'ค้างคืนหรือ Daycare ตามจำนวนห้อง' : 'Overnight & daycare rooms',
                      },
                    ].map((opt) => {
                      const selected = settingsForm.enabled_services.includes(opt.id)
                      const Icon = opt.icon
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            setSettingsForm((prev) => {
                              if (prev.enabled_services.includes(opt.id)) {
                                if (prev.enabled_services.length === 1) {
                                  toast.error(lang === 'th' ? 'ต้องเปิดใช้งานอย่างน้อย 1 บริการ' : 'At least one service must stay enabled')
                                  return prev
                                }
                                return {
                                  ...prev,
                                  enabled_services: prev.enabled_services.filter((s) => s !== opt.id),
                                }
                              }
                              return {
                                ...prev,
                                enabled_services: [...prev.enabled_services, opt.id],
                              }
                            })
                          }}
                          className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                            selected
                              ? 'bg-[#C2410C]/8 dark:bg-[#FB923C]/10 border-[#C2410C] dark:border-[#FB923C]'
                              : 'bg-[#FAF7F2]/70 dark:bg-[#161412] border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white'
                                  : 'bg-white dark:bg-[#1E1B18] text-stone-500 border border-stone-900/10 dark:border-stone-100/10'
                              }`}
                            >
                              <Icon className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">{opt.title}</div>
                              <div className="text-xs text-stone-500 dark:text-stone-400">{opt.desc}</div>
                            </div>
                          </div>
                          {selected && <Check className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C] shrink-0" strokeWidth={2.2} />}
                        </button>
                      )
                    })}
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {lang === 'th'
                      ? 'หากเปิดทั้ง 2 บริการ หน้า Dashboard และหน้าจองลูกค้าจะมีแท็บสลับให้อัตโนมัติ'
                      : 'When both are enabled, Dashboard and Booking pages show a switcher tab'}
                  </p>
                </div>

                {isShopProfileDirty && (
                  <div className="flex items-center justify-end gap-2 pt-4 border-t border-stone-900/8 dark:border-stone-100/8">
                    <button
                      type="button"
                      onClick={resetShopProfile}
                      className="h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] text-stone-700 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={savingShop}
                      className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {savingShop ? (lang === 'th' ? 'กำลังบันทึก...' : 'Saving...') : (lang === 'th' ? 'บันทึกข้อมูลร้าน' : 'Save Shop Info')}
                    </button>
                  </div>
                )}
              </form>

              {/* Card 2: Inline Branch Editor */}
              <form
                onSubmit={handleSaveInlineBranch}
                className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-900/8 dark:border-stone-100/8">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-stone-500 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">
                        {selectedBranch
                          ? (lang === 'th' ? `ข้อมูลสาขา: ${selectedBranch.name}` : `Branch: ${selectedBranch.name}`)
                          : (lang === 'th' ? 'สาขาของร้าน' : 'Branches')}
                      </span>
                      {selectedBranch && (
                        <span className="text-xs font-mono text-[#0F766E] dark:text-[#2DD4BF] tabular-nums shrink-0">
                          {telemetryStaffCount} ช่าง
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {lang === 'th' ? 'แก้ไขชื่อ เบอร์โทร ที่ตั้ง เวลาเปิด–ปิด และพร้อมเพย์ของสาขาที่เลือกได้ทันที' : 'Edit details, hours, and PromptPay directly for the selected branch'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {selectedBranch && (
                      <button
                        type="button"
                        onClick={() => handleDeleteBranch(selectedBranch.id)}
                        className="w-10 h-10 text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl border border-stone-900/10 dark:border-stone-100/10 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center justify-center cursor-pointer"
                        title={t('delete')}
                        aria-label={t('delete')}
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenNewBranch}
                      className="lg:hidden h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] text-stone-800 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.5} />
                      <span>{t('addNewBranchBtn')}</span>
                    </button>
                  </div>
                </div>

                {!selectedBranch ? (
                  <div className="p-6 text-center bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl space-y-3">
                    <Building2 className="w-6 h-6 text-stone-400 mx-auto" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{t('noBranchesYet')}</p>
                    <button
                      type="button"
                      onClick={handleOpenNewBranch}
                      className="h-10 px-4 bg-[#C2410C] hover:bg-[#9A3412] text-white rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.5} />
                      <span>{t('addNewBranchBtn')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <FloatingInput
                        type="text"
                        required
                        label={t('branchName')}
                        value={branchForm.name}
                        onChange={(e) => setBranchForm((prev) => ({ ...prev, name: e.target.value }))}
                      />

                      <FloatingInput
                        type="text"
                        label={t('branchPhone')}
                        value={branchForm.phone}
                        onChange={(e) => setBranchForm((prev) => ({ ...prev, phone: e.target.value }))}
                        inputClassName="font-mono tabular-nums"
                      />
                    </div>

                    <div className="pt-1">
                      <TimeRangePicker24h
                        label={`${t('openTime')} – ${t('closeTime')}`}
                        startValue={branchForm.open_time || '10:00'}
                        endValue={branchForm.close_time || '20:00'}
                        startLabel={t('openTime')}
                        endLabel={t('closeTime')}
                        onChange={(start, end) =>
                          setBranchForm((prev) => ({ ...prev, open_time: start, close_time: end }))
                        }
                      />
                    </div>

                    <ThaiAddressSelector
                      key={selectedBranch.id}
                      initialAddress={selectedBranch.address || ''}
                      onChange={(fullAddr) => setBranchForm((prev) => ({ ...prev, address: fullAddr }))}
                      lang={lang}
                    />

                    <div className="p-4 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 space-y-3">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                        <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                          {lang === 'th' ? 'บัญชีพร้อมเพย์เฉพาะสาขานี้ (ไม่บังคับ)' : 'Branch PromptPay (Optional)'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <FloatingInput
                          type="text"
                          surface="tinted"
                          label={lang === 'th' ? 'เลขพร้อมเพย์สาขา' : 'Branch PromptPay ID'}
                          value={branchForm.promptpay_id}
                          onChange={(e) => setBranchForm((prev) => ({ ...prev, promptpay_id: e.target.value }))}
                          inputClassName="font-mono tabular-nums"
                        />
                        <FloatingInput
                          type="text"
                          surface="tinted"
                          label={lang === 'th' ? 'ชื่อบัญชีพร้อมเพย์สาขา' : 'Branch Account Name'}
                          value={branchForm.promptpay_name}
                          onChange={(e) => setBranchForm((prev) => ({ ...prev, promptpay_name: e.target.value }))}
                        />
                      </div>
                    </div>

                    {isBranchDirty && (
                      <div className="flex items-center justify-end gap-2 pt-4 border-t border-stone-900/8 dark:border-stone-100/8">
                        <button
                          type="button"
                          onClick={resetInlineBranch}
                          className="h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] text-stone-700 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                        >
                          {t('cancel')}
                        </button>
                        <button
                          type="submit"
                          disabled={savingBranchInline}
                          className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {savingBranchInline ? (lang === 'th' ? 'กำลังบันทึก...' : 'Saving...') : (lang === 'th' ? 'บันทึกข้อมูลสาขา' : 'Save Branch')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </form>

              {/* Card 3: Operating Hours & Booking Rules */}
              <form
                onSubmit={(e) => handleSaveSettings(e, 'rules')}
                className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card space-y-5"
              >
                <div className="pb-4 border-b border-stone-900/8 dark:border-stone-100/8">
                  <h3 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                    <span>{lang === 'th' ? 'เวลาทำการ & กติกาการจอง' : 'Operating Hours & Booking Rules'}</span>
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    {lang === 'th' ? 'กำหนดวันหยุดประจำสัปดาห์ เวลาพัก มัดจำเริ่มต้น และช่วงห่างรอบคิว' : 'Weekly closed days, break time, default deposit, and slot interval'}
                  </p>
                </div>

                {/* Weekly Closed Days */}
                <div className="space-y-2.5">
                  <div>
                    <label className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                      {t('closedDaysTitle')}
                    </label>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {t('closedDaysDesc')}
                    </p>
                  </div>

                  <div className="grid grid-cols-7 rounded-xl border border-stone-900/12 dark:border-stone-100/12 divide-x divide-stone-900/8 dark:divide-stone-100/8 overflow-hidden bg-[#FAF7F2]/60 dark:bg-[#161412]/60">
                    {[
                      { day: 0, label: 'อา', full: 'อาทิตย์', en: 'Sun' },
                      { day: 1, label: 'จ', full: 'จันทร์', en: 'Mon' },
                      { day: 2, label: 'อ', full: 'อังคาร', en: 'Tue' },
                      { day: 3, label: 'พ', full: 'พุธ', en: 'Wed' },
                      { day: 4, label: 'พฤ', full: 'พฤหัสฯ', en: 'Thu' },
                      { day: 5, label: 'ศ', full: 'ศุกร์', en: 'Fri' },
                      { day: 6, label: 'ส', full: 'เสาร์', en: 'Sat' },
                    ].map((item) => {
                      const isClosed = settingsForm.closed_days.includes(item.day)
                      return (
                        <button
                          key={item.day}
                          type="button"
                          onClick={() => {
                            const nextClosedDays = isClosed
                              ? settingsForm.closed_days.filter((d) => d !== item.day)
                              : [...settingsForm.closed_days, item.day]
                            setSettingsForm({ ...settingsForm, closed_days: nextClosedDays })
                          }}
                          className={`h-14 px-1 text-xs font-medium flex flex-col items-center justify-center transition-colors cursor-pointer ${
                            isClosed
                              ? 'bg-rose-600 text-white font-semibold'
                              : 'bg-white dark:bg-[#1E1B18] text-stone-700 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412]'
                          }`}
                        >
                          <span>{lang === 'th' ? item.label : item.en}</span>
                          <span className={`text-[10px] mt-0.5 ${isClosed ? 'text-rose-100' : 'text-[#0F766E] dark:text-[#2DD4BF]'}`}>
                            {isClosed ? (lang === 'th' ? 'ปิด' : 'Off') : (lang === 'th' ? 'เปิด' : 'Open')}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Daily Break */}
                <div className="bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                      <Coffee className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                      <span>{t('enableDailyBreak')}</span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settingsForm.has_break}
                      aria-label={t('enableDailyBreak')}
                      onClick={() => setSettingsForm({ ...settingsForm, has_break: !settingsForm.has_break })}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        settingsForm.has_break
                          ? 'bg-[#C2410C] dark:bg-[#EA580C]'
                          : 'bg-stone-300 dark:bg-stone-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                          settingsForm.has_break ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {settingsForm.has_break && (
                    <div className="pt-1 max-w-sm">
                      <TimeRangePicker24h
                        surface="tinted"
                        label={`${t('breakStartTime')} – ${t('breakEndTime')}`}
                        startValue={settingsForm.break_start_time || '12:00'}
                        endValue={settingsForm.break_end_time || '13:00'}
                        startLabel={t('breakStartTime')}
                        endLabel={t('breakEndTime')}
                        onChange={(start, end) =>
                          setSettingsForm({ ...settingsForm, break_start_time: start, break_end_time: end })
                        }
                      />
                    </div>
                  )}
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    ระบบจะไม่เปิดให้ลูกค้าจองรอบคิวที่ตรงกับช่วงเวลาพักนี้โดยอัตโนมัติ
                  </p>
                </div>

                {/* Default Deposit & Slot Interval */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start pt-1">
                  <FloatingInput
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    required
                    label={t('defaultDepositAmount')}
                    icon={<span className="text-sm font-medium">฿</span>}
                    suffix={lang === 'th' ? 'บาท' : 'THB'}
                    value={settingsForm.default_deposit}
                    onChange={(e) => setSettingsForm({ ...settingsForm, default_deposit: e.target.value.replace(/\D/g, '') })}
                    inputClassName="font-mono tabular-nums"
                  />

                  <div>
                    <FloatingInput
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      label={t('slotInterval')}
                      suffix={lang === 'th' ? 'นาที' : 'min'}
                      value={settingsForm.slot_interval_min}
                      onChange={(e) => setSettingsForm({ ...settingsForm, slot_interval_min: e.target.value.replace(/\D/g, '') })}
                      inputClassName="font-mono tabular-nums"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {(['15', '30', '45', '60'] as const).map((mins) => {
                        const active = settingsForm.slot_interval_min === mins
                        return (
                          <button
                            key={mins}
                            type="button"
                            onClick={() => setSettingsForm({ ...settingsForm, slot_interval_min: mins })}
                            className={`h-7 px-2.5 rounded-lg text-xs tabular-nums transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#C2410C] text-white font-medium'
                                : 'bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 border border-stone-900/10 dark:border-stone-100/10'
                            }`}
                          >
                            {mins} {lang === 'th' ? 'น.' : 'm'}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>

                {isRulesDirty && (
                  <div className="flex items-center justify-end gap-2 pt-4 border-t border-stone-900/8 dark:border-stone-100/8">
                    <button
                      type="button"
                      onClick={resetRules}
                      className="h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] text-stone-700 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                    >
                      {t('cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={savingRules}
                      className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {savingRules ? (lang === 'th' ? 'กำลังบันทึก...' : 'Saving...') : (lang === 'th' ? 'บันทึกกติกาการจอง' : 'Save Booking Rules')}
                    </button>
                  </div>
                )}
              </form>

              {/* Card 4: Danger Zone */}
              <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-rose-200/80 dark:border-rose-900/50 ps-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" strokeWidth={1.5} />
                    <h4 className="text-sm font-semibold text-rose-950 dark:text-rose-200">
                      {lang === 'th' ? 'ลบร้านค้านี้ถาวร' : 'Delete Shop'}
                    </h4>
                  </div>
                  <p className="text-xs text-rose-700/80 dark:text-rose-300/70 max-w-xl leading-relaxed">
                    {lang === 'th'
                      ? 'ข้อมูลการจอง บริการ ช่าง และสาขาทั้งหมดของร้านนี้จะถูกลบถาวรและไม่สามารถกู้คืนได้'
                      : 'All booking records, services, staff, and branch data will be permanently removed.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsDeleteShopModalOpen(true)}
                  className="h-11 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-medium text-sm transition-colors cursor-pointer shrink-0 flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                  <span>{lang === 'th' ? 'ลบร้านค้านี้' : 'Delete This Shop'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: BILLING & CREDITS */}
          {activeTab === 'billing' && (
            <BillingHub
              slug={slug}
              lang={lang}
              refreshKey={billingRefreshKey}
              onUpdated={loadSettingsData}
            />
          )}
        </main>
      </div>

      {/* Branch Add/Edit Modal */}
      {/* Branch Add/Edit Modal */}
      <AnimatePresence>
        {isBranchModalOpen && editingBranch && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsBranchModalOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 overflow-y-auto"
          >
            <motion.form
              initial={{ y: '100%', opacity: 0.5, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: '100%', opacity: 0, scale: 0.98 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveBranch}
              className="w-full sm:max-w-lg bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-900/8 dark:border-stone-100/8 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 text-stone-500 flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
                      {editingBranch.id ? t('editBranchTitle') : t('addNewBranchBtn')}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {lang === 'th' ? 'กำหนดข้อมูล ที่อยู่ และเวลาทำการของสาขา' : 'Branch details, address & operating hours'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsBranchModalOpen(false)}
                  className="w-9 h-9 rounded-xl hover:bg-stone-900/5 dark:hover:bg-stone-100/5 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 flex items-center justify-center transition-colors text-xs cursor-pointer"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
                {/* Branch Name & Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <FloatingInput
                    type="text"
                    required
                    label={t('branchName')}
                    value={editingBranch.name || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                  />

                  <FloatingInput
                    type="text"
                    label={t('branchPhone')}
                    value={editingBranch.phone || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, phone: e.target.value })}
                    inputClassName="font-mono tabular-nums"
                  />
                </div>

                {/* PromptPay Info for Branch (Optional) */}
                <div className="p-4 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 space-y-3">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                    <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                      {lang === 'th' ? 'บัญชีพร้อมเพย์เฉพาะสาขานี้ (ไม่บังคับ)' : 'Branch PromptPay (Optional)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <FloatingInput
                      type="text"
                      surface="tinted"
                      label={lang === 'th' ? 'เลขพร้อมเพย์สาขา' : 'Branch PromptPay ID'}
                      value={editingBranch.promptpay_id || ''}
                      onChange={(e) => setEditingBranch({ ...editingBranch, promptpay_id: e.target.value })}
                      inputClassName="font-mono tabular-nums"
                    />
                    <FloatingInput
                      type="text"
                      surface="tinted"
                      label={lang === 'th' ? 'ชื่อบัญชีพร้อมเพย์สาขา' : 'Branch Account Name'}
                      value={editingBranch.promptpay_name || ''}
                      onChange={(e) => setEditingBranch({ ...editingBranch, promptpay_name: e.target.value })}
                    />
                  </div>
                </div>

                {/* Branch Location & Address Selector */}
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                    {t('branchAddress')}
                  </label>
                  <ThaiAddressSelector
                    initialAddress={editingBranch.address || ''}
                    onChange={(fullAddr) => setEditingBranch({ ...editingBranch, address: fullAddr })}
                    lang={lang}
                  />
                </div>

                {/* Operating Hours */}
                <div className="pt-1">
                  <TimeRangePicker24h
                    placement="top"
                    label={`${t('openTime')} – ${t('closeTime')}`}
                    startValue={editingBranch.open_time || '10:00'}
                    endValue={editingBranch.close_time || '20:00'}
                    startLabel={t('openTime')}
                    endLabel={t('closeTime')}
                    onChange={(start, end) =>
                      setEditingBranch({ ...editingBranch, open_time: start, close_time: end })
                    }
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end gap-2.5 px-5 sm:px-6 py-4 border-t border-stone-900/8 dark:border-stone-100/8 shrink-0 bg-[#FAF7F2]/50 dark:bg-[#161412]/50 safe-area-bottom">
                <button
                  type="button"
                  onClick={() => setIsBranchModalOpen(false)}
                  className="h-11 px-4 bg-white dark:bg-[#1E1B18] hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] text-stone-700 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium cursor-pointer transition-colors"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="h-11 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium cursor-pointer transition-colors flex items-center gap-2"
                >
                  <Check className="w-4 h-4" strokeWidth={1.75} />
                  <span>{t('save')}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MOBILE FIXED BOTTOM NAVIGATION BAR */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F2]/95 dark:bg-[#1E1B18]/95 backdrop-blur-md border-t border-stone-900/10 dark:border-stone-100/10 px-2 py-1.5 safe-area-bottom">
        <div className="grid grid-cols-3 gap-1 items-center justify-around">
          <Link
            href={`/${slug}/dashboard`}
            className="flex flex-col items-center justify-center py-1 rounded-xl transition-colors text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
          >
            <CalendarIcon className="w-4 h-4" strokeWidth={1.5} />
            <span className="text-[11px] mt-0.5 leading-tight">{lang === 'th' ? 'แดชบอร์ด' : 'Dashboard'}</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setActiveTab('shop')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer relative ${
              activeTab === 'shop'
                ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <Settings className="w-4 h-4" strokeWidth={1.5} />
            <span className="text-[11px] mt-0.5 leading-tight">{lang === 'th' ? 'ตั้งค่าร้าน' : 'Shop'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('billing')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer relative ${
              activeTab === 'billing'
                ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <CreditCard className="w-4 h-4" strokeWidth={1.5} />
            <span className="text-[11px] mt-0.5 leading-tight">{lang === 'th' ? 'แพ็กเกจ' : 'Billing'}</span>
          </button>
        </div>
      </nav>

      {/* Confirmation Alert Modal for Deleting Shop */}
      {merchant && (
        <ConfirmModal
          isOpen={isDeleteShopModalOpen}
          onClose={() => {
            if (!isDeletingShop) setIsDeleteShopModalOpen(false)
          }}
          onConfirm={handleDeleteShop}
          title={lang === 'th' ? `ยืนยันการลบร้านค้า "${merchant.name}"` : `Delete Shop "${merchant.name}"`}
          description={lang === 'th'
            ? `คุณแน่ใจหรือไม่ว่าต้องการลบร้านค้า "${merchant.name}" (Slug: ${slug})? ข้อมูลทั้งหมดรวมถึงประวัติการจอง รายการบริการ รายชื่อช่าง และสาขาจะถูกลบถาวรและไม่สามารถกู้คืนได้`
            : `Are you sure you want to delete "${merchant.name}"? All bookings, services, staff, and branches will be permanently deleted.`}
          confirmText={lang === 'th' ? 'ยืนยันลบร้านค้านี้ถาวร' : 'Permanently Delete Shop'}
          cancelText={lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          confirmVariant="danger"
          loading={isDeletingShop}
        />
      )}
    </div>
  )
}
