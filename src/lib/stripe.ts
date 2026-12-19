import type { PlanType } from '@/types/database'

export interface PricingPlan {
  id: PlanType
  name: string
  tagline: string
  priceTHB: number
  priceYearlyTHB: number
  quota: number
  popular?: boolean
  merchantsCount: string
  branchesCount: string
  staffCount: string
  lineSetup: string
  overageRate: string
  supportTier: string
  features: string[]
}

export const PRICING_PLANS: Record<string, PricingPlan> = {
  basic: {
    id: 'basic',
    name: 'PawSoon Basic',
    tagline: 'เหมาะสำหรับร้านอาบน้ำหรือโฮมบอร์ดดิ้งขนาดเล็กเริ่มต้นทดลองระบบ',
    priceTHB: 0,
    priceYearlyTHB: 0,
    quota: 30,
    merchantsCount: '1 ร้านเพ็ทแคร์',
    branchesCount: '1 สาขา',
    staffCount: '1 ช่าง / พี่เลี้ยง',
    lineSetup: 'ตั้งค่าและเชื่อม LINE ด้วยตนเอง',
    overageRate: 'อัปเกรดเพื่อเพิ่มคิว',
    supportTier: 'Standard Support',
    features: [
      'รองรับ 1 ร้านค้า',
      'รองรับ 1 สาขา',
      'รองรับช่างอาบน้ำ / พี่เลี้ยง 1 ท่าน',
      'โควตารองรับ 30 คิว/เดือน',
      'ปฏิทินจองอาบน้ำ & รับฝาก 24 ชม.',
      'Dashboard จัดการคิวน้อง Real-time',
      'Standard Support',
    ],
  },
  professional: {
    id: 'professional',
    name: 'PawSoon Grooming',
    tagline: 'เหมาะสำหรับร้านอาบน้ำ-ตัดขน หรือโรงแรมแมว 1-2 สาขา',
    priceTHB: 790,
    priceYearlyTHB: 7900,
    quota: 500,
    merchantsCount: '1 ร้านเพ็ทแคร์',
    branchesCount: 'สูงสุด 2 สาขา',
    staffCount: 'สูงสุด 5 ช่าง / พี่เลี้ยง',
    lineSetup: 'ทีมงานตั้งค่า & เชื่อม LINE OA ให้',
    overageRate: '0.60 บาท / คิว',
    supportTier: 'Standard Support (LINE Official)',
    features: [
      'รองรับ 1 ร้านค้า',
      'รองรับสูงสุด 2 สาขา',
      'รองรับช่างกรูมมิ่ง / พี่เลี้ยงสูงสุด 5 ท่าน',
      'โควตารองรับ 500 คิว/เดือน',
      'แยกบัญชีพร้อมเพย์รายสาขา',
      'ทีมงานช่วยตั้งค่า & เชื่อมต่อ LINE OA ให้พร้อมใช้',
      'ปฏิทินจองอาบน้ำ & ห้องพัก 24 ชม.',
      'Dashboard จัดการคิว Real-time',
    ],
  },
  business: {
    id: 'business',
    name: 'PawSoon Hotel & Spa',
    tagline: 'โรงแรมสัตว์เลี้ยง & เพ็ทสปา 2-5 สาขา ที่มีทีมช่างและพี่เลี้ยงหลายคน',
    priceTHB: 1590,
    priceYearlyTHB: 15900,
    quota: 1500,
    popular: true,
    merchantsCount: 'สูงสุด 2 ร้านค้า',
    branchesCount: 'สูงสุด 5 สาขา',
    staffCount: 'สูงสุด 20 ช่าง / พี่เลี้ยง',
    lineSetup: 'ทีมงานตั้งค่า & เชื่อม LINE OA ให้',
    overageRate: '0.50 บาท / คิว',
    supportTier: 'Priority Support',
    features: [
      'รองรับสูงสุด 2 ร้านค้า',
      'รองรับสูงสุด 5 สาขา',
      'รองรับช่างกรูมมิ่ง / พี่เลี้ยงสูงสุด 20 ท่าน',
      'โควตารองรับ 1,500 คิว/เดือน',
      'แยกบัญชีพร้อมเพย์รายสาขา',
      'ทีมงานช่วยตั้งค่า & เชื่อมต่อ LINE OA ให้พร้อมใช้',
      'ปฏิทินจองอาบน้ำ & ห้องฝากเลี้ยง Real-time',
      'Priority Support ดูแลระบบระดับพิเศษ',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: 'PawSoon Pet Resort',
    tagline: 'เชนโรงแรมสัตว์เลี้ยง / แฟรนไชส์เพ็ทช็อป ไร้ข้อจำกัดสาขาและทีมงาน',
    priceTHB: 3990,
    priceYearlyTHB: 39900,
    quota: 5000,
    merchantsCount: 'ไม่จำกัด (Unlimited)',
    branchesCount: 'ไม่จำกัด (Unlimited)',
    staffCount: 'ไม่จำกัด (Unlimited)',
    lineSetup: 'Setup LINE OA + Rich Menu + บัตรคิวน้องครบวงจร',
    overageRate: '0.40 บาท / คิว',
    supportTier: 'Dedicated VIP Support (กลุ่ม LINE ส่วนตัว)',
    features: [
      'ไม่จำกัดจำนวนร้านค้า (Unlimited Shops)',
      'ไม่จำกัดจำนวนสาขา (Unlimited Branches)',
      'ไม่จำกัดช่างกรูมมิ่ง / พี่เลี้ยง (Unlimited Staff)',
      'โควตารองรับ 5,000 คิว/เดือน',
      'แยกบัญชีพร้อมเพย์อิสระตามสาขา/ร้าน',
      'Dashboard รวมทุกสาขาแบบ Real-time',
      'Setup LINE OA + Rich Menu + Pet Pass ครบวงจร',
      'Dedicated VIP Support',
    ],
  },
}
