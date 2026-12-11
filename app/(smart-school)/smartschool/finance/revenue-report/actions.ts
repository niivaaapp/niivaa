'use server'

import { createClient } from '@/utils/supabase/server'
import { FUND_CATALOG } from '../fund-types/fundCatalog'
import { getSchoolSignatoryContext } from '../signatoryActions'
// ============================================================================
// Types & Constants
// ============================================================================

export type RevenueLineKey =
    | 'rev_state_property'
    | 'rev_study_leave_fine'
    | 'rev_procurement_fine'
    | 'rev_donation_specific'
    | 'rev_donation_general'
    | 'rev_tuition'
    | 'rev_interest'
    | 'rev_facility_fee'
    | 'rev_asset_sale'
    | 'rev_other'

export type ExpenseLineKey =
    | 'exp_personnel_temp'
    | 'exp_op_remuneration'
    | 'exp_op_services'
    | 'exp_op_materials'
    | 'exp_op_utilities'
    | 'exp_cap_equipment'
    | 'exp_cap_land_building'
    | 'exp_subsidy'
    | 'exp_other'

export interface RevenueReportTxItem {
    id: string
    side: 'RECEIPT' | 'PAYMENT'
    trans_date: string
    doc_no: string
    sub_item: string
    purpose: string
    fund_type: string
    trans_type: string
    expense_category: string
    related_person: string
    amount: number
    auto_line_key: RevenueLineKey | ExpenseLineKey
    other_group_label?: string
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
    'หลักประกันสัญญา', 'ประกันสัญญา', 'บำรุงลูกเสือ', 'บำรุงยุวกาชาด', 'อุดหนุนจาก อปท'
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

function isRevenueFund(fundType: string, subItem: string, schoolGroupMap: Map<string, string>): boolean {
    const group = inferFundGroup(fundType, schoolGroupMap)
    if (!REVENUE_GROUPS.has(group)) return false

    const isExplicitExcludedSub =
        (subItem.includes('ดอกเบี้ยเงิน กสศ') ||
            subItem.includes('ดอกเบี้ยเงิน กยศ') ||
            subItem.includes('ดอกเบี้ยเงินอุดหนุน')) &&
        !fundType.includes('รายได้สถานศึกษา')

    return !isExplicitExcludedSub
}

// จัดหมวดฝั่งรายรับ (ข้อ 1 - 6 ตามแบบฟอร์มรายงานการรับ-จ่ายเงินรายได้สถานศึกษา)
function classifyReceiptLine(tx: any, reportGroup: string): RevenueLineKey {
    const sub = String(tx.sub_item || '').trim()
    const fund = String(tx.fund_type || '').trim()
    const purpose = String(tx.purpose || '').trim()
    const combined = `${sub} ${fund} ${purpose}`

    if (combined.includes('ราชพัสดุ')) return 'rev_state_property'
    if (combined.includes('ลาศึกษา')) return 'rev_study_leave_fine'
    if (combined.includes('เบี้ยปรับ') || combined.includes('ค่าปรับ') || combined.includes('ผิดสัญญา')) {
        return 'rev_procurement_fine'
    }

    if (combined.includes('ไม่ชัดแจ้ง') || combined.includes('ไม่ระบุวัตถุประสงค์') || combined.includes('งานศพ')) {
        return 'rev_donation_general'
    }
    if (
        combined.includes('ชัดแจ้ง') ||
        combined.includes('กองทุนพัฒนา') ||
        (combined.includes('บริจาค') && combined.includes('ทุนการศึกษา'))
    ) {
        return 'rev_donation_specific'
    }
    if (reportGroup === 'REV_DONATION' || combined.includes('บริจาค')) {
        return 'rev_donation_general'
    }

    if (reportGroup === 'REV_TUITION' || TUITION_KEYWORDS.some(k => combined.includes(k))) {
        return 'rev_tuition'
    }

    if (combined.includes('ดอกเบี้ย')) return 'rev_interest'
    if (combined.includes('บำรุงสถานที่') || combined.includes('ค่าเช่าสถานที่') || combined.includes('ใช้สถานที่')) {
        return 'rev_facility_fee'
    }
    if (combined.includes('จำหน่ายวัสดุ') || combined.includes('จำหน่ายพัสดุ') || combined.includes('ขายทอดตลาด')) {
        return 'rev_asset_sale'
    }

    return 'rev_other'
}

// จัดหมวดฝั่งรายจ่าย (ข้อ 1 - 5 ตามโครงสร้างงบประมาณของสำนักงบประมาณ/กรมบัญชีกลาง)
function classifyExpenseLine(tx: any): { key: ExpenseLineKey; otherLabel?: string } {
    const cat = String(tx.expense_category || '').trim()
    const sub = String(tx.sub_item || '').trim()
    const purpose = String(tx.purpose || '').trim()
    const combined = `${sub} ${purpose}`

    // 1. งบบุคลากร รายการค่าจ้างชั่วคราว (เช็กก่อนค่าตอบแทนทั่วไป)
    if (
        combined.includes('ค่าจ้างชั่วคราว') ||
        combined.includes('ลูกจ้างชั่วคราว') ||
        combined.includes('ครูอัตราจ้าง') ||
        combined.includes('จ้างครู') ||
        combined.includes('จ้างบุคลากร') ||
        combined.includes('ประกันสังคม')
    ) {
        return { key: 'exp_personnel_temp' }
    }

    // 3.2 ค่าที่ดินและสิ่งก่อสร้าง (เช็กก่อนค่าครุภัณฑ์)
    if (
        combined.includes('ที่ดิน') ||
        combined.includes('สิ่งก่อสร้าง') ||
        combined.includes('ก่อสร้างอาคาร') ||
        combined.includes('ปรับปรุงอาคาร') ||
        combined.includes('ต่อเติมอาคาร')
    ) {
        return { key: 'exp_cap_land_building' }
    }

    // อ้างอิงจาก expense_category ที่ผู้ใช้เลือกไว้ในหน้า Data Entry เป็นหลักก่อน
    if (cat === 'ค่าตอบแทน') return { key: 'exp_op_remuneration' }
    if (cat === 'ค่าใช้สอย') return { key: 'exp_op_services' }
    if (cat === 'ค่าวัสดุ') return { key: 'exp_op_materials' }
    if (cat === 'ค่าสาธารณูปโภค') return { key: 'exp_op_utilities' }
    if (cat === 'ค่าครุภัณฑ์') return { key: 'exp_cap_equipment' }
    if (cat === 'เงินอุดหนุน/ทุนการศึกษา') return { key: 'exp_subsidy' }
    if (cat === 'อื่นๆ' || cat === 'นำส่งเงิน/คืนเงิน') {
        return { key: 'exp_other', otherLabel: sub || purpose || 'รายจ่ายอื่น ๆ' }
    }

    // กรณีรายการเก่ายังไม่ได้ระบุ expense_category -> เดาจากข้อความรายการย่อยและวัตถุประสงค์
    if (
        combined.includes('ไฟฟ้า') ||
        combined.includes('น้ำประปา') ||
        combined.includes('อินเทอร์เนต') ||
        combined.includes('อินเทอร์เน็ต') ||
        combined.includes('โทรศัพท์') ||
        combined.includes('ไปรษณีย์') ||
        combined.includes('สาธารณูปโภค')
    ) {
        return { key: 'exp_op_utilities' }
    }
    if (combined.includes('ครุภัณฑ์')) return { key: 'exp_cap_equipment' }
    if (
        combined.includes('วัสดุ') ||
        combined.includes('ตรายาง') ||
        combined.includes('เวชภัณฑ์') ||
        combined.includes('น้ำมัน') ||
        combined.includes('หนังสือ') ||
        combined.includes('อุปกรณ์')
    ) {
        return { key: 'exp_op_materials' }
    }
    if (
        combined.includes('วิทยากร') ||
        combined.includes('ค่าตอบแทน') ||
        combined.includes('ค่าสอนพิเศษ') ||
        combined.includes('ค่าล่วงเวลา')
    ) {
        return { key: 'exp_op_remuneration' }
    }
    if (
        combined.includes('ทุนการศึกษา') ||
        combined.includes('เงินอุดหนุน') ||
        combined.includes('สมทบทุน')
    ) {
        return { key: 'exp_subsidy' }
    }
    if (
        combined.includes('ไปราชการ') ||
        combined.includes('จ้างเหมา') ||
        combined.includes('จัดงาน') ||
        combined.includes('ฝึกอบรม') ||
        combined.includes('ป้ายไวนิล') ||
        combined.includes('ถ่ายเอกสาร') ||
        combined.includes('อาหาร') ||
        combined.includes('ซ่อมแซม') ||
        combined.includes('ประกันชีวิต') ||
        combined.includes('ประกันอุบัติเหตุ') ||
        combined.includes('ทัศนศึกษา')
    ) {
        return { key: 'exp_op_services' }
    }

    return { key: 'exp_other', otherLabel: sub || purpose || 'รายจ่ายอื่น ๆ' }
}

// ============================================================================
// Server Action หลัก: ประมวลผลรายงานการรับ - จ่ายเงินรายได้สถานศึกษา
// ============================================================================

export async function getSchoolRevenueDisbursementReport(params: {
    fiscalYear: number
    asOfDate: string // วันสิ้นสุดการรายงาน (เช่น 2024-12-30, 2025-03-31, 2025-09-30)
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

        const adEndYear = params.fiscalYear - 543
        const adStartYear = adEndYear - 1
        const fyStartDate = `${adStartYear}-10-01`
        const fyEndDate = `${adEndYear}-09-30`
        const effectiveEndDate = params.asOfDate || fyEndDate

        const [
            settingsRes,
            fundTypesRes,
            prevYearRepRes,
            midYearOpenRes,
            cutoffRepRes,
            signatoryContext
        ] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('educational_service_area')
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('fund_name, short_name, report_group, sort_order')
                .eq('school_id', school.id),
            // ยอดยกมาจากปีงบประมาณที่ผ่านมา (รายงานล่าสุดก่อน 1 ต.ค.)
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, fund_balances')
                .eq('school_id', school.id)
                .lt('report_date', fyStartDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            // กรณีเริ่มใช้ระบบกลางปีงบประมาณ
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, fund_balances')
                .eq('school_id', school.id)
                .eq('is_opening_balance', true)
                .gte('report_date', fyStartDate)
                .lte('report_date', effectiveEndDate)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle(),
            // รายงานเงินคงเหลือประจำวันล่าสุด ณ หรือก่อนวันตัดยอด (ใช้กระทบยอดยกไป)
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, fund_balances')
                .eq('school_id', school.id)
                .lte('report_date', effectiveEndDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            // ดึงรายชื่อผู้อำนวยการและผู้ลงนามของโรงเรียน (รายการที่ 6)
            getSchoolSignatoryContext(school.id)
        ])

        if (fundTypesRes.error) throw fundTypesRes.error
        if (prevYearRepRes.error) throw prevYearRepRes.error
        if (midYearOpenRes.error) throw midYearOpenRes.error
        if (cutoffRepRes.error) throw cutoffRepRes.error

        const schoolGroupMap = new Map<string, string>()
            ; (fundTypesRes.data || []).forEach((sf: any) => {
                if (sf.fund_name?.trim() && sf.report_group) {
                    schoolGroupMap.set(sf.fund_name.trim(), sf.report_group)
                }
            })

        // 1. คำนวณยอดยกมาของเงินรายได้สถานศึกษาทุกประเภทย่อย
        const openingReport = prevYearRepRes.data || midYearOpenRes.data || null
        const isMidYearOpening = !prevYearRepRes.data && Boolean(midYearOpenRes.data)
        let openingBalance = 0
        let openingCash = 0
        let openingBank = 0
        let openingLoan = 0

        if (openingReport?.fund_balances?.length) {
            openingReport.fund_balances.forEach((f: any) => {
                const ft = String(f.fund_type || '').trim()
                if (!isRevenueFund(ft, '', schoolGroupMap)) return
                const hasSplit = f.cash_balance !== undefined || f.bank_balance !== undefined || f.loan_balance !== undefined
                if (hasSplit) {
                    const c = round2(f.cash_balance)
                    const b = round2(f.bank_balance)
                    const l = round2(f.loan_balance)
                    const t = f.balance !== undefined ? round2(f.balance) : round2(c + b + l)
                    openingCash = round2(openingCash + c)
                    openingBank = round2(openingBank + b)
                    openingLoan = round2(openingLoan + l)
                    openingBalance = round2(openingBalance + t)
                } else {
                    const t = round2(f.balance)
                    openingBank = round2(openingBank + t)
                    openingBalance = round2(openingBalance + t)
                }
            })
        }

        // 2. ดึงรายการรับจริงและจ่ายจริงของเงินรายได้สถานศึกษาในช่วงปีงบประมาณถึง effectiveEndDate
        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', school.id)
            .lte('trans_date', effectiveEndDate)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (isMidYearOpening && openingReport?.report_date) {
            txQuery = txQuery.gt('trans_date', openingReport.report_date)
        } else {
            txQuery = txQuery.gte('trans_date', fyStartDate)
        }

        if (params.onlyClosedReports) {
            txQuery = txQuery.not('daily_report_id', 'is', null)
        }

        const { data: allTxs, error: txErr } = await txQuery
        if (txErr) throw txErr

        const transactions: RevenueReportTxItem[] = []

            ; (allTxs || []).forEach((tx: any) => {
                const ft = String(tx.fund_type || '').trim()
                const sub = String(tx.sub_item || '').trim()
                const tType = String(tx.trans_type || '').trim()
                const cat = String(tx.trans_category || '').trim()

                if (!isRevenueFund(ft, sub, schoolGroupMap)) return

                const amt = round2(tx.amount)
                if (amt <= 0) return

                // คัดเฉพาะรับจริงและจ่ายจริง (ตัดรายการเปลี่ยนสภาพเงิน เช่น ถอน/ฝาก/จ่ายยืม/คืนสด ออก)
                const isVoucherSettle = cat === 'LOAN_SETTLE_VOUCHER' || tType === '(จ่าย)ส่งใช้คืนเงินยืม'
                const isCashLoanReturn = tType === 'เปลี่ยนสภาพรับคืนเงินยืม' || tType === 'รับคืนเงินยืม'

                if (isCashLoanReturn) return

                if (cat === 'RECEIPT') {
                    const group = inferFundGroup(ft, schoolGroupMap)
                    const autoKey = classifyReceiptLine(tx, group)
                    transactions.push({
                        id: tx.id,
                        side: 'RECEIPT',
                        trans_date: tx.trans_date,
                        doc_no: String(tx.doc_no || tx.payment_ref || '').trim(),
                        sub_item: sub,
                        purpose: String(tx.purpose || '').trim(),
                        fund_type: ft,
                        trans_type: tType,
                        expense_category: '',
                        related_person: String(tx.related_person || '').trim(),
                        amount: amt,
                        auto_line_key: autoKey
                    })
                } else if (cat === 'PAYMENT' || isVoucherSettle) {
                    const classified = classifyExpenseLine(tx)
                    transactions.push({
                        id: tx.id,
                        side: 'PAYMENT',
                        trans_date: tx.trans_date,
                        doc_no: String(tx.doc_no || tx.payment_ref || '').trim(),
                        sub_item: sub,
                        purpose: String(tx.purpose || '').trim(),
                        fund_type: ft,
                        trans_type: tType,
                        expense_category: String(tx.expense_category || '').trim(),
                        related_person: String(tx.related_person || '').trim(),
                        amount: amt,
                        auto_line_key: classified.key,
                        other_group_label: classified.otherLabel
                    })
                }
            })

        // 3. ยอดคงเหลือเงินรายได้สถานศึกษา ณ สิ้นงวดจากรายงานเงินคงเหลือประจำวัน (ใช้เทียบความถูกต้อง + แตก สด/ฝาก/ยืม)
        let dailyReportClosing = {
            reportDate: cutoffRepRes.data?.report_date || null,
            cash: 0,
            bank: 0,
            loan: 0,
            total: 0
        }

        if (cutoffRepRes.data?.fund_balances?.length) {
            cutoffRepRes.data.fund_balances.forEach((f: any) => {
                const ft = String(f.fund_type || '').trim()
                if (!isRevenueFund(ft, '', schoolGroupMap)) return
                const hasSplit = f.cash_balance !== undefined || f.bank_balance !== undefined || f.loan_balance !== undefined
                if (hasSplit) {
                    const c = round2(f.cash_balance)
                    const b = round2(f.bank_balance)
                    const l = round2(f.loan_balance)
                    const t = f.balance !== undefined ? round2(f.balance) : round2(c + b + l)
                    dailyReportClosing.cash = round2(dailyReportClosing.cash + c)
                    dailyReportClosing.bank = round2(dailyReportClosing.bank + b)
                    dailyReportClosing.loan = round2(dailyReportClosing.loan + l)
                    dailyReportClosing.total = round2(dailyReportClosing.total + t)
                } else {
                    const t = round2(f.balance)
                    dailyReportClosing.bank = round2(dailyReportClosing.bank + t)
                    dailyReportClosing.total = round2(dailyReportClosing.total + t)
                }
            })
        }

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                fiscalYear: params.fiscalYear,
                fyStartDate,
                asOfDate: effectiveEndDate,
                openingDate: openingReport?.report_date || fyStartDate,
                isMidYearOpening,
                openingBalance,
                signatoryContext,
                openingSplit: { cash: openingCash, bank: openingBank, loan: openingLoan },
                transactions,
                dailyReportClosing
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}