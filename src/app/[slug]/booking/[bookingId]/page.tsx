'use client'

import { useEffect, useState, useCallback, use, useRef } from 'react'
import Link from 'next/link'
import { toPng } from 'html-to-image'
import {
  Copy,
  Download,
  UploadCloud,
  AlertCircle,
  Store,
  Check,
  ShieldCheck,
  Clock,
  Hourglass,
  RefreshCw,
  Ticket
} from 'lucide-react'
import { format } from 'date-fns'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { apiFetch, resolveMediaUrl } from '@/lib/api-client'
import { useRealtimeEvents } from '@/hooks/useRealtimeEvents'
import { generatePromptPayQR } from '@/lib/promptpay'
import { verifyAndConfirmBookingAction, expireBookingAction } from '@/app/actions/booking'
import { useLanguage } from '@/context/LanguageContext'
import { NavbarControls } from '@/components/NavbarControls'
import { PawSoonLogo } from '@/components/PawSoonLogo'
import { StageStepper } from '@/components/StageStepper'
import { Badge } from '@/components/Badge'
import { formatBangkokDate, formatBangkokTime, formatBangkokDateTime } from '@/lib/date-utils'
import { getBookingPets, petSizeLabel, petTypeLabel } from '@/lib/boarding'
import type { Booking, Merchant, Service } from '@/types/database'

interface PageProps {
  params: Promise<{ slug: string; bookingId: string }>
}

const formatPetName = (name: string) => {
  const trimmed = name.trim()
  return trimmed.startsWith('น้อง') ? trimmed : `น้อง${trimmed}`
}

export default function BookingDetailPage({ params }: PageProps) {
  const resolvedParams = use(params)
  const { slug, bookingId } = resolvedParams
  const { t, lang } = useLanguage()

  const [booking, setBooking] = useState<Booking | null>(null)
  const [merchant, setMerchant] = useState<Merchant | null>(null)
  const [service, setService] = useState<Service | null>(null)
  const [loading, setLoading] = useState(true)

  // 10-Minute Expiry Countdown Timer state
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const [isExpired, setIsExpired] = useState(false)

  // PromptPay QR state
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [copiedPayId, setCopiedPayId] = useState(false)
  const [copiedBookingId, setCopiedBookingId] = useState(false)

  // Slip upload state
  const [slipFile, setSlipFile] = useState<File | null>(null)
  const [slipPreview, setSlipPreview] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [savingTicket, setSavingTicket] = useState(false)
  const ticketRef = useRef<HTMLDivElement>(null)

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

  async function handleSaveTicketImage() {
    if (!ticketRef.current || savingTicket) return
    try {
      setSavingTicket(true)
      const dataUrl = await toPng(ticketRef.current, {
        cacheBust: true,
        quality: 0.95,
        pixelRatio: 2,
      })
      const link = document.createElement('a')
      link.download = `pawsoon-petpass-${booking?.id.slice(0, 8).toUpperCase() || 'pass'}.png`
      link.href = dataUrl
      link.click()
    } catch (err) {
      console.error('Failed to save ticket image:', err)
    } finally {
      setSavingTicket(false)
    }
  }

  // Load Booking Data
  const loadData = useCallback(async () => {
    const res = await apiFetch<{ success: boolean; booking?: Booking }>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}`
    )

    if (!res.success || !res.booking) {
      setLoading(false)
      return
    }

    const bData = res.booking
    setBooking(bData)
    setMerchant(bData.shops || bData.shop || bData.merchants || null)
    setService(bData.services || bData.service || null)

    const isZeroDeposit = Number(bData.deposit_amount) <= 0
    const createdAt = new Date(bData.created_at).getTime()
    const diff = Math.max(0, Math.floor((createdAt + 10 * 60 * 1000 - Date.now()) / 1000))

    if (!isZeroDeposit && (bData.status === 'cancelled' || (bData.status === 'pending_payment' && diff <= 0))) {
      setIsExpired(true)
      if (bData.status === 'pending_payment') {
        expireBookingAction(bookingId)
        bData.status = 'cancelled'
      }
    }

    // Generate PromptPay QR (Use branch promptpay_id if available, otherwise merchant's)
    const activeShop = bData.shops || bData.shop || bData.merchants
    if (bData.status === 'pending_payment' && !isZeroDeposit && activeShop && diff > 0) {
      try {
        const branchPromptPay = bData.branch?.promptpay_id
        const activePromptPayId = branchPromptPay || activeShop.promptpay_id
        const qrRes = await generatePromptPayQR(
          activePromptPayId,
          Number(bData.deposit_amount)
        )
        setQrDataUrl(qrRes.qrDataUrl)
      } catch (qrErr) {
        console.error('Failed to generate QR', qrErr)
      }
    }

    setLoading(false)
  }, [bookingId])

  useEffect(() => {
    loadData()
  }, [loadData])

  useRealtimeEvents({
    topics: [`booking:${bookingId}`],
    enabled: Boolean(bookingId),
    onEvent: async () => {
      const res = await apiFetch<{ success: boolean; booking?: Booking }>(
        `/api/v1/bookings/${encodeURIComponent(bookingId)}`
      )
      if (!res.success || !res.booking) return
      const prevStatus = booking?.status
      setBooking(res.booking)
      if (res.booking.status === 'confirmed' && prevStatus !== 'confirmed') {
        try {
          const confetti = (await import('canvas-confetti')).default
          confetti({
            particleCount: 80,
            spread: 70,
            origin: { y: 0.6 },
            colors: ['#4F46E5', '#10B981', '#38BDF8', '#F59E0B'],
          })
        } catch {
          // Ignore confetti error
        }
      } else if (res.booking.status === 'cancelled') {
        setIsExpired(true)
      }
    },
  })

  // 10-Minute Live Countdown Interval
  useEffect(() => {
    if (!booking || booking.status !== 'pending_payment' || isExpired) return

    const createdAt = new Date(booking.created_at).getTime()
    const expiresAt = createdAt + 10 * 60 * 1000 // 10 minutes

    function updateTimer() {
      const now = Date.now()
      const remainingSecs = Math.max(0, Math.floor((expiresAt - now) / 1000))
      setSecondsLeft(remainingSecs)

      if (remainingSecs <= 0) {
        setIsExpired(true)
        setBooking((prev) => (prev ? { ...prev, status: 'cancelled' } : null))
        expireBookingAction(bookingId)
      }
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booking?.created_at, booking?.status, isExpired, bookingId])

  // Handle Slip file selection
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      setSlipFile(file)
      setSlipPreview(URL.createObjectURL(file))
      setVerifyError(null)
    }
  }

  // Handle Verify Slip
  async function handleVerifySlip() {
    if (!slipFile) return

    setVerifying(true)
    setVerifyError(null)

    // 1. Client-Side Pre-scan QR Code: Save SlipOK API Credits from non-slip images
    const { detectQrCodeInImage } = await import('@/lib/slip-client-guard')
    const preCheck = await detectQrCodeInImage(slipFile)
    if (!preCheck.hasQr) {
      setVerifying(false)
      setVerifyError(preCheck.error || 'ไม่พบ QR Code ในรูปภาพสลิป กรุณาถ่ายหรือแนบรูปสลิปธนาคารที่มี QR Code ชัดเจน')
      return
    }

    // 2. Submit to Server and Verify with SlipOK
    const formData = new FormData()
    formData.append('slip', slipFile)

    const res = await verifyAndConfirmBookingAction(bookingId, formData)
    setVerifying(false)

    if (!res.success) {
      setVerifyError(res.error || t('errorOccurred'))
      return
    }

    if (res.manualReview) {
      setVerifyError(null)
      setBooking((prev) => (prev ? { ...prev, status: 'pending_payment' } : null))
      toast.success(res.message || 'ส่งสลิปเรียบร้อยแล้ว รอทางร้านตรวจสอบและยืนยันคิว')
      return
    }

    setBooking((prev) => (prev ? { ...prev, status: 'confirmed' } : null))

    // Trigger Confetti Celebration
    try {
      const confetti = (await import('canvas-confetti')).default
      confetti({
        particleCount: 80,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#4F46E5', '#10B981', '#38BDF8', '#F59E0B'],
      })
    } catch {
      // Fallback
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4">
        <div className="w-8 h-8 border-2 border-[#C2410C] dark:border-[#FB923C] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!booking || !merchant || !service) {
    return (
      <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4 text-center">
        <div className="max-w-md bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-8 shadow-xs">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <h1 className="text-xl font-bold font-heading text-stone-900 dark:text-stone-100 mb-1">ไม่พบข้อมูลการจอง</h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-6">
            Booking not found.
          </p>
          <Link
            href={`/${slug}/book`}
            className="h-10 px-5 bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white rounded-xl text-xs font-medium inline-flex items-center justify-center"
          >
            {t('back')}
          </Link>
        </div>
      </div>
    )
  }

  const isZeroDeposit = Number(booking.deposit_amount) <= 0
  const isCompleted = booking.status === 'completed'
  const isConfirmed = booking.status === 'confirmed' || isCompleted || isZeroDeposit
  const isCancelledOrExpired = !isZeroDeposit && (isExpired || booking.status === 'cancelled')
  const startTime = new Date(booking.start_time)
  const endTime = new Date(booking.end_time)
  const isBoarding = booking.booking_type === 'boarding'
  const boardingPets = getBookingPets(booking)
  const stayCheckIn = booking.check_in_date?.slice(0, 10) || ''
  const stayCheckOut = booking.check_out_date?.slice(0, 10) || ''
  const stayDurationText =
    isBoarding && stayCheckIn && stayCheckOut
      ? stayCheckIn === stayCheckOut
        ? lang === 'th' ? 'ฝากรายวัน (Daycare)' : 'Daycare'
        : `${booking.nights || 1} ${lang === 'th' ? 'คืน' : 'night(s)'}`
      : `${service.duration_min} ${t('minutes')}`

  // Timer formatting
  const minutes = secondsLeft !== null ? Math.floor(secondsLeft / 60) : 0
  const seconds = secondsLeft !== null ? secondsLeft % 60 : 0
  const formattedTimer = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  const isUrgent = secondsLeft !== null && secondsLeft <= 180 // <= 3 minutes

  return (
    <div className="h-[100dvh] overflow-hidden ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 flex flex-col font-sans antialiased">
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
          isScrolled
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
            <Link
              href="/"
              className="shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 transition-transform duration-300"
            >
              <PawSoonLogo size={isScrolled ? 'sm' : 'md'} />
            </Link>
            <span className="hidden sm:inline h-4 w-px bg-stone-900/12 dark:bg-stone-100/12 shrink-0" aria-hidden="true" />
            <span className="hidden sm:block text-xs sm:text-sm font-medium text-stone-700 dark:text-stone-300 truncate">
              {merchant.name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Badge
              tone={isConfirmed ? 'success' : isCancelledOrExpired ? 'danger' : 'warning'}
              dot
            >
              {isCompleted
                ? (lang === 'th' ? 'เสร็จสิ้นแล้ว' : 'Completed')
                : isConfirmed
                  ? t('confirmedBooking')
                  : isCancelledOrExpired
                    ? 'หลุดจอง / ยกเลิก'
                    : t('pendingPayment')}
            </Badge>
            <NavbarControls />
          </div>
        </div>
      </header>

      {/* 2. Content Body Area */}
      <div className="flex-1 min-h-0 relative flex flex-col justify-end sm:justify-center items-center px-0 pt-16 sm:px-6 sm:pt-20 pb-0 sm:pb-6 w-full overflow-hidden">
        {/* Centered Shop Logo & Info in the Backdrop when sheet is collapsed */}
        <div
          className={`absolute inset-0 pb-36 pointer-events-none flex flex-col items-center justify-center transition-all duration-500 z-0 ${
            isCollapsed ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-90 translate-y-4'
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
            type: 'spring',
            damping: 28,
            stiffness: 280,
          }}
          className="w-full max-w-xl bg-white dark:bg-[#1E1B18] border-t sm:border border-stone-900/10 dark:border-stone-100/10 rounded-t-3xl sm:rounded-2xl shadow-[0_16px_40px_-20px_rgba(28,25,23,0.14)] dark:shadow-none h-full sm:h-auto sm:max-h-full flex flex-col overflow-hidden will-change-transform z-10"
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

          {!isCancelledOrExpired && (
            <div className="shrink-0 px-5 sm:px-7 pt-1 pb-4 border-b border-stone-900/8 dark:border-stone-100/8">
              <StageStepper
                steps={[
                  { num: 1, title: lang === 'th' ? 'จองคิว' : 'Booked' },
                  { num: 2, title: lang === 'th' ? 'ชำระมัดจำ' : 'Deposit' },
                  { num: 3, title: lang === 'th' ? 'รับบัตรคิว' : 'Ticket' },
                ]}
                currentStep={isConfirmed ? 4 : 2}
                lang={lang}
                ariaLabel={lang === 'th' ? 'สถานะการจองคิว' : 'Booking progress'}
                activeLabel={lang === 'th' ? 'กำลังดำเนินการ' : 'In Progress'}
              />
            </div>
          )}

          {/* Inner Scrollable Container */}
          <div className="overflow-y-auto p-5 sm:p-7 space-y-5 flex-1 min-h-0 overscroll-contain">

            <main className="w-full space-y-4">

              {/* 1. SUCCESS CONFIRMED STATE */}
              {isConfirmed ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3 }}
                  className="space-y-5"
                >
                  <div className="text-center">
                    <h2 className="text-lg sm:text-xl font-semibold font-heading text-stone-900 dark:text-stone-100 tracking-tight">
                      {t('bookingSuccessTitle')}
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                      {t('bookingSuccessSubtitle')}
                    </p>
                  </div>

                  {/* High-End Boarding Pass / Queue Ticket */}
                  <div ref={ticketRef} className="shadow-xs select-none">
                    {/* 1. Top Section: Ticket Header & Main Body (No Bottom Border) */}
                    <div className="bg-[#FAF7F2] dark:bg-[#161412] border-t border-x border-stone-900/10 dark:border-stone-100/10 rounded-t-3xl overflow-hidden">
                      {/* Header (Sleek Modern orange-Navy Gradient) */}
                      <div className="bg-linear-to-br from-stone-900 via-orange-950 to-stone-900 text-white p-5 pb-4 border-b border-orange-900/40">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            {merchant.logo_url ? (
                              <img
                                src={resolveMediaUrl(merchant.logo_url) || ''}
                                alt={merchant.name}
                                className="w-6 h-6 rounded-lg object-cover border border-white/20 shadow-xs"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded-lg bg-orange-500/20 border border-orange-400/30 flex items-center justify-center font-bold text-xs text-orange-200">
                                {merchant.name ? merchant.name.charAt(0).toUpperCase() : <Store className="w-3.5 h-3.5 text-orange-300" />}
                              </div>
                            )}
                            <span className="text-[10px] font-black uppercase tracking-widest text-orange-200/90 truncate max-w-[200px]">
                              {merchant.name} PASS
                            </span>
                          </div>

                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-extrabold tracking-wider text-emerald-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                            {isCompleted ? 'COMPLETED' : isConfirmed ? 'CONFIRMED' : 'PENDING'}
                          </div>
                        </div>

                        <div className="flex items-end justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-orange-300/80 uppercase tracking-wider mb-0.5">
                              {merchant.name}
                            </div>
                            <h3 className="text-lg font-black text-white truncate tracking-tight">
                              {service.title}
                            </h3>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[9px] uppercase font-bold text-orange-300/70 tracking-widest">
                              {t('bookingId')}
                            </div>
                            <div className="font-mono text-xs sm:text-sm font-black text-orange-200 tracking-wider">
                              #{booking.id.slice(0, 8).toUpperCase()}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Ticket Body (Clean Boarding Pass Info) */}
                      <div className="p-5 space-y-4">
                        {/* Date & Time Highlight */}
                        <div className="flex items-center justify-between pb-3.5 border-b border-stone-200/80 dark:border-stone-800">
                          <div>
                            <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block">
                              {isBoarding ? (lang === 'th' ? 'เช็คอิน – เช็คเอาท์' : 'Check-in – Out') : t('dateTime')}
                            </span>
                            {isBoarding && stayCheckIn && stayCheckOut ? (
                              <span className="text-sm font-extrabold font-mono text-stone-900 dark:text-white mt-0.5 block">
                                {stayCheckIn} → {stayCheckOut}
                              </span>
                            ) : (
                              <>
                                <span className="text-base font-extrabold text-stone-900 dark:text-white mt-0.5 block">
                                  {formatBangkokDate(startTime)}
                                </span>
                                <span className="text-[11px] text-stone-500 dark:text-stone-400">
                                  {format(startTime, 'EEEE')}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="text-right">
                            <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block">
                              {isBoarding ? (lang === 'th' ? 'ระยะเวลา' : 'Stay') : t('selectTimeSlot')}
                            </span>
                            {isBoarding ? (
                              <>
                                <span className="text-base font-black text-orange-600 dark:text-orange-400 tracking-tight mt-0.5 block">
                                  {stayDurationText}
                                </span>
                                <span className="text-[11px] font-mono text-stone-500 dark:text-stone-400">
                                  ฿{Number(booking.total_price || 0).toLocaleString()}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-lg font-black text-orange-600 dark:text-orange-400 tracking-tight mt-0.5 block">
                                  {formatBangkokTime(startTime)} - {formatBangkokTime(endTime)} น.
                                </span>
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                                  <Clock className="w-3 h-3 text-stone-400" />
                                  {service.duration_min} {t('minutes')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {isBoarding && boardingPets.length > 0 && (
                          <div className="pb-3.5 border-b border-stone-200/80 dark:border-stone-800 space-y-1">
                            <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block">
                              {lang === 'th' ? `น้องที่เข้าพัก (${boardingPets.length} ตัว)` : `Pets (${boardingPets.length})`}
                            </span>
                            <p className="text-xs font-medium text-stone-800 dark:text-stone-200 leading-relaxed">
                              {boardingPets
                                .map(
                                  (p, i) =>
                                    `${p.name ? formatPetName(p.name) : `#${i + 1}`}${petTypeLabel(p.type, lang) ? ` · ${petTypeLabel(p.type, lang)}` : ''}${petSizeLabel(p.size, lang) ? ` (${petSizeLabel(p.size, lang)})` : ''}`
                                )
                                .join(' · ')}
                            </p>
                          </div>
                        )}

                        {/* Clean 2-Column Metadata */}
                        <div className="grid grid-cols-2 gap-y-3.5 gap-x-4 text-xs">
                          <div>
                            <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block mb-0.5">
                              {t('customer')}
                            </span>
                            <span className="font-bold text-stone-900 dark:text-white text-sm block truncate">
                              {booking.customer_name}
                            </span>
                            <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400">
                              {booking.customer_phone}
                            </span>
                          </div>

                          <div>
                            <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block mb-0.5">
                              {t('depositAmount')}
                            </span>
                            <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm block">
                              ฿{Number(booking.deposit_amount).toLocaleString()} {t('baht')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                              {isCompleted ? (lang === 'th' ? 'รับบริการเสร็จสิ้น' : 'Completed') : isConfirmed ? 'ยืนยันเรียบร้อย' : 'รอชำระ'}
                            </span>
                          </div>

                          {booking.staff && (
                            <div>
                              <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block mb-0.5">
                                ช่าง / ผู้ให้บริการ
                              </span>
                              <span className="font-bold text-stone-800 dark:text-stone-200 block truncate">
                                {booking.staff.name}
                              </span>
                            </div>
                          )}

                          {booking.branch && (
                            <div>
                              <span className="text-[10px] font-bold tracking-wider text-stone-400 dark:text-stone-500 uppercase block mb-0.5">
                                สาขา
                              </span>
                              <span className="font-bold text-stone-800 dark:text-stone-200 block truncate">
                                {booking.branch.name}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 2. Middle Section: Truly Inward Curved Cutout Notches with Perforated Tear Line (No Straight Border Line) */}
                    <div className="flex items-center h-6 -my-[1px] relative select-none">
                      {/* Left Notch SVG (Curves border inward with zero vertical straight line) */}
                      <svg width="14" height="24" viewBox="0 0 14 24" fill="none" className="shrink-0 text-stone-900/10 dark:text-stone-100/10">
                        <path d="M0.5 0 A12 12 0 0 1 0.5 24 H14 V0 Z" className="fill-[#FAF7F2] dark:fill-[#161412]" />
                        <path d="M0.5 0 A12 12 0 0 1 0.5 24" stroke="currentColor" strokeWidth="1" fill="none" />
                      </svg>

                      {/* Dashed Tear Line */}
                      <div className="grow h-full bg-[#FAF7F2] dark:bg-[#161412] flex items-center px-1.5">
                        <svg className="w-full h-6 text-stone-900/18 dark:text-stone-100/18" preserveAspectRatio="none">
                          <line
                            x1="0"
                            y1="12"
                            x2="100%"
                            y2="12"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeDasharray="6 6"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>

                      {/* Right Notch SVG (Curves border inward with zero vertical straight line) */}
                      <svg width="14" height="24" viewBox="0 0 14 24" fill="none" className="shrink-0 text-stone-900/10 dark:text-stone-100/10">
                        <path d="M13.5 0 A12 12 0 0 0 13.5 24 H0 V0 Z" className="fill-[#FAF7F2] dark:fill-[#161412]" />
                        <path d="M13.5 0 A12 12 0 0 0 13.5 24" stroke="currentColor" strokeWidth="1" fill="none" />
                      </svg>
                    </div>

                    {/* 3. Bottom Section: Ticket Stub & Barcode (No Top Border) */}
                    <div className="bg-[#FAF7F2] dark:bg-[#161412] border-b border-x border-stone-900/10 dark:border-stone-100/10 rounded-b-3xl overflow-hidden p-4 sm:p-5 pt-3 text-center space-y-2.5">
                      {/* Realistic Slim Barcode */}
                      <div className="flex items-center justify-center gap-[2.5px] h-9 select-none opacity-85 max-w-[240px] mx-auto py-0.5">
                        <div className="w-1.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-2.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-2 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-3 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-2 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-2 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-2.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-0.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1.5 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                        <div className="w-1 h-full bg-stone-900 dark:bg-stone-100 rounded-2xs" />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(booking.id.slice(0, 8).toUpperCase())
                          setCopiedBookingId(true)
                          setTimeout(() => setCopiedBookingId(false), 2000)
                        }}
                        className="inline-flex items-center gap-1.5 font-mono text-xs font-black tracking-widest text-stone-700 dark:text-stone-300 hover:text-orange-600 dark:hover:text-orange-400 transition cursor-pointer px-3 py-1 rounded-full bg-white dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800 shadow-2xs"
                      >
                        <span>#{booking.id.slice(0, 8).toUpperCase()}</span>
                        {copiedBookingId ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3 text-stone-400" />
                        )}
                      </button>

                      <p className="text-[10px] text-stone-400 dark:text-stone-500">
                        กรุณาแสดงตั๋วคิวนี้เมื่อถึงร้านเพื่อเข้ารับบริการ
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1">
                    {/* Save Ticket Image to Device */}
                    <button
                      type="button"
                      onClick={handleSaveTicketImage}
                      disabled={savingTicket}
                      className="w-full h-11 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] disabled:opacity-50 text-white text-xs sm:text-sm font-medium text-center flex items-center justify-center gap-2 transition-colors active:scale-98 cursor-pointer"
                    >
                      {savingTicket ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                          <span>กำลังสร้างรูปตั๋ว...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4 shrink-0" />
                          <span>บันทึกรูปตั๋วลงเครื่อง</span>
                        </>
                      )}
                    </button>

                    <Link
                      href={`/${slug}/book`}
                      className="w-full h-11 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-medium flex items-center justify-center transition-colors border border-stone-900/12 dark:border-stone-100/12"
                    >
                      {t('bookMoreBtn')}
                    </Link>
                  </div>
                </motion.div>
              ) : isCancelledOrExpired ? (
                /* 2. EXPIRED / CANCELLED STATE */
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-5 text-center pt-2"
                >
                  <div className="w-14 h-14 bg-rose-50 dark:bg-rose-950/60 text-rose-500 rounded-full flex items-center justify-center mx-auto shadow-2xs">
                    <Hourglass className="w-8 h-8" />
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="text-lg sm:text-xl font-semibold font-heading text-stone-900 dark:text-stone-100 tracking-tight">
                      {t('bookingExpiredTitle')}
                    </h2>
                    <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto leading-relaxed">
                      {t('bookingExpiredDesc')}
                    </p>
                  </div>

                  <div className="rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-[#FAF7F2]/60 dark:bg-[#161412]/70 divide-y divide-stone-900/8 dark:divide-stone-100/8 overflow-hidden text-xs text-left">
                    <div className="px-3.5 py-2.5 flex justify-between gap-3">
                      <span className="text-stone-500 dark:text-stone-400">{t('service')}</span>
                      <span className="font-semibold text-stone-900 dark:text-stone-100 text-right">{service.title}</span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between gap-3">
                      <span className="text-stone-500 dark:text-stone-400">{t('dateTime')}</span>
                      <span className="font-mono font-medium text-stone-800 dark:text-stone-200 tabular-nums text-right">
                        {formatBangkokDateTime(startTime)} น.
                      </span>
                    </div>
                    <div className="px-3.5 py-2.5 flex justify-between gap-3">
                      <span className="text-stone-500 dark:text-stone-400">{t('customer')}</span>
                      <span className="font-medium text-stone-900 dark:text-stone-100 text-right">{booking.customer_name}</span>
                    </div>
                  </div>

                  <Link
                    href={`/${slug}/book`}
                    className="w-full h-11 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white text-xs sm:text-sm font-medium flex items-center justify-center gap-2 transition-colors active:scale-98"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>{t('bookAgainBtn')}</span>
                  </Link>
                </motion.div>
              ) : (
                /* 3. PENDING PAYMENT & SLIP UPLOAD WITH 10-MIN COUNTDOWN */
                <div className="space-y-4">
                  {/* 10-MINUTE COUNTDOWN URGENCY BANNER */}
                  <div className={`p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${isUrgent
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200'
                    : 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                    }`}>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isUrgent
                        ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400'
                        : 'bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400'
                        }`}>
                        <Clock className="w-4 h-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{t('payWithin10Min')}</p>
                        <p className="text-[11px] opacity-80 mt-0.5 leading-snug">{t('expiredWarning')}</p>
                      </div>
                    </div>

                    <div className={`px-3 py-1.5 rounded-lg font-mono text-sm font-semibold tabular-nums tracking-wider shrink-0 border ${isUrgent
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-white dark:bg-[#1E1B18] text-[#C2410C] dark:text-[#FB923C] border-amber-200 dark:border-amber-800/80'
                      }`}>
                      {formattedTimer}
                    </div>
                  </div>

                  {/* Ticket Reservation Slip */}
                  <div className="select-none">
                    {/* Top Section */}
                    <div className="bg-[#FAF7F2] dark:bg-[#161412] border-t border-x border-stone-900/10 dark:border-stone-100/10 rounded-t-xl p-4 pb-3">
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                          <Ticket className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                          <span>{t('bookingSummary')}</span>
                        </span>
                        <span className="font-mono text-xs text-stone-400 dark:text-stone-500 tabular-nums">
                          #{booking.id.slice(0, 8).toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between items-baseline text-xs">
                        <span className="font-semibold text-stone-900 dark:text-stone-100 text-sm">{service.title}</span>
                        <span className="text-stone-500 dark:text-stone-400 font-mono tabular-nums">{stayDurationText}</span>
                      </div>
                    </div>

                    {/* Seamless Inward Curved Cutout Notches & Perforated Line */}
                    <div className="flex items-center h-6 -my-[1px] relative">
                      <svg
                        width="14"
                        height="24"
                        viewBox="0 0 14 24"
                        fill="none"
                        className="shrink-0 text-stone-900/10 dark:text-stone-100/10"
                      >
                        <path d="M0.5 0 A12 12 0 0 1 0.5 24 H14 V0 Z" className="fill-[#FAF7F2] dark:fill-[#161412]" />
                        <path d="M0.5 0 A12 12 0 0 1 0.5 24" stroke="currentColor" strokeWidth="1" fill="none" />
                      </svg>
                      <div className="grow h-full bg-[#FAF7F2] dark:bg-[#161412] flex items-center px-1.5">
                        <svg className="w-full h-6 text-stone-900/18 dark:text-stone-100/18" preserveAspectRatio="none">
                          <line
                            x1="0"
                            y1="12"
                            x2="100%"
                            y2="12"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeDasharray="6 6"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>
                      <svg
                        width="14"
                        height="24"
                        viewBox="0 0 14 24"
                        fill="none"
                        className="shrink-0 text-stone-900/10 dark:text-stone-100/10"
                      >
                        <path d="M13.5 0 A12 12 0 0 0 13.5 24 H0 V0 Z" className="fill-[#FAF7F2] dark:fill-[#161412]" />
                        <path d="M13.5 0 A12 12 0 0 0 13.5 24" stroke="currentColor" strokeWidth="1" fill="none" />
                      </svg>
                    </div>

                    {/* Bottom Section */}
                    <div className="bg-[#FAF7F2] dark:bg-[#161412] border-b border-x border-stone-900/10 dark:border-stone-100/10 rounded-b-xl p-4 pt-3 space-y-2 text-xs">
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-500 dark:text-stone-400 shrink-0">
                          {isBoarding ? (lang === 'th' ? 'เข้าพัก:' : 'Stay:') : `${t('dateTime')}:`}
                        </span>
                        <span className="font-mono font-medium text-[#C2410C] dark:text-[#FB923C] tabular-nums text-right">
                          {isBoarding && stayCheckIn && stayCheckOut
                            ? `${stayCheckIn} → ${stayCheckOut}`
                            : `${formatBangkokDate(startTime)} (${formatBangkokTime(startTime)} - ${formatBangkokTime(endTime)} น.)`}
                        </span>
                      </div>
                      {isBoarding && boardingPets.length > 0 && (
                        <div className="flex justify-between gap-3">
                          <span className="text-stone-500 dark:text-stone-400 shrink-0">
                            {lang === 'th' ? `น้อง (${boardingPets.length} ตัว):` : `Pets (${boardingPets.length}):`}
                          </span>
                          <span className="text-stone-800 dark:text-stone-200 font-medium text-right">
                            {boardingPets
                              .map((p, i) => `${p.name ? formatPetName(p.name) : `#${i + 1}`}${petTypeLabel(p.type, lang) ? ` (${petTypeLabel(p.type, lang)})` : ''}`)
                              .join(', ')}
                          </span>
                        </div>
                      )}
                      {isBoarding && (
                        <div className="flex justify-between gap-3">
                          <span className="text-stone-500 dark:text-stone-400 shrink-0">
                            {lang === 'th' ? 'ยอดรวมค่าห้อง:' : 'Room Total:'}
                          </span>
                          <span className="font-mono font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                            ฿{Number(booking.total_price || 0).toLocaleString()} {t('baht')}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between gap-3">
                        <span className="text-stone-500 dark:text-stone-400">{t('customer')}:</span>
                        <span className="text-stone-800 dark:text-stone-200 font-medium text-right">
                          {booking.customer_name} ({booking.customer_phone})
                        </span>
                      </div>
                      {booking.staff && (
                        <div className="flex justify-between gap-3">
                          <span className="text-stone-500 dark:text-stone-400">ช่าง / ผู้ให้บริการ:</span>
                          <span className="text-stone-800 dark:text-stone-200 font-medium text-right">{booking.staff.name}</span>
                        </div>
                      )}
                      {booking.branch && (
                        <div className="flex justify-between gap-3">
                          <span className="text-stone-500 dark:text-stone-400">สาขา:</span>
                          <span className="text-stone-800 dark:text-stone-200 font-medium text-right">{booking.branch.name}</span>
                        </div>
                      )}
                      <div className="border-t border-stone-900/10 dark:border-stone-100/10 pt-2.5 flex justify-between text-sm font-semibold">
                        <span className="text-[#0F766E] dark:text-[#2DD4BF]">{t('depositToPay')}:</span>
                        <span className="font-mono text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
                          ฿{Number(booking.deposit_amount).toLocaleString()} {t('baht')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* PromptPay QR Code Section */}
                  <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                        <span>{t('scanPromptPay')}</span>
                      </span>
                      {qrDataUrl && (
                        <a
                          href={qrDataUrl}
                          download={`promptpay-deposit-${booking.id.slice(0, 6)}.png`}
                          className="inline-flex items-center gap-1 text-xs text-[#C2410C] dark:text-[#FB923C] hover:underline font-medium shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                          <span>{t('saveQrImage')}</span>
                        </a>
                      )}
                    </div>

                    <div className="rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18] divide-y divide-stone-900/8 dark:divide-stone-100/8 overflow-hidden">
                      <div className="p-5 flex flex-col items-center justify-center">
                        {qrDataUrl ? (
                          <div className="p-3 bg-white border border-stone-900/8 rounded-xl">
                            <img
                              src={qrDataUrl}
                              alt="PromptPay QR Code"
                              className="w-48 h-48 mx-auto"
                            />
                          </div>
                        ) : (
                          <div className="w-48 h-48 bg-[#FAF7F2] dark:bg-[#161412] rounded-xl flex items-center justify-center">
                            <span className="text-xs text-stone-500">{t('loading')}</span>
                          </div>
                        )}
                        <div className="text-xs font-medium text-stone-600 dark:text-stone-400 mt-3 tabular-nums">
                          {t('depositPrice')}:{' '}
                          <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                            ฿{Number(booking.deposit_amount).toLocaleString()}
                          </span>
                        </div>
                      </div>

                      {(() => {
                        const activePromptPayId = booking.branch?.promptpay_id || merchant.promptpay_id
                        const activePromptPayName = booking.branch?.promptpay_name || merchant.promptpay_name || merchant.name
                        return (
                          <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                {t('promptpayNumber')} · {activePromptPayName}
                              </div>
                              <div className="font-mono font-semibold text-stone-900 dark:text-stone-100 text-sm tabular-nums mt-0.5">
                                {activePromptPayId}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (activePromptPayId) {
                                  navigator.clipboard.writeText(activePromptPayId)
                                  setCopiedPayId(true)
                                  setTimeout(() => setCopiedPayId(false), 2000)
                                }
                              }}
                              className="h-8 px-3 bg-[#FAF7F2] dark:bg-[#161412] hover:bg-stone-100 dark:hover:bg-[#26221E] text-stone-700 dark:text-stone-300 rounded-lg border border-stone-900/12 dark:border-stone-100/12 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                            >
                              {copiedPayId ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" strokeWidth={2} />
                                  <span>{t('copied')}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5 text-stone-500" strokeWidth={1.5} />
                                  <span>{t('copy')}</span>
                                </>
                              )}
                            </button>
                          </div>
                        )
                      })()}
                    </div>
                  </div>

                  {/* Slip Upload & SlipOK Verification Section */}
                  <div className="bg-[#FAF7F2]/60 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 rounded-xl p-4 space-y-3">
                    <div>
                      <span className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                        <UploadCloud className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                        <span>{t('attachSlipTitle')}</span>
                      </span>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                        {t('attachSlipSubtitle')}
                      </p>
                    </div>

                    {verifyError && (
                      <div className="p-3 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-xl text-xs text-rose-600 dark:text-rose-400 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                        <span>{verifyError}</span>
                      </div>
                    )}

                    {/* Upload Input Zone */}
                    <label className="border border-dashed border-stone-900/20 dark:border-stone-100/20 hover:border-[#C2410C] dark:hover:border-[#FB923C] rounded-xl p-5 flex flex-col items-center justify-center cursor-pointer bg-white dark:bg-[#1E1B18] transition-colors relative overflow-hidden">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />

                      {slipPreview ? (
                        <div className="space-y-2 text-center">
                          <img
                            src={slipPreview}
                            alt="Slip Preview"
                            className="max-h-44 rounded-lg mx-auto border border-stone-900/10 dark:border-stone-100/10"
                          />
                          <span className="text-xs text-[#C2410C] dark:text-[#FB923C] font-medium block">
                            {t('changeSlipImage')}
                          </span>
                        </div>
                      ) : (
                        <div className="text-center space-y-2">
                          <div className="w-9 h-9 bg-[#C2410C]/10 dark:bg-[#FB923C]/15 text-[#C2410C] dark:text-[#FB923C] rounded-full flex items-center justify-center mx-auto">
                            <UploadCloud className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                          <div className="text-xs font-medium text-stone-800 dark:text-stone-200">
                            {t('chooseSlipImage')}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400">
                            {t('supportedFiles')}
                          </div>
                        </div>
                      )}
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={!slipFile || verifying}
                    onClick={handleVerifySlip}
                    className="w-full h-11 rounded-xl bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#0D9488] dark:hover:bg-[#0F766E] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {verifying ? (
                      <span className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        {t('verifyingSlip')}
                      </span>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                        <span>{t('verifySlipBtn')}</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </main>

            {/* Powered by PawSoon & Legal Links Footer */}
            <div className="flex flex-col items-center justify-center gap-1.5 mt-2 text-center text-[11px] text-stone-400 dark:text-stone-500">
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
