// ============================================================================
// NiiVaa SmartSchool — Central Navigation, Search & RBAC Registry
// ศูนย์กลางรายการหน้าเว็บ คำค้นภาษาไทย บทบาท และสิทธิ์เข้าถึง (ใช้ได้ทั้ง Server และ Client)
// ============================================================================

export type PermissionKey =
    | 'admin.settings'      // ตั้งค่าโรงเรียน และโครงสร้างบริหาร/งานย่อย
    | 'admin.users'         // สร้างบัญชีครู และกำหนดสิทธิ์ผู้ใช้งาน
    | 'planning.create'     // ครูทั่วไป: ขออนุญาตดำเนินโครงการ / ติดตามโครงการ
    | 'planning.manage'     // งานแผนงาน: นำเข้าโครงการ-กิจกรรม และบริหารแผนทั้งโรงเรียน
    | 'procurement.manage'  // งานพัสดุ: ขอซื้อขอจ้าง, 6 เอกสาร, ว 119, ราคากลาง, นำเข้ารายการพัสดุ
    | 'inventory.manage'    // ควบคุมพัสดุ: บัญชีวัสดุ และทะเบียนคุมทรัพย์สิน/ครุภัณฑ์
    | 'travel.use'          // ครูทั่วไป: ขอไปราชการ, แบบ 8708 / บก.111, ยืมเงินเดินทาง
    | 'loans.manage'        // งานคุมเงินยืม: ทะเบียนคุมเงินยืม และสร้าง/พิมพ์ด้านหลังสัญญายืม
    | 'finance.operate'     // งานการเงิน: รับ-จ่าย, รายงานประจำวัน, สมุดเงินสด, ทะเบียนคุม, ภาษี, นำส่ง
    | 'finance.settings'    // ตั้งค่าการเงิน: บัญชีเงินฝาก, ประเภทเงิน, ยอดยกมาตั้งต้น
    | 'hr.manage'           // งานบุคคล: แดชบอร์ดบุคลากร และนำเข้าบุคลากร
    | 'print_center.use'    // ศูนย์กลางการสั่งพิมพ์ (PDF / Print Out)

export type NavGroupId =
    | 'planning'
    | 'procurement'
    | 'travel_loans'
    | 'finance'
    | 'hr'
    | 'tools'
    | 'admin'
    | 'general'
    | 'academic'
    | 'broadcasting'

export type RolePresetCode =
    | 'SCHOOL_ADMIN'
    | 'DIRECTOR'
    | 'TEACHER'
    | 'PLAN_OFFICER'
    | 'PROCUREMENT_OFFICER'
    | 'FINANCE_OFFICER'
    | 'HR_OFFICER'

export interface NavGroupMeta {
    id: NavGroupId
    title: string
    enTitle: string
    description: string
    iconName:
    | 'FileText'
    | 'ShoppingBag'
    | 'Plane'
    | 'DollarSign'
    | 'Users'
    | 'Printer'
    | 'Settings'
    | 'Briefcase'
    | 'BookOpen'
    | 'Radio'
    /** โทนสีตามอัตลักษณ์ NiiVaa (น้ำเงินเข้ม / เขียวอมฟ้า / ไซอัน / เขียวมิ้นต์ / เหลืองอำพัน) */
    accentColor: 'emerald' | 'teal' | 'cyan' | 'sky' | 'amber' | 'blue'
    defaultHref?: string
    comingSoon?: boolean
    order: number
}

export interface NavPageItem {
    id: string
    groupId: NavGroupId
    subGroup: string
    title: string
    shortTitle?: string
    description: string
    href: string
    /** คำค้นภาษาไทย/รหัสแบบฟอร์ม สำหรับช่องค้นหาเข้าถึงตรง */
    keywords: string[]
    permission: PermissionKey
    /** แสดงในแถบทางลัดด้านบนหน้าหลัก */
    isQuickAction?: boolean
    /** true = เป็นงานปลายทางที่มี [id] ซึ่งต้องเข้าไปเลือกโครงการ/ใบคำขอจากหน้าทะเบียนนี้ก่อน */
    requiresItemSelection?: boolean
    /** ระบุชื่อเอกสารย่อยที่อยู่ภายใน (แสดงเป็นคำแนะนำใต้ผลค้นหา) */
    selectionHint?: string
}

export interface RolePresetMeta {
    code: RolePresetCode
    label: string
    description: string
    permissions: PermissionKey[]
}

export interface PermissionMeta {
    key: PermissionKey
    groupLabel: string
    label: string
    description: string
}

// ============================================================================
// 1. คำอธิบายสิทธิ์ทั้งหมด (ใช้สร้างตารางติ๊กสิทธิ์ในหน้า /smartschool/users)
// ============================================================================

export const ALL_PERMISSIONS: PermissionMeta[] = [
    { key: 'planning.create', groupLabel: 'แผนงาน', label: 'ขออนุญาตโครงการ / ติดตามงาน', description: 'สร้างบันทึกขออนุญาตโครงการ ประมาณการค่าใช้จ่าย และติดตามสถานะ' },
    { key: 'planning.manage', groupLabel: 'แผนงาน', label: 'บริหารแผนและนำเข้าโครงการ', description: 'นำเข้าแผนปฏิบัติการ โครงการ-กิจกรรม และกำกับดูแลทั้งโรงเรียน' },
    { key: 'procurement.manage', groupLabel: 'พัสดุ', label: 'จัดซื้อจัดจ้าง / ว 119 / ราคากลาง', description: 'ทำรายงานขอซื้อขอจ้าง, 6 เอกสาร, ตรวจรับ, ว 119, ก่อสร้าง และนำเข้าคลังพัสดุ' },
    { key: 'inventory.manage', groupLabel: 'พัสดุ', label: 'บัญชีวัสดุและทะเบียนทรัพย์สิน', description: 'จัดการบัญชีวัสดุ รับ-จ่าย-คงเหลือ ทะเบียนครุภัณฑ์ และป้ายรหัส' },
    { key: 'travel.use', groupLabel: 'ไปราชการและเงินยืม', label: 'ขอไปราชการและเบิกแบบ 8708', description: 'สร้างบันทึกขอไปราชการ สัญญายืมเงิน และทำรายงานขอเบิก 8708 / บก.111' },
    { key: 'loans.manage', groupLabel: 'ไปราชการและเงินยืม', label: 'ทะเบียนคุมเงินยืม', description: 'ดูทะเบียนคุมเงินยืม สร้างสัญญายืม และพิมพ์ด้านหลังสัญญายืม' },
    { key: 'finance.operate', groupLabel: 'การเงินและบัญชี', label: 'ปฏิบัติงานการเงินและรายงานบัญชี', description: 'บันทึกรับ-จ่าย, รายงานประจำวัน, สมุดเงินสด, ทะเบียนคุม, ภาษี, นำส่ง และขอจ่าย' },
    { key: 'finance.settings', groupLabel: 'การเงินและบัญชี', label: 'ตั้งค่าบัญชี ประเภทเงิน และยอดยกมา', description: 'ตั้งค่าบัญชีเงินฝาก จับคู่รหัส ตั้งค่าประเภทเงิน และกรอกยอดยกมาตั้งต้น' },
    { key: 'hr.manage', groupLabel: 'งานบุคคล', label: 'จัดการข้อมูลบุคลากร (HR)', description: 'เพิ่ม แก้ไข ลบ และนำเข้าข้อมูลครูและบุคลากร' },
    { key: 'print_center.use', groupLabel: 'เครื่องมือกลาง', label: 'ศูนย์กลางการสั่งพิมพ์ (Print Center)', description: 'เลือกชุดเอกสารและสั่งพิมพ์ PDF / กระดาษในคลิกเดียว' },
    { key: 'admin.settings', groupLabel: 'ผู้ดูแลระบบโรงเรียน', label: 'ตั้งค่าโรงเรียนและโครงสร้างบริหาร', description: 'ตั้งค่าข้อมูลสถานศึกษา และนำเข้า/แก้ไขโครงสร้างกลุ่มบริหารและงานย่อย' },
    { key: 'admin.users', groupLabel: 'ผู้ดูแลระบบโรงเรียน', label: 'จัดการบัญชีผู้ใช้และกำหนดสิทธิ์', description: 'สร้างบัญชีครู กำหนดบทบาท และปรับสิทธิ์เข้าถึงรายบุคคล' }
]

export const ALL_PERMISSION_KEYS: PermissionKey[] = ALL_PERMISSIONS.map(p => p.key)

// ============================================================================
// 2. ชุดบทบาทสำเร็จรูป (Role Presets) — รองรับให้แอดมินเลือก 1 คลิกแล้วปรับเพิ่มรายคนได้
// ============================================================================

export const ROLE_PRESETS: Record<RolePresetCode, RolePresetMeta> = {
    SCHOOL_ADMIN: {
        code: 'SCHOOL_ADMIN',
        label: 'ผู้ดูแลระบบโรงเรียน (Admin)',
        description: 'เข้าถึงได้ทุกระบบ รวมถึงตั้งค่าโรงเรียน โครงสร้างบริหาร และกำหนดสิทธิ์ผู้ใช้งาน',
        permissions: [...ALL_PERMISSION_KEYS]
    },
    DIRECTOR: {
        code: 'DIRECTOR',
        label: 'ผู้อำนวยการ / ผู้บริหาร',
        description: 'ติดตามโครงการ การเงิน พัสดุ บุคลากร รายงาน และศูนย์กลางการสั่งพิมพ์ทุกส่วน',
        permissions: [
            'planning.create',
            'planning.manage',
            'procurement.manage',
            'inventory.manage',
            'travel.use',
            'loans.manage',
            'finance.operate',
            'hr.manage',
            'print_center.use'
        ]
    },
    TEACHER: {
        code: 'TEACHER',
        label: 'ครู / ผู้รับผิดชอบกิจกรรม',
        description: 'ขออนุญาตโครงการ ติดตามงานของตน ขอไปราชการ/แบบ 8708 และศูนย์การพิมพ์',
        permissions: ['planning.create', 'travel.use', 'print_center.use']
    },
    PLAN_OFFICER: {
        code: 'PLAN_OFFICER',
        label: 'เจ้าหน้าที่งานแผนงาน',
        description: 'นำเข้าและบริหารแผนปฏิบัติการ โครงการ-กิจกรรม และติดตามงบประมาณ',
        permissions: ['planning.create', 'planning.manage', 'travel.use', 'print_center.use']
    },
    PROCUREMENT_OFFICER: {
        code: 'PROCUREMENT_OFFICER',
        label: 'เจ้าหน้าที่พัสดุ / หัวหน้าเจ้าหน้าที่',
        description: 'จัดซื้อจัดจ้าง 6 เอกสาร ว 119 ราคากลาง บัญชีวัสดุ และทะเบียนครุภัณฑ์',
        permissions: ['planning.create', 'procurement.manage', 'inventory.manage', 'travel.use', 'print_center.use']
    },
    FINANCE_OFFICER: {
        code: 'FINANCE_OFFICER',
        label: 'เจ้าหน้าที่การเงินและบัญชี',
        description: 'บันทึกบัญชี รายงานประจำวัน สมุดเงินสด ทะเบียนคุมเงินยืม ภาษี และนำส่งเงิน',
        permissions: ['planning.create', 'travel.use', 'loans.manage', 'finance.operate', 'finance.settings', 'print_center.use']
    },
    HR_OFFICER: {
        code: 'HR_OFFICER',
        label: 'เจ้าหน้าที่งานบุคคล (HR)',
        description: 'จัดการทะเบียนบุคลากร เพิ่ม ลบ แก้ไข และนำเข้าข้อมูลครูและบุคลากร',
        permissions: ['planning.create', 'travel.use', 'hr.manage', 'print_center.use']
    }
}

// ============================================================================
// 3. การ์ดกลุ่มงานหลักบนหน้าต้อนรับ (/smartschool)
// ============================================================================

export const NAV_GROUPS: NavGroupMeta[] = [
    {
        id: 'planning',
        title: 'ระบบบริหารงานแผนงานและโครงการ',
        enTitle: 'School E-Planning System',
        description: 'นำเข้าโครงการ-กิจกรรม, ขออนุญาตดำเนินโครงการ, ประมาณการค่าใช้จ่าย และติดตามแผนงาน',
        iconName: 'FileText',
        accentColor: 'emerald',
        defaultHref: '/smartschool/planning/tracking',
        order: 1
    },
    {
        id: 'procurement',
        title: 'ระบบบริหารงานพัสดุและทรัพย์สิน',
        enTitle: 'E-Procurement & Asset Control',
        description: 'จัดซื้อจัดจ้าง 6 เอกสาร, ชุด ว 119, ราคากลางงานก่อสร้าง, บัญชีวัสดุ และทะเบียนครุภัณฑ์',
        iconName: 'ShoppingBag',
        accentColor: 'teal',
        defaultHref: '/smartschool/inventory',
        order: 2
    },
    {
        id: 'travel_loans',
        title: 'เดินทางไปราชการและทะเบียนคุมเงินยืม',
        enTitle: 'Official Travel & Loan Control',
        description: 'ขออนุมัติเดินทางไปราชการ, แบบ 8708 / บก.111, สัญญายืมเงิน และทะเบียนคุมเงินยืม',
        iconName: 'Plane',
        accentColor: 'cyan',
        defaultHref: '/smartschool/travel',
        order: 3
    },
    {
        id: 'finance',
        title: 'ระบบบริหารการเงินและบัญชี',
        enTitle: 'Financial & Accounting System',
        description: 'รับ-จ่ายประจำวัน, สมุดเงินสด, ทะเบียนคุมเงิน, งบเทียบยอดธนาคาร, ภาษีหัก ณ ที่จ่าย และขอจ่าย',
        iconName: 'DollarSign',
        accentColor: 'amber',
        defaultHref: '/smartschool/finance/daily-report',
        order: 4
    },
    {
        id: 'hr',
        title: 'ระบบบริหารงานบุคคล (HR)',
        enTitle: 'School E-Personnel System',
        description: 'แดชบอร์ดข้อมูลบุคลากร เพิ่ม ลบ แก้ไข และอัปโหลดนำเข้าทะเบียนบุคลากร',
        iconName: 'Users',
        accentColor: 'sky',
        defaultHref: '/smartschool/hr',
        order: 5
    },
    {
        id: 'tools',
        title: 'ศูนย์กลางการสั่งพิมพ์ (Print Center)',
        enTitle: 'Unified PDF & Print Center',
        description: 'เลือกชุดโครงการเพื่อรวมพิมพ์เอกสารแผนงาน-พัสดุเป็นไฟล์ PDF หรือพิมพ์ทะเบียนคุมข้ามโครงการ',
        iconName: 'Printer',
        accentColor: 'blue',
        defaultHref: '/smartschool/print-center',
        order: 6
    },
    {
        id: 'admin',
        title: 'ตั้งค่าสถานศึกษาและผู้ใช้งาน',
        enTitle: 'School Settings & Access Control',
        description: 'ตั้งค่าข้อมูลโรงเรียน โครงสร้างกลุ่มบริหาร-งานย่อย สร้างบัญชีครู และกำหนดสิทธิ์การเข้าถึง',
        iconName: 'Settings',
        accentColor: 'teal',
        defaultHref: '/smartschool/settings',
        order: 7
    },
    // กลุ่มระบบเพิ่มเติมในแผนพัฒนา (แสดงป้าย "กำลังพัฒนา" หรือเลือกซ่อนได้)
    {
        id: 'general',
        title: 'ระบบบริหารงานทั่วไป',
        enTitle: 'General Administration System',
        description: 'งานสารบรรณ (E-Correspondence), ดูแลช่วยเหลือนักเรียน, อาคารสถานที่และยานพาหนะ',
        iconName: 'Briefcase',
        accentColor: 'cyan',
        comingSoon: true,
        order: 8
    },
    {
        id: 'academic',
        title: 'ระบบบริหารวิชาการ',
        enTitle: 'School E-Academic System',
        description: 'หลักสูตรสถานศึกษา, ตารางเรียนตารางสอน, บันทึกคะแนน และการวัดประเมินผล',
        iconName: 'BookOpen',
        accentColor: 'sky',
        comingSoon: true,
        order: 9
    },
    {
        id: 'broadcasting',
        title: 'ระบบสถานีโทรทัศน์และเสียงตามสายดิจิทัล',
        enTitle: 'Digital Broadcasting System',
        description: 'ควบคุมระบบกระจายเสียงดิจิทัล ประกาศข่าวสารภายใน และสตรีมมิ่งกิจกรรมโรงเรียน',
        iconName: 'Radio',
        accentColor: 'blue',
        comingSoon: true,
        order: 10
    }
]

// ============================================================================
// 4. ทะเบียนหน้าเว็บจริงทั้งหมดในระบบ (ครบทั้ง 40+ เส้นทางพร้อมคำค้นภาษาไทย)
// ============================================================================

export const NAV_PAGES: NavPageItem[] = [
    // ------------------------------------------------------------------------
    // กลุ่ม 1: งานแผนงานและโครงการ (planning)
    // ------------------------------------------------------------------------
    {
        id: 'planning-students',
        groupId: 'planning',
        subGroup: 'วางแผนและงบประมาณประจำปี',
        title: 'ตั้งค่าจำนวนนักเรียนแต่ละระดับชั้น',
        shortTitle: 'จำนวนนักเรียนรายชั้น',
        description: 'กำหนดยอดนักเรียนทุกระดับชั้น (อนุบาล–ม.ปลาย / อาชีวะ / สกร.) เพื่อคำนวณงบประมาณรายรับ',
        href: '/smartschool/planning/students',
        keywords: ['นักเรียน', 'จำนวนนักเรียน', 'รายหัว', 'ระดับชั้น', 'อนุบาล', 'ประถม', 'มัธยม', 'สกร', 'อาชีวะ'],
        permission: 'planning.create',
        isQuickAction: false
    },
    {
        id: 'planning-revenue',
        groupId: 'planning',
        subGroup: 'วางแผนและงบประมาณประจำปี',
        title: 'ประมาณการรายรับประจำปีงบประมาณ',
        shortTitle: 'ประมาณการรายรับ',
        description: 'คำนวณเงินอุดหนุนทั่วไปและเงินรายได้สถานศึกษาตามจำนวนนักเรียน เพื่อวางกรอบจัดสรรโครงการ',
        href: '/smartschool/planning/revenue',
        keywords: ['ประมาณการรายรับ', 'รายรับ', 'อุดหนุนรายหัว', 'เงินรายได้สถานศึกษา', 'วงเงินงบประมาณ', 'ศธ 2554'],
        permission: 'planning.create',
        isQuickAction: true
    },
    {
        id: 'planning-request-new',
        groupId: 'planning',
        subGroup: 'เสนอขออนุญาตดำเนินโครงการ',
        title: 'ขออนุญาตดำเนินโครงการและประมาณการค่าใช้จ่าย',
        shortTitle: 'ขออนุญาตโครงการใหม่',
        description: 'เลือกรูปแบบบันทึกข้อความขออนุญาตดำเนินโครงการ และจัดทำรายการพัสดุจากคลังรายการ',
        href: '/smartschool/planning/requests/new',
        keywords: ['ขออนุญาต', 'ดำเนินโครงการ', 'ขออนุมัติงบ', 'บันทึกข้อความ', 'ประมาณการค่าใช้จ่าย', 'สร้างคำขอ', 'แผนงาน'],
        permission: 'planning.create',
        isQuickAction: true
    },
    {
        id: 'planning-tracking',
        groupId: 'planning',
        subGroup: 'ติดตามและจัดการโครงการ',
        title: 'ติดตามแผนงานโครงการและเปิดเอกสารคำขอ',
        shortTitle: 'ติดตามโครงการ',
        description: 'ดูสถานะโครงการ พิมพ์บันทึกข้อความขออนุญาต (/requests/[id]) และส่งต่องานพัสดุ',
        href: '/smartschool/planning/tracking',
        keywords: ['ติดตามแผน', 'ติดตามโครงการ', 'สถานะโครงการ', 'ทะเบียนคำขอ', 'พิมพ์บันทึกขออนุญาต', 'REQ'],
        permission: 'planning.create',
        isQuickAction: true,
        requiresItemSelection: true,
        selectionHint: 'คลิกเลือกโครงการเพื่อเปิดบันทึกขออนุญาต หรือเข้าสู่ขั้นตอนจัดซื้อจัดจ้าง'
    },
    {
        id: 'planning-projects-import',
        groupId: 'planning',
        subGroup: 'ตั้งค่าแผนปฏิบัติการประจำปี',
        title: 'นำเข้าโครงการและกิจกรรม (Import)',
        shortTitle: 'นำเข้าโครงการ/กิจกรรม',
        description: 'อัปโหลดไฟล์นำเข้าแผนงาน โครงการ และกิจกรรมประจำปีงบประมาณเข้าสู่ระบบ',
        href: '/smartschool/planning/projects/import',
        keywords: ['นำเข้าโครงการ', 'นำเข้ากิจกรรม', 'อัปโหลดแผน', 'import', 'แผนปฏิบัติการ'],
        permission: 'planning.manage'
    },

    // ------------------------------------------------------------------------
    // กลุ่ม 2: งานพัสดุและควบคุมทรัพย์สิน (procurement)
    // ------------------------------------------------------------------------
    {
        id: 'procurement-workflow-hub',
        groupId: 'procurement',
        subGroup: 'จัดซื้อจัดจ้างตามโครงการ',
        title: 'จัดซื้อจัดจ้าง (รายงานขอซื้อ / 6 เอกสาร / ตรวจรับ / ว 119)',
        shortTitle: 'จัดซื้อจัดจ้าง & ว 119',
        description: 'เลือกโครงการเพื่อตั้งค่ารายงานขอซื้อขอจ้าง, คำสั่งกรรมการ, ใบเสนอราคา, PO, ตรวจรับ, ใบเบิก และ ว 119',
        // ตัวอย่างจุดที่แก้ไขใน nav-registry.ts
        href: '/smartschool/procurement',
        keywords: [
            'พัสดุ', 'จัดซื้อจัดจ้าง', 'รายงานขอซื้อ', 'รายงานขอจ้าง', 'คำสั่งกรรมการ',
            'ใบเสนอราคา', '6 เอกสาร', 'dossier', 'PO', 'ใบสั่งซื้อ', 'ใบสั่งจ้าง',
            'ตรวจรับ', 'ใบตรวจรับ', 'ใบเบิกพัสดุ', 'ว 119', 'ว119', 'wor119', 'ใบสำคัญรับเงิน'
        ],
        permission: 'procurement.manage',
        isQuickAction: true,
        requiresItemSelection: true,
        selectionHint: 'เลือกโครงการที่ได้รับอนุมัติแล้ว เพื่อเข้าหน้าตั้งค่าพัสดุ / Execution / Dossier / ว 119'
    },
    {
        id: 'procurement-construction-new',
        groupId: 'procurement',
        subGroup: 'งานจ้างก่อสร้าง / ราคากลาง',
        title: 'ตั้งคณะกรรมการกำหนดราคากลาง (งานก่อสร้าง)',
        shortTitle: 'ตั้ง กก.ราคากลาง',
        description: 'ตั้งกรรมการกำหนดราคากลาง พิมพ์รายงาน คำสั่ง และขออนุมัติราคากลางงานก่อสร้าง',
        href: '/smartschool/procurement/construction/new',
        keywords: ['ราคากลาง', 'ก่อสร้าง', 'กรรมการกำหนดราคากลาง', 'ปรับปรุงซ่อมแซม', 'construction'],
        permission: 'procurement.manage'
    },
    {
        id: 'procurement-materials-import',
        groupId: 'procurement',
        subGroup: 'คลังข้อมูลรายการพัสดุ',
        title: 'นำเข้ารายการพัสดุเข้าคลังกลาง (Material Catalog)',
        shortTitle: 'นำเข้ารายการพัสดุ',
        description: 'อัปโหลดและเพิ่มรายการวัสดุ-ครุภัณฑ์มาตรฐานเข้าคลังเพื่อใช้ประกอบประมาณการ',
        href: '/smartschool/procurement/materials/import',
        keywords: ['นำเข้าพัสดุ', 'รายการพัสดุ', 'catalog', 'คลังพัสดุ', 'วัสดุ'],
        permission: 'procurement.manage'
    },
    {
        id: 'inventory-control',
        groupId: 'procurement',
        subGroup: 'ควบคุมพัสดุ (คลังและทรัพย์สิน)',
        title: 'ทะเบียนคุมทรัพย์สิน (ครุภัณฑ์ / วัสดุคงทน) และบัญชีวัสดุ',
        shortTitle: 'ทะเบียนทรัพย์สิน & บัญชีวัสดุ',
        description: 'คุมบัญชีวัสดุรับ-จ่าย-คงเหลือ ลงทะเบียนครุภัณฑ์ วัสดุคงทนถาวร และพิมพ์ป้ายรหัส',
        href: '/smartschool/inventory',
        keywords: ['ทะเบียนทรัพย์สิน', 'ครุภัณฑ์', 'วัสดุคงทน', 'บัญชีวัสดุ', 'สต็อก', 'รับจ่ายวัสดุ', 'ป้ายรหัส', 'inventory'],
        permission: 'inventory.manage',
        isQuickAction: true
    },

    // ------------------------------------------------------------------------
    // กลุ่ม 3: เดินทางไปราชการและทะเบียนคุมเงินยืม (travel_loans)
    // ------------------------------------------------------------------------
    {
        id: 'travel-new',
        groupId: 'travel_loans',
        subGroup: 'เดินทางไปราชการ',
        title: 'ขออนุมัติเดินทางไปราชการและสัญญายืมเงิน',
        shortTitle: 'ขอไปราชการใหม่',
        description: 'สร้างบันทึกขออนุมัติเดินทางไปราชการพร้อมคำขอยืมเงินทดรองราชการ',
        href: '/smartschool/travel/new',
        keywords: ['ไปราชการ', 'ขอไปราชการ', 'เดินทางไปราชการ', 'เบี้ยเลี้ยง', 'ค่าพาหนะ', 'ค่าที่พัก', 'travel'],
        permission: 'travel.use',
        isQuickAction: true
    },
    {
        id: 'travel-list',
        groupId: 'travel_loans',
        subGroup: 'เดินทางไปราชการ',
        title: 'ทะเบียนไปราชการ / พิมพ์แบบ 8708 และ บก.111',
        shortTitle: 'ทะเบียนไปราชการ & 8708',
        description: 'ดูทะเบียนขอไปราชการ พิมพ์บันทึกขออนุมัติ และจัดทำรายงานขอเบิกค่าใช้จ่าย (แบบ 8708 / บก.111)',
        href: '/smartschool/travel',
        keywords: ['ทะเบียนไปราชการ', '8708', 'แบบ 8708', 'บก111', 'บก.111', 'ใบรับรองแทนใบเสร็จ', 'ล้างหนี้', 'เบิกค่าเดินทาง', 'settle'],
        permission: 'travel.use',
        requiresItemSelection: true,
        selectionHint: 'เลือกรายการไปราชการเพื่อพิมพ์บันทึกขออนุมัติ หรือทำรายงานเบิกแบบ 8708 / บก.111'
    },
    {
        id: 'loans-list',
        groupId: 'travel_loans',
        subGroup: 'ทะเบียนคุมเงินยืม',
        title: 'ทะเบียนคุมเงินยืม และพิมพ์ด้านหลังสัญญายืม',
        shortTitle: 'ทะเบียนคุมเงินยืม',
        description: 'ติดตามสถานะลูกหนี้เงินยืม กำหนดส่งใช้คืน และพิมพ์ด้านหลังสัญญายืมเงิน',
        href: '/smartschool/loans',
        keywords: ['เงินยืม', 'ทะเบียนคุมเงินยืม', 'สัญญายืม', 'ด้านหลังสัญญายืม', 'ส่งใช้เงินยืม', 'ลูกหนี้เงินยืม', 'loans'],
        permission: 'loans.manage',
        requiresItemSelection: true,
        selectionHint: 'เลือกสัญญายืมเงินในทะเบียนเพื่อพิมพ์ด้านหลังสัญญายืม (/loans/[id]/preview)'
    },
    {
        id: 'loans-new',
        groupId: 'travel_loans',
        subGroup: 'ทะเบียนคุมเงินยืม',
        title: 'สร้างสัญญายืมเงินใหม่ (และพิมพ์ด้านหลังสัญญายืม)',
        shortTitle: 'สร้างสัญญายืมเงิน',
        description: 'บันทึกสัญญายืมเงินทดรองราชการใหม่เพื่อใช้ในการดำเนินโครงการหรือกิจกรรม',
        href: '/smartschool/loans/new',
        keywords: ['สร้างสัญญายืม', 'ยืมเงินใหม่', 'สัญญายืมเงิน', 'ด้านหลังสัญญายืม'],
        permission: 'loans.manage'
    },

    // ------------------------------------------------------------------------
    // กลุ่ม 4: ระบบบริหารการเงินและบัญชี (finance) — แบ่ง 4 หมวดย่อยชัดเจน
    // ------------------------------------------------------------------------
    // 4.1 รับ–จ่ายประจำวัน
    {
        id: 'finance-transactions',
        groupId: 'finance',
        subGroup: '1. บันทึกรับ–จ่ายประจำวัน',
        title: 'บันทึกรายการทางการเงิน (Data Entry)',
        shortTitle: 'บันทึกรับ-จ่าย',
        description: 'บันทึกรายการรับเงิน จ่ายเงิน โอนเงิน และปรับปรุงรายการประจำวัน',
        href: '/smartschool/finance/transactions',
        keywords: ['บันทึกรายการ', 'รับจ่าย', 'รับเงิน', 'จ่ายเงิน', 'transactions', 'data entry'],
        permission: 'finance.operate',
        isQuickAction: true
    },
    {
        id: 'finance-daily-report',
        groupId: 'finance',
        subGroup: '1. บันทึกรับ–จ่ายประจำวัน',
        title: 'รายงานเงินคงเหลือประจำวัน',
        shortTitle: 'รายงานเงินคงเหลือฯ',
        description: 'ตรวจสอบและพิมพ์รายงานเงินคงเหลือประจำวัน (เงินสด เงินฝากธนาคาร และเงินยืม)',
        href: '/smartschool/finance/daily-report',
        keywords: ['รายงานเงินคงเหลือ', 'เงินคงเหลือประจำวัน', 'daily report', 'ยอดเงินประจำวัน'],
        permission: 'finance.operate',
        isQuickAction: true
    },
    {
        id: 'finance-cashbook',
        groupId: 'finance',
        subGroup: '1. บันทึกรับ–จ่ายประจำวัน',
        title: 'สมุดเงินสด',
        shortTitle: 'สมุดเงินสด',
        description: 'ดูและพิมพ์สมุดเงินสดรับ-จ่าย แยกช่องเงินสด เงินฝากธนาคาร และเงินฝากคลัง',
        href: '/smartschool/finance/cashbook',
        keywords: ['สมุดเงินสด', 'cashbook', 'บัญชีเงินสด'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-bank-withdrawal',
        groupId: 'finance',
        subGroup: '1. บันทึกรับ–จ่ายประจำวัน',
        title: 'บันทึกขออนุมัติถอนเงินจากธนาคาร',
        shortTitle: 'ขอถอนเงินธนาคาร',
        description: 'จัดทำบันทึกข้อความขออนุมัติถอนเงินจากบัญชีเงินฝากธนาคารของโรงเรียน',
        href: '/smartschool/finance/bank-withdrawal',
        keywords: ['ถอนเงิน', 'ถอนเงินธนาคาร', 'ขออนุมัติถอนเงิน', 'เช็ค', 'bank withdrawal'],
        permission: 'finance.operate'
    },

    // 4.2 ทะเบียนคุมและรายงานบัญชี
    {
        id: 'finance-ledgers',
        groupId: 'finance',
        subGroup: '2. ทะเบียนคุมและรายงานบัญชี',
        title: 'ทะเบียนคุมเงิน (แยกประเภทเงิน)',
        shortTitle: 'ทะเบียนคุมเงิน',
        description: 'ตรวจสอบทะเบียนคุมการรับ-จ่ายแยกตามประเภทเงินแต่ละรายการ',
        href: '/smartschool/finance/ledgers',
        keywords: ['ทะเบียนคุมเงิน', 'แยกประเภทเงิน', 'ledgers', 'คุมงบ'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-bank-ledgers',
        groupId: 'finance',
        subGroup: '2. ทะเบียนคุมและรายงานบัญชี',
        title: 'ทะเบียนคุมบัญชีเงินฝากธนาคาร',
        shortTitle: 'ทะเบียนคุมบัญชีธนาคาร',
        description: 'ติดตามความเคลื่อนไหวและยอดคงเหลือแยกตามสมุดบัญชีเงินฝากแต่ละเล่ม',
        href: '/smartschool/finance/bank-ledgers',
        keywords: ['ทะเบียนคุมบัญชีเงินฝาก', 'บัญชีธนาคาร', 'bank ledgers', 'เงินฝากธนาคาร'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-bank-reconciliation',
        groupId: 'finance',
        subGroup: '2. ทะเบียนคุมและรายงานบัญชี',
        title: 'รายงานงบเทียบยอดบัญชีกระแสรายวัน (Bank Reconciliation)',
        shortTitle: 'งบเทียบยอดธนาคาร',
        description: 'ตั้งค่าและพิมพ์รายงานงบเทียบยอดเงินฝากธนาคารกระแสรายวัน (/bank-reconciliation/[id]/preview)',
        href: '/smartschool/finance/bank-reconciliation',
        keywords: ['งบเทียบยอด', 'กระแสรายวัน', 'reconciliation', 'statement', 'เช็คค้างจ่าย'],
        permission: 'finance.operate',
        requiresItemSelection: true,
        selectionHint: 'ตั้งค่าหรือเลือกงวดเดือนในหน้านี้เพื่อพิมพ์รายงานงบเทียบยอดฉบับ A4'
    },
    {
        id: 'finance-revenue-ledger',
        groupId: 'finance',
        subGroup: '2. ทะเบียนคุมและรายงานบัญชี',
        title: 'ทะเบียนคุมรายรับเงินรายได้สถานศึกษา',
        shortTitle: 'ทะเบียนรายรับเงินรายได้',
        description: 'บันทึกและตรวจสอบทะเบียนคุมรายรับเงินรายได้สถานศึกษา',
        href: '/smartschool/finance/revenue-ledger',
        keywords: ['รายรับ', 'เงินรายได้สถานศึกษา', 'ทะเบียนคุมรายรับ', 'revenue ledger'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-monthly-balance',
        groupId: 'finance',
        subGroup: '2. ทะเบียนคุมและรายงานบัญชี',
        title: 'รายงานประเภทเงินคงเหลือ (รายเดือน)',
        shortTitle: 'รายงานประเภทเงินคงเหลือ',
        description: 'สรุปยอดคงเหลือแยกตามประเภทเงินประจำเดือนเพื่อรายงานต้นสังกัด',
        href: '/smartschool/finance/monthly-balance',
        keywords: ['รายงานประเภทเงินคงเหลือ', 'คงเหลือรายเดือน', 'monthly balance', 'สรุปสิ้นเดือน'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-revenue-report',
        groupId: 'finance',
        subGroup: '2. ทะเบียนคุมและรายงานบัญชี',
        title: 'รายงานรับ–จ่ายเงินรายได้สถานศึกษา',
        shortTitle: 'รายงานรับ-จ่ายเงินรายได้',
        description: 'จัดทำและพิมพ์รายงานรายรับ-รายจ่ายเงินรายได้สถานศึกษาตามรอบระยะเวลา',
        href: '/smartschool/finance/revenue-report',
        keywords: ['รายงานรายรับรายจ่าย', 'เงินรายได้สถานศึกษา', 'revenue report'],
        permission: 'finance.operate'
    },

    // 4.3 ภาษี นำส่ง และบันทึกขอจ่ายเฉพาะด้าน
    {
        id: 'finance-withholding-tax',
        groupId: 'finance',
        subGroup: '3. ภาษี นำส่ง และขอจ่ายเฉพาะด้าน',
        title: 'ทะเบียนภาษีหัก ณ ที่จ่าย (ภ.ง.ด.1 / 3 / 53)',
        shortTitle: 'ภาษีหัก ณ ที่จ่าย',
        description: 'ตรวจสอบรายการหักภาษี ณ ที่จ่าย พิมพ์หนังสือรับรอง และจัดทำชุดนำส่งกรมสรรพากร',
        href: '/smartschool/finance/withholding-tax',
        keywords: ['ภาษี', 'ภาษีหัก ณ ที่จ่าย', 'ภงด', 'ภ.ง.ด.1', 'ภ.ง.ด.3', 'ภ.ง.ด.53', 'สรรพากร', 'wht'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-treasury-remittance',
        groupId: 'finance',
        subGroup: '3. ภาษี นำส่ง และขอจ่ายเฉพาะด้าน',
        title: 'นำส่งเงินรายได้แผ่นดิน',
        shortTitle: 'นำส่งเงินรายได้แผ่นดิน',
        description: 'จัดทำบันทึกและรายการนำส่งเงินรายได้แผ่นดิน (ดอกเบี้ย ค่าปรับ ฯลฯ)',
        href: '/smartschool/finance/treasury-remittance',
        keywords: ['รายได้แผ่นดิน', 'นำส่งเงิน', 'ดอกเบี้ย', 'ค่าปรับ', 'treasury'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-payment-memos',
        groupId: 'finance',
        subGroup: '3. ภาษี นำส่ง และขอจ่ายเฉพาะด้าน',
        title: 'บันทึกขอจ่ายค่าสาธารณูปโภค',
        shortTitle: 'ขอจ่ายค่าสาธารณูปโภค',
        description: 'จัดทำบันทึกขออนุมัติจ่ายค่าไฟฟ้า ค่าน้ำประปา ค่าโทรศัพท์ และค่าอินเทอร์เน็ต',
        href: '/smartschool/finance/payment-memos',
        keywords: ['สาธารณูปโภค', 'ค่าไฟ', 'ค่าน้ำ', 'อินเทอร์เน็ต', 'ค่าโทรศัพท์', 'บันทึกขอจ่าย'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-service-contracts',
        groupId: 'finance',
        subGroup: '3. ภาษี นำส่ง และขอจ่ายเฉพาะด้าน',
        title: 'สัญญาจ้างรายปี / จ่ายเป็นงวด',
        shortTitle: 'สัญญาจ้างรายปี (งวด)',
        description: 'บริหารสัญญาจ้างเหมาบริการรายปีและเบิกจ่ายค่าจ้างรายเดือน/รายงวด',
        href: '/smartschool/finance/service-contracts',
        keywords: ['สัญญาจ้าง', 'จ้างรายปี', 'จ่ายเป็นงวด', 'จ้างเหมาบริการ', 'ครูอัตราจ้าง', 'นักการ', 'contracts'],
        permission: 'finance.operate'
    },
    {
        id: 'finance-subsidy-return',
        groupId: 'finance',
        subGroup: '3. ภาษี นำส่ง และขอจ่ายเฉพาะด้าน',
        title: 'ส่งคืนเงินปัจจัยพื้นฐานนักเรียนยากจน / เงินเหลือจ่าย',
        shortTitle: 'ส่งคืนเงินปัจจัยฯ',
        description: 'จัดทำเอกสารและรายการส่งคืนเงินปัจจัยพื้นฐานหรือเงินอุดหนุนเหลือจ่าย',
        href: '/smartschool/finance/subsidy-return',
        keywords: ['ส่งคืนเงิน', 'ปัจจัยพื้นฐาน', 'ยากจน', 'เงินเหลือจ่าย', 'subsidy return'],
        permission: 'finance.operate'
    },

    // 4.4 ตั้งค่าระบบการเงิน
    {
        id: 'finance-accounts',
        groupId: 'finance',
        subGroup: '4. ตั้งค่าระบบการเงินและยอดยกมา',
        title: 'ตั้งค่าบัญชีเงินฝากและจับคู่รหัส',
        shortTitle: 'ตั้งค่าบัญชีเงินฝาก',
        description: 'เพิ่มและจับคู่รหัสบัญชีเงินฝากธนาคารของสถานศึกษา',
        href: '/smartschool/finance/accounts',
        keywords: ['ตั้งค่าบัญชี', 'บัญชีเงินฝาก', 'จับคู่รหัส', 'เลขบัญชี', 'accounts'],
        permission: 'finance.settings'
    },
    {
        id: 'finance-fund-types',
        groupId: 'finance',
        subGroup: '4. ตั้งค่าระบบการเงินและยอดยกมา',
        title: 'ตั้งค่าประเภทเงิน',
        shortTitle: 'ตั้งค่าประเภทเงิน',
        description: 'กำหนดหมวดหมู่และประเภทแหล่งเงินทั้งหมดที่ใช้ในระบบการเงินและแผนงาน',
        href: '/smartschool/finance/fund-types',
        keywords: ['ประเภทเงิน', 'แหล่งเงิน', 'เงินอุดหนุน', 'เงินรายได้', 'fund types'],
        permission: 'finance.settings'
    },
    {
        id: 'finance-daily-opening',
        groupId: 'finance',
        subGroup: '4. ตั้งค่าระบบการเงินและยอดยกมา',
        title: 'กรอกเงินคงเหลือยกมา (ตั้งต้นรายงานประจำวัน)',
        shortTitle: 'กรอกยอดยกมาตั้งต้น',
        description: 'บันทึกยอดเงินคงเหลือยกมาครั้งแรกก่อนเริ่มใช้งานรายงานเงินคงเหลือประจำวัน',
        href: '/smartschool/finance/daily-report/opening',
        keywords: ['ยอดยกมา', 'เงินคงเหลือยกมา', 'ตั้งต้น', 'opening balance'],
        permission: 'finance.settings'
    },

    // ------------------------------------------------------------------------
    // กลุ่ม 5: ระบบบริหารงานบุคคล (hr)
    // ------------------------------------------------------------------------
    {
        id: 'hr-dashboard',
        groupId: 'hr',
        subGroup: 'ทะเบียนบุคลากร',
        title: 'แดชบอร์ดจัดการข้อมูลบุคลากร (เพิ่ม / แก้ไข / ลบ)',
        shortTitle: 'จัดการบุคลากร',
        description: 'ดูรายชื่อครูและบุคลากร เพิ่ม ลบ แก้ไข ตำแหน่ง และสังกัดกลุ่มงาน',
        href: '/smartschool/hr',
        keywords: ['บุคลากร', 'ครู', 'รายชื่อครู', 'งานบุคคล', 'แก้ไขบุคลากร', 'hr'],
        permission: 'hr.manage',
        isQuickAction: true
    },
    {
        id: 'hr-import',
        groupId: 'hr',
        subGroup: 'นำเข้าข้อมูลบุคลากร',
        title: 'นำเข้าข้อมูลบุคลากรจากไฟล์ (HR Import)',
        shortTitle: 'นำเข้าบุคลากร',
        description: 'อัปโหลดไฟล์นำเข้าข้อมูลครูและบุคลากรเข้าสู่ระบบแบบชุดใหญ่',
        href: '/smartschool/hr/import',
        keywords: ['นำเข้าบุคลากร', 'อัปโหลดบุคลากร', 'hr import', 'excel บุคลากร'],
        permission: 'hr.manage'
    },

    // ------------------------------------------------------------------------
    // กลุ่ม 6: ศูนย์กลางการสั่งพิมพ์ (tools)
    // ------------------------------------------------------------------------
    {
        id: 'print-center',
        groupId: 'tools',
        subGroup: 'พิมพ์และรวมไฟล์ PDF',
        title: 'ศูนย์กลางการสั่งพิมพ์เอกสาร & PDF (Print Center)',
        shortTitle: 'ศูนย์การพิมพ์ PDF',
        description: 'รวมเอกสารจริงทั้งแผนงาน พัสดุ ตรวจรับ เป็น PDF ไฟล์เดียว หรือกรองพิมพ์ทะเบียนคุมข้ามโครงการ',
        href: '/smartschool/print-center',
        keywords: ['ศูนย์การพิมพ์', 'พิมพ์', 'PDF', 'รวมไฟล์', 'print center', 'ปริ้น', 'พิมพ์เอกสาร'],
        permission: 'print_center.use',
        isQuickAction: true
    },

    // ------------------------------------------------------------------------
    // กลุ่ม 7: ตั้งค่าสถานศึกษาและผู้ใช้งาน (admin)
    // ------------------------------------------------------------------------
    {
        id: 'admin-school-settings',
        groupId: 'admin',
        subGroup: 'ตั้งค่าข้อมูลสถานศึกษา',
        title: 'ตั้งค่าโรงเรียนครั้งแรกและข้อมูลพื้นฐาน',
        shortTitle: 'ตั้งค่าโรงเรียน',
        description: 'กำหนดชื่อโรงเรียน สังกัด เขตพื้นที่การศึกษา ที่อยู่ ชื่อผู้บริหาร และปีการศึกษา',
        href: '/smartschool/settings',
        keywords: ['ตั้งค่าโรงเรียน', 'ข้อมูลโรงเรียน', 'สังกัด', 'ผู้อำนวยการ', 'settings'],
        permission: 'admin.settings'
    },
    {
        id: 'admin-departments-import',
        groupId: 'admin',
        subGroup: 'โครงสร้างการบริหารงาน',
        title: 'โครงสร้างกลุ่มบริหาร / งานย่อย และอัปโหลด Template',
        shortTitle: 'โครงสร้างบริหาร & งานย่อย',
        description: 'แสดง แก้ไข เพิ่ม ลบ งานย่อยตามโครงสร้างบริหาร และอัปโหลด School_Structure_Template',
        href: '/smartschool/settings/departments/import',
        keywords: ['โครงสร้างบริหาร', 'กลุ่มบริหาร', 'งานย่อย', 'departments', 'School_Structure_Template', 'รหัสหนังสือ'],
        permission: 'admin.settings'
    },
    {
        id: 'admin-users',
        groupId: 'admin',
        subGroup: 'บัญชีผู้ใช้และสิทธิ์การเข้าถึง',
        title: 'จัดการบัญชีผู้ใช้ครูและกำหนดสิทธิ์ (Users & RBAC)',
        shortTitle: 'จัดการบัญชี & สิทธิ์',
        description: 'สร้างบัญชีเข้าใช้งานให้ครู กำหนดบทบาท และปรับแต่งสิทธิ์การเข้าถึงแต่ละโมดูล',
        href: '/smartschool/users',
        keywords: ['ผู้ใช้', 'บัญชีครู', 'กำหนดสิทธิ์', 'แอดมิน', 'permissions', 'roles', 'users'],
        permission: 'admin.users',
        isQuickAction: true
    }
]

// ============================================================================
// 5. กฎตรวจสิทธิ์ระดับ URL (เรียงจากเส้นทางเฉพาะเจาะจงมากไปน้อย — รองรับ [id])
// ============================================================================

interface RoutePermissionRule {
    pattern: RegExp
    permission: PermissionKey
}

export const ROUTE_PERMISSION_RULES: RoutePermissionRule[] = [
    // Admin
    { pattern: /^\/smartschool\/users(\/.*)?$/, permission: 'admin.users' },
    { pattern: /^\/smartschool\/settings(\/.*)?$/, permission: 'admin.settings' },

    // Procurement ภายใต้ /planning/requests/[id]/procurement/* ต้องเช็กก่อน /planning/requests/*
    { pattern: /^\/smartschool\/planning\/requests\/[^/]+\/procurement(\/.*)?$/, permission: 'procurement.manage' },
    { pattern: /^\/smartschool\/procurement(\/.*)?$/, permission: 'procurement.manage' },

    // Inventory
    { pattern: /^\/smartschool\/inventory(\/.*)?$/, permission: 'inventory.manage' },

    // Planning
    { pattern: /^\/smartschool\/planning\/projects(\/.*)?$/, permission: 'planning.manage' },
    { pattern: /^\/smartschool\/planning(\/.*)?$/, permission: 'planning.create' },

    // Travel & Loans
    { pattern: /^\/smartschool\/travel(\/.*)?$/, permission: 'travel.use' },
    { pattern: /^\/smartschool\/loans(\/.*)?$/, permission: 'loans.manage' },

    // Finance Settings (ต้องเช็กก่อน /finance ทั่วไป)
    { pattern: /^\/smartschool\/finance\/accounts(\/.*)?$/, permission: 'finance.settings' },
    { pattern: /^\/smartschool\/finance\/fund-types(\/.*)?$/, permission: 'finance.settings' },
    { pattern: /^\/smartschool\/finance\/daily-report\/opening(\/.*)?$/, permission: 'finance.settings' },
    { pattern: /^\/smartschool\/finance(\/.*)?$/, permission: 'finance.operate' },

    // HR
    { pattern: /^\/smartschool\/hr(\/.*)?$/, permission: 'hr.manage' },

    // Print Center
    { pattern: /^\/smartschool\/print-center(\/.*)?$/, permission: 'print_center.use' }
]

// ============================================================================
// 6. Helper Functions สำหรับใช้งานจริงในหน้าเว็บ, Search, และ Route Guard
// ============================================================================

/** รวมสิทธิ์จากบทบาท (1 หรือหลายบทบาท) + สิทธิ์เสริมรายบุคคล (Custom Override) */
export function resolveUserPermissions(input: {
    roles?: RolePresetCode[] | string[] | null
    customPermissions?: PermissionKey[] | string[] | null
    isSchoolAdmin?: boolean
}): Set<PermissionKey> {
    if (input.isSchoolAdmin) return new Set(ALL_PERMISSION_KEYS)

    const granted = new Set<PermissionKey>()

        ; (input.roles || []).forEach(roleCode => {
            const preset = ROLE_PRESETS[roleCode as RolePresetCode]
            if (preset) {
                preset.permissions.forEach(p => granted.add(p))
            }
        })

        ; (input.customPermissions || []).forEach(perm => {
            if ((ALL_PERMISSION_KEYS as string[]).includes(perm)) {
                granted.add(perm as PermissionKey)
            }
        })

    return granted
}

/** ตรวจสอบว่าผู้ใช้มีสิทธิ์ตามคีย์ที่ระบุหรือไม่ */
export function hasPermission(
    userPermissions: Set<PermissionKey> | PermissionKey[],
    required: PermissionKey
): boolean {
    if (userPermissions instanceof Set) return userPermissions.has(required)
    return userPermissions.includes(required)
}

/** คืนรายการหน้าเว็บทั้งหมดที่ผู้ใช้มีสิทธิ์เข้าถึง */
export function getAccessiblePages(
    userPermissions: Set<PermissionKey> | PermissionKey[]
): NavPageItem[] {
    return NAV_PAGES.filter(page => hasPermission(userPermissions, page.permission))
}

/** คืนการ์ดกลุ่มงานหลักพร้อมรายการหน้าย่อยที่กรองตามสิทธิ์แล้ว (จัดหมวดย่อยให้พร้อมแสดงผล) */
export function getAccessibleGroupsWithPages(
    userPermissions: Set<PermissionKey> | PermissionKey[],
    options?: { includeComingSoon?: boolean }
) {
    const pages = getAccessiblePages(userPermissions)
    const pagesByGroup = new Map<NavGroupId, NavPageItem[]>()

    for (const page of pages) {
        const list = pagesByGroup.get(page.groupId) || []
        list.push(page)
        pagesByGroup.set(page.groupId, list)
    }

    return NAV_GROUPS
        .slice()
        .sort((a, b) => a.order - b.order)
        .filter(group => {
            if (group.comingSoon) return Boolean(options?.includeComingSoon)
            return (pagesByGroup.get(group.id)?.length || 0) > 0
        })
        .map(group => {
            const groupPages = pagesByGroup.get(group.id) || []
            // จัดกลุ่มย่อยตาม subGroup เพื่อใช้แสดงใน Drawer / Expanded Panel (เช่น งานการเงิน 4 หมวด)
            const subGroupMap = new Map<string, NavPageItem[]>()
            for (const p of groupPages) {
                const arr = subGroupMap.get(p.subGroup) || []
                arr.push(p)
                subGroupMap.set(p.subGroup, arr)
            }
            return {
                ...group,
                pages: groupPages,
                subGroups: Array.from(subGroupMap.entries()).map(([name, items]) => ({
                    name,
                    items
                }))
            }
        })
}

/** คืนปุ่มทางลัดด่วน (Quick Actions) ตามสิทธิ์ผู้ใช้ */
export function getQuickActions(
    userPermissions: Set<PermissionKey> | PermissionKey[],
    limit = 6
): NavPageItem[] {
    return getAccessiblePages(userPermissions)
        .filter(p => p.isQuickAction)
        .slice(0, limit)
}

/** ค้นหาหน้าเว็บตรงจากคำค้นภาษาไทย / รหัสแบบฟอร์ม (กรองเฉพาะหน้าที่มีสิทธิ์) */
export function searchNavPages(
    query: string,
    userPermissions: Set<PermissionKey> | PermissionKey[],
    limit = 12
): NavPageItem[] {
    const q = query.trim().toLowerCase()
    const accessible = getAccessiblePages(userPermissions)
    if (!q) return accessible.slice(0, limit)

    const tokens = q.split(/\s+/).filter(Boolean)

    const scored = accessible
        .map(page => {
            const titleLower = page.title.toLowerCase()
            const shortLower = (page.shortTitle || '').toLowerCase()
            const subLower = page.subGroup.toLowerCase()
            const descLower = page.description.toLowerCase()
            const kwList = page.keywords.map(k => k.toLowerCase())
            const fullText = `${titleLower} ${shortLower} ${subLower} ${descLower} ${kwList.join(' ')} ${page.href.toLowerCase()}`

            // ต้องตรงครบทุกคำที่พิมพ์ค้นหา
            const matchedAll = tokens.every(tk => fullText.includes(tk))
            if (!matchedAll) return null

            let score = 0
            if (titleLower.includes(q) || shortLower.includes(q)) score += 100
            if (kwList.some(k => k === q)) score += 90
            if (kwList.some(k => k.includes(q))) score += 60
            if (subLower.includes(q)) score += 30
            if (descLower.includes(q)) score += 20
            if (page.isQuickAction) score += 5

            return { page, score }
        })
        .filter((x): x is { page: NavPageItem; score: number } => x !== null)
        .sort((a, b) => b.score - a.score)

    return scored.slice(0, limit).map(x => x.page)
}

/** หาสิทธิ์ที่ต้องใช้สำหรับ URL ปัจจุบัน (คืน null หากเป็นหน้าหลัก /smartschool หรือหน้าสาธารณะ) */
export function findRequiredPermissionForPath(pathname: string): PermissionKey | null {
    const cleanPath = pathname.split('?')[0].replace(/\/+$/, '') || '/'
    if (cleanPath === '/smartschool') return null

    for (const rule of ROUTE_PERMISSION_RULES) {
        if (rule.pattern.test(cleanPath)) return rule.permission
    }
    return null
}

/** ตรวจว่าผู้ใช้มีสิทธิ์เปิด URL นี้หรือไม่ (ใช้ใน Layout Guard หรือ Server Component) */
export function canAccessPath(
    pathname: string,
    userPermissions: Set<PermissionKey> | PermissionKey[]
): boolean {
    const required = findRequiredPermissionForPath(pathname)
    if (!required) return true
    return hasPermission(userPermissions, required)
}

/** หาข้อมูลหน้าเว็บที่ตรงกับ URL ปัจจุบัน (สำหรับทำ Breadcrumb หรือไฮไลต์เมนู) */
export function findNavPageByPath(pathname: string): NavPageItem | null {
    const cleanPath = pathname.split('?')[0].replace(/\/+$/, '')
    const exact = NAV_PAGES.find(p => p.href === cleanPath)
    if (exact) return exact
    // กรณีอยู่หน้าย่อย [id] ให้หาเส้นทางแม่ที่ยาวที่สุดที่ตรงกัน
    return (
        NAV_PAGES
            .filter(p => cleanPath.startsWith(p.href + '/'))
            .sort((a, b) => b.href.length - a.href.length)[0] || null
    )
}