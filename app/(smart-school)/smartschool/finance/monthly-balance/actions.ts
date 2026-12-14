'use server'

import { createClient } from '@/utils/supabase/server'
import { FUND_CATALOG } from '../fund-types/fundCatalog'

// ============================================================================
// Types & Constants
// ============================================================================

export interface ReportDateOption {
    id: string
    report_date: string
    fiscal_year: number
    is_opening_balance: boolean
    is_verified: boolean
}

export interface MonthlyBalanceItem {
    key: string
    label: string
    sourceFundNames: string[]
    amount: number
    cash_balance: number
    bank_balance: number
    loan_balance: number
    isCoreRow: boolean
    isSubItem?: boolean
    note?: string
}

export interface RevenueSubItem {
    fund_type: string
    display_name: string
    report_group: string
    amount: number
    cash_balance: number
    bank_balance: number
    loan_balance: number
}

const CATALOG_GROUP_MAP = new Map<string, string>(
    FUND_CATALOG.map(c => [c.default_name.trim(), c.report_group])
)

const CORE_SUBSIDY_ROWS: Array<{ matchNames: string[]; label: string }> = [
    { matchNames: ['เงินอุดหนุนรายหัว', 'เงินอุดหนุนค่าใช้จ่ายรายหัว'], label: 'เงินอุดหนุนค่าใช้จ่ายรายหัว' },
    { matchNames: ['เงินปัจจัยพื้นฐานฯ', 'เงินอุดหนุนปัจจัยพื้นฐานสำหรับนักเรียนยากจน'], label: 'เงินอุดหนุนปัจจัยพื้นฐานสำหรับนักเรียนยากจน' },
    { matchNames: ['เงินค่าหนังสือเรียน'], label: 'เงินค่าหนังสือเรียน' },
    { matchNames: ['เงินค่าอุปกรณ์การเรียน'], label: 'เงินค่าอุปกรณ์การเรียน' },
    { matchNames: ['เงินค่าเครื่องแบบนักเรียน'], label: 'เงินค่าเครื่องแบบนักเรียน' },
    { matchNames: ['ค่ากิจกรรมพัฒนาผู้เรียน', 'เงินค่ากิจกรรมพัฒนาคุณภาพผู้เรียน'], label: 'เงินค่ากิจกรรมพัฒนาคุณภาพผู้เรียน' }
]

const TUITION_KEYWORDS = [
    'บำรุงการศึกษา', 'ห้องเรียนพิเศษ', 'EP', 'MEP', 'SME', 'ค่าประกันชีวิต', 'ประกันอุบัติเหตุ',
    'ค่าสอนคอมพิวเตอร์', 'ค่าจ้างครู', 'ค่าจ้างบุคลากร', 'สาธารณูปโภค', 'คู่มือนักเรียน',
    'บัตรประจำตัว', 'ปฐมนิเทศ', 'วารสารโรงเรียน', 'วิทยากรภายนอก', 'ปรับพื้นฐาน',
    'ทักษะความถนัด', 'ทัศนศึกษา', 'ตรวจสุขภาพ', 'ค่าอาหารนักเรียน', 'ค่าหอพัก', 'ค่าซักรีด'
]

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(
    supabase: any
): Promise<{ id: string; name: string; finance_signatories: any } | null> {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null

    // 1) ค้นหาจากตารางบุคลากรด้วย user_id
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        schoolId = empByUid.school_id
    }

    // 2) ค้นหาจากอีเมลในตารางบุคลากร
    if (!schoolId && user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()

        if (empByEmail?.school_id) {
            schoolId = empByEmail.school_id
        }
    }

    // 3) ค้นหาจากผู้สร้าง/เจ้าของโรงเรียน (owner_id)
    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name, finance_signatories')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool?.id
            ? {
                  id: ownedSchool.id,
                  name: ownedSchool.name,
                  finance_signatories: ownedSchool.finance_signatories || null
              }
            : null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name, finance_signatories')
        .eq('id', schoolId)
        .maybeSingle()

    return school?.id
        ? {
              id: school.id,
              name: school.name,
              finance_signatories: school.finance_signatories || null
          }
        : null
}

function getMonthEndDateYMD(fiscalYear: number, month: number): string {
    const adEndYear = fiscalYear - 543
    const targetAdYear = month >= 10 ? adEndYear - 1 : adEndYear
    const lastDay = new Date(targetAdYear, month, 0).getDate()
    return `${targetAdYear}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

function getMonthStartDateYMD(fiscalYear: number, month: number): string {
    const adEndYear = fiscalYear - 543
    const targetAdYear = month >= 10 ? adEndYear - 1 : adEndYear
    return `${targetAdYear}-${String(month).padStart(2, '0')}-01`
}

function isSubsidyInterestName(name: string): boolean {
    const clean = name.trim()
    return clean.includes('ดอกเบี้ย') && clean.includes('อุดหนุน')
}

function isTreasuryRevenueName(name: string): boolean {
    const clean = name.trim()
    return clean.includes('รายได้แผ่นดิน') || isSubsidyInterestName(clean)
}

function inferGroup(name: string, metaMap: Map<string, any>): string {
    const clean = name.trim()
    if (metaMap.has(clean) && metaMap.get(clean)?.report_group) {
        return metaMap.get(clean).report_group
    }
    if (CATALOG_GROUP_MAP.has(clean)) return CATALOG_GROUP_MAP.get(clean)!
    if (clean.includes('งบประมาณ') && !clean.includes('นอกงบประมาณ')) return 'BUDGET'
    if (isTreasuryRevenueName(clean)) return 'TREASURY'
    if (
        clean.includes('อุดหนุนรายหัว') ||
        clean.includes('ปัจจัยพื้นฐาน') ||
        clean.includes('หนังสือเรียน') ||
        clean.includes('อุปกรณ์การเรียน') ||
        clean.includes('เครื่องแบบนักเรียน') ||
        clean.includes('กิจกรรมพัฒนา') ||
        clean.includes('อาหารนักเรียนพักนอน')
    ) {
        return 'SUBSIDY'
    }
    if (TUITION_KEYWORDS.some(k => clean.includes(k))) return 'REV_TUITION'
    if (clean.includes('บริจาค') || clean.includes('ระดมทรัพยากร') || clean.includes('กองทุนพัฒนา')) return 'REV_DONATION'
    if (
        clean === 'เงินรายได้สถานศึกษา' ||
        clean.includes('บำรุงสถานที่') ||
        clean.includes('ราชพัสดุ') ||
        clean.includes('ค่าปรับ') ||
        clean.includes('เบี้ยปรับ') ||
        clean.includes('ดอกเบี้ย')
    ) {
        return 'REV_OTHER'
    }
    return 'OTHER_DEPOSIT'
}

// ============================================================================
// 1. โหลดรายชื่อรายงานประจำวันที่มีอยู่ในระบบ (สำหรับตัวเลือกเดือน/วันที่)
// ============================================================================

export async function getMonthlyBalanceSetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [settingsRes, reportsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('id, report_date, fiscal_year, is_opening_balance, is_verified')
                .eq('school_id', school.id)
                .order('report_date', { ascending: false })
        ])

        if (reportsRes.error) throw reportsRes.error

        return {
            success: true,
            data: {
                school: {
                    id: school.id,
                    name: settingsRes.data?.school_name || school.name
                },
                reports: (reportsRes.data || []) as ReportDateOption[]
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. ประมวลผลรายงานประเภทเงินคงเหลือ ณ สิ้นเดือน หรือ ณ วันที่รายงานที่เลือก
// ============================================================================

export async function getMonthlyFundBalanceReport(params: {
    reportId?: string | null
    fiscalYear?: number
    month?: number // 1-12
}) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        // ค้นหารายงานเป้าหมาย: จาก reportId โดยตรง หรือรายงานล่าสุดที่ไม่เกินวันสิ้นเดือนที่เลือก
        let targetReport: any = null
        let periodEndDate: string | null = null
        let periodStartDate: string | null = null

        if (params.reportId) {
            const { data, error } = await supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('id', params.reportId)
                .eq('school_id', school.id)
                .maybeSingle()
            if (error) throw error
            targetReport = data
        } else if (params.fiscalYear && params.month) {
            periodEndDate = getMonthEndDateYMD(params.fiscalYear, params.month)
            periodStartDate = getMonthStartDateYMD(params.fiscalYear, params.month)
            const { data, error } = await supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .lte('report_date', periodEndDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle()
            if (error) throw error
            targetReport = data
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle()
            if (error) throw error
            targetReport = data
        }

        const { data: settingsData } = await supabase
            .schema('core')
            .from('school_settings')
            .select('school_name, educational_service_area')
            .eq('school_id', school.id)
            .maybeSingle()

        const resolvedSchoolInfo = {
            ...school,
            name: settingsData?.school_name || school.name,
            educational_service_area: settingsData?.educational_service_area || ''
        }

        if (!targetReport) {
            return {
                success: true,
                data: {
                    school: resolvedSchoolInfo,
                    report: null,
                    message: 'ยังไม่พบรายงานเงินคงเหลือประจำวันในช่วงเวลาที่เลือก'
                }
            }
        }

        const [fundTypesRes, prevMonthReportRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('fund_name, short_name, report_group, sort_order')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('sort_order', { ascending: true }),
            // ดึงรายงานก่อนต้นเดือนที่เลือก (หรือวันก่อนหน้า) เพื่อเทียบยอดเพิ่ม/ลดบน Dashboard
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, cash_closing, bank_balances, outstanding_loans, fund_balances')
                .eq('school_id', school.id)
                .lt('report_date', periodStartDate || targetReport.report_date)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle()
        ])

        if (fundTypesRes.error) throw fundTypesRes.error
        if (prevMonthReportRes.error) throw prevMonthReportRes.error

        const fundMetaMap = new Map<string, any>()
        const sortOrderMap = new Map<string, number>()
        ;(fundTypesRes.data || []).forEach((sf: any, idx: number) => {
            const clean = String(sf.fund_name || '').trim()
            if (!clean) return
            fundMetaMap.set(clean, sf)
            sortOrderMap.set(clean, sf.sort_order ?? (idx + 1) * 10)
        })

        // รวบรวมยอดคงเหลือแต่ละประเภทเงินจากรายงานเป้าหมาย (ป้องกันการนับซ้ำด้วย consumedSet)
        interface RawFund {
            fund_type: string
            balance: number
            cash_balance: number
            bank_balance: number
            loan_balance: number
        }
        const rawFunds: RawFund[] = (targetReport.fund_balances || []).map((f: any) => {
            const hasSplit = f.cash_balance !== undefined || f.bank_balance !== undefined || f.loan_balance !== undefined
            const cash = hasSplit ? round2(f.cash_balance) : 0
            const bank = hasSplit ? round2(f.bank_balance) : round2(f.balance)
            const loan = hasSplit ? round2(f.loan_balance) : 0
            const bal = f.balance !== undefined ? round2(f.balance) : round2(cash + bank + loan)
            return {
                fund_type: String(f.fund_type || '').trim(),
                balance: bal,
                cash_balance: cash,
                bank_balance: bank,
                loan_balance: loan
            }
        })

        const consumed = new Set<number>()
        const pickMatching = (predicate: (f: RawFund) => boolean): RawFund[] => {
            const picked: RawFund[] = []
            rawFunds.forEach((f, idx) => {
                if (consumed.has(idx)) return
                if (predicate(f)) {
                    consumed.add(idx)
                    picked.push(f)
                }
            })
            return picked
        }

        const sumPicked = (list: RawFund[]) => ({
            amount: round2(list.reduce((s, x) => s + x.balance, 0)),
            cash_balance: round2(list.reduce((s, x) => s + x.cash_balance, 0)),
            bank_balance: round2(list.reduce((s, x) => s + x.bank_balance, 0)),
            loan_balance: round2(list.reduce((s, x) => s + x.loan_balance, 0)),
            sourceFundNames: list.map(x => x.fund_type)
        })

        // ---------------- หมวด 1: เงินงบประมาณ ----------------
        const budgetPicked = pickMatching(f => inferGroup(f.fund_type, fundMetaMap) === 'BUDGET')
        const budgetItems: MonthlyBalanceItem[] = budgetPicked
            .filter(f => Math.abs(f.balance) > 0.005)
            .map(f => ({
                key: `BUDGET_${f.fund_type}`,
                label: f.fund_type,
                sourceFundNames: [f.fund_type],
                amount: f.balance,
                cash_balance: f.cash_balance,
                bank_balance: f.bank_balance,
                loan_balance: f.loan_balance,
                isCoreRow: false
            }))

        // ---------------- หมวด 3: เงินรายได้แผ่นดิน (คัดออกก่อนเพื่อไม่ให้ปนกับรายได้สถานศึกษา) ----------------
        const subsidyInterestPicked = pickMatching(f => isSubsidyInterestName(f.fund_type))
        const otherTreasuryPicked = pickMatching(f => f.fund_type.includes('รายได้แผ่นดิน'))

        const treasuryItems: MonthlyBalanceItem[] = [
            {
                key: 'TREASURY_SUBSIDY_INTEREST',
                label: 'เงินดอกเบี้ยเงินฝากเงินอุดหนุนทั่วไป',
                ...sumPicked(subsidyInterestPicked),
                isCoreRow: true
            }
        ]
        if (otherTreasuryPicked.length > 0 && Math.abs(sumPicked(otherTreasuryPicked).amount) > 0.005) {
            treasuryItems.push({
                key: 'TREASURY_GENERAL',
                label: 'เงินรายได้แผ่นดิน (ค่าปรับ/ขายแบบ/อื่นๆ รอนำส่ง)',
                ...sumPicked(otherTreasuryPicked),
                isCoreRow: false
            })
        }

        // ---------------- หมวด 2: เงินนอกงบประมาณ ----------------
        // 2.1 เงินอุดหนุนหลัก 6 รายการตามแบบฟอร์ม
        const subsidyCoreItems: MonthlyBalanceItem[] = CORE_SUBSIDY_ROWS.map((row, idx) => {
            const matched = pickMatching(f => row.matchNames.includes(f.fund_type))
            return {
                key: `SUBSIDY_${idx}`,
                label: row.label,
                ...sumPicked(matched),
                isCoreRow: true
            }
        })

        // อุดหนุนเพิ่มเติม (เช่น ค่าอาหารนักเรียนพักนอน) แสดงเฉพาะเมื่อมียอดคงเหลือ
        const extraSubsidyPicked = pickMatching(
            f => inferGroup(f.fund_type, fundMetaMap) === 'SUBSIDY' && !f.fund_type.includes('อปท')
        )
        const subsidyExtraItems: MonthlyBalanceItem[] = extraSubsidyPicked
            .filter(f => Math.abs(f.balance) > 0.005)
            .sort((a, b) => (sortOrderMap.get(a.fund_type) ?? 999) - (sortOrderMap.get(b.fund_type) ?? 999))
            .map(f => ({
                key: `SUBSIDY_EXTRA_${f.fund_type}`,
                label: f.fund_type,
                sourceFundNames: [f.fund_type],
                amount: f.balance,
                cash_balance: f.cash_balance,
                bank_balance: f.bank_balance,
                loan_balance: f.loan_balance,
                isCoreRow: false
            }))

        // 2.2 เงินรายได้สถานศึกษา (รวมทุกประเภทย่อย + แตกย่อยให้เลือกแสดง)
        const revenuePicked = pickMatching(f => {
            const g = inferGroup(f.fund_type, fundMetaMap)
            return g === 'REV_TUITION' || g === 'REV_DONATION' || g === 'REV_OTHER'
        })
        const revenueSum = sumPicked(revenuePicked)
        const revenueSubItems: RevenueSubItem[] = revenuePicked
            .filter(f => Math.abs(f.balance) > 0.005)
            .sort((a, b) => {
                const oa = sortOrderMap.get(a.fund_type) ?? 999
                const ob = sortOrderMap.get(b.fund_type) ?? 999
                if (oa !== ob) return oa - ob
                return a.fund_type.localeCompare(b.fund_type, 'th')
            })
            .map(f => ({
                fund_type: f.fund_type,
                display_name: fundMetaMap.get(f.fund_type)?.short_name?.trim() || f.fund_type,
                report_group: inferGroup(f.fund_type, fundMetaMap),
                amount: f.balance,
                cash_balance: f.cash_balance,
                bank_balance: f.bank_balance,
                loan_balance: f.loan_balance
            }))

        // 2.3 เงินอุดหนุนจาก อปท., กสศ., กยศ., หลักประกันสัญญา, ภาษีหัก ณ ที่จ่าย
        const localGovPicked = pickMatching(f => f.fund_type.includes('อปท'))
        const eefPicked = pickMatching(f => f.fund_type.includes('กสศ'))
        const slfPicked = pickMatching(f => f.fund_type.includes('กยศ'))
        const guaranteePicked = pickMatching(f => f.fund_type.includes('หลักประกันสัญญา') || f.fund_type.includes('ประกันสัญญา'))
        const taxPicked = pickMatching(f => f.fund_type.includes('ภาษีหัก ณ ที่จ่าย'))

        // 2.4 เงินฝากนอกงบประมาณอื่นๆ ที่เหลืออยู่ (เช่น ลูกเสือ, ยุวกาชาด ฯลฯ) แสดงเฉพาะเมื่อมียอด != 0
        const remainingOtherPicked = pickMatching(() => true)
        const extraOtherItems: MonthlyBalanceItem[] = remainingOtherPicked
            .filter(f => Math.abs(f.balance) > 0.005)
            .sort((a, b) => (sortOrderMap.get(a.fund_type) ?? 999) - (sortOrderMap.get(b.fund_type) ?? 999))
            .map(f => ({
                key: `OTHER_${f.fund_type}`,
                label: f.fund_type,
                sourceFundNames: [f.fund_type],
                amount: f.balance,
                cash_balance: f.cash_balance,
                bank_balance: f.bank_balance,
                loan_balance: f.loan_balance,
                isCoreRow: false
            }))

        const nonBudgetPostRevenueItems: MonthlyBalanceItem[] = [
            { key: 'LOCAL_GOV', label: 'เงินอุดหนุนจาก อปท.', ...sumPicked(localGovPicked), isCoreRow: true },
            { key: 'EEF', label: 'เงิน กสศ', ...sumPicked(eefPicked), isCoreRow: true },
            { key: 'SLF', label: 'เงิน กยศ', ...sumPicked(slfPicked), isCoreRow: true },
            ...extraOtherItems,
            { key: 'GUARANTEE', label: 'เงินประกันสัญญา', ...sumPicked(guaranteePicked), isCoreRow: true },
            { key: 'WITHHOLDING_TAX', label: 'เงินภาษีหัก ณ ที่จ่าย', ...sumPicked(taxPicked), isCoreRow: true }
        ]

        // คำนวณยอดรวมแต่ละหมวดและรวมทั้งสิ้น
        const section1Total = round2(budgetItems.reduce((s, i) => s + i.amount, 0))
        const section2Total = round2(
            subsidyCoreItems.reduce((s, i) => s + i.amount, 0) +
            subsidyExtraItems.reduce((s, i) => s + i.amount, 0) +
            revenueSum.amount +
            nonBudgetPostRevenueItems.reduce((s, i) => s + i.amount, 0)
        )
        const section3Total = round2(treasuryItems.reduce((s, i) => s + i.amount, 0))
        const grandTotalByFund = round2(section1Total + section2Total + section3Total)

        // ยอดเก็บรักษาเงินจริงจากรายงานประจำวัน เพื่อใช้ตรวจสอบสมดุล (ป้องกันการนับซ้ำบัญชีเงินประกันสัญญา)
        const banks: any[] = targetReport.bank_balances || []
        const loans: any[] = targetReport.outstanding_loans || []
        const cashClosing = round2(targetReport.cash_closing)
        const bankTotal = round2(banks.reduce((s, b) => s + round2(b.closing), 0))
        const loanTotal = round2(loans.reduce((s, l) => s + round2(l.amount), 0))

        const guaranteeSum = sumPicked(guaranteePicked)
        const guaranteeInSchoolBanks = round2(
            banks
                .filter((b: any) => String(b.fund_type || '').includes('ประกันสัญญา'))
                .reduce((s: number, b: any) => s + round2(b.closing), 0)
        )
        const treasuryDeposit = round2(Math.max(0, guaranteeSum.bank_balance - guaranteeInSchoolBanks))
        const storageTotal = round2(cashClosing + bankTotal + loanTotal + treasuryDeposit)

        // ยอดรวมของงวดก่อนหน้า (สำหรับ KPI บน Dashboard)
        const prevGrandTotal = prevMonthReportRes.data
            ? round2((prevMonthReportRes.data.fund_balances || []).reduce((s: number, f: any) => s + round2(f.balance), 0))
            : null

        return {
            success: true,
            data: {
                school: resolvedSchoolInfo,
                report: targetReport,
                prevReportDate: prevMonthReportRes.data?.report_date || null,
                prevGrandTotal,
                sections: {
                    budgetItems,
                    subsidyItems: [...subsidyCoreItems, ...subsidyExtraItems],
                    revenueSummary: {
                        key: 'SCHOOL_REVENUE',
                        label: 'เงินรายได้สถานศึกษา (รวมทุกประเภทย่อย)',
                        ...revenueSum,
                        isCoreRow: true
                    } as MonthlyBalanceItem,
                    revenueSubItems,
                    nonBudgetPostRevenueItems,
                    treasuryItems
                },
                totals: {
                    section1Total,
                    section2Total,
                    section3Total,
                    grandTotalByFund
                },
                storage: {
                    cashClosing,
                    bankTotal,
                    banks,
                    loanTotal,
                    loanCount: loans.length,
                    loans,
                    treasuryDeposit,
                    storageTotal,
                    reconcileDiff: round2(grandTotalByFund - storageTotal)
                }
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}