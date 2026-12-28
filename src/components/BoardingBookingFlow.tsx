'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { format, startOfToday } from 'date-fns'
import { Home, AlertCircle, Check, ArrowRight } from 'lucide-react'
import { FormattedDateInput } from '@/components/FormattedDateInput'
import { CustomDropdown } from '@/components/CustomDropdown'
import { TurnstileWidget } from '@/components/TurnstileWidget'
import { createBookingAction, getBoardingAvailabilityAction } from '@/app/actions/booking'
import type { BoardingRoomAvailability, Merchant, PetSize, PetType } from '@/types/database'

const INPUT_BASE =
  'w-full h-11 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:outline-none transition-colors px-3.5'

interface BoardingBookingFlowProps {
  slug: string
  merchant: Merchant
  lang: string
  defaultCustomerName?: string
  defaultCustomerPhone?: string
  defaultCustomerLineId?: string
}

export function BoardingBookingFlow({
  slug,
  merchant,
  lang,
  defaultCustomerName = '',
  defaultCustomerPhone = '',
  defaultCustomerLineId = '',
}: BoardingBookingFlowProps) {
  const router = useRouter()
  const todayStr = format(startOfToday(), 'yyyy-MM-dd')

  const [checkInDate, setCheckInDate] = useState(todayStr)
  const [checkOutDate, setCheckOutDate] = useState(todayStr)
  const [rooms, setRooms] = useState<BoardingRoomAvailability[]>([])
  const [loadingRooms, setLoadingRooms] = useState(true)
  const [selectedRoomId, setSelectedRoomId] = useState<string>('')

  const [customerName, setCustomerName] = useState(defaultCustomerName)
  const [customerPhone, setCustomerPhone] = useState(defaultCustomerPhone)
  const [petName, setPetName] = useState('')
  const [petType, setPetType] = useState<PetType>('dog')
  const [petSize, setPetSize] = useState<PetSize>('small')
  const [customerNotes, setCustomerNotes] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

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
  const isDaycare = checkInDate === checkOutDate
  const depositAmount = selectedRoom
    ? selectedRoom.deposit_amount ?? merchant.default_deposit ?? 0
    : merchant.default_deposit ?? 0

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
        'qflow_customer_info',
        JSON.stringify({ name: customerName.trim(), phone: customerPhone.trim() })
      )
    } catch {}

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
      petName: petName.trim() || undefined,
      petType,
      petSize,
      turnstileToken: turnstileToken || undefined,
    })
    setSubmitting(false)

    if (!res.success || !res.bookingId) {
      setErrorMessage(res.error || (lang === 'th' ? 'ไม่สามารถสร้างการจองได้' : 'Could not create booking'))
      loadAvailability()
      return
    }
    router.push(`/${slug}/booking/${res.bookingId}`)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 p-3.5 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* 1. Date Range Selection */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
            {lang === 'th' ? '1. เลือกวันเช็คอิน – เช็คเอาท์' : '1. Select Check-in & Check-out'}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {lang === 'th'
              ? 'เลือกวันเดียวกันได้สำหรับฝากรายวัน (Daycare) หรือค้างคืนหลายวัน'
              : 'Pick the same day for Daycare or multiple nights for overnight stay'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'วันเช็คอิน' : 'Check-in Date'}
            </label>
            <FormattedDateInput
              value={checkInDate}
              onChange={(val) => {
                setCheckInDate(val)
                if (checkOutDate < val) setCheckOutDate(val)
              }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'วันเช็คเอาท์' : 'Check-out Date'}
            </label>
            <FormattedDateInput
              value={checkOutDate}
              onChange={(val) => setCheckOutDate(val < checkInDate ? checkInDate : val)}
            />
          </div>
        </div>
      </section>

      {/* 2. Room Selection */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
            {lang === 'th' ? '2. เลือกประเภทห้องพัก' : '2. Choose Room Type'}
          </h2>
          {rooms.length > 0 && (
            <span className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              {isDaycare ? 'ฝากรายวัน (Daycare)' : `${rooms[0].nights} คืน`}
            </span>
          )}
        </div>

        {loadingRooms ? (
          <div className="py-8 text-center text-sm text-stone-400">
            {lang === 'th' ? 'กำลังตรวจสอบห้องว่าง...' : 'Checking availability...'}
          </div>
        ) : rooms.length === 0 ? (
          <div className="py-8 text-center text-sm text-stone-500">
            {lang === 'th' ? 'ยังไม่มีห้องรับฝากที่เปิดให้จองในขณะนี้' : 'No boarding rooms available'}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {rooms.map((room) => {
              const isSelected = selectedRoomId === room.service_id
              const isFull = room.available_rooms <= 0
              return (
                <button
                  key={room.service_id}
                  type="button"
                  disabled={isFull}
                  onClick={() => setSelectedRoomId(room.service_id)}
                  className={`text-left p-4 rounded-xl border transition-colors ${
                    isFull
                      ? 'opacity-50 cursor-not-allowed bg-stone-50 dark:bg-stone-900/40 border-stone-200 dark:border-stone-800'
                      : isSelected
                        ? 'bg-[#C2410C]/8 dark:bg-[#FB923C]/10 border-[#C2410C] dark:border-[#FB923C] cursor-pointer'
                        : 'bg-[#FAF7F2]/70 dark:bg-[#161412] border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Home className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0" strokeWidth={1.75} />
                      <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {room.title}
                      </span>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#C2410C] shrink-0" strokeWidth={2.2} />}
                  </div>
                  {room.description && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">{room.description}</p>
                  )}
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        isFull
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                      }`}
                    >
                      {isFull
                        ? lang === 'th' ? 'เต็มแล้ว' : 'Full'
                        : lang === 'th' ? `ว่าง ${room.available_rooms} / ${room.total_rooms} ห้อง` : `${room.available_rooms}/${room.total_rooms} left`}
                    </span>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        ฿{Number(room.total_price).toLocaleString()}
                      </div>
                      <div className="text-[11px] text-stone-400">
                        ฿{Number(room.price).toLocaleString()}/{isDaycare ? 'วัน' : 'คืน'}
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* 3. Owner & Pet Info */}
      <section className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
          {lang === 'th' ? '3. ข้อมูลเจ้าของและน้อง' : '3. Owner & Pet Details'}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'ชื่อผู้จอง / เจ้าของ' : 'Owner Name'} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'th' ? 'เช่น คุณมิ้นท์' : 'Your name'}
              className={INPUT_BASE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'เบอร์โทรศัพท์' : 'Phone Number'} <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              required
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="08x-xxx-xxxx"
              className={INPUT_BASE}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'ชื่อน้อง' : 'Pet Name'}
            </label>
            <input
              type="text"
              value={petName}
              onChange={(e) => setPetName(e.target.value)}
              placeholder={lang === 'th' ? 'เช่น โมจิ' : 'e.g. Mochi'}
              className={INPUT_BASE}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'ชนิดสัตว์' : 'Pet Type'}
            </label>
            <CustomDropdown
              size="md"
              value={petType}
              onChange={(v) => setPetType(v as PetType)}
              className="w-full"
              options={[
                { value: 'dog', label: lang === 'th' ? 'สุนัข' : 'Dog' },
                { value: 'cat', label: lang === 'th' ? 'แมว' : 'Cat' },
                { value: 'other', label: lang === 'th' ? 'อื่นๆ' : 'Other' },
              ]}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
              {lang === 'th' ? 'ขนาดตัว' : 'Pet Size'}
            </label>
            <CustomDropdown
              size="md"
              value={petSize}
              onChange={(v) => setPetSize(v as PetSize)}
              className="w-full"
              options={[
                { value: 'small', label: lang === 'th' ? 'เล็ก (S)' : 'Small (S)' },
                { value: 'medium', label: lang === 'th' ? 'กลาง (M)' : 'Medium (M)' },
                { value: 'large', label: lang === 'th' ? 'ใหญ่ (L)' : 'Large (L)' },
              ]}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
            {lang === 'th' ? 'หมายเหตุเพิ่มเติม (อาหาร / ยา / นิสัยน้อง)' : 'Notes (diet, meds, behavior)'}
          </label>
          <textarea
            rows={2}
            value={customerNotes}
            onChange={(e) => setCustomerNotes(e.target.value)}
            placeholder={lang === 'th' ? 'เช่น แพ้ไก่ ต้องป้อนยาเช้า-เย็น' : 'Any special care instructions'}
            className="w-full rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 text-sm p-3 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] focus:outline-none"
          />
        </div>

        <TurnstileWidget onVerify={setTurnstileToken} />

        {/* Summary & Submit */}
        <div className="pt-3 border-t border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5 text-sm">
            <div className="text-stone-600 dark:text-stone-400">
              {lang === 'th' ? 'ยอดรวมค่าห้อง:' : 'Total:'}{' '}
              <span className="font-semibold font-mono text-stone-900 dark:text-stone-100">
                ฿{Number(selectedRoom?.total_price || 0).toLocaleString()}
              </span>
            </div>
            <div className="text-xs text-[#0F766E] dark:text-[#2DD4BF] font-medium">
              {lang === 'th' ? 'ชำระมัดจำเพื่อยืนยันการจอง:' : 'Deposit due now:'}{' '}
              <span className="font-mono">฿{Number(depositAmount).toLocaleString()}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedRoom || selectedRoom.available_rooms <= 0}
            className="h-11 px-6 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <span>{submitting ? '...' : lang === 'th' ? 'ยืนยันและชำระมัดจำ' : 'Continue to Deposit'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    </form>
  )
}
