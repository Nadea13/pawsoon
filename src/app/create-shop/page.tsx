'use client'

import { useState, useEffect, useRef, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Store,
  QrCode,
  Copy,
  ExternalLink,
  Check,
  Building2,
  Phone,
  User,
  Scissors,
  Home,
  CreditCard,
  Plus,
  Trash2,
  Camera,
  Upload,
  X,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { createMerchantAction } from '@/app/actions/merchant'
import { uploadMerchantLogoAction } from '@/app/actions/dashboard'
import { useLanguage } from '@/context/LanguageContext'
import { NavbarControls } from '@/components/NavbarControls'
import { PawSoonLogo } from '@/components/PawSoonLogo'
import { ThaiAddressSelector } from '@/components/ThaiAddressSelector'
import { TimePicker24h } from '@/components/TimePicker24h'

const INPUT_BASE =
  'w-full h-11 rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] dark:focus:border-[#FB923C] focus:ring-2 focus:ring-[#C2410C]/15 focus:outline-none transition-colors duration-150'

const DEPOSIT_PRESETS = ['100', '200', '300', '500'] as const
const HOURS_PRESETS = [
  { label: '09:00–18:00', open: '09:00', close: '18:00' },
  { label: '10:00–20:00', open: '10:00', close: '20:00' },
  { label: '08:00–20:00', open: '08:00', close: '20:00' },
] as const
const DURATION_PRESETS = ['30', '60', '90', '120'] as const
const DRAFT_STORAGE_KEY = 'pawsoon_create_shop_draft_v1'

function parseStep(raw: string | null | undefined): 1 | 2 | 3 | null {
  if (raw === '1' || raw === '2' || raw === '3') return Number(raw) as 1 | 2 | 3
  return null
}

function CreateShopContent() {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const searchParams = useSearchParams()

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1)
  const [draftHydrated, setDraftHydrated] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showBranchPromptPay, setShowBranchPromptPay] = useState(false)
  const [createdMerchant, setCreatedMerchant] = useState<{
    slug: string
    name: string
  } | null>(null)
  const [copied, setCopied] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const updateScroll = () => setIsScrolled(window.scrollY > 24)
    const raf = window.requestAnimationFrame(updateScroll)
    window.addEventListener('scroll', updateScroll, { passive: true })
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('scroll', updateScroll)
    }
  }, [])

  const [lineAdminProfile, setLineAdminProfile] = useState<{
    displayName: string
    pictureUrl?: string
    userId: string
  } | null>(null)

  const [formData, setFormData] = useState({
    // Step 1: Shop & Payment & URL
    name: '',
    slug: '',
    promptpay_id: '',
    promptpay_name: '',
    default_deposit: '200',

    // Step 2: Branch & Operating Hours
    branch_name: 'สาขาหลัก',
    branch_phone: '',
    branch_promptpay_id: '',
    branch_promptpay_name: '',
    branch_address: '',
    open_time: '10:00',
    close_time: '20:00',

    // Step 3: Staff & Service
    staff_name: '',
    staff_role: 'ช่างกรูมมิ่งประจำร้าน',
    service_title: 'อาบน้ำ + ตัดขนสุนัขพันธุ์เล็ก',
    service_duration: '60',
    service_price: '650',
  })
  const [boardingRooms, setBoardingRooms] = useState<
    { title: string; room_count: string; max_pets: string; price: string; pet_count_prices: Record<string, string> }[]
  >([
    { title: 'ห้องพักมาตรฐาน (Standard)', room_count: '5', max_pets: '1', price: '350', pet_count_prices: {} },
  ])
  const [enabledServices, setEnabledServices] = useState<('grooming' | 'boarding')[]>(['grooming'])
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const logoInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview)
    }
  }, [logoPreview])

  function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError(lang === 'th' ? 'ขนาดรูปร้านต้องไม่เกิน 5MB' : 'Shop photo must be 5MB or smaller')
      e.target.value = ''
      return
    }
    setError(null)
    if (logoPreview) URL.revokeObjectURL(logoPreview)
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  function clearLogo() {
    if (logoPreview) URL.revokeObjectURL(logoPreview)
    setLogoFile(null)
    setLogoPreview(null)
    if (logoInputRef.current) logoInputRef.current.value = ''
  }

  function toggleService(svc: 'grooming' | 'boarding') {
    setEnabledServices((prev) => {
      if (prev.includes(svc)) {
        if (prev.length === 1) return prev // ต้องเลือกอย่างน้อย 1 บริการ
        return prev.filter((item) => item !== svc)
      }
      return [...prev, svc]
    })
  }

  const lineUidParam = searchParams.get('line_uid')
  const lineNameParam = searchParams.get('line_name')
  const linePicParam = searchParams.get('line_pic')

  function syncStepUrl(step: 1 | 2 | 3) {
    const params = new URLSearchParams(searchParams.toString())
    params.set('step', String(step))
    router.replace(`/create-shop?${params.toString()}`, { scroll: false })
  }

  function goToStep(step: 1 | 2 | 3) {
    setCurrentStep(step)
    syncStepUrl(step)
  }

  // Hydrate draft from localStorage and resolve initial ?step= URL parameter once on mount
  useEffect(() => {
    let savedStep: 1 | 2 | 3 | null = null
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as {
          step?: number | string
          formData?: Partial<typeof formData>
          enabledServices?: ('grooming' | 'boarding')[]
          boardingRooms?: typeof boardingRooms
          showBranchPromptPay?: boolean
        }
        if (parsed.formData && typeof parsed.formData === 'object') {
          setFormData((prev) => ({ ...prev, ...parsed.formData }))
        }
        if (Array.isArray(parsed.enabledServices) && parsed.enabledServices.length > 0) {
          const valid = parsed.enabledServices.filter((s): s is 'grooming' | 'boarding' => s === 'grooming' || s === 'boarding')
          if (valid.length > 0) setEnabledServices(valid)
        }
        if (Array.isArray(parsed.boardingRooms) && parsed.boardingRooms.length > 0) {
          setBoardingRooms(parsed.boardingRooms)
        }
        if (typeof parsed.showBranchPromptPay === 'boolean') {
          setShowBranchPromptPay(parsed.showBranchPromptPay)
        }
        savedStep = parseStep(String(parsed.step ?? ''))
      }
    } catch {
      // Ignore corrupt draft data
    }

    const urlStep = parseStep(searchParams.get('step'))
    const initialStep = urlStep ?? savedStep ?? 1
    setCurrentStep(initialStep)
    if (urlStep !== initialStep) {
      syncStepUrl(initialStep)
    }
    setDraftHydrated(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Persist draft to localStorage whenever stage or form values change
  useEffect(() => {
    if (!draftHydrated || createdMerchant) return
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          step: currentStep,
          formData,
          enabledServices,
          boardingRooms,
          showBranchPromptPay,
        })
      )
    } catch {
      // Ignore storage quota errors
    }
  }, [draftHydrated, createdMerchant, currentStep, formData, enabledServices, boardingRooms, showBranchPromptPay])

  useEffect(() => {
    async function checkLiff() {
      try {
        const cached = localStorage.getItem('pawsoon_admin_line_profile')
        if (cached) {
          const parsed = JSON.parse(cached)
          if (parsed && parsed.userId) {
            setLineAdminProfile(parsed)
            setFormData((prev) => ({
              ...prev,
              name: prev.name || `${parsed.displayName || 'Shop'} Pet Studio`,
              staff_name: prev.staff_name || parsed.displayName || 'ช่างประจำร้าน',
            }))
          }
        }
      } catch { }

      if (lineUidParam) {
        const urlProfile = {
          userId: lineUidParam,
          displayName: lineNameParam || 'LINE User',
          pictureUrl: linePicParam || undefined,
        }
        setLineAdminProfile((prev) =>
          prev?.displayName !== 'LINE User' && prev?.userId === lineUidParam ? prev : urlProfile
        )
        localStorage.setItem('pawsoon_admin_line_profile', JSON.stringify(urlProfile))
        if (lineNameParam) {
          setFormData((prev) => ({
            ...prev,
            name: prev.name || `${lineNameParam} Pet Studio`,
            staff_name: prev.staff_name || lineNameParam,
          }))
        }
      }

      try {
        const { initLiff } = await import('@/lib/liff')
        const res = await initLiff()
        if (res.success && res.profile) {
          const profileData = {
            displayName: res.profile.displayName,
            pictureUrl: res.profile.pictureUrl,
            userId: res.profile.userId,
          }
          setLineAdminProfile(profileData)
          localStorage.setItem('pawsoon_admin_line_profile', JSON.stringify(profileData))

          setFormData((prev) => ({
            ...prev,
            name: prev.name || `${res.profile?.displayName || 'Shop'} Pet Studio`,
            staff_name: prev.staff_name || res.profile?.displayName || 'ช่างประจำร้าน',
          }))
        }
      } catch {
        // Fallback when LIFF is unavailable locally
      }
    }

    checkLiff()
  }, [lineUidParam, lineNameParam, linePicParam])

  function handleNextStep() {
    setError(null)
    if (currentStep === 1) {
      if (!formData.name.trim()) {
        setError(lang === 'th' ? 'กรุณากรอกชื่อร้านค้า' : 'Please enter your shop name')
        return
      }
      if (!formData.promptpay_id.trim()) {
        setError(lang === 'th' ? 'กรุณากรอกเบอร์โทรหรือเลขพร้อมเพย์รับเงิน' : 'Please enter your PromptPay ID')
        return
      }
      if (!formData.promptpay_name.trim()) {
        setError(lang === 'th' ? 'กรุณากรอกชื่อบัญชีพร้อมเพย์รับเงิน' : 'Please enter PromptPay account name')
        return
      }
      if (!formData.default_deposit || isNaN(Number(formData.default_deposit))) {
        setError(lang === 'th' ? 'กรุณาระบุจำนวนเงินมัดจำ' : 'Please enter default deposit amount')
        return
      }
      if (enabledServices.length === 0) {
        setError(lang === 'th' ? 'กรุณาเลือกบริการอย่างน้อย 1 ประเภท' : 'Please select at least 1 service')
        return
      }
      goToStep(2)
      return
    }

    if (currentStep === 2) {
      if (!formData.branch_name.trim()) {
        setError(lang === 'th' ? 'กรุณาระบุชื่อสาขา' : 'Please enter branch name')
        return
      }
      goToStep(3)
    }
  }

  function handlePrevStep() {
    setError(null)
    if (currentStep === 3) goToStep(2)
    else if (currentStep === 2) goToStep(1)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const res = await createMerchantAction({
      name: formData.name,
      promptpay_id: formData.promptpay_id,
      promptpay_name: formData.promptpay_name.trim() || undefined,
      default_deposit:
        formData.default_deposit !== '' && !isNaN(Number(formData.default_deposit))
          ? Number(formData.default_deposit)
          : 200,
      line_user_id: lineAdminProfile?.userId,
      customSlug: formData.slug || undefined,
      branch_name: formData.branch_name || undefined,
      branch_address: formData.branch_address || undefined,
      branch_phone: formData.branch_phone || undefined,
      branch_promptpay_id: showBranchPromptPay ? formData.branch_promptpay_id.trim() || undefined : undefined,
      branch_promptpay_name: showBranchPromptPay ? formData.branch_promptpay_name.trim() || undefined : undefined,
      open_time: `${formData.open_time}:00`,
      close_time: `${formData.close_time}:00`,
      plan: 'free',
      staff_name: formData.staff_name.trim() || undefined,
      staff_role: formData.staff_role.trim() || undefined,
      service_title: formData.service_title.trim() || undefined,
      service_duration: Number(formData.service_duration) || 60,
      service_price: Number(formData.service_price) || 0,
      enabled_services: enabledServices,
      boarding_rooms: boardingRooms
        .map((rm) => {
          const maxPets = Math.min(20, Math.max(1, Number(rm.max_pets) || 1))
          const basePrice = Number(rm.price) || 0
          const tiers: Record<string, number> = {}
          if (basePrice > 0) tiers['1'] = basePrice
          for (let i = 2; i <= maxPets; i++) {
            const raw = Number(rm.pet_count_prices[String(i)])
            if (raw > 0) tiers[String(i)] = raw
          }
          return {
            title: rm.title.trim(),
            room_count: Number(rm.room_count) || 1,
            max_pets: maxPets,
            pet_count_prices: tiers,
            price: basePrice,
          }
        })
        .filter((rm) => rm.title !== ''),
    })

    if (!res.success || !res.merchant) {
      setLoading(false)
      setError(res.error || t('errorOccurred'))
      return
    }

    if (logoFile) {
      const fd = new FormData()
      fd.append('merchantId', res.merchant.id)
      fd.append('merchantSlug', res.merchant.slug)
      fd.append('logo', logoFile)
      await uploadMerchantLogoAction(fd)
    }

    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY)
    } catch { }

    setLoading(false)
    setCreatedMerchant({
      slug: res.merchant.slug,
      name: res.merchant.name,
    })
  }

  const bookingUrl = createdMerchant
    ? typeof window !== 'undefined'
      ? `${window.location.origin}/${createdMerchant.slug}/book`
      : `/${createdMerchant.slug}/book`
    : ''

  function copyLink() {
    if (bookingUrl) {
      navigator.clipboard.writeText(bookingUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const hasGrooming = enabledServices.includes('grooming')
  const hasBoarding = enabledServices.includes('boarding')

  const stepTitles = [
    { num: 1 as const, title: lang === 'th' ? 'ร้านค้า & บริการ' : 'Shop & Services' },
    { num: 2 as const, title: lang === 'th' ? 'สาขา & เวลา' : 'Branch & Hours' },
    {
      num: 3 as const,
      title:
        hasGrooming && hasBoarding
          ? lang === 'th' ? 'บริการ & ห้องพัก' : 'Services & Rooms'
          : hasBoarding
            ? lang === 'th' ? 'ห้องรับฝากแรก' : 'First Room Type'
            : lang === 'th' ? 'ช่าง & บริการแรก' : 'Staff & Service',
    },
  ]

  return (
    <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 font-sans antialiased flex flex-col">
      {/* Quiet Top Bar (transparent & expanded before scroll, compact glass after scroll) */}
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
              <PawSoonLogo size={isScrolled ? 'md' : 'lg'} />
            </Link>
            <span className="h-4 w-px bg-stone-900/12 dark:bg-stone-100/12 hidden sm:inline-block" aria-hidden="true" />
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              <span>{lang === 'th' ? 'กลับหน้าแรก' : 'Home'}</span>
            </Link>
          </div>

          <NavbarControls />
        </div>
      </header>

      <main className="flex-1 ps-container-form pt-24 sm:pt-28 lg:pt-32 pb-12 sm:pb-16">
        <AnimatePresence mode="wait">
          {createdMerchant ? (
            /* Success Confirmation State */
            <motion.div
              key="success"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-xl mx-auto bg-white dark:bg-[#1E1B18] rounded-2xl ps-card-lg shadow-[0_16px_40px_-20px_rgba(28,25,23,0.12)] dark:shadow-none dark:ring-1 dark:ring-stone-100/10 space-y-6 text-center"
            >
              <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl font-semibold text-stone-900 dark:text-stone-100 font-heading">
                  {t('onboardingSuccessTitle')}
                </h1>
                <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400">
                  <strong className="font-semibold text-teal-700 dark:text-teal-400">
                    {createdMerchant.name}
                  </strong>{' '}
                  {t('onboardingSuccessDesc')}
                </p>
              </div>

              <div className="bg-[#FAF7F2] dark:bg-[#161412] rounded-xl p-4 text-left space-y-2">
                <span className="text-xs font-medium text-stone-500 dark:text-stone-400 block">
                  {t('yourBookingLink')}
                </span>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm text-[#C2410C] dark:text-[#FB923C] font-mono truncate font-medium">
                    {bookingUrl}
                  </span>
                  <button
                    onClick={copyLink}
                    type="button"
                    className="shrink-0 h-9 px-3 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 text-xs font-medium text-stone-800 dark:text-stone-200 hover:border-stone-900/20 flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-teal-700 dark:text-teal-400" strokeWidth={1.5} />
                        <span>{t('copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                        <span>{t('copy')}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <Link
                  href={`/${createdMerchant.slug}/book`}
                  className="h-11 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                  <span>{t('testBookingBtn')}</span>
                </Link>
                <Link
                  href={`/${createdMerchant.slug}/dashboard`}
                  className="h-11 px-4 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 text-stone-800 dark:text-stone-200 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{t('gotoDashboardBtn')}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </Link>
              </div>
            </motion.div>
          ) : (
            /* Centered Single-Column Shop Setup Form */
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="bg-white dark:bg-[#1E1B18] rounded-2xl ps-card-lg shadow-[0_12px_32px_-16px_rgba(28,25,23,0.08)] dark:shadow-none dark:ring-1 dark:ring-stone-100/10 space-y-6">
                {/* Page Heading + Quiet Stepper */}
                <div className="space-y-5">
                  <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-semibold text-stone-900 dark:text-stone-100 font-heading tracking-[-0.015em]">
                      {lang === 'th' ? 'เปิดหน้ารับจองสำหรับร้านของคุณ' : 'Set up your pet care booking page'}
                    </h1>
                    <p className="text-sm text-stone-600 dark:text-stone-400">
                      {lang === 'th'
                        ? 'กรอกข้อมูลพื้นฐาน 3 ขั้นตอน เพื่อรับลิงก์จองคิวและระบบตรวจสลิปมัดจำทันที'
                        : 'Complete three quick steps to launch your online booking link and deposit verification'}
                    </p>
                  </div>

                  {/* Connected Stage Progression Rail */}
                  <nav aria-label={lang === 'th' ? 'ขั้นตอนการตั้งค่าร้าน' : 'Setup stages'} className="pt-2 pb-1">
                    <ol className="flex items-start">
                      {stepTitles.map((s, idx) => {
                        const isActive = currentStep === s.num
                        const isDone = currentStep > s.num
                        const statusLabel = isDone
                          ? lang === 'th'
                            ? 'เสร็จแล้ว'
                            : 'Done'
                          : isActive
                            ? lang === 'th'
                              ? 'กำลังกรอก'
                              : 'Current'
                            : lang === 'th'
                              ? 'ถัดไป'
                              : 'Next'

                        return (
                          <li key={s.num} className="relative flex-1 flex flex-col items-center text-center px-1">
                            {/* Left Connector Line */}
                            {idx > 0 && (
                              <div
                                aria-hidden="true"
                                className={`absolute top-4 left-0 right-1/2 h-[2px] -translate-y-1/2 transition-colors duration-200 ${
                                  currentStep >= s.num
                                    ? 'bg-[#0F766E] dark:bg-[#14B8A6]'
                                    : 'bg-stone-900/12 dark:bg-stone-100/12'
                                }`}
                              />
                            )}
                            {/* Right Connector Line */}
                            {idx < stepTitles.length - 1 && (
                              <div
                                aria-hidden="true"
                                className={`absolute top-4 left-1/2 right-0 h-[2px] -translate-y-1/2 transition-colors duration-200 ${
                                  isDone
                                    ? 'bg-[#0F766E] dark:bg-[#14B8A6]'
                                    : 'bg-stone-900/12 dark:bg-stone-100/12'
                                }`}
                              />
                            )}

                            {/* Stage Node */}
                            <button
                              type="button"
                              disabled={!isDone}
                              aria-current={isActive ? 'step' : undefined}
                              onClick={() => {
                                if (isDone) {
                                  setError(null)
                                  goToStep(s.num)
                                }
                              }}
                              className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold tabular-nums transition-colors duration-150 ${
                                isDone
                                  ? 'bg-[#0F766E] hover:bg-[#115E59] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white cursor-pointer'
                                  : isActive
                                    ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white outline outline-2 outline-offset-2 outline-[#C2410C]/30 dark:outline-[#FB923C]/35 cursor-default'
                                    : 'bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/15 dark:border-stone-100/15 text-stone-500 dark:text-stone-400 cursor-default'
                              }`}
                            >
                              {isDone ? <Check className="w-4 h-4" strokeWidth={2} /> : s.num}
                            </button>

                            {/* Stage Label & Status */}
                            <div className="mt-2.5 space-y-0.5">
                              <div
                                className={`text-xs sm:text-sm leading-tight ${
                                  isActive
                                    ? 'font-semibold text-stone-900 dark:text-stone-100'
                                    : isDone
                                      ? 'font-medium text-stone-800 dark:text-stone-200'
                                      : 'font-medium text-stone-500 dark:text-stone-400'
                                }`}
                              >
                                {s.title}
                              </div>
                              <div
                                className={`text-xs leading-tight ${
                                  isDone
                                    ? 'text-[#0F766E] dark:text-[#2DD4BF] font-medium'
                                    : isActive
                                      ? 'text-[#C2410C] dark:text-[#FB923C] font-medium'
                                      : 'text-stone-400 dark:text-stone-500'
                                }`}
                              >
                                {statusLabel}
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ol>
                  </nav>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5">
                  {error && (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-sm font-medium"
                    >
                      {error}
                    </div>
                  )}

                  {/* STEP 1: SHOP PROFILE & URL & PROMPTPAY */}
                  {currentStep === 1 && (
                    <motion.div
                      key="step1"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-5"
                    >
                      {/* Optional Shop Photo / Logo Upload */}
                      <div className="rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-14 h-14 aspect-square rounded-xl overflow-hidden bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 flex items-center justify-center shrink-0">
                            {logoPreview ? (
                              <img src={logoPreview} alt="Shop preview" className="w-full h-full object-cover" />
                            ) : (
                              <Store className="w-6 h-6 text-stone-400" strokeWidth={1.5} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                              <Camera className="w-4 h-4 text-stone-500 shrink-0" strokeWidth={1.5} />
                              <span className="truncate">
                                {lang === 'th' ? 'รูปโปรไฟล์ร้าน (ไม่บังคับ)' : 'Shop Photo (Optional)'}
                              </span>
                            </div>
                            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 truncate">
                              {lang === 'th' ? 'JPG, PNG, WebP สูงสุด 5MB' : 'JPG, PNG, WebP up to 5MB'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/jpg"
                            onChange={handleLogoSelect}
                            className="hidden"
                          />
                          {logoPreview && (
                            <button
                              type="button"
                              onClick={clearLogo}
                              aria-label={lang === 'th' ? 'ลบรูปร้าน' : 'Remove photo'}
                              className="w-10 h-10 rounded-xl border border-stone-900/12 dark:border-stone-100/12 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <X className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="h-10 px-3.5 rounded-xl bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 text-xs sm:text-sm font-medium text-stone-800 dark:text-stone-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                          >
                            <Upload className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                            <span>{logoPreview ? (lang === 'th' ? 'เปลี่ยนรูป' : 'Change') : (lang === 'th' ? 'เลือกรูปร้าน' : 'Upload')}</span>
                          </button>
                        </div>
                      </div>

                      {/* Shop Name */}
                      <div>
                        <label htmlFor="shop-name" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                          {t('shopNameLabel')} <span className="text-rose-600 dark:text-rose-400">*</span>
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                            <Store className="w-4 h-4" strokeWidth={1.5} />
                          </div>
                          <input
                            id="shop-name"
                            type="text"
                            required
                            placeholder={lang === 'th' ? 'เช่น Paws & Bubbles Pet Hotel, บ้านอาบน้ำน้องหมา' : 'e.g. Paws & Bubbles Pet Studio'}
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            className={`${INPUT_BASE} pl-10 pr-3.5`}
                          />
                        </div>
                      </div>

                      {/* Enabled Services Selection */}
                      <div>
                        <span className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-2">
                          {lang === 'th' ? 'บริการที่เปิดให้จอง' : 'Services Offered'} <span className="text-rose-600 dark:text-rose-400">*</span>
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {[
                            {
                              id: 'grooming' as const,
                              icon: Scissors,
                              title: lang === 'th' ? 'อาบน้ำ - ตัดขน' : 'Grooming',
                              desc: lang === 'th' ? 'จองคิวเป็นรอบเวลาตามช่าง' : 'Time-slot appointments with groomers',
                            },
                            {
                              id: 'boarding' as const,
                              icon: Home,
                              title: lang === 'th' ? 'รับฝากสัตว์เลี้ยง' : 'Pet Boarding',
                              desc: lang === 'th' ? 'ค้างคืนหรือ Daycare ตามจำนวนห้อง' : 'Overnight & daycare by room count',
                            },
                          ].map((opt) => {
                            const selected = enabledServices.includes(opt.id)
                            const Icon = opt.icon
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleService(opt.id)}
                                className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                                  selected
                                    ? 'bg-[#C2410C]/8 dark:bg-[#FB923C]/10 border-[#C2410C] dark:border-[#FB923C]'
                                    : 'bg-[#FAF7F2]/70 dark:bg-[#161412] border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 dark:hover:border-stone-100/25'
                                }`}
                              >
                                <div
                                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                    selected
                                      ? 'bg-[#C2410C] dark:bg-[#EA580C] text-white'
                                      : 'bg-white dark:bg-[#1E1B18] text-stone-500 border border-stone-900/10 dark:border-stone-100/10'
                                  }`}
                                >
                                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                                      {opt.title}
                                    </span>
                                    {selected && (
                                      <Check className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C] shrink-0" strokeWidth={2.2} />
                                    )}
                                  </div>
                                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{opt.desc}</p>
                                </div>
                              </button>
                            )
                          })}
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                          {lang === 'th'
                            ? 'เลือกได้ทั้ง 2 บริการ ระบบจะแสดงแท็บสลับในหน้า Dashboard ให้อัตโนมัติ (ปรับเปลี่ยนภายหลังได้)'
                            : 'Select one or both services; you can change this anytime in Settings'}
                        </p>
                      </div>

                      {/* Custom Slug / URL */}
                      <div>
                        <label htmlFor="shop-slug" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                          {lang === 'th' ? 'ลิงก์หน้าร้าน (URL Slug)' : 'Booking URL Slug'}
                        </label>
                        <div className="flex items-center h-11 rounded-xl border border-stone-900/12 dark:border-stone-100/12 bg-[#FAF7F2]/70 dark:bg-[#161412] focus-within:bg-white dark:focus-within:bg-[#1E1B18] focus-within:border-[#C2410C] dark:focus-within:border-[#FB923C] focus-within:ring-2 focus-within:ring-[#C2410C]/15 transition-colors duration-150 overflow-hidden">
                          <span className="h-full px-3.5 inline-flex items-center bg-stone-900/[0.04] dark:bg-stone-100/[0.04] border-r border-stone-900/10 dark:border-stone-100/10 text-sm text-stone-500 dark:text-stone-400 font-mono select-none shrink-0">
                            pawsoon.app/
                          </span>
                          <input
                            id="shop-slug"
                            type="text"
                            placeholder="paws-and-bubbles"
                            value={formData.slug}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                              })
                            }
                            className="w-full h-full px-3.5 bg-transparent text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none font-mono"
                          />
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                          {lang === 'th'
                            ? 'ใช้ตัวอักษรภาษาอังกฤษตัวเล็ก ตัวเลข และขีดกลาง (เว้นว่างได้ ระบบจะสร้างให้อัตโนมัติ)'
                            : 'Lowercase letters, numbers, and hyphens only (auto-generated if left empty)'}
                        </p>
                      </div>

                      {/* PromptPay ID & Account Name */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="promptpay-id" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                            {t('promptpayLabel')} <span className="text-rose-600 dark:text-rose-400">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                              <QrCode className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                            <input
                              id="promptpay-id"
                              type="text"
                              inputMode="numeric"
                              required
                              placeholder={t('promptpayPlaceholder')}
                              value={formData.promptpay_id}
                              onChange={(e) => setFormData({ ...formData, promptpay_id: e.target.value })}
                              className={`${INPUT_BASE} pl-10 pr-3.5 font-mono tabular-nums`}
                            />
                          </div>
                          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                            {t('promptpayHint')}
                          </p>
                        </div>

                        <div>
                          <label htmlFor="promptpay-name" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                            {lang === 'th' ? 'ชื่อบัญชีพร้อมเพย์รับเงิน' : 'PromptPay Account Name'} <span className="text-rose-600 dark:text-rose-400">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                              <User className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                            <input
                              id="promptpay-name"
                              type="text"
                              required
                              placeholder={lang === 'th' ? 'เช่น บจก. พอว์ส แอนด์ บับเบิลส์' : 'e.g. Paws & Bubbles Co., Ltd.'}
                              value={formData.promptpay_name}
                              onChange={(e) => setFormData({ ...formData, promptpay_name: e.target.value })}
                              className={`${INPUT_BASE} pl-10 pr-3.5`}
                            />
                          </div>
                          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                            {lang === 'th'
                              ? 'แสดงให้ลูกค้าตรวจสอบชื่อบัญชีก่อนสแกนโอน'
                              : 'Shown to customers before scanning deposit QR'}
                          </p>
                        </div>
                      </div>

                      {/* Deposit Amount with Inline 1-Click Presets */}
                      <div>
                        <label htmlFor="default-deposit" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                          {t('depositLabel')} <span className="text-rose-600 dark:text-rose-400">*</span>
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <div className="relative flex-1 min-w-0">
                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sm font-medium text-stone-500 dark:text-stone-400">
                              ฿
                            </span>
                            <input
                              id="default-deposit"
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              required
                              placeholder={t('depositPlaceholder')}
                              value={formData.default_deposit}
                              onChange={(e) =>
                                setFormData({ ...formData, default_deposit: e.target.value.replace(/\D/g, '') })
                              }
                              className={`${INPUT_BASE} pl-9 pr-14 font-mono tabular-nums`}
                            />
                            <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs text-stone-500 dark:text-stone-400">
                              {lang === 'th' ? 'บาท' : 'THB'}
                            </span>
                          </div>

                          <div className="grid grid-cols-4 sm:flex items-center gap-1.5 shrink-0">
                            {DEPOSIT_PRESETS.map((amount) => {
                              const active = formData.default_deposit === amount
                              return (
                                <button
                                  key={amount}
                                  type="button"
                                  onClick={() => setFormData({ ...formData, default_deposit: amount })}
                                  className={`h-11 px-3 rounded-xl text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#C2410C] text-white'
                                      : 'bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 border border-stone-900/12 dark:border-stone-100/12'
                                  }`}
                                >
                                  ฿{amount}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                        <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5">
                          {t('depositHint')}
                        </p>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={handleNextStep}
                          className="w-full h-11 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <span>{lang === 'th' ? 'ถัดไป: ตั้งค่าสาขา & เวลา' : 'Next: Branch & Hours'}</span>
                          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 2: BRANCH & OPERATING HOURS */}
                  {currentStep === 2 && (
                    <motion.div
                      key="step2"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="branch-name" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                            {lang === 'th' ? 'ชื่อสาขา' : 'Branch Name'} <span className="text-rose-600 dark:text-rose-400">*</span>
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                              <Building2 className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                            <input
                              id="branch-name"
                              type="text"
                              required
                              placeholder={lang === 'th' ? 'เช่น สาขาหลัก, สาขาทองหล่อ' : 'e.g. Main Branch, Thonglor'}
                              value={formData.branch_name}
                              onChange={(e) => setFormData({ ...formData, branch_name: e.target.value })}
                              className={`${INPUT_BASE} pl-10 pr-3.5`}
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="branch-phone" className="block text-sm font-medium text-stone-800 dark:text-stone-200 mb-1.5">
                            {lang === 'th' ? 'เบอร์โทรติดต่อสาขา' : 'Branch Phone'}
                          </label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                              <Phone className="w-4 h-4" strokeWidth={1.5} />
                            </div>
                            <input
                              id="branch-phone"
                              type="tel"
                              inputMode="tel"
                              placeholder="02-123-4567"
                              value={formData.branch_phone}
                              onChange={(e) => setFormData({ ...formData, branch_phone: e.target.value })}
                              className={`${INPUT_BASE} pl-10 pr-3.5 font-mono tabular-nums`}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Operating Hours with Quick Presets */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-stone-800 dark:text-stone-200">
                            {lang === 'th' ? 'เวลาเปิด–ปิดสาขา' : 'Branch Operating Hours'}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {HOURS_PRESETS.map((preset) => {
                              const active = formData.open_time === preset.open && formData.close_time === preset.close
                              return (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    setFormData({ ...formData, open_time: preset.open, close_time: preset.close })
                                  }
                                  className={`h-7 px-2.5 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#C2410C] text-white'
                                      : 'bg-[#FAF7F2] dark:bg-[#161412] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 border border-stone-900/10 dark:border-stone-100/10'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                              {lang === 'th' ? 'เวลาเปิดร้าน' : 'Opening Time'}
                            </span>
                            <TimePicker24h
                              value={formData.open_time}
                              onChange={(val) => setFormData({ ...formData, open_time: val })}
                            />
                          </div>
                          <div>
                            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
                              {lang === 'th' ? 'เวลาปิดร้าน' : 'Closing Time'}
                            </span>
                            <TimePicker24h
                              value={formData.close_time}
                              onChange={(val) => setFormData({ ...formData, close_time: val })}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Address */}
                      <ThaiAddressSelector
                        initialAddress={formData.branch_address}
                        onChange={(fullAddr) => setFormData({ ...formData, branch_address: fullAddr })}
                        lang={lang}
                      />

                      {/* Optional Per-Branch PromptPay Disclosure */}
                      <div className="rounded-xl border border-stone-900/10 dark:border-stone-100/10 bg-[#FAF7F2]/70 dark:bg-[#161412]/70 p-4 sm:p-5 space-y-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0">
                            <CreditCard className="w-4 h-4 text-stone-500 mt-0.5 shrink-0" strokeWidth={1.5} />
                            <div className="space-y-0.5">
                              <div className="text-sm font-medium text-stone-800 dark:text-stone-200">
                                {lang === 'th' ? 'ใช้บัญชีพร้อมเพย์แยกเฉพาะสาขานี้' : 'Use a separate PromptPay account for this branch'}
                              </div>
                              <p className="text-xs text-stone-500 dark:text-stone-400">
                                {lang === 'th'
                                  ? 'ค่าเริ่มต้นใช้บัญชีพร้อมเพย์หลักของร้านจากขั้นตอนที่ 1'
                                  : 'Defaults to your main shop PromptPay account from Step 1'}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={showBranchPromptPay}
                            aria-label={lang === 'th' ? 'ใช้บัญชีพร้อมเพย์แยกเฉพาะสาขานี้' : 'Use separate branch PromptPay'}
                            onClick={() => setShowBranchPromptPay((prev) => !prev)}
                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                              showBranchPromptPay
                                ? 'bg-[#C2410C] dark:bg-[#EA580C]'
                                : 'bg-stone-300 dark:bg-stone-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                                showBranchPromptPay ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>

                        {showBranchPromptPay && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-900/8 dark:border-stone-100/8">
                            <div>
                              <label htmlFor="branch-promptpay-id" className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                                {lang === 'th' ? 'เลขพร้อมเพย์สาขา' : 'Branch PromptPay ID'}
                              </label>
                              <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                                  <QrCode className="w-4 h-4" strokeWidth={1.5} />
                                </div>
                                <input
                                  id="branch-promptpay-id"
                                  type="text"
                                  inputMode="numeric"
                                  placeholder={lang === 'th' ? 'เบอร์โทร / เลขผู้เสียภาษี' : 'Phone or Tax ID'}
                                  value={formData.branch_promptpay_id}
                                  onChange={(e) => setFormData({ ...formData, branch_promptpay_id: e.target.value })}
                                  className={`${INPUT_BASE} pl-10 pr-3.5 font-mono tabular-nums bg-white dark:bg-[#1E1B18]`}
                                />
                              </div>
                            </div>
                            <div>
                              <label htmlFor="branch-promptpay-name" className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                                {lang === 'th' ? 'ชื่อบัญชีพร้อมเพย์สาขา' : 'Branch Account Name'}
                              </label>
                              <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-stone-400 dark:text-stone-500">
                                  <User className="w-4 h-4" strokeWidth={1.5} />
                                </div>
                                <input
                                  id="branch-promptpay-name"
                                  type="text"
                                  placeholder={lang === 'th' ? 'เช่น พอว์ส แอนด์ บับเบิลส์ สาขา 2' : 'e.g. Studio Branch 2'}
                                  value={formData.branch_promptpay_name}
                                  onChange={(e) => setFormData({ ...formData, branch_promptpay_name: e.target.value })}
                                  className={`${INPUT_BASE} pl-10 pr-3.5 bg-white dark:bg-[#1E1B18]`}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          className="h-11 px-4 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 text-stone-700 dark:text-stone-300 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'ย้อนกลับ' : 'Back'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleNextStep}
                          className="h-11 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <span>{lang === 'th' ? 'ถัดไป: ช่าง & บริการ' : 'Next: Staff & Service'}</span>
                          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {/* STEP 3: STAFF & FIRST SERVICE / BOARDING ROOM */}
                  {currentStep === 3 && (
                    <motion.div
                      key="step3"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-5"
                    >
                      {hasGrooming && (
                        <>
                          {/* Staff Group */}
                          <div className="rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 p-4 sm:p-5 space-y-4">
                            <div className="flex items-center gap-2 text-stone-800 dark:text-stone-200">
                              <User className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                              <h2 className="text-sm font-semibold font-heading">
                                {lang === 'th' ? 'ช่างกรูมมิ่งหรือพี่เลี้ยงคนแรก' : 'First Groomer or Pet Sitter'}
                              </h2>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                <label htmlFor="staff-name" className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                                  {lang === 'th' ? 'ชื่อช่าง / พี่เลี้ยง' : 'Staff Name'}
                                </label>
                                <input
                                  id="staff-name"
                                  type="text"
                                  placeholder={lang === 'th' ? 'เช่น ช่างมิ้นท์, พี่เลี้ยงบีม' : 'e.g. Groomer Mint'}
                                  value={formData.staff_name}
                                  onChange={(e) => setFormData({ ...formData, staff_name: e.target.value })}
                                  className={`${INPUT_BASE} px-3.5 bg-white dark:bg-[#1E1B18]`}
                                />
                              </div>
                              <div>
                                <label htmlFor="staff-role" className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                                  {lang === 'th' ? 'ตำแหน่ง / ความเชี่ยวชาญ' : 'Role / Specialty'}
                                </label>
                                <input
                                  id="staff-role"
                                  type="text"
                                  placeholder={lang === 'th' ? 'เช่น ช่างอาบน้ำ-ตัดขน, พี่เลี้ยงแมว' : 'e.g. Senior Pet Groomer'}
                                  value={formData.staff_role}
                                  onChange={(e) => setFormData({ ...formData, staff_role: e.target.value })}
                                  className={`${INPUT_BASE} px-3.5 bg-white dark:bg-[#1E1B18]`}
                                />
                              </div>
                            </div>
                          </div>

                          {/* Grooming Service Group */}
                          <div className="rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 p-4 sm:p-5 space-y-4">
                            <div className="flex items-center gap-2 text-stone-800 dark:text-stone-200">
                              <Scissors className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                              <h2 className="text-sm font-semibold font-heading">
                                {lang === 'th' ? 'บริการอาบน้ำ - ตัดขนรายการแรก' : 'First Grooming Service'}
                              </h2>
                            </div>

                            <div>
                              <label htmlFor="service-title" className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5">
                                {lang === 'th' ? 'ชื่อบริการ' : 'Service Title'}
                              </label>
                              <input
                                id="service-title"
                                type="text"
                                placeholder={lang === 'th' ? 'เช่น อาบน้ำ + ตัดขนสุนัขพันธุ์เล็ก' : 'e.g. Small Dog Bath & Groom'}
                                value={formData.service_title}
                                onChange={(e) => setFormData({ ...formData, service_title: e.target.value })}
                                className={`${INPUT_BASE} px-3.5 bg-white dark:bg-[#1E1B18]`}
                              />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                              <div>
                                <label
                                  htmlFor="service-duration"
                                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5 whitespace-nowrap"
                                >
                                  {lang === 'th' ? 'ระยะเวลาต่อรอบ' : 'Duration'}
                                </label>
                                <div className="relative">
                                  <input
                                    id="service-duration"
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    placeholder="60"
                                    value={formData.service_duration}
                                    onChange={(e) =>
                                      setFormData({
                                        ...formData,
                                        service_duration: e.target.value.replace(/\D/g, ''),
                                      })
                                    }
                                    className={`${INPUT_BASE} pl-3.5 pr-14 font-mono tabular-nums bg-white dark:bg-[#1E1B18]`}
                                  />
                                  <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs text-stone-500 dark:text-stone-400">
                                    {lang === 'th' ? 'นาที' : 'mins'}
                                  </span>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {DURATION_PRESETS.map((mins) => {
                                    const active = formData.service_duration === mins
                                    return (
                                      <button
                                        key={mins}
                                        type="button"
                                        onClick={() => setFormData({ ...formData, service_duration: mins })}
                                        className={`h-7 px-2.5 rounded-lg text-xs tabular-nums transition-colors cursor-pointer ${
                                          active
                                            ? 'bg-[#C2410C] text-white font-medium'
                                            : 'bg-white dark:bg-[#1E1B18] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 border border-stone-900/10 dark:border-stone-100/10'
                                        }`}
                                      >
                                        {mins} {lang === 'th' ? 'น.' : 'm'}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>

                              <div>
                                <label
                                  htmlFor="service-price"
                                  className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5 whitespace-nowrap"
                                >
                                  {lang === 'th' ? 'ราคาบริการ' : 'Service Price'}
                                </label>
                                <div className="relative">
                                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sm font-medium text-stone-500 dark:text-stone-400">
                                    ฿
                                  </span>
                                  <input
                                    id="service-price"
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    placeholder="650"
                                    value={formData.service_price}
                                    onChange={(e) =>
                                      setFormData({
                                        ...formData,
                                        service_price: e.target.value.replace(/\D/g, ''),
                                      })
                                    }
                                    className={`${INPUT_BASE} pl-9 pr-14 font-mono tabular-nums bg-white dark:bg-[#1E1B18]`}
                                  />
                                  <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs text-stone-500 dark:text-stone-400">
                                    {lang === 'th' ? 'บาท' : 'THB'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </>
                      )}

                      {hasBoarding && (
                        <div className="rounded-xl bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border border-stone-900/10 dark:border-stone-100/10 p-4 sm:p-5 space-y-4">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-stone-800 dark:text-stone-200">
                              <Home className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
                              <h2 className="text-sm font-semibold font-heading">
                                {lang === 'th' ? 'ประเภทห้องรับฝาก' : 'Boarding Room Types'}
                              </h2>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setBoardingRooms((prev) => [
                                  ...prev,
                                  { title: '', room_count: '2', max_pets: '1', price: '500', pet_count_prices: {} },
                                ])
                              }
                              className="h-8 px-3 rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 hover:border-[#C2410C] dark:hover:border-[#FB923C] text-xs font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                            >
                              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>{lang === 'th' ? 'เพิ่มประเภทห้อง' : 'Add Room Type'}</span>
                            </button>
                          </div>

                          <div className="space-y-4">
                            {boardingRooms.map((room, idx) => (
                              <div
                                key={idx}
                                className={`space-y-4 ${
                                  idx > 0
                                    ? 'pt-4 border-t border-stone-900/10 dark:border-stone-100/10'
                                    : ''
                                }`}
                              >
                                <div className="flex items-end gap-2">
                                  <div className="flex-1 min-w-0">
                                    <label
                                      htmlFor={`boarding-room-title-${idx}`}
                                      className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                                    >
                                      {lang === 'th' ? `ชื่อประเภทห้อง${boardingRooms.length > 1 ? ` #${idx + 1}` : ''}` : `Room Type Name${boardingRooms.length > 1 ? ` #${idx + 1}` : ''}`}
                                    </label>
                                    <input
                                      id={`boarding-room-title-${idx}`}
                                      type="text"
                                      placeholder={lang === 'th' ? 'เช่น ห้องพักมาตรฐาน (Standard), VIP Cat Condo' : 'e.g. Standard Suite, VIP Cat Condo'}
                                      value={room.title}
                                      onChange={(e) =>
                                        setBoardingRooms((prev) =>
                                          prev.map((item, i) =>
                                            i === idx ? { ...item, title: e.target.value } : item
                                          )
                                        )
                                      }
                                      className={`${INPUT_BASE} px-3.5 bg-white dark:bg-[#1E1B18]`}
                                    />
                                  </div>
                                  {boardingRooms.length > 1 && (
                                    <button
                                      type="button"
                                      aria-label={lang === 'th' ? 'ลบประเภทห้องนี้' : 'Remove room type'}
                                      onClick={() =>
                                        setBoardingRooms((prev) => prev.filter((_, i) => i !== idx))
                                      }
                                      className="w-11 h-11 rounded-xl border border-stone-900/12 dark:border-stone-100/12 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                    >
                                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                                  <div>
                                    <label
                                      htmlFor={`boarding-room-count-${idx}`}
                                      className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                                    >
                                      {lang === 'th' ? 'จำนวนห้อง' : 'Room Count'}
                                    </label>
                                    <div className="relative">
                                      <input
                                        id={`boarding-room-count-${idx}`}
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        placeholder="5"
                                        value={room.room_count}
                                        onChange={(e) => {
                                          const val = e.target.value.replace(/\D/g, '')
                                          setBoardingRooms((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, room_count: val } : item
                                            )
                                          )
                                        }}
                                        className={`${INPUT_BASE} pl-3.5 pr-12 font-mono tabular-nums bg-white dark:bg-[#1E1B18]`}
                                      />
                                      <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs text-stone-500 dark:text-stone-400">
                                        {lang === 'th' ? 'ห้อง' : 'rooms'}
                                      </span>
                                    </div>
                                  </div>

                                  <div>
                                    <label
                                      htmlFor={`boarding-room-max-pets-${idx}`}
                                      className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                                    >
                                      {lang === 'th' ? 'รับสูงสุดต่อห้อง' : 'Max Pets / Room'}
                                    </label>
                                    <div className="relative">
                                      <input
                                        id={`boarding-room-max-pets-${idx}`}
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        placeholder="1"
                                        value={room.max_pets}
                                        onChange={(e) => {
                                          const digits = e.target.value.replace(/\D/g, '')
                                          const clamped = digits === '' ? '' : String(Math.min(20, Math.max(1, Number(digits))))
                                          setBoardingRooms((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, max_pets: clamped } : item
                                            )
                                          )
                                        }}
                                        className={`${INPUT_BASE} pl-3.5 pr-10 font-mono tabular-nums bg-white dark:bg-[#1E1B18]`}
                                      />
                                      <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs text-stone-500 dark:text-stone-400">
                                        {lang === 'th' ? 'ตัว' : 'pets'}
                                      </span>
                                    </div>
                                  </div>

                                  <div>
                                    <label
                                      htmlFor={`boarding-room-price-${idx}`}
                                      className="block text-xs font-medium text-stone-700 dark:text-stone-300 mb-1.5"
                                    >
                                      {lang === 'th' ? 'ราคา/คืน (1 ตัว)' : 'Price/Night (1 pet)'}
                                    </label>
                                    <div className="relative">
                                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-sm font-medium text-stone-500 dark:text-stone-400">
                                        ฿
                                      </span>
                                      <input
                                        id={`boarding-room-price-${idx}`}
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        placeholder="350"
                                        value={room.price}
                                        onChange={(e) => {
                                          const val = e.target.value.replace(/\D/g, '')
                                          setBoardingRooms((prev) =>
                                            prev.map((item, i) =>
                                              i === idx ? { ...item, price: val } : item
                                            )
                                          )
                                        }}
                                        className={`${INPUT_BASE} pl-9 pr-14 font-mono tabular-nums bg-white dark:bg-[#1E1B18]`}
                                      />
                                      <span className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-xs text-stone-500 dark:text-stone-400">
                                        {lang === 'th' ? 'บาท' : 'THB'}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {(Number(room.max_pets) || 1) > 1 && (
                                  <div className="rounded-lg bg-white dark:bg-[#1E1B18] border border-stone-900/8 dark:border-stone-100/8 p-3.5 space-y-2.5">
                                    <p className="text-xs font-medium text-stone-700 dark:text-stone-300">
                                      {lang === 'th'
                                        ? 'ราคาต่อคืนตามจำนวนน้อง (เว้นว่างจะใช้ราคา 1 ตัว)'
                                        : 'Nightly price by pet count (blank falls back to 1-pet price)'}
                                    </p>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                      {Array.from(
                                        { length: Math.min(20, Math.max(1, Number(room.max_pets) || 1)) - 1 },
                                        (_, k) => k + 2
                                      ).map((count) => (
                                        <div key={count}>
                                          <label
                                            htmlFor={`boarding-room-${idx}-tier-${count}`}
                                            className="block text-[11px] font-medium text-stone-500 dark:text-stone-400 mb-1"
                                          >
                                            {lang === 'th' ? `${count} ตัว` : `${count} pets`}
                                          </label>
                                          <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-xs text-stone-400">
                                              ฿
                                            </span>
                                            <input
                                              id={`boarding-room-${idx}-tier-${count}`}
                                              type="text"
                                              inputMode="numeric"
                                              pattern="[0-9]*"
                                              placeholder={room.price || '0'}
                                              value={room.pet_count_prices[String(count)] || ''}
                                              onChange={(e) => {
                                                const val = e.target.value.replace(/\D/g, '')
                                                setBoardingRooms((prev) =>
                                                  prev.map((item, i) =>
                                                    i === idx
                                                      ? {
                                                          ...item,
                                                          pet_count_prices: {
                                                            ...item.pet_count_prices,
                                                            [String(count)]: val,
                                                          },
                                                        }
                                                      : item
                                                  )
                                                )
                                              }}
                                              className="w-full h-9 rounded-lg bg-[#FAF7F2]/70 dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 pl-7 pr-2.5 text-xs font-mono tabular-nums text-stone-900 dark:text-stone-100 focus:bg-white dark:focus:bg-[#1E1B18] focus:border-[#C2410C] focus:outline-none"
                                            />
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <button
                          type="button"
                          onClick={handlePrevStep}
                          disabled={loading}
                          className="h-11 px-4 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 text-stone-700 dark:text-stone-300 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
                          <span>{lang === 'th' ? 'ย้อนกลับ' : 'Back'}</span>
                        </button>

                        <button
                          type="submit"
                          disabled={loading}
                          className="h-11 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {loading ? (
                            <span>{t('creatingShop')}</span>
                          ) : (
                            <>
                              <span>{lang === 'th' ? 'สร้างร้านค้าและเปิดรับจอง' : 'Create & Publish Shop'}</span>
                              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                            </>
                          )}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </form>
              </div>

              {/* Quiet Legal Links */}
              <div className="flex items-center justify-center gap-3 text-xs text-stone-500 dark:text-stone-400">
                <Link href="/terms" target="_blank" className="hover:text-stone-900 dark:hover:text-stone-100 hover:underline transition-colors">
                  {lang === 'th' ? 'เงื่อนไขบริการ' : 'Terms'}
                </Link>
                <span aria-hidden="true">•</span>
                <Link href="/privacy" target="_blank" className="hover:text-stone-900 dark:hover:text-stone-100 hover:underline transition-colors">
                  {lang === 'th' ? 'ความเป็นส่วนตัว' : 'Privacy'}
                </Link>
              </div>
            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  )
}

export default function CreateShopPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen ps-pet-bg bg-[#FAF7F2] dark:bg-[#161412] flex items-center justify-center p-4">
          <PawSoonLogo variant="monogram" size="lg" />
        </div>
      }
    >
      <CreateShopContent />
    </Suspense>
  )
}
