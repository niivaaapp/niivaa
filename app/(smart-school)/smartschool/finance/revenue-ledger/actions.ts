'use server'

import { createClient } from '@/utils/supabase/server'
import { FUND_CATALOG } from '../fund-types/fundCatalog'

// ============================================================================
// Types & Constants
// ============================================================================

export type RevenueColumnKey =
    | 'state_property'
    | 'study_leave_fine'
    | 'procurement_fine'
    | 'donation_specific'
    | 'donation_general'
    | 'tuition_fundraising'
    | 'other_revenue'

export type PeriodMode = 'ACADEMIC_YEAR' | 'FISCAL_YEAR' | 'CUSTOM'

export interface RevenueLedgerRow {
    id: string
    trans_date: string
    buddhist_year: number
    month_num: number
    day_num: number
    doc_no: string
    description: string
    fund_type: string
    trans_type: string
    related_person: string
    amount: number
    auto_column: RevenueColumnKey
    note: string
}

const REVENUE_GROUPS = new Set(['REV_TUITION', 'REV_DONATION', 'REV_OTHER'])

const SUBSIDY_NAMES = new Set([
    'เงินอุดหนุนรายหัว',
    'เงินปัจจัยพื้นฐานฯ',
    'เงินค่าอาหารนักเรียนพักนอน',
    'เงินค่าอุปกรณ์การเรียน',
    'เงินค่าเครื่องแบบนักเรียน',
    'เงินค่าหนังสือเรียน',
    'ค่ากิจกรรมพัฒนาผู้เรียน'
])

const EXCLUDED_DEPOSIT_KEYWORDS = [
    'กสศ', 'กยศ', 'ภาษีหัก ณ ที่จ่าย', 'รายได้แผ่นดิน',
    'หลักประกันสัญญา', 'บำรุงลูกเสือ', 'บำรุงยุวกาชาด', 'อุดหนุนจาก อปท'
]

const TUITION_KEYWORDS = [
    'บำรุงการศึกษา', 'บกศ', 'ระดมทรัพยากร', 'ห้องเรียนพิเศษ',
    'EP', 'MEP', 'SME', 'ประกันชีวิต', 'ประกันอุบัติเหตุ',
    'ค่าสอนคอมพิวเตอร์', 'ค่าจ้างครู', 'ค่าจ้างบุคลากร', 'สาธารณูปโภค',
    'คู่มือนักเรียน', 'บัตรประจำตัว', 'ปฐมนิเทศ', 'วารสารโรงเรียน',
    'วิทยากรภายนอก', 'ปรับพื้นฐาน', 'ทักษะความถนัด', 'ทัศนศึกษา',
    'ตรวจสุขภาพ', 'ค่าอาหารนักเรียน', 'ค่าหอพัก', 'ค่าซักรีด'
]

const CATALOG_GROUP_MAP = new Map<string, string>(
    FUND_CATALOG.map(c => [c.default_name.trim(), c.report_group])
)

// ============================================================================
// Helpers
// ============================================================================

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function parseYMD(dateStr?: string | null): { y: number; m: number; d: number } | null {
    if (!dateStr) return null
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!match) return null
    return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) }
}

function inferFundGroup(fundName: string, schoolGroupMap: Map<string, string>): string {
    const clean = fundName.trim()
    if (schoolGroupMap.has(clean)) return schoolGroupMap.get(clean)!
    if (CATALOG_GROUP_MAP.has(clean)) return CATALOG_GROUP_MAP.get(clean)!
    if (SUBSIDY_NAMES.has(clean) || clean.includes('อุดหนุน')) return 'SUBSIDY'
    if (EXCLUDED_DEPOSIT_KEYWORDS.some(k => clean.includes(k))) return 'OTHER_DEPOSIT'
    if (TUITION_KEYWORDS.some(k => clean.includes(k))) return 'REV_TUITION'
    if (clean.includes('บริจาค') || clean.includes('กองทุนพัฒนา')) return 'REV_DONATION'
    if (
        clean.includes('รายได้สถานศึกษา') ||
        clean.includes('บำรุงสถานที่') ||
        clean.includes('ราชพัสดุ') ||
        clean.includes('ค่าปรับ') ||
        clean.includes('เบี้ยปรับ') ||
        clean.includes('จำหน่าย') ||
        clean.includes('ดอกเบี้ย')
    ) {
        return 'REV_OTHER'
    }
    return 'OTHER_DEPOSIT'
}

// จัดกลุ่มรายรับเงินรายได้สถานศึกษาลง 1 ใน 7 ช่อง ตามหนังสือ ศธ 04012/143
function classifyRevenueColumn(tx: any, reportGroup: string): RevenueColumnKey {
    const sub = String(tx.sub_item || '').trim()
    const fund = String(tx.fund_type || '').trim()
    const purpose = String(tx.purpose || '').trim()
    const combined = `${sub} ${fund} ${purpose}`

    // 1. ผลประโยชน์จากที่ราชพัสดุ
    if (combined.includes('ราชพัสดุ')) return 'state_property'

    // 2. เบี้ยปรับลาศึกษา (ต้องเช็กก่อนเบี้ยปรับซื้อ/จ้าง)
    if (combined.includes('ลาศึกษา')) return 'study_leave_fine'

    // 3. เบี้ยปรับซื้อ/จ้าง
    if (combined.includes('เบี้ยปรับ') || combined.includes('ค่าปรับ') || combined.includes('ผิดสัญญา')) {
        return 'procurement_fine'
    }

    // 4-5. เงินที่มีผู้มอบให้ (ต้องเช็ก "ไม่ชัดแจ้ง" ก่อน "ชัดแจ้ง" เสมอ)
    if (combined.includes('ไม่ชัดแจ้ง') || combined.includes('ไม่ระบุวัตถุประสงค์') || combined.includes('งานศพ')) {
        return 'donation_general'
    }
    if (
        combined.includes('ชัดแจ้ง') ||
        combined.includes('กองทุนพัฒนา') ||
        (combined.includes('บริจาค') && combined.includes('ทุนการศึกษา'))
    ) {
        return 'donation_specific'
    }
    if (reportGroup === 'REV_DONATION' || combined.includes('บริจาค')) {
        return 'donation_general'
    }

    // 6. เงินผลประโยชน์อื่น: เงินระดมฯ / เงิน บกศ.
    if (reportGroup === 'REV_TUITION' || TUITION_KEYWORDS.some(k => combined.includes(k))) {
        return 'tuition_fundraising'
    }

    // 7. เงินผลประโยชน์อื่น: รายได้อื่นๆ (จำหน่ายวัสดุ, บำรุงสถานที่, ดอกเบี้ย, ขายแบบ ฯลฯ)
    return 'other_revenue'
}

function resolveDateRange(params: {
    periodMode: PeriodMode
    thaiYear: number
    customStart?: string
    customEnd?: string
}) {
    const adYear = params.thaiYear - 543
    if (params.periodMode === 'ACADEMIC_YEAR') {
        // ปีการศึกษาไทยโดยทั่วไป: 16 พ.ค. ปีการศึกษา ถึง 15 พ.ค. ปีถัดไป
        return {
            startDate: `${adYear}-05-16`,
            endDate: `${adYear + 1}-05-15`,
            periodLabel: `ปีการศึกษา ${params.thaiYear}`
        }
    }
    if (params.periodMode === 'FISCAL_YEAR') {
        // ปีงบประมาณไทย: 1 ต.ค. ปีก่อนหน้า ถึง 30 ก.ย. ปีงบประมาณ
        return {
            startDate: `${adYear - 1}-10-01`,
            endDate: `${adYear}-09-30`,
            periodLabel: `ปีงบประมาณ ${params.thaiYear}`
        }
    }
    return {
        startDate: params.customStart || `${adYear}-05-16`,
        endDate: params.customEnd || `${adYear + 1}-05-15`,
        periodLabel: `ปีการศึกษา ${params.thaiYear}`
    }
}

// ============================================================================
// Server Action หลัก: ดึงข้อมูลทะเบียนคุมรายรับเงินรายได้สถานศึกษา
// ============================================================================

export async function getSchoolRevenueReceiptLedger(params: {
    periodMode: PeriodMode
    thaiYear: number
    customStart?: string
    customEnd?: string
    onlyClosedReports?: boolean
}) {
    const supabase = await createClient()
    try {
        const { data: schools, error: schErr } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name, finance_signatories')
            .limit(1)
        if (schErr) throw schErr

        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const { startDate, endDate, periodLabel } = resolveDateRange(params)

        const [settingsRes, fundTypesRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('educational_service_area')
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('fund_name, report_group')
                .eq('school_id', school.id)
        ])

        if (fundTypesRes.error) throw fundTypesRes.error

        const schoolGroupMap = new Map<string, string>()
        ;(fundTypesRes.data || []).forEach((sf: any) => {
            if (sf.fund_name?.trim() && sf.report_group) {
                schoolGroupMap.set(sf.fund_name.trim(), sf.report_group)
            }
        })

        // ดึงเฉพาะรายการรับจริงในช่วงวันที่เลือก
        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', school.id)
            .eq('trans_category', 'RECEIPT')
            .gte('trans_date', startDate)
            .lte('trans_date', endDate)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (params.onlyClosedReports) {
            txQuery = txQuery.not('daily_report_id', 'is', null)
        }

        const { data: txs, error: txErr } = await txQuery
        if (txErr) throw txErr

        const rows: RevenueLedgerRow[] = []

        ;(txs || []).forEach((tx: any) => {
            const fundType = String(tx.fund_type || '').trim()
            const subItem = String(tx.sub_item || '').trim()
            const group = inferFundGroup(fundType, schoolGroupMap)

            // ตรวจสอบว่าเป็นเงินรายได้สถานศึกษาหรือไม่ (ตัดเงินอุดหนุน/กสศ./กยศ./ภาษี/หลักประกันฯ ออก)
            const isExplicitExcludedSub =
                (subItem.includes('ดอกเบี้ยเงิน กสศ') ||
                    subItem.includes('ดอกเบี้ยเงิน กยศ') ||
                    subItem.includes('ดอกเบี้ยเงินอุดหนุน')) &&
                !fundType.includes('รายได้สถานศึกษา')

            if (!REVENUE_GROUPS.has(group) || isExplicitExcludedSub) return

            const ymd = parseYMD(tx.trans_date)
            if (!ymd) return

            const amt = round2(tx.amount)
            if (amt <= 0) return

            const autoColumn = classifyRevenueColumn(tx, group)
            const descText = subItem || String(tx.purpose || '').trim() || fundType || '-'

            const noteParts: string[] = []
            if (tx.related_person?.trim()) noteParts.push(tx.related_person.trim())
            if (fundType && fundType !== 'เงินรายได้สถานศึกษา' && !descText.includes(fundType)) {
                noteParts.push(fundType)
            }

            rows.push({
                id: tx.id,
                trans_date: tx.trans_date,
                buddhist_year: ymd.y + 543,
                month_num: ymd.m,
                day_num: ymd.d,
                doc_no: String(tx.doc_no || tx.payment_ref || '').trim(),
                description: descText,
                fund_type: fundType,
                trans_type: String(tx.trans_type || '').trim(),
                related_person: String(tx.related_person || '').trim(),
                amount: amt,
                auto_column: autoColumn,
                note: noteParts.join(' • ')
            })
        })

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                startDate,
                endDate,
                periodLabel,
                rows
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}