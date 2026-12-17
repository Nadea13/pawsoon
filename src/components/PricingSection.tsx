'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Shield, ArrowRight, CreditCard, AlertCircle, X } from 'lucide-react'
import { PRICING_PLANS } from '@/lib/stripe'
import { createStripeCheckoutSessionAction } from '@/app/actions/stripe'
import { toast } from 'sonner'
import { useLanguage } from '@/context/LanguageContext'
import type { PlanType } from '@/types/database'

interface PricingSectionProps {
  merchantSlug?: string
  currentPlan?: PlanType
  onPlanSelected?: () => void
}

export function PricingSection({ merchantSlug, currentPlan, onPlanSelected }: PricingSectionProps) {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null)
  const [showFreeConfirmModal, setShowFreeConfirmModal] = useState(false)

  function handleSelectPlan(planId: PlanType) {
    if (planId === 'basic' || planId === 'free') {
      setShowFreeConfirmModal(true)
      return
    }
    executeSelectPlan(planId)
  }

  async function executeSelectPlan(planId: PlanType) {
    setShowFreeConfirmModal(false)
    setLoadingPlan(planId)

    let lineUserId: string | undefined = undefined
    let lineDisplayName: string | undefined = undefined
    let linePictureUrl: string | undefined = undefined
    try {
      const { initLiff } = await import('@/lib/liff')
      const liffRes = await initLiff()
      if (liffRes?.success && liffRes.profile?.userId) {
        lineUserId = liffRes.profile.userId
        lineDisplayName = liffRes.profile.displayName
        linePictureUrl = liffRes.profile.pictureUrl
        localStorage.setItem('qflow_admin_line_profile', JSON.stringify(liffRes.profile))
      }
    } catch { }

    if (!lineUserId) {
      try {
        const cached = localStorage.getItem('qflow_admin_line_profile')
        if (cached) {
          const parsed = JSON.parse(cached)
          if (parsed.userId) {
            lineUserId = parsed.userId
            lineDisplayName = parsed.displayName
            linePictureUrl = parsed.pictureUrl
          }
        }
      } catch { }
    }

    if (!lineUserId && !merchantSlug) {
      try {
        const { loginWithLine } = await import('@/lib/liff')
        const redirectUri = (planId === 'basic' || planId === 'free')
          ? `${window.location.origin}/create-shop?plan=basic`
          : `${window.location.origin}/checkout/${planId}`
        await loginWithLine(redirectUri)
        return
      } catch {
        // Fallback when LIFF ID is unset in local dev
      }
    }

    const res = await createStripeCheckoutSessionAction({
      merchantSlug: merchantSlug || 'public',
      planId,
      billingCycle,
      lineUserId,
      lineDisplayName,
      linePictureUrl,
    })
    setLoadingPlan(null)

    if (!res.success) {
      toast.error(res.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ')
      return
    }

    const isBasicOrFree = planId === 'basic' || planId === 'free'

    if (merchantSlug) {
      toast.success(
        lang === 'th'
          ? `เปลี่ยนเป็นแพ็กเกจ ${PRICING_PLANS[planId].name} สำเร็จแล้ว`
          : `Switched to ${PRICING_PLANS[planId].name} successfully`
      )
      if (onPlanSelected) {
        await onPlanSelected()
      }
      if (res.url && !res.simulated && !isBasicOrFree) {
        window.location.assign(res.url)
      }
    } else if (res.url) {
      if (res.simulated || isBasicOrFree) {
        toast.success(`กำลังพาคุณไปหน้าสร้างร้านพร้อมแพ็กเกจ ${PRICING_PLANS[planId].name}`)
        router.push(res.url)
      } else {
        window.location.assign(res.url)
      }
    }
  }

  const plans = Object.values(PRICING_PLANS)

  return (
    <div className="w-full space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 max-w-7xl mx-auto">
        <div className="space-y-2 max-w-xl">
          <h2 className="text-2xl sm:text-3xl font-semibold text-stone-900 dark:text-stone-100 tracking-[-0.015em] font-heading leading-[1.25]">
            {lang === 'th' ? 'แพ็กเกจสำหรับร้านอาบน้ำและโรงแรมสัตว์เลี้ยง' : 'Plans for pet grooming and boarding shops'}
          </h2>
          <p className="text-sm sm:text-[0.9375rem] text-stone-600 dark:text-stone-400 leading-[1.65]">
            {lang === 'th'
              ? 'เริ่มต้นใช้งานฟรีสำหรับร้านขนาดเล็ก หรือขยับแผนเมื่อขยายสาขาและทีมช่าง'
              : 'Start free for solo groomers or scale as you add branches and sitters.'}
          </p>
        </div>

        {/* Billing Cycle Switcher */}
        <div className="inline-flex items-center p-1 rounded-xl bg-stone-900/5 dark:bg-stone-100/5 border border-stone-900/10 dark:border-stone-100/10 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setBillingCycle('monthly')}
            className={`h-9 px-4 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
              billingCycle === 'monthly'
                ? 'bg-white dark:bg-[#26221E] text-stone-900 dark:text-stone-100 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            {lang === 'th' ? 'รายเดือน' : 'Monthly'}
          </button>

          <button
            type="button"
            onClick={() => setBillingCycle('yearly')}
            className={`h-9 flex items-center gap-2 px-4 rounded-lg text-xs font-medium transition-colors duration-150 cursor-pointer ${
              billingCycle === 'yearly'
                ? 'bg-white dark:bg-[#26221E] text-stone-900 dark:text-stone-100 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <span>{lang === 'th' ? 'รายปี' : 'Yearly'}</span>
            <span className="text-[11px] text-teal-700 dark:text-teal-400 font-medium tabular-nums">
              {lang === 'th' ? 'ลด 2 เดือน' : '-17%'}
            </span>
          </button>
        </div>
      </div>

      {/* Pricing Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 max-w-7xl mx-auto items-stretch">
        {plans.map((p) => {
          const isPopular = p.popular
          const isCurrent = currentPlan === p.id
          const isFree = p.priceTHB === 0
          const currentPrice = isFree ? 0 : (billingCycle === 'yearly' ? p.priceYearlyTHB : p.priceTHB)
          const monthlyEquivalent = billingCycle === 'yearly' ? Math.round(p.priceYearlyTHB / 12) : p.priceTHB

          return (
            <div
              key={p.id}
              className={`flex flex-col justify-between rounded-2xl p-6 transition-colors duration-150 ${
                isPopular
                  ? 'bg-white dark:bg-[#1E1B18] border border-orange-700/50 dark:border-orange-500/50 shadow-sm'
                  : 'bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-medium text-stone-900 dark:text-stone-100 font-heading">{p.name}</h3>
                      {isPopular && (
                        <span className="text-xs font-medium text-orange-700 dark:text-orange-400">
                          {lang === 'th' ? 'แนะนำ' : 'Recommended'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed min-h-[36px]">{p.tagline}</p>
                  </div>
                  {isCurrent && (
                    <span className="text-xs font-medium text-teal-700 dark:text-teal-400 shrink-0">
                      {lang === 'th' ? 'แผนปัจจุบัน' : 'Active'}
                    </span>
                  )}
                </div>

                {/* Price Block */}
                <div className="py-4 my-4 border-y border-stone-900/10 dark:border-stone-100/10 space-y-1">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-semibold text-stone-900 dark:text-stone-100 tracking-tight tabular-nums font-heading">
                      {isFree ? (lang === 'th' ? 'ฟรี' : 'Free') : `฿${currentPrice.toLocaleString()}`}
                    </span>
                    {!isFree && (
                      <span className="text-xs text-stone-500 dark:text-stone-400">
                        /{billingCycle === 'yearly' ? (lang === 'th' ? 'ปี' : 'yr') : (lang === 'th' ? 'เดือน' : 'mo')}
                      </span>
                    )}
                  </div>

                  {!isFree && billingCycle === 'yearly' ? (
                    <div className="text-xs text-teal-700 dark:text-teal-400 tabular-nums">
                      {lang === 'th' ? `เฉลี่ย ฿${monthlyEquivalent.toLocaleString()} ต่อเดือน` : `฿${monthlyEquivalent.toLocaleString()}/mo billed yearly`}
                    </div>
                  ) : isFree ? (
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      {lang === 'th' ? 'ไม่จำกัดระยะเวลา ไม่ต้องผูกบัตร' : 'Free forever, no card required'}
                    </div>
                  ) : null}

                  <div className="text-xs text-stone-600 dark:text-stone-300 pt-2 tabular-nums">
                    {lang === 'th' ? `โควตา ${p.quota.toLocaleString()} คิวต่อเดือน` : `${p.quota.toLocaleString()} bookings/month`}
                  </div>
                </div>

                {/* Features List */}
                <ul className="space-y-2.5 mb-6 text-sm text-stone-600 dark:text-stone-300">
                  {p.features.map((feat, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-4 h-4 flex items-center justify-center shrink-0 mt-0.5 text-stone-500 dark:text-stone-400">
                        <Check className="w-4 h-4" strokeWidth={1.5} />
                      </span>
                      <span className="leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action CTA */}
              <div>
                {isCurrent ? (
                  <button
                    disabled
                    className="w-full h-11 rounded-lg bg-stone-900/5 dark:bg-stone-100/5 text-stone-400 dark:text-stone-500 font-medium text-xs cursor-default flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>{lang === 'th' ? 'ใช้งานแพ็กเกจนี้อยู่' : 'Active plan'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(p.id)}
                    disabled={loadingPlan !== null}
                    className={`w-full h-11 rounded-lg font-medium text-xs flex items-center justify-center gap-2 transition-colors duration-150 active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 ${
                      isPopular
                        ? 'bg-orange-700 hover:bg-orange-800 dark:bg-orange-600 dark:hover:bg-orange-500 text-white'
                        : 'bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900'
                    } disabled:opacity-50`}
                  >
                    {loadingPlan === p.id ? (
                      <span>{t('loading')}</span>
                    ) : (
                      <>
                        {!isFree && <CreditCard className="w-4 h-4" strokeWidth={1.5} />}
                        <span>
                          {merchantSlug
                            ? (isFree
                              ? (lang === 'th' ? 'เปลี่ยนเป็นแพ็กเกจฟรี' : 'Switch to free')
                              : (lang === 'th' ? `อัปเกรดเป็น ${p.name}` : `Upgrade to ${p.name}`))
                            : (isFree
                              ? (lang === 'th' ? 'เริ่มใช้งานฟรี' : 'Start free')
                              : (lang === 'th' ? `เลือก ${p.name}` : `Choose ${p.name}`))}
                        </span>
                        <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="pt-2 flex items-center justify-center gap-2 text-xs text-stone-500 dark:text-stone-400">
        <Shield className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        <span>
          {lang === 'th'
            ? 'ชำระเงินผ่าน Stripe รองรับบัตรเครดิตและเดบิต ยกเลิกได้ตลอดเวลา'
            : 'Billed securely via Stripe. Cancel anytime.'}
        </span>
      </div>

      {/* Confirmation Modal for Free Plan */}
      {showFreeConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="max-w-md w-full bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 rounded-2xl p-6 shadow-xl space-y-4 relative">
            <button
              type="button"
              aria-label={lang === 'th' ? 'ปิดหน้าต่าง' : 'Close dialog'}
              onClick={() => setShowFreeConfirmModal(false)}
              className="absolute top-4 right-4 p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-900/5 dark:hover:bg-stone-100/5 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>

            <div className="w-10 h-10 rounded-lg bg-stone-900/5 dark:bg-stone-100/5 text-stone-700 dark:text-stone-300 flex items-center justify-center">
              <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-medium text-stone-900 dark:text-stone-100 font-display">
                {lang === 'th' ? 'ยืนยันการเลือกแพ็กเกจ PawStay Basic' : 'Confirm PawStay Basic selection'}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                {lang === 'th'
                  ? 'แพ็กเกจฟรีรองรับ 30 คิวต่อเดือน, 1 ร้านค้า, 1 สาขา และ 1 ช่างอาบน้ำหรือพี่เลี้ยง'
                  : 'The free plan includes 30 bookings per month, 1 shop, 1 branch, and 1 groomer or sitter.'}
              </p>
            </div>

            <div className="p-4 bg-[#FAF7F2] dark:bg-[#161412] rounded-xl border border-stone-900/10 dark:border-stone-100/10 text-xs space-y-2 text-stone-700 dark:text-stone-300">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.5} />
                <span className="tabular-nums">โควตา 30 คิวต่อเดือน ไม่มีค่าบริการรายเดือน</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.5} />
                <span>1 ร้านเพ็ทแคร์ • 1 สาขา • 1 ช่างอาบน้ำ/พี่เลี้ยง</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowFreeConfirmModal(false)}
                className="w-full h-11 rounded-lg bg-stone-900/5 dark:bg-stone-100/5 hover:bg-stone-900/10 dark:hover:bg-stone-100/10 text-stone-700 dark:text-stone-300 font-medium text-xs transition-colors cursor-pointer"
              >
                {lang === 'th' ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => executeSelectPlan('basic')}
                disabled={loadingPlan !== null}
                className="w-full h-11 rounded-lg bg-orange-700 hover:bg-orange-800 text-white font-medium text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {lang === 'th' ? 'ยืนยันแพ็กเกจ Basic' : 'Confirm Basic plan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
