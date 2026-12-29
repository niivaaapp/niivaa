// lib/association/theme-presets.ts
import type { AssociationTheme } from './theme-utils';

export type AssocType = 'RETIRED' | 'EXECUTIVE' | 'ALUMNI' | 'CLUB' | 'GENERAL';
export type LogoBgMode = 'TRANSPARENT' | 'WHITE_CIRCLE' | 'WHITE_ROUNDED';
export type FundCategory =
  | 'GENERAL'
  | 'WELFARE'
  | 'ACTIVITY'
  | 'DONATION'
  | 'SCHOLARSHIP'
  | 'RESERVE';
export type AssocRole =
  | 'ADMIN'
  | 'PRESIDENT'
  | 'TREASURER'
  | 'SECRETARY'
  | 'AUDITOR'
  | 'REGISTRAR'
  | 'MEMBER';

export interface ThemePreset extends AssociationTheme {
  key: string;
  labelTh: string;
  descTh: string;
  textPrimary: string;
  textModal: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    key: 'niivaa-midnight',
    labelTh: 'NiiVaa Midnight Teal',
    descTh: 'ค่ามาตรฐาน โทนน้ำเงินเข้ม–เขียวมิ้นต์',
    bgPrimary: '#0a1128',
    bgModal: '#002B49',
    borderAccent: '#98FB98',
    btnPrimary: '#008080',
    textPrimary: '#FFFFFF',
    textModal: '#FFFFFF',
  },
  {
    key: 'royal-navy-amber',
    labelTh: 'Royal Navy & Amber',
    descTh: 'เหมาะกับสมาคมข้าราชการ / ผู้บริหาร',
    bgPrimary: '#0B1528',
    bgModal: '#102A43',
    borderAccent: '#F5B041',
    btnPrimary: '#0E7490',
    textPrimary: '#FFFFFF',
    textModal: '#FFFFFF',
  },
  {
    key: 'emerald-heritage',
    labelTh: 'Emerald Heritage',
    descTh: 'เหมาะกับสมาคมศิษย์เก่า / การกุศล',
    bgPrimary: '#071A1A',
    bgModal: '#0D2F2F',
    borderAccent: '#5EEAD4',
    btnPrimary: '#0F766E',
    textPrimary: '#FFFFFF',
    textModal: '#FFFFFF',
  },
  {
    key: 'deep-ocean-cyan',
    labelTh: 'Deep Ocean Cyan',
    descTh: 'ทันสมัย โปร่งตา คมชัดบนหน้าจอมือถือ',
    bgPrimary: '#061326',
    bgModal: '#0D253F',
    borderAccent: '#38BDF8',
    btnPrimary: '#0284C7',
    textPrimary: '#FFFFFF',
    textModal: '#FFFFFF',
  },
];

export const ASSOC_TYPE_OPTIONS: Array<{
  value: AssocType;
  labelTh: string;
  hintTh: string;
}> = [
  {
    value: 'RETIRED',
    labelTh: 'สมาคมข้าราชการบำนาญ',
    hintTh: 'เน้นกองทุนสวัสดิการสงเคราะห์และกิจกรรมสังสรรค์',
  },
  {
    value: 'EXECUTIVE',
    labelTh: 'สมาคมผู้บริหารสถานศึกษา/องค์กร',
    hintTh: 'เน้นประชุมใหญ่ (AGM) ศึกษาดูงาน และงานมุทิตาจิต',
  },
  {
    value: 'ALUMNI',
    labelTh: 'สมาคมศิษย์เก่า',
    hintTh: 'เน้นทุนการศึกษา เงินบริจาค และงานคืนสู่เหย้า',
  },
  {
    value: 'CLUB',
    labelTh: 'ชมรม / กลุ่มไม่จดทะเบียน',
    hintTh: 'ตัดฟิลด์เลขทะเบียน ส.ค.4 เป็นตัวเลือกเสริม',
  },
  {
    value: 'GENERAL',
    labelTh: 'สมาคมทั่วไป',
    hintTh: 'โครงสร้างกองทุนมาตรฐาน ปรับเพิ่มเองได้ภายหลัง',
  },
];

export const FUND_PRESETS_BY_TYPE: Record<
  AssocType,
  Array<{
    code: string;
    name_th: string;
    fund_category: FundCategory;
    is_restricted: boolean;
  }>
> = {
  RETIRED: [
    { code: 'GEN', name_th: 'เงินทุนบริหารทั่วไป', fund_category: 'GENERAL', is_restricted: false },
    { code: 'WEL', name_th: 'กองทุนสวัสดิการสงเคราะห์สมาชิก', fund_category: 'WELFARE', is_restricted: true },
    { code: 'ACT', name_th: 'เงินกิจกรรมและทัศนศึกษา', fund_category: 'ACTIVITY', is_restricted: false },
    { code: 'DON', name_th: 'เงินบริจาคเพื่อสาธารณประโยชน์', fund_category: 'DONATION', is_restricted: true },
  ],
  EXECUTIVE: [
    { code: 'GEN', name_th: 'เงินทุนบริหารสมาคม', fund_category: 'GENERAL', is_restricted: false },
    { code: 'AGM', name_th: 'เงินจัดประชุมใหญ่และมุทิตาจิต', fund_category: 'ACTIVITY', is_restricted: false },
    { code: 'WEL', name_th: 'กองทุนสวัสดิการและเยี่ยมไข้', fund_category: 'WELFARE', is_restricted: true },
    { code: 'RES', name_th: 'เงินทุนสำรองสมาคม', fund_category: 'RESERVE', is_restricted: true },
  ],
  ALUMNI: [
    { code: 'GEN', name_th: 'เงินทุนบริหารทั่วไป', fund_category: 'GENERAL', is_restricted: false },
    { code: 'SCH', name_th: 'กองทุนทุนการศึกษา', fund_category: 'SCHOLARSHIP', is_restricted: true },
    { code: 'DON', name_th: 'เงินบริจาคพัฒนาสถาบัน', fund_category: 'DONATION', is_restricted: true },
    { code: 'ACT', name_th: 'เงินจัดงานคืนสู่เหย้าและกิจกรรม', fund_category: 'ACTIVITY', is_restricted: false },
  ],
  CLUB: [
    { code: 'GEN', name_th: 'เงินกองกลางชมรม', fund_category: 'GENERAL', is_restricted: false },
    { code: 'ACT', name_th: 'เงินกิจกรรม/สังสรรค์', fund_category: 'ACTIVITY', is_restricted: false },
  ],
  GENERAL: [
    { code: 'GEN', name_th: 'เงินทุนบริหารทั่วไป', fund_category: 'GENERAL', is_restricted: false },
    { code: 'WEL', name_th: 'กองทุนสวัสดิการสมาชิก', fund_category: 'WELFARE', is_restricted: true },
    { code: 'ACT', name_th: 'เงินโครงการและกิจกรรม', fund_category: 'ACTIVITY', is_restricted: false },
    { code: 'DON', name_th: 'เงินบริจาค', fund_category: 'DONATION', is_restricted: true },
  ],
};

export const BANNER_TEMPLATES = [
  {
    key: 'welcome-default',
    labelTh: 'ต้อนรับมาตรฐาน',
    defaultBadge: 'ยินดีต้อนรับสู่พอร์ทัลสมาชิก',
    defaultTitle: 'ศูนย์รวมข่าวสาร กิจกรรม และบริการสมาชิก',
    defaultSubtitle:
      'ตรวจสอบสถานะสมาชิก ลงทะเบียนกิจกรรม และติดตามความโปร่งใสได้ตลอด 24 ชั่วโมง',
    defaultCta: 'สมัครสมาชิกออนไลน์',
  },
  {
    key: 'agm-formal',
    labelTh: 'ประชุมใหญ่สามัญ (AGM)',
    defaultBadge: 'ประชุมใหญ่สามัญประจำปี',
    defaultTitle: 'ขอเชิญสมาชิกร่วมประชุมใหญ่สามัญประจำปี',
    defaultSubtitle:
      'รับฟังรายงานผลการดำเนินงาน งบการเงินประจำปี และร่วมกำหนดทิศทางสมาคม',
    defaultCta: 'ลงทะเบียนเข้าร่วม',
  },
  {
    key: 'study-trip',
    labelTh: 'ทัศนศึกษา / ศึกษาดูงาน',
    defaultBadge: 'กิจกรรมพิเศษ',
    defaultTitle: 'โครงการศึกษาดูงานและทัศนศึกษาประจำปี',
    defaultSubtitle: 'เปิดรับสมัครแล้ววันนี้ พร้อมแจ้งกำหนดการและยืนยันสิทธิ์ออนไลน์',
    defaultCta: 'ดูรายละเอียดกิจกรรม',
  },
  {
    key: 'dues-reminder',
    labelTh: 'แจ้งชำระค่าบำรุง',
    defaultBadge: 'ค่าบำรุงสมาชิก',
    defaultTitle: 'เปิดรับชำระค่าบำรุงสมาชิกประจำปี',
    defaultSubtitle:
      'แนบสลิปและรับใบเสร็จรับเงินอิเล็กทรอนิกส์พร้อม QR Code ตรวจสอบได้ทันที',
    defaultCta: 'ชำระค่าบำรุง',
  },
  {
    key: 'retirement',
    labelTh: 'งานมุทิตาจิต / แสดงความยินดี',
    defaultBadge: 'มุทิตาจิต',
    defaultTitle: 'ร่วมแสดงมุทิตาจิตแด่ผู้เกษียณอายุราชการ',
    defaultSubtitle: 'เชิดชูเกียรติและร้อยใจเป็นหนึ่งเดียวในวาระแห่งความภาคภูมิใจ',
    defaultCta: 'ร่วมลงชื่อและเข้าร่วมงาน',
  },
] as const;

export const THAI_BANKS = [
  { code: 'KTB', name: 'ธนาคารกรุงไทย (KTB)' },
  { code: 'SCB', name: 'ธนาคารไทยพาณิชย์ (SCB)' },
  { code: 'KBANK', name: 'ธนาคารกสิกรไทย (KBANK)' },
  { code: 'BBL', name: 'ธนาคารกรุงเทพ (BBL)' },
  { code: 'BAAC', name: 'ธ.ก.ส. (BAAC)' },
  { code: 'GSB', name: 'ธนาคารออมสิน (GSB)' },
  { code: 'TTB', name: 'ธนาคารทีทีบี (TTB)' },
  { code: 'BAY', name: 'ธนาคารกรุงศรีอยุธยา (BAY)' },
] as const;

/** คำนวณ Relative Luminance และ Contrast Ratio (WCAG) */
function luminance(hex: string): number {
  const trimmed = hex.trim();
  const safe = /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed.slice(1) : '0a1128';
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(safe.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = luminance(hexA);
  const l2 = luminance(hexB);
  return (
    Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) /
    100
  );
}

export function isDarkBackground(hex: string): boolean {
  return luminance(hex) < 0.22;
}

/** ใช้ขณะกำลังพิมพ์ (onChange) ไม่ตัดขีดกลางท้ายคำ และคืนค่าเตือนเมื่อพิมพ์อักขระต้องห้าม */
export function normalizeSlugInput(input: string): {
  value: string;
  hadInvalid: boolean;
} {
  const lowered = input.toLowerCase();
  const hadInvalid = /[^a-z0-9\s-]/.test(lowered);
  const value = lowered
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 60);

  return { value, hadInvalid };
}

/** ใช้ตอนออกจากช่อง (onBlur) กดสร้างอัตโนมัติ หรือก่อนส่งบันทึก */
export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}