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
  Sparkles,
  Scissors,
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
import { BookingCalendar } from '@/components/BookingCalendar'
import { SegmentedTimeSlotPicker } from '@/components/SegmentedTimeSlotPicker'
import { TurnstileWidget } from '@/components/TurnstileWidget'
import { Tabs } from '@/components/Tabs'
import { BoardingBookingFlow } from '@/components/BoardingBookingFlow'
import { formatBangkokDate, formatBangkokDateTime } from '@/lib/date-utils'
import type { Merchant, Service, ServiceMode, TimeSlotOption, Branch, Staff, Booking } from '@/types/database'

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
  const [isCollapsed, setIsCollapsed] = useState(false)

  // Date & Slot state
  const today = startOfToday()
  const [selectedDate, setSelectedDate] = useState<string>(format(today, 'yyyy-MM-dd'))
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
    const p = new URLSearchParams(searchParams.toString())
    p.set('service', mode)
    router.replace(`/${slug}/book?${p.toString()}`, { scroll: false })
    setStep(1)
    setIsCollapsed(false)
  }

  return (
    <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 flex flex-col font-sans antialiased">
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
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2)}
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
      <div className="grow relative flex flex-col justify-end sm:justify-center items-center px-0 pt-20 sm:px-6 sm:pt-24 pb-0 sm:pb-10 w-full overflow-hidden">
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
          {hasBothServices && (
            <div className="mt-4 w-full max-w-xs px-4">
              <Tabs<ServiceMode>
                ariaLabel={lang === 'th' ? 'เลือกประเภทบริการ' : 'Select service type'}
                size="sm"
                className="w-full"
                value={activeMode}
                onChange={switchMode}
                items={[
                  {
                    id: 'grooming',
                    label: lang === 'th' ? 'อาบน้ำ - ตัดขน' : 'Grooming',
                    icon: <Scissors className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  },
                  {
                    id: 'boarding',
                    label: lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Pet Boarding',
                    icon: <Home className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  },
                ]}
              />
            </div>
          )}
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
            type: 'spring',
            damping: 28,
            stiffness: 280,
          }}
          className="w-full max-w-xl bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-3xl sm:rounded-2xl shadow-[0_16px_40px_-20px_rgba(28,25,23,0.14)] dark:shadow-none h-[calc(100vh-5rem)] sm:h-auto sm:max-h-[calc(100vh-8rem)] flex flex-col overflow-hidden will-change-transform z-10"
        >
          {/* Mobile Pull Indicator / Drag Handle */}
          <div
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="flex flex-col items-center justify-center pt-3 pb-2 shrink-0 cursor-grab active:cursor-grabbing select-none group"
          >
            <div className="w-12 h-1.5 bg-stone-300 dark:bg-stone-700 rounded-full group-hover:bg-orange-500 transition-colors" />
            <span className="text-[10px] text-stone-400 dark:text-stone-500 mt-1 font-medium sm:hidden">
              {isCollapsed ? 'แตะหรือลากขึ้นเพื่อเปิด' : 'ลากลงหรือแตะเพื่อพับ'}
            </span>
          </div>

          {/* Inner Scrollable Container */}
          <div className="overflow-y-auto p-5 sm:p-7 space-y-5 grow overscroll-contain">

        {/* Search Results / Notification Modal when searched from Navbar */}
        {step === 1 && (searchResults !== null || searchError) && (
          <div className="space-y-2.5 pt-1">
            {/* Search Results Display */}
            {searchResults !== null && (
              <div className="bg-stone-50 dark:bg-stone-850/80 border border-stone-200 dark:border-stone-800 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                    <Ticket className="w-3.5 h-3.5 text-primary" />
                    <span>ผลการค้นหาคิว ({searchResults.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchResults(null)
                      setSearchError(null)
                    }}
                    className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <div className="text-center py-3 text-xs text-stone-500 dark:text-stone-400">
                    <p className="font-semibold text-stone-700 dark:text-stone-300">ไม่พบคิวที่ตรงกับข้อมูล</p>
                    <p className="text-[11px] mt-0.5">กรุณาตรวจสอบเบอร์โทรศัพท์หรือรหัสคิวอีกครั้ง</p>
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
                          className="bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 rounded-xl p-3 flex items-center justify-between gap-3 shadow-2xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-md">
                                #{b.id.slice(0, 8).toUpperCase()}
                              </span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase ${
                                isCompleted
                                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400'
                                  : isConfirmed
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                                  : isCancelled
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                              }`}>
                                {isCompleted ? 'เสร็จสิ้น' : isConfirmed ? 'ยืนยันแล้ว' : isCancelled ? 'ยกเลิก' : 'รอชำระ'}
                              </span>
                            </div>
                            <div className="font-bold text-xs text-stone-900 dark:text-white truncate mt-1">
                              {b.services?.title || 'บริการ'}
                            </div>
                            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                              📅 {formatBangkokDateTime(startTime)} น.
                            </div>
                          </div>

                          <Link
                            href={`/${slug}/checking/${b.id}`}
                            className="px-3 py-1.5 bg-primary text-white hover:bg-primary/90 rounded-xl text-xs font-semibold shrink-0 transition flex items-center gap-1 active:scale-95 shadow-xs"
                          >
                            <span>ดูตั๋วคิว</span>
                            <ChevronRight className="w-3 h-3" />
                          </Link>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {searchError && (
              <div className="p-2.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded-xl text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{searchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSearchError(null)}
                  className="text-rose-400 hover:text-rose-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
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
            onStepChange={setStep}
            defaultCustomerName={customerName}
            defaultCustomerPhone={customerPhone}
            defaultCustomerLineId={customerLineId}
          />
        ) : (
          <>
        {/* Progress Bar & Step Subtitle */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-stone-800 dark:text-stone-200">
              {step === 1 && t('step1Title')}
              {step === 2 && t('step2Title')}
              {step === 3 && t('step3Title')}
            </span>
            <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400">
              {t('stepOf', { step })}
            </span>
          </div>
          <div className="w-full bg-stone-100 dark:bg-stone-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-orange-600 dark:bg-orange-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>
        </div>

        <main className="w-full">

          <AnimatePresence mode="wait">
            {/* STEP 1: BRANCH, STAFF & SERVICE SELECTION */}
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                className="space-y-4"
              >
                {/* Branch Selector (Directly from branches table) */}
                {branches.length > 0 && (
                  <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-2.5 shadow-2xs">
                    <label className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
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
                            className={`p-2.5 rounded-xl border text-left text-xs transition active:scale-98 ${isSel
                                ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/40 font-bold text-orange-700 dark:text-orange-300 ring-1 ring-orange-500'
                                : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:border-stone-300'
                              }`}
                          >
                            <div className="font-semibold">{b.name}</div>
                            {b.address && <div className="text-[10px] text-stone-400 mt-0.5 truncate">{b.address}</div>}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Staff / Provider Selector (if staff exist) */}
                {staffList.length > 0 && (
                  <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-2.5 shadow-2xs">
                    <label className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                      <span>{t('selectStaff')}</span>
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedStaff(null)}
                        className={`p-2.5 rounded-xl border text-center text-xs transition active:scale-98 flex flex-col items-center justify-center min-h-[52px] ${selectedStaff === null
                            ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/40 font-bold text-orange-700 dark:text-orange-300 ring-1 ring-orange-500'
                            : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:border-stone-300'
                          }`}
                      >
                        <Sparkles className="w-4 h-4 text-amber-500 mb-1" />
                        <span>{t('anyStaff')}</span>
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
                              className={`p-2 rounded-xl border text-center text-xs transition active:scale-98 flex flex-col items-center justify-center min-h-[52px] ${isSel
                                  ? 'border-orange-600 bg-orange-50/70 dark:bg-orange-950/40 font-bold text-orange-700 dark:text-orange-300 ring-1 ring-orange-500'
                                  : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:border-stone-300'
                                }`}
                            >
                              <div className="w-7 h-7 rounded-full bg-orange-100 dark:bg-orange-900/60 text-orange-600 dark:text-orange-300 font-bold flex items-center justify-center text-[10px] mb-1">
                                {stf.nickname ? stf.nickname.charAt(0) : stf.name.charAt(0)}
                              </div>
                              <span className="font-semibold truncate max-w-full">
                                {stf.nickname || stf.name}
                              </span>
                              <span className="text-[9px] text-stone-400 truncate max-w-full">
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
                  <label className="text-xs font-bold text-stone-900 dark:text-white block px-1">
                    {t('selectService')} ({
                      services.filter((s) => {
                        if (!selectedStaff) return true
                        return selectedStaff.staff_services?.some((ss) => ss.service_id === s.id)
                      }).length
                    })
                  </label>
                  {services
                    .filter((service) => {
                      if (!selectedStaff) return true
                      return selectedStaff.staff_services?.some((ss) => ss.service_id === service.id)
                    })
                    .map((service) => {
                      const isSelected = selectedService?.id === service.id
                      const deposit = service.deposit_amount ?? merchant.default_deposit

                      return (
                        <div
                          key={service.id}
                          onClick={() => {
                            setSelectedService(service)
                            setStep(2)
                          }}
                          className={`p-4 rounded-2xl border transition-all cursor-pointer relative active:scale-[0.99] ${isSelected
                              ? 'bg-orange-50/70 dark:bg-orange-950/40 border-orange-500 ring-1 ring-orange-500'
                              : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 shadow-2xs'
                            }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <h3 className="font-bold text-stone-900 dark:text-white text-base">
                                  {service.title}
                                </h3>
                                {isSelected && (
                                  <span className="w-5 h-5 rounded-full bg-orange-600 dark:bg-orange-500 text-white flex items-center justify-center">
                                    <Check className="w-3 h-3 stroke-[3]" />
                                  </span>
                                )}
                              </div>
                              {service.description && (
                                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                                  {service.description}
                                </p>
                              )}

                              <div className="flex items-center gap-3 mt-3 text-xs">
                                <span className="flex items-center gap-1 text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/60 px-2 py-0.5 rounded-md border border-orange-200 dark:border-orange-800/60 font-semibold">
                                  <Clock className="w-3 h-3" />
                                  {service.duration_min} {t('minutes')}
                                </span>
                                <span className="font-bold text-stone-800 dark:text-stone-200">
                                  ฿{Number(service.price).toLocaleString()}
                                </span>
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                  {Number(deposit) > 0 ? `(${t('depositAmount')} ฿${Number(deposit).toLocaleString()})` : `(${lang === 'th' ? 'ไม่มีมัดจำ' : 'No Deposit'})`}
                                </span>
                              </div>
                            </div>

                            <div className="self-center text-stone-400 dark:text-stone-500">
                              <ChevronRight className="w-5 h-5" />
                            </div>
                          </div>
                        </div>
                      )
                    })}
                </div>
              </motion.div>
            )}

            {/* STEP 2: DATE & TIME SLOT SELECTION */}
            {step === 2 && selectedService && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                className="space-y-5"
              >
                {/* Selected Service Recap */}
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex items-center justify-between shadow-2xs">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-orange-600 dark:text-orange-400 tracking-wider">
                      {t('selectedService')}
                    </span>
                    <p className="text-sm font-bold text-stone-900 dark:text-white">{selectedService.title}</p>
                    {(selectedBranch || selectedStaff) && (
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        {selectedBranch ? `สาขา: ${selectedBranch.name}` : ''}
                        {selectedBranch && selectedStaff ? ' • ' : ''}
                        {selectedStaff ? `ช่าง: ${selectedStaff.nickname || selectedStaff.name}` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => setStep(1)}
                    className="text-xs text-orange-600 dark:text-orange-400 hover:underline font-semibold"
                  >
                    {t('change')}
                  </button>
                </div>

                {/* Interactive Month & Date Calendar */}
                <div>
                  <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 block mb-2">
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
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      {t('selectTimeSlot')} ({selectedService.duration_min} {t('minutes')})
                    </label>
                    {loadingSlots && (
                      <span className="text-[11px] text-orange-600 dark:text-orange-400 animate-pulse font-medium">
                        {t('calculatingSlots')}
                      </span>
                    )}
                  </div>

                  {loadingSlots ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {[1, 2, 3, 4, 5, 6].map((i) => (
                        <div key={i} className="h-11 bg-stone-200 dark:bg-stone-900 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="p-8 text-center bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl">
                      <p className="text-xs text-stone-500 dark:text-stone-400">{t('noAvailableSlots')}</p>
                    </div>
                  ) : (
                    <div className="p-2 sm:p-3 border border-stone-200 dark:border-stone-800 rounded-2xl bg-stone-50/50 dark:bg-stone-950/40">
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
                  disabled={!selectedSlot}
                  onClick={() => setStep(3)}
                  className="w-full py-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 text-white font-semibold text-sm shadow-md shadow-orange-600/20 flex items-center justify-center gap-2 transition disabled:opacity-40 active:scale-98"
                >
                  <span>{t('nextCustomerInfo')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </motion.div>
            )}

            {/* STEP 3: CUSTOMER FORM & CONFIRMATION */}
            {step === 3 && selectedService && selectedSlot && (
              <motion.form
                key="step3"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.2 }}
                onSubmit={handleSubmitBooking}
                className="space-y-4"
              >
                {/* Booking Summary Box */}
                <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-2.5 shadow-2xs">
                  <div className="text-[11px] font-bold text-stone-500 dark:text-stone-400 uppercase tracking-wider mb-1">
                    {t('bookingSummary')}
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-stone-600 dark:text-stone-400">{t('service')}:</span>
                    <span className="font-bold text-stone-900 dark:text-white">{selectedService.title}</span>
                  </div>
                  {selectedBranch && (
                    <div className="flex justify-between text-xs">
                      <span className="text-stone-600 dark:text-stone-400">{t('selectBranch')}:</span>
                      <span className="font-semibold text-stone-800 dark:text-stone-200">{selectedBranch.name}</span>
                    </div>
                  )}
                  {selectedStaff && (
                    <div className="flex justify-between text-xs">
                      <span className="text-stone-600 dark:text-stone-400">{t('selectStaff')}:</span>
                      <span className="font-semibold text-orange-600 dark:text-orange-400">
                        {selectedStaff.nickname || selectedStaff.name} ({selectedStaff.role_title})
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-xs">
                    <span className="text-stone-600 dark:text-stone-400">{t('dateTime')}:</span>
                    <span className="font-bold text-orange-600 dark:text-orange-300">
                      {formatBangkokDate(selectedSlot.startTime)} ({selectedSlot.displayTime} น.)
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-stone-600 dark:text-stone-400">{t('fullPrice')}:</span>
                    <span className="text-stone-800 dark:text-stone-200">฿{Number(selectedService.price).toLocaleString()}</span>
                  </div>
                  <div className="border-t border-stone-200 dark:border-stone-800 pt-2 flex justify-between text-sm font-bold">
                    <span className="text-emerald-600 dark:text-emerald-400">{t('depositToPay')}:</span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      {Number(selectedService.deposit_amount ?? merchant.default_deposit) > 0
                        ? `฿${Number(selectedService.deposit_amount ?? merchant.default_deposit).toLocaleString()}`
                        : (lang === 'th' ? '฿0 (ไม่มีมัดจำ)' : '฿0 (No Deposit)')}
                    </span>
                  </div>
                </div>

                {errorMessage && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-xl text-xs text-rose-600 dark:text-rose-400 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* LINE Profile Auto-Fill Indicator */}
                {lineCustomerProfile && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl flex items-center justify-between shadow-2xs">
                    <div className="flex items-center gap-2.5">
                      {lineCustomerProfile.pictureUrl ? (
                        <img
                          src={lineCustomerProfile.pictureUrl}
                          alt={lineCustomerProfile.displayName}
                          className="w-8 h-8 rounded-full object-cover border border-emerald-500/40"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-[#06C755] text-white font-bold text-xs flex items-center justify-center">
                          L
                        </div>
                      )}
                      <div>
                        <div className="text-xs font-bold text-stone-900 dark:text-white flex items-center gap-1">
                          <span>{lineCustomerProfile.displayName}</span>
                          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">(LINE Profile)</span>
                        </div>
                        <p className="text-[10px] text-stone-500 dark:text-stone-400">
                          {lang === 'th' ? 'ดึงข้อมูลและเชื่อมต่อตั๋วคิวเข้า LINE อัตโนมัติ' : 'Linked for instant LINE booking passes'}
                        </p>
                      </div>
                    </div>
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  </div>
                )}

                {/* Input Fields */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1">
                      {t('customerName')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                        <User className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        required
                        placeholder={t('customerNamePlaceholder')}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-xl text-sm text-stone-900 dark:text-white placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1">
                      {t('customerPhone')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                        <Phone className="w-4 h-4" />
                      </div>
                      <input
                        type="tel"
                        required
                        placeholder={t('customerPhonePlaceholder')}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-xl text-sm text-stone-900 dark:text-white placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1">
                      {t('customerLineId')}
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        placeholder={t('customerLineIdPlaceholder')}
                        value={customerLineId}
                        onChange={(e) => setCustomerLineId(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 bg-stone-50 dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-xl text-sm text-stone-900 dark:text-white placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1">
                      {t('customerNotes')}
                    </label>
                    <div className="relative">
                      <div className="absolute top-2.5 left-0 pl-3 pointer-events-none text-stone-400 dark:text-stone-500">
                        <FileText className="w-4 h-4" />
                      </div>
                      <textarea
                        rows={2}
                        placeholder={t('customerNotesPlaceholder')}
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        className="resize-none w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-950 border border-stone-300 dark:border-stone-800 rounded-xl text-sm text-stone-900 dark:text-white placeholder-stone-400 dark:placeholder-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition"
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
                      className={`w-full py-3.5 rounded-xl font-semibold text-sm shadow-md flex items-center justify-center gap-2 transition active:scale-98 ${
                        isSubmitDisabled
                          ? 'bg-stone-300 dark:bg-stone-800 text-stone-500 dark:text-stone-400 cursor-not-allowed shadow-none'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20 cursor-pointer'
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
                          <ChevronRight className="w-4 h-4" />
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
        <div className="flex flex-col items-center justify-center gap-1.5 text-center text-[11px] text-stone-400 dark:text-stone-500 pt-1">
          <span>Powered by <span className='font-bold'>PawSoon</span></span>
          <div className="flex items-center gap-2">
            <Link href="/terms" target="_blank" className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline transition">
              {lang === 'th' ? 'เงื่อนไขบริการ' : 'Terms of Service'}
            </Link>
            <span>•</span>
            <Link href="/privacy" target="_blank" className="hover:text-orange-600 dark:hover:text-orange-400 hover:underline transition">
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
