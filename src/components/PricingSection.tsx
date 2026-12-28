'use client'

import Link from 'next/link'
import { ArrowRight, Check, QrCode, Sparkles, Zap } from 'lucide-react'
import { CREDIT_PACKS, FREE_MONTHLY_QUOTA, PRO_PLAN } from '@/lib/billing'
import { useLanguage } from '@/context/LanguageContext'

export function PricingSection() {
  const { lang } = useLanguage()

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
      {/* 1. Free Forever */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-6 sm:p-7 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E] dark:text-[#2DD4BF]">
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{lang === 'th' ? 'เริ่มต้นฟรีตลอดชีพ' : 'Start Free Forever'}</span>
            </div>
            <h3 className="text-xl font-semibold font-heading text-stone-900 dark:text-stone-100">
              {lang === 'th' ? 'PawSoon Free' : 'PawSoon Free'}
            </h3>
            <div className="flex items-baseline gap-1 pt-1">
              <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">฿0</span>
              <span className="text-xs text-stone-500">{lang === 'th' ? '/ ตลอดไป' : '/ forever'}</span>
            </div>
          </div>

          <ul className="space-y-2.5 text-sm text-stone-600 dark:text-stone-300">
            {[
              lang === 'th' ? `ตรวจสลิปออโต้ฟรี ${FREE_MONTHLY_QUOTA} คิว/เดือน` : `${FREE_MONTHLY_QUOTA} free auto-slips/month`,
              lang === 'th' ? 'รองรับอาบน้ำ-ตัดขน และรับฝากสัตว์เลี้ยง' : 'Grooming & Pet Boarding included',
              lang === 'th' ? 'ไม่เคยบล็อกลูกค้าจอง (เกินโควตาตรวจมือ)' : 'Never blocks bookings (manual fallback)',
              lang === 'th' ? '1 สาขา · สูงสุด 2 ช่าง' : '1 branch · up to 2 staff',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" strokeWidth={2} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <Link
          href="/create-shop"
          className="h-11 px-4 rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 text-stone-900 dark:text-stone-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>{lang === 'th' ? 'เริ่มเปิดร้านฟรี' : 'Start Free'}</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>
      </div>

      {/* 2. Pay-As-You-Go Credits */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border-2 border-[#C2410C] dark:border-[#FB923C] p-6 sm:p-7 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C2410C] dark:text-[#FB923C]">
              <QrCode className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{lang === 'th' ? 'ยอดนิยม · ไม่ต้องผูกบัตร' : 'Popular · No Card Needed'}</span>
            </div>
            <h3 className="text-xl font-semibold font-heading text-stone-900 dark:text-stone-100">
              {lang === 'th' ? 'เติมเครดิตตามใช้จริง' : 'Pay-As-You-Go Credits'}
            </h3>
            <div className="flex items-baseline gap-1 pt-1">
              <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                {lang === 'th' ? 'เริ่ม ฿99' : 'From ฿99'}
              </span>
              <span className="text-xs text-stone-500">{lang === 'th' ? 'ไม่มีวันหมดอายุ' : 'never expires'}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#161412] border border-stone-900/8 dark:border-stone-100/8 divide-y divide-stone-900/8 dark:divide-stone-100/8 text-sm">
            {CREDIT_PACKS.map((pack) => (
              <div key={pack.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="font-medium text-stone-800 dark:text-stone-200">
                  ฿{pack.amountTHB} → {pack.credits} {lang === 'th' ? 'คิว' : 'queues'}
                </span>
                <span className="text-xs font-mono text-stone-500">{pack.pricePerQueue}/{lang === 'th' ? 'คิว' : 'q'}</span>
              </div>
            ))}
          </div>

          <p className="text-xs text-stone-500 dark:text-stone-400">
            {lang === 'th'
              ? 'สแกนจ่าย PromptPay QR ในหน้าตั้งค่าร้าน เติมปุ๊บใช้ได้ปั๊บ พร้อม Grace Buffer ฟรี +3 คิวกันสะดุด'
              : 'Pay via PromptPay QR inside Shop Settings. Includes +3 free grace buffer.'}
          </p>
        </div>

        <Link
          href="/create-shop"
          className="h-11 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>{lang === 'th' ? 'เปิดร้านแล้วเติมเมื่อพร้อม' : 'Create Shop & Top Up Later'}</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>
      </div>

      {/* 3. PawSoon Pro */}
      <div className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-6 sm:p-7 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-stone-400">
              <Zap className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{lang === 'th' ? 'สำหรับร้านคิวแน่น 250+/เดือน' : 'For Busy Shops (250+/mo)'}</span>
            </div>
            <h3 className="text-xl font-semibold font-heading text-stone-900 dark:text-stone-100">
              {PRO_PLAN.name}
            </h3>
            <div className="flex items-baseline gap-1 pt-1">
              <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                ฿{PRO_PLAN.priceTHB}
              </span>
              <span className="text-xs text-stone-500">
                {lang === 'th' ? `/เดือน (รายปี ฿${PRO_PLAN.priceYearlyTHB.toLocaleString()})` : `/mo (฿${PRO_PLAN.priceYearlyTHB.toLocaleString()}/yr)`}
              </span>
            </div>
          </div>

          <ul className="space-y-2.5 text-sm text-stone-600 dark:text-stone-300">
            {[
              lang === 'th' ? `ตรวจสลิปออโต้ ${PRO_PLAN.quota.toLocaleString()} คิว/เดือน` : `${PRO_PLAN.quota.toLocaleString()} auto-slips/month`,
              lang === 'th' ? 'ไม่จำกัดจำนวนสาขา & ช่าง' : 'Unlimited branches & staff',
              lang === 'th' ? 'แจ้งเตือน LINE & บัตรคิวอัตโนมัติครบ' : 'Full LINE alerts & Pet Pass',
              lang === 'th' ? 'ยกเลิกหรือสลับกลับฟรีได้ทุกเมื่อ' : 'Cancel anytime with zero lock-in',
            ].map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" strokeWidth={2} />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <Link
          href="/create-shop"
          className="h-11 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
        >
          <span>{lang === 'th' ? 'เริ่มต้นใช้งาน' : 'Get Started'}</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </Link>
      </div>
    </div>
  )
}
