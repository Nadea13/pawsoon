'use client'

import Link from 'next/link'
import { ArrowLeft, ArrowRight, HelpCircle } from 'lucide-react'
import { NavbarControls } from '@/components/NavbarControls'
import { PawSoonLogo } from '@/components/PawSoonLogo'
import { PricingSection } from '@/components/PricingSection'
import { useLanguage } from '@/context/LanguageContext'

export default function PricingPage() {
  const { lang } = useLanguage()

  const faqs = [
    {
      q: lang === 'th' ? 'ถ้าใช้โควตาฟรี 30 คิว/เดือนหมดแล้ว ลูกค้าจะจองต่อได้ไหม?' : 'Can customers still book after the 30 free queues?',
      a: lang === 'th'
        ? 'จองได้ 100% ตลอดเวลาครับ PawSoon ไม่เคยบล็อกลูกค้า เมื่อหมดโควตาฟรี + เครดิต + Grace Buffer (+3 คิว) ระบบจะสลับเป็นโหมดร้านกดตรวจสลิปเองใน Dashboard จนกว่าคุณจะเติมเครดิตหรือขึ้นเดือนใหม่'
        : 'Yes, bookings are never blocked. After free quota, credits, and the +3 grace buffer, new slips switch to manual merchant review until you top up or next month begins.',
    },
    {
      q: lang === 'th' ? 'เครดิตที่เติมไว้มีวันหมดอายุไหม?' : 'Do top-up credits expire?',
      a: lang === 'th'
        ? 'ไม่มีวันหมดอายุครับ ใช้ได้ต่อเนื่องข้ามเดือน และระบบจะตัดโควตาฟรี 30 คิวของเดือนนั้นให้หมดก่อนเสมอค่อยเริ่มตัดเครดิต'
        : 'Never. Monthly free quota (30) is always used first before deducting your credit balance.',
    },
    {
      q: lang === 'th' ? 'ต้องผูกบัตรเครดิตไหม?' : 'Do I need a credit card?',
      a: lang === 'th'
        ? 'ไม่ต้องครับ เติมเครดิตได้ด้วยการสแกน PromptPay QR ในหน้าตั้งค่าร้าน ระบบตรวจสลิปเติมเครดิตให้ทันทีใน 10 วินาที'
        : 'No card required for Free or Top-Up credits — simply scan PromptPay QR inside Shop Settings.',
    },
  ]

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 font-sans antialiased flex flex-col">
      <header className="sticky top-0 z-40 h-16 border-b border-stone-900/8 dark:border-stone-100/8 bg-[#FAF7F2]/92 dark:bg-[#161412]/92 backdrop-blur-md">
        <div className="ps-container h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="shrink-0">
              <PawSoonLogo size="md" />
            </Link>
            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              <span>{lang === 'th' ? 'หน้าแรก' : 'Home'}</span>
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <NavbarControls />
            <Link
              href="/create-shop"
              className="h-10 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-medium inline-flex items-center gap-1.5"
            >
              <span>{lang === 'th' ? 'เปิดร้านฟรี' : 'Start Free'}</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 ps-container py-12 sm:py-16 space-y-14">
        <section className="text-center max-w-2xl mx-auto space-y-3">
          <h1 className="text-3xl sm:text-4xl font-semibold font-heading tracking-[-0.02em]">
            {lang === 'th' ? 'ใช้ฟรีได้จริง จ่ายเมื่อร้านคุ้ม' : 'Free to Start, Pay Only When It Pays Off'}
          </h1>
          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400">
            {lang === 'th'
              ? 'ไม่บังคับรายเดือน ไม่เคยบล็อกลูกค้าจอง เติมเครดิต PromptPay ได้ตั้งแต่ ฿99 ไม่มีวันหมดอายุ'
              : 'No forced subscriptions and never blocks bookings. Top up PromptPay credits starting at ฿99.'}
          </p>
        </section>

        <PricingSection />

        <section className="max-w-3xl mx-auto space-y-4">
          <h2 className="text-xl font-semibold font-heading text-center">
            {lang === 'th' ? 'คำถามที่พบบ่อย' : 'Frequently Asked Questions'}
          </h2>
          <div className="space-y-3">
            {faqs.map((faq) => (
              <div
                key={faq.q}
                className="rounded-2xl bg-white dark:bg-[#1E1B18] border border-stone-900/10 dark:border-stone-100/10 p-5 space-y-1.5"
              >
                <h3 className="text-sm font-semibold flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 text-[#C2410C] dark:text-[#FB923C] shrink-0 mt-0.5" strokeWidth={1.5} />
                  <span>{faq.q}</span>
                </h3>
                <p className="text-sm text-stone-600 dark:text-stone-400 pl-6">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
