// lib/association/routes.ts
export type AssocRouteStatus = 'ready' | 'planned' | 'api';

export type AssocRouteGroupId =
  | 'entry'
  | 'public'
  | 'management'
  | 'finance'
  | 'reports'
  | 'api';

export interface AssocRouteItem {
  id: string;
  label: string;
  path: string;
  desc: string;
  status: AssocRouteStatus;
  shareable?: boolean;
  requiresAssociation?: boolean;
  needsSlug?: boolean;
  needsMemberId?: boolean;
  external?: boolean;
  roleHint?: string;
}

export interface AssocRouteGroup {
  id: AssocRouteGroupId;
  title: string;
  subtitle: string;
  items: AssocRouteItem[];
}

export const ASSOC_PRE_SETUP_CHECKLIST = [
  {
    step: '01',
    title: 'ชื่อสมาคม/ชมรม และชื่อย่อเอกสาร',
    detail:
      'เตรียมชื่อเต็มภาษาไทย, ภาษาอังกฤษ (ถ้ามี) และตัวย่อสำหรับหัวใบเสร็จ/ทะเบียน',
  },
  {
    step: '02',
    title: 'ชื่อลิงก์ URL Slug (ภาษาอังกฤษ)',
    detail:
      'ใช้ตัวพิมพ์เล็ก ตัวเลข และขีดกลาง เช่น sisaket-retired-police',
  },
  {
    step: '03',
    title: 'ไฟล์โลโก้สมาคม (PNG / WebP)',
    detail:
      'แนะนำพื้นโปร่งใส ขนาดไม่เกิน 512×512 px (อัปโหลดเข้า assoc-assets ≤ 4 MB)',
  },
  {
    step: '04',
    title: 'รายชื่อกรรมการและตราประทับ',
    detail:
      'ประธาน/นายก, เหรัญญิก, เลขานุการ และไฟล์ตราประทับสำหรับรายงาน A4',
  },
  {
    step: '05',
    title: 'ข้อบังคับเงินรายปีและสวัสดิการ',
    detail:
      'ชื่อเรียกเงิน (เช่น เงินฝากเพื่อสงเคราะห์ล่วงหน้า), อัตราต่อปี และปี พ.ศ. เริ่มเก็บ',
  },
] as const;

export const ASSOC_ROUTE_GROUPS: AssocRouteGroup[] = [
  {
    id: 'entry',
    title: 'หน้ากลาง เริ่มต้น และสร้างสมาคม',
    subtitle: 'เส้นทางเข้าสู่ระบบ จอง URL Slug และจัดการแพ็กเกจใช้งาน',
    items: [
      {
        id: 'hub',
        label: 'หน้ากลางรวมสมาคม & จอง Slug',
        path: '/smartassociation',
        desc: 'หน้ากลาง Multi-tenant สำหรับสร้างสมาคมใหม่และสลับเข้าจัดการทุกสมาคมที่สังกัด',
        status: 'ready',
      },
      {
        id: 'onboarding',
        label: 'วิซาร์ดสร้างสมาคม / ชมรมใหม่',
        path: '/smartassociation/onboarding',
        desc: 'ตั้งค่าชื่อสมาคม URL Slug กองทุนตั้งต้น และธีมสี 4 สีครั้งแรก',
        status: 'ready',
      },
      {
        id: 'pricing',
        label: 'แพ็กเกจและราคา (Free / Pro)',
        path: '/smartassociation/pricing',
        desc: 'Free ใช้ได้ครบทุกฟีเจอร์จำกัด 20 คน • Pro รายเดือน 550 ฿ / รายปี 4,950 ฿',
        status: 'ready',
      },
      {
        id: 'welcome',
        label: 'ประตูตรวจสิทธิ์อัตโนมัติ',
        path: '/welcome?app=association',
        desc: 'จุดรับลิงก์จากการ์ดหน้าแรก niivaa.com เพื่อเปิด Workspace และแผน Free ให้ผู้ใช้ใหม่',
        status: 'ready',
      },
      {
        id: 'login',
        label: 'เข้าสู่ระบบ SmartAssociation',
        path: '/login?app=association',
        desc: 'หน้าลงชื่อเข้าใช้ด้วย Google หรืออีเมล พร้อมแจ้งเตือนกรณีเปิดผ่าน LINE',
        status: 'ready',
      },
      {
        id: 'signup',
        label: 'สมัครบัญชี NiiVaa ID',
        path: '/signup?app=association',
        desc: 'สำหรับผู้ดูแลสมาคมใหม่ที่ยังไม่เคยมีบัญชีในแพลตฟอร์ม NiiVaa',
        status: 'ready',
      },
    ],
  },
  {
    id: 'public',
    title: 'หน้าเว็บสาธารณะและลิงก์แชร์สมาชิก',
    subtitle: 'หน้าเปิดสาธารณะสำหรับให้สมาชิกดูข่าวสารและสมัครออนไลน์ผ่าน LINE',
    items: [
      {
        id: 'public-home',
        label: 'หน้าแรกสาธารณะของสมาคม',
        path: '/a/[slug]',
        desc: 'แสดงแบนเนอร์ กิจกรรม โลโก้ ธีมสีของสมาคม และช่องทางติดต่อ',
        status: 'ready',
        shareable: true,
        requiresAssociation: true,
        needsSlug: true,
        external: true,
      },
      {
        id: 'public-register',
        label: 'ฟอร์มสมัครสมาชิกออนไลน์',
        path: '/a/[slug]/register',
        desc: 'กรอกข้อมูลสมาชิก ผู้รับประโยชน์ 2 ลำดับ ตรวจเลข 13 หลัก และยินยอม PDPA',
        status: 'ready',
        shareable: true,
        requiresAssociation: true,
        needsSlug: true,
        external: true,
      },
    ],
  },
  {
    id: 'management',
    title: 'บริหารจัดการหลังบ้านรายสมาคม ([slug])',
    subtitle: 'เปิดแยกแท็บได้หลายสมาคมพร้อมกันโดยข้อมูลไม่ปนกัน',
    items: [
      {
        id: 'dashboard',
        label: 'แดชบอร์ดจัดการสมาคม',
        path: '/smartassociation/[slug]/dashboard',
        desc: 'ภาพรวมตัวชี้วัดและทางลัดไปยังทุกเมนูประจำวันของคณะกรรมการ',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
      },
      {
        id: 'settings-profile',
        label: 'ตั้งค่าข้อมูลสมาคม & ธีม 4 สี',
        path: '/smartassociation/[slug]/settings/profile',
        desc: 'แก้ไขข้อมูลองค์กร ที่อยู่ กรรมการลงนาม โลโก้ ตราประทับ และชุดสีประจำสมาคม',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / PRESIDENT',
      },
      {
        id: 'settings-banners',
        label: 'Banner Studio (แบนเนอร์กิจกรรม)',
        path: '/smartassociation/[slug]/settings/banners',
        desc: 'สร้างแบนเนอร์จากแม่แบบหรืออัปโหลดภาพ 1600×400 px พร้อมตั้งเวลาแสดงผล',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / PRESIDENT / SECRETARY',
      },
      {
        id: 'settings-roles',
        label: 'จัดการสิทธิ์กรรมการ & ผู้ดูแล',
        path: '/smartassociation/[slug]/settings/roles',
        desc: 'เพิ่ม/ระงับสิทธิ์และกำหนดบทบาท ADMIN, PRESIDENT, TREASURER, SECRETARY, REGISTRAR, AUDITOR',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN (ดูรายชื่อ: กรรมการตามสิทธิ์)',
      },
      {
        id: 'members',
        label: 'ทะเบียนสมาชิก & ผู้รับประโยชน์',
        path: '/smartassociation/[slug]/members',
        desc: 'อนุมัติผู้สมัคร PENDING ออกเลขสมาชิก แก้ไขผู้รับประโยชน์ 1–2 และสถานะเลื่อนสิทธิ์',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'STAFF (จำกัดแก้ไขตามสิทธิ์)',
      },
    ],
  },
  {
    id: 'finance',
    title: 'การเงิน การบัญชี และสวัสดิการ',
    subtitle: 'กำหนดชื่อเรียกเงินตามข้อบังคับ และเตรียมระบบรับ–จ่ายรายปี',
    items: [
      {
        id: 'finance-categories',
        label: 'หมวดรายรับ–รายจ่าย & อัตราเงิน',
        path: '/smartassociation/[slug]/finance/categories',
        desc: 'ตั้งชื่อเรียกเงินรายปี อัตราเงินฝาก ปีเริ่มเก็บ และเพิ่มหมวดรายรับ–รายจ่ายเองได้',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER',
      },
      {
        id: 'finance-settings',
        label: 'ตั้งค่าบัญชีธนาคาร ค่าธรรมเนียม & ยอดยกมา',
        path: '/smartassociation/[slug]/finance/settings',
        desc: 'จัดการ bank_accounts, ผูก association_bank_accounts, ตั้งอัตราค่าบำรุงรายปี พ.ศ. และยอดยกมา Day-0',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER',
      },
      {
        id: 'finance-transactions-new',
        label: 'บันทึกรับ–จ่าย / ฝาก–ถอน / โอน',
        path: '/smartassociation/[slug]/finance/transactions/new',
        desc: 'ฟอร์มเดียวครบ 6 โหมด ออกเลข RC-/PV-/TR-/ADJ- พร้อมอัปโหลดหลักฐานและพรีวิวผลกระทบยอด',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER',
      },
      {
        id: 'finance-receipts',
        label: 'ทะเบียนใบเสร็จรับเงิน & พิมพ์ A4',
        path: '/smartassociation/[slug]/finance/receipts',
        desc: 'ค้นหาใบเสร็จรับเงิน RC- พิมพ์ต้นฉบับ/สำเนา/2 ใบต่อ A4 และยกเลิกตาม Audit Trail',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER (ดู: กรรมการตามสิทธิ์)',
      },
      {
        id: 'finance-vouchers',
        label: 'ทะเบียนใบสำคัญจ่าย (PV-) & พิมพ์ A4',
        path: '/smartassociation/[slug]/finance/vouchers',
        desc: 'สร้างร่างใบขอเบิก แนบรูปบิลร้านค้า อนุมัติลงบัญชีรายจ่ายอัตโนมัติ และพิมพ์ A4',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER (ร่าง: SECRETARY)',
      },
      {
        id: 'finance-cashbook',
        label: 'บัญชีบันทึกรับ–จ่าย (Cashbook)',
        path: '/smartassociation/[slug]/finance/cashbook',
        desc: 'สมุดเงินสด 3 ช่อง เงินฝากธนาคาร สรุปแยกหมวดหมู่ ส่งออก CSV และพิมพ์ A4 แนวนอน',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER (ดู: กรรมการตามสิทธิ์)',
      },
      {
        id: 'finance-daily-report',
        label: 'รายงานเงินคงเหลือประจำวัน',
        path: '/smartassociation/[slug]/finance/daily-report',
        desc: 'กระทบยอด 2 ฝั่ง (Diff = 0.00) ปิดงวดล็อกวัน เทียบสมุดคู่ฝาก และพิมพ์ A4 พร้อมกรรมการเก็บรักษาเงิน',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER (ดู: กรรมการตามสิทธิ์)',
      },
      {
        id: 'finance-transactions',
        label: 'ทะเบียนรายการรับ–จ่ายทั้งหมด',
        path: '/smartassociation/[slug]/finance/transactions',
        desc: 'ค้นหา กรอง ลงบัญชีฉบับร่าง ยกเลิกพร้อม Audit Trail และส่งออก CSV',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        roleHint: 'ADMIN / TREASURER (ดู: กรรมการตามสิทธิ์)',
      },
      {
        id: 'dues-deposits',
        label: 'รับชำระเงินฝาก/ค่าบำรุงรายปี (Matrix)',
        path: '/smartassociation/[slug]/dues/deposits',
        desc: 'ตารางรับเงินรายปีแบบ Matrix รองรับจ่ายล่วงหน้าหลายปีและออกใบเสร็จอัตโนมัติ',
        status: 'planned',
        requiresAssociation: true,
        needsSlug: true,
      },
      {
        id: 'dues-welfare',
        label: 'บันทึกจ่ายสวัสดิการสมาชิก',
        path: '/smartassociation/[slug]/dues/welfare',
        desc: 'บันทึกเยี่ยมไข้ เงินช่วยเหลือ และเงินสงเคราะห์ พร้อมดึงชื่อผู้มีสิทธิ์ปัจจุบัน',
        status: 'planned',
        requiresAssociation: true,
        needsSlug: true,
      },
    ],
  },
  {
    id: 'reports',
    title: 'รายงานสถิติ และศูนย์พิมพ์เอกสาร A4',
    subtitle: 'รองรับฟอนต์ TH SarabunPSK / IT๙ พร้อมปุ่มสลับเลขอารบิก–เลขไทย',
    items: [
      {
        id: 'print-dues-register',
        label: 'พิมพ์ A4: ทะเบียนชำระเงินรายปี',
        path: '/smartassociation/[slug]/print/dues-register',
        desc: 'โลโก้ เลขสมาชิก ชื่อ-สกุล โทร อายุปีปัจจุบัน ยอดชำระ วันที่ และผู้ลงนาม',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        external: true,
      },
      {
        id: 'print-member-welfare',
        label: 'พิมพ์ A4: รายงานเงินฝาก & สวัสดิการรายบุคคล',
        path: '/smartassociation/[slug]/print/member-welfare/[memberId]',
        desc: 'ประวัติชำระแยกปี พ.ศ. ผู้รับประโยชน์ 1–2 และรายการสวัสดิการที่เคยได้รับ',
        status: 'ready',
        requiresAssociation: true,
        needsSlug: true,
        needsMemberId: true,
      },
      {
        id: 'reports-overview',
        label: 'รายงานภาพรวมและสถิติชมรม',
        path: '/smartassociation/[slug]/reports/overview',
        desc: 'การ์ด KPI ช่วงอายุ % การชำระเงินปีปัจจุบัน และกราฟรายรับ–รายจ่ายแยกหมวด',
        status: 'planned',
        requiresAssociation: true,
        needsSlug: true,
      },
      {
        id: 'reports-annual-dues',
        label: 'รายงานสรุปชำระเงินรายปี (Export Excel)',
        path: '/smartassociation/[slug]/reports/annual-dues',
        desc: 'กรองตามปี พ.ศ. สถานะค้างชำระ/ชำระแล้ว และส่งออกไฟล์ตารางสำหรับกรรมการ',
        status: 'planned',
        requiresAssociation: true,
        needsSlug: true,
      },
    ],
  },
  {
    id: 'api',
    title: 'API และโครงสร้างภายใน',
    subtitle: 'เส้นทางหลังบ้านสำหรับอัปโหลดไฟล์และตรวจสอบความถูกต้องของข้อมูล',
    items: [
      {
        id: 'api-upload',
        label: 'POST /api/association/upload',
        path: '/api/association/upload',
        desc: 'รับไฟล์ PNG/JPG/WebP ≤ 4 MB เข้า Supabase Storage bucket assoc-assets ตามสิทธิ์บทบาท',
        status: 'api',
      },
    ],
  },
];

export function resolveAssocRouteDisplayPath(
  item: AssocRouteItem,
  slug?: string | null
): string {
  if (item.needsSlug && slug) {
    return item.path.replace('[slug]', slug);
  }
  return item.path;
}

export function resolveAssocRouteHref(
  item: AssocRouteItem,
  options: { slug?: string | null; hasCompletedAssoc: boolean }
): string | null {
  if (item.status !== 'ready') return null;
  if (item.requiresAssociation && !options.hasCompletedAssoc) return null;
  if (item.needsMemberId) {
    return options.slug
      ? `/smartassociation/${options.slug}/members`
      : null;
  }
  if (item.needsSlug) {
    return options.slug ? item.path.replace('[slug]', options.slug) : null;
  }
  return item.path;
}