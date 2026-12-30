'use client'

import { useEffect, useState, useCallback, use, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  AlertCircle,
  Users,
  Plus,
  Trash2,
  Edit3,
  Lock,
  Settings,
  Image as ImageIcon,
  Scissors,
  Home,
  Coffee,
  X,
  KeyRound,
  LogOut,
  Building2,
  PhoneCall,
  UserPlus,
  ChevronLeft,
  ChevronRight,
  User,
  Share2,
  Sun,
  CloudSun,
  Sunset,
  Moon,
  Globe,
  Copy,
  Check
} from 'lucide-react'
import { format, startOfToday, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, addMonths, subMonths, isSameMonth } from 'date-fns'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { apiFetch, resolveMediaUrl } from '@/lib/api-client'
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents'
import {
  updateBookingStatusAction,
  createBlockedSlotAction,
  deleteBlockedSlotAction,
  saveServiceAction,
  deleteServiceAction,
  createManualBookingAction,
  saveStaffAction,
  deleteStaffAction
} from '@/app/actions/dashboard'
import {
  checkMerchantAuthAction,
  verifyMerchantPinAction,
  verifyMerchantLiffAction,
  logoutMerchantAction
} from '@/app/actions/auth'
import { FormattedDateInput } from '@/components/FormattedDateInput'
import { TimePicker24h } from '@/components/TimePicker24h'
import { computeAvailableSlots } from '@/lib/slot-engine'
import { SegmentedTimeSlotPicker } from '@/components/SegmentedTimeSlotPicker'
import { useLanguage } from '@/context/LanguageContext'
import { useTheme } from '@/context/ThemeContext'
import { NavbarControls } from '@/components/NavbarControls'
import { PawSoonLogo } from '@/components/PawSoonLogo'

import { CustomDropdown } from '@/components/CustomDropdown'
import { ConfirmModal } from '@/components/ConfirmModal'
import { Tabs, type TabItem } from '@/components/Tabs'
import { BoardingDashboardPanel } from '@/components/BoardingDashboardPanel'
import type { Booking, Merchant, Service, ServiceMode, Slot, BookingStatus, TimeSlotOption, Branch, Staff } from '@/types/database'

function cellCorners(i: number, n: number, cols: number) {
  const row = Math.floor(i / cols)
  const col = i % cols
  const lastRow = Math.floor((n - 1) / cols)
  return {
    tl: i === 0,
    tr: i === Math.min(n, cols) - 1,
    bl: row === lastRow && col === 0,
    br: i === n - 1 || (n % cols !== 0 && row === lastRow - 1 && col === cols - 1),
  }
}

function getGridCellRadius(i: number, n: number): string {
  const c1 = cellCorners(i, n, 1)
  const c2 = cellCorners(i, n, 2)
  const c3 = cellCorners(i, n, 3)
  return [
    c1.tl ? 'rounded-tl-2xl' : 'rounded-tl-none',
    c1.tr ? 'rounded-tr-2xl' : 'rounded-tr-none',
    c1.bl ? 'rounded-bl-2xl' : 'rounded-bl-none',
    c1.br ? 'rounded-br-2xl' : 'rounded-br-none',
    c2.tl ? 'sm:rounded-tl-2xl' : 'sm:rounded-tl-none',
    c2.tr ? 'sm:rounded-tr-2xl' : 'sm:rounded-tr-none',
    c2.bl ? 'sm:rounded-bl-2xl' : 'sm:rounded-bl-none',
    c2.br ? 'sm:rounded-br-2xl' : 'sm:rounded-br-none',
    c3.tl ? 'lg:rounded-tl-2xl' : 'lg:rounded-tl-none',
    c3.tr ? 'lg:rounded-tr-2xl' : 'lg:rounded-tr-none',
    c3.bl ? 'lg:rounded-bl-2xl' : 'lg:rounded-bl-none',
    c3.br ? 'lg:rounded-br-2xl' : 'lg:rounded-br-none',
  ].join(' ')
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export default function DashboardPage({ params }: PageProps) {
  const resolvedParams = use(params)
  const slug = resolvedParams.slug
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
  const userMenuRef = useRef<HTMLDivElement>(null)

  const [branchMenuOpen, setBranchMenuOpen] = useState(false)
  const branchMenuRef = useRef<HTMLDivElement>(null)

  const [copiedLink, setCopiedLink] = useState(false)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
      if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
        setBranchMenuOpen(false)
      }
    }
    if (userMenuOpen || branchMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [userMenuOpen, branchMenuOpen])

  const [merchant, setMerchant] = useState<Merchant | null>(null)
  const [branches, setBranches] = useState<Branch[]>([])
  const [staffList, setStaffList] = useState<Staff[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const searchParams = useSearchParams()

  // Active Tab synced with URL
  const tabParam = searchParams.get('tab')
  const initialTab: 'bookings' | 'block-slots' | 'services' = 
    tabParam === 'block-slots' || tabParam === 'services' ? tabParam : 'bookings'

  const [activeTab, setActiveTabState] = useState<'bookings' | 'block-slots' | 'services'>(initialTab)

  // Ensure default URL query ?tab=bookings if no tab param is present or if URL changes
  useEffect(() => {
    if (!tabParam) {
      const params = new URLSearchParams(searchParams.toString())
      params.set('tab', 'bookings')
      router.replace(`/${slug}/dashboard?${params.toString()}`, { scroll: false })
      setActiveTabState('bookings')
    } else if (tabParam === 'bookings' || tabParam === 'block-slots' || tabParam === 'services') {
      setActiveTabState(tabParam)
    }
  }, [tabParam, router, slug, searchParams])

  function setActiveTab(tab: 'bookings' | 'block-slots' | 'services') {
    setActiveTabState(tab)
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', tab)
    router.replace(`/${slug}/dashboard?${params.toString()}`, { scroll: false })
  }

  // Dual-service mode (?service=grooming|boarding) synced with URL
  const serviceParam = searchParams.get('service')
  const [boardingManualOpen, setBoardingManualOpen] = useState(false)
  const [boardingPreselectedRoomId, setBoardingPreselectedRoomId] = useState<string | undefined>(undefined)

  function setActiveService(mode: ServiceMode) {
    const params = new URLSearchParams(searchParams.toString())
    params.set('service', mode)
    if (!params.get('tab')) params.set('tab', activeTab)
    router.replace(`/${slug}/dashboard?${params.toString()}`, { scroll: false })
  }

  // Date & Calendar State for Bookings
  const today = startOfToday()
  const [selectedDate, setSelectedDate] = useState<string>(format(today, 'yyyy-MM-dd'))
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => startOfMonth(today))
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all')
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all')
  const [timelinePeriodFilter, setTimelinePeriodFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening' | 'night'>('all')

  function handleSelectBranch(branchId: string) {
    setSelectedBranchFilter(branchId)
    try {
      localStorage.setItem(`pawsoon_selected_branch_${slug}`, branchId)
    } catch { }
  }

  // Selected Slip Modal
  const [selectedSlipUrl, setSelectedSlipUrl] = useState<string | null>(null)

  // Service Edit/New Modal state
  const [editingService, setEditingService] = useState<Partial<Service> | null>(null)
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false)



  // Staff Edit/New Modal state
  const [editingStaff, setEditingStaff] = useState<Partial<Staff> & { serviceIds?: string[] } | null>(null)
  const [isStaffModalOpen, setIsStaffModalOpen] = useState(false)

  // Manual Booking Modal state
  const [isManualBookingModalOpen, setIsManualBookingModalOpen] = useState(false)
  const [manualBookingForm, setManualBookingForm] = useState({
    service_id: '',
    branch_id: '',
    staff_id: '',
    date: format(today, 'yyyy-MM-dd'),
    selectedSlot: null as TimeSlotOption | null,
    customer_name: '',
    notes: 'ลูกค้าโทรจอง / หน้าร้าน',
    deposit_amount: '0',
    status: 'confirmed' as BookingStatus,
  })

  // Quick Block Slot form state
  const [blockStartTime, setBlockStartTime] = useState('12:00')
  const [blockEndTime, setBlockEndTime] = useState('13:00')
  const [blockReason, setBlockReason] = useState('')

  // Confirmation Alert Modal state (for delete block, cancel booking, delete service, delete staff)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean
    type: 'delete_block' | 'cancel_booking' | 'delete_service' | 'delete_staff'
    id: string
    title: string
    description: string
    confirmText?: string
    confirmVariant?: 'danger' | 'warning' | 'primary'
    details?: React.ReactNode
  } | null>(null)
  const [isConfirmLoading, setIsConfirmLoading] = useState(false)



  // Available Slots for Manual Booking Modal (Must be declared at top level)
  const selectedManualService = services.find((s) => s.id === manualBookingForm.service_id) || services[0]
  const selectedManualBranch = branches.find((b) => b.id === manualBookingForm.branch_id) || null
  const manualSlots = useMemo(() => {
    if (!merchant || !manualBookingForm.date) return []
    const duration = selectedManualService?.duration_min || 30
    const activeStaff = staffList.filter((s) => {
      if (!s.is_active) return false
      if (manualBookingForm.branch_id && s.branch_id && s.branch_id !== manualBookingForm.branch_id) {
        return false
      }
      return true
    })

    return computeAvailableSlots({
      merchant,
      branch: selectedManualBranch,
      staffId: manualBookingForm.staff_id || null,
      staffList: activeStaff,
      dateStr: manualBookingForm.date,
      durationMin: duration,
      existingBookings: bookings,
      blockedSlots: slots,
    })
  }, [merchant, selectedManualBranch, manualBookingForm.staff_id, manualBookingForm.branch_id, manualBookingForm.date, selectedManualService, bookings, slots, staffList])

  // Scroll state for navbar styling
  const [isScrolled, setIsScrolled] = useState(false)
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24)
    }
    const raf = window.requestAnimationFrame(handleScroll)
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', handleScroll)
    }
  }, [])

  // Lock background scroll when any modal is open
  const isAnyModalOpen = Boolean(selectedSlipUrl || isStaffModalOpen || isServiceModalOpen || isManualBookingModalOpen)
  useEffect(() => {
    if (isAnyModalOpen) {
      const originalStyle = window.getComputedStyle(document.body).overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = originalStyle
      }
    }
  }, [isAnyModalOpen])

  // Active Selected Branch for display & calculations
  const activeSelectedBranch = selectedBranchFilter === 'all'
    ? null
    : branches.find((b) => b.id === selectedBranchFilter) || null

  // Check Authentication & Load initial data
  useEffect(() => {
    async function initAuthAndData() {
      // 0. Load cached LINE profile if available
      try {
        const cachedProfile = localStorage.getItem('pawsoon_admin_line_profile')
        if (cachedProfile) {
          setLineProfile(JSON.parse(cachedProfile))
        }
      } catch { }

      // 1. Check if user has active session
      const authStatus = await checkMerchantAuthAction(slug)
      if (authStatus.isAuthenticated) {
        setIsAuthenticated(true)
        await loadDashboardData()
        return
      }

      // 2. If inside LINE LIFF, try automatic LINE verification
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
            await loadDashboardData()
            return
          }
        }
      } catch {
        // LIFF fallback
      }

      // 3. Fallback: Require PIN
      setIsAuthenticated(false)
      setLoading(false)
    }

    initAuthAndData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug])

  const refreshDashboard = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true)
    const res = await apiFetch<{
      success: boolean
      shop?: Merchant
      branches?: Branch[]
      staff?: Staff[]
      services?: Service[]
      bookings?: Booking[]
      blockedSlots?: Slot[]
    }>(`/api/v1/dashboard/${encodeURIComponent(slug)}/overview`)

    if (!res.success || !res.shop) {
      if (showSpinner) setLoading(false)
      return
    }

    setMerchant(res.shop)
    const branchData = res.branches || []
    setBranches(branchData)

    if (showSpinner && branchData.length > 0) {
      try {
        const savedBranchId = localStorage.getItem(`pawsoon_selected_branch_${slug}`)
        if (savedBranchId) {
          const exists = savedBranchId === 'all' || branchData.some((b) => b.id === savedBranchId)
          if (exists) {
            setSelectedBranchFilter(savedBranchId)
          } else {
            setSelectedBranchFilter(branchData[0].id)
            localStorage.setItem(`pawsoon_selected_branch_${slug}`, branchData[0].id)
          }
        } else {
          setSelectedBranchFilter(branchData[0].id)
          localStorage.setItem(`pawsoon_selected_branch_${slug}`, branchData[0].id)
        }
      } catch { }
    }

    setStaffList(res.staff || [])
    setServices(res.services || [])
    setBookings(res.bookings || [])
    setSlots(res.blockedSlots || [])
    if (showSpinner) setLoading(false)
  }, [slug])

  async function loadDashboardData() {
    await refreshDashboard(true)
  }

  function playNotificationSound() {
    try {
      const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const audioCtx = new AudioCtxClass()
      const now = audioCtx.currentTime

      const osc = audioCtx.createOscillator()
      const gain = audioCtx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(880, now)
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.04)
      gain.gain.setValueAtTime(0.35, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28)

      const overtone = audioCtx.createOscillator()
      const overtoneGain = audioCtx.createGain()
      overtone.type = 'triangle'
      overtone.frequency.setValueAtTime(1760, now)
      overtoneGain.gain.setValueAtTime(0.12, now)
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)

      osc.connect(gain)
      gain.connect(audioCtx.destination)
      overtone.connect(overtoneGain)
      overtoneGain.connect(audioCtx.destination)

      osc.start(now)
      overtone.start(now)
      osc.stop(now + 0.28)
      overtone.stop(now + 0.12)
    } catch {
      // AudioContext not allowed or unsupported
    }
  }

  useRealtimeEvents({
    topics: merchant?.id ? [`dashboard:${merchant.id}`] : [],
    slug,
    enabled: Boolean(isAuthenticated && merchant?.id),
    onEvent: async (ev) => {
      if (ev.table === 'bookings' && ev.op === 'INSERT') {
        playNotificationSound()
        toast.success('🎉 มีการจองคิวใหม่เข้ามา!', {
          duration: 6000,
        })
      } else if (ev.table === 'bookings' && ev.op === 'UPDATE') {
        toast.info('🔄 อัปเดตสถานะคิวเรียบร้อย')
      }
      await refreshDashboard(false)
    },
  })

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
    await loadDashboardData()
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
    setIsAuthenticated(false)
    setPinInput('')
    toast.success('ออกจากระบบเรียบร้อยแล้ว')
  }

  // Handle status update
  async function handleStatusChange(bookingId: string, newStatus: BookingStatus) {
    const res = await updateBookingStatusAction(bookingId, newStatus, slug)
    if (res.success) {
      toast.success(t('settingsSaved'))
      loadDashboardData()
    }
  }

  // Handle Quick Block Slot
  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault()
    if (!merchant) return

    const startISO = new Date(`${selectedDate}T${blockStartTime}:00`).toISOString()
    const endISO = new Date(`${selectedDate}T${blockEndTime}:00`).toISOString()

    const res = await createBlockedSlotAction({
      merchantId: merchant.id,
      merchantSlug: slug,
      startTime: startISO,
      endTime: endISO,
      reason: blockReason || t('reasonPlaceholder'),
    })

    if (res.success) {
      toast.success(t('saveBlockBtn'))
      loadDashboardData()
      setBlockReason('')
    }
  }

  // Handle Delete Block Slot
  async function handleDeleteBlock(slotId: string) {
    const res = await deleteBlockedSlotAction(slotId, slug)
    if (res.success) {
      toast.success(t('delete'))
      loadDashboardData()
    }
  }

  // Handle Manual Booking (Phone / Walk-in)
  async function handleCreateManualBooking(e: React.FormEvent) {
    e.preventDefault()
    if (!merchant) return

    if (!manualBookingForm.service_id) {
      toast.error('กรุณาเลือกบริการ')
      return
    }

    if (!manualBookingForm.selectedSlot) {
      toast.error('กรุณาเลือกรอบเวลาที่ต้องการลงคิว')
      return
    }

    if (!manualBookingForm.customer_name.trim()) {
      toast.error('กรุณากรอกชื่อลูกค้า')
      return
    }

    const res = await createManualBookingAction({
      merchantId: merchant.id,
      merchantSlug: slug,
      serviceId: manualBookingForm.service_id,
      branchId: manualBookingForm.branch_id || undefined,
      staffId: manualBookingForm.staff_id || undefined,
      startTime: manualBookingForm.selectedSlot.startTime,
      endTime: manualBookingForm.selectedSlot.endTime,
      customerName: manualBookingForm.customer_name,
      notes: manualBookingForm.notes,
      depositAmount: Number(manualBookingForm.deposit_amount) || 0,
      status: 'confirmed',
    })

    if (res.success) {
      toast.success(t('bookingCreatedSuccess'))
      setIsManualBookingModalOpen(false)
      setManualBookingForm({
        service_id: '',
        branch_id: '',
        staff_id: '',
        date: selectedDate,
        selectedSlot: null,
        customer_name: '',
        notes: 'ลูกค้าโทรจอง / หน้าร้าน',
        deposit_amount: '0',
        status: 'confirmed',
      })
      loadDashboardData()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาดในการลงคิว')
    }
  }

  // Handle Save Service
  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault()
    if (!merchant || !editingService) return

    const res = await saveServiceAction({
      id: editingService.id,
      merchantId: merchant.id,
      merchantSlug: slug,
      title: editingService.title || '',
      description: editingService.description || '',
      duration_min: Number(editingService.duration_min) || 60,
      price: Number(editingService.price) || 0,
      deposit_amount: editingService.deposit_amount ? Number(editingService.deposit_amount) : undefined,
      is_active: editingService.is_active ?? true,
    })

    if (res.success) {
      toast.success(t('settingsSaved'))
      setIsServiceModalOpen(false)
      setEditingService(null)
      loadDashboardData()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาดในการบันทึกบริการ')
    }
  }

  // Handle Delete Service
  async function handleDeleteService(serviceId: string) {
    const res = await deleteServiceAction(serviceId, slug)
    if (res.success) {
      toast.success(t('delete'))
      loadDashboardData()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาดในการลบบริการ')
    }
  }



  // Handle Save Staff
  async function handleSaveStaff(e: React.FormEvent) {
    e.preventDefault()
    if (!merchant || !editingStaff) return
    if (!editingStaff.name?.trim()) {
      toast.error('กรุณากรอกชื่อช่าง / ผู้ให้บริการ')
      return
    }

    const res = await saveStaffAction({
      id: editingStaff.id,
      merchantId: merchant.id,
      merchantSlug: slug,
      branchId: editingStaff.branch_id || undefined,
      name: editingStaff.name,
      nickname: editingStaff.nickname || undefined,
      role_title: editingStaff.role_title || undefined,
      avatar_url: editingStaff.avatar_url || undefined,
      is_active: editingStaff.is_active ?? true,
      serviceIds: editingStaff.serviceIds || [],
    })

    if (res.success) {
      toast.success(t('settingsSaved'))
      setIsStaffModalOpen(false)
      setEditingStaff(null)
      loadDashboardData()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาด')
    }
  }

  // Handle Delete Staff
  async function handleDeleteStaff(staffId: string) {
    const res = await deleteStaffAction(staffId, slug)
    if (res.success) {
      toast.success(t('delete'))
      setIsStaffModalOpen(false)
      setEditingStaff(null)
      loadDashboardData()
    } else {
      toast.error(res.error || 'เกิดข้อผิดพลาด')
    }
  }

  // Execute confirmed action from custom modal
  async function handleExecuteConfirm() {
    if (!confirmModal) return
    setIsConfirmLoading(true)
    try {
      if (confirmModal.type === 'delete_block') {
        await handleDeleteBlock(confirmModal.id)
      } else if (confirmModal.type === 'cancel_booking') {
        await handleStatusChange(confirmModal.id, 'cancelled')
      } else if (confirmModal.type === 'delete_service') {
        await handleDeleteService(confirmModal.id)
      } else if (confirmModal.type === 'delete_staff') {
        await handleDeleteStaff(confirmModal.id)
      }
      setConfirmModal(null)
    } finally {
      setIsConfirmLoading(false)
    }
  }



  // 1. Loading State
  if (loading && isAuthenticated === null) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4">
        <div className="w-8 h-8 border-2 border-[#C2410C] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  // 2. AUTHENTICATION GATE SCREEN (PIN / LINE LOGIN)
  if (isAuthenticated === false) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 flex flex-col justify-between p-4 sm:p-6 transition-colors">
        <div className="flex justify-between items-center max-w-md w-full mx-auto">
          <Link href="/" className="inline-flex items-center">
            <PawSoonLogo size="md" />
          </Link>
          <NavbarControls />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-sm w-full mx-auto bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-6 sm:p-8 shadow-[0_12px_32px_-16px_rgba(28,25,23,0.1)] dark:shadow-none space-y-5"
        >
          <div className="text-center space-y-2">
            <div className="w-11 h-11 bg-[#FAF7F2] dark:bg-[#161412] text-[#C2410C] dark:text-[#FB923C] border border-stone-900/10 dark:border-stone-100/10 rounded-xl flex items-center justify-center mx-auto">
              <KeyRound className="w-5 h-5" strokeWidth={1.5} />
            </div>
            <h1 className="text-xl font-semibold text-stone-900 dark:text-stone-100 font-heading">
              {lang === 'th' ? 'ยืนยันตัวตนเจ้าของร้าน' : 'Merchant Authentication'}
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              {merchant ? merchant.name : 'ร้านค้า'}
            </p>
          </div>

          <form onSubmit={handleVerifyPin} className="space-y-4">
            <div>
              <label htmlFor="merchant-pin" className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2 text-center">
                {lang === 'th' ? 'กรอกรหัส PIN ร้านค้า (4–6 หลัก)' : 'Enter Merchant PIN'}
              </label>
              <input
                id="merchant-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••"
                className="w-full h-12 text-center tracking-[0.45em] text-2xl font-semibold rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:ring-2 focus:ring-[#C2410C]/15 focus:outline-none transition-colors"
                autoFocus
              />
              {pinError && (
                <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 text-center mt-2 font-medium">
                  {pinError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={verifyingPin || pinInput.length < 4}
              className="w-full h-11 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-xl transition-colors cursor-pointer text-sm"
            >
              {verifyingPin ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  {t('loading')}
                </span>
              ) : (
                lang === 'th' ? 'เข้าสู่ระบบด้วยรหัส PIN' : 'Sign in with PIN'
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="border-t border-stone-900/10 dark:border-stone-100/10 w-full" />
            <span className="bg-white dark:bg-[#1E1B18] px-3 text-xs font-medium text-stone-400 dark:text-stone-500">
              {lang === 'th' ? 'หรือ' : 'Or'}
            </span>
            <div className="border-t border-stone-900/10 dark:border-stone-100/10 w-full" />
          </div>

          {/* LINE Login Button */}
          <button
            type="button"
            onClick={handleLineLogin}
            disabled={loggingInWithLine}
            className="w-full h-11 bg-[#06C755] hover:bg-[#05b34c] active:bg-[#049f43] text-white font-medium rounded-xl transition-colors cursor-pointer text-sm flex items-center justify-center gap-2.5 disabled:opacity-50"
          >
            {loggingInWithLine ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>กำลังเชื่อมต่อ LINE...</span>
              </span>
            ) : (
              <>
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M24 10.304c0-5.369-5.383-9.738-12-9.738-6.616 0-12 4.369-12 9.738 0 4.814 4.269 8.846 10.035 9.608.391.082.922.258 1.057.592.122.303.079.778.039 1.085l-.171 1.027c-.053.303-.242 1.186 1.039.647 1.281-.54 6.911-4.069 9.428-6.967 1.739-1.907 2.573-3.844 2.573-5.292z" />
                </svg>
                <span>{lang === 'th' ? 'เข้าสู่ระบบด้วย LINE' : 'Log in with LINE'}</span>
              </>
            )}
          </button>

          <p className="text-xs text-stone-500 dark:text-stone-400 text-center leading-relaxed">
            {lang === 'th'
              ? 'เข้าสู่ระบบสะดวกด้วยการสแกน QR Code ผ่านแอป LINE บนมือถือ'
              : 'Scan QR code with your LINE app to log in instantly'}
          </p>
        </motion.div>

        <div className="text-center text-xs text-stone-500 dark:text-stone-400">
          © {new Date().getFullYear()} PawSoon
        </div>
      </div>
    )
  }

  // 3. Shop Not Found
  if (!merchant) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4 text-center">
        <div className="max-w-md bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-8">
          <AlertCircle className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto mb-3" strokeWidth={1.5} />
          <h1 className="text-xl font-semibold text-stone-900 dark:text-stone-100 font-heading mb-1">ไม่พบร้านค้านี้</h1>
        </div>
      </div>
    )
  }

  // Partition enabled services, bookings, room types, and blocked slots
  const enabledServices: ServiceMode[] =
    Array.isArray(merchant.enabled_services) && merchant.enabled_services.length > 0
      ? merchant.enabled_services
      : ['grooming']
  const hasBothServices = enabledServices.includes('grooming') && enabledServices.includes('boarding')
  const activeService: ServiceMode =
    serviceParam === 'boarding' && enabledServices.includes('boarding')
      ? 'boarding'
      : serviceParam === 'grooming' && enabledServices.includes('grooming')
        ? 'grooming'
        : enabledServices[0]
  const isBoardingMode = activeService === 'boarding'

  const groomingBookings = bookings.filter((b) => b.booking_type !== 'boarding')
  const boardingBookings = bookings.filter((b) => b.booking_type === 'boarding')
  const groomingServices = services.filter((s) => s.service_type !== 'boarding')
  const boardingRooms = services.filter((s) => s.service_type === 'boarding')
  const groomingSlots = slots.filter((sl) => !sl.service_id)
  const boardingSlots = slots.filter((sl) => Boolean(sl.service_id))

  // Filter Bookings for Metrics according to selected branch
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const branchBookings = selectedBranchFilter === 'all'
    ? groomingBookings
    : groomingBookings.filter((b) => b.branch_id === selectedBranchFilter)

  const todayBookings = branchBookings.filter((b) => b.start_time.startsWith(todayStr))
  const todayConfirmed = todayBookings.filter((b) => b.status === 'confirmed')
  const todayPendingCount = todayBookings.filter((b) => b.status === 'pending_payment').length
  const todayCompletedCount = todayBookings.filter((b) => b.status === 'completed').length
  const todayActiveCount = todayBookings.filter((b) => b.status !== 'cancelled').length
  const todayConfirmedRate = todayActiveCount > 0
    ? Math.round(((todayConfirmed.length + todayCompletedCount) / todayActiveCount) * 100)
    : 0
  const todayDepositTotal = todayConfirmed.reduce((sum, b) => sum + Number(b.deposit_amount), 0)
  const todayExpectedTotal = todayBookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + Number(b.services?.price || b.service?.price || 0), 0)
  const activeBranchStaffCount = staffList.filter(
    (s) => s.is_active && (selectedBranchFilter === 'all' || !s.branch_id || s.branch_id === selectedBranchFilter)
  ).length

  // Calendar Grid Helpers
  const monthStart = startOfMonth(calendarMonth)
  const calendarDays = eachDayOfInterval({
    start: startOfWeek(monthStart),
    end: endOfWeek(endOfMonth(monthStart)),
  })
  const bookingDateSet = new Set(
    branchBookings.filter((b) => b.status !== 'cancelled').map((b) => b.start_time.slice(0, 10))
  )
  const thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
  const calendarMonthLabel = lang === 'th'
    ? `${thaiMonths[calendarMonth.getMonth()]} ${calendarMonth.getFullYear()}`
    : format(calendarMonth, 'MMMM yyyy')
  const weekdayLabels = lang === 'th'
    ? ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
    : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

  const activePageTitle = isBoardingMode
    ? activeTab === 'bookings'
      ? (lang === 'th' ? 'ตารางห้องพัก' : 'Room Schedule')
      : activeTab === 'block-slots'
        ? (lang === 'th' ? 'ปิดปรับปรุงห้อง' : 'Block Rooms')
        : (lang === 'th' ? 'ประเภทห้องพัก' : 'Room Types')
    : activeTab === 'bookings'
      ? t('tabBookings')
      : activeTab === 'block-slots'
        ? t('tabBlockSlots')
        : (lang === 'th' ? 'ช่าง และบริการ' : 'Staff & Services')

  const copyBookingLink = () => {
    const query = hasBothServices ? `?service=${activeService}` : ''
    const bookUrl = `${window.location.origin}/${slug}/book${query}`
    navigator.clipboard.writeText(bookUrl)
    setCopiedLink(true)
    toast.success(lang === 'th' ? 'คัดลอกลิงก์จองคิวเรียบร้อยแล้ว' : 'Booking link copied to clipboard')
    setTimeout(() => setCopiedLink(false), 2000)
  }

  const openManualBookingModal = () => {
    if (isBoardingMode) {
      setBoardingPreselectedRoomId(boardingRooms[0]?.id)
      setBoardingManualOpen(true)
      return
    }
    const repService = groomingServices.find((s) => s.is_active !== false) || groomingServices[0]
    setManualBookingForm({
      service_id: repService?.id || '',
      branch_id: selectedBranchFilter !== 'all' ? selectedBranchFilter : '',
      staff_id: selectedStaffFilter !== 'all' ? selectedStaffFilter : '',
      date: selectedDate,
      selectedSlot: null,
      customer_name: '',
      notes: 'ลูกค้าโทรจอง / หน้าร้าน',
      deposit_amount: String(repService?.deposit_amount ?? merchant.default_deposit ?? 0),
      status: 'confirmed',
    })
    setIsManualBookingModalOpen(true)
  }

  // Filtered Bookings for Table
  const filteredBookings = groomingBookings.filter((b) => {
    const matchDate = b.start_time.startsWith(selectedDate)
    const matchStatus = statusFilter === 'all' || b.status === statusFilter
    const matchBranch = selectedBranchFilter === 'all' || b.branch_id === selectedBranchFilter
    const matchStaff = selectedStaffFilter === 'all' || b.staff_id === selectedStaffFilter
    return matchDate && matchStatus && matchBranch && matchStaff
  })

  // 4. MAIN AUTHENTICATED DASHBOARD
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
          <button
            type="button"
            onClick={() => setActiveTab('bookings')}
            className={`w-full h-11 flex items-center justify-between px-3.5 rounded-xl text-sm transition-colors cursor-pointer border ${
              activeTab === 'bookings'
                ? 'bg-white dark:bg-[#24201C] text-stone-900 dark:text-stone-100 font-medium border-stone-900/8 dark:border-stone-100/8 shadow-[0_1px_2px_rgba(28,25,23,0.05)]'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 border-transparent'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <CalendarIcon
                className={`w-4 h-4 shrink-0 ${
                  activeTab === 'bookings'
                    ? 'text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
                strokeWidth={1.5}
              />
              <span className="truncate">
                {isBoardingMode ? (lang === 'th' ? 'ตารางห้องพัก' : 'Room Schedule') : t('tabBookings')}
              </span>
            </span>
            <span className="text-xs font-mono tabular-nums text-stone-400 dark:text-stone-500">
              {isBoardingMode ? boardingBookings.length : branchBookings.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('block-slots')}
            className={`w-full h-11 flex items-center justify-between px-3.5 rounded-xl text-sm transition-colors cursor-pointer border ${
              activeTab === 'block-slots'
                ? 'bg-white dark:bg-[#24201C] text-stone-900 dark:text-stone-100 font-medium border-stone-900/8 dark:border-stone-100/8 shadow-[0_1px_2px_rgba(28,25,23,0.05)]'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 border-transparent'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Lock
                className={`w-4 h-4 shrink-0 ${
                  activeTab === 'block-slots'
                    ? 'text-[#C2410C] dark:text-[#FB923C]'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
                strokeWidth={1.5}
              />
              <span className="truncate">
                {isBoardingMode ? (lang === 'th' ? 'ปิดปรับปรุงห้อง' : 'Block Rooms') : t('tabBlockSlots')}
              </span>
            </span>
            <span className="text-xs font-mono tabular-nums text-stone-400 dark:text-stone-500">
              {isBoardingMode ? boardingSlots.length : groomingSlots.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`w-full h-11 flex items-center justify-between px-3.5 rounded-xl text-sm transition-colors cursor-pointer border ${
              activeTab === 'services'
                ? 'bg-white dark:bg-[#24201C] text-stone-900 dark:text-stone-100 font-medium border-stone-900/8 dark:border-stone-100/8 shadow-[0_1px_2px_rgba(28,25,23,0.05)]'
                : 'text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 border-transparent'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              {isBoardingMode ? (
                <Home
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === 'services'
                      ? 'text-[#C2410C] dark:text-[#FB923C]'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                  strokeWidth={1.5}
                />
              ) : (
                <Users
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === 'services'
                      ? 'text-[#C2410C] dark:text-[#FB923C]'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                  strokeWidth={1.5}
                />
              )}
              <span className="truncate">
                {isBoardingMode
                  ? (lang === 'th' ? 'ประเภทห้องพัก' : 'Room Types')
                  : (lang === 'th' ? 'ช่าง และบริการ' : 'Staff & Services')}
              </span>
            </span>
            <span className="text-xs font-mono tabular-nums text-stone-400 dark:text-stone-500">
              {isBoardingMode ? boardingRooms.length : groomingServices.length}
            </span>
          </button>

          <div className="pt-3 mt-3 border-t border-stone-900/8 dark:border-stone-100/8">
            <Link
              href={`/${slug}/settings`}
              className="w-full h-11 flex items-center gap-3 px-3.5 rounded-xl text-sm text-stone-600 dark:text-stone-400 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 hover:text-stone-900 dark:hover:text-stone-100 transition-colors border border-transparent"
            >
              <Settings className="w-4 h-4 shrink-0 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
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

      {/* MOBILE / TABLET HEADER (Transparent before scroll -> crisp glass on scroll) */}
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
            <Link href="/" aria-label="กลับสู่หน้าแรก PawSoon" className="shrink-0 rounded-lg transition-transform duration-300">
              <PawSoonLogo size={isScrolled ? 'md' : 'lg'} />
            </Link>
            <span className="h-4 w-px bg-stone-900/12 dark:bg-stone-100/12 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-stone-800 dark:text-stone-200 truncate font-heading">
              {merchant.name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Copy Customer Booking Link Button */}
            <button
              type="button"
              onClick={copyBookingLink}
              aria-label={lang === 'th' ? 'คัดลอกลิงก์จองคิว' : 'Copy Booking Link'}
              title={copiedLink ? (lang === 'th' ? 'คัดลอกแล้ว' : 'Copied') : (lang === 'th' ? 'คัดลอกลิงก์จองคิว' : 'Copy Booking Link')}
              className={`w-11 h-11 rounded-xl border transition-colors aspect-square shrink-0 flex items-center justify-center cursor-pointer ${
                copiedLink
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border-teal-700/30 dark:border-teal-400/30'
                  : 'bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] text-stone-700 dark:text-stone-200 border-stone-900/12 dark:border-stone-100/12'
              }`}
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-teal-700 dark:text-teal-400" strokeWidth={1.5} />
              ) : (
                <Copy className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>

            {/* Profile Dropdown Menu */}
            <div className="relative shrink-0" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                className="w-11 h-11 rounded-xl bg-[#FAF7F2]/70 hover:bg-white dark:bg-[#161412] dark:hover:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 transition-colors focus:outline-none flex items-center justify-center aspect-square cursor-pointer overflow-hidden"
                aria-label="User Profile Menu"
              >
                {lineProfile?.pictureUrl ? (
                  <img
                    src={lineProfile.pictureUrl}
                    alt={lineProfile.displayName || 'LINE Profile'}
                    className="w-11 h-11 rounded-xl object-cover"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center font-semibold text-sm">
                    {lineProfile?.displayName ? lineProfile.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" strokeWidth={1.5} />}
                  </div>
                )}
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className="absolute right-0 mt-2 w-60 rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 shadow-xl z-50 p-2 overflow-hidden"
                  >
                    {/* User Info Header */}
                    <div className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] mb-1.5">
                      <div className="flex items-center gap-2.5">
                        {lineProfile?.pictureUrl ? (
                          <img
                            src={lineProfile.pictureUrl}
                            alt={lineProfile.displayName || 'LINE Profile'}
                            className="w-9 h-9 rounded-xl object-cover shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center font-semibold text-sm shrink-0">
                            {lineProfile?.displayName ? lineProfile.displayName.charAt(0).toUpperCase() : <User className="w-4 h-4" strokeWidth={1.5} />}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {lineProfile?.displayName || merchant?.name || 'LINE Admin'}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-teal-600 dark:bg-teal-400 shrink-0" aria-hidden="true" />
                            <span className="text-xs text-teal-700 dark:text-teal-400 truncate">
                              {lineProfile ? 'LINE Connected' : merchant?.line_user_id ? 'LINE Linked' : 'Admin Signed In'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Menu Actions */}
                    <div className="pt-1 space-y-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          const bookUrl = `${window.location.origin}/${slug}/book`
                          if (navigator.share) {
                            navigator.share({
                              title: `จองคิวออนไลน์ - ${merchant.name}`,
                              text: `จองคิวทำนัดหมายร้าน ${merchant.name} ผ่านระบบ PawSoon`,
                              url: bookUrl,
                            }).catch(() => { })
                          } else {
                            copyBookingLink()
                          }
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Share2 className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'แชร์ลิงก์จองคิว' : 'Share Booking Link'}</span>
                        </div>
                        {copiedLink ? (
                          <span className="text-xs font-medium text-teal-700 dark:text-teal-400">คัดลอกแล้ว</span>
                        ) : null}
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={toggleLang}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          <Globe className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'ภาษา' : 'Language'}</span>
                        </div>
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10">
                          {lang === 'th' ? 'TH' : 'EN'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={toggleTheme}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {theme === 'dark' ? (
                            <Moon className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                          ) : (
                            <Sun className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                          )}
                          <span>{lang === 'th' ? 'ธีมการแสดงผล' : 'Theme'}</span>
                        </div>
                        <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10">
                          {theme === 'dark' ? (lang === 'th' ? 'โหมดมืด' : 'Dark') : (lang === 'th' ? 'โหมดสว่าง' : 'Light')}
                        </span>
                      </button>

                      <div className="border-t border-stone-900/8 dark:border-stone-100/8 my-1 pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setUserMenuOpen(false)
                            handleLogout()
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" strokeWidth={1.5} />
                          <span>ออกจากระบบ</span>
                        </button>
                      </div>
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
              {activePageTitle}
            </h1>
            <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
              {activeSelectedBranch ? activeSelectedBranch.name : (lang === 'th' ? 'ทุกสาขา' : 'All Branches')}
              {' · '}
              {selectedDate === todayStr ? (lang === 'th' ? `วันนี้ (${selectedDate})` : `Today (${selectedDate})`) : selectedDate}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {hasBothServices && (
              <Tabs<ServiceMode>
                ariaLabel={lang === 'th' ? 'สลับประเภทบริการ' : 'Switch service mode'}
                size="md"
                value={activeService}
                onChange={(mode) => setActiveService(mode)}
                items={[
                  {
                    id: 'grooming',
                    label: lang === 'th' ? 'อาบน้ำ - ตัดขน' : 'Grooming',
                    icon: <Scissors className="w-4 h-4" strokeWidth={1.75} />,
                  },
                  {
                    id: 'boarding',
                    label: lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Boarding',
                    icon: <Home className="w-4 h-4" strokeWidth={1.75} />,
                  },
                ]}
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
              onClick={openManualBookingModal}
              className="h-11 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>{isBoardingMode ? (lang === 'th' ? 'ลงจองรับฝาก' : 'Add Stay') : (lang === 'th' ? 'ลงคิวเอง' : 'Add Booking')}</span>
            </button>
          </div>
        </div>

        <main className="flex-1 ps-app-main pt-24 lg:pt-[var(--app-y)] pb-20 sm:pb-[var(--app-y)] ps-stack">
          {/* Soft Nudge Banner when auto-slip balance is low or in manual review mode */}
          {(() => {
            const isPro = merchant.plan === 'pro'
            if (isPro) return null
            const monthlyQuota = merchant.monthly_slip_quota || 30
            const monthlyRem = Math.max(0, monthlyQuota - (merchant.used_slips_this_month || 0))
            const totalRem = monthlyRem + (merchant.credit_balance || 0)
            if (totalRem > 5) return null
            return (
              <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm">
                <span className="text-amber-900 dark:text-amber-200">
                  {totalRem === 0
                    ? (lang === 'th'
                        ? 'สิทธิ์ตรวจสลิปออโต้หมดแล้ว — ลูกค้ายังจองต่อได้ปกติ (โหมดกดตรวจมือ)'
                        : 'Auto-verify slips exhausted — bookings still open in manual review mode')
                    : (lang === 'th'
                        ? `สิทธิ์ตรวจสลิปออโต้เหลืออีก ${totalRem} คิว — เติมเครดิตเริ่ม ฿99 (ไม่มีวันหมดอายุ)`
                        : `Only ${totalRem} auto-verify slips left — top up from ฿99 (never expires)`)}
                </span>
                <Link
                  href={`/${slug}/settings?tab=billing`}
                  className="h-9 px-3.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-medium inline-flex items-center justify-center shrink-0"
                >
                  {lang === 'th' ? 'เติมเครดิต ฿99' : 'Top Up ฿99'}
                </Link>
              </div>
            )
          })()}

          {/* Mobile / Tablet Service Switcher (only when both services are enabled) */}
          {hasBothServices && (
            <div className="lg:hidden">
              <Tabs<ServiceMode>
                ariaLabel={lang === 'th' ? 'สลับประเภทบริการ' : 'Switch service mode'}
                size="sm"
                className="w-full"
                value={activeService}
                onChange={(mode) => setActiveService(mode)}
                items={[
                  {
                    id: 'grooming',
                    label: lang === 'th' ? 'อาบน้ำ - ตัดขน' : 'Grooming',
                    icon: <Scissors className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  },
                  {
                    id: 'boarding',
                    label: lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Boarding',
                    icon: <Home className="w-3.5 h-3.5" strokeWidth={1.75} />,
                  },
                ]}
              />
            </div>
          )}

          {isBoardingMode ? (
            <BoardingDashboardPanel
              slug={slug}
              lang={lang}
              merchant={merchant}
              activeTab={activeTab}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              calendarMonth={calendarMonth}
              onChangeCalendarMonth={setCalendarMonth}
              bookings={boardingBookings}
              roomTypes={boardingRooms}
              blockedSlots={boardingSlots}
              onReload={loadDashboardData}
              onPreviewSlip={(url) => setSelectedSlipUrl(url)}
              manualModalOpen={boardingManualOpen}
              onCloseManualModal={() => setBoardingManualOpen(false)}
              onOpenManualModal={(roomId) => {
                setBoardingPreselectedRoomId(roomId)
                setBoardingManualOpen(true)
              }}
              preselectedRoomId={boardingPreselectedRoomId}
            />
          ) : (
            <>
          {/* Unified Telemetry Bar */}
          <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
            {/* 1. Total Bookings Today */}
            <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                  {t('todayBookings')}
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <span className="text-2xl font-semibold text-stone-900 dark:text-stone-100 font-heading tabular-nums leading-tight">
                    {todayBookings.length}
                  </span>
                  <span className="text-xs text-stone-400 dark:text-stone-500">
                    {lang === 'th' ? 'คิว' : 'bookings'}
                  </span>
                </div>
              </div>
              <div className="flex sm:flex-col sm:items-end gap-1.5 sm:gap-1 shrink-0 text-xs tabular-nums">
                <span className="text-stone-500 dark:text-stone-400">
                  {lang === 'th' ? `เสร็จแล้ว ${todayCompletedCount}` : `Done ${todayCompletedCount}`}
                </span>
                {todayPendingCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 font-medium">
                    {lang === 'th' ? `รอตรวจสลิป ${todayPendingCount}` : `${todayPendingCount} pending`}
                  </span>
                ) : (
                  <span className="text-stone-400 dark:text-stone-500">
                    {lang === 'th' ? `ใช้งานอยู่ ${todayActiveCount}` : `Active ${todayActiveCount}`}
                  </span>
                )}
              </div>
            </div>

            {/* 2. Confirmed Deposits & Rate */}
            <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                  {t('todayConfirmed')}
                </div>
                <div className="text-2xl font-semibold text-[#0F766E] dark:text-[#2DD4BF] font-heading tabular-nums leading-tight mt-0.5">
                  {todayConfirmed.length}
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                <span className="text-xs font-mono font-medium tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
                  {todayConfirmedRate}%
                </span>
                <div className="h-1.5 w-20 rounded-full bg-stone-900/8 dark:bg-stone-100/10 overflow-hidden" aria-hidden="true">
                  <div
                    className="h-full rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-[width] duration-300"
                    style={{ width: `${todayConfirmedRate}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 3. Deposit Total & Expected Revenue */}
            <div className="px-4 sm:px-5 py-3.5 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                  {t('todayDepositTotal')}
                </div>
                <div className="text-2xl font-semibold text-stone-900 dark:text-stone-100 font-heading tabular-nums leading-tight mt-0.5">
                  ฿{todayDepositTotal.toLocaleString()}
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-0.5 shrink-0">
                <span className="text-xs text-stone-400 dark:text-stone-500">
                  {lang === 'th' ? 'ยอดบริการรวม' : 'Total value'}
                </span>
                <span className="text-xs font-mono font-medium tabular-nums text-stone-600 dark:text-stone-300">
                  ฿{todayExpectedTotal.toLocaleString()}
                </span>
              </div>
            </div>

            {/* 4. Operating Hours & Capacity */}
            <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="min-w-0">
                <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
                  {activeSelectedBranch ? `เวลาทำการ · ${activeSelectedBranch.name}` : t('shopHours')}
                </div>
                <div className="text-lg font-semibold text-stone-900 dark:text-stone-100 font-mono tabular-nums leading-tight mt-1">
                  {(activeSelectedBranch?.open_time || merchant.open_time).slice(0, 5)}–{(activeSelectedBranch?.close_time || merchant.close_time).slice(0, 5)}
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-1 shrink-0 text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                {(activeSelectedBranch?.has_break ?? merchant.has_break) && (
                  <span className="inline-flex items-center gap-1">
                    <Coffee className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                    <span>
                      พัก {(activeSelectedBranch?.break_start_time || merchant.break_start_time || '12:00').slice(0, 5)}–{(activeSelectedBranch?.break_end_time || merchant.break_end_time || '13:00').slice(0, 5)}
                    </span>
                  </span>
                )}
                <span className="text-stone-400 dark:text-stone-500 font-sans">
                  {lang === 'th'
                    ? `ช่าง ${activeBranchStaffCount} คน · รอบ ${merchant.slot_interval_min || 30} น.`
                    : `${activeBranchStaffCount} staff · ${merchant.slot_interval_min || 30}m slots`}
                </span>
              </div>
            </div>
          </div>

          {/* Tablet-Only Tab Bar (Desktop uses Left Sidebar, Mobile uses Bottom Nav) */}
          <div className="hidden sm:flex lg:hidden items-center justify-between gap-3">
            <Tabs<'bookings' | 'block-slots' | 'services'>
              ariaLabel={lang === 'th' ? 'เมนูจัดการร้าน' : 'Dashboard Navigation'}
              size="md"
              value={activeTab}
              onChange={(tab) => setActiveTab(tab)}
              items={[
                {
                  id: 'bookings',
                  label: isBoardingMode ? (lang === 'th' ? 'ตารางห้องพัก' : 'Rooms') : t('tabBookings'),
                  icon: <CalendarIcon className="w-4 h-4" strokeWidth={1.5} />,
                  count: isBoardingMode ? boardingBookings.length : branchBookings.length,
                },
                {
                  id: 'block-slots',
                  label: isBoardingMode ? (lang === 'th' ? 'ปิดปรับปรุงห้อง' : 'Block Rooms') : t('tabBlockSlots'),
                  icon: <Lock className="w-4 h-4" strokeWidth={1.5} />,
                  count: isBoardingMode ? boardingSlots.length : groomingSlots.length,
                },
                {
                  id: 'services',
                  label: isBoardingMode ? (lang === 'th' ? 'ประเภทห้องพัก' : 'Room Types') : (lang === 'th' ? 'ช่าง และบริการ' : 'Staff & Services'),
                  icon: isBoardingMode ? <Home className="w-4 h-4" strokeWidth={1.5} /> : <Users className="w-4 h-4" strokeWidth={1.5} />,
                  count: isBoardingMode ? boardingRooms.length : groomingServices.length,
                },
              ]}
            />
            <Link
              href={`/${slug}/settings`}
              className="h-9 px-3 rounded-lg text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors shrink-0 whitespace-nowrap text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-900/5 dark:hover:bg-stone-100/5"
            >
              <Settings className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <span>{lang === 'th' ? 'ตั้งค่าร้าน & แพ็กเกจ' : 'Settings & Plans'}</span>
            </Link>
          </div>

        {/* TAB 1: BOOKINGS WORKSPACE (LEFT: TIMELINE SLOTS | RIGHT: CALENDAR + BOOKING LIST) */}
        {activeTab === 'bookings' && (
          <div className="flex flex-col xl:flex-row ps-grid-gap items-start">
            {/* LEFT COLUMN: TIMELINE SLOTS GRID */}
            <div className="flex-1 min-w-0 w-full">
              {(() => {
                // Determine active branch, staff, and slot interval (ช่วงความถี่รอบจอง)
                const branchObj = selectedBranchFilter === 'all'
                  ? null
                  : branches.find((b) => b.id === selectedBranchFilter) || null

                const intervalMin = merchant.slot_interval_min || 30
                const durationMin = intervalMin
                const defaultService = services.find((s) => s.is_active !== false) || services[0]

                const activeStaffList = staffList.filter((s) => {
                  if (!s.is_active) return false
                  if (selectedBranchFilter !== 'all' && s.branch_id && s.branch_id !== selectedBranchFilter) {
                    return false
                  }
                  return true
                })

                // Compute exact slots via slot engine using the shop's slot interval
                const computedTimelineSlots = computeAvailableSlots({
                  merchant,
                  branch: branchObj,
                  staffId: selectedStaffFilter !== 'all' ? selectedStaffFilter : null,
                  staffList: activeStaffList,
                  dateStr: selectedDate,
                  durationMin,
                  existingBookings: bookings,
                  blockedSlots: slots,
                })

                // Metrics
                const availableCount = computedTimelineSlots.filter((s) => s.isAvailable).length
                const bookedCount = computedTimelineSlots.filter((s) => (s.bookedCount || 0) > 0).length

                // Group timeline slots into 4 distinct periods (parse hour from displayTime to be immune to timezone differences)
                const getSlotHour = (s: { displayTime: string; startTime: string }) =>
                  parseInt(s.displayTime.slice(0, 2), 10) || new Date(s.startTime).getHours()

                const morningTimelineSlots = computedTimelineSlots.filter((s) => getSlotHour(s) < 12)
                const afternoonTimelineSlots = computedTimelineSlots.filter((s) => {
                  const h = getSlotHour(s)
                  return h >= 12 && h < 16
                })
                const eveningTimelineSlots = computedTimelineSlots.filter((s) => {
                  const h = getSlotHour(s)
                  return h >= 16 && h < 19
                })
                const nightTimelineSlots = computedTimelineSlots.filter((s) => getSlotHour(s) >= 19)

                const morningAvail = morningTimelineSlots.filter((s) => s.isAvailable).length
                const afternoonAvail = afternoonTimelineSlots.filter((s) => s.isAvailable).length
                const eveningAvail = eveningTimelineSlots.filter((s) => s.isAvailable).length
                const nightAvail = nightTimelineSlots.filter((s) => s.isAvailable).length

                const timelineSections = [
                  {
                    id: 'morning' as const,
                    title: lang === 'th' ? 'รอบเช้า' : 'Morning',
                    timeRange: lang === 'th' ? 'ก่อน 12:00 น.' : 'Before 12:00',
                    icon: Sun,
                    slots: morningTimelineSlots,
                    availCount: morningAvail,
                  },
                  {
                    id: 'afternoon' as const,
                    title: lang === 'th' ? 'รอบบ่าย' : 'Afternoon',
                    timeRange: '12:00 - 15:59 น.',
                    icon: CloudSun,
                    slots: afternoonTimelineSlots,
                    availCount: afternoonAvail,
                  },
                  {
                    id: 'evening' as const,
                    title: lang === 'th' ? 'รอบเย็น' : 'Evening',
                    timeRange: '16:00 - 18:59 น.',
                    icon: Sunset,
                    slots: eveningTimelineSlots,
                    availCount: eveningAvail,
                  },
                  {
                    id: 'night' as const,
                    title: lang === 'th' ? 'รอบค่ำ' : 'Night',
                    timeRange: lang === 'th' ? '19:00 น. เป็นต้นไป' : '19:00 onwards',
                    icon: Moon,
                    slots: nightTimelineSlots,
                    availCount: nightAvail,
                  },
                ].filter((sec) => sec.slots.length > 0 && (timelinePeriodFilter === 'all' || timelinePeriodFilter === sec.id))

                return (
                  <div className="space-y-5">
                    {/* Period Switcher Tabs & Live Summary Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {computedTimelineSlots.length > 0 ? (() => {
                        const periodItems: TabItem<'all' | 'morning' | 'afternoon' | 'evening' | 'night'>[] = [
                          {
                            id: 'all',
                            label: lang === 'th' ? 'ทั้งหมด' : 'All',
                            count: availableCount,
                          },
                          ...(morningTimelineSlots.length > 0
                            ? [{
                                id: 'morning' as const,
                                label: lang === 'th' ? 'รอบเช้า' : 'Morning',
                                icon: <Sun className="w-3.5 h-3.5" strokeWidth={1.5} />,
                                count: morningAvail,
                              }]
                            : []),
                          ...(afternoonTimelineSlots.length > 0
                            ? [{
                                id: 'afternoon' as const,
                                label: lang === 'th' ? 'รอบบ่าย' : 'Afternoon',
                                icon: <CloudSun className="w-3.5 h-3.5" strokeWidth={1.5} />,
                                count: afternoonAvail,
                              }]
                            : []),
                          ...(eveningTimelineSlots.length > 0
                            ? [{
                                id: 'evening' as const,
                                label: lang === 'th' ? 'รอบเย็น' : 'Evening',
                                icon: <Sunset className="w-3.5 h-3.5" strokeWidth={1.5} />,
                                count: eveningAvail,
                              }]
                            : []),
                          ...(nightTimelineSlots.length > 0
                            ? [{
                                id: 'night' as const,
                                label: lang === 'th' ? 'รอบค่ำ' : 'Night',
                                icon: <Moon className="w-3.5 h-3.5" strokeWidth={1.5} />,
                                count: nightAvail,
                              }]
                            : []),
                        ]
                        return (
                          <Tabs
                            ariaLabel={lang === 'th' ? 'เลือกช่วงเวลา' : 'Filter by time period'}
                            size="sm"
                            value={timelinePeriodFilter}
                            onChange={(val) => setTimelinePeriodFilter(val)}
                            items={periodItems}
                          />
                        )
                      })() : <div />}

                      <div className="flex items-center gap-2 text-xs shrink-0">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] rounded-lg border border-teal-700/20 dark:border-teal-400/20 font-medium tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]" aria-hidden="true" />
                          <span>{lang === 'th' ? `ว่าง ${availableCount} รอบ` : `${availableCount} Available`}</span>
                        </span>
                        {bookedCount > 0 && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FFF7ED] dark:bg-[#C2410C]/15 text-[#C2410C] dark:text-[#FB923C] rounded-lg border border-[#C2410C]/20 dark:border-[#FB923C]/20 font-medium tabular-nums">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#C2410C] dark:bg-[#FB923C]" aria-hidden="true" />
                            <span>{lang === 'th' ? `จองแล้ว ${bookedCount} คิว` : `${bookedCount} Booked`}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Timeline Slots Grouped by Period */}
                    {computedTimelineSlots.length === 0 ? (
                      <div className="p-12 text-center bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl space-y-2">
                        <Coffee className="w-8 h-8 text-stone-400 dark:text-stone-500 mx-auto" strokeWidth={1.5} />
                        <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
                          {lang === 'th' ? 'ร้านปิดทำการในวันนี้' : 'Shop is closed on this date'}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {timelineSections.map((sec) => {
                          const SecIcon = sec.icon
                          return (
                            <div key={sec.id} className="space-y-3">
                              {/* Section Title Header */}
                              <div className="flex items-center justify-between px-1">
                                <div className="flex items-center gap-2 text-sm font-medium text-stone-900 dark:text-stone-100">
                                  <SecIcon className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" strokeWidth={1.5} />
                                  <span>{sec.title}</span>
                                  <span className="text-xs font-normal text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                                    ({sec.timeRange})
                                  </span>
                                </div>

                                <span
                                  className={`text-xs font-medium px-2.5 py-0.5 rounded-full border tabular-nums ${
                                    sec.availCount > 0
                                      ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0F766E] dark:text-[#2DD4BF] border-teal-700/20 dark:border-teal-400/20'
                                      : 'bg-stone-100 dark:bg-[#1E1B18] text-stone-500 dark:text-stone-400 border-stone-900/10 dark:border-stone-100/10'
                                  }`}
                                >
                                  {sec.availCount > 0
                                    ? lang === 'th'
                                      ? `ว่าง ${sec.availCount} รอบ`
                                      : `${sec.availCount} open`
                                    : lang === 'th'
                                    ? 'เต็มทุกรอบ'
                                    : 'Fully booked'}
                                </span>
                              </div>

                              {/* Slot Grid for this period (collapsed borders, no empty cells) */}
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 pl-px pt-px">
                                {sec.slots.map((slot, i) => {
                                  const isBreak = slot.reason === 'เวลาพักของร้าน (Break)' || slot.reason === 'เวลาพัก'
                                  const isBooked = slot.reason === 'มีลูกค้าจองแล้ว' || slot.reason === 'จองแล้ว'

                                  const sTime = slot.startTime ? new Date(slot.startTime).getTime() : 0
                                  const eTime = slot.endTime ? new Date(slot.endTime).getTime() : 0
                                  const matchedBooking = isBooked
                                    ? bookings.find((b) => {
                                        if (!b.start_time.startsWith(selectedDate) || b.status === 'cancelled') return false
                                        const bS = new Date(b.start_time).getTime()
                                        const bE = new Date(b.end_time).getTime()
                                        return bS < eTime && bE > sTime
                                      })
                                    : null

                                  const openSlotBooking = () => {
                                    setManualBookingForm({
                                      service_id: defaultService?.id || '',
                                      branch_id: selectedBranchFilter !== 'all' ? selectedBranchFilter : '',
                                      staff_id: selectedStaffFilter !== 'all' ? selectedStaffFilter : '',
                                      date: selectedDate,
                                      selectedSlot: slot,
                                      customer_name: '',
                                      notes: 'ลูกค้าโทรจอง / หน้าร้าน',
                                      deposit_amount: String(defaultService?.deposit_amount ?? merchant.default_deposit ?? 0),
                                      status: 'confirmed',
                                    })
                                    setIsManualBookingModalOpen(true)
                                  }

                                  if (slot.isAvailable) {
                                    return (
                                      <button
                                        key={i}
                                        type="button"
                                        onClick={openSlotBooking}
                                        className={`relative -ml-px -mt-px px-4 sm:px-5 py-3.5 border border-stone-900/10 dark:border-stone-100/10 transition-colors flex flex-col justify-between min-h-[92px] text-left cursor-pointer group bg-white dark:bg-[#1E1B18] hover:bg-[#FFF7ED]/70 dark:hover:bg-[#C2410C]/10 hover:z-10 ${getGridCellRadius(i, sec.slots.length)}`}
                                      >
                                        <div className="flex items-center justify-between gap-2 w-full">
                                          <span className="font-mono text-base font-semibold tabular-nums text-stone-900 dark:text-stone-100 group-hover:text-[#C2410C] dark:group-hover:text-[#FB923C] transition-colors">
                                            {(slot.displayTime.split(' - ')[0] || slot.displayTime)}
                                          </span>
                                          <span className="w-2 h-2 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF]" aria-hidden="true" />
                                        </div>

                                        <div className="mt-3 flex items-center justify-between gap-2 w-full">
                                          <span className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF] flex items-center gap-1 tabular-nums">
                                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                                            <span>
                                              {slot.capacity && slot.capacity > 1
                                                ? `ว่าง ${slot.remainingCapacity}/${slot.capacity}`
                                                : lang === 'th'
                                                ? 'ว่าง'
                                                : 'Open'}
                                            </span>
                                          </span>
                                          <span className="text-xs font-medium text-[#C2410C] dark:text-[#FB923C] inline-flex items-center gap-1 opacity-75 group-hover:opacity-100 transition-opacity shrink-0">
                                            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                                            <span>{lang === 'th' ? 'ลงคิว' : 'Book'}</span>
                                          </span>
                                        </div>
                                      </button>
                                    )
                                  }

                                  return (
                                    <div
                                      key={i}
                                      className={`relative -ml-px -mt-px px-4 sm:px-5 py-3.5 border border-stone-900/10 dark:border-stone-100/10 transition-colors flex flex-col justify-between min-h-[92px] ${getGridCellRadius(i, sec.slots.length)} ${
                                        isBreak
                                          ? 'bg-[#FAF7F2]/70 dark:bg-[#1A1714] opacity-75'
                                          : isBooked
                                          ? 'bg-[#FFF7ED]/70 dark:bg-[#C2410C]/10'
                                          : 'bg-[#FAF7F2]/70 dark:bg-[#1A1714] opacity-75'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span
                                          className={`font-mono text-base font-semibold tabular-nums ${
                                            isBooked
                                              ? 'text-[#C2410C] dark:text-[#FB923C]'
                                              : 'text-stone-500 dark:text-stone-400'
                                          }`}
                                        >
                                          {(slot.displayTime.split(' - ')[0] || slot.displayTime)}
                                        </span>

                                        {isBooked ? (
                                          <span className="w-2 h-2 rounded-full bg-[#C2410C] dark:bg-[#FB923C]" aria-hidden="true" />
                                        ) : isBreak ? (
                                          <span className="w-2 h-2 rounded-full bg-amber-500 dark:bg-amber-400" aria-hidden="true" />
                                        ) : (
                                          <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400" aria-hidden="true" />
                                        )}
                                      </div>

                                      <div className="mt-3 flex items-center justify-between gap-2">
                                        {isBreak ? (
                                          <span className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5 font-medium">
                                            <Coffee className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                                            <span>เวลาพัก</span>
                                          </span>
                                        ) : isBooked ? (
                                          <div className="min-w-0 w-full space-y-0.5">
                                            <div className="text-sm font-medium text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                                              <User className="w-3.5 h-3.5 text-[#C2410C] dark:text-[#FB923C] shrink-0" strokeWidth={1.5} />
                                              <span className="truncate">
                                                {matchedBooking?.customer_name || 'คิวเต็มแล้ว'}
                                                {slot.capacity && slot.capacity > 1 ? ` (${slot.bookedCount}/${slot.capacity})` : ''}
                                              </span>
                                            </div>
                                            {matchedBooking?.services && (
                                              <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
                                                <Scissors className="w-3.5 h-3.5 text-stone-400 shrink-0" strokeWidth={1.5} />
                                                <span className="truncate">{matchedBooking.services.title}</span>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <span className="text-xs text-stone-600 dark:text-stone-300 flex items-center gap-1.5 font-medium">
                                            <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                                            <span className="truncate">{slot.reason || 'ไม่พร้อมให้บริการ'}</span>
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>

            {/* RIGHT COLUMN: MINI CALENDAR + BOOKING LIST DIRECTLY BELOW */}
            <aside className="w-full xl:w-[360px] shrink-0 space-y-4">
              {/* 1. Interactive Monthly Calendar Card */}
              <div className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-4 space-y-3">
                {/* Calendar Header */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CalendarIcon className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C] shrink-0" strokeWidth={1.5} />
                    <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading truncate">
                      {calendarMonthLabel}
                    </h2>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(todayStr)
                        setCalendarMonth(startOfMonth(today))
                      }}
                      className={`h-7 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
                        selectedDate === todayStr
                          ? 'bg-[#C2410C] text-white border-[#C2410C] dark:bg-[#EA580C] dark:border-[#EA580C]'
                          : 'bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border-stone-900/10 dark:border-stone-100/10 hover:border-stone-900/25'
                      }`}
                    >
                      {t('today')}
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'th' ? 'เดือนก่อนหน้า' : 'Previous month'}
                      onClick={() => setCalendarMonth((m) => subMonths(m, 1))}
                      className="w-7 h-7 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-200/70 dark:hover:bg-[#26221E] text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'th' ? 'เดือนถัดไป' : 'Next month'}
                      onClick={() => setCalendarMonth((m) => addMonths(m, 1))}
                      className="w-7 h-7 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-200/70 dark:hover:bg-[#26221E] text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                {/* Weekday Header */}
                <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-stone-400 dark:text-stone-500 pt-1">
                  {weekdayLabels.map((wd) => (
                    <div key={wd} className="py-1">
                      {wd}
                    </div>
                  ))}
                </div>

                {/* 7-Column Calendar Grid */}
                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((day) => {
                    const dayStr = format(day, 'yyyy-MM-dd')
                    const isSelected = dayStr === selectedDate
                    const isTodayDate = dayStr === todayStr
                    const inMonth = isSameMonth(day, calendarMonth)
                    const hasBooking = bookingDateSet.has(dayStr)

                    return (
                      <button
                        key={dayStr}
                        type="button"
                        onClick={() => {
                          setSelectedDate(dayStr)
                          if (!inMonth) {
                            setCalendarMonth(startOfMonth(day))
                          }
                        }}
                        className={`h-9 rounded-lg text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white font-semibold'
                            : isTodayDate
                              ? 'bg-[#FFF7ED] dark:bg-[#C2410C]/15 text-[#C2410C] dark:text-[#FB923C] font-semibold ring-1 ring-[#C2410C]/30'
                              : inMonth
                                ? 'text-stone-800 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#26221E]'
                                : 'text-stone-400 dark:text-stone-600 hover:bg-[#FAF7F2]/60 dark:hover:bg-[#26221E]/60'
                        }`}
                      >
                        <span className="leading-none">{day.getDate()}</span>
                        <span
                          className={`w-1 h-1 rounded-full mt-1 ${
                            hasBooking
                              ? isSelected
                                ? 'bg-white'
                                : 'bg-[#0F766E] dark:bg-[#2DD4BF]'
                              : 'bg-transparent'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )
                  })}
                </div>

                {/* Staff / Branch Filters & Mobile Add Booking CTA */}
                {(staffList.length > 0 || branches.length > 0) && (
                  <div className="pt-3 border-t border-stone-900/8 dark:border-stone-100/8 space-y-2.5">
                    {branches.length > 0 && (
                      <div className="lg:hidden">
                        <CustomDropdown
                          size="md"
                          value={selectedBranchFilter}
                          onChange={(val) => handleSelectBranch(val)}
                          prefixIcon={<Building2 className="w-4 h-4 text-stone-500" strokeWidth={1.5} />}
                          className="w-full"
                          dropdownWidth="w-full"
                          options={[
                            {
                              value: 'all',
                              label: 'ทุกสาขา',
                              sublabel: `ดูทุกสาขา (${branches.length} สาขา)`,
                              icon: <Building2 className="w-4 h-4 text-stone-500" strokeWidth={1.5} />,
                            },
                            ...branches.map((b) => ({
                              value: b.id,
                              label: b.name,
                              sublabel: b.address || undefined,
                              icon: <Building2 className="w-4 h-4 text-stone-400" strokeWidth={1.5} />,
                            })),
                          ]}
                        />
                      </div>
                    )}

                    {staffList.length > 0 && (
                      <CustomDropdown
                        size="md"
                        value={selectedStaffFilter}
                        onChange={(val) => setSelectedStaffFilter(val)}
                        prefixIcon={<Users className="w-4 h-4 text-stone-500" strokeWidth={1.5} />}
                        className="w-full"
                        dropdownWidth="w-full"
                        options={[
                          {
                            value: 'all',
                            label: 'ช่างทุกคน',
                            sublabel: `แสดงช่างทุกคน (${staffList.length} ท่าน)`,
                            icon: <Users className="w-4 h-4 text-stone-500" strokeWidth={1.5} />,
                          },
                          ...staffList.map((s) => ({
                            value: s.id,
                            label: s.nickname ? `${s.nickname} (${s.name})` : s.name,
                            sublabel: `${s.role_title || 'ช่างประจำ'} • ${branches.find((b) => b.id === s.branch_id)?.name || 'ทุกสาขา'}`,
                            avatarUrl: s.avatar_url || undefined,
                            avatarFallback: s.nickname ? s.nickname.charAt(0) : s.name.charAt(0),
                          })),
                        ]}
                      />
                    )}

                    <button
                      type="button"
                      onClick={openManualBookingModal}
                      className="lg:hidden w-full h-10 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <PhoneCall className="w-4 h-4" strokeWidth={1.5} />
                      <span>{t('addManualBookingBtn')}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Booking List Directly Below Calendar */}
              <div className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl overflow-hidden">
                {/* List Header & Status Filter Pills */}
                <div className="px-4 py-3.5 border-b border-stone-900/8 dark:border-stone-100/8 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading truncate">
                        {lang === 'th' ? 'รายการจอง' : 'Bookings'}
                      </h3>
                      <p className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
                        {selectedDate}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums px-2 py-0.5 rounded-md bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-300 border border-stone-900/8 dark:border-stone-100/8">
                      {filteredBookings.length}
                    </span>
                  </div>

                  <Tabs
                    ariaLabel={lang === 'th' ? 'กรองสถานะการจอง' : 'Filter bookings by status'}
                    size="sm"
                    value={statusFilter}
                    onChange={(val) => setStatusFilter(val)}
                    className="w-full"
                    items={[
                      { id: 'all', label: t('all') },
                      { id: 'confirmed', label: t('statusConfirmed') },
                      { id: 'pending_payment', label: t('statusPending') },
                      { id: 'completed', label: t('statusCompleted') },
                      { id: 'cancelled', label: t('statusCancelled') },
                    ]}
                  />
                </div>

                {/* Compact Booking Rows */}
                {filteredBookings.length === 0 ? (
                  <div className="p-8 text-center">
                    <CalendarIcon className="w-7 h-7 text-stone-400 dark:text-stone-500 mx-auto mb-2" strokeWidth={1.5} />
                    <p className="text-xs text-stone-500 dark:text-stone-400">{t('noBookingsFound')}</p>
                  </div>
                ) : (
                  <div className="divide-y divide-stone-900/8 dark:divide-stone-100/8 xl:max-h-[540px] xl:overflow-y-auto custom-scrollbar">
                    {filteredBookings.map((b) => {
                      const sTime = new Date(b.start_time)
                      const eTime = new Date(b.end_time)

                      return (
                        <div
                          key={b.id}
                          className="p-4 space-y-2.5 hover:bg-[#FAF7F2]/60 dark:hover:bg-[#161412]/40 transition-colors"
                        >
                          {/* Row 1: Time & Status */}
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                              {format(sTime, 'HH:mm')}–{format(eTime, 'HH:mm')}
                            </span>
                            <span
                              className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                                b.status === 'confirmed'
                                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border border-teal-700/20 dark:border-teal-400/20'
                                  : b.status === 'completed'
                                    ? 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10'
                                    : b.status === 'cancelled'
                                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60'
                                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60'
                              }`}
                            >
                              {b.status === 'confirmed' && t('statusConfirmed')}
                              {b.status === 'completed' && t('statusCompleted')}
                              {b.status === 'cancelled' && t('statusCancelled')}
                              {b.status === 'pending_payment' && t('statusPending')}
                              {b.status === 'no_show' && t('statusNoShow')}
                            </span>
                          </div>

                          {/* Row 2: Customer & Contact */}
                          <div className="space-y-0.5">
                            <div className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                              {b.customer_name}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <a
                                href={`tel:${b.customer_phone}`}
                                className="font-mono tabular-nums text-[#C2410C] dark:text-[#FB923C] hover:underline"
                              >
                                {b.customer_phone}
                              </a>
                              {b.customer_line_id && (
                                <span className="text-stone-500 dark:text-stone-400 font-mono truncate">
                                  LINE: {b.customer_line_id}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Row 3: Service & Staff / Branch */}
                          <div className="space-y-0.5">
                            <div className="text-xs font-medium text-[#C2410C] dark:text-[#FB923C] truncate">
                              {b.services?.title || b.service?.title || t('service')}
                            </div>
                            {(b.branch || b.staff) && (
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                                {b.branch && <span className="truncate">{b.branch.name}</span>}
                                {b.branch && b.staff && <span aria-hidden="true">·</span>}
                                {b.staff && (
                                  <span className="truncate">
                                    {b.staff.name}{b.staff.nickname ? ` (${b.staff.nickname})` : ''}
                                  </span>
                                )}
                              </div>
                            )}
                            {b.customer_notes && (
                              <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-1 pt-0.5">
                                {b.customer_notes}
                              </p>
                            )}
                          </div>

                          {/* Row 4: Deposit/Slip & Quick Actions */}
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] font-mono tabular-nums">
                                ฿{Number(b.deposit_amount).toLocaleString()}
                              </span>
                              {b.slip_url && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedSlipUrl(resolveMediaUrl(b.slip_url) || null)}
                                  className="text-xs text-[#C2410C] dark:text-[#FB923C] hover:underline inline-flex items-center gap-1 font-medium cursor-pointer truncate"
                                >
                                  <ImageIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                                  <span>{t('viewSlip')}</span>
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {b.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(b.id, 'completed')}
                                  className="px-2.5 py-1 rounded-lg bg-[#0F766E] hover:bg-[#0D5F58] dark:bg-[#14B8A6] dark:text-stone-950 text-white text-xs font-medium transition-colors cursor-pointer"
                                >
                                  {t('markCompleted')}
                                </button>
                              )}
                              {b.status !== 'cancelled' && b.status !== 'completed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const customerInfo = b.customer_name || 'ลูกค้า'
                                    const svcName = b.services?.title ? ` (${b.services.title})` : ''
                                    setConfirmModal({
                                      isOpen: true,
                                      type: 'cancel_booking',
                                      id: b.id,
                                      title: lang === 'th' ? 'ยืนยันการยกเลิกคิว' : 'Confirm Cancel Booking',
                                      description: lang === 'th'
                                        ? `คุณต้องการยกเลิกการจองคิวของ "${customerInfo}${svcName}" หรือไม่? เมื่อยกเลิกแล้วสถานะจะถูกเปลี่ยนเป็นยกเลิก`
                                        : `Are you sure you want to cancel the booking for "${customerInfo}${svcName}"?`,
                                      confirmText: lang === 'th' ? 'ยกเลิกคิวนี้' : 'Cancel Booking',
                                      confirmVariant: 'danger',
                                    })
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium border border-rose-200 dark:border-rose-500/20 transition-colors cursor-pointer"
                                >
                                  {t('cancelBooking')}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* TAB 2: QUICK BLOCK SLOTS */}
        {activeTab === 'block-slots' && (
          <div className="space-y-6">
            {/* Create Block Form */}
            <form
              onSubmit={handleCreateBlock}
              className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading flex items-center gap-2">
                <Lock className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                <span>{t('blockSlotTitle')}</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-400 block mb-1.5">{t('date')}</label>
                  <FormattedDateInput
                    value={selectedDate}
                    onChange={(val) => setSelectedDate(val)}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-400 block mb-1.5">{t('startTime')}</label>
                  <TimePicker24h
                    value={blockStartTime}
                    onChange={(val) => setBlockStartTime(val)}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-400 block mb-1.5">{t('endTime')}</label>
                  <TimePicker24h
                    value={blockEndTime}
                    onChange={(val) => setBlockEndTime(val)}
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-400 block mb-1.5">{t('reason')}</label>
                  <input
                    type="text"
                    placeholder={t('reasonPlaceholder')}
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="h-11 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" strokeWidth={1.5} />
                <span>{t('saveBlockBtn')}</span>
              </button>
            </form>

            {/* List of Blocked Slots */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading flex items-center gap-2">
                <Lock className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                <span>{t('blockedListTitle')}</span>
              </h4>

              {groomingSlots.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl text-sm text-stone-500 dark:text-stone-400">
                  {t('noBlockedSlots')}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {groomingSlots.map((s) => (
                    <div
                      key={s.id}
                      className="p-4 rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-sm font-medium text-stone-900 dark:text-stone-100 font-mono tabular-nums">
                          {format(new Date(s.start_time), 'dd/MM/yyyy HH:mm')}–{format(new Date(s.end_time), 'HH:mm')}
                        </div>
                        <div className="text-xs text-rose-600 dark:text-rose-400 font-medium mt-0.5">
                          {s.reason || 'Blocked'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const slotTimeText = `${format(new Date(s.start_time), 'dd/MM/yyyy HH:mm')} - ${format(new Date(s.end_time), 'HH:mm')} น.`
                          setConfirmModal({
                            isOpen: true,
                            type: 'delete_block',
                            id: s.id,
                            title: lang === 'th' ? 'ยืนยันการลบการบล็อคเวลา' : 'Confirm Unblock Time Slot',
                            description: lang === 'th'
                              ? `ต้องการยกเลิกการบล็อคช่วงเวลา ${slotTimeText} หรือไม่? ช่วงเวลานี้จะกลับมาเปิดให้ลูกค้าจองได้ตามปกติ`
                              : `Are you sure you want to unblock the slot ${slotTimeText}?`,
                            confirmText: lang === 'th' ? 'ลบการบล็อคนี้' : 'Unblock Slot',
                            confirmVariant: 'danger',
                          })
                        }}
                        className="w-9 h-9 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: MANAGE STAFF & SERVICES */}
        {activeTab === 'services' && (
          <div className="space-y-6 w-full">
            {/* Header & Controls: Staff Selector Dropdown & Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-4 rounded-2xl">
              <div className="flex flex-wrap items-center gap-3">
                {/* Staff Selector Custom Rich Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-stone-600 dark:text-stone-400 block">
                    {lang === 'th' ? 'เลือกช่างผู้ให้บริการ' : 'Select Specialist / Staff'}
                  </label>
                  <div className="flex items-center gap-2">
                    <CustomDropdown
                      size="md"
                      value={selectedStaffFilter}
                      onChange={(val) => setSelectedStaffFilter(val)}
                      prefixIcon={<Users className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />}
                      dropdownWidth="w-72"
                      options={[
                        {
                          value: 'all',
                          label: lang === 'th' ? 'ช่างทั้งหมด' : 'All Specialists',
                          sublabel: lang === 'th' ? `แสดงช่างทุกคน (${staffList.length} ท่าน)` : `View all staff (${staffList.length})`,
                          icon: <Users className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />,
                        },
                        ...staffList
                          .filter((s) => selectedBranchFilter === 'all' || !s.branch_id || s.branch_id === selectedBranchFilter)
                          .map((stf) => ({
                            value: stf.id,
                            label: stf.nickname ? `${stf.nickname} (${stf.name})` : stf.name,
                            sublabel: `${stf.role_title || 'ช่างประจำ'} • ${branches.find((b) => b.id === stf.branch_id)?.name || 'ทุกสาขา'}`,
                            avatarUrl: stf.avatar_url || undefined,
                            avatarFallback: stf.nickname ? stf.nickname.charAt(0) : stf.name.charAt(0),
                          })),
                      ]}
                    />

                    {/* Quick Edit/Manage Staff button if specific staff is selected */}
                    {selectedStaffFilter !== 'all' && (
                      (() => {
                        const curStaff = staffList.find((s) => s.id === selectedStaffFilter)
                        if (!curStaff) return null
                        const curStaffServiceIds = curStaff.staff_services?.map((ss) => ss.service_id) || []
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingStaff({
                                ...curStaff,
                                serviceIds: curStaffServiceIds,
                              })
                              setIsStaffModalOpen(true)
                            }}
                            className="w-11 h-11 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl transition-colors cursor-pointer flex items-center justify-center shrink-0"
                            title="แก้ไขข้อมูลช่างท่านนี้"
                          >
                            <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        )
                      })()
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Add Staff & Add Service */}
              <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditingStaff({
                      name: '',
                      nickname: '',
                      role_title: 'ช่างผู้ให้บริการ',
                      branch_id: selectedBranchFilter !== 'all' ? selectedBranchFilter : (branches[0]?.id || null),
                      is_active: true,
                      serviceIds: services.map((s) => s.id),
                    })
                    setIsStaffModalOpen(true)
                  }}
                  className="h-11 px-4 bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-800 dark:text-stone-200 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                  <span>{t('addNewStaffBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingService({ duration_min: 60, price: 500, deposit_amount: 100, is_active: true })
                    setIsServiceModalOpen(true)
                  }}
                  className="h-11 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span>{t('addNewServiceBtn')}</span>
                </button>
              </div>
            </div>

            {/* Staff Section: When 'all' is selected, show list of all staff members */}
            {selectedStaffFilter === 'all' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading flex items-center gap-2">
                    <Users className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                    <span>{lang === 'th' ? `รายชื่อช่างผู้ให้บริการทั้งหมด (${staffList.length} ท่าน)` : `All Staff / Providers (${staffList.length})`}</span>
                  </h3>
                </div>

                {staffList.length === 0 ? (
                  <div className="p-8 text-center bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl space-y-3">
                    <Users className="w-8 h-8 text-stone-400 dark:text-stone-500 mx-auto" strokeWidth={1.5} />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                        {lang === 'th' ? 'ยังไม่มีรายชื่อช่าง / ผู้ให้บริการ' : 'No staff members added yet'}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {lang === 'th' ? 'เพิ่มช่างเพื่อจัดตารางคิวและผูกกับบริการของร้าน' : 'Add staff members to assign bookings and services'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStaff({
                          name: '',
                          nickname: '',
                          role_title: 'ช่างผู้ให้บริการ',
                          branch_id: selectedBranchFilter !== 'all' ? selectedBranchFilter : (branches[0]?.id || null),
                          is_active: true,
                          serviceIds: services.map((s) => s.id),
                        })
                        setIsStaffModalOpen(true)
                      }}
                      className="inline-flex items-center gap-1.5 h-10 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-xs font-medium transition-colors cursor-pointer mx-auto"
                    >
                      <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                      <span>{t('addNewStaffBtn')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {staffList.map((stf) => {
                      const stfBranch = branches.find((b) => b.id === stf.branch_id)
                      const stfServiceIds = stf.staff_services?.map((ss) => ss.service_id) || []
                      return (
                        <div
                          key={stf.id}
                          className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-4 flex items-center justify-between gap-3 hover:border-stone-900/20 dark:hover:border-stone-100/20 transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {stf.avatar_url ? (
                              <img
                                src={stf.avatar_url}
                                alt={stf.name}
                                className="w-10 h-10 rounded-xl object-cover border border-stone-900/10 dark:border-stone-100/10 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-[#C2410C] text-white flex items-center justify-center font-semibold text-sm shrink-0">
                                {stf.nickname ? stf.nickname.charAt(0) : stf.name.charAt(0)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h4 className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                                  {stf.name} {stf.nickname && <span className="text-[#C2410C] dark:text-[#FB923C]">({stf.nickname})</span>}
                                </h4>
                                <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10">
                                  {stf.role_title || 'ช่างประจำ'}
                                </span>
                              </div>
                              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-1.5 truncate tabular-nums">
                                <Building2 className="w-3.5 h-3.5 text-stone-400 shrink-0" strokeWidth={1.5} />
                                <span className="truncate">{stfBranch ? `สาขา: ${stfBranch.name}` : 'ทุกสาขา'}</span>
                                <span>•</span>
                                <span className="shrink-0">{stfServiceIds.length} รายการ</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStaff({
                                  ...stf,
                                  serviceIds: stfServiceIds,
                                })
                                setIsStaffModalOpen(true)
                              }}
                              className="h-9 px-3 bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-800 dark:text-stone-200 rounded-xl text-xs font-medium border border-stone-900/10 dark:border-stone-100/10 transition-colors cursor-pointer flex items-center gap-1.5"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-stone-500" strokeWidth={1.5} />
                              <span>{lang === 'th' ? 'ปรับบริการ' : 'Edit'}</span>
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* Selected Staff Info Banner (if specific staff selected) */
              (() => {
                const curStaff = staffList.find((s) => s.id === selectedStaffFilter)
                if (!curStaff) return null
                const curStaffBranch = branches.find((b) => b.id === curStaff.branch_id)
                const curStaffServiceIds = curStaff.staff_services?.map((ss) => ss.service_id) || []
                return (
                  <div className="bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {curStaff.avatar_url ? (
                        <img
                          src={curStaff.avatar_url}
                          alt={curStaff.name}
                          className="w-12 h-12 rounded-2xl object-cover border border-stone-900/10 dark:border-stone-100/10"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-[#C2410C] text-white flex items-center justify-center font-semibold text-base">
                          {curStaff.nickname ? curStaff.nickname.charAt(0) : curStaff.name.charAt(0)}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                            {curStaff.name} {curStaff.nickname && <span className="text-[#C2410C] dark:text-[#FB923C]">({curStaff.nickname})</span>}
                          </h3>
                          <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border border-stone-900/10 dark:border-stone-100/10">
                            {curStaff.role_title || 'ช่างประจำ'}
                          </span>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-1.5 tabular-nums">
                          <Building2 className="w-4 h-4 text-stone-400" strokeWidth={1.5} />
                          <span>{curStaffBranch ? `สาขา: ${curStaffBranch.name}` : 'ทุกสาขา'}</span>
                          <span>•</span>
                          <span>เปิดให้บริการ {curStaffServiceIds.length} รายการ</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaff({
                            ...curStaff,
                            serviceIds: curStaffServiceIds,
                          })
                          setIsStaffModalOpen(true)
                        }}
                        className="h-9 px-3 bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-800 dark:text-stone-200 rounded-xl text-xs font-medium border border-stone-900/10 dark:border-stone-100/10 transition-colors cursor-pointer"
                      >
                        {lang === 'th' ? 'ปรับรายการบริการ' : 'Edit Services'}
                      </button>
                    </div>
                  </div>
                )
              })()
            )}

            {/* Services List Grid (Filtered by Selected Staff) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading flex items-center gap-2">
                  <Scissors className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                  <span>
                    {selectedStaffFilter === 'all'
                      ? (lang === 'th' ? `รายการบริการทั้งหมด (${groomingServices.length})` : `All Services (${groomingServices.length})`)
                      : (() => {
                        const curStaff = staffList.find((s) => s.id === selectedStaffFilter)
                        const curStaffServiceIds = curStaff?.staff_services?.map((ss) => ss.service_id) || []
                        return lang === 'th'
                          ? `บริการของช่าง ${curStaff?.nickname || curStaff?.name} (${curStaffServiceIds.length} รายการ)`
                          : `Services by ${curStaff?.nickname || curStaff?.name} (${curStaffServiceIds.length})`
                      })()}
                  </span>
                </h3>
              </div>

              {(() => {
                const displayedServices = groomingServices.filter((svc) => {
                  if (selectedStaffFilter === 'all') return true
                  const curStaff = staffList.find((s) => s.id === selectedStaffFilter)
                  if (!curStaff) return true
                  return curStaff.staff_services?.some((ss) => ss.service_id === svc.id)
                })

                if (displayedServices.length === 0) {
                  return (
                    <div className="p-8 text-center bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl space-y-3">
                      <Scissors className="w-7 h-7 text-stone-400 mx-auto" strokeWidth={1.5} />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-stone-700 dark:text-stone-300">
                          {selectedStaffFilter === 'all'
                            ? (lang === 'th' ? 'ยังไม่มีรายการบริการ' : 'No services created yet')
                            : (lang === 'th' ? 'ช่างท่านนี้ยังไม่ได้เลือกให้บริการเมนูใด' : 'This specialist does not offer any services yet')}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400">
                          {selectedStaffFilter === 'all'
                            ? (lang === 'th' ? 'สร้างเมนูบริการ กำหนดระยะเวลา และราคาเพื่อให้ลูกค้าเลือกจอง' : 'Add services with duration and pricing for customers to book')
                            : (lang === 'th' ? 'กดปุ่ม "ปรับรายการบริการ" ด้านบนเพื่อติ๊กเลือกบริการที่ช่างท่านนี้ทำได้' : 'Click "Edit Services" above to select services for this staff')}
                        </p>
                      </div>
                      {selectedStaffFilter === 'all' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingService({ duration_min: 60, price: 500, deposit_amount: 100, is_active: true })
                            setIsServiceModalOpen(true)
                          }}
                          className="inline-flex items-center gap-1.5 h-10 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer mx-auto"
                        >
                          <Plus className="w-4 h-4" strokeWidth={1.5} />
                          <span>{t('addNewServiceBtn')}</span>
                        </button>
                      ) : (
                        (() => {
                          const curStaff = staffList.find((s) => s.id === selectedStaffFilter)
                          if (!curStaff) return null
                          const curStaffServiceIds = curStaff.staff_services?.map((ss) => ss.service_id) || []
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStaff({
                                  ...curStaff,
                                  serviceIds: curStaffServiceIds,
                                })
                                setIsStaffModalOpen(true)
                              }}
                              className="inline-flex items-center gap-1.5 h-10 px-4 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors cursor-pointer mx-auto"
                            >
                              <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                              <span>{lang === 'th' ? 'ปรับรายการบริการ' : 'Edit Services'}</span>
                            </button>
                          )
                        })()
                      )}
                    </div>
                  )
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {displayedServices.map((svc) => {
                      const eligibleStaff = staffList.filter((stf) =>
                        stf.staff_services?.some((ss) => ss.service_id === svc.id)
                      )

                      return (
                        <div
                          key={svc.id}
                          className="p-5 rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 flex flex-col justify-between space-y-4"
                        >
                          <div>
                            <div className="flex justify-between items-start gap-3">
                              <h4 className="font-semibold text-stone-900 dark:text-stone-100 text-base font-heading">{svc.title}</h4>
                              <span className="text-sm font-semibold text-teal-700 dark:text-teal-400 tabular-nums shrink-0">
                                ฿{Number(svc.price).toLocaleString()}
                              </span>
                            </div>
                            {svc.description && (
                              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 leading-relaxed">{svc.description}</p>
                            )}
                            <div className="flex items-center gap-3 mt-3 text-xs text-stone-700 dark:text-stone-300 tabular-nums">
                              <span className="inline-flex items-center gap-1.5 bg-[#FAF7F2] dark:bg-[#161412] px-2.5 py-1 rounded-lg border border-stone-900/8 dark:border-stone-100/8 font-medium">
                                <Clock className="w-3.5 h-3.5 text-stone-400" strokeWidth={1.5} />
                                <span>{svc.duration_min} {t('minutes')}</span>
                              </span>
                              <span className="text-teal-700 dark:text-teal-400 font-medium">
                                {t('depositAmount')} ฿{Number(svc.deposit_amount ?? merchant.default_deposit).toLocaleString()}
                              </span>
                            </div>

                            {/* Staff providing this service */}
                            <div className="mt-3 pt-2.5 border-t border-stone-900/8 dark:border-stone-100/8">
                              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                                ผู้ให้บริการ ({eligibleStaff.length}):{' '}
                                {eligibleStaff.length > 0
                                  ? eligibleStaff.map((s) => s.nickname || s.name).join(', ')
                                  : 'ยังไม่ได้ผูกกับช่างใด'}
                              </p>
                            </div>
                          </div>

                          <div className="flex justify-end gap-1.5 border-t border-stone-900/8 dark:border-stone-100/8 pt-2.5">
                            <button
                              type="button"
                              aria-label={`${t('edit')} ${svc.title}`}
                              onClick={() => {
                                setEditingService(svc)
                                setIsServiceModalOpen(true)
                              }}
                              className="w-9 h-9 flex items-center justify-center text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 rounded-xl hover:bg-[#FAF7F2] dark:hover:bg-[#161412] transition-colors cursor-pointer"
                              title={t('edit')}
                            >
                              <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              aria-label={`${t('delete')} ${svc.title}`}
                              onClick={() => {
                                setConfirmModal({
                                  isOpen: true,
                                  type: 'delete_service',
                                  id: svc.id,
                                  title: lang === 'th' ? 'ยืนยันการลบบริการ' : 'Confirm Delete Service',
                                  description: lang === 'th'
                                    ? `คุณต้องการลบบริการ "${svc.title}" ออกจากระบบหรือไม่? ข้อมูลการให้บริการนี้จะถูกนำออกจากหน้าร้าน`
                                    : `Are you sure you want to delete the service "${svc.title}"?`,
                                  confirmText: lang === 'th' ? 'ลบบริการนี้' : 'Delete Service',
                                  confirmVariant: 'danger',
                                })
                              }}
                              className="w-9 h-9 flex items-center justify-center text-stone-500 dark:text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                              title={t('delete')}
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })()}
            </div>
          </div>
        )}

            </>
          )}

      </main>
      </div>

      {/* MOBILE FIXED BOTTOM NAVIGATION BAR WITH CENTER ACTION BUTTON */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF7F2]/95 dark:bg-[#1E1B18]/95 backdrop-blur-md border-t border-stone-900/10 dark:border-stone-100/10 px-2 py-1.5 safe-area-bottom">
        <div className="grid grid-cols-5 gap-1 items-center justify-around">
          {/* Tab 1: คิวงาน */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('bookings')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer relative ${
              activeTab === 'bookings'
                ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <div className="relative">
              <CalendarIcon className="w-4 h-4" strokeWidth={1.5} />
              {(isBoardingMode ? boardingBookings.length : branchBookings.length) > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] bg-[#C2410C] text-white rounded-full text-[10px] font-semibold tabular-nums flex items-center justify-center px-1">
                  {isBoardingMode ? boardingBookings.length : branchBookings.length}
                </span>
              )}
            </div>
            <span className="text-[11px] mt-0.5 leading-tight">{isBoardingMode ? 'ห้องพัก' : 'คิวงาน'}</span>
          </button>

          {/* Tab 2: บล็อกเวลา */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('block-slots')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer relative ${
              activeTab === 'block-slots'
                ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <div className="relative">
              <Lock className="w-4 h-4" strokeWidth={1.5} />
              {(isBoardingMode ? boardingSlots.length : groomingSlots.length) > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] bg-rose-600 text-white rounded-full text-[10px] font-semibold tabular-nums flex items-center justify-center px-1">
                  {isBoardingMode ? boardingSlots.length : groomingSlots.length}
                </span>
              )}
            </div>
            <span className="text-[11px] mt-0.5 leading-tight">{isBoardingMode ? 'ปิดห้อง' : 'บล็อกเวลา'}</span>
          </button>

          {/* Center Button: ลงคิว */}
          <button
            type="button"
            aria-label="ลงคิวเอง"
            onClick={openManualBookingModal}
            className="flex flex-col items-center justify-center py-0.5 rounded-xl transition-colors cursor-pointer text-[#C2410C] dark:text-[#FB923C]"
            title="ลงคิวเอง / รับจองหน้าร้าน"
          >
            <div className="w-9 h-9 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white flex items-center justify-center">
              <Plus className="w-4 h-4" strokeWidth={1.5} />
            </div>
          </button>

          {/* Tab 3: ช่าง/บริการ */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('services')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className={`flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer relative ${
              activeTab === 'services'
                ? 'text-[#C2410C] dark:text-[#FB923C] font-semibold'
                : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <div className="relative">
              {isBoardingMode ? <Home className="w-4 h-4" strokeWidth={1.5} /> : <Users className="w-4 h-4" strokeWidth={1.5} />}
              {(isBoardingMode ? boardingRooms.length : groomingServices.length) > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[15px] h-[15px] bg-[#0F766E] text-white rounded-full text-[10px] font-semibold tabular-nums flex items-center justify-center px-1">
                  {isBoardingMode ? boardingRooms.length : groomingServices.length}
                </span>
              )}
            </div>
            <span className="text-[11px] mt-0.5 leading-tight">{isBoardingMode ? 'ประเภทห้อง' : 'ช่าง/บริการ'}</span>
          </button>

          {/* Tab 4: ตั้งค่าร้าน */}
          <Link
            href={`/${slug}/settings`}
            className="flex flex-col items-center justify-center py-1 rounded-xl transition-colors cursor-pointer text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
          >
            <Settings className="w-4 h-4" strokeWidth={1.5} />
            <span className="text-[11px] mt-0.5 leading-tight">ตั้งค่าร้าน</span>
          </Link>
        </div>
      </nav>

      {/* Slip Image Fullscreen Modal */}
      <AnimatePresence>
        {/* Slip Preview Modal */}
        {selectedSlipUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => setSelectedSlipUrl(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-md w-full bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-2xl sm:rounded-2xl p-4 space-y-4 shadow-xl safe-area-bottom"
            >
              <div className="flex justify-between items-center pb-3 border-b border-stone-900/8 dark:border-stone-100/8">
                <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading">{t('viewSlip')}</span>
                <button
                  type="button"
                  onClick={() => setSelectedSlipUrl(null)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
              <img
                src={selectedSlipUrl}
                alt="Slip Fullsize"
                className="w-full max-h-[65vh] object-contain rounded-xl border border-stone-900/10 dark:border-stone-100/10"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Staff Add/Edit Modal (with Per-Staff Service Selection) */}
      <AnimatePresence>
        {isStaffModalOpen && editingStaff && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => setIsStaffModalOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          >
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveStaff}
              className="w-full sm:max-w-lg bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-900/8 dark:border-stone-100/8 shrink-0 bg-white dark:bg-[#1E1B18]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0 border border-stone-900/8 dark:border-stone-100/8">
                    <Users className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100 font-heading">
                      {editingStaff.id ? t('editStaffTitle') : t('addNewStaffBtn')}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {lang === 'th' ? 'กำหนดข้อมูลช่าง และบริการที่รับผิดชอบ' : 'Staff details & assigned services'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsStaffModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                      {t('staffName')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="เช่น สมศักดิ์ แซ่ตั้ง"
                      value={editingStaff.name || ''}
                      onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                      className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">{t('staffNickname')}</label>
                    <input
                      type="text"
                      placeholder="เช่น ช่างเอก, น้องฟ้า"
                      value={editingStaff.nickname || ''}
                      onChange={(e) => setEditingStaff({ ...editingStaff, nickname: e.target.value })}
                      className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">{t('staffRoleTitle')}</label>
                    <input
                      type="text"
                      placeholder="เช่น ช่างอาบน้ำ-ตัดขน, พี่เลี้ยงดูแลน้อง"
                      value={editingStaff.role_title || ''}
                      onChange={(e) => setEditingStaff({ ...editingStaff, role_title: e.target.value })}
                      className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                      {t('staffBranch')} <span className="text-rose-500">*</span>
                    </label>
                    <CustomDropdown
                      size="md"
                      value={editingStaff.branch_id || (branches[0]?.id || '')}
                      onChange={(val) => setEditingStaff({ ...editingStaff, branch_id: val || null })}
                      prefixIcon={<Building2 className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />}
                      dropdownWidth="w-full"
                      className="w-full"
                      options={branches.map((b) => ({
                        value: b.id,
                        label: b.name,
                        sublabel: b.address || undefined,
                        icon: <Building2 className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />,
                      }))}
                    />
                  </div>
                </div>

                {/* Per-Staff Services Checklist */}
                <div className="space-y-2 pt-3 border-t border-stone-900/8 dark:border-stone-100/8">
                  <label className="text-xs font-medium text-stone-900 dark:text-stone-100 block">
                    {t('staffServices')} (เลือกบริการที่ช่างท่านนี้ทำได้) <span className="text-rose-500">*</span>
                  </label>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 p-2 bg-[#FAF7F2]/60 dark:bg-[#161412]/60 rounded-xl border border-stone-900/10 dark:border-stone-100/10 custom-scrollbar">
                    {groomingServices.map((svc) => {
                      const isChecked = editingStaff.serviceIds?.includes(svc.id)
                      return (
                        <label
                          key={svc.id}
                          className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#1E1B18] cursor-pointer text-xs transition-colors border border-transparent hover:border-stone-900/8 dark:hover:border-stone-100/8"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) => {
                              const current = editingStaff.serviceIds || []
                              const next = e.target.checked
                                ? [...current, svc.id]
                                : current.filter((id) => id !== svc.id)
                              setEditingStaff({ ...editingStaff, serviceIds: next })
                            }}
                            className="w-4 h-4 accent-[#C2410C] rounded"
                          />
                          <span className="font-medium text-stone-800 dark:text-stone-200 flex-1">{svc.title}</span>
                          <span className="text-xs font-mono tabular-nums font-medium text-[#0F766E] dark:text-[#2DD4BF]">฿{Number(svc.price).toLocaleString()}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-t border-stone-900/8 dark:border-stone-100/8 shrink-0 bg-[#FAF7F2]/60 dark:bg-[#161412]/60 safe-area-bottom">
                {editingStaff.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (editingStaff.id) {
                        const staffName = editingStaff.name || 'ช่าง'
                        const staffNickname = editingStaff.nickname ? ` (${editingStaff.nickname})` : ''
                        setConfirmModal({
                          isOpen: true,
                          type: 'delete_staff',
                          id: editingStaff.id,
                          title: lang === 'th' ? 'ยืนยันการลบข้อมูลช่าง' : 'Confirm Delete Staff',
                          description: lang === 'th'
                            ? `คุณต้องการลบข้อมูลช่าง "${staffName}${staffNickname}" ออกจากร้านหรือไม่? เมื่อลบแล้วคิวในระบบของช่างจะได้รับผลกระทบ`
                            : `Are you sure you want to delete staff member "${staffName}${staffNickname}"?`,
                          confirmText: lang === 'th' ? 'ลบช่างท่านนี้' : 'Delete Staff',
                          confirmVariant: 'danger',
                        })
                      }
                    }}
                    className="h-10 px-3.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/60 dark:hover:bg-rose-900/80 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/80 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    <span>{t('delete')}</span>
                  </button>
                ) : <div />}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsStaffModalOpen(false)}
                    className="h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-700 dark:text-stone-300 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium cursor-pointer transition-colors"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium cursor-pointer transition-colors inline-flex items-center gap-1.5"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>{t('save')}</span>
                  </button>
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Service Add/Edit Modal */}
      <AnimatePresence>
        {isServiceModalOpen && editingService && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => setIsServiceModalOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          >
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveService}
              className="w-full sm:max-w-lg bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-900/8 dark:border-stone-100/8 shrink-0 bg-white dark:bg-[#1E1B18]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-300 border border-stone-900/8 dark:border-stone-100/8 flex items-center justify-center shrink-0">
                    <Scissors className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100 font-heading">
                      {editingService.id ? t('editServiceTitle') : t('addNewServiceBtn')}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {lang === 'th' ? 'กำหนดชื่อ ราคา ระยะเวลา และมัดจำ' : 'Service name, price, duration & deposit'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="w-8 h-8 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                    {t('serviceName')} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น อาบน้ำ + ตัดขนสุนัขพันธุ์เล็ก"
                    value={editingService.title || ''}
                    onChange={(e) => setEditingService({ ...editingService, title: e.target.value })}
                    className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">{t('serviceDesc')}</label>
                  <textarea
                    rows={2}
                    placeholder="รายละเอียดเพิ่มเติมของบริการ"
                    value={editingService.description || ''}
                    onChange={(e) => setEditingService({ ...editingService, description: e.target.value })}
                    className="w-full bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 py-2.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                      {t('durationMin')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={editingService.duration_min !== undefined ? editingService.duration_min : 60}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '')
                        setEditingService({ ...editingService, duration_min: val ? Number(val) : 0 })
                      }}
                      className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors font-mono tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                      {t('servicePrice')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      required
                      value={editingService.price !== undefined ? editingService.price : 0}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, '')
                        setEditingService({ ...editingService, price: val ? Number(val) : 0 })
                      }}
                      className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">{t('serviceDeposit')}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder={`฿${merchant.default_deposit}`}
                    value={editingService.deposit_amount !== undefined && editingService.deposit_amount !== null ? editingService.deposit_amount : ''}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '')
                      setEditingService({ ...editingService, deposit_amount: val ? Number(val) : undefined })
                    }}
                    className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="flex justify-end gap-2.5 px-5 sm:px-6 py-4 border-t border-stone-900/8 dark:border-stone-100/8 shrink-0 bg-[#FAF7F2]/60 dark:bg-[#161412]/60 safe-area-bottom">
                <button
                  type="button"
                  onClick={() => setIsServiceModalOpen(false)}
                  className="h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-700 dark:text-stone-300 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium cursor-pointer transition-colors"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium cursor-pointer transition-colors inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" strokeWidth={1.5} />
                  <span>{t('save')}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}

        {/* MANUAL BOOKING MODAL (Phone / Walk-in) */}
        {isManualBookingModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={() => setIsManualBookingModalOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          >
            <motion.form
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreateManualBooking}
              className="w-full sm:max-w-lg bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[90vh] sm:max-h-[85vh] flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-stone-900/8 dark:border-stone-100/8 shrink-0 bg-white dark:bg-[#1E1B18]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-300 flex items-center justify-center shrink-0 border border-stone-900/8 dark:border-stone-100/8">
                    <PhoneCall className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100 font-heading">{t('manualBookingTitle')}</h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">ลงตารางนัดหมายสำหรับลูกค้าที่โทรจอง หรือจองหน้าร้าน</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsManualBookingModalOpen(false)}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Scrollable Body */}
              <div className="p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
                {/* Branch & Staff Selection (Optional / Multi-Branch) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                      {t('selectBranch')}
                    </label>
                    <CustomDropdown
                      size="md"
                      value={manualBookingForm.branch_id || ''}
                      onChange={(val) => {
                        setManualBookingForm({
                          ...manualBookingForm,
                          branch_id: val,
                          selectedSlot: null,
                        })
                      }}
                      prefixIcon={<Building2 className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />}
                      dropdownWidth="w-full"
                      className="w-full"
                      options={[
                        {
                          value: '',
                          label: merchant.branch_name || 'สาขาหลัก',
                          sublabel: 'สาขาเริ่มต้นของร้าน',
                          icon: <Building2 className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />,
                        },
                        ...branches.map((b) => ({
                          value: b.id,
                          label: b.name,
                          sublabel: b.address || undefined,
                          icon: <Building2 className="w-4 h-4 text-stone-400" strokeWidth={1.5} />,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                      {t('selectStaff')}
                    </label>
                    <CustomDropdown
                      size="md"
                      value={manualBookingForm.staff_id || ''}
                      onChange={(val) => {
                        setManualBookingForm({
                          ...manualBookingForm,
                          staff_id: val,
                          selectedSlot: null,
                        })
                      }}
                      prefixIcon={<Users className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />}
                      dropdownWidth="w-full"
                      className="w-full"
                      options={[
                        {
                          value: '',
                          label: t('anyStaff'),
                          sublabel: 'ให้ระบบเลือกช่างที่ว่างให้',
                          icon: <Users className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />,
                        },
                        ...staffList
                          .filter((s) => !manualBookingForm.branch_id || s.branch_id === manualBookingForm.branch_id)
                          .map((s) => ({
                            value: s.id,
                            label: s.nickname ? `${s.nickname} (${s.name})` : s.name,
                            sublabel: s.role_title || undefined,
                            avatarUrl: s.avatar_url || undefined,
                            avatarFallback: s.nickname ? s.nickname.charAt(0) : s.name.charAt(0),
                          })),
                      ]}
                    />
                  </div>
                </div>

                {/* Service Selection */}
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                    {t('selectService')} <span className="text-rose-500">*</span>
                  </label>
                  <CustomDropdown
                    size="md"
                    value={manualBookingForm.service_id || ''}
                    onChange={(svcId) => {
                      const s = services.find((x) => x.id === svcId)
                      setManualBookingForm({
                        ...manualBookingForm,
                        service_id: svcId,
                        deposit_amount: String(s?.deposit_amount ?? merchant.default_deposit ?? 100),
                        selectedSlot: null,
                      })
                    }}
                    prefixIcon={<Scissors className="w-4 h-4 text-stone-500" strokeWidth={1.5} />}
                    dropdownWidth="w-full"
                    className="w-full"
                    placeholder="-- เลือกบริการที่ต้องการ --"
                    options={services
                      .filter((s) => {
                        if (!manualBookingForm.staff_id) return true
                        const stf = staffList.find((x) => x.id === manualBookingForm.staff_id)
                        return stf?.staff_services?.some((ss) => ss.service_id === s.id)
                      })
                      .map((s) => ({
                        value: s.id,
                        label: s.title,
                        sublabel: `${s.duration_min} นาที • ฿${Number(s.price).toLocaleString()} (มัดจำ ฿${s.deposit_amount ?? 100})`,
                        icon: <Scissors className="w-4 h-4 text-stone-500" strokeWidth={1.5} />,
                      }))}
                  />
                </div>

                {/* Date Selection */}
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                    {t('bookingDate')} <span className="text-rose-500">*</span>
                  </label>
                  <FormattedDateInput
                    value={manualBookingForm.date}
                    onChange={(val) => setManualBookingForm({ ...manualBookingForm, date: val, selectedSlot: null })}
                  />
                </div>

                {/* Time Slot Selection Grid */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                      <span>
                        {lang === 'th'
                          ? `เลือกรอบเวลาว่าง (${selectedManualService?.duration_min || 30} นาที)`
                          : `Select Available Slot (${selectedManualService?.duration_min || 30} mins)`} <span className="text-rose-500">*</span>
                      </span>
                    </label>
                    {manualBookingForm.selectedSlot && (
                      <span className="text-xs font-medium font-mono tabular-nums text-[#0F766E] dark:text-[#2DD4BF] bg-teal-50 dark:bg-teal-950/50 px-2 py-0.5 rounded-lg border border-teal-700/20 dark:border-teal-400/20">
                        {manualBookingForm.selectedSlot.displayTime}
                      </span>
                    )}
                  </div>

                  {manualSlots.length === 0 ? (
                    <div className="p-4 text-center text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl border border-rose-200 dark:border-rose-900/60">
                      {merchant.closed_days?.includes(new Date(manualBookingForm.date).getDay())
                        ? 'ร้านปิดทำการในวันนี้ (วันหยุดประจำสัปดาห์)'
                        : 'ไม่มีรอบเวลาว่างในวันที่เลือก'}
                    </div>
                  ) : (
                    <div className="p-2 border border-stone-900/10 dark:border-stone-100/10 rounded-xl bg-[#FAF7F2]/60 dark:bg-[#161412]/60">
                      <SegmentedTimeSlotPicker
                        slots={manualSlots}
                        selectedSlot={manualBookingForm.selectedSlot}
                        onSelectSlot={(slot) => setManualBookingForm({ ...manualBookingForm, selectedSlot: slot })}
                        durationMin={selectedManualService?.duration_min || 30}
                        accentColor="emerald"
                        lang={lang}
                      />
                    </div>
                  )}
                </div>

                {/* Customer Name */}
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                    {t('customer')} (ชื่อลูกค้า) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="เช่น คุณสมศรี (โทรจอง)"
                    value={manualBookingForm.customer_name}
                    onChange={(e) => setManualBookingForm({ ...manualBookingForm, customer_name: e.target.value })}
                    className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                  />
                </div>

                {/* Notes */}
                <div>
                  <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                    {t('notes')} / บันทึกเพิ่มเติม (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    placeholder="เช่น โทรจอง, น้องแพ้แชมพูสูตรเย็น, ชำระเงินสดหน้าร้าน"
                    value={manualBookingForm.notes}
                    onChange={(e) => setManualBookingForm({ ...manualBookingForm, notes: e.target.value })}
                    className="w-full h-11 bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 rounded-xl px-3.5 text-sm text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:ring-2 focus:ring-[#C2410C]/15 focus:border-[#C2410C] focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2.5 px-5 sm:px-6 py-4 border-t border-stone-900/10 dark:border-stone-100/10 shrink-0 bg-[#FAF7F2]/60 dark:bg-[#161412]/60 safe-area-bottom">
                <button
                  type="button"
                  onClick={() => setIsManualBookingModalOpen(false)}
                  className="h-10 px-4 bg-white dark:bg-[#1E1B18] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-700 dark:text-stone-300 border border-stone-900/12 dark:border-stone-100/12 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white rounded-xl text-sm font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                  <span>{t('createBookingBtn')}</span>
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reusable Confirmation Alert Modal */}
      {confirmModal && (
        <ConfirmModal
          isOpen={confirmModal.isOpen}
          onClose={() => {
            if (!isConfirmLoading) setConfirmModal(null)
          }}
          onConfirm={handleExecuteConfirm}
          title={confirmModal.title}
          description={confirmModal.description}
          confirmText={confirmModal.confirmText || (lang === 'th' ? 'ยืนยัน' : 'Confirm')}
          cancelText={lang === 'th' ? 'ยกเลิก' : 'Cancel'}
          confirmVariant={confirmModal.confirmVariant || 'danger'}
          loading={isConfirmLoading}
          details={confirmModal.details}
        />
      )}
    </div>
  )
}
