'use client'

import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { CREDIT_PACKS, FREE_MONTHLY_QUOTA, PRO_PLAN } from '@/lib/billing'
import { useLanguage } from '@/context/LanguageContext'

export function PricingSection() {
  const { lang } = useLanguage()

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {/* 01. Free Forever */}
        <div className="rounded-2xl bg-white dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                <span className="font-mono tabular-nums">01</span>
                <span>{lang === 'th' ? 'ทุกคนเริ่มที่นี่' : 'Everyone starts here'}</span>
              </div>
              <h3 className="text-xl font-semibold font-heading text-stone-900 dark:text-stone-100">
                {lang === 'th' ? 'เริ่มต้นฟรี' : 'PawSoon Free'}
              </h3>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                  ฿0
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {lang === 'th' ? 'ต่อเดือน ตลอดชีพ' : 'per month, forever'}
                </span>
              </div>
            </div>

            <ul className="space-y-2.5 text-sm text-stone-600 dark:text-stone-300 border-t border-stone-900/8 dark:border-stone-100/8 pt-4">
              {[
                lang === 'th'
                  ? 'รับจองคิวและห้องพักไม่จำกัด'
                  : 'Unlimited grooming & boarding bookings',
                lang === 'th'
                  ? `ตรวจสลิปอัตโนมัติฟรี ${FREE_MONTHLY_QUOTA} คิว/เดือน`
                  : `${FREE_MONTHLY_QUOTA} free auto slip checks/month`,
                lang === 'th'
                  ? 'เกิน 30 คิวลูกค้ายังจองได้ (ร้านกดตรวจเอง)'
                  : 'After 30, bookings keep flowing (manual check)',
                lang === 'th'
                  ? '1 สาขา · สูงสุด 2 ช่าง'
                  : '1 branch · up to 2 staff',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/create-shop"
            className="h-11 px-4 rounded-xl bg-[#FAF7F2] dark:bg-[#1E1B18] border border-stone-900/12 dark:border-stone-100/12 hover:border-stone-900/25 dark:hover:border-stone-100/25 text-stone-900 dark:text-stone-100 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{lang === 'th' ? 'เริ่มเปิดร้านฟรี' : 'Start free'}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>

        {/* 02. Pay-As-You-Go Credits */}
        <div className="rounded-2xl bg-white dark:bg-[#161412] border-2 border-[#C2410C] dark:border-[#FB923C] p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono tabular-nums text-[#C2410C] dark:text-[#FB923C]">02</span>
                <span className="font-medium text-[#C2410C] dark:text-[#FB923C]">
                  {lang === 'th' ? 'เติมเพิ่มจากของฟรี' : 'Add-on to Free'}
                </span>
              </div>
              <h3 className="text-xl font-semibold font-heading text-stone-900 dark:text-stone-100">
                {lang === 'th' ? 'เติมเครดิตตามใช้จริง' : 'Top-up credits'}
              </h3>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                  {lang === 'th' ? 'เริ่ม ฿99' : 'From ฿99'}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {lang === 'th' ? 'ไม่มีวันหมดอายุ' : 'never expires'}
                </span>
              </div>
            </div>

            <div className="space-y-3 border-t border-stone-900/8 dark:border-stone-100/8 pt-4">
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                {lang === 'th'
                  ? `ยังคงได้ฟรี ${FREE_MONTHLY_QUOTA} คิว/เดือนเหมือนเดิม เติมเพิ่มเฉพาะเดือนที่คิวเยอะ ไม่ต้องผูกบัตร`
                  : `You keep your ${FREE_MONTHLY_QUOTA} free slips/month. Top up only when you need more, no card required.`}
              </p>

              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#1E1B18] border border-stone-900/8 dark:border-stone-100/8 divide-y divide-stone-900/8 dark:divide-stone-100/8 text-sm">
                {CREDIT_PACKS.map((pack) => (
                  <div key={pack.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-stone-800 dark:text-stone-200 tabular-nums">
                      {lang === 'th'
                        ? `฿${pack.amountTHB} ได้ ${pack.credits} คิว`
                        : `฿${pack.amountTHB} for ${pack.credits} slips`}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-stone-500 dark:text-stone-400">
                      {pack.pricePerQueue}/{lang === 'th' ? 'คิว' : 'slip'}
                    </span>
                  </div>
                ))}
              </div>

              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                {lang === 'th'
                  ? 'สแกน PromptPay เติมได้ในหน้าตั้งค่าร้าน แถมคิวสำรองฟรีอีก 3 คิวตอนเครดิตหมด ไม่ให้หน้างานสะดุด'
                  : 'Scan PromptPay inside Shop Settings. Includes 3 extra backup slip checks if your balance hits zero.'}
              </p>
            </div>
          </div>

          <Link
            href="/create-shop"
            className="h-11 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{lang === 'th' ? 'เปิดร้านฟรี เติมทีหลังได้' : 'Start free, top up anytime'}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>

        {/* 03. PawSoon Pro */}
        <div className="rounded-2xl bg-white dark:bg-[#161412] border border-stone-900/10 dark:border-stone-100/10 p-6 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
                <span className="font-mono tabular-nums">03</span>
                <span>{lang === 'th' ? 'คิว 250+/เดือน' : '250+ slips/month'}</span>
              </div>
              <h3 className="text-xl font-semibold font-heading text-stone-900 dark:text-stone-100">
                {lang === 'th' ? 'เหมาจ่ายรายเดือน (Pro)' : PRO_PLAN.name}
              </h3>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-semibold font-heading tabular-nums text-stone-900 dark:text-stone-100">
                  ฿{PRO_PLAN.priceTHB}
                </span>
                <span className="text-xs text-stone-500 dark:text-stone-400">
                  {lang === 'th'
                    ? `ต่อเดือน (รายปี ฿${PRO_PLAN.priceYearlyTHB.toLocaleString()})`
                    : `per month (฿${PRO_PLAN.priceYearlyTHB.toLocaleString()}/yr)`}
                </span>
              </div>
            </div>

            <ul className="space-y-2.5 text-sm text-stone-600 dark:text-stone-300 border-t border-stone-900/8 dark:border-stone-100/8 pt-4">
              {[
                lang === 'th'
                  ? `ตรวจสลิปอัตโนมัติ ${PRO_PLAN.quota.toLocaleString()} คิว/เดือน`
                  : `${PRO_PLAN.quota.toLocaleString()} auto slip checks/month`,
                lang === 'th'
                  ? 'ไม่จำกัดจำนวนสาขาและช่าง'
                  : 'Unlimited branches & staff',
                lang === 'th'
                  ? 'แจ้งเตือน LINE และบัตรคิวครบทุกฟีเจอร์'
                  : 'Full LINE alerts & Pet Pass',
                lang === 'th'
                  ? 'ยกเลิกหรือกลับเป็นฟรีได้ทุกเมื่อ'
                  : 'Cancel or return to Free anytime',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <Check className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <Link
            href="/create-shop"
            className="h-11 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white text-white dark:text-stone-900 text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{lang === 'th' ? 'เริ่มต้นใช้งาน' : 'Get started'}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {/* Plain-language decision guide */}
      <div className="rounded-xl bg-white/85 dark:bg-[#161412]/90 border border-stone-900/8 dark:border-stone-100/10 p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
        <div className="space-y-0.5">
          <div className="font-medium text-stone-900 dark:text-stone-100">
            {lang === 'th' ? 'คิวไม่เกิน 30 คิว/เดือน' : 'Up to 30 bookings/month'}
          </div>
          <div className="text-stone-600 dark:text-stone-400">
            {lang === 'th' ? 'ใช้ฟรี ฿0 ตลอดไป ไม่ต้องจ่ายอะไรเพิ่ม' : 'Stay on Free at ฿0 forever'}
          </div>
        </div>
        <div className="space-y-0.5 md:border-l md:border-stone-900/8 dark:md:border-stone-100/8 md:pl-4">
          <div className="font-medium text-stone-900 dark:text-stone-100">
            {lang === 'th' ? 'คิว 31 – 249 คิว/เดือน' : '31 – 249 bookings/month'}
          </div>
          <div className="text-stone-600 dark:text-stone-400">
            {lang === 'th' ? 'เติมเครดิตเริ่ม ฿99 เก็บไว้ใช้ได้ไม่มีหมดอายุ' : 'Top up from ฿99 with credits that never expire'}
          </div>
        </div>
        <div className="space-y-0.5 md:border-l md:border-stone-900/8 dark:md:border-stone-100/8 md:pl-4">
          <div className="font-medium text-stone-900 dark:text-stone-100">
            {lang === 'th' ? 'คิว 250+ คิว/เดือน หรือหลายสาขา' : '250+ bookings/month or multi-branch'}
          </div>
          <div className="text-stone-600 dark:text-stone-400">
            {lang === 'th' ? 'เหมาจ่าย Pro ฿490/เดือน คุ้มที่สุด' : 'Pro at ฿490/mo gives the best value'}
          </div>
        </div>
      </div>
    </div>
  )
}
