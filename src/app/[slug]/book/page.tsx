'use client'

import { useEffect, useState, useCallback, use, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Clock,
  ChevronRight,
  Check,
  Store,
  Phone,
  User,
  MessageSquare,
  FileText,
  AlertCircle,
  ArrowLeft,
  Building2,
  Users,
  Home,
  Search,
  X,
  Ticket,
  RefreshCw
} from 'lucide-react'
import { format, startOfToday } from 'date-fns'
import { motion, AnimatePresence } from 'framer-motion'
import { apiFetch, resolveMediaUrl } from '@/lib/api-client'
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents'
import { createBookingAction, searchCustomerBookingsAction } from '@/app/actions/booking'
import { useLanguage } from '@/context/LanguageContext'
import { NavbarControls } from '@/components/NavbarControls'
import { PawSoonLogo } from '@/components/PawSoonLogo'
import { StageStepper } from '@/components/StageStepper'
import { BookingCalendar } from '@/components/BookingCalendar'
import { SegmentedTimeSlotPicker } from '@/components/SegmentedTimeSlotPicker'
import { TurnstileWidget } from '@/components/TurnstileWidget'
import { BoardingBookingFlow } from '@/components/BoardingBookingFlow'
import { formatBangkokDate, formatBangkokDateTime } from '@/lib/date-utils'
import type { Merchant, Service, ServiceMode, TimeSlotOption, Branch, Staff, Booking } from '@/types/database'

const INPUT_BASE =
  'w-full h-11 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:ring-2 focus:ring-[#C2410C]/15 focus:outline-none transition-colors'

function parseStep(raw: string | null | undefined): 1 | 2 | 3 | null {
  if (raw === '1' || raw === '2' || raw === '3') return Number(raw) as 1 | 2 | 3
  return null
}

interface PageProps {
  params: Promise<{ slug: string }>
}

function BookingPageContent({ params }: PageProps) {
  const resolvedParams = use(params)
  const slug = resolvedParams.slug
  const router = useRouter()
  const searchParams = useSearchParams()
  const serviceParam = searchParams.get('service')
  const { t, lang } = useLanguage()
  const draftKey = `pawsoon_book_draft_v1_${slug}`

  const [merchant, setMerchant] = useState<Merchant | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loadingShop, setLoadingShop] = useState(true)

  // Selection states
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null)
  const [selectedStaff, setSelectedStaff] = useState<Staff | null>(null)
  const [selectedService, setSelectedService] = useState<Service | null>(null)

  // Step state (1: Branch/Staff/Service, 2: Slot, 3: Customer Info)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [draftHydrated, setDraftHydrated] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)

  // Date & Slot state
  const today = startOfToday()
  const todayStr = format(today, 'yyyy-MM-dd')
  const [selectedDate, setSelectedDate] = useState<string>(todayStr)
  const [slots, setSlots] = useState<TimeSlotOption[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState<TimeSlotOption | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string>('')

  // Customer form state
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerLineId, setCustomerLineId] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')
  const [lineCustomerProfile, setLineCustomerProfile] = useState<{
    displayName: string
    pictureUrl?: string
    userId: string
  } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Queue Search state
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchResults, setSearchResults] = useState<Booking[] | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [isSearchOpen, setIsSearchOpen] = useState(false)

  async function handleSearchQueue(e?: React.FormEvent) {
    if (e) e.preventDefault()
    const trimmed = searchQuery.trim()
    if (!trimmed) return

    setIsSearching(true)
    setSearchError(null)

    const res = await searchCustomerBookingsAction(slug, trimmed)
    setIsSearching(false)

    if (!res.success) {
      setSearchError(res.error || 'เกิดข้อผิดพลาดในการค้นหา')
      setSearchResults([])
      return
    }

    if (!res.bookings || res.bookings.length === 0) {
      setSearchError('ไม่พบคิวที่ตรงกับข้อมูลนี้ กรุณาตรวจสอบเบอร์โทรศัพท์หรือรหัสคิวอีกครั้ง')
      setSearchResults([])
      return
    }

    // Navigate directly to the checking page of the found booking
    router.push(`/${slug}/checking/${res.bookings[0].id}`)
  }

  // Scroll state for fixed transparent-to-glass navbar styling
  const [isScrolled, setIsScrolled] = useState(false)
  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 24)
    const raf = window.requestAnimationFrame(handleScroll)
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  // 1. Load Merchant, Branches, Staff & Services
  const loadShop = useCallback(async () => {
    const res = await apiFetch<{
      success: boolean
      shop?: Merchant
      services?: Service[]
      branches?: Branch[]
      staff?: Staff[]
    }>(`/api/v1/shops/${encodeURIComponent(slug)}`)

    if (!res.success || !res.shop) {
      setLoadingShop(false)
      return
    }

    setMerchant(res.shop)
    const loadedBranches = res.branches || []
    setBranches(loadedBranches)
    setSelectedBranch((prev) => prev || loadedBranches[0] || null)
    setStaffList(res.staff || [])
    setServices((res.services || []).filter((s) => s.service_type !== 'boarding'))
    setLoadingShop(false)
  }, [slug])

  useEffect(() => {
    loadShop()

    // 1.1 Load cached customer info from localStorage
    try {
      const savedInfo = localStorage.getItem('pawsoon_customer_info')
      if (savedInfo) {
        const parsed = JSON.parse(savedInfo as string)
        if (parsed.name) setCustomerName(parsed.name)
        if (parsed.phone) setCustomerPhone(parsed.phone)
        if (parsed.lineId) setCustomerLineId(parsed.lineId)
      }
    } catch { }

    // Try to auto-fill LINE Profile via LIFF
    async function checkLiff() {
      try {
        const { initLiff } = await import('@/lib/liff')
        const res = await initLiff()
        if (res.success && res.profile) {
          setLineCustomerProfile(res.profile)
          if (res.profile.displayName) setCustomerName((prev) => prev || res.profile?.displayName || '')
          if (res.profile.userId) setCustomerLineId((prev) => prev || res.profile?.userId || '')
        }
      } catch {
        // LIFF fallback
      }
    }
    checkLiff()
  }, [loadShop])

  const goToStep = useCallback(
    (next: 1 | 2 | 3, nextService?: ServiceMode) => {
      setStep(next)
      const p = new URLSearchParams(searchParams.toString())
      if (nextService) p.set('service', nextService)
      p.set('step', String(next))
      router.replace(`/${slug}/book?${p.toString()}`, { scroll: false })
    },
    [router, searchParams, slug]
  )

  // Hydrate booking draft from localStorage and resolve initial ?step= / ?service= once shop loads
  useEffect(() => {
    if (loadingShop || !merchant || draftHydrated) return

    const enabled: ServiceMode[] =
      Array.isArray(merchant.enabled_services) && merchant.enabled_services.length > 0
        ? merchant.enabled_services
        : ['grooming']
    const dual = enabled.includes('grooming') && enabled.includes('boarding')

    type BookDraft = {
      service?: ServiceMode
      step?: number | string
      branchId?: string | null
      staffId?: string | null
      serviceId?: string | null
      selectedDate?: string
      selectedSlot?: TimeSlotOption | null
      customerName?: string
      customerPhone?: string
      customerLineId?: string
      customerNotes?: string
    }

    let parsed: BookDraft | null = null
    try {
      const raw = localStorage.getItem(draftKey)
      if (raw) parsed = JSON.parse(raw) as BookDraft
    } catch {
      parsed = null
    }

    let restoredSvc: Service | null = null
    let restoredSlot: TimeSlotOption | null = null

    if (parsed) {
      if (parsed.branchId) {
        const branch = branches.find((b) => b.id === parsed.branchId)
        if (branch) setSelectedBranch(branch)
      }
      if (parsed.staffId) {
        const staff = staffList.find((s) => s.id === parsed.staffId)
        if (staff) setSelectedStaff(staff)
      }
      if (parsed.serviceId) {
        restoredSvc = services.find((s) => s.id === parsed.serviceId) || null
        if (restoredSvc) setSelectedService(restoredSvc)
      }
      if (typeof parsed.selectedDate === 'string' && parsed.selectedDate >= todayStr) {
        setSelectedDate(parsed.selectedDate)
        if (parsed.selectedSlot?.startTime && parsed.selectedSlot?.endTime) {
          restoredSlot = parsed.selectedSlot
          setSelectedSlot(restoredSlot)
        }
      }
      if (typeof parsed.customerName === 'string' && parsed.customerName) {
        setCustomerName(parsed.customerName)
      }
      if (typeof parsed.customerPhone === 'string' && parsed.customerPhone) {
        setCustomerPhone(parsed.customerPhone)
      }
      if (typeof parsed.customerLineId === 'string' && parsed.customerLineId) {
        setCustomerLineId(parsed.customerLineId)
      }
      if (typeof parsed.customerNotes === 'string' && parsed.customerNotes) {
        setCustomerNotes(parsed.customerNotes)
      }
    }

    const initialMode: ServiceMode =
      serviceParam === 'boarding' && enabled.includes('boarding')
        ? 'boarding'
        : serviceParam === 'grooming' && enabled.includes('grooming')
          ? 'grooming'
          : parsed?.service && enabled.includes(parsed.service)
            ? parsed.service
            : enabled[0]

    const urlStep = parseStep(searchParams.get('step'))
    const savedStep = parseStep(String(parsed?.step ?? ''))
    let nextStep: 1 | 2 | 3 = urlStep ?? savedStep ?? (initialMode === 'boarding' && dual ? 2 : 1)

    if (initialMode === 'grooming') {
      if (nextStep >= 2 && !restoredSvc) {
        nextStep = 1
      } else if (nextStep === 3 && !restoredSlot) {
        nextStep = 2
      }
    } else {
      if (dual && nextStep < 2) nextStep = 2
      if (!dual && nextStep > 2) nextStep = 2
    }

    setStep(nextStep)
    if (urlStep !== nextStep || (initialMode !== serviceParam && (dual || initialMode === 'boarding'))) {
      const p = new URLSearchParams(searchParams.toString())
      p.set('step', String(nextStep))
      if (dual || initialMode === 'boarding') p.set('service', initialMode)
      router.replace(`/${slug}/book?${p.toString()}`, { scroll: false })
    }
    setDraftHydrated(true)
  }, [
    loadingShop,
    merchant,
    draftHydrated,
    draftKey,
    branches,
    staffList,
    services,
    todayStr,
    serviceParam,
    searchParams,
    router,
    slug,
  ])

  // Persist booking draft to localStorage whenever step or selections change
  useEffect(() => {
    if (!draftHydrated || !merchant) return

    const enabled: ServiceMode[] =
      Array.isArray(merchant.enabled_services) && merchant.enabled_services.length > 0
        ? merchant.enabled_services
        : ['grooming']
    const currentMode: ServiceMode =
      serviceParam === 'boarding' && enabled.includes('boarding')
        ? 'boarding'
        : serviceParam === 'grooming' && enabled.includes('grooming')
          ? 'grooming'
          : enabled[0]

    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          service: currentMode,
          step,
          branchId: selectedBranch?.id ?? null,
          staffId: selectedStaff?.id ?? null,
          serviceId: selectedService?.id ?? null,
          selectedDate,
          selectedSlot,
          customerName,
          customerPhone,
          customerLineId,
          customerNotes,
        })
      )
    } catch {
      // Ignore storage quota errors
    }
  }, [
    draftHydrated,
    merchant,
    draftKey,
    serviceParam,
    step,
    selectedBranch,
    selectedStaff,
    selectedService,
    selectedDate,
    selectedSlot,
    customerName,
    customerPhone,
    customerLineId,
    customerNotes,
  ])

  // 2. Fetch Slots whenever date, service, branch, or staff changes
  const loadSlots = useCallback(async () => {
    if (!selectedService || !slug) return
    setLoadingSlots(true)
    try {
      const params = new URLSearchParams({
        date: selectedDate,
        duration: String(selectedService?.duration_min || 60),
      })
      if (selectedBranch) params.set('branchId', selectedBranch.id)
      if (selectedStaff) params.set('staffId', selectedStaff.id)

      const json = await apiFetch<{ slots?: TimeSlotOption[] }>(
        `/api/v1/shops/${encodeURIComponent(slug)}/slots?${params.toString()}`
      )
      setSlots(json.slots || [])
    } catch (err) {
      console.error('Failed to load slots', err)
    } finally {
      setLoadingSlots(false)
    }
  }, [slug, selectedDate, selectedService, selectedBranch, selectedStaff])

  useEffect(() => {
    if (selectedService && slug) {
      loadSlots()
    }
  }, [loadSlots, selectedService, slug])

  useRealtimeEvents({
    topics: [
      `shop:${slug}:meta`,
      `shop:${slug}:slots:${selectedDate}`,
      `shop:${slug}:slots`,
    ],
    enabled: Boolean(slug),
    onEvent: (ev) => {
      if (ev.table === 'bookings' || ev.table === 'slots') {
        loadSlots()
      } else {
        loadShop()
      }
    },
  })

  // Handle Booking Submit
  async function handleSubmitBooking(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedService || !selectedSlot) return

    const isTurnstileConfigured = Boolean(
      process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY &&
      process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY !== '0x4AAAAAA'
    )

    if (isTurnstileConfigured && !turnstileToken) {
      setErrorMessage(
        lang === 'th'
          ? 'กรุณายืนยันความปลอดภัยผ่าน Cloudflare Turnstile ก่อนทำการจอง'
          : 'Please complete Cloudflare security verification before confirming.'
      )
      return
    }

    setSubmitting(true)
    setErrorMessage(null)

    // Save customer contact info in localStorage for future bookings
    try {
      localStorage.setItem(
        'pawsoon_customer_info',
        JSON.stringify({
          name: customerName,
          phone: customerPhone,
          lineId: customerLineId,
        })
      )
    } catch { }

    const res = await createBookingAction({
      merchantSlug: slug,
      serviceId: selectedService.id,
      branchId: selectedBranch?.id || undefined,
      staffId: selectedStaff?.id || undefined,
      startTime: selectedSlot.startTime,
      endTime: selectedSlot.endTime,
      customerName,
      customerPhone,
      customerLineId: customerLineId || undefined,
      customerNotes: customerNotes || undefined,
      turnstileToken: turnstileToken || undefined,
    })

    setSubmitting(false)

    if (!res.success || !res.bookingId) {
      setErrorMessage(res.error || t('errorOccurred'))
      return
    }

    try {
      localStorage.removeItem(draftKey)
    } catch {}

    router.push(`/${slug}/booking/${res.bookingId}`)
  }

  if (loadingShop) {
    return (
      <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3 text-stone-500 dark:text-stone-400">
          <div className="w-8 h-8 border-2 border-[#C2410C] dark:border-[#FB923C] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm">{t('loading')}</p>
        </div>
      </div>
    )
  }

  if (!merchant) {
    return (
      <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4 text-center">
        <div className="max-w-md bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-8 shadow-xs">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-xl font-bold font-heading text-stone-900 dark:text-stone-100 mb-1">ไม่พบร้านค้านี้</h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-6">
            Shop not found or inactive.
          </p>
        </div>
      </div>
    )
  }

  const enabledServices: ServiceMode[] =
    Array.isArray(merchant.enabled_services) && merchant.enabled_services.length > 0
      ? merchant.enabled_services
      : ['grooming']
  const hasBothServices = enabledServices.includes('grooming') && enabledServices.includes('boarding')
  const activeMode: ServiceMode =
    serviceParam === 'boarding' && enabledServices.includes('boarding')
      ? 'boarding'
      : serviceParam === 'grooming' && enabledServices.includes('grooming')
        ? 'grooming'
        : enabledServices[0]

  const switchMode = (mode: ServiceMode) => {
    const nextStep: 1 | 2 | 3 = mode === 'boarding' && hasBothServices ? 2 : 1
    goToStep(nextStep, mode)
    setIsCollapsed(false)
  }

  return (
    <div className="h-[100dvh] overflow-hidden ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 flex flex-col font-sans antialiased">
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
          isScrolled || isSearchOpen
            ? 'border-b border-stone-900/10 dark:border-stone-100/10 bg-[#FAF7F2]/92 dark:bg-[#161412]/92 backdrop-blur-md shadow-[0_4px_20px_-12px_rgba(28,25,23,0.12)]'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div
          className={`ps-container flex items-center justify-between gap-4 transition-all duration-300 ${
            isScrolled ? 'h-16' : 'h-20'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            {step > 1 || (activeMode === 'boarding' && hasBothServices) ? (
              <button
                type="button"
                onClick={() => {
                  if (activeMode === 'boarding' && hasBothServices && step <= 2) {
                    switchMode('grooming')
                  } else if (step > 1) {
                    goToStep((step - 1) as 1 | 2)
                  }
                }}
                aria-label={lang === 'th' ? 'ย้อนกลับ' : 'Back'}
                className="w-10 h-10 rounded-xl bg-white/80 dark:bg-[#1E1B18]/90 hover:bg-white dark:hover:bg-[#1E1B18] text-stone-700 dark:text-stone-100 flex items-center justify-center transition-colors active:scale-95 shrink-0 backdrop-blur-md border border-stone-900/12 dark:border-stone-100/12 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
              </button>
            ) : (
              <Link
                href="/"
                className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 transition-transform duration-300"
              >
                <PawSoonLogo size={isScrolled ? 'sm' : 'md'} />
              </Link>
            )}
            <span className="h-4 w-px bg-stone-900/12 dark:bg-stone-100/12 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-medium text-stone-700 dark:text-stone-300 truncate">
              {merchant.name}
            </span>
          </div>

          {/* Right Controls + Integrated Navbar Search Button */}
          <div className="flex items-center gap-2 shrink-0">
            {step === 1 && (
              <div className="relative flex items-center">
                {/* Desktop Expandable Search Input (Hidden on mobile) */}
                <form
                  onSubmit={handleSearchQueue}
                  className={`hidden sm:flex items-center transition-all duration-300 py-1.5 ${
                    isSearchOpen ? 'w-64 opacity-100 mr-2 overflow-visible' : 'w-0 opacity-0 overflow-hidden pointer-events-none'
                  }`}
                >
                  <div className="relative w-full h-10 flex items-center">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value)
                        if (searchError) setSearchError(null)
                      }}
                      placeholder="ค้นหาคิว (เบอร์โทร/#รหัส)..."
                      className="w-full h-10 pl-3.5 pr-8 bg-white/90 dark:bg-[#1E1B18]/90 backdrop-blur-md border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] transition-colors"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </form>

                {/* Search Toggle Button */}
                <button
                  type="button"
                  onClick={() => {
                    if (isSearchOpen && searchQuery.trim()) {
                      handleSearchQueue()
                    } else {
                      setIsSearchOpen(!isSearchOpen)
                    }
                  }}
                  disabled={isSearching}
                  aria-label="ค้นหาคิว"
                  className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors active:scale-95 shrink-0 backdrop-blur-md border cursor-pointer ${
                    isSearchOpen
                      ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white border-[#C2410C] dark:border-[#EA580C]'
                      : 'bg-white/80 dark:bg-[#1E1B18]/90 hover:bg-white dark:hover:bg-[#1E1B18] text-stone-700 dark:text-stone-100 border-stone-900/12 dark:border-stone-100/12'
                  }`}
                >
                  {isSearching ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>
            )}
            <NavbarControls />
          </div>
        </div>

        {/* Mobile Drop-down Search Bar (Appears below Navbar on Mobile) */}
        <AnimatePresence>
          {step === 1 && isSearchOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="sm:hidden w-full px-4 pt-1.5 pb-4 overflow-visible bg-[#FAF7F2]/95 dark:bg-[#161412]/95 backdrop-blur-md"
            >
              <form onSubmit={handleSearchQueue} className="relative w-full flex items-center gap-2">
                <div className="relative grow h-10 flex items-center">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    autoFocus
                    onChange={(e) => {
                      setSearchQuery(e.target.value)
                      if (searchError) setSearchError(null)
                    }}
                    placeholder="ค้นหาคิวของคุณ (เบอร์โทร หรือ รหัสคิว #...)"
                    className="w-full h-10 pl-9 pr-8 bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#C2410C] dark:focus:border-[#FB923C] transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={isSearching || !searchQuery.trim()}
                  className="h-10 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] disabled:opacity-50 text-white rounded-xl text-xs font-medium transition-colors flex items-center justify-center shrink-0 active:scale-95 cursor-pointer"
                >
                  {isSearching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'ค้นหา'}
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* 2. Content Body Area */}
      <div className="flex-1 min-h-0 relative flex flex-col justify-end sm:justify-center items-center px-0 pt-16 sm:px-6 sm:pt-20 pb-0 sm:pb-6 w-full overflow-hidden">
        {/* Centered Shop Logo & Info in the Backdrop when sheet is collapsed */}
        <div
          className={`absolute inset-0 pb-36 flex flex-col items-center justify-center transition-all duration-500 z-0 ${
            isCollapsed
              ? 'pointer-events-auto opacity-100 scale-100 translate-y-0'
              : 'pointer-events-none opacity-0 scale-90 translate-y-4'
          }`}
        >
          {merchant.logo_url ? (
            <img
              src={resolveMediaUrl(merchant.logo_url) || ''}
              alt={merchant.name}
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover shadow-lg border border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18]"
            />
          ) : (
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 shadow-lg flex items-center justify-center text-[#C2410C] dark:text-[#FB923C]">
              <Store className="w-12 h-12" strokeWidth={1.5} />
            </div>
          )}
          <h2 className="mt-3.5 text-lg sm:text-xl font-semibold font-heading text-stone-900 dark:text-stone-100 text-center px-4 tracking-tight">
            {merchant.name}
          </h2>
          <p className="text-xs font-mono text-stone-500 dark:text-stone-400 mt-0.5 text-center">
            {merchant.open_time.slice(0, 5)} - {merchant.close_time.slice(0, 5)} น.
          </p>
        </div>

        {/* Main Card Container (Draggable Sheet with interactive pull-down) */}
        <motion.div
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 100 || info.velocity.y > 400) {
              setIsCollapsed(true)
            } else if (info.offset.y < -50 || info.velocity.y < -300) {
              setIsCollapsed(false)
            }
          }}
          animate={{
            y: isCollapsed ? '75%' : '0%',
          }}
          transition={{
            duration: 0.24,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="w-full max-w-xl bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-3xl sm:rounded-2xl shadow-[0_16px_40px_-20px_rgba(28,25,23,0.14)] dark:shadow-none h-full sm:h-auto sm:max-h-full flex flex-col overflow-hidden will-change-transform z-10"
        >
          {/* Mobile Pull Indicator / Drag Handle */}
          <div
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex flex-col items-center justify-center pt-3 pb-2 shrink-0 cursor-grab active:cursor-grabbing select-none group"
          >
            <div className="w-12 h-1.5 bg-stone-300 dark:bg-stone-700 rounded-full group-hover:bg-orange-500 transition-colors" />
            <span className="text-[11px] text-stone-400 dark:text-stone-500 mt-1 font-medium sm:hidden">
              {isCollapsed ? 'แตะหรือลากขึ้นเพื่อเปิด' : 'ลากลงหรือแตะเพื่อพับ'}
            </span>
          </div>

          {/* Pinned Stage Stepper */}
          <div className="shrink-0 px-4 sm:px-6 pt-1 pb-4 border-b border-stone-900/8 dark:border-stone-100/8">
            <StageStepper
              steps={
                activeMode === 'boarding'
                  ? hasBothServices
                    ? [
                        { num: 1, title: lang === 'th' ? 'เลือกบริการ' : 'Service' },
                        { num: 2, title: lang === 'th' ? 'วันพัก & ห้องพัก' : 'Dates & Room' },
                        { num: 3, title: lang === 'th' ? 'ข้อมูลน้อง' : 'Pet Details' },
                      ]
                    : [
                        { num: 1, title: lang === 'th' ? 'วันพัก & ห้องพัก' : 'Dates & Room' },
                        { num: 2, title: lang === 'th' ? 'ข้อมูลน้อง' : 'Pet Details' },
                      ]
                  : [
                      { num: 1, title: lang === 'th' ? 'เลือกบริการ' : 'Service' },
                      { num: 2, title: lang === 'th' ? 'วัน & เวลา' : 'Date & Time' },
                      { num: 3, title: lang === 'th' ? 'ข้อมูลจองคิว' : 'Details' },
                    ]
              }
              currentStep={
                activeMode === 'boarding'
                  ? hasBothServices
                    ? step < 2
                      ? 2
                      : step
                    : step >= 2
                      ? 2
                      : 1
                  : step
              }
              lang={lang}
              ariaLabel={
                activeMode === 'boarding'
                  ? lang === 'th'
                    ? 'ขั้นตอนการจองรับฝาก'
                    : 'Boarding booking steps'
                  : lang === 'th'
                    ? 'ขั้นตอนการจองคิว'
                    : 'Booking steps'
              }
              onStepClick={(n) => {
                if (activeMode === 'boarding' && hasBothServices && n === 1) {
                  switchMode('grooming')
                  return
                }
                goToStep(n as 1 | 2 | 3)
              }}
            />
          </div>

          {/* Inner Scrollable Container */}
          <div className="overflow-y-auto p-4 sm:p-6 space-y-4 flex-1 min-h-0 overscroll-contain">

        {/* Search Results / Notification Modal when searched from Navbar */}
        {step === 1 && (searchResults !== null || searchError) && (
          <div className="space-y-3 pt-1">
            {/* Search Results Display */}
            {searchResults !== null && (
              <div className="bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                    <Ticket className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                    <span>ผลการค้นหาคิว ({searchResults.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchResults(null)
                      setSearchError(null)
                    }}
                    className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <div className="text-center py-3 text-xs text-stone-500 dark:text-stone-400">
                    <p className="font-semibold text-stone-700 dark:text-stone-300">ไม่พบคิวที่ตรงกับข้อมูล</p>
                    <p className="text-[11px] mt-1">กรุณาตรวจสอบเบอร์โทรศัพท์หรือรหัสคิวอีกครั้ง</p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {searchResults.map((b) => {
                      const startTime = new Date(b.start_time)
                      const isConfirmed = b.status === 'confirmed' || Number(b.deposit_amount) <= 0
                      const isCancelled = b.status === 'cancelled'
                      const isCompleted = b.status === 'completed'

                      return (
                        <div
                          key={b.id}
                          className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-medium text-stone-600 dark:text-stone-400 tabular-nums">
                                #{b.id.slice(0, 8).toUpperCase()}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                  isCompleted
                                    ? 'text-stone-600 dark:text-stone-400'
                                    : isConfirmed
                                      ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                                      : isCancelled
                                        ? 'text-rose-700 dark:text-rose-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />
                                {isCompleted ? 'เสร็จสิ้น' : isConfirmed ? 'ยืนยันแล้ว' : isCancelled ? 'ยกเลิก' : 'รอชำระ'}
                              </span>
                            </div>
                            <div className="font-semibold text-xs text-stone-900 dark:text-stone-100 truncate mt-1">
                              {b.services?.title || 'บริการ'}
                            </div>
                            <div className="text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400 mt-1 flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" strokeWidth={1.5} />
                              <span>{formatBangkokDateTime(startTime)} น.</span>
                            </div>
                          </div>

                          <Link
                            href={`/${slug}/checking/${b.id}`}
                            className="px-3 h-8 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-lg text-xs font-medium shrink-0 transition-colors inline-flex items-center gap-1"
                          >
                            <span>ดูตั๋วคิว</span>
                            <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </Link>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {searchError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>{searchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchError(null)}
                  className="text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-200 p-1 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>
        )}

        {activeMode === 'boarding' ? (
          <BoardingBookingFlow
            slug={slug}
            merchant={merchant}
            lang={lang}
            step={step}
            onStepChange={goToStep}
            onBackToServices={hasBothServices ? () => switchMode('grooming') : undefined}
            defaultCustomerName={customerName}
            defaultCustomerPhone={customerPhone}
            defaultCustomerLineId={customerLineId}
          />
        ) : (
          <>
        <main className="w-full">

          <AnimatePresence mode="wait">
            {/* STEP 1: BRANCH, STAFF & SERVICE SELECTION */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                {/* Branch Selector (Directly from branches table) */}
                {branches.length > 0 && (
                  <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                      <span>{t('selectBranch')}</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {branches.map((b) => {
                        const isSel = (selectedBranch ? selectedBranch.id === b.id : branches[0]?.id === b.id)
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setSelectedBranch(b)
                              setSelectedStaff(null)
                            }}
                            className={`p-3 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                              isSel
                                ? 'border-[#C2410C] dark:border-[#FB923C] bg-[#C2410C]/8 dark:bg-[#FB923C]/10 text-stone-900 dark:text-stone-100'
                                : 'border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18] text-stone-700 dark:text-stone-300 hover:border-stone-900/25 dark:hover:border-stone-100/25'
                            }`}
                          >
                            <div className="font-semibold text-stone-900 dark:text-stone-100">{b.name}</div>
                            {b.address && <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 truncate">{b.address}</div>}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Staff / Provider Selector (if staff exist) */}
                {staffList.length > 0 && (
                  <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                      <Users className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                      <span>{t('selectStaff')}</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedStaff(null)}
                        className={`p-3 rounded-xl border text-center text-xs transition-colors cursor-pointer flex flex-col items-center justify-center min-h-[72px] ${
                          selectedStaff === null
                            ? 'border-[#C2410C] dark:border-[#FB923C] bg-[#C2410C]/8 dark:bg-[#FB923C]/10 text-stone-900 dark:text-stone-100'
                            : 'border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18] text-stone-700 dark:text-stone-300 hover:border-stone-900/25 dark:hover:border-stone-100/25'
                        }`}
                      >
                        <div className="w-7 h-7 rounded-full bg-stone-100 dark:bg-[#161412] text-stone-500 dark:text-stone-400 flex items-center justify-center mb-1">
                          <Users className="w-4 h-4" strokeWidth={1.5} />
                        </div>
                        <span className="font-medium">{t('anyStaff')}</span>
                      </button>
                      {staffList
                        .filter((stf) => !selectedBranch || stf.branch_id === selectedBranch.id)
                        .map((stf) => {
                          const isSel = selectedStaff?.id === stf.id
                          return (
                            <button
                              key={stf.id}
                              type="button"
                              onClick={() => setSelectedStaff(stf)}
                              className={`p-3 rounded-xl border text-center text-xs transition-colors cursor-pointer flex flex-col items-center justify-center min-h-[72px] ${
                                isSel
                                  ? 'border-[#C2410C] dark:border-[#FB923C] bg-[#C2410C]/8 dark:bg-[#FB923C]/10 text-stone-900 dark:text-stone-100'
                                  : 'border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18] text-stone-700 dark:text-stone-300 hover:border-stone-900/25 dark:hover:border-stone-100/25'
                              }`}
                            >
                              <div className="w-7 h-7 rounded-full bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 text-stone-700 dark:text-stone-300 font-semibold flex items-center justify-center text-[11px] mb-1">
                                {stf.nickname ? stf.nickname.charAt(0) : stf.name.charAt(0)}
                              </div>
                              <span className="font-medium truncate max-w-full">
                                {stf.nickname || stf.name}
                              </span>
                              <span className="text-[11px] text-stone-500 dark:text-stone-400 truncate max-w-full">
                                {stf.role_title || 'ช่าง'}
                              </span>
                            </button>
                          )
                        })}
                    </div>
                  </div>
                )}

                {/* Service list (filtered by selected staff if any) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
                      {t('selectService')}
                    </span>
                    <span className="text-xs font-mono text-stone-400 dark:text-stone-500 tabular-nums">
                      {services.filter((s) => {
                        if (!selectedStaff) return true
                        return selectedStaff.staff_services?.some((ss) => ss.service_id === s.id)
                      }).length + (hasBothServices ? 1 : 0)}
                    </span>
                  </div>
                  {hasBothServices && (
                    <button
                      type="button"
                      onClick={() => switchMode('boarding')}
                      className="w-full text-left p-4 rounded-xl border transition-colors cursor-pointer bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border-stone-900/10 dark:border-stone-100/10 hover:border-[#C2410C]/50 dark:hover:border-[#FB923C]/50"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <Home className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" strokeWidth={1.5} />
                            <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm sm:text-base truncate">
                              {lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Pet Boarding'}
                            </h3>
                          </div>
                          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                            {lang === 'th'
                              ? 'ค้างคืนหรือฝากรายวัน (Daycare) · เลือกวันเข้าพักและห้องพัก'
                              : 'Overnight or daycare stay · Choose dates and room type'}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-stone-400 dark:text-stone-500 shrink-0" strokeWidth={1.5} />
                      </div>
                    </button>
                  )}
                  {services
                    .filter((service) => {
                      if (!selectedStaff) return true
                      return selectedStaff.staff_services?.some((ss) => ss.service_id === service.id)
                    })
                    .map((service) => {
                      const isSelected = selectedService?.id === service.id
                      const deposit = service.deposit_amount ?? merchant.default_deposit

                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => {
                            setSelectedService(service)
                            goToStep(2)
                          }}
                          className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#C2410C]/8 dark:bg-[#FB923C]/10 border-[#C2410C] dark:border-[#FB923C]'
                              : 'bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border-stone-900/10 dark:border-stone-100/10 hover:border-stone-900/25 dark:hover:border-stone-100/25'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <h3 className="font-semibold text-stone-900 dark:text-stone-100 text-sm sm:text-base truncate">
                                  {service.title}
                                </h3>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C] shrink-0" strokeWidth={2} />
                                )}
                              </div>
                              {service.description && (
                                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed line-clamp-2">
                                  {service.description}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-2 text-xs">
                                <span className="inline-flex items-center gap-1 text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                                  <Clock className="w-3.5 h-3.5 text-stone-400" strokeWidth={1.5} />
                                  {service.duration_min} {t('minutes')}
                                </span>
                                <span className="font-mono font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                                  ฿{Number(service.price).toLocaleString()}
                                </span>
                                <span className="text-xs font-mono text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                                  {Number(deposit) > 0 ? `${t('depositAmount')} ฿${Number(deposit).toLocaleString()}` : (lang === 'th' ? 'ไม่มีมัดจำ' : 'No deposit')}
                                </span>
                              </div>
                            </div>

                            <ChevronRight className="w-4 h-4 text-stone-400 dark:text-stone-500 shrink-0" strokeWidth={1.5} />
                          </div>
                        </button>
                      )
                    })}
                </div>
              </motion.div>
            )}

            {/* STEP 2: DATE & TIME SLOT SELECTION */}
            {step === 2 && selectedService && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                {/* Selected Service Recap */}
                <div className="bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs text-stone-500 dark:text-stone-400 block">
                      {t('selectedService')}
                    </span>
                    <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">{selectedService.title}</p>
                    {(selectedBranch || selectedStaff) && (
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                        {selectedBranch ? selectedBranch.name : ''}
                        {selectedBranch && selectedStaff ? ' · ' : ''}
                        {selectedStaff ? (selectedStaff.nickname || selectedStaff.name) : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => goToStep(1)}
                    className="text-xs text-[#C2410C] dark:text-[#FB923C] hover:underline font-medium shrink-0 cursor-pointer"
                  >
                    {t('change')}
                  </button>
                </div>

                {/* Interactive Month & Date Calendar */}
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-2">
                    {t('selectDate')}
                  </label>
                  <BookingCalendar
                    selectedDate={selectedDate}
                    onSelectDate={setSelectedDate}
                    closedDays={merchant.closed_days || []}
                    lang={lang}
                  />
                </div>

                {/* Time Slot Picker */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                      {t('selectTimeSlot')} ({selectedService.duration_min} {t('minutes')})
                    </label>
                    {loadingSlots && (
                      <span className="text-xs text-stone-500 dark:text-stone-400">
                        {t('calculatingSlots')}
                      </span>
                    )}
                  </div>

                  {loadingSlots ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[1, 2, 3, 4, 5, 6].map((i) => (
                        <div key={i} className="h-11 bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 rounded-xl" />
                      ))}
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="p-8 text-center bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl">
                      <p className="text-xs text-stone-500 dark:text-stone-400">{t('noAvailableSlots')}</p>
                    </div>
                  ) : (
                    <div className="p-3 border border-stone-900/10 dark:border-stone-100/10 rounded-xl bg-[#FAF7F2]/60 dark:bg-[#161412]/70">
                      <SegmentedTimeSlotPicker
                        slots={slots}
                        selectedSlot={selectedSlot}
                        onSelectSlot={(slot) => setSelectedSlot(slot)}
                        durationMin={selectedService.duration_min}
                        accentColor="indigo"
                        lang={lang}
                      />
                    </div>
                  )}
                </div>

                {/* Next Button */}
                <button
                  type="button"
                  disabled={!selectedSlot}
                  onClick={() => goToStep(3)}
                  className="w-full h-11 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>{t('nextCustomerInfo')}</span>
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </motion.div>
            )}

            {/* STEP 3: CUSTOMER FORM & CONFIRMATION */}
            {step === 3 && selectedService && selectedSlot && (
              <motion.form
                key="step3"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                onSubmit={handleSubmitBooking}
                className="space-y-4"
              >
                {/* Booking Summary Box */}
                <div className="bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-2">
                  <div className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                    {t('bookingSummary')}
                  </div>
                  <div className="flex justify-between gap-3 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">{t('service')}</span>
                    <span className="font-semibold text-stone-900 dark:text-stone-100 text-right">{selectedService.title}</span>
                  </div>
                  {selectedBranch && (
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="text-stone-500 dark:text-stone-400">{t('selectBranch')}</span>
                      <span className="font-medium text-stone-800 dark:text-stone-200 text-right">{selectedBranch.name}</span>
                    </div>
                  )}
                  {selectedStaff && (
                    <div className="flex justify-between gap-3 text-xs">
                      <span className="text-stone-500 dark:text-stone-400">{t('selectStaff')}</span>
                      <span className="font-medium text-stone-800 dark:text-stone-200 text-right">
                        {selectedStaff.nickname || selectedStaff.name}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">{t('dateTime')}</span>
                    <span className="font-mono font-medium text-stone-900 dark:text-stone-100 tabular-nums text-right">
                      {formatBangkokDate(selectedSlot.startTime)} ({selectedSlot.displayTime} น.)
                    </span>
                  </div>
                  <div className="flex justify-between gap-3 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">{t('fullPrice')}</span>
                    <span className="font-mono text-stone-800 dark:text-stone-200 tabular-nums">฿{Number(selectedService.price).toLocaleString()}</span>
                  </div>
                  <div className="border-t border-stone-900/8 dark:border-stone-100/8 pt-3 flex justify-between text-sm font-semibold">
                    <span className="text-[#0F766E] dark:text-[#2DD4BF]">{t('depositToPay')}</span>
                    <span className="font-mono text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {Number(selectedService.deposit_amount ?? merchant.default_deposit) > 0
                        ? `฿${Number(selectedService.deposit_amount ?? merchant.default_deposit).toLocaleString()}`
                        : (lang === 'th' ? '฿0 (ไม่มีมัดจำ)' : '฿0 (No deposit)')}
                    </span>
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* LINE Profile Auto-Fill Indicator */}
                {lineCustomerProfile && (
                  <div className="p-3 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 rounded-xl flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {lineCustomerProfile.pictureUrl ? (
                        <img
                          src={lineCustomerProfile.pictureUrl}
                          alt={lineCustomerProfile.displayName}
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[#06C755] text-white font-semibold text-xs flex items-center justify-center shrink-0">
                          L
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">
                          {lineCustomerProfile.displayName}
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                          {lang === 'th' ? 'ดึงข้อมูลและส่งบัตรคิวผ่าน LINE อัตโนมัติ' : 'Linked for LINE booking passes'}
                        </p>
                      </div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] shrink-0" aria-hidden="true" />
                  </div>
                )}

                {/* Input Fields */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-2">
                      {t('customerName')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                        <User className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <input
                        type="text"
                        required
                        placeholder={t('customerNamePlaceholder')}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className={`${INPUT_BASE} pl-10 pr-3`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-2">
                      {t('customerPhone')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                        <Phone className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <input
                        type="tel"
                        required
                        placeholder={t('customerPhonePlaceholder')}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className={`${INPUT_BASE} pl-10 pr-3 font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-2">
                      {t('customerLineId')}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                        <MessageSquare className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <input
                        type="text"
                        placeholder={t('customerLineIdPlaceholder')}
                        value={customerLineId}
                        onChange={(e) => setCustomerLineId(e.target.value)}
                        className={`${INPUT_BASE} pl-10 pr-3`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-2">
                      {t('customerNotes')}
                    </label>
                    <div className="relative">
                      <div className="absolute top-3 left-0 pl-3 pointer-events-none text-stone-400 dark:text-stone-500">
                        <FileText className="w-4 h-4" strokeWidth={1.5} />
                      </div>
                      <textarea
                        rows={2}
                        placeholder={t('customerNotesPlaceholder')}
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        className="resize-none w-full pl-10 pr-3 py-3 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:ring-2 focus:ring-[#C2410C]/15 focus:outline-none transition-colors"
                      />
                    </div>
                  </div>
                </div>

                {/* Cloudflare Turnstile Bot Protection Widget */}
                <TurnstileWidget
                  onVerify={(token) => {
                    setTurnstileToken(token)
                    setErrorMessage(null)
                  }}
                  onExpire={() => setTurnstileToken('')}
                  onError={() => setTurnstileToken('')}
                />

                {(() => {
                  const isTurnstileConfigured = Boolean(
                    process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY &&
                    process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY !== '0x4AAAAAA'
                  )
                  const isSubmitDisabled = submitting || (isTurnstileConfigured && !turnstileToken)

                  return (
                    <button
                      type="submit"
                      disabled={isSubmitDisabled}
                      className={`w-full h-11 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-colors ${
                        isSubmitDisabled
                          ? 'bg-stone-200 dark:bg-stone-800 text-stone-500 dark:text-stone-400 cursor-not-allowed'
                          : 'bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white cursor-pointer'
                      }`}
                    >
                      {submitting ? (
                        <span>{t('submittingBooking')}</span>
                      ) : (
                        <>
                          <span>
                            {Number(selectedService.deposit_amount ?? merchant.default_deposit) <= 0
                              ? (lang === 'th' ? 'ยืนยันการจองคิว' : 'Confirm Booking')
                              : t('confirmAndPayBtn')}
                          </span>
                          <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                        </>
                      )}
                    </button>
                  )
                })()}
              </motion.form>
            )}
          </AnimatePresence>
        </main>
                </>
              )}
        {/* Powered by PawSoon & Legal Links Footer */}
        <div className="flex flex-col items-center justify-center gap-1 text-center text-[11px] text-stone-400 dark:text-stone-500 pt-3 border-t border-stone-900/6 dark:border-stone-100/6">
          <span>Powered by <span className="font-semibold text-stone-600 dark:text-stone-300">PawSoon</span></span>
          <div className="flex items-center gap-2">
            <Link href="/terms" target="_blank" className="hover:text-[#C2410C] dark:hover:text-[#FB923C] hover:underline transition-colors">
              {lang === 'th' ? 'เงื่อนไขบริการ' : 'Terms of Service'}
            </Link>
            <span>•</span>
            <Link href="/privacy" target="_blank" className="hover:text-[#C2410C] dark:hover:text-[#FB923C] hover:underline transition-colors">
              {lang === 'th' ? 'นโยบายความเป็นส่วนตัว' : 'Privacy Policy'}
            </Link>
          </div>
        </div>
        </div>
        </motion.div>
      </div>
    </div>
  )
}

export default function BookingPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4">
          <PawSoonLogo variant="monogram" size="lg" />
        </div>
      }
    >
      <BookingPageContent params={params} />
    </Suspense>
  )
}
