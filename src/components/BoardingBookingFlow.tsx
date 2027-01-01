'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { differenceInCalendarDays, format, parseISO, startOfToday } from 'date-fns'
import { Home, AlertCircle, ArrowRight, Plus, Trash2, Calendar, User, ClipboardList } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { DateRangeInput } from '@/components/FormattedDateInput'
import { CustomDropdown } from '@/components/CustomDropdown'
import { TurnstileWidget } from '@/components/TurnstileWidget'
import { FloatingInput, FloatingTextarea } from '@/components/FloatingInput'
import { createBookingAction, getBoardingAvailabilityAction } from '@/app/actions/booking'
import { resolveBoardingNightlyPrice } from '@/lib/boarding'
import type { BoardingRoomAvailability, BookingPet, Merchant, PetSize, PetType } from '@/types/database'

interface BoardingBookingFlowProps {
  slug: string
  merchant: Merchant
  lang: string
  step?: 1 | 2 | 3
  onStepChange?: (step: 1 | 2 | 3) => void
  onBackToServices?: () => void
  defaultCustomerName?: string
  defaultCustomerPhone?: string
  defaultCustomerLineId?: string
}

export function BoardingBookingFlow({
  slug,
  merchant,
  lang,
  step: controlledStep,
  onStepChange,
  onBackToServices,
  defaultCustomerName = '',
  defaultCustomerPhone = '',
  defaultCustomerLineId = '',
}: BoardingBookingFlowProps) {
  const router = useRouter()
  const todayStr = format(startOfToday(), 'yyyy-MM-dd')
  const boardingDraftKey = `pawsoon_boarding_draft_v1_${slug}`

  const [internalStep, setInternalStep] = useState<1 | 2 | 3>(1)
  const [draftHydrated, setDraftHydrated] = useState(false)
  const step = controlledStep ?? internalStep
  const setStep = (next: 1 | 2 | 3) => {
    setErrorMessage(null)
    if (onStepChange) onStepChange(next)
    else setInternalStep(next)
  }

  const [checkInDate, setCheckInDate] = useState(todayStr)
  const [checkOutDate, setCheckOutDate] = useState(todayStr)
  const [rooms, setRooms] = useState<BoardingRoomAvailability[]>([])
  const [loadingRooms, setLoadingRooms] = useState(true)
  const [selectedRoomId, setSelectedRoomId] = useState<string>('')

  const [customerName, setCustomerName] = useState(defaultCustomerName)
  const [customerPhone, setCustomerPhone] = useState(defaultCustomerPhone)
  const [pets, setPets] = useState<BookingPet[]>([{ name: '', type: 'dog', size: 'small' }])
  const [customerNotes, setCustomerNotes] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Hydrate boarding draft from localStorage once per shop
  useEffect(() => {
    try {
      const raw = localStorage.getItem(boardingDraftKey)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          checkInDate?: string
          checkOutDate?: string
          selectedRoomId?: string
          pets?: BookingPet[]
          customerNotes?: string
          customerName?: string
          customerPhone?: string
        }
        if (typeof parsed.checkInDate === 'string' && parsed.checkInDate >= todayStr) {
          setCheckInDate(parsed.checkInDate)
          if (typeof parsed.checkOutDate === 'string' && parsed.checkOutDate >= parsed.checkInDate) {
            setCheckOutDate(parsed.checkOutDate)
          } else {
            setCheckOutDate(parsed.checkInDate)
          }
        }
        if (typeof parsed.selectedRoomId === 'string' && parsed.selectedRoomId) {
          setSelectedRoomId(parsed.selectedRoomId)
        }
        if (Array.isArray(parsed.pets) && parsed.pets.length > 0) {
          setPets(parsed.pets)
        }
        if (typeof parsed.customerNotes === 'string') {
          setCustomerNotes(parsed.customerNotes)
        }
        if (typeof parsed.customerName === 'string' && parsed.customerName) {
          setCustomerName(parsed.customerName)
        }
        if (typeof parsed.customerPhone === 'string' && parsed.customerPhone) {
          setCustomerPhone(parsed.customerPhone)
        }
      }
    } catch {
      // Ignore corrupt draft data
    }
    setDraftHydrated(true)
  }, [boardingDraftKey, todayStr])

  // Persist boarding draft to localStorage
  useEffect(() => {
    if (!draftHydrated) return
    try {
      localStorage.setItem(
        boardingDraftKey,
        JSON.stringify({
          checkInDate,
          checkOutDate,
          selectedRoomId,
          pets,
          customerNotes,
          customerName,
          customerPhone,
        })
      )
    } catch {
      // Ignore storage quota errors
    }
  }, [draftHydrated, boardingDraftKey, checkInDate, checkOutDate, selectedRoomId, pets, customerNotes, customerName, customerPhone])

  const loadAvailability = useCallback(async () => {
    if (!checkInDate || !checkOutDate || checkOutDate < checkInDate) return
    setLoadingRooms(true)
    const res = await getBoardingAvailabilityAction(slug, checkInDate, checkOutDate)
    setLoadingRooms(false)
    if (res.success && res.rooms) {
      setRooms(res.rooms)
      setSelectedRoomId((prev) => {
        const stillValid = res.rooms!.find((r) => r.service_id === prev && r.available_rooms > 0)
        if (stillValid) return prev
        return res.rooms!.find((r) => r.available_rooms > 0)?.service_id || ''
      })
    } else {
      setRooms([])
      setErrorMessage(res.error || null)
    }
  }, [slug, checkInDate, checkOutDate])

  useEffect(() => {
    loadAvailability()
  }, [loadAvailability])

  const selectedRoom = rooms.find((r) => r.service_id === selectedRoomId) || null
  const maxPetsForSelected = Math.max(1, selectedRoom?.max_pets || 1)
  const isDaycare = checkInDate === checkOutDate
  const stayNights = isDaycare
    ? 1
    : Math.max(1, differenceInCalendarDays(parseISO(checkOutDate), parseISO(checkInDate)))
  const effectivePetCount = Math.min(Math.max(1, pets.length), maxPetsForSelected)
  const selectedNightlyPrice = selectedRoom
    ? resolveBoardingNightlyPrice(selectedRoom.price, selectedRoom.pet_count_prices, effectivePetCount)
    : 0
  const selectedTotalPrice = selectedRoom ? selectedNightlyPrice * selectedRoom.nights : 0
  const rawDeposit = selectedRoom
    ? selectedRoom.deposit_amount ?? merchant.default_deposit ?? 0
    : merchant.default_deposit ?? 0
  const depositAmount = selectedTotalPrice > 0 ? Math.min(rawDeposit, selectedTotalPrice) : rawDeposit

  function handleSelectRoom(room: BoardingRoomAvailability) {
    setSelectedRoomId(room.service_id)
    const roomMax = Math.max(1, room.max_pets || 1)
    if (pets.length > roomMax) {
      setPets((prev) => prev.slice(0, roomMax))
      toast.info(
        lang === 'th'
          ? `ห้องนี้รับได้สูงสุด ${roomMax} ตัว ปรับจำนวนน้องเหลือ ${roomMax} ตัวแล้ว`
          : `Room allows up to ${roomMax} pet(s); trimmed list to ${roomMax}`
      )
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    if (!selectedRoom || selectedRoom.available_rooms <= 0) {
      setErrorMessage(lang === 'th' ? 'กรุณาเลือกประเภทห้องที่ยังว่าง' : 'Please select an available room')
      return
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage(lang === 'th' ? 'กรุณากรอกชื่อเจ้าของและเบอร์โทร' : 'Please enter your name and phone')
      return
    }
    setSubmitting(true)
    try {
      localStorage.setItem(
        'pawsoon_customer_info',
        JSON.stringify({ name: customerName.trim(), phone: customerPhone.trim() })
      )
    } catch {}

    const cleanedPets = pets.map((p) => ({
      name: p.name.trim(),
      type: p.type || 'dog',
      size: p.size || 'small',
    }))
    const firstPet = cleanedPets[0]
    const openT = (merchant.open_time || '10:00').slice(0, 5)
    const closeT = (merchant.close_time || '20:00').slice(0, 5)
    const res = await createBookingAction({
      merchantSlug: slug,
      serviceId: selectedRoom.service_id,
      bookingType: 'boarding',
      checkInDate,
      checkOutDate,
      startTime: new Date(`${checkInDate}T${openT}:00+07:00`).toISOString(),
      endTime: new Date(`${checkOutDate}T${closeT}:00+07:00`).toISOString(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerLineId: defaultCustomerLineId || undefined,
      customerNotes: customerNotes.trim() || undefined,
      petName: firstPet?.name || undefined,
      petType: firstPet?.type || 'dog',
      petSize: firstPet?.size || 'small',
      pets: cleanedPets,
      turnstileToken: turnstileToken || undefined,
    })
    setSubmitting(false)

    if (!res.success || !res.bookingId) {
      setErrorMessage(res.error || (lang === 'th' ? 'ไม่สามารถสร้างการจองได้' : 'Could not create booking'))
      loadAvailability()
      return
    }
    try {
      localStorage.removeItem(boardingDraftKey)
      localStorage.removeItem(`pawsoon_book_draft_v1_${slug}`)
    } catch {}
    router.push(`/${slug}/booking/${res.bookingId}`)
  }

  const isDualService = Boolean(onBackToServices)
  const selectStep: 1 | 2 = isDualService ? 2 : 1
  const detailsStep: 2 | 3 = isDualService ? 3 : 2
  const effectiveStep: 1 | 2 | 3 = isDualService
    ? (step < 2 ? 2 : step)
    : (step >= 2 ? 2 : 1)

  return (
    <div className="space-y-4">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 p-3 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
          <span>{errorMessage}</span>
        </div>
      )}

      <AnimatePresence mode="wait">
        {/* COMBINED DATE RANGE & ROOM SELECTION (Step 2 for dual-service, Step 1 for boarding-only) */}
        {effectiveStep === selectStep && (
          <motion.div
            key="boarding-select"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                  <span>{lang === 'th' ? 'เลือกวันเข้าพัก' : 'Stay Dates'}</span>
                </span>
                <span className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                  {isDaycare
                    ? lang === 'th' ? 'ฝากรายวัน (Daycare)' : 'Daycare'
                    : lang === 'th' ? `${rooms[0]?.nights ?? stayNights} คืน` : `${rooms[0]?.nights ?? stayNights} night(s)`}
                </span>
              </div>
              <div className="pt-1">
                <DateRangeInput
                  surface="tinted"
                  label={lang === 'th' ? 'วันเช็คอิน – วันเช็คเอาท์' : 'Check-in – Check-out'}
                  startValue={checkInDate}
                  endValue={checkOutDate}
                  min={todayStr}
                  onChange={(start, end) => {
                    setCheckInDate(start)
                    setCheckOutDate(end)
                  }}
                />
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                {lang === 'th'
                  ? 'เลือกวันเดียวกันได้สำหรับฝากรายวัน (Daycare) หรือค้างคืนหลายวัน'
                  : 'Pick the same day for Daycare or multiple nights for overnight stay'}
              </p>
            </div>

            <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                  <Home className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                  <span>{lang === 'th' ? 'เลือกประเภทห้องพัก' : 'Choose Room Type'}</span>
                </span>
                {!loadingRooms && (
                  <span className="text-xs font-mono text-stone-400 dark:text-stone-500 tabular-nums">
                    {rooms.length}
                  </span>
                )}
              </div>

              {loadingRooms ? (
                <div className="py-8 text-center text-sm text-stone-400 rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18]">
                  {lang === 'th' ? 'กำลังตรวจสอบห้องว่าง...' : 'Checking availability...'}
                </div>
              ) : rooms.length === 0 ? (
                <div className="py-8 text-center text-sm text-stone-500 rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18]">
                  {lang === 'th' ? 'ยังไม่มีห้องรับฝากที่เปิดให้จองในขณะนี้' : 'No boarding rooms available'}
                </div>
              ) : (
                <div
                  role="radiogroup"
                  aria-label={lang === 'th' ? 'เลือกประเภทห้องพัก' : 'Choose Room Type'}
                  className="rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18] divide-y divide-stone-900/8 dark:divide-stone-100/8 overflow-hidden"
                >
                  {rooms.map((room) => {
                    const isSelected = selectedRoomId === room.service_id
                    const isFull = room.available_rooms <= 0
                    const roomMax = Math.max(1, room.max_pets || 1)
                    const roomPetCount = Math.min(Math.max(1, pets.length), roomMax)
                    const roomNightly = resolveBoardingNightlyPrice(room.price, room.pet_count_prices, roomPetCount)
                    const roomTotal = roomNightly * room.nights
                    return (
                      <button
                        key={room.service_id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isFull}
                        onClick={() => handleSelectRoom(room)}
                        className={`w-full text-left px-4 py-3.5 transition-colors flex items-center gap-3 focus:outline-none focus-visible:outline-none ${
                          isFull
                            ? 'opacity-50 cursor-not-allowed'
                            : isSelected
                              ? 'bg-[#C2410C]/6 dark:bg-[#FB923C]/10 cursor-pointer'
                              : 'hover:bg-[#FAF7F2] dark:hover:bg-[#24201C] cursor-pointer'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'border-[#C2410C] dark:border-[#FB923C] bg-[#C2410C] dark:bg-[#FB923C]'
                              : 'border-stone-900/25 dark:border-stone-100/25 bg-transparent'
                          }`}
                        >
                          {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <Home className="w-4 h-4 text-stone-500 dark:text-stone-400 shrink-0" strokeWidth={1.5} />
                            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                              {room.title}
                            </span>
                          </div>
                          {room.description && (
                            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 line-clamp-2">
                              {room.description}
                            </p>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                            <span>
                              {lang === 'th' ? `รับได้สูงสุด ${roomMax} ตัว / ห้อง` : `Up to ${roomMax} pet(s) / room`}
                            </span>
                            <span className="text-stone-300 dark:text-stone-600">·</span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-medium ${
                                isFull
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-[#0F766E] dark:text-[#2DD4BF]'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />
                              {isFull
                                ? lang === 'th' ? 'เต็มแล้ว' : 'Full'
                                : lang === 'th' ? `ว่าง ${room.available_rooms}/${room.total_rooms} ห้อง` : `${room.available_rooms}/${room.total_rooms} left`}
                            </span>
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                            ฿{Number(roomTotal).toLocaleString()}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            ฿{Number(roomNightly).toLocaleString()}/{isDaycare ? 'วัน' : 'คืน'}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!selectedRoom || selectedRoom.available_rooms <= 0}
              onClick={() => setStep(detailsStep)}
              className="w-full h-11 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span>{lang === 'th' ? 'ถัดไป: กรอกข้อมูลเจ้าของและน้อง' : 'Next: Owner & Pet Details'}</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </motion.div>
        )}

        {/* OWNER & PET INFO (Step 3 for dual-service, Step 2 for boarding-only) */}
        {effectiveStep === detailsStep && (
          <motion.form
            key="boarding-details"
            onSubmit={handleSubmit}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 6 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4"
          >
            {/* Summary Section */}
            {selectedRoom && (
              <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                    <span>{lang === 'th' ? 'สรุปการจอง' : 'Booking Summary'}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setStep(selectStep)}
                    className="text-xs text-[#C2410C] dark:text-[#FB923C] hover:underline font-medium shrink-0 cursor-pointer"
                  >
                    {lang === 'th' ? 'เปลี่ยน' : 'Change'}
                  </button>
                </div>

                <div className="rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18] divide-y divide-stone-900/8 dark:divide-stone-100/8 overflow-hidden">
                  <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">{lang === 'th' ? 'ห้องพัก' : 'Room'}</span>
                    <span className="font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1.5 min-w-0">
                      <Home className="w-3.5 h-3.5 text-stone-400 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{selectedRoom.title}</span>
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">{lang === 'th' ? 'วันเข้าพัก' : 'Dates'}</span>
                    <span className="font-mono font-medium text-stone-900 dark:text-stone-100 tabular-nums text-right">
                      {checkInDate} → {checkOutDate} ({isDaycare ? 'Daycare' : `${selectedRoom.nights} ${lang === 'th' ? 'คืน' : 'n'}`})
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between gap-3 text-xs">
                    <span className="text-stone-500 dark:text-stone-400">
                      {lang === 'th' ? `ยอดรวม (${effectivePetCount} ตัว)` : `Total (${effectivePetCount} pet(s))`}
                    </span>
                    <span className="font-mono font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                      ฿{Number(selectedTotalPrice).toLocaleString()}
                    </span>
                  </div>
                  <div className="px-3.5 py-3 flex justify-between gap-3 text-sm font-semibold bg-[#FAF7F2]/40 dark:bg-[#161412]/40">
                    <span className="text-[#0F766E] dark:text-[#2DD4BF]">
                      {lang === 'th' ? 'ยอดมัดจำที่ต้องชำระ' : 'Deposit Due'}
                    </span>
                    <span className="font-mono text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                      {depositAmount > 0
                        ? `฿${Number(depositAmount).toLocaleString()}`
                        : lang === 'th'
                          ? '฿0 (ไม่มีมัดจำ)'
                          : '฿0 (No deposit)'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Owner Info Section */}
            <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-4">
              <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                <User className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                <span>{lang === 'th' ? 'ข้อมูลเจ้าของ' : 'Owner Details'}</span>
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FloatingInput
                  type="text"
                  required
                  surface="tinted"
                  label={lang === 'th' ? 'ชื่อผู้จอง / เจ้าของ' : 'Owner Name'}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <FloatingInput
                  type="tel"
                  required
                  surface="tinted"
                  label={lang === 'th' ? 'เบอร์โทรศัพท์' : 'Phone Number'}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  inputClassName="font-mono tabular-nums"
                />
              </div>

              <FloatingTextarea
                rows={2}
                surface="tinted"
                label={lang === 'th' ? 'หมายเหตุเพิ่มเติม (อาหาร / ยา / นิสัยน้อง)' : 'Notes (diet, meds, behavior)'}
                value={customerNotes}
                onChange={(e) => setCustomerNotes(e.target.value)}
              />
            </div>

            {/* Pets Section */}
            <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                  <Home className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                  <span>
                    {lang === 'th'
                      ? `รายชื่อน้องที่จะเข้าพัก (${pets.length}/${maxPetsForSelected})`
                      : `Pets (${pets.length}/${maxPetsForSelected})`}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={pets.length >= maxPetsForSelected}
                  onClick={() =>
                    setPets((prev) =>
                      prev.length >= maxPetsForSelected
                        ? prev
                        : [...prev, { name: '', type: 'dog', size: 'small' }]
                    )
                  }
                  className="h-8 px-3 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 hover:border-[#C2410C] text-xs font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{lang === 'th' ? 'เพิ่มน้อง' : 'Add Pet'}</span>
                </button>
              </div>

              {pets.map((pet, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-3.5 space-y-3"
                >
                  {pets.length > 1 && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-stone-600 dark:text-stone-400">
                        {lang === 'th' ? `น้องตัวที่ ${idx + 1}` : `Pet #${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        aria-label={lang === 'th' ? 'ลบน้องตัวนี้' : 'Remove pet'}
                        onClick={() => setPets((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-xs text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>{lang === 'th' ? 'ลบ' : 'Remove'}</span>
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-1">
                    <FloatingInput
                      type="text"
                      label={lang === 'th' ? 'ชื่อน้อง' : 'Pet Name'}
                      value={pet.name}
                      onChange={(e) =>
                        setPets((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                    />
                    <CustomDropdown
                      label={lang === 'th' ? 'ชนิดสัตว์' : 'Pet Type'}
                      value={pet.type}
                      onChange={(v) =>
                        setPets((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, type: v as PetType } : item))
                        )
                      }
                      dropdownWidth="w-full"
                      className="w-full"
                      options={[
                        { value: 'dog', label: lang === 'th' ? 'สุนัข' : 'Dog' },
                        { value: 'cat', label: lang === 'th' ? 'แมว' : 'Cat' },
                        { value: 'other', label: lang === 'th' ? 'อื่นๆ' : 'Other' },
                      ]}
                    />
                    <CustomDropdown
                      label={lang === 'th' ? 'ขนาดตัว' : 'Pet Size'}
                      value={pet.size}
                      onChange={(v) =>
                        setPets((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, size: v as PetSize } : item))
                        )
                      }
                      dropdownWidth="w-full"
                      className="w-full"
                      options={[
                        { value: 'small', label: lang === 'th' ? 'เล็ก (S)' : 'Small (S)' },
                        { value: 'medium', label: lang === 'th' ? 'กลาง (M)' : 'Medium (M)' },
                        { value: 'large', label: lang === 'th' ? 'ใหญ่ (L)' : 'Large (L)' },
                      ]}
                    />
                  </div>
                </div>
              ))}
            </div>

            <TurnstileWidget onVerify={setTurnstileToken} />

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting || !selectedRoom || selectedRoom.available_rooms <= 0}
              className="w-full h-11 px-6 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <span>
                {submitting
                  ? '...'
                  : depositAmount <= 0
                    ? lang === 'th' ? 'ยืนยันการจอง' : 'Confirm Booking'
                    : lang === 'th'
                      ? `ยืนยันและชำระมัดจำ ฿${Number(depositAmount).toLocaleString()}`
                      : `Continue to Deposit ฿${Number(depositAmount).toLocaleString()}`}
              </span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}
