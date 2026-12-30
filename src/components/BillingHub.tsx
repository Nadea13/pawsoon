'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Check,
  CreditCard,
  Loader2,
  QrCode,
  Sparkles,
  TrendingUp,
  Zap,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { CREDIT_PACKS, PRO_PLAN, type CreditPack } from '@/lib/billing'
import {
  createProCheckoutAction,
  createProPortalAction,
  createTopupCheckoutAction,
  getBillingSummaryAction,
} from '@/app/actions/billing'
import { Tabs } from '@/components/Tabs'
import type { BillingSummary } from '@/types/database'

interface BillingHubProps {
  slug: string
  lang: string
  refreshKey?: number
  onUpdated?: () => void
}

export function BillingHub({ slug, lang, refreshKey, onUpdated }: BillingHubProps) {
  const [summary, setSummary] = useState<BillingSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [toppingUpPackId, setToppingUpPackId] = useState<string | null>(null)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [upgradingPro, setUpgradingPro] = useState(false)

  const loadSummary = useCallback(async () => {
    setLoading(true)
    const res = await getBillingSummaryAction(slug)
    setLoading(false)
    if (res.success && res.summary) {
      setSummary(res.summary)
    }
  }, [slug])

  useEffect(() => {
    loadSummary()
  }, [loadSummary, refreshKey])

  async function handleTopupCheckout(pack: CreditPack, paymentMethod: 'promptpay' | 'card' = 'promptpay') {
    setToppingUpPackId(`${pack.id}:${paymentMethod}`)
    const res = await createTopupCheckoutAction(slug, pack.id, paymentMethod)
    setToppingUpPackId(null)

    if (!res.success) {
      toast.error(res.error || (lang === 'th' ? 'เกิดข้อผิดพลาดในการเชื่อมต่อระบบชำระเงิน' : 'Unable to start checkout'))
      return
    }
    if (res.simulated) {
      toast.success(res.message || (lang === 'th' ? `เติมเครดิต +${pack.credits} คิวเรียบร้อยแล้ว (โหมดทดสอบ)` : `Added +${pack.credits} credits`))
      await loadSummary()
      onUpdated?.()
      return
    }
    if (res.url) {
      window.location.assign(res.url)
    }
  }

  async function handleProCheckout() {
    setUpgradingPro(true)
    const res = await createProCheckoutAction(slug, billingCycle)
    setUpgradingPro(false)
    if (!res.success) {
      toast.error(res.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อ')
      return
    }
    if (res.simulated) {
      toast.success(lang === 'th' ? 'อัปเกรดเป็น PawSoon Pro เรียบร้อยแล้ว (โหมดทดสอบ)' : 'Upgraded to PawSoon Pro')
      await loadSummary()
      onUpdated?.()
      return
    }
    if (res.url) {
      window.location.assign(res.url)
    }
  }

  async function handlePortal() {
    const res = await createProPortalAction(slug)
    if (res.url) {
      window.location.assign(res.url)
    } else {
      toast.info(res.error || 'สามารถดูใบเสร็จได้เมื่อชำระผ่าน Stripe สำเร็จ')
    }
  }

  if (loading || !summary) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-10 text-center text-sm text-stone-500">
        {lang === 'th' ? 'กำลังโหลดข้อมูลเครดิตและบิลลิ่ง...' : 'Loading billing summary...'}
      </div>
    )
  }

  const isPro = summary.plan === 'pro'
  const monthlyPct = summary.monthly_quota > 0
    ? Math.min(100, Math.round((summary.used_this_month / summary.monthly_quota) * 100))
    : 0
  const isManualMode = summary.total_auto_remaining === 0 && summary.grace_remaining === 0

  return (
    <div className="space-y-6">
      {/* ROI Proof Card + Quota Overview */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card-lg space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-stone-900/8 dark:border-stone-100/8">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              <TrendingUp className="w-4 h-4" strokeWidth={1.75} />
              <span>{lang === 'th' ? `ยอดมัดจำที่ PawSoon ช่วยเก็บเดือน ${summary.quota_month}` : `Deposits Collected (${summary.quota_month})`}</span>
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                ฿{Number(summary.roi_deposit_total).toLocaleString()}
              </span>
              <span className="text-xs text-stone-500 dark:text-stone-400">
                {lang === 'th' ? `จาก ${summary.roi_verified_count} คิวที่ยืนยันแล้ว` : `from ${summary.roi_verified_count} verified bookings`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-medium border ${
                isPro
                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60'
                  : 'bg-[#FAF7F2] dark:bg-[#161412] text-stone-700 dark:text-stone-300 border-stone-900/12 dark:border-stone-100/12'
              }`}
            >
              {isPro ? 'PawSoon Pro' : lang === 'th' ? 'ฟรีตลอดชีพ' : 'Free Forever'}
            </span>
            {isPro && (
              <button
                type="button"
                onClick={handlePortal}
                className="h-9 px-3 rounded-xl border border-stone-900/12 dark:border-stone-100/12 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{lang === 'th' ? 'ใบเสร็จ Stripe' : 'Invoices'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3-Layer Balance Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[#FAF7F2]/80 dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-stone-500 dark:text-stone-400">
                {lang === 'th' ? 'โควตาฟรีรายเดือน' : 'Monthly Quota'}
              </span>
              <span className="font-mono font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                {summary.used_this_month} / {summary.monthly_quota}
              </span>
            </div>
            <div className="h-2 rounded-full bg-stone-900/10 dark:bg-stone-100/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-[width] duration-300"
                style={{ width: `${monthlyPct}%` }}
              />
            </div>
            <div className="text-xs text-stone-500">
              {lang === 'th' ? `คงเหลือ ${summary.monthly_remaining} คิว (รีเซ็ตทุกเดือน)` : `${summary.monthly_remaining} left (resets monthly)`}
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF7F2]/80 dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 p-4 space-y-1">
            <div className="text-xs text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'เครดิตที่เติมไว้ (ไม่หมดอายุ)' : 'Top-Up Credits (Never Expire)'}
            </div>
            <div className="text-2xl font-semibold font-heading tabular-nums text-[#C2410C] dark:text-[#FB923C]">
              {summary.credit_balance.toLocaleString()} <span className="text-xs font-normal text-stone-500">{lang === 'th' ? 'คิว' : 'queues'}</span>
            </div>
            <div className="text-xs text-stone-500">
              {lang === 'th' ? 'ตัดอัตโนมัติเมื่อโควตาเดือนนี้หมด' : 'Used after monthly quota'}
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF7F2]/80 dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 p-4 space-y-1">
            <div className="text-xs text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'Grace Buffer กันสะดุด' : 'Grace Buffer'}
            </div>
            <div className="text-2xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
              {summary.grace_remaining} <span className="text-xs font-normal text-stone-500">/ {summary.grace_limit}</span>
            </div>
            <div className="text-xs text-stone-500">
              {isManualMode
                ? (lang === 'th' ? 'โหมดปัจจุบัน: ร้านกดตรวจสลิปมือ' : 'Current: Manual slip review')
                : (lang === 'th' ? 'ลูกค้าจองต่อได้ตลอดไม่เคยโดนบล็อก' : 'Bookings are never blocked')}
            </div>
          </div>
        </div>

        {/* Smart Break-Even Advisor */}
        {summary.suggest_pro && (
          <div className="rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" strokeWidth={1.75} />
              <div className="text-xs sm:text-sm text-stone-800 dark:text-stone-200">
                <span className="font-semibold">
                  {lang === 'th' ? 'คำแนะนำจาก PawSoon:' : 'Smart Advisor:'}
                </span>{' '}
                {lang === 'th'
                  ? `เดือนนี้ร้านคุณใช้ไป ${summary.used_this_month} คิวแล้ว เปลี่ยนเป็นเหมา Pro ฿490/เดือน จะประหยัดกว่าการเติมเครดิตครับ`
                  : `You have used ${summary.used_this_month} queues this month. Switching to Pro (฿490/mo) saves money vs credits.`}
              </div>
            </div>
            <button
              type="button"
              onClick={handleProCheckout}
              className="h-9 px-4 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium cursor-pointer shrink-0"
            >
              {lang === 'th' ? 'เปลี่ยนเป็น Pro' : 'Switch to Pro'}
            </button>
          </div>
        )}
      </div>

      {/* Credit Top-Up Packs */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card-lg space-y-5">
        <div>
          <h3 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <QrCode className="w-4 h-4 text-stone-500" strokeWidth={1.5} />
            <span>{lang === 'th' ? 'เติมเครดิตตรวจสลิปออโต้ (ไม่มีวันหมดอายุ)' : 'Top Up Auto-Verify Credits (Never Expire)'}</span>
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {lang === 'th'
              ? 'สแกนจ่าย PromptPay QR หรือเลือกชำระด้วยบัตรผ่าน Stripe เครดิตเข้าทันทีเมื่อชำระสำเร็จ'
              : 'Scan PromptPay QR or pay by card via Stripe. Credits apply automatically once paid.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                pack.popular
                  ? 'bg-[#C2410C]/5 dark:bg-[#FB923C]/8 border-[#C2410C] dark:border-[#FB923C]'
                  : 'bg-[#FAF7F2]/70 dark:bg-[#161412] border-stone-900/10 dark:border-stone-100/10'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-stone-900 dark:text-stone-100">{pack.name}</span>
                  {pack.popular && (
                    <span className="px-2 py-0.5 rounded-full bg-[#C2410C] text-white text-[10px] font-semibold">
                      {lang === 'th' ? 'คุ้มสุด' : 'Best Value'}
                    </span>
                  )}
                </div>
                <div className="text-2xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                  ฿{pack.amountTHB}
                </div>
                <div className="text-xs text-stone-600 dark:text-stone-400">
                  +{pack.credits} {lang === 'th' ? 'คิว' : 'queues'} · {pack.pricePerQueue}/{lang === 'th' ? 'คิว' : 'q'}
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={toppingUpPackId !== null}
                  onClick={() => handleTopupCheckout(pack, 'promptpay')}
                  className={`w-full h-11 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                    pack.popular
                      ? 'bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white'
                      : 'bg-white dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 text-stone-900 dark:text-stone-100'
                  }`}
                >
                  {toppingUpPackId === `${pack.id}:promptpay` ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} />
                  ) : (
                    <QrCode className="w-4 h-4" strokeWidth={1.5} />
                  )}
                  <span>
                    {toppingUpPackId === `${pack.id}:promptpay`
                      ? (lang === 'th' ? 'กำลังเปิด Stripe...' : 'Opening Stripe...')
                      : (lang === 'th' ? `เติม ฿${pack.amountTHB}` : `Top up ฿${pack.amountTHB}`)}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={toppingUpPackId !== null}
                  onClick={() => handleTopupCheckout(pack, 'card')}
                  className="w-full text-xs text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200 underline-offset-2 hover:underline cursor-pointer disabled:opacity-50"
                >
                  {toppingUpPackId === `${pack.id}:card`
                    ? (lang === 'th' ? 'กำลังเปิดหน้าบัตร...' : 'Opening card checkout...')
                    : (lang === 'th' ? 'หรือชำระด้วยบัตร' : 'Or pay with card')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* PawSoon Pro Subscription Card */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-xl">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C]" strokeWidth={1.75} />
            <h3 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
              {PRO_PLAN.name} — {lang === 'th' ? 'เหมาะสำหรับร้านคิวแน่น (250+ คิว/เดือน)' : 'For busy shops (250+ queues/mo)'}
            </h3>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-stone-600 dark:text-stone-400">
            {[
              lang === 'th' ? `ตรวจสลิปออโต้ ${PRO_PLAN.quota.toLocaleString()} คิว/เดือน` : `${PRO_PLAN.quota.toLocaleString()} auto-slips/mo`,
              lang === 'th' ? 'ไม่จำกัดสาขา & ช่าง' : 'Unlimited branches & staff',
              lang === 'th' ? 'ยกเลิกได้ทุกเมื่อ' : 'Cancel anytime',
            ].map((feat) => (
              <span key={feat} className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-[#2DD4BF]" strokeWidth={2} />
                {feat}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <Tabs<'monthly' | 'yearly'>
            ariaLabel="Billing cycle"
            size="sm"
            value={billingCycle}
            onChange={setBillingCycle}
            items={[
              { id: 'monthly', label: `฿${PRO_PLAN.priceTHB}/ด.` },
              { id: 'yearly', label: `฿${PRO_PLAN.priceYearlyTHB.toLocaleString()}/ปี`, badge: '-2 ด.' },
            ]}
          />
          <button
            type="button"
            disabled={upgradingPro || isPro}
            onClick={handleProCheckout}
            className="h-11 px-5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
            <span>
              {isPro
                ? (lang === 'th' ? 'ใช้งาน Pro อยู่แล้ว' : 'Active Pro')
                : upgradingPro
                  ? '...'
                  : (lang === 'th' ? 'สมัคร PawSoon Pro' : 'Upgrade to Pro')}
            </span>
          </button>
        </div>
      </div>

      {/* Top-Up History */}
      {summary.topups.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card-lg space-y-3">
          <h3 className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100">
            {lang === 'th' ? 'ประวัติการเติมเครดิตล่าสุด' : 'Recent Credit Top-Ups'}
          </h3>
          <div className="divide-y divide-stone-900/8 dark:divide-stone-100/8 text-xs">
            {summary.topups.map((tp) => (
              <div key={tp.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-stone-900 dark:text-stone-100">+{tp.credits} คิว</span>
                  <span className="text-stone-400 ml-2 font-mono">{tp.created_at.slice(0, 10)}</span>
                </div>
                <span className="font-mono font-medium text-[#0F766E] dark:text-[#2DD4BF]">
                  ฿{Number(tp.amount_thb).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
