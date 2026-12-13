export type EducationScopeCode =
    | 'OBEC_PRIMARY'
    | 'OBEC_EXTENDED'
    | 'OBEC_SECONDARY'
    | 'OVEC'
    | 'DOLE'
    | 'LAO'
    | 'PRIVATE'
    | 'ALL_LEVELS'

export type GradeGroupCode =
    | 'ALL'
    | 'KINDERGARTEN'
    | 'PRIMARY'
    | 'LOWER_SEC'
    | 'UPPER_SEC'
    | 'VOC_CERT'
    | 'VOC_DIPLOMA'
    | 'NFE_PRIMARY'
    | 'NFE_LOWER_SEC'
    | 'NFE_UPPER_SEC'

export type RevenueCategoryCode = 'GENERAL_SUBSIDY' | 'SCHOOL_REVENUE' | 'OTHER_BUDGET'

export interface GradeFieldDef {
    key: string
    label: string
    group: Exclude<GradeGroupCode, 'ALL'>
}

export const GRADE_GROUP_LABELS: Record<GradeGroupCode, string> = {
    ALL: 'นักเรียนทั้งหมดทุกช่วงชั้น',
    KINDERGARTEN: 'ระดับก่อนประถมศึกษา (อนุบาล)',
    PRIMARY: 'ระดับประถมศึกษา (ป.1–ป.6)',
    LOWER_SEC: 'ระดับมัธยมศึกษาตอนต้น (ม.1–ม.3)',
    UPPER_SEC: 'ระดับมัธยมศึกษาตอนปลาย (ม.4–ม.6)',
    VOC_CERT: 'ระดับประกาศนียบัตรวิชาชีพ (ปวช. 1–3)',
    VOC_DIPLOMA: 'ระดับประกาศนียบัตรวิชาชีพชั้นสูง (ปวส. 1–2)',
    NFE_PRIMARY: 'สกร. ระดับประถมศึกษา',
    NFE_LOWER_SEC: 'สกร. ระดับมัธยมศึกษาตอนต้น',
    NFE_UPPER_SEC: 'สกร. ระดับมัธยมศึกษาตอนปลาย'
}

export const ALL_GRADE_FIELDS: GradeFieldDef[] = [
    // อนุบาล
    { key: 'K1', label: 'อนุบาล 1', group: 'KINDERGARTEN' },
    { key: 'K2', label: 'อนุบาล 2', group: 'KINDERGARTEN' },
    { key: 'K3', label: 'อนุบาล 3', group: 'KINDERGARTEN' },
    // ประถมศึกษา
    { key: 'P1', label: 'ป.1', group: 'PRIMARY' },
    { key: 'P2', label: 'ป.2', group: 'PRIMARY' },
    { key: 'P3', label: 'ป.3', group: 'PRIMARY' },
    { key: 'P4', label: 'ป.4', group: 'PRIMARY' },
    { key: 'P5', label: 'ป.5', group: 'PRIMARY' },
    { key: 'P6', label: 'ป.6', group: 'PRIMARY' },
    // มัธยมศึกษาตอนต้น
    { key: 'M1', label: 'ม.1', group: 'LOWER_SEC' },
    { key: 'M2', label: 'ม.2', group: 'LOWER_SEC' },
    { key: 'M3', label: 'ม.3', group: 'LOWER_SEC' },
    // มัธยมศึกษาตอนปลาย
    { key: 'M4', label: 'ม.4', group: 'UPPER_SEC' },
    { key: 'M5', label: 'ม.5', group: 'UPPER_SEC' },
    { key: 'M6', label: 'ม.6', group: 'UPPER_SEC' },
    // อาชีวศึกษา
    { key: 'VOC1', label: 'ปวช. 1', group: 'VOC_CERT' },
    { key: 'VOC2', label: 'ปวช. 2', group: 'VOC_CERT' },
    { key: 'VOC3', label: 'ปวช. 3', group: 'VOC_CERT' },
    { key: 'DIP1', label: 'ปวส. 1', group: 'VOC_DIPLOMA' },
    { key: 'DIP2', label: 'ปวส. 2', group: 'VOC_DIPLOMA' },
    // สกร.
    { key: 'NFE_P', label: 'ประถม (สกร.)', group: 'NFE_PRIMARY' },
    { key: 'NFE_L', label: 'ม.ต้น (สกร.)', group: 'NFE_LOWER_SEC' },
    { key: 'NFE_U', label: 'ม.ปลาย (สกร.)', group: 'NFE_UPPER_SEC' }
]

export const EDUCATION_SCOPE_CONFIGS: Record<
    EducationScopeCode,
    { label: string; desc: string; groups: Exclude<GradeGroupCode, 'ALL'>[] }
> = {
    OBEC_PRIMARY: {
        label: 'สพฐ. — ระดับประถมศึกษา (รวมอนุบาล)',
        desc: 'อนุบาล 1–3 และ ประถมศึกษาปีที่ 1–6',
        groups: ['KINDERGARTEN', 'PRIMARY']
    },
    OBEC_EXTENDED: {
        label: 'สพฐ. — โรงเรียนขยายโอกาสทางการศึกษา',
        desc: 'อนุบาล 1–3, ประถมศึกษา ป.1–ป.6 และ มัธยมศึกษาตอนต้น ม.1–ม.3',
        groups: ['KINDERGARTEN', 'PRIMARY', 'LOWER_SEC']
    },
    OBEC_SECONDARY: {
        label: 'สพฐ. — ระดับมัธยมศึกษา (ม.1–ม.6)',
        desc: 'มัธยมศึกษาตอนต้น ม.1–ม.3 และ มัธยมศึกษาตอนปลาย ม.4–ม.6',
        groups: ['LOWER_SEC', 'UPPER_SEC']
    },
    OVEC: {
        label: 'อาชีวศึกษา (สอศ. / วิทยาลัยเทคนิค / การอาชีพ)',
        desc: 'ระดับ ปวช. 1–3 และ ระดับ ปวส. 1–2',
        groups: ['VOC_CERT', 'VOC_DIPLOMA']
    },
    DOLE: {
        label: 'ศูนย์ส่งเสริมการเรียนรู้ (สกร. / กศน. เดิม)',
        desc: 'ระดับประถมศึกษา, มัธยมศึกษาตอนต้น และ มัธยมศึกษาตอนปลาย',
        groups: ['NFE_PRIMARY', 'NFE_LOWER_SEC', 'NFE_UPPER_SEC']
    },
    LAO: {
        label: 'สังกัด อปท. (อบจ. / เทศบาล / อบต.)',
        desc: 'อนุบาล, ประถมศึกษา, มัธยมศึกษาตอนต้น และ มัธยมศึกษาตอนปลาย',
        groups: ['KINDERGARTEN', 'PRIMARY', 'LOWER_SEC', 'UPPER_SEC']
    },
    PRIVATE: {
        label: 'โรงเรียนเอกชน (สช.)',
        desc: 'อนุบาล, ประถมศึกษา, มัธยมศึกษา และ อาชีวศึกษา',
        groups: ['KINDERGARTEN', 'PRIMARY', 'LOWER_SEC', 'UPPER_SEC', 'VOC_CERT', 'VOC_DIPLOMA']
    },
    ALL_LEVELS: {
        label: 'แสดงครบทุกระดับชั้น (กำหนดเอง)',
        desc: 'เปิดกรอกจำนวนผู้เรียนครบทุกช่วงชั้นในระบบ',
        groups: [
            'KINDERGARTEN',
            'PRIMARY',
            'LOWER_SEC',
            'UPPER_SEC',
            'VOC_CERT',
            'VOC_DIPLOMA',
            'NFE_PRIMARY',
            'NFE_LOWER_SEC',
            'NFE_UPPER_SEC'
        ]
    }
}

export function inferDefaultEducationScope(affiliationType?: string | null): EducationScopeCode {
    switch (String(affiliationType || '').toUpperCase()) {
        case 'OVEC':
            return 'OVEC'
        case 'DOLE':
            return 'DOLE'
        case 'LAO':
            return 'LAO'
        case 'PRIVATE':
            return 'PRIVATE'
        default:
            return 'OBEC_SECONDARY'
    }
}

export function computeGroupTotals(gradeCounts: Record<string, number>): Record<GradeGroupCode, number> {
    const totals: Record<GradeGroupCode, number> = {
        ALL: 0,
        KINDERGARTEN: 0,
        PRIMARY: 0,
        LOWER_SEC: 0,
        UPPER_SEC: 0,
        VOC_CERT: 0,
        VOC_DIPLOMA: 0,
        NFE_PRIMARY: 0,
        NFE_LOWER_SEC: 0,
        NFE_UPPER_SEC: 0
    }

    for (const field of ALL_GRADE_FIELDS) {
        const val = Math.max(0, Number(gradeCounts[field.key]) || 0)
        totals[field.group] += val
        totals.ALL += val
    }

    return totals
}

export const REVENUE_CATEGORY_META: {
    code: RevenueCategoryCode
    label: string
    shortLabel: string
    badgeClass: string
}[] = [
    {
        code: 'GENERAL_SUBSIDY',
        label: '1. เงินอุดหนุนทั่วไป (อุดหนุนรายหัว / ปัจจัยพื้นฐาน)',
        shortLabel: 'เงินอุดหนุนทั่วไป',
        badgeClass: 'bg-teal-950 text-[#98FB98] border-teal-500/40'
    },
    {
        code: 'SCHOOL_REVENUE',
        label: '2. เงินรายได้สถานศึกษา (ค่าบำรุงการศึกษา / ประกาศ ศธ. 2554)',
        shortLabel: 'เงินรายได้สถานศึกษา',
        badgeClass: 'bg-amber-950 text-amber-300 border-amber-500/40'
    },
    {
        code: 'OTHER_BUDGET',
        label: '3. เงินงบประมาณ / เงินนอกงบประมาณอื่น (บริจาค / อปท. / อุดหนุนเฉพาะกิจ)',
        shortLabel: 'เงินงบประมาณ/เงินอื่น',
        badgeClass: 'bg-sky-950 text-sky-300 border-sky-500/40'
    }
]

export interface StandardRevenuePreset {
    code: string
    revenue_category: RevenueCategoryCode
    item_name: string
    short_name: string
    calc_mode: 'PER_HEAD' | 'FIXED'
    target_grade_group: GradeGroupCode
    default_rate: number
    multiplier: number
    note: string
}

/**
 * รายการอ้างอิงมาตรฐานสำหรับนำเข้าคำนวณ (อัตราอ้างอิงปรับแก้ได้ตามยอดจัดสรรจริงของปีงบประมาณ)
 */
export const STANDARD_REVENUE_PRESETS: StandardRevenuePreset[] = [
    // --- หมวด 1: เงินอุดหนุนทั่วไป (รายหัวพื้นฐาน) ---
    {
        code: 'SUB_TEACH_K',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าจัดการเรียนการสอน (ระดับก่อนประถมศึกษา/อนุบาล)',
        short_name: 'ค่าจัดการเรียนฯ (อนุบาล)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'KINDERGARTEN',
        default_rate: 2040,
        multiplier: 1,
        note: 'อัตราอ้างอิง 2,040 บาท/คน/ปี (ปรับแก้ไขได้)'
    },
    {
        code: 'SUB_TEACH_P',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าจัดการเรียนการสอน (ระดับประถมศึกษา)',
        short_name: 'ค่าจัดการเรียนฯ (ประถม)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'PRIMARY',
        default_rate: 2280,
        multiplier: 1,
        note: 'อัตราอ้างอิง 2,280 บาท/คน/ปี (ปรับแก้ไขได้)'
    },
    {
        code: 'SUB_TEACH_L',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าจัดการเรียนการสอน (ระดับมัธยมศึกษาตอนต้น)',
        short_name: 'ค่าจัดการเรียนฯ (ม.ต้น)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'LOWER_SEC',
        default_rate: 4200,
        multiplier: 1,
        note: 'อัตราอ้างอิง 4,200 บาท/คน/ปี (ปรับแก้ไขได้)'
    },
    {
        code: 'SUB_TEACH_U',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าจัดการเรียนการสอน (ระดับมัธยมศึกษาตอนปลาย)',
        short_name: 'ค่าจัดการเรียนฯ (ม.ปลาย)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'UPPER_SEC',
        default_rate: 4560,
        multiplier: 1,
        note: 'อัตราอ้างอิง 4,560 บาท/คน/ปี (ปรับแก้ไขได้)'
    },
    {
        code: 'SUB_ACT_K',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนกิจกรรมพัฒนาคุณภาพผู้เรียน (ระดับอนุบาล)',
        short_name: 'กิจกรรมพัฒนาฯ (อนุบาล)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'KINDERGARTEN',
        default_rate: 430,
        multiplier: 1,
        note: 'อัตราอ้างอิง 430 บาท/คน/ปี'
    },
    {
        code: 'SUB_ACT_P',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนกิจกรรมพัฒนาคุณภาพผู้เรียน (ระดับประถมศึกษา)',
        short_name: 'กิจกรรมพัฒนาฯ (ประถม)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'PRIMARY',
        default_rate: 480,
        multiplier: 1,
        note: 'อัตราอ้างอิง 480 บาท/คน/ปี'
    },
    {
        code: 'SUB_ACT_L',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนกิจกรรมพัฒนาคุณภาพผู้เรียน (ระดับมัธยมศึกษาตอนต้น)',
        short_name: 'กิจกรรมพัฒนาฯ (ม.ต้น)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'LOWER_SEC',
        default_rate: 880,
        multiplier: 1,
        note: 'อัตราอ้างอิง 880 บาท/คน/ปี'
    },
    {
        code: 'SUB_ACT_U',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนกิจกรรมพัฒนาคุณภาพผู้เรียน (ระดับมัธยมศึกษาตอนปลาย)',
        short_name: 'กิจกรรมพัฒนาฯ (ม.ปลาย)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'UPPER_SEC',
        default_rate: 950,
        multiplier: 1,
        note: 'อัตราอ้างอิง 950 บาท/คน/ปี'
    },
    {
        code: 'SUB_EQUIP_K',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าอุปกรณ์การเรียน (ระดับอนุบาล — 2 ภาคเรียน)',
        short_name: 'ค่าอุปกรณ์ฯ (อนุบาล)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'KINDERGARTEN',
        default_rate: 145,
        multiplier: 2,
        note: 'ภาคเรียนละ 145 บาท × 2 ภาคเรียน'
    },
    {
        code: 'SUB_EQUIP_P',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าอุปกรณ์การเรียน (ระดับประถมศึกษา — 2 ภาคเรียน)',
        short_name: 'ค่าอุปกรณ์ฯ (ประถม)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'PRIMARY',
        default_rate: 220,
        multiplier: 2,
        note: 'ภาคเรียนละ 220 บาท × 2 ภาคเรียน'
    },
    {
        code: 'SUB_EQUIP_L',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าอุปกรณ์การเรียน (ระดับมัธยมศึกษาตอนต้น — 2 ภาคเรียน)',
        short_name: 'ค่าอุปกรณ์ฯ (ม.ต้น)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'LOWER_SEC',
        default_rate: 260,
        multiplier: 2,
        note: 'ภาคเรียนละ 260 บาท × 2 ภาคเรียน'
    },
    {
        code: 'SUB_EQUIP_U',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าอุปกรณ์การเรียน (ระดับมัธยมศึกษาตอนปลาย — 2 ภาคเรียน)',
        short_name: 'ค่าอุปกรณ์ฯ (ม.ปลาย)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'UPPER_SEC',
        default_rate: 260,
        multiplier: 2,
        note: 'ภาคเรียนละ 260 บาท × 2 ภาคเรียน'
    },
    {
        code: 'SUB_UNIFORM_K',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน (ระดับอนุบาล)',
        short_name: 'ค่าเครื่องแบบ (อนุบาล)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'KINDERGARTEN',
        default_rate: 325,
        multiplier: 1,
        note: 'อัตราอ้างอิง 325 บาท/คน/ปี'
    },
    {
        code: 'SUB_UNIFORM_P',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน (ระดับประถมศึกษา)',
        short_name: 'ค่าเครื่องแบบ (ประถม)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'PRIMARY',
        default_rate: 400,
        multiplier: 1,
        note: 'อัตราอ้างอิง 400 บาท/คน/ปี'
    },
    {
        code: 'SUB_UNIFORM_L',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน (ระดับมัธยมศึกษาตอนต้น)',
        short_name: 'ค่าเครื่องแบบ (ม.ต้น)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'LOWER_SEC',
        default_rate: 500,
        multiplier: 1,
        note: 'อัตราอ้างอิง 500 บาท/คน/ปี'
    },
    {
        code: 'SUB_UNIFORM_U',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน (ระดับมัธยมศึกษาตอนปลาย)',
        short_name: 'ค่าเครื่องแบบ (ม.ปลาย)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'UPPER_SEC',
        default_rate: 550,
        multiplier: 1,
        note: 'อัตราอ้างอิง 550 บาท/คน/ปี'
    },
    {
        code: 'SUB_BOOKS_ALL',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนค่าหนังสือเรียน (ระบุยอดจัดสรรรวมตามชั้นเรียน)',
        short_name: 'ค่าหนังสือเรียน',
        calc_mode: 'FIXED',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 1,
        note: 'กรอกยอดจัดสรรค่าหนังสือเรียนรวมทั้งปี'
    },
    {
        code: 'SUB_POOR_ALL',
        revenue_category: 'GENERAL_SUBSIDY',
        item_name: 'เงินอุดหนุนปัจจัยพื้นฐานสำหรับนักเรียนยากจน',
        short_name: 'ปัจจัยพื้นฐานนักเรียนยากจน',
        calc_mode: 'FIXED',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 1,
        note: 'กรอกตามยอดจัดสรรนักเรียนยากจน'
    },

    // --- หมวด 2: เงินรายได้สถานศึกษา (ประกาศ ศธ. 2554) ---
    {
        code: 'REV_SPECIAL_CLASS',
        revenue_category: 'SCHOOL_REVENUE',
        item_name: 'เงินบำรุงการศึกษาโครงการห้องเรียนพิเศษ (EP / MEP / Gifted)',
        short_name: 'ค่าบำรุงห้องเรียนพิเศษ',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 2,
        note: 'ระบุจำนวนนักเรียนห้องเรียนพิเศษและอัตราต่อภาคเรียน'
    },
    {
        code: 'REV_COMPUTER_AC',
        revenue_category: 'SCHOOL_REVENUE',
        item_name: 'เงินบำรุงการศึกษาค่าเรียนคอมพิวเตอร์ / ห้องเรียนปรับอากาศ',
        short_name: 'ค่าเรียนคอมฯ / ห้องแอร์',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 2,
        note: 'อัตราตามประกาศเก็บเงินบำรุงการศึกษาของสถานศึกษา'
    },
    {
        code: 'REV_HEALTH_INS',
        revenue_category: 'SCHOOL_REVENUE',
        item_name: 'เงินค่าประกันอุบัติเหตุนักเรียน / ค่าตรวจสุขภาพ',
        short_name: 'ค่าประกันอุบัติเหตุนักเรียน',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 1,
        note: 'คำนวณตามจำนวนนักเรียนทั้งหมด'
    },
    {
        code: 'REV_UTILITY_RENT',
        revenue_category: 'SCHOOL_REVENUE',
        item_name: 'เงินรายได้ค่าตอบแทนการใช้ทรัพย์สิน / ค่าบริการสถานที่',
        short_name: 'รายได้ค่าบริการ/สถานที่',
        calc_mode: 'FIXED',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 1,
        note: 'ประมาณการรายรับทั้งปีงบประมาณ'
    },

    // --- หมวด 3: เงินงบประมาณ / เงินนอกงบประมาณอื่น ---
    {
        code: 'OTH_DONATION',
        revenue_category: 'OTHER_BUDGET',
        item_name: 'เงินบริจาคเพื่อพัฒนาการศึกษา (ผ้าป่าการศึกษา / ระดมทรัพยากร)',
        short_name: 'เงินบริจาคพัฒนาการศึกษา',
        calc_mode: 'FIXED',
        target_grade_group: 'ALL',
        default_rate: 0,
        multiplier: 1,
        note: 'ประมาณการเงินบริจาคทั้งปี'
    },
    {
        code: 'OTH_LUNCH_LAO',
        revenue_category: 'OTHER_BUDGET',
        item_name: 'เงินอุดหนุนค่าอาหารกลางวันนักเรียน (รับโอนจาก อปท.)',
        short_name: 'ค่าอาหารกลางวัน (อปท.)',
        calc_mode: 'PER_HEAD',
        target_grade_group: 'PRIMARY',
        default_rate: 0,
        multiplier: 200,
        note: 'อัตราต่อวัน × 200 วันทำการ (เฉพาะระดับอนุบาล–ป.6)'
    }
]