'use client'

import { useMemo, useState } from 'react'
import {
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  addMonths,
  subMonths,
} from 'date-fns'
import {
  Home,
  Plus,
  ChevronLeft,
  ChevronRight,
  Lock,
  Trash2,
  Edit3,
  Check,
  X,
  Image as ImageIcon,
  Calendar as CalendarIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Tabs } from '@/components/Tabs'
import { CustomDropdown } from '@/components/CustomDropdown'
import { FormattedDateInput } from '@/components/FormattedDateInput'
import {
  createBlockedSlotAction,
  createManualBookingAction,
  deleteBlockedSlotAction,
  deleteServiceAction,
  saveServiceAction,
  updateBookingStatusAction,
} from '@/app/actions/dashboard'
import {
  clampMaxPets,
  getBookingPets,
  petSizeLabel,
  petTypeLabel,
  resolveBoardingNightlyPrice,
} from '@/lib/boarding'
import type { Booking, BookingPet, BookingStatus, Merchant, PetSize, PetType, Service, Slot } from '@/types/database'

const INPUT_BASE =
  'w-full h-11 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:outline-none transition-colors px-3.5'

function bookingOccupiesDay(b: Booking, dayStr: string): boolean {
  const cIn = b.check_in_date?.slice(0, 10) || b.start_time.slice(0, 10)
  const cOut = b.check_out_date?.slice(0, 10) || b.end_time.slice(0, 10)
  if (cIn === cOut) return cIn === dayStr
  return cIn <= dayStr && dayStr < cOut
}

function slotOccupiesDay(s: Slot, dayStr: string): boolean {
  const sIn = s.start_time.slice(0, 10)
  const sOut = s.end_time.slice(0, 10)
  if (sIn === sOut) return sIn === dayStr
  return sIn <= dayStr && dayStr < sOut
}

function calcNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 1
  const a = new Date(`${checkIn}T00:00:00Z`).getTime()
  const b = new Date(`${checkOut}T00:00:00Z`).getTime()
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 1
  return Math.round((b - a) / (24 * 60 * 60 * 1000))
}

interface BoardingDashboardPanelProps {
  slug: string
  lang: string
  merchant: Merchant
  activeTab: 'bookings' | 'block-slots' | 'services'
  selectedDate: string
  onSelectDate: (date: string) => void
  calendarMonth: Date
  onChangeCalendarMonth: (date: Date) => void
  bookings: Booking[]
  roomTypes: Service[]
  blockedSlots: Slot[]
  onReload: () => Promise<void>
  onPreviewSlip: (url: string) => void
  manualModalOpen: boolean
  onCloseManualModal: () => void
  onOpenManualModal: (serviceId?: string) => void
  preselectedRoomId?: string
}

export function BoardingDashboardPanel({
  slug,
  lang,
  merchant,
  activeTab,
  selectedDate,
  onSelectDate,
  calendarMonth,
  onChangeCalendarMonth,
  bookings,
  roomTypes,
  blockedSlots,
  onReload,
  onPreviewSlip,
  manualModalOpen,
  onCloseManualModal,
  onOpenManualModal,
  preselectedRoomId,
}: BoardingDashboardPanelProps) {
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all')

  // Block Room state
  const [blockRoomId, setBlockRoomId] = useState('')
  const [blockStartDate, setBlockStartDate] = useState(selectedDate)
  const [blockEndDate, setBlockEndDate] = useState(selectedDate)
  const [blockReason, setBlockReason] = useState('')
  const [savingBlock, setSavingBlock] = useState(false)

  // Room Type CRUD state
  const [roomModalOpen, setRoomModalOpen] = useState(false)
  const [editingRoom, setEditingRoom] = useState<Partial<Service> | null>(null)
  const [roomForm, setRoomForm] = useState<{
    title: string
    description: string
    room_count: string
    max_pets: string
    price: string
    pet_count_prices: Record<string, string>
    deposit_amount: string
    is_active: boolean
  }>({
    title: '',
    description: '',
    room_count: '5',
    max_pets: '1',
    price: '350',
    pet_count_prices: {},
    deposit_amount: String(merchant.default_deposit ?? 200),
    is_active: true,
  })
  const [savingRoom, setSavingRoom] = useState(false)

  // Manual Boarding Booking state
  const defaultRoom = roomTypes.find((r) => r.id === preselectedRoomId) || roomTypes[0]
  const [manualForm, setManualForm] = useState<{
    serviceId: string
    checkInDate: string
    checkOutDate: string
    customerName: string
    customerPhone: string
    pets: BookingPet[]
    notes: string
    depositAmount: string
    status: BookingStatus
  }>({
    serviceId: defaultRoom?.id || '',
    checkInDate: selectedDate,
    checkOutDate: selectedDate,
    customerName: '',
    customerPhone: '',
    pets: [{ name: '', type: 'dog', size: 'small' }],
    notes: 'ลูกค้าโทรจอง / หน้าร้าน',
    depositAmount: String(defaultRoom?.deposit_amount ?? merchant.default_deposit ?? 0),
    status: 'confirmed' as BookingStatus,
  })
  const [savingManual, setSavingManual] = useState(false)

  const activeBookings = useMemo(() => bookings.filter((b) => b.status !== 'cancelled'), [bookings])
  const todayStaying = useMemo(() => activeBookings.filter((b) => bookingOccupiesDay(b, todayStr)), [activeBookings, todayStr])
  const todayCheckIns = useMemo(() => activeBookings.filter((b) => (b.check_in_date?.slice(0, 10) || b.start_time.slice(0, 10)) === todayStr).length, [activeBookings, todayStr])
  const todayCheckOuts = useMemo(() => activeBookings.filter((b) => (b.check_out_date?.slice(0, 10) || b.end_time.slice(0, 10)) === todayStr).length, [activeBookings, todayStr])
  const todayDeposits = useMemo(
    () => todayStaying.filter((b) => b.status === 'confirmed' || b.status === 'completed').reduce((s, b) => s + Number(b.deposit_amount || 0), 0),
    [todayStaying]
  )
  const todayTotalValue = useMemo(() => todayStaying.reduce((s, b) => s + Number(b.total_price || 0), 0), [todayStaying])

  const totalRooms = useMemo(() => roomTypes.reduce((s, r) => s + (r.is_active === false ? 0 : Math.max(1, r.room_count || 1)), 0), [roomTypes])
  const todayBlockedCount = useMemo(() => blockedSlots.filter((sl) => slotOccupiesDay(sl, todayStr)).length, [blockedSlots, todayStr])
  const todayAvailableRooms = Math.max(0, totalRooms - todayStaying.length - todayBlockedCount)
  const occupancyPct = totalRooms > 0 ? Math.min(100, Math.round(((todayStaying.length + todayBlockedCount) / totalRooms) * 100)) : 0

  const selectedDayBookings = useMemo(() => {
    return bookings
      .filter((b) => bookingOccupiesDay(b, selectedDate))
      .filter((b) => statusFilter === 'all' || b.status === statusFilter)
  }, [bookings, selectedDate, statusFilter])

  const calendarDays = useMemo(() => {
    const start = startOfMonth(calendarMonth)
    return eachDayOfInterval({
      start: startOfWeek(start),
      end: endOfWeek(endOfMonth(start)),
    })
  }, [calendarMonth])

  const thaiMonths = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
  const calendarMonthLabel = lang === 'th'
    ? `${thaiMonths[calendarMonth.getMonth()]} ${calendarMonth.getFullYear()}`
    : format(calendarMonth, 'MMMM yyyy')
  const weekdayLabels = lang === 'th' ? ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

  async function handleStatusChange(bookingId: string, status: BookingStatus) {
    const res = await updateBookingStatusAction(bookingId, status, slug)
    if (res.success) {
      toast.success(lang === 'th' ? 'อัปเดตสถานะเรียบร้อยแล้ว' : 'Status updated')
      await onReload()
    } else {
      toast.error(res.error || 'Error')
    }
  }

  async function handleAddBlock(e: React.FormEvent) {
    e.preventDefault()
    const targetRoomId = blockRoomId || roomTypes[0]?.id
    if (!targetRoomId) {
      toast.error(lang === 'th' ? 'กรุณาเพิ่มประเภทห้องพักก่อน' : 'Please add a room type first')
      return
    }
    if (blockEndDate < blockStartDate) {
      toast.error(lang === 'th' ? 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มต้น' : 'End date must be on or after start date')
      return
    }
    setSavingBlock(true)
    const openT = (merchant.open_time || '10:00').slice(0, 5)
    const closeT = (merchant.close_time || '20:00').slice(0, 5)
    const res = await createBlockedSlotAction({
      merchantId: merchant.id,
      merchantSlug: slug,
      serviceId: targetRoomId,
      startTime: new Date(`${blockStartDate}T${openT}:00+07:00`).toISOString(),
      endTime: new Date(`${blockEndDate}T${closeT}:00+07:00`).toISOString(),
      reason: blockReason.trim() || 'ปิดปรับปรุงห้องพัก',
    })
    setSavingBlock(false)
    if (res.success) {
      toast.success(lang === 'th' ? 'ปิดปรับปรุงห้องเรียบร้อยแล้ว' : 'Room blocked')
      setBlockReason('')
      await onReload()
    } else {
      toast.error(res.error || 'Error')
    }
  }

  async function handleDeleteBlock(slotId: string) {
    const res = await deleteBlockedSlotAction(slotId, slug)
    if (res.success) {
      toast.success(lang === 'th' ? 'ยกเลิกการปิดห้องแล้ว' : 'Room block removed')
      await onReload()
    } else {
      toast.error(res.error || 'Error')
    }
  }

  function openNewRoomModal() {
    setEditingRoom(null)
    setRoomForm({
      title: '',
      description: '',
      room_count: '5',
      max_pets: '1',
      price: '350',
      pet_count_prices: {},
      deposit_amount: String(merchant.default_deposit ?? 200),
      is_active: true,
    })
    setRoomModalOpen(true)
  }

  function openEditRoomModal(room: Service) {
    setEditingRoom(room)
    const strTiers: Record<string, string> = {}
    if (room.pet_count_prices) {
      for (const [k, v] of Object.entries(room.pet_count_prices)) {
        if (typeof v === 'number' && v > 0) strTiers[k] = String(v)
      }
    }
    setRoomForm({
      title: room.title,
      description: room.description || '',
      room_count: String(room.room_count || 1),
      max_pets: String(clampMaxPets(room.max_pets || 1)),
      price: String(room.price || 0),
      pet_count_prices: strTiers,
      deposit_amount: room.deposit_amount != null ? String(room.deposit_amount) : String(merchant.default_deposit ?? 0),
      is_active: room.is_active !== false,
    })
    setRoomModalOpen(true)
  }

  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault()
    if (!roomForm.title.trim()) {
      toast.error(lang === 'th' ? 'กรุณาระบุชื่อประเภทห้อง' : 'Room name required')
      return
    }
    const maxPets = clampMaxPets(Number(roomForm.max_pets) || 1)
    const basePrice = Math.max(0, Number(roomForm.price) || 0)
    const tiers: Record<string, number> = {}
    if (basePrice > 0) tiers['1'] = basePrice
    for (let i = 2; i <= maxPets; i++) {
      const val = Number(roomForm.pet_count_prices[String(i)])
      if (val > 0) tiers[String(i)] = val
    }
    setSavingRoom(true)
    const res = await saveServiceAction({
      id: editingRoom?.id,
      merchantId: merchant.id,
      merchantSlug: slug,
      title: roomForm.title.trim(),
      description: roomForm.description.trim() || undefined,
      service_type: 'boarding',
      room_count: Math.max(1, Number(roomForm.room_count) || 1),
      max_pets: maxPets,
      pet_count_prices: tiers,
      duration_min: 1440,
      price: basePrice,
      deposit_amount: roomForm.deposit_amount !== '' ? Number(roomForm.deposit_amount) : undefined,
      is_active: roomForm.is_active,
    })
    setSavingRoom(false)
    if (res.success) {
      toast.success(lang === 'th' ? 'บันทึกประเภทห้องเรียบร้อยแล้ว' : 'Room type saved')
      setRoomModalOpen(false)
      await onReload()
    } else {
      toast.error(res.error || 'Error')
    }
  }

  async function handleDeleteRoom(roomId: string) {
    const res = await deleteServiceAction(roomId, slug)
    if (res.success) {
      toast.success(lang === 'th' ? 'ลบประเภทห้องเรียบร้อยแล้ว' : 'Room type deleted')
      await onReload()
    } else {
      toast.error(res.error || 'Error')
    }
  }

  async function handleSubmitManual(e: React.FormEvent) {
    e.preventDefault()
    const svcId = manualForm.serviceId || preselectedRoomId || roomTypes[0]?.id
    if (!svcId) {
      toast.error(lang === 'th' ? 'กรุณาเลือกประเภทห้อง' : 'Select a room type')
      return
    }
    if (!manualForm.customerName.trim()) {
      toast.error(lang === 'th' ? 'กรุณากรอกชื่อเจ้าของ' : 'Enter owner name')
      return
    }
    if (manualForm.checkOutDate < manualForm.checkInDate) {
      toast.error(lang === 'th' ? 'วันเช็คเอาท์ต้องไม่ก่อนวันเช็คอิน' : 'Invalid check-out date')
      return
    }
    const targetRoom = roomTypes.find((r) => r.id === svcId)
    const roomMax = clampMaxPets(targetRoom?.max_pets || 1)
    const trimmedPets = manualForm.pets.slice(0, roomMax).map((p) => ({
      name: p.name.trim(),
      type: p.type || 'dog',
      size: p.size || 'small',
    }))
    const firstPet = trimmedPets[0]
    setSavingManual(true)
    const openT = (merchant.open_time || '10:00').slice(0, 5)
    const closeT = (merchant.close_time || '20:00').slice(0, 5)
    const res = await createManualBookingAction({
      merchantId: merchant.id,
      merchantSlug: slug,
      serviceId: svcId,
      startTime: new Date(`${manualForm.checkInDate}T${openT}:00+07:00`).toISOString(),
      endTime: new Date(`${manualForm.checkOutDate}T${closeT}:00+07:00`).toISOString(),
      bookingType: 'boarding',
      checkInDate: manualForm.checkInDate,
      checkOutDate: manualForm.checkOutDate,
      customerName: manualForm.customerName.trim(),
      customerPhone: manualForm.customerPhone.trim(),
      petName: firstPet?.name || undefined,
      petType: firstPet?.type || 'dog',
      petSize: firstPet?.size || 'small',
      pets: trimmedPets,
      notes: manualForm.notes.trim(),
      depositAmount: Number(manualForm.depositAmount) || 0,
      status: manualForm.status,
    })
    setSavingManual(false)
    if (res.success) {
      toast.success(lang === 'th' ? 'บันทึกการจองรับฝากเรียบร้อยแล้ว' : 'Boarding booking created')
      onCloseManualModal()
      setManualForm((prev) => ({
        ...prev,
        customerName: '',
        customerPhone: '',
        pets: [{ name: '', type: 'dog', size: 'small' }],
      }))
      await onReload()
    } else {
      toast.error(res.error || 'Error')
    }
  }

  const manualRoom = roomTypes.find((r) => r.id === (manualForm.serviceId || preselectedRoomId || roomTypes[0]?.id))
  const manualMaxPets = clampMaxPets(manualRoom?.max_pets || 1)
  const manualEffectivePetCount = Math.min(Math.max(1, manualForm.pets.length), manualMaxPets)
  const manualNights = calcNights(manualForm.checkInDate, manualForm.checkOutDate)
  const manualNightly = resolveBoardingNightlyPrice(
    manualRoom?.price || 0,
    manualRoom?.pet_count_prices,
    manualEffectivePetCount
  )
  const manualTotal = manualNightly * manualNights

  return (
    <div className="ps-stack">
      {/* 4-Column Compact Boarding Telemetry Bar */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 border-r border-stone-900/8 dark:border-stone-100/8 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'กำลังเข้าพักวันนี้' : 'Staying Today'}
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                {todayStaying.length}
              </span>
              <span className="text-xs text-stone-400">{lang === 'th' ? 'ตัว' : 'pets'}</span>
            </div>
          </div>
          <span className="text-xs font-mono text-stone-500 dark:text-stone-400">{todayStr.slice(5)}</span>
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-stone-900/8 dark:border-stone-100/8 flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'เช็คอิน / เช็คเอาท์วันนี้' : 'Check-in / Out Today'}
            </div>
            <div className="flex items-baseline gap-2 mt-0.5 font-heading tabular-nums">
              <span className="text-2xl font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{todayCheckIns}</span>
              <span className="text-stone-300 dark:text-stone-600">/</span>
              <span className="text-2xl font-semibold text-[#C2410C] dark:text-[#FB923C]">{todayCheckOuts}</span>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
          <div>
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'ยอดมัดจำเข้าพักวันนี้' : 'Deposits Today'}
            </div>
            <div className="text-2xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100 mt-0.5">
              ฿{todayDeposits.toLocaleString()}
            </div>
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums sm:text-right">
            <div>{lang === 'th' ? 'ยอดรวม' : 'Total'}</div>
            <div className="font-medium text-stone-700 dark:text-stone-200">฿{todayTotalValue.toLocaleString()}</div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'ห้องว่างวันนี้' : 'Rooms Available'}
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-semibold font-heading tabular-nums text-teal-700 dark:text-teal-400">
                {todayAvailableRooms}
              </span>
              <span className="text-xs text-stone-400 font-mono">/ {totalRooms}</span>
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-1">
            <span className="text-xs font-mono font-medium tabular-nums text-stone-600 dark:text-stone-300">
              {occupancyPct}%
            </span>
            <div className="h-1.5 w-20 rounded-full bg-stone-900/8 dark:bg-stone-100/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-[width] duration-300"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* TAB 1: BOARDING OCCUPANCY & CALENDAR */}
      {activeTab === 'bookings' && (
        <div className="flex flex-col xl:flex-row ps-grid-gap items-start">
          {/* Left: Room Occupancy Cards */}
          <div className="flex-1 min-w-0 w-full space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
                  {lang === 'th' ? `สถานะห้องพักวันที่ ${selectedDate}` : `Room Occupancy (${selectedDate})`}
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {lang === 'th' ? 'แสดงน้องที่เข้าพักและจำนวนห้องว่างแยกตามประเภท' : 'Pets staying and remaining rooms per room type'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenManualModal()}
                className="h-10 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" strokeWidth={1.75} />
                <span>{lang === 'th' ? 'ลงจองรับฝาก' : 'Add Stay'}</span>
              </button>
            </div>

            {roomTypes.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-10 text-center space-y-3">
                <Home className="w-8 h-8 text-stone-400 mx-auto" strokeWidth={1.5} />
                <div className="text-sm font-medium text-stone-700 dark:text-stone-300">
                  {lang === 'th' ? 'ยังไม่มีประเภทห้องรับฝาก' : 'No room types yet'}
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  {lang === 'th' ? 'ไปที่เมนู "ประเภทห้องพัก" เพื่อเพิ่มห้องและจำนวนห้อง' : 'Go to Room Types to create your first boarding room'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {roomTypes.map((room) => {
                  const total = Math.max(1, room.room_count || 1)
                  const stayingHere = activeBookings.filter(
                    (b) => b.service_id === room.id && bookingOccupiesDay(b, selectedDate)
                  )
                  const blockedHere = blockedSlots.filter(
                    (sl) => sl.service_id === room.id && slotOccupiesDay(sl, selectedDate)
                  ).length
                  const available = Math.max(0, total - stayingHere.length - blockedHere)

                  return (
                    <div
                      key={room.id}
                      className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Home className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" strokeWidth={1.75} />
                            <h3 className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100 truncate">
                              {room.title}
                            </h3>
                          </div>
                          <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 font-mono tabular-nums">
                            ฿{Number(room.price || 0).toLocaleString()} / {lang === 'th' ? 'คืน' : 'night'}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums shrink-0 ${
                            available > 0
                              ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60'
                              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60'
                          }`}
                        >
                          {lang === 'th' ? `ว่าง ${available} / ${total} ห้อง` : `${available}/${total} free`}
                        </span>
                      </div>

                      {blockedHere > 0 && (
                        <div className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{lang === 'th' ? `ปิดปรับปรุง ${blockedHere} ห้อง` : `${blockedHere} blocked`}</span>
                        </div>
                      )}

                      <div className="space-y-2">
                        {stayingHere.length === 0 ? (
                          <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] px-3.5 py-3 text-xs text-stone-500 dark:text-stone-400 text-center">
                            {lang === 'th' ? 'ยังไม่มีน้องเข้าพักในวันที่เลือก' : 'No pets staying on this date'}
                          </div>
                        ) : (
                          stayingHere.map((b) => {
                            const bPets = getBookingPets(b)
                            const petLabel =
                              bPets.length > 0
                                ? bPets
                                    .map((p, idx) =>
                                      `${p.name ? `น้อง${p.name}` : `#${idx + 1}`}${petTypeLabel(p.type, lang) ? ` · ${petTypeLabel(p.type, lang)}` : ''}${petSizeLabel(p.size, lang) ? ` (${petSizeLabel(p.size, lang)})` : ''}`
                                    )
                                    .join(', ')
                                : b.customer_name
                            return (
                              <div
                                key={b.id}
                                className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/6 dark:border-stone-100/6 px-3.5 py-2.5 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                                    {petLabel}
                                    {bPets.length > 1 && (
                                      <span className="ml-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
                                        {bPets.length} ตัว
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-stone-500 dark:text-stone-400 font-mono truncate">
                                    {b.check_in_date?.slice(0, 10) || b.start_time.slice(0, 10)} → {b.check_out_date?.slice(0, 10) || b.end_time.slice(0, 10)}
                                  </div>
                                </div>
                                <span
                                  className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                                    b.status === 'confirmed'
                                      ? 'bg-teal-100/80 dark:bg-teal-900/50 text-teal-800 dark:text-teal-300'
                                      : b.status === 'completed'
                                        ? 'bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {b.status === 'confirmed'
                                    ? lang === 'th' ? 'ยืนยันแล้ว' : 'Confirmed'
                                    : b.status === 'completed'
                                      ? lang === 'th' ? 'รับกลับแล้ว' : 'Checked out'
                                      : lang === 'th' ? 'รอสลิป' : 'Pending'}
                                </span>
                              </div>
                            )
                          })
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onOpenManualModal(room.id)}
                        className="w-full h-9 rounded-xl border border-stone-900/12 dark:border-stone-100/12 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] text-xs font-medium text-stone-700 dark:text-stone-200 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{lang === 'th' ? 'ลงจองห้องนี้' : 'Book This Room'}</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right: Monthly Calendar + Boarding Bookings List */}
          <div className="w-full xl:w-[400px] 2xl:w-[430px] shrink-0 space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100">
                  {calendarMonthLabel}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeCalendarMonth(subMonths(calendarMonth, 1))}
                    className="w-8 h-8 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDate(todayStr)
                      onChangeCalendarMonth(startOfMonth(new Date()))
                    }}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 cursor-pointer"
                  >
                    {lang === 'th' ? 'วันนี้' : 'Today'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeCalendarMonth(addMonths(calendarMonth, 1))}
                    className="w-8 h-8 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-stone-400">
                {weekdayLabels.map((wd) => (
                  <div key={wd} className="py-1">{wd}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {calendarDays.map((day) => {
                  const dayStr = format(day, 'yyyy-MM-dd')
                  const isSelected = dayStr === selectedDate
                  const isCurrentMonth = isSameMonth(day, calendarMonth)
                  const hasStay = activeBookings.some((b) => bookingOccupiesDay(b, dayStr))
                  return (
                    <button
                      key={dayStr}
                      type="button"
                      onClick={() => onSelectDate(dayStr)}
                      className={`h-9 rounded-lg text-xs tabular-nums flex flex-col items-center justify-center relative cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#C2410C] text-white font-semibold'
                          : isCurrentMonth
                            ? 'text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                            : 'text-stone-300 dark:text-stone-600'
                      }`}
                    >
                      <span>{format(day, 'd')}</span>
                      {hasStay && (
                        <span
                          className={`w-1 h-1 rounded-full absolute bottom-1 ${
                            isSelected ? 'bg-white' : 'bg-[#0F766E] dark:bg-[#2DD4BF]'
                          }`}
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100">
                  {lang === 'th' ? `รายการเข้าพัก ${selectedDate}` : `Stays on ${selectedDate}`}
                </h3>
                <span className="text-xs font-mono text-stone-400">{selectedDayBookings.length}</span>
              </div>

              <Tabs<'all' | BookingStatus>
                size="sm"
                ariaLabel="Filter boarding bookings"
                value={statusFilter}
                onChange={(v) => setStatusFilter(v)}
                items={[
                  { id: 'all', label: lang === 'th' ? 'ทั้งหมด' : 'All' },
                  { id: 'confirmed', label: lang === 'th' ? 'ยืนยัน' : 'Confirmed' },
                  { id: 'pending_payment', label: lang === 'th' ? 'รอสลิป' : 'Pending' },
                  { id: 'completed', label: lang === 'th' ? 'รับกลับ' : 'Done' },
                ]}
              />

              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-0.5">
                {selectedDayBookings.length === 0 ? (
                  <div className="py-8 text-center text-xs text-stone-400">
                    <CalendarIcon className="w-6 h-6 mx-auto mb-1.5 opacity-50" strokeWidth={1.5} />
                    {lang === 'th' ? 'ไม่มีรายการเข้าพักในวันนี้' : 'No boarding stays on this date'}
                  </div>
                ) : (
                  selectedDayBookings.map((b) => {
                    const cIn = b.check_in_date?.slice(0, 10) || b.start_time.slice(0, 10)
                    const cOut = b.check_out_date?.slice(0, 10) || b.end_time.slice(0, 10)
                    const stayLabel = cIn === cOut ? 'Daycare' : `${b.nights || calcNights(cIn, cOut)} คืน`
                    const bPets = getBookingPets(b)
                    const petNamesLine = bPets
                      .map((p, idx) => (p.name ? `น้อง${p.name}` : `#${idx + 1}`))
                      .join(', ')
                    return (
                      <div
                        key={b.id}
                        className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {b.customer_name}
                              {bPets.length > 0 && (
                                <span className="ml-1 font-medium text-stone-600 dark:text-stone-300">
                                  · {bPets.length} ตัว ({petNamesLine})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-stone-500 dark:text-stone-400">
                              {b.services?.title || b.service?.title || 'ห้องพัก'} · {stayLabel}
                            </div>
                            <div className="text-[11px] font-mono text-stone-500 dark:text-stone-400 mt-0.5">
                              {cIn} → {cOut}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-xs font-semibold font-mono text-stone-900 dark:text-stone-100">
                              ฿{Number(b.total_price || 0).toLocaleString()}
                            </div>
                            <div className="text-[11px] text-teal-700 dark:text-teal-400 font-mono">
                              มัดจำ ฿{Number(b.deposit_amount || 0).toLocaleString()}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-900/8 dark:border-stone-100/8">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {b.slip_url && (
                              <button
                                type="button"
                                onClick={() => onPreviewSlip(b.slip_url!)}
                                className="h-7 px-2 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/10 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <ImageIcon className="w-3 h-3" />
                                สลิป
                              </button>
                            )}
                            <span className="text-[11px] text-stone-500 truncate">
                              {bPets.length > 0
                                ? bPets
                                    .map((p) => `${petTypeLabel(p.type, lang)}${petSizeLabel(p.size, lang) ? `(${petSizeLabel(p.size, lang)})` : ''}`)
                                    .join(', ')
                                : `${petTypeLabel(b.pet_type, lang)} ${petSizeLabel(b.pet_size, lang)}`}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            {b.status === 'pending_payment' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(b.id, 'confirmed')}
                                className="h-7 px-2 rounded-lg bg-[#0F766E] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                ยืนยัน
                              </button>
                            )}
                            {b.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(b.id, 'completed')}
                                className="h-7 px-2 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                                รับกลับแล้ว
                              </button>
                            )}
                            {b.status !== 'cancelled' && b.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(b.id, 'cancelled')}
                                className="h-7 px-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                                ยกเลิก
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BLOCK ROOM DATES */}
      {activeTab === 'block-slots' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleAddBlock}
            className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-6 space-y-4"
          >
            <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
              {lang === 'th' ? 'ปิดปรับปรุงห้องพัก (บล็อก 1 ห้อง)' : 'Block Room for Maintenance'}
            </h2>
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                {lang === 'th' ? 'ประเภทห้องพัก' : 'Room Type'}
              </label>
              <CustomDropdown
                size="md"
                value={blockRoomId || roomTypes[0]?.id || ''}
                onChange={(val) => setBlockRoomId(val)}
                className="w-full"
                options={roomTypes.map((r) => ({
                  value: r.id,
                  label: r.title,
                  sublabel: `${r.room_count || 1} ห้อง`,
                }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                  {lang === 'th' ? 'ตั้งแต่วันที่' : 'Start Date'}
                </label>
                <FormattedDateInput value={blockStartDate} onChange={setBlockStartDate} />
              </div>
              <div>
                <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                  {lang === 'th' ? 'ถึงวันที่' : 'End Date'}
                </label>
                <FormattedDateInput value={blockEndDate} onChange={setBlockEndDate} />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300 block mb-1.5">
                {lang === 'th' ? 'เหตุผล' : 'Reason'}
              </label>
              <input
                type="text"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder={lang === 'th' ? 'เช่น ซ่อมแอร์, ทำความสะอาดใหญ่' : 'e.g. Deep cleaning'}
                className={INPUT_BASE}
              />
            </div>
            <button
              type="submit"
              disabled={savingBlock}
              className="w-full h-11 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              {savingBlock ? '...' : lang === 'th' ? 'ยืนยันปิดห้อง 1 ห้อง' : 'Block 1 Room'}
            </button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-6 space-y-3">
            <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
              {lang === 'th' ? 'รายการห้องที่ปิดปรับปรุง' : 'Blocked Room Periods'}
            </h2>
            {blockedSlots.length === 0 ? (
              <div className="py-10 text-center text-xs text-stone-400">
                {lang === 'th' ? 'ยังไม่มีรายการปิดปรับปรุงห้อง' : 'No blocked rooms'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {blockedSlots.map((sl) => {
                  const room = roomTypes.find((r) => r.id === sl.service_id)
                  return (
                    <div
                      key={sl.id}
                      className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {room?.title || 'ห้องพัก'} · {sl.reason || 'ปิดปรับปรุง'}
                        </div>
                        <div className="text-[11px] font-mono text-stone-500 mt-0.5">
                          {sl.start_time.slice(0, 10)} → {sl.end_time.slice(0, 10)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteBlock(sl.id)}
                        className="w-8 h-8 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ROOM TYPES CRUD */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
                {lang === 'th' ? 'ประเภทห้องรับฝาก' : 'Boarding Room Types'}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {lang === 'th' ? 'กำหนดจำนวนห้อง ราคาต่อคืน และค่ามัดจำของแต่ละประเภท' : 'Manage room count, nightly rate, and deposit'}
              </p>
            </div>
            <button
              type="button"
              onClick={openNewRoomModal}
              className="h-10 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'th' ? 'เพิ่มประเภทห้อง' : 'Add Room Type'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {roomTypes.map((room) => {
              const rMax = clampMaxPets(room.max_pets || 1)
              const tierList = Array.from({ length: rMax }, (_, i) => i + 1)
              return (
                <div
                  key={room.id}
                  className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100">
                        {room.title}
                      </h3>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/10 text-stone-700 dark:text-stone-300">
                          {room.room_count || 1} ห้อง
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/60 text-teal-700 dark:text-teal-300">
                          สูงสุด {rMax} ตัว
                        </span>
                      </div>
                    </div>
                    {room.description && (
                      <p className="text-xs text-stone-500 dark:text-stone-400">{room.description}</p>
                    )}
                    <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
                      <span className="font-semibold text-[#C2410C] dark:text-[#FB923C]">
                        ฿{Number(room.price || 0).toLocaleString()} / คืน
                      </span>
                      <span className="text-stone-400">
                        มัดจำ ฿{Number(room.deposit_amount ?? merchant.default_deposit ?? 0).toLocaleString()}
                      </span>
                    </div>
                    {rMax > 1 && (
                      <div className="pt-1 flex flex-wrap gap-1.5">
                        {tierList.map((cnt) => {
                          const p = resolveBoardingNightlyPrice(room.price || 0, room.pet_count_prices, cnt)
                          return (
                            <span
                              key={cnt}
                              className="px-2 py-0.5 rounded-md bg-[#FAF7F2] dark:bg-[#161412] text-[11px] font-mono text-stone-600 dark:text-stone-300 border border-stone-900/8 dark:border-stone-100/8"
                            >
                              {cnt} ตัว ฿{Number(p).toLocaleString()}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-stone-900/8 dark:border-stone-100/8">
                    <button
                      type="button"
                      onClick={() => openEditRoomModal(room)}
                      className="flex-1 h-9 rounded-xl border border-stone-900/12 dark:border-stone-100/12 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#FAF7F2] dark:hover:bg-[#161412]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      แก้ไข
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(room.id)}
                      className="h-9 px-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-medium inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Room Type Modal */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveRoom}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-heading">
                {editingRoom ? 'แก้ไขประเภทห้อง' : 'เพิ่มประเภทห้องพัก'}
              </h3>
              <button type="button" onClick={() => setRoomModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">ชื่อประเภทห้อง</label>
              <input
                type="text"
                required
                value={roomForm.title}
                onChange={(e) => setRoomForm({ ...roomForm, title: e.target.value })}
                placeholder="เช่น VIP Cat Condo"
                className={INPUT_BASE}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">รายละเอียด (ไม่บังคับ)</label>
              <input
                type="text"
                value={roomForm.description}
                onChange={(e) => setRoomForm({ ...roomForm, description: e.target.value })}
                placeholder="เช่น ห้องแอร์แยก กล้องวงจรปิด 24 ชม."
                className={INPUT_BASE}
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">จำนวนห้อง</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={roomForm.room_count}
                  onChange={(e) => setRoomForm({ ...roomForm, room_count: e.target.value.replace(/\D/g, '') })}
                  className={INPUT_BASE}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">รับสูงสุด (ตัว)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={roomForm.max_pets}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '')
                    const clamped = digits === '' ? '' : String(clampMaxPets(Number(digits)))
                    setRoomForm({ ...roomForm, max_pets: clamped })
                  }}
                  className={INPUT_BASE}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">ราคา/คืน (1 ตัว)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={roomForm.price}
                  onChange={(e) => setRoomForm({ ...roomForm, price: e.target.value.replace(/\D/g, '') })}
                  className={INPUT_BASE}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">มัดจำ</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={roomForm.deposit_amount}
                  onChange={(e) => setRoomForm({ ...roomForm, deposit_amount: e.target.value.replace(/\D/g, '') })}
                  className={INPUT_BASE}
                />
              </div>
            </div>
            {clampMaxPets(Number(roomForm.max_pets) || 1) > 1 && (
              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 p-3.5 space-y-2">
                <div className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  ราคาต่อคืนตามจำนวนน้อง (เว้นว่างจะใช้ราคา 1 ตัว)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {Array.from(
                    { length: clampMaxPets(Number(roomForm.max_pets) || 1) - 1 },
                    (_, idx) => idx + 2
                  ).map((cnt) => (
                    <div key={cnt}>
                      <label className="text-[11px] text-stone-500 block mb-1">{cnt} ตัว (บาท/คืน)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder={roomForm.price || '0'}
                        value={roomForm.pet_count_prices[String(cnt)] || ''}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '')
                          setRoomForm((prev) => ({
                            ...prev,
                            pet_count_prices: { ...prev.pet_count_prices, [String(cnt)]: val },
                          }))
                        }}
                        className="w-full h-9 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 px-3 text-xs font-mono tabular-nums focus:border-[#C2410C] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-stone-900/12 text-xs font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingRoom}
                className="h-10 px-4 rounded-xl bg-[#C2410C] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {savingRoom ? '...' : 'บันทึก'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Boarding Booking Modal */}
      {manualModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitManual}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold font-heading">
                {lang === 'th' ? 'ลงจองรับฝากสัตว์เลี้ยง' : 'Add Boarding Stay'}
              </h3>
              <button type="button" onClick={onCloseManualModal} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1">ประเภทห้องพัก</label>
              <CustomDropdown
                size="md"
                value={manualForm.serviceId || preselectedRoomId || roomTypes[0]?.id || ''}
                onChange={(val) => {
                  const r = roomTypes.find((x) => x.id === val)
                  const rMax = clampMaxPets(r?.max_pets || 1)
                  setManualForm((prev) => {
                    if (prev.pets.length > rMax) {
                      toast.info(`ห้องนี้รับได้สูงสุด ${rMax} ตัว ปรับจำนวนน้องเหลือ ${rMax} ตัวแล้ว`)
                    }
                    return {
                      ...prev,
                      serviceId: val,
                      depositAmount: String(r?.deposit_amount ?? merchant.default_deposit ?? 0),
                      pets: prev.pets.slice(0, rMax),
                    }
                  })
                }}
                className="w-full"
                options={roomTypes.map((r) => ({
                  value: r.id,
                  label: r.title,
                  sublabel: `฿${Number(r.price || 0).toLocaleString()}/คืน · สูงสุด ${clampMaxPets(r.max_pets || 1)} ตัว · ${r.room_count || 1} ห้อง`,
                }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">วันเช็คอิน</label>
                <FormattedDateInput
                  value={manualForm.checkInDate}
                  onChange={(val) =>
                    setManualForm((prev) => ({
                      ...prev,
                      checkInDate: val,
                      checkOutDate: prev.checkOutDate < val ? val : prev.checkOutDate,
                    }))
                  }
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">วันเช็คเอาท์</label>
                <FormattedDateInput
                  value={manualForm.checkOutDate}
                  onChange={(val) => setManualForm((prev) => ({ ...prev, checkOutDate: val }))}
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] px-3.5 py-2.5 flex items-center justify-between text-xs gap-2">
              <span>
                {manualForm.checkInDate === manualForm.checkOutDate ? 'ฝากรายวัน (Daycare)' : `${manualNights} คืน`} · {manualEffectivePetCount} ตัว
              </span>
              <span className="font-semibold font-mono text-[#C2410C] dark:text-[#FB923C]">
                รวม ฿{manualTotal.toLocaleString()} (฿{manualNightly.toLocaleString()}/คืน)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">ชื่อเจ้าของ</label>
                <input
                  type="text"
                  required
                  value={manualForm.customerName}
                  onChange={(e) => setManualForm({ ...manualForm, customerName: e.target.value })}
                  className={INPUT_BASE}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">เบอร์โทร</label>
                <input
                  type="tel"
                  value={manualForm.customerPhone}
                  onChange={(e) => setManualForm({ ...manualForm, customerPhone: e.target.value })}
                  className={INPUT_BASE}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  รายชื่อน้อง ({manualForm.pets.length}/{manualMaxPets})
                </span>
                <button
                  type="button"
                  disabled={manualForm.pets.length >= manualMaxPets}
                  onClick={() =>
                    setManualForm((prev) =>
                      prev.pets.length >= manualMaxPets
                        ? prev
                        : { ...prev, pets: [...prev.pets, { name: '', type: 'dog', size: 'small' }] }
                    )
                  }
                  className="h-8 px-3 rounded-lg bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 hover:border-[#C2410C] text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มน้อง</span>
                </button>
              </div>

              {manualForm.pets.map((pet, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/8 dark:border-stone-100/8 p-3 space-y-2.5"
                >
                  {manualForm.pets.length > 1 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-stone-500">น้องตัวที่ {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setManualForm((prev) => ({
                            ...prev,
                            pets: prev.pets.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        ลบ
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-medium block mb-1">ชื่อน้อง</label>
                      <input
                        type="text"
                        value={pet.name}
                        onChange={(e) =>
                          setManualForm((prev) => ({
                            ...prev,
                            pets: prev.pets.map((item, i) =>
                              i === idx ? { ...item, name: e.target.value } : item
                            ),
                          }))
                        }
                        placeholder="เช่น โมจิ"
                        className={`${INPUT_BASE} bg-white dark:bg-[#1E1B18]`}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium block mb-1">ชนิดสัตว์</label>
                      <CustomDropdown
                        size="md"
                        value={pet.type}
                        onChange={(v) =>
                          setManualForm((prev) => ({
                            ...prev,
                            pets: prev.pets.map((item, i) =>
                              i === idx ? { ...item, type: v as PetType } : item
                            ),
                          }))
                        }
                        className="w-full"
                        options={[
                          { value: 'dog', label: 'สุนัข' },
                          { value: 'cat', label: 'แมว' },
                          { value: 'other', label: 'อื่นๆ' },
                        ]}
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium block mb-1">ขนาด</label>
                      <CustomDropdown
                        size="md"
                        value={pet.size}
                        onChange={(v) =>
                          setManualForm((prev) => ({
                            ...prev,
                            pets: prev.pets.map((item, i) =>
                              i === idx ? { ...item, size: v as PetSize } : item
                            ),
                          }))
                        }
                        className="w-full"
                        options={[
                          { value: 'small', label: 'เล็ก' },
                          { value: 'medium', label: 'กลาง' },
                          { value: 'large', label: 'ใหญ่' },
                        ]}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium block mb-1">มัดจำ (บาท)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={manualForm.depositAmount}
                  onChange={(e) => setManualForm({ ...manualForm, depositAmount: e.target.value.replace(/\D/g, '') })}
                  className={INPUT_BASE}
                />
              </div>
              <div>
                <label className="text-xs font-medium block mb-1">สถานะ</label>
                <CustomDropdown
                  size="md"
                  value={manualForm.status}
                  onChange={(v) => setManualForm({ ...manualForm, status: v as BookingStatus })}
                  className="w-full"
                  options={[
                    { value: 'confirmed', label: 'ยืนยันแล้ว' },
                    { value: 'pending_payment', label: 'รอสลิป' },
                  ]}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseManualModal}
                className="h-10 px-4 rounded-xl border border-stone-900/12 text-xs font-medium cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingManual}
                className="h-10 px-4 rounded-xl bg-[#C2410C] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {savingManual ? '...' : 'บันทึกการจอง'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
