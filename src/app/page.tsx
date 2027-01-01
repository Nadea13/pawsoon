'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  PawPrint,
  ShowerHead,
  Home,
  CalendarCheck,
  QrCode,
  ShieldCheck,
  Clock,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  MessageCircle,
  Building2,
  HeartHandshake,
  Store,
  User,
  LogOut,
  AlertCircle,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useLanguage } from '@/context/LanguageContext'
import { NavbarControls } from '@/components/NavbarControls'
import { listShopsByLineUserIdAction } from '@/app/actions/portal'
import { PawSoonLogo } from '@/components/PawSoonLogo'
import { PricingSection } from '@/components/PricingSection'
import { Tabs } from '@/components/Tabs'
import { toast } from 'sonner'

export default function LandingPage() {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [previewMode, setPreviewMode] = useState<'grooming' | 'boarding'>('grooming')
  const [selectedSlotTime, setSelectedSlotTime] = useState<'10:00' | '13:30' | '15:30'>('13:30')
  const [selectedNights, setSelectedNights] = useState<1 | 2 | 3>(2)
  const [loggingInLine, setLoggingInLine] = useState(false)
  const [hasExistingShop, setHasExistingShop] = useState(false)
  const [userProfile, setUserProfile] = useState<{
    displayName: string
    pictureUrl?: string
    userId: string
  } | null>(null)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const updateScroll = () => {
      setIsScrolled(window.scrollY > 24)
    }
    const raf = window.requestAnimationFrame(updateScroll)
    window.addEventListener('scroll', updateScroll, { passive: true })
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', updateScroll)
    }
  }, [])

  useEffect(() => {
    if (!userMenuOpen) return
    function handleOutside(e: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [userMenuOpen])

  useEffect(() => {
    try {
      const cached = localStorage.getItem('pawsoon_admin_line_profile')
      if (cached) {
        const parsed = JSON.parse(cached)
        if (parsed?.userId) setUserProfile(parsed)
      }
    } catch { }

    async function checkLiff() {
      try {
        const { initLiff } = await import('@/lib/liff')
        const res = await initLiff()
        if (res.success && res.profile?.userId) {
          const prof = {
            displayName: res.profile.displayName,
            pictureUrl: res.profile.pictureUrl,
            userId: res.profile.userId,
          }
          setUserProfile(prof)
          localStorage.setItem('pawsoon_admin_line_profile', JSON.stringify(prof))
        }
      } catch { }
    }
    checkLiff()
  }, [])

  useEffect(() => {
    if (!userProfile?.userId) {
      setHasExistingShop(false)
      return
    }
    let cancelled = false
    listShopsByLineUserIdAction(userProfile.userId)
      .then((res) => {
        if (!cancelled) {
          setHasExistingShop(Boolean(res.success && Array.isArray(res.shops) && res.shops.length > 0))
        }
      })
      .catch(() => {
        if (!cancelled) setHasExistingShop(false)
      })
    return () => {
      cancelled = true
    }
  }, [userProfile?.userId])

  async function handleLineLogin(redirectPath = '/shops') {
    try {
      setLoggingInLine(true)
      const { loginWithLine } = await import('@/lib/liff')
      const redirectUri = typeof window !== 'undefined' ? `${window.location.origin}${redirectPath}` : undefined
      await loginWithLine(redirectUri)
    } catch (err: unknown) {
      setLoggingInLine(false)
      const msg = err instanceof Error ? err.message : String(err)
      toast.error((lang === 'th' ? 'ไม่สามารถเปิดหน้า LINE Login ได้: ' : 'Unable to open LINE Login: ') + msg)
    }
  }

  function handleOpenShopClick() {
    if (userProfile?.userId) {
      router.push('/create-shop')
      return
    }
    handleLineLogin('/create-shop')
  }

  function handleLogout() {
    localStorage.removeItem('pawsoon_admin_line_profile')
    setUserProfile(null)
    setHasExistingShop(false)
    setUserMenuOpen(false)
    toast.success(lang === 'th' ? 'ออกจากระบบเรียบร้อย' : 'Logged out')
  }

  const painPoints = lang === 'th'
    ? [
        {
          icon: MessageCircle,
          problem: 'ตอบแชทซ้ำทั้งวัน แต่คิวอาบน้ำกับห้องฝากเลี้ยงยังจองซ้อนกัน',
          solution: 'ปฏิทินคำนวณเวลาว่างของช่างกรูมมิ่งและห้องพักตามจริง ป้องกันคิวชนกัน',
        },
        {
          icon: AlertCircle,
          problem: 'ลูกค้าจองแล้วไม่พาน้องมาตามนัด เสียรอบเวลาว่างของวันนั้น',
          solution: 'เก็บมัดจำผ่าน PromptPay QR ล่วงหน้า พร้อมคืนรอบว่างอัตโนมัติหากไม่โอนภายใน 10 นาที',
        },
        {
          icon: QrCode,
          problem: 'ต้องเปิดแอปธนาคารเทียบสลิปทีละใบ เสี่ยงสลิปยอดไม่ตรงหรือใช้ซ้ำ',
          solution: 'ระบบตรวจสอบสลิปอัตโนมัติใน 1 วินาที ตรวจยอด บัญชีปลายทาง และเลขอ้างอิงซ้ำอัตโนมัติ',
        },
      ]
    : [
        {
          icon: MessageCircle,
          problem: 'Chat back-and-forth leads to double-booked groomers and suites',
          solution: 'Live slot engine tracks groomer availability and boarding capacity automatically.',
        },
        {
          icon: AlertCircle,
          problem: 'Last-minute no-shows leave open gaps in your grooming schedule',
          solution: 'Exact-amount PromptPay deposits with automatic 10-minute unpaid reservation expiry.',
        },
        {
          icon: QrCode,
          problem: 'Manual bank slip checking slows down reception and misses reused slips',
          solution: 'Instant automatic slip verification validates amount, receiver account, and reference IDs.',
        },
      ]

  const steps = lang === 'th'
    ? [
        {
          num: '01',
          icon: PawPrint,
          title: 'เลือกบริการอาบน้ำหรือห้องพักรับฝาก',
          desc: 'เจ้าของสัตว์เลี้ยงกดลิงก์จาก LINE OA เลือกขนาดน้อง บริการอาบน้ำ-ตัดขน หรือห้องพักโรงแรมแมวและสุนัข',
        },
        {
          num: '02',
          icon: CalendarCheck,
          title: 'เลือกช่างหรือพี่เลี้ยง และรอบเวลาว่าง',
          desc: 'ระบบคำนวณรอบว่างตามจำนวนช่าง เวลาพักทำความสะอาดร้าน และวันหยุดประจำสัปดาห์โดยอัตโนมัติ',
        },
        {
          num: '03',
          icon: ShieldCheck,
          title: 'สแกนจ่ายมัดจำและรับบัตรคิวสัตว์เลี้ยง',
          desc: 'แนบสลิปโอนเงินแล้วระบบตรวจยืนยันทันที พร้อมออกบัตร PawSoon Pet Pass และแจ้งเตือนทางร้าน',
        },
      ]
    : [
        {
          num: '01',
          icon: PawPrint,
          title: 'Select grooming or boarding stay',
          desc: 'Pet parents open your LINE OA link and choose bath, trim, or overnight boarding suites.',
        },
        {
          num: '02',
          icon: CalendarCheck,
          title: 'Choose groomer and open slot',
          desc: 'Availability updates automatically around staff schedules, cleaning breaks, and closed days.',
        },
        {
          num: '03',
          icon: ShieldCheck,
          title: 'Pay deposit and receive Pet Pass',
          desc: 'Upload transfer slip for instant verification and receive a LINE confirmation pass.',
        },
      ]

  const audiences = lang === 'th'
    ? [
        {
          icon: ShowerHead,
          title: 'ร้านอาบน้ำ-ตัดขนสุนัขและแมว',
          desc: 'แยกตารางนัดตามช่างกรูมมิ่งแต่ละคน กำหนดระยะเวลาและค่ามัดจำต่างกันตามขนาดน้อง',
          meta: 'Grooming salon',
        },
        {
          icon: Home,
          title: 'โรงแรมแมวและรับฝากสุนัข',
          desc: 'บันทึกตารางอาหาร นิสัยน้อง และอาการแพ้ไว้ในใบจอง พร้อมล็อกห้องพักด้วยเงินมัดจำ',
          meta: 'Pet hotel',
        },
        {
          icon: HeartHandshake,
          title: 'เพ็ทสปาและรับเลี้ยงรายวัน',
          desc: 'จัดการรอบสปาโอโซน ว่ายน้ำ และ Daycare โดยไม่ต้องคอยตอบแชทถามรอบว่างทีละคน',
          meta: 'Spa & daycare',
        },
        {
          icon: Building2,
          title: 'ร้านเพ็ทแคร์หลายสาขา',
          desc: 'รวมทุกสาขาไว้ในหน้าจัดการเดียว แยกเลขบัญชีพร้อมเพย์และทีมช่างรายสาขาได้อิสระ',
          meta: 'Multi-branch',
        },
      ]
    : [
        {
          icon: ShowerHead,
          title: 'Dog and cat grooming salons',
          desc: 'Manage individual groomer schedules with breed and coat-specific service durations.',
          meta: 'Grooming salon',
        },
        {
          icon: Home,
          title: 'Cat hotels and dog boarding',
          desc: 'Capture feeding notes, temperament, and allergies while locking rooms with verified deposits.',
          meta: 'Pet hotel',
        },
        {
          icon: HeartHandshake,
          title: 'Pet spa and daycare',
          desc: 'Schedule ozone baths, hydrotherapy, and daycare passes without manual chat coordination.',
          meta: 'Spa & daycare',
        },
        {
          icon: Building2,
          title: 'Multi-branch pet care chains',
          desc: 'Operate multiple locations from one workspace with per-branch PromptPay accounts.',
          meta: 'Multi-branch',
        },
      ]

  const faqs = lang === 'th'
    ? [
        {
          q: 'เงินมัดจำอาบน้ำหรือค่าฝากเลี้ยงโอนเข้าบัญชีใคร',
          a: 'โอนเข้าบัญชีพร้อมเพย์ของร้านค้าโดยตรง 100% PawSoon ไม่หักค่าคอมมิชชันจากยอดจองและไม่พักเงินไว้ที่ตัวกลาง',
        },
        {
          q: 'รองรับทั้งงานอาบน้ำ-ตัดขนและรับฝากเลี้ยงหลายสาขาไหม',
          a: 'รองรับครบทั้งสองรูปแบบ สามารถเพิ่มบริการอาบน้ำและห้องพักรับฝาก แยกสาขา แยกช่างกรูมมิ่งหรือพี่เลี้ยง และแยกบัญชีพร้อมเพย์รายสาขาได้',
        },
        {
          q: 'เจ้าของสัตว์เลี้ยงต้องติดตั้งแอปเพิ่มหรือไม่',
          a: 'ไม่ต้องติดตั้งแอปเพิ่มเติม ลูกค้าจองผ่านลิงก์เว็บหรือเปิดใน LINE OA ของร้านได้ทันที พร้อมกรอกข้อมูลสายพันธุ์และคำขอพิเศษในใบจอง',
        },
        {
          q: 'ใช้เวลาตั้งค่าร้านนานแค่ไหน',
          a: 'ตั้งค่าได้ภายใน 1 นาที เพียงกรอกชื่อร้าน หมายเลขพร้อมเพย์ และบริการเริ่มต้น ก็ได้ลิงก์พร้อมรับคิวทันที',
        },
      ]
    : [
        {
          q: 'Where do customer deposit payments go',
          a: 'Directly to your shop PromptPay account with zero booking commission.',
        },
        {
          q: 'Does it support both grooming and boarding across branches',
          a: 'Yes. Configure grooming services, boarding rooms, staff capacity, and per-branch PromptPay accounts.',
        },
        {
          q: 'Do pet parents need to download an app',
          a: 'No app required. Customers book directly from your web link or inside LINE OA.',
        },
        {
          q: 'How long does shop setup take',
          a: 'Under a minute. Add your shop name, PromptPay ID, and initial service to publish your booking page.',
        },
      ]

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 font-sans antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-orange-700 focus:text-white focus:text-sm focus:font-medium"
      >
        {lang === 'th' ? 'ข้ามไปยังเนื้อหาหลัก' : 'Skip to main content'}
      </a>

      {/* Quiet Header (transparent & expanded before scroll, compact glass after scroll) */}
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
          <Link
            href="/"
            className="inline-flex items-center shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded-lg transition-transform duration-300"
          >
            <PawSoonLogo size={isScrolled ? 'md' : 'lg'} />
          </Link>

          <nav
            className={`hidden lg:flex items-center text-sm font-medium transition-all duration-300 ${
              isScrolled
                ? 'gap-6 text-stone-600 dark:text-stone-300'
                : 'gap-7 text-stone-800 dark:text-stone-200'
            }`}
          >
            <a href="#features" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors duration-150">
              {lang === 'th' ? 'จุดเด่น' : 'Features'}
            </a>
            <a href="#how-it-works" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors duration-150">
              {lang === 'th' ? 'ขั้นตอนการจอง' : 'How it works'}
            </a>
            <a href="#audiences" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors duration-150">
              {lang === 'th' ? 'เหมาะกับร้านไหน' : 'For pet shops'}
            </a>
            <a href="#pricing" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors duration-150">
              {lang === 'th' ? 'แพ็กเกจ' : 'Pricing'}
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <NavbarControls />

            {userProfile ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="h-10 px-3 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 flex items-center gap-2 text-sm font-medium cursor-pointer hover:border-stone-900/20 dark:hover:border-stone-100/20 transition-colors duration-150"
                >
                  {userProfile.pictureUrl ? (
                    <img src={userProfile.pictureUrl} alt={userProfile.displayName} className="w-5 h-5 rounded-full object-cover" />
                  ) : (
                    <User className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                  )}
                  <span className="hidden sm:inline max-w-[100px] truncate">{userProfile.displayName}</span>
                </button>
                {userMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-xl shadow-lg p-1.5 z-50"
                  >
                    <Link
                      href="/shops"
                      role="menuitem"
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium hover:bg-stone-900/5 dark:hover:bg-stone-100/5 text-stone-700 dark:text-stone-200 transition-colors"
                    >
                      <Store className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                      <span>{lang === 'th' ? 'ร้านค้าของฉัน' : 'My pet shops'}</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium hover:bg-stone-900/5 dark:hover:bg-stone-100/5 text-rose-700 dark:text-rose-400 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.5} />
                      <span>{lang === 'th' ? 'ออกจากระบบ' : 'Log out'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleLineLogin('/shops')}
                disabled={loggingInLine}
                className="h-10 px-2.5 text-sm font-medium text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 transition-colors duration-150 cursor-pointer disabled:opacity-50"
              >
                {lang === 'th' ? 'เข้าสู่ระบบร้านค้า' : 'Sign in'}
              </button>
            )}

            {!(userProfile && hasExistingShop) && (
              <button
                type="button"
                onClick={handleOpenShopClick}
                disabled={loggingInLine}
                className="h-10 px-4 rounded-lg bg-orange-700 hover:bg-orange-800 dark:bg-orange-600 dark:hover:bg-orange-500 text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 cursor-pointer disabled:opacity-50"
              >
                <span>{t('start')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Scene + Product Hero (full-viewport & sticky; lower content slides over it) */}
        <section className="sticky top-0 z-0 min-h-[100svh] flex flex-col overflow-hidden border-b border-stone-900/10 dark:border-stone-100/10">
          {/* Editorial Scene Background */}
          <div className="absolute inset-0 pointer-events-none select-none">
            <img
              src="/images/pawsoon-hero.jpg"
              alt={lang === 'th' ? 'บรรยากาศร้านอาบน้ำและรับฝากสัตว์เลี้ยง PawSoon' : 'Warm sunlit boutique pet grooming and boarding studio'}
              fetchPriority="high"
              className="w-full h-full object-cover object-[75%_40%] sm:object-right opacity-95 dark:opacity-35"
            />
            {/* Calm space mask so left typography always sits on unobstructed ground */}
            <div className="absolute inset-0 bg-[#FAF7F2]/88 sm:bg-transparent dark:bg-[#161412]/88 sm:dark:bg-transparent" />
            <div
              className="
                absolute inset-0
                bg-[linear-gradient(90deg,#FAF7F2_0%,rgba(250,247,242,0.92)_38%,rgba(250,247,242,0.28)_68%,rgba(250,247,242,0.08)_100%)]
                dark:bg-[linear-gradient(90deg,#161412_0%,rgba(22,20,18,0.94)_45%,rgba(22,20,18,0.68)_78%,rgba(22,20,18,0.52)_100%)]
              "
            />
            <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#FAF7F2]/80 via-[#FAF7F2]/30 to-transparent dark:from-[#161412]/80 dark:via-[#161412]/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#FAF7F2] dark:from-[#161412] to-transparent" />
          </div>

          <div className="relative ps-container w-full flex-1 flex flex-col justify-between pt-24 sm:pt-28 lg:pt-32 pb-0">
            <div className="max-w-3xl space-y-5 my-auto py-6 sm:py-8">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-[-0.02em] text-stone-900 dark:text-stone-100 leading-[1.2] font-heading [text-wrap:normal]">
                <span className="block sm:whitespace-nowrap">{t('heroTitle1')}</span>
                <span className="block text-orange-700 dark:text-orange-400 mt-1.5">
                  {t('heroTitle2')}
                </span>
              </h1>

              <p className="text-base sm:text-[1.0625rem] text-stone-700 dark:text-stone-300 leading-[1.7] max-w-xl">
                {t('heroDesc')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleOpenShopClick}
                  disabled={loggingInLine}
                  className="h-11 px-6 rounded-lg bg-orange-700 hover:bg-orange-800 dark:bg-orange-600 dark:hover:bg-orange-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 cursor-pointer disabled:opacity-50"
                >
                  <span>{t('openShopNow')}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Product Preview Rising From the Bottom Edge (single elevation) */}
            <div className="max-w-3xl bg-white dark:bg-[#1E1B18] rounded-t-2xl ps-card shadow-[0_20px_44px_-18px_rgba(28,25,23,0.14)] dark:shadow-[0_20px_44px_-18px_rgba(0,0,0,0.5)] space-y-5">
              {/* Preview Header + Signature Live Availability Dot */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-900/10 dark:border-stone-100/10">
                <div className="flex items-center gap-3">
                  <PawSoonLogo variant="monogram" size="md" />
                  <div>
                    <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading">
                      Paws &amp; Bubbles Pet Hotel
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-2">
                      <span className="inline-block w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" aria-hidden="true" />
                      <span className="tabular-nums">
                        {lang === 'th' ? 'เปิดรับคิวอาบน้ำและห้องพักวันนี้ 10:00 - 20:00' : 'Open today 10:00 - 20:00'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Toggle Grooming vs Boarding */}
                <Tabs<'grooming' | 'boarding'>
                  ariaLabel={lang === 'th' ? 'เลือกประเภทบริการตัวอย่าง' : 'Preview service mode'}
                  size="md"
                  value={previewMode}
                  onChange={(mode) => setPreviewMode(mode)}
                  className="self-start sm:self-auto"
                  items={[
                    {
                      id: 'grooming',
                      label: lang === 'th' ? 'อาบน้ำ - ตัดขน' : 'Grooming',
                      icon: <ShowerHead className="w-4 h-4" strokeWidth={1.5} />,
                    },
                    {
                      id: 'boarding',
                      label: lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Boarding',
                      icon: <Home className="w-4 h-4" strokeWidth={1.5} />,
                    },
                  ]}
                />
              </div>

              {/* Preview Body */}
              <AnimatePresence mode="wait">
                {previewMode === 'grooming' ? (
                  <motion.div
                    key="grooming"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
                  >
                    <div className="md:col-span-7 p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-medium text-stone-900 dark:text-stone-100">
                          {lang === 'th' ? 'อาบน้ำ + ตัดขนสุนัขพันธุ์เล็ก (<10 กก.)' : 'Small dog bath & full groom (<10kg)'}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-2 tabular-nums">
                          <Clock className="w-4 h-4" strokeWidth={1.5} />
                          <span>{lang === 'th' ? '60 นาที • ช่างมิ้นท์' : '60 mins • Groomer Mint'}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-base font-semibold text-stone-900 dark:text-stone-100">฿650</div>
                        <div className="text-xs text-stone-500 dark:text-stone-400">{lang === 'th' ? 'มัดจำ ฿200' : 'Deposit ฿200'}</div>
                      </div>
                    </div>

                    <div className="md:col-span-5 grid grid-cols-3 gap-2">
                      {(['10:00', '13:30', '15:30'] as const).map((time) => {
                        const active = selectedSlotTime === time
                        return (
                          <button
                            key={time}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSelectedSlotTime(time)}
                            className={`h-11 rounded-lg border text-xs font-medium tabular-nums transition-colors duration-150 cursor-pointer ${
                              active
                                ? 'bg-orange-700 dark:bg-orange-600 text-white border-orange-700 dark:border-orange-600'
                                : 'bg-[#FAF7F2] dark:bg-[#161412] border-stone-900/10 dark:border-stone-100/10 text-stone-700 dark:text-stone-300 hover:border-stone-900/25'
                            }`}
                          >
                            {time}
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="boarding"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center"
                  >
                    <div className="md:col-span-7 p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-sm font-medium text-stone-900 dark:text-stone-100">
                          {lang === 'th' ? 'ห้อง VIP Cat Condo (แอร์ 24 ชม.)' : 'VIP Cat Condo (24h AC)'}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-2 tabular-nums">
                          <Home className="w-4 h-4" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'เช็กอิน 10:00 • น้องโมจิ (2 มื้อ/วัน)' : 'Check-in 10:00 • Mochi (2 meals/day)'}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-base font-semibold text-stone-900 dark:text-stone-100">
                          ฿{(selectedNights * 590).toLocaleString()}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400">
                          {lang === 'th' ? `มัดจำ ฿${(selectedNights * 300).toLocaleString()}` : `Deposit ฿${(selectedNights * 300).toLocaleString()}`}
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-5 grid grid-cols-3 gap-2">
                      {([1, 2, 3] as const).map((nights) => {
                        const active = selectedNights === nights
                        return (
                          <button
                            key={nights}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSelectedNights(nights)}
                            className={`h-11 rounded-lg border text-xs font-medium tabular-nums transition-colors duration-150 cursor-pointer ${
                              active
                                ? 'bg-orange-700 dark:bg-orange-600 text-white border-orange-700 dark:border-orange-600'
                                : 'bg-[#FAF7F2] dark:bg-[#161412] border-stone-900/10 dark:border-stone-100/10 text-stone-700 dark:text-stone-300 hover:border-stone-900/25'
                            }`}
                          >
                            {lang === 'th' ? `${nights} คืน` : `${nights} ${nights === 1 ? 'night' : 'nights'}`}
                          </button>
                        )
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Status Footer inside Product Preview */}
              <div className="pt-3 border-t border-stone-900/10 dark:border-stone-100/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 font-medium tabular-nums">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span>
                    {previewMode === 'grooming'
                      ? lang === 'th'
                        ? `รอบ ${selectedSlotTime} ว่าง • ระบบตรวจสลิปมัดจำและออกบัตรนัดหมายผ่าน LINE อัตโนมัติ`
                        : `${selectedSlotTime} slot open • Automatic deposit verification and LINE Pet Pass`
                      : lang === 'th'
                        ? `ห้องว่าง ${selectedNights} คืน • ระบบตรวจสลิปมัดจำและออกบัตรนัดหมายผ่าน LINE อัตโนมัติ`
                        : `Available for ${selectedNights} ${selectedNights === 1 ? 'night' : 'nights'} • Automatic deposit verification`}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  <Link href="/demo/dashboard" className="text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 font-medium transition-colors">
                    {lang === 'th' ? 'ดูหลังร้านตัวอย่าง' : 'Admin demo'}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Curtain Content Wrapper (slides up over sticky Hero) */}
        <div className="relative z-10 bg-[#FAF7F2] dark:bg-[#161412] shadow-[0_-16px_40px_-16px_rgba(28,25,23,0.16)] dark:shadow-[0_-16px_40px_-16px_rgba(0,0,0,0.6)]">

        {/* Quiet Facts Strip (derived from real system properties) */}
        <section className="border-b border-stone-900/10 dark:border-stone-100/10 bg-white dark:bg-[#1E1B18]">
          <div className="ps-container py-6 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-0 sm:divide-x divide-stone-900/10 dark:divide-stone-100/10">
            <div className="flex items-baseline justify-between sm:justify-start sm:gap-4 sm:pr-6">
              <span className="text-2xl font-semibold text-stone-900 dark:text-stone-100 tabular-nums font-heading">0%</span>
              <span className="text-sm text-stone-600 dark:text-stone-400 leading-snug">
                {lang === 'th' ? 'ค่าคอมมิชชันจากยอดโอนมัดจำของร้าน' : 'Commission on shop deposits'}
              </span>
            </div>
            <div className="flex items-baseline justify-between sm:justify-start sm:gap-4 sm:px-6">
              <span className="text-2xl font-semibold text-stone-900 dark:text-stone-100 tabular-nums font-heading">
                {lang === 'th' ? '10 นาที' : '10 min'}
              </span>
              <span className="text-sm text-stone-600 dark:text-stone-400 leading-snug">
                {lang === 'th' ? 'เวลาถือคิวรอโอนมัดจำก่อนคืนรอบว่าง' : 'Reservation hold before auto-release'}
              </span>
            </div>
            <div className="flex items-baseline justify-between sm:justify-start sm:gap-4 sm:pl-6">
              <span className="text-2xl font-semibold text-stone-900 dark:text-stone-100 tabular-nums font-heading">24/7</span>
              <span className="text-sm text-stone-600 dark:text-stone-400 leading-snug">
                {lang === 'th' ? 'รับจองผ่าน LINE OA และเว็บได้ตลอดเวลา' : 'Self-booking via LINE OA and web'}
              </span>
            </div>
          </div>
        </section>

        {/* Pain Points -> Solutions (Editorial Split List instead of 3 uniform boxes) */}
        <section id="features" className="ps-section ps-container scroll-mt-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-4 space-y-3">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.015em] text-stone-900 dark:text-stone-100 font-heading leading-[1.25]">
                {lang === 'th' ? 'แก้ปัญหาหน้างานของร้านอาบน้ำและโรงแรมสัตว์เลี้ยง' : 'Built for daily pet shop operations'}
              </h2>
              <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
                {lang === 'th'
                  ? 'ลดงานตอบแชทซ้ำและเช็กสลิปด้วยมือ เพื่อให้ทีมงานโฟกัสกับการดูแลน้องได้อย่างเต็มที่'
                  : 'Less time reconciling chats and bank slips, more time caring for pets.'}
              </p>
            </div>

            <div className="lg:col-span-8 divide-y divide-stone-900/10 dark:divide-stone-100/10 border-y border-stone-900/10 dark:border-stone-100/10">
              {painPoints.map((item, i) => {
                const Icon = item.icon
                return (
                  <div key={i} className="py-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    <div className="md:col-span-6 flex items-start gap-3">
                      <span className="w-5 h-5 flex items-center justify-center shrink-0 mt-0.5 text-stone-500 dark:text-stone-400">
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      </span>
                      <h3 className="text-base font-medium text-stone-900 dark:text-stone-100 font-heading leading-[1.35]">
                        {item.problem}
                      </h3>
                    </div>
                    <p className="md:col-span-6 text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-300 leading-[1.65] pl-8 md:pl-0">
                      {item.solution}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* 3-Step Journey */}
        <section id="how-it-works" className="ps-section ps-pet-bg-section bg-[#F4EFE6] dark:bg-[#1E1B18] border-y border-stone-900/10 dark:border-stone-100/10">
          <div className="ps-container space-y-10">
            <div className="max-w-xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.015em] text-stone-900 dark:text-stone-100 font-heading leading-[1.25]">
                {lang === 'th' ? 'เจ้าของสัตว์เลี้ยงจองจบใน 3 ขั้นตอน' : 'Three steps from chat link to confirmed booking'}
              </h2>
              <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
                {lang === 'th' ? 'ใช้งานง่ายทั้งบนมือถือผ่าน LINE OA และเบราว์เซอร์ทั่วไป' : 'Works inside LINE LIFF and mobile web browsers'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 ps-grid-gap">
              {steps.map((s) => {
                const Icon = s.icon
                return (
                  <div key={s.num} className="bg-white dark:bg-[#161412] rounded-2xl ps-card shadow-[0_6px_24px_-12px_rgba(28,25,23,0.08)] dark:shadow-none dark:ring-1 dark:ring-stone-100/10 space-y-4">
                    <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
                      <span className="font-mono text-xs tabular-nums">{s.num}</span>
                      <Icon className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <h3 className="pt-1 text-lg font-medium text-stone-900 dark:text-stone-100 font-heading leading-[1.35]">{s.title}</h3>
                    <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">{s.desc}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Target Pet Businesses (2-column editorial ledger) */}
        <section id="audiences" className="ps-section ps-container space-y-10">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.015em] text-stone-900 dark:text-stone-100 font-heading leading-[1.25]">
              {lang === 'th' ? 'รองรับธุรกิจดูแลสัตว์เลี้ยงหลายรูปแบบ' : 'Designed for every pet care business'}
            </h2>
            <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
              {lang === 'th' ? 'ปรับใช้ได้ตั้งแต่ร้านอาบน้ำขนาดเล็กไปจนถึงโรงแรมสัตว์เลี้ยงหลายสาขา' : 'From solo grooming studios to multi-branch pet resorts'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 border-y border-stone-900/10 dark:border-stone-100/10 divide-y md:divide-y-0">
            {audiences.map((a, idx) => {
              const Icon = a.icon
              return (
                <div
                  key={idx}
                  className={`py-7 md:px-8 space-y-2.5 transition-colors duration-150 hover:bg-white/60 dark:hover:bg-[#1E1B18]/60 border-stone-900/10 dark:border-stone-100/10 ${
                    idx % 2 === 0 ? 'md:border-r md:pl-0' : 'md:pr-0'
                  } ${idx >= 2 ? 'md:border-t' : ''}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                      {a.meta}
                    </span>
                    <Icon className="w-4 h-4 text-stone-500 dark:text-stone-400" strokeWidth={1.5} />
                  </div>
                  <h3 className="text-lg font-medium text-stone-900 dark:text-stone-100 font-heading leading-[1.35]">
                    {a.title}
                  </h3>
                  <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
                    {a.desc}
                  </p>
                </div>
              )
            })}
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="ps-section ps-pet-bg-section bg-[#F4EFE6] dark:bg-[#1E1B18] border-y border-stone-900/10 dark:border-stone-100/10 scroll-mt-20">
          <div className="ps-container space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.015em] text-stone-900 dark:text-stone-100 font-heading leading-[1.25]">
                {lang === 'th' ? 'ค่าบริการแบบตรงไปตรงมา' : 'Simple, honest pricing'}
              </h2>
              <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
                {lang === 'th'
                  ? 'รับจองคิวและห้องพักฟรีไม่จำกัด ไม่หักค่าคอมมิชชัน คิดค่าใช้จ่ายเฉพาะจำนวนครั้งตรวจสลิปอัตโนมัติเมื่อเกิน 30 คิวฟรีต่อเดือน'
                  : 'Unlimited free bookings with zero commission. You only pay for automatic slip checks after 30 free slips per month.'}
              </p>
            </div>
            <PricingSection />
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="ps-section ps-container-narrow space-y-8 scroll-mt-20">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.015em] text-stone-900 dark:text-stone-100 font-heading leading-[1.25]">
            {lang === 'th' ? 'คำถามที่พบบ่อย' : 'Frequently asked questions'}
          </h2>

          <div className="divide-y divide-stone-900/10 dark:divide-stone-100/10 border-y border-stone-900/10 dark:border-stone-100/10">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx
              const panelId = `faq-panel-${idx}`
              return (
                <div key={idx}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left text-base font-medium text-stone-900 dark:text-stone-100 font-heading cursor-pointer hover:text-orange-700 dark:hover:text-orange-400 transition-colors duration-150"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown className={`w-4 h-4 text-stone-500 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} strokeWidth={1.5} />
                  </button>
                  {isOpen && (
                    <div id={panelId} role="region" className="pb-4 text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
                      {faq.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Final CTA */}
        <section className="pb-[var(--section-y)] ps-container">
          <div className="max-w-5xl mx-auto rounded-2xl ps-pet-bg-section bg-[#F4EFE6] dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 text-stone-900 dark:text-stone-100 ps-card-lg flex flex-col md:flex-row md:items-center justify-between ps-grid-gap">
            <div className="space-y-2 max-w-xl">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-[-0.015em] font-heading leading-[1.25]">
                {lang === 'th' ? 'พร้อมเปิดระบบรับจองสำหรับร้านของคุณ' : 'Ready to open online booking for your pet shop'}
              </h2>
              <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
                {lang === 'th'
                  ? 'เปิดร้านฟรีภายใน 1 นาที รับลิงก์จองคิวและระบบตรวจสลิปมัดจำอัตโนมัติทันที'
                  : 'Launch free in under a minute with instant PromptPay deposit verification.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleOpenShopClick}
                disabled={loggingInLine}
                className="h-11 px-6 rounded-lg bg-orange-700 hover:bg-orange-800 dark:bg-orange-600 dark:hover:bg-orange-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors duration-150 cursor-pointer disabled:opacity-50"
              >
                <span>{t('openShopNow')}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </section>
        </div>
      </main>

      {/* Structured Footer */}
      <footer className="relative z-10 border-t border-stone-900/10 dark:border-stone-100/10 bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-400">
        <div className="ps-container py-12 sm:py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Brand Column */}
            <div className="sm:col-span-2 lg:col-span-5 space-y-4">
              <Link
                href="/"
                className="inline-flex items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
              >
                <PawSoonLogo size="md" />
              </Link>
              <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-400 max-w-sm">
                {lang === 'th'
                  ? 'ระบบจองรับฝากและอาบน้ำสัตว์เลี้ยงสำหรับร้านกรูมมิ่งและโรงแรมสัตว์เลี้ยง จัดการคิวและมัดจำผ่าน LINE OA และเว็บได้ครบในที่เดียว'
                  : 'Pet boarding and grooming booking built for salons and pet hotels. Manage schedules and deposits via LINE OA and web.'}
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-500">
                {lang === 'th'
                  ? 'รับเงินมัดจำเข้าบัญชีร้านโดยตรง · 0% ค่าคอมมิชชัน'
                  : 'Deposits go straight to your shop account · 0% commission'}
              </p>
            </div>

            {/* Product Links */}
            <nav aria-label={lang === 'th' ? 'ผลิตภัณฑ์' : 'Product'} className="lg:col-span-2 space-y-3">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading">
                {lang === 'th' ? 'ผลิตภัณฑ์' : 'Product'}
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <a href="#features" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'จุดเด่น' : 'Features'}
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'ขั้นตอนการจอง' : 'How it works'}
                  </a>
                </li>
                <li>
                  <a href="#audiences" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'เหมาะกับร้านไหน' : 'For pet shops'}
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'ค่าบริการ' : 'Pricing'}
                  </a>
                </li>
              </ul>
            </nav>

            {/* Getting Started Links */}
            <nav aria-label={lang === 'th' ? 'เริ่มต้นใช้งาน' : 'Get started'} className="lg:col-span-3 space-y-3">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading">
                {lang === 'th' ? 'เริ่มต้นใช้งาน' : 'Get started'}
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link href="/create-shop" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'เปิดร้านฟรี' : 'Create shop'}
                  </Link>
                </li>
                <li>
                  <Link href="/shops" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'ร้านค้าของฉัน' : 'My shops'}
                  </Link>
                </li>
                <li>
                  <Link href="/demo/dashboard" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'หลังร้านตัวอย่าง' : 'Admin demo'}
                  </Link>
                </li>
                <li>
                  <a href="#faq" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'คำถามที่พบบ่อย' : 'FAQ'}
                  </a>
                </li>
              </ul>
            </nav>

            {/* Legal Links */}
            <nav aria-label={lang === 'th' ? 'ข้อกำหนดและนโยบาย' : 'Legal'} className="lg:col-span-2 space-y-3">
              <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 font-heading">
                {lang === 'th' ? 'ข้อกำหนด' : 'Legal'}
              </h3>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link href="/terms" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'เงื่อนไขบริการ' : 'Terms of service'}
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 rounded">
                    {lang === 'th' ? 'ความเป็นส่วนตัว' : 'Privacy policy'}
                  </Link>
                </li>
              </ul>
            </nav>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-stone-900/10 dark:border-stone-100/10">
          <div className="ps-container py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-500">
            <p>© {new Date().getFullYear()} PawSoon. {lang === 'th' ? 'สงวนลิขสิทธิ์' : 'All rights reserved.'}</p>
            <p>{lang === 'th' ? 'รองรับ LINE OA & PromptPay' : 'LINE OA & PromptPay ready'}</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
