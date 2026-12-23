// lib/association/plans.ts
export type AssocPlanTier = 'FREE' | 'PRO';
export type AssocBillingCycle = 'MONTHLY' | 'YEARLY';
export type AssocPlanCode = 'FREE' | 'PRO_MONTHLY' | 'PRO_YEARLY';

export const ASSOC_APP_ID = 'e5555555-5555-5555-5555-555555555555';
export const ASSOC_SERVICE_CODE = 'SMART_ASSOCIATION';

export const ASSOC_PLAN_IDS: Record<AssocPlanCode, string> = {
  FREE: 'e5555555-0001-4000-8000-000000000001',
  PRO_MONTHLY: 'e5555555-0002-4000-8000-000000000002',
  PRO_YEARLY: 'e5555555-0003-4000-8000-000000000003',
};

export const FREE_MEMBER_LIMIT = 20;
export const PRO_MONTHLY_PRICE = 550;
export const PRO_YEARLY_PRICE = 4950;
export const PRO_YEARLY_FULL_PRICE = PRO_MONTHLY_PRICE * 12; // 6,600
export const PRO_YEARLY_SAVINGS = PRO_YEARLY_FULL_PRICE - PRO_YEARLY_PRICE; // 1,650
export const PRO_YEARLY_EQUIV_MONTHLY = PRO_YEARLY_PRICE / 12; // 412.50
export const PRO_YEARLY_DISCOUNT_PERCENT = Math.round(
  (PRO_YEARLY_SAVINGS / PRO_YEARLY_FULL_PRICE) * 100
); // 25%

export interface AssocPlanDefinition {
  id: string;
  code: AssocPlanCode;
  tier: AssocPlanTier;
  name: string;
  priceThb: number;
  billingLabel: string;
  maxMembers: number | null; // null = ไม่จำกัด
  badge?: string;
}

export const ASSOC_PLANS: Record<AssocPlanCode, AssocPlanDefinition> = {
  FREE: {
    id: ASSOC_PLAN_IDS.FREE,
    code: 'FREE',
    tier: 'FREE',
    name: 'Free',
    priceThb: 0,
    billingLabel: 'ฟรีตลอดการใช้งาน',
    maxMembers: FREE_MEMBER_LIMIT,
  },
  PRO_MONTHLY: {
    id: ASSOC_PLAN_IDS.PRO_MONTHLY,
    code: 'PRO_MONTHLY',
    tier: 'PRO',
    name: 'Pro (รายเดือน)',
    priceThb: PRO_MONTHLY_PRICE,
    billingLabel: 'บาท / เดือน',
    maxMembers: null,
  },
  PRO_YEARLY: {
    id: ASSOC_PLAN_IDS.PRO_YEARLY,
    code: 'PRO_YEARLY',
    tier: 'PRO',
    name: 'Pro (รายปี)',
    priceThb: PRO_YEARLY_PRICE,
    billingLabel: 'บาท / ปี',
    maxMembers: null,
    badge: `ประหยัด ${PRO_YEARLY_SAVINGS.toLocaleString('th-TH')} บาท (${PRO_YEARLY_DISCOUNT_PERCENT}%)`,
  },
};

export const ASSOC_FEATURE_ROWS: Array<{
  label: string;
  free: string;
  pro: string;
}> = [
  {
    label: 'จำนวนสมาชิกปกติ (Active) ในทะเบียน',
    free: `สูงสุด ${FREE_MEMBER_LIMIT} คน`,
    pro: 'ไม่จำกัดจำนวนสมาชิก',
  },
  {
    label: 'หน้าเว็บสาธารณะสมาคม /a/[slug] และ Banner Studio',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
  {
    label: 'ตั้งค่าธีมสี 4 สี, โลโก้ และตราประทับ',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
  {
    label: 'ฟอร์มสมัครออนไลน์ + ผู้รับประโยชน์ 2 ลำดับ + PDPA',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
  {
    label: 'การเก็บเลขบัตร 13 หลักแยกสิทธิ์ตาม PDPA',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
  {
    label: 'ตั้งค่าหมวดรายรับ–รายจ่าย และสวัสดิการตามข้อบังคับ',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
  {
    label: 'รายงานพิมพ์ A4 (TH SarabunPSK / IT๙ สลับเลขไทย)',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
  {
    label: 'จัดการสิทธิ์เจ้าหน้าที่หลายบทบาท (RBAC)',
    free: 'ใช้ได้ครบ',
    pro: 'ใช้ได้ครบ',
  },
];