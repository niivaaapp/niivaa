// lib/association/staff-types.ts
export const ASSOC_ROLE_VALUES = [
  'ADMIN',
  'PRESIDENT',
  'TREASURER',
  'SECRETARY',
  'REGISTRAR',
  'AUDITOR',
  'MEMBER',
] as const;

export type AssocStaffRole = (typeof ASSOC_ROLE_VALUES)[number];

export interface RoleMeta {
  labelTh: string;
  labelEn: string;
  summaryTh: string;
  permissions: string[];
  badgeClass: string;
  sortOrder: number;
}

export const ROLE_META: Record<AssocStaffRole, RoleMeta> = {
  ADMIN: {
    labelTh: 'ผู้ดูแลระบบ',
    labelEn: 'ADMIN',
    summaryTh: 'สิทธิ์สูงสุดของสมาคม เพิ่ม/แก้สิทธิ์กรรมการและตั้งค่าได้ทั้งหมด',
    permissions: [
      'จัดการสิทธิ์กรรมการ (association_memberships)',
      'ตั้งค่าข้อมูลสมาคม ธีม แบนเนอร์ และวาระกรรมการ',
      'จัดการทะเบียนสมาชิก การเงินทุกหมวด และแบบสำรวจ',
      'อ่าน/แก้ไขบันทึกผู้ตรวจสอบ (สร้างรายการใหม่ไม่ได้)',
    ],
    badgeClass: 'border-amber-400/70 bg-amber-950/90 text-amber-100',
    sortOrder: 1,
  },
  PRESIDENT: {
    labelTh: 'นายกสมาคม',
    labelEn: 'PRESIDENT',
    summaryTh: 'บริหารภาพรวม ตั้งค่าสมาคม และแก้ไข/อนุมัติเอกสารการเงิน',
    permissions: [
      'แก้ไขข้อมูลสมาคม ธีม แบนเนอร์ กิจกรรม และวาระกรรมการ',
      'ดูข้อมูลทุกส่วนรวมถึงข้อมูลอ่อนไหว (จัดการผู้รับประโยชน์อ่อนไหวได้)',
      'แก้ไข/อนุมัติเอกสารการเงิน (เพิ่ม/ลบฉบับร่างไม่ได้)',
      'ดูรายชื่อสิทธิ์กรรมการทั้งหมด (เพิ่ม/แก้สิทธิ์ไม่ได้)',
    ],
    badgeClass: 'border-sky-400/70 bg-sky-950/90 text-sky-100',
    sortOrder: 2,
  },
  TREASURER: {
    labelTh: 'เหรัญญิก',
    labelEn: 'TREASURER',
    summaryTh: 'ดูแลระบบการเงิน บัญชีธนาคาร ค่าบำรุง ใบเสร็จ และสวัสดิการ',
    permissions: [
      'จัดการหมวดหมู่ กองทุน บัญชีธนาคาร แผนค่าบำรุง รายรับ–รายจ่าย',
      'จัดทำงบดุลรายวัน สัญญากู้ ใบสำคัญจ่าย ใบเสร็จ และภาษีหัก ณ ที่จ่าย',
      'จัดการใบแจ้งค่าบำรุงและบันทึกจ่ายสวัสดิการ',
      'ดูทะเบียนสมาชิกและข้อมูลอ่อนไหว (ดูรายชื่อกรรมการอื่นไม่ได้)',
    ],
    badgeClass: 'border-emerald-400/70 bg-emerald-950/90 text-emerald-100',
    sortOrder: 3,
  },
  SECRETARY: {
    labelTh: 'เลขานุการ',
    labelEn: 'SECRETARY',
    summaryTh: 'ดูแลงานสารบรรณ แบนเนอร์ กิจกรรม และใบสำคัญจ่าย',
    permissions: [
      'แก้ไขข้อมูลสมาคม แบนเนอร์ กิจกรรม และลงทะเบียนกิจกรรม',
      'จัดการใบสำคัญจ่าย และยื่นบันทึกคำร้องสวัสดิการ',
      'ดูข้อมูลการเงิน ทะเบียนสมาชิกพื้นฐาน และรายชื่อกรรมการ',
      'ไม่สามารถแก้ไขข้อมูลสมาชิกหลักหรือสิทธิ์กรรมการ',
    ],
    badgeClass: 'border-teal-400/70 bg-teal-950/90 text-teal-100',
    sortOrder: 4,
  },
  REGISTRAR: {
    labelTh: 'นายทะเบียน',
    labelEn: 'REGISTRAR',
    summaryTh: 'จัดการทะเบียนสมาชิก ผู้รับประโยชน์ และใบแจ้งค่าบำรุง',
    permissions: [
      'เพิ่ม/แก้ไขทะเบียนสมาชิก ผู้รับประโยชน์ และข้อมูลอ่อนไหวสมาชิก',
      'จัดการใบแจ้งค่าบำรุง ลงทะเบียนกิจกรรม และออก/แก้ใบเสร็จ',
      'ยื่นบันทึกคำร้องสวัสดิการ และดูหมวดหมู่การเงิน',
      'ดูรายชื่อสิทธิ์กรรมการทั้งหมด (เพิ่ม/แก้สิทธิ์ไม่ได้)',
    ],
    badgeClass: 'border-cyan-400/70 bg-cyan-950/90 text-cyan-100',
    sortOrder: 5,
  },
  AUDITOR: {
    labelTh: 'ผู้ตรวจสอบบัญชี',
    labelEn: 'AUDITOR',
    summaryTh: 'ตรวจสอบเอกสารการเงินและเขียนบันทึกผู้ตรวจสอบ',
    permissions: [
      'สร้างและแก้ไขบันทึกผู้ตรวจสอบ (auditor_notes)',
      'อ่านเอกสารการเงิน งบดุล Log เอกสาร และทะเบียนสมาชิกพื้นฐาน',
      'ไม่เห็นข้อมูลอ่อนไหวและแก้ไขสิทธิ์กรรมการไม่ได้',
      'ดูรายชื่อสิทธิ์กรรมการทั้งหมด',
    ],
    badgeClass: 'border-blue-400/70 bg-blue-950/90 text-blue-100',
    sortOrder: 6,
  },
  MEMBER: {
    labelTh: 'สมาชิกทั่วไป',
    labelEn: 'MEMBER',
    summaryTh: 'เห็นเฉพาะข้อมูลส่วนตัวของตนเอง (ไม่เข้าเมนูหลังบ้านกรรมการ)',
    permissions: [
      'ดูข้อมูลสมาชิก ใบเสร็จ ใบแจ้งค่าบำรุง และประวัติของตนเอง',
      'เข้าใช้หน้าหลังบ้านเฉพาะกรรมการไม่ได้',
    ],
    badgeClass: 'border-slate-400/50 bg-slate-900 text-slate-200',
    sortOrder: 7,
  },
};

/** role ที่อนุญาตให้อ่านรายชื่อกรรมการทั้งหมดตาม RLS memberships_read */
export const STAFF_VIEW_ROLES: readonly AssocStaffRole[] = [
  'ADMIN',
  'PRESIDENT',
  'SECRETARY',
  'AUDITOR',
  'REGISTRAR',
];

export function isAssocStaffRole(value: string): value is AssocStaffRole {
  return (ASSOC_ROLE_VALUES as readonly string[]).includes(value);
}

export interface StaffListItem {
  userId: string;
  email: string;
  displayName: string;
  role: AssocStaffRole;
  isActive: boolean;
  lastSignInAt: string | null;
  linkedMemberId: string | null;
  linkedMemberNo: string | null;
  linkedMemberName: string | null;
  linkedMemberStatus: string | null;
}

export interface LinkableMemberOption {
  id: string;
  memberNo: string | null;
  fullName: string;
  email: string | null;
  status: string;
  userId: string | null;
}

export interface StaffActionResult {
  ok: boolean;
  message?: string;
  warning?: string;
  error?: string;
}

export function compareMemberNo(a?: string | null, b?: string | null): number {
  const sa = (a ?? '').trim();
  const sb = (b ?? '').trim();
  if (!sa && !sb) return 0;
  if (!sa) return 1;
  if (!sb) return -1;
  return sa.localeCompare(sb, 'th', { numeric: true, sensitivity: 'base' });
}