'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Check,
  CreditCard,
  Loader2,
  QrCode,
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
    <div className="ps-stack">
      {/* Unified Telemetry Bar (matching Dashboard) */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        {/* 1. Deposits Collected This Month */}
        <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
              {lang === 'th' ? 'ยอดมัดจำเดือนนี้' : 'Deposits This Month'}
            </div>
            <div className="text-2xl font-semibold text-stone-900 dark:text-stone-100 font-heading tabular-nums leading-tight mt-0.5">
              ฿{Number(summary.roi_deposit_total).toLocaleString()}
            </div>
          </div>
          <div className="flex sm:flex-col sm:items-end gap-1.5 sm:gap-0.5 shrink-0 text-xs tabular-nums">
            <span className="font-mono text-stone-400 dark:text-stone-500">
              {summary.quota_month}
            </span>
            <span className="text-stone-500 dark:text-stone-400">
              {lang === 'th' ? `${summary.roi_verified_count} คิวที่ยืนยัน` : `${summary.roi_verified_count} verified`}
            </span>
          </div>
        </div>

        {/* 2. Monthly Quota */}
        <div className="px-4 sm:px-5 py-3.5 border-b lg:border-b-0 lg:border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
              {lang === 'th' ? 'โควตารายเดือน' : 'Monthly Quota'}
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-semibold text-[#0F766E] dark:text-[#2DD4BF] font-heading tabular-nums leading-tight">
                {summary.monthly_remaining.toLocaleString()}
              </span>
              <span className="text-xs text-stone-400 dark:text-stone-500">
                {lang === 'th' ? 'คิว' : 'left'}
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
            <span className="text-xs font-mono font-medium tabular-nums text-[#0F766E] dark:text-[#2DD4BF]">
              {summary.used_this_month}/{summary.monthly_quota}
            </span>
            <div className="h-1.5 w-20 rounded-full bg-stone-900/8 dark:bg-stone-100/10 overflow-hidden" aria-hidden="true">
              <div
                className="h-full rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-[width] duration-300"
                style={{ width: `${monthlyPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 3. Top-Up Credits */}
        <div className="px-4 sm:px-5 py-3.5 border-r border-stone-900/8 dark:border-stone-100/8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
              {lang === 'th' ? 'เครดิตที่เติมไว้' : 'Top-Up Credits'}
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-semibold text-[#C2410C] dark:text-[#FB923C] font-heading tabular-nums leading-tight">
                {summary.credit_balance.toLocaleString()}
              </span>
              <span className="text-xs text-stone-400 dark:text-stone-500">
                {lang === 'th' ? 'คิว' : 'queues'}
              </span>
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-0.5 shrink-0 text-xs">
            <span className="text-stone-500 dark:text-stone-400">
              {lang === 'th' ? 'ไม่หมดอายุ' : 'Never expire'}
            </span>
            <span className="text-stone-400 dark:text-stone-500">
              {lang === 'th' ? 'ใช้ต่อจากโควตา' : 'Used after quota'}
            </span>
          </div>
        </div>

        {/* 4. Current Plan & Buffer Status */}
        <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-stone-500 dark:text-stone-400 text-xs font-medium truncate">
              {lang === 'th' ? 'แพ็กเกจปัจจุบัน' : 'Current Plan'}
            </div>
            <div className="text-lg font-semibold text-stone-900 dark:text-stone-100 font-heading leading-tight mt-1 truncate">
              {isPro ? 'PawSoon Pro' : lang === 'th' ? 'ฟรีตลอดชีพ' : 'Free Forever'}
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-1 shrink-0">
            {isPro ? (
              <button
                type="button"
                onClick={handlePortal}
                className="h-9 px-3 rounded-xl border border-stone-900/12 dark:border-stone-100/12 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-[#FAF7F2] dark:hover:bg-[#161412] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CreditCard className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>{lang === 'th' ? 'ใบเสร็จ Stripe' : 'Invoices'}</span>
              </button>
            ) : isManualMode ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60 text-xs font-medium whitespace-nowrap">
                {lang === 'th' ? 'โหมดตรวจมือ' : 'Manual mode'}
              </span>
            ) : (
              <span className="text-xs font-mono text-stone-500 dark:text-stone-400 tabular-nums whitespace-nowrap">
                {lang === 'th'
                  ? `สำรอง ${summary.grace_remaining}/${summary.grace_limit}`
                  : `Buffer ${summary.grace_remaining}/${summary.grace_limit}`}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Smart Break-Even Advisor (compact nudge banner matching Dashboard) */}
      {summary.suggest_pro && (
        <div className="rounded-2xl bg-teal-50/90 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm">
          <span className="text-teal-900 dark:text-teal-200">
            {lang === 'th'
              ? `เดือนนี้ร้านคุณใช้ไป ${summary.used_this_month} คิวแล้ว เปลี่ยนเป็นเหมา Pro ฿${PRO_PLAN.priceTHB}/เดือน จะประหยัดกว่าการเติมเครดิต`
              : `You have used ${summary.used_this_month} queues this month. Switching to Pro (฿${PRO_PLAN.priceTHB}/mo) saves money vs credits.`}
          </span>
          <button
            type="button"
            onClick={handleProCheckout}
            className="h-9 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-medium inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            {lang === 'th' ? 'เปลี่ยนเป็น Pro' : 'Switch to Pro'}
          </button>
        </div>
      )}

      {/* Credit Top-Up Packs */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card space-y-5">
        <div className="pb-4 border-b border-stone-900/8 dark:border-stone-100/8 flex items-center justify-between gap-3">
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {CREDIT_PACKS.map((pack) => (
            <div
              key={pack.id}
              className={`rounded-xl p-4 sm:p-5 border flex flex-col justify-between gap-4 ${
                pack.popular
                  ? 'bg-[#C2410C]/5 dark:bg-[#FB923C]/8 border-[#C2410C] dark:border-[#FB923C]'
                  : 'bg-[#FAF7F2]/70 dark:bg-[#161412]/70 border-stone-900/10 dark:border-stone-100/10'
              }`}
            >
              <div className="space-y-1">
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
                <div className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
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
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 ps-card flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-xl">
          <div>
            <h3 className="text-base font-semibold font-heading text-stone-900 dark:text-stone-100">
              {PRO_PLAN.name} — {lang === 'th' ? 'สำหรับร้านคิวแน่น (250+ คิว/เดือน)' : 'For busy shops (250+ queues/mo)'}
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              {lang === 'th' ? 'เหมาจ่ายรายเดือนหรือรายปี ยกเลิกได้ทุกเมื่อ' : 'Monthly or yearly billing, cancel anytime'}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-stone-600 dark:text-stone-400">
            {[
              lang === 'th' ? `ตรวจสลิปออโต้ ${PRO_PLAN.quota.toLocaleString()} คิว/เดือน` : `${PRO_PLAN.quota.toLocaleString()} auto-slips/mo`,
              lang === 'th' ? 'ไม่จำกัดสาขา & ช่าง' : 'Unlimited branches & staff',
              lang === 'th' ? 'ออกใบเสร็จผ่าน Stripe อัตโนมัติ' : 'Automatic Stripe invoices',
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
            <span>
              {isPro
                ? (lang === 'th' ? 'ใช้งาน Pro อยู่แล้ว' : 'Active Pro')
                : upgradingPro
                  ? (lang === 'th' ? 'กำลังเปิด Stripe...' : 'Opening...')
                  : (lang === 'th' ? 'สมัคร PawSoon Pro' : 'Upgrade to Pro')}
            </span>
          </button>
        </div>
      </div>

      {/* Top-Up History */}
      {summary.topups.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-stone-900/8 dark:border-stone-100/8 flex items-center justify-between">
            <h3 className="text-sm font-semibold font-heading text-stone-900 dark:text-stone-100">
              {lang === 'th' ? 'ประวัติการเติมเครดิตล่าสุด' : 'Recent Credit Top-Ups'}
            </h3>
            <span className="text-xs font-mono text-stone-400 dark:text-stone-500 tabular-nums">
              {summary.topups.length} {lang === 'th' ? 'รายการ' : 'items'}
            </span>
          </div>
          <div className="divide-y divide-stone-900/8 dark:divide-stone-100/8 text-sm">
            {summary.topups.map((tp) => (
              <div
                key={tp.id}
                className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF7F2]/60 dark:hover:bg-[#161412]/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-medium text-stone-900 dark:text-stone-100 tabular-nums">
                    +{tp.credits} {lang === 'th' ? 'คิว' : 'queues'}
                  </span>
                  <span className="text-xs text-stone-400 dark:text-stone-500 font-mono tabular-nums">
                    {tp.created_at.slice(0, 10)}
                  </span>
                </div>
                <span className="font-mono text-sm font-medium text-[#0F766E] dark:text-[#2DD4BF] tabular-nums">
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
