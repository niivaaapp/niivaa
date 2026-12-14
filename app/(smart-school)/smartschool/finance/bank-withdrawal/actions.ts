'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getSchoolSignatoryContext, type SchoolSignatoryContext } from '../signatoryActions'
import { generateDailyReportForDate } from '../daily-report/actions'
import { SCHOOL_FUND_TYPES } from '../transactions/masterData'

// ============================================================================
// Types & Constants
// ============================================================================

export type WithdrawalItemSource = 'LOAN' | 'ACTIVITY_REQUEST' | 'VOUCHER' | 'MANUAL'

export interface WithdrawalLineItem {
    uid: string
    source_type: WithdrawalItemSource
    source_id?: string
    doc_no: string
    description: string
    fund_type: string
    bank_account_id: string
    amount: number
}

export interface BankReserveConfig {
    bank_account_id: string
    enabled: boolean
    fund_type: string
    amount: number
}

export interface WithdrawalSignatories {
    finance_officer_name: string
    finance_officer_position: string
    show_budget_head: boolean
    budget_head_name: string
    budget_head_position: string
    budget_head_comment: string
    show_deputy: boolean
    deputy_name: string
    deputy_position: string
    deputy_comment: string
    approver_mode: 'DIRECTOR' | 'ACTING'
    approver_name: string
    approver_acting_position: string
    approver_date: string
}

export interface CashLimitSettings {
    student_count_over_120: boolean
    has_non_budget_lunch: boolean
}

export interface AutoDocNoInfo {
    department_id: string
    subdepartment_id: string
    doc_prefix: string
    fiscal_year: number
    running_no: number
    full_doc_no: string
}

export interface BankWithdrawalMemoPayload {
    id?: string
    schoolId: string
    origin_subdepartment_id?: string
    memo_no: string
    memo_date: string
    items: WithdrawalLineItem[]
    reserves: Record<string, BankReserveConfig>
    cashLimitSettings: CashLimitSettings
    signatories: WithdrawalSignatories
    show_cash_limit_note_on_print: boolean
}

export interface CandidateWithdrawalItem {
    uid: string
    source_type: 'LOAN' | 'ACTIVITY_REQUEST' | 'VOUCHER'
    source_id: string
    date: string
    doc_no: string
    description: string
    fund_type: string
    suggested_bank_account_id: string
    amount: number
    status_label: string
}

export interface WithdrawnRefInfo {
    memo_id: string
    memo_no: string
    memo_date: string
    status: string
}

export interface BankWithdrawalSetupData {
    school: any
    departments: any[]
    defaultSubdepartmentId: string
    autoDocInfo: AutoDocNoInfo | null
    bankAccounts: any[]
    schoolFundTypes: any[]
    allFundTypes: string[]
    cashByBankId: Record<string, number>
    cashAsOfDate: string | null
    loanCandidates: CandidateWithdrawalItem[]
    activityRequestCandidates: CandidateWithdrawalItem[]
    voucherCandidates: CandidateWithdrawalItem[]
    withdrawnByMemoMap: Record<string, WithdrawnRefInfo>
    history: any[]
    signatoryContext: SchoolSignatoryContext
    warnings: string[]
}

export type ActionDocNoResult =
    | { success: true; data: AutoDocNoInfo }
    | { success: false; error: string }

export type ActionSetupResult =
    | { success: true; data: BankWithdrawalSetupData }
    | { success: false; error: string }

export type ActionSaveMemoResult =
    | { success: true; record: any }
    | { success: false; error: string }

export type ActionPostLedgerResult =
    | { success: true; linkedCount: number }
    | { success: false; error: string }

export type ActionDeleteMemoResult =
    | { success: true }
    | { success: false; error: string }

const CASH_IN_TYPES = new Set([
    'รับเงินสด',
    'รับเงินภาษีหัก ณ ที่จ่าย',
    'เปลี่ยนสภาพถอนจากธนาคาร',
    'รับคืนเงินยืม',
    'เปลี่ยนสภาพรับคืนเงินยืม'
])

const CASH_OUT_TYPES = new Set([
    'จ่ายเงินสด',
    'จ่ายคืนเงินหลักประกันสัญญา',
    'เปลี่ยนสภาพนำฝากธนาคาร',
    'เปลี่ยนสภาพจ่ายเงินยืม',
    'เปลี่ยนสภาพนำฝากส่วนราชการผู้เบิก'
])

const NON_PENDING_LOAN_STATUSES = new Set([
    'DISBURSED',
    'PAID',
    'SETTLED',
    'CLOSED',
    'COMPLETED',
    'CANCELLED',
    'CANCELED',
    'REJECTED',
    'VOID'
])

const EXCLUDED_ACTIVITY_REQUEST_STATUSES = new Set([
    'DRAFT',
    'PAID',
    'REJECTED',
    'CANCELLED',
    'CANCELED',
    'VOID',
    'RETURNED'
])

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function getThaiFiscalYear(dateStr?: string | null): number {
    if (dateStr) {
        const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (match) {
            const y = Number(match[1])
            const m = Number(match[2])
            return (m >= 10 ? y + 1 : y) + 543
        }
    }
    const d = new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

function getErrorMessage(error: unknown, fallback = 'เกิดข้อผิดพลาดในการดำเนินการ'): string {
    if (error instanceof Error && error.message) return error.message
    if (typeof error === 'object' && error !== null && 'message' in error) {
        const msg = (error as { message?: unknown }).message
        if (typeof msg === 'string' && msg.trim()) return msg
    }
    return fallback
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(supabase: any) {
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
            .select('*')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool || null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('*')
        .eq('id', schoolId)
        .maybeSingle()

    return school || null
}

function revalidateWithdrawalPaths() {
    revalidatePath('/smartschool/finance/bank-withdrawal')
    revalidatePath('/smartschool/finance/daily-report')
    revalidatePath('/smartschool/finance/transactions')
    revalidatePath('/smartschool/finance/ledgers')
    revalidatePath('/smartschool/finance/bank-ledgers')
}

function isApprovedActivityRequest(req: any): boolean {
    const st = String(req?.status || '').trim().toUpperCase()
    if (EXCLUDED_ACTIVITY_REQUEST_STATUSES.has(st)) return false
    if (req?.director_timestamp) return true
    return (
        st.includes('APPROVED') ||
        st.includes('อนุมัติ') ||
        st === 'COMPLETED' ||
        st === 'WAIT_DISBURSE' ||
        st === 'READY_TO_PAY'
    )
}

function isPendingDisbursementLoan(loan: any, disbursedLoanNos: Set<string>): boolean {
    const st = String(loan?.status || '').trim().toUpperCase()
    if (st && NON_PENDING_LOAN_STATUSES.has(st)) return false
    const loanNo = String(loan?.loan_no || '').trim()
    if (loanNo && disbursedLoanNos.has(loanNo)) return false
    return round2(loan?.loan_amount) > 0
}

async function computeNextDocNoWithClient(
    supabase: any,
    schoolId: string,
    subdepartmentId: string,
    docDate?: string
): Promise<ActionDocNoResult> {
    const { data: dept, error: deptErr } = await supabase
        .schema('core')
        .from('departments')
        .select('department_id, subdepartment_id, doc_prefix, subdepartment_name')
        .eq('school_id', schoolId)
        .eq('subdepartment_id', subdepartmentId)
        .limit(1)
        .maybeSingle()

    if (deptErr) return { success: false, error: deptErr.message }
    if (!dept) return { success: false, error: 'ไม่พบข้อมูลงานย่อยต้นเรื่อง' }

    const fiscalYear = getThaiFiscalYear(docDate)
    const prefix = String(dept.doc_prefix || dept.department_id || 'งปม').trim()

    const { data: lastLog } = await supabase
        .schema('core')
        .from('department_doc_logs')
        .select('running_no')
        .eq('school_id', schoolId)
        .eq('department_id', dept.department_id)
        .eq('fiscal_year', fiscalYear)
        .order('running_no', { ascending: false })
        .limit(1)
        .maybeSingle()

    const nextRunning = (lastLog?.running_no || 0) + 1
    const fullDocNo = `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`

    return {
        success: true,
        data: {
            department_id: dept.department_id,
            subdepartment_id: String(dept.subdepartment_id || subdepartmentId),
            doc_prefix: prefix,
            fiscal_year: fiscalYear,
            running_no: nextRunning,
            full_doc_no: fullDocNo
        }
    }
}

export async function getNextWithdrawalDocNo(
    schoolId: string,
    subdepartmentId: string,
    docDate?: string
): Promise<ActionDocNoResult> {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        return await computeNextDocNoWithClient(supabase, targetSchoolId, subdepartmentId, docDate)
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'ไม่สามารถออกเลขที่บันทึกข้อความได้') }
    }
}

async function cascadeRecalculateReports(supabase: any, schoolId: string, fromDate: string) {
    const { data: reports } = await supabase
        .schema('core')
        .from('daily_balance_reports')
        .select('report_date, is_opening_balance')
        .eq('school_id', schoolId)
        .gte('report_date', fromDate)
        .order('report_date', { ascending: true })

    for (const rep of reports || []) {
        if (rep.is_opening_balance) continue
        await generateDailyReportForDate(rep.report_date)
    }
}

// ============================================================================
// 1. โหลดข้อมูลตั้งต้น
// ============================================================================

export async function getBankWithdrawalSetup(): Promise<ActionSetupResult> {
    const supabase = await createClient()
    const warnings: string[] = []
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [
            settingsRes,
            deptsRes,
            banksRes,
            fundTypesRes,
            latestReportRes,
            loansRes,
            disbursedLoanTxRes,
            activityReqsRes,
            vouchersRes,
            allMemosRes,
            signatoryContext
        ] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('departments')
                .select('*')
                .eq('school_id', school.id),
            // ใช้ select('*') และกรอง is_active ในโค้ดเพื่อรองรับทุกเวอร์ชันของตาราง
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('*')
                .eq('school_id', school.id)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('*')
                .eq('school_id', school.id),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, cash_closing, fund_balances')
                .eq('school_id', school.id)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('*')
                .eq('school_id', school.id)
                .order('loan_date', { ascending: false })
                .limit(100),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('*')
                .eq('school_id', school.id)
                .eq('trans_type', 'เปลี่ยนสภาพจ่ายเงินยืม'),
            supabase
                .schema('core')
                .from('activity_requests')
                .select('*')
                .eq('school_id', school.id)
                .order('request_date', { ascending: false })
                .order('created_at', { ascending: false })
                .limit(100),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('*')
                .eq('school_id', school.id)
                .in('trans_type', ['จ่ายเงินสด', 'จ่ายคืนเงินหลักประกันสัญญา'])
                .order('trans_date', { ascending: false })
                .order('created_at', { ascending: false })
                .limit(80),
            supabase
                .schema('core')
                .from('finance_approval_memos')
                .select('*')
                .eq('school_id', school.id)
                .eq('memo_type', 'BANK_WITHDRAWAL')
                .neq('status', 'CANCELLED')
                .order('memo_date', { ascending: false })
                .order('updated_at', { ascending: false })
                .limit(300),
            getSchoolSignatoryContext(school.id)
        ])

        if (banksRes.error) warnings.push(`bank_accounts: ${banksRes.error.message}`)
        if (allMemosRes.error) warnings.push(`finance_approval_memos: ${allMemosRes.error.message}`)
        if (loansRes.error) warnings.push(`loan_contracts: ${loansRes.error.message}`)
        if (activityReqsRes.error) warnings.push(`activity_requests: ${activityReqsRes.error.message}`)

        const banks = (banksRes.data || []).filter((b: any) => b.is_active !== false)
        const schoolFundTypes = (fundTypesRes.data || [])
            .filter((sf: any) => sf.is_active !== false)
            .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
        const latestReport = latestReportRes.data || null
        const allMemos = allMemosRes.data || []

        // งานย่อยไม่ซ้ำจาก core.departments + เลือกงานการเงิน/งบประมาณเป็นค่าเริ่มต้นอัตโนมัติ
        const deptMap = new Map<string, any>()
        ;(deptsRes.data || []).forEach((d: any) => {
            if (d.subdepartment_id && !deptMap.has(String(d.subdepartment_id))) {
                deptMap.set(String(d.subdepartment_id), d)
            }
        })
        const uniqueSubDepts = Array.from(deptMap.values())

        const findSubDeptByKeywords = (kws: string[]) =>
            uniqueSubDepts.find((d: any) => {
                const text = `${d.subdepartment_name || ''} ${d.subdepartment_role_name || ''} ${d.department_name || ''} ${d.doc_prefix || ''}`
                return kws.some(k => text.includes(k))
            })

        const defaultSubDept =
            findSubDeptByKeywords(['งานการเงิน', 'การเงิน']) ||
            findSubDeptByKeywords(['งบประมาณ', 'งปม']) ||
            uniqueSubDepts[0] ||
            null

        const defaultSubdepartmentId = defaultSubDept ? String(defaultSubDept.subdepartment_id) : ''
        let autoDocInfo: AutoDocNoInfo | null = null
        if (defaultSubdepartmentId) {
            const docRes = await computeNextDocNoWithClient(supabase, school.id, defaultSubdepartmentId)
            if (docRes.success) autoDocInfo = docRes.data
        }

        // ดึงข้อมูลกิจกรรมและโครงการของคำขออนุมัติใช้งบ
        const approvedReqs = (activityReqsRes.data || []).filter(isApprovedActivityRequest)
        const activityIds = Array.from(new Set(approvedReqs.map((r: any) => r.activity_id).filter(Boolean)))
        const projectIds = Array.from(new Set(approvedReqs.map((r: any) => r.project_id).filter(Boolean)))

        const [activitiesRes, projectsRes] = await Promise.all([
            activityIds.length > 0
                ? supabase.schema('core').from('activities').select('*').eq('school_id', school.id).in('id', activityIds)
                : Promise.resolve({ data: [] as any[], error: null }),
            projectIds.length > 0
                ? supabase.schema('core').from('projects').select('*').eq('school_id', school.id).in('id', projectIds)
                : Promise.resolve({ data: [] as any[], error: null })
        ])

        const activityMap = new Map<string, any>()
        ;(activitiesRes.data || []).forEach((a: any) => activityMap.set(a.id, a))

        const projectMap = new Map<string, any>()
        ;(projectsRes.data || []).forEach((p: any) => projectMap.set(p.id, p))

        const empNameByCode = new Map<string, string>()
        ;(signatoryContext.candidates || []).forEach(c => {
            if (c.empCode) empNameByCode.set(c.empCode, c.fullName)
        })

        // รายการที่เคยถูกดึงไปขอถอนแล้ว
        const withdrawnByMemoMap: Record<string, WithdrawnRefInfo> = {}
        allMemos.forEach((m: any) => {
            const mItems: WithdrawalLineItem[] = Array.isArray(m.memo_data?.items) ? m.memo_data.items : []
            mItems.forEach(item => {
                if (!item.uid || item.source_type === 'MANUAL') return
                if (!withdrawnByMemoMap[item.uid]) {
                    withdrawnByMemoMap[item.uid] = {
                        memo_id: m.id,
                        memo_no: m.memo_no || '',
                        memo_date: m.memo_date || '',
                        status: m.status || 'DRAFT'
                    }
                }
            })
        })

        // ผูกประเภทเงิน -> บัญชีเงินฝากธนาคาร
        const fundToBankMap = new Map<string, string>()
        schoolFundTypes.forEach((sf: any) => {
            const name = String(sf.fund_name || '').trim()
            if (name && sf.default_bank_account_id) fundToBankMap.set(name, sf.default_bank_account_id)
        })
        banks.forEach((b: any) => {
            const ft = String(b.fund_type || '').trim()
            if (ft && !fundToBankMap.has(ft)) fundToBankMap.set(ft, b.id)
        })

        const resolveBankIdForFund = (fundType: string, explicitBankId?: string | null): string => {
            if (explicitBankId && banks.some((b: any) => b.id === explicitBankId)) return explicitBankId
            const clean = String(fundType || '').trim()
            const mapped = fundToBankMap.get(clean)
            if (mapped) return mapped

            const matchedByKeyword = banks.find((b: any) => {
                const bf = `${b.fund_type || ''} ${b.alias_name || ''}`
                if (
                    clean.includes('อุดหนุน') ||
                    clean.includes('หนังสือ') ||
                    clean.includes('อุปกรณ์') ||
                    clean.includes('เครื่องแบบ') ||
                    clean.includes('กิจกรรมพัฒนา') ||
                    clean.includes('ปัจจัยพื้นฐาน')
                ) {
                    return bf.includes('อุดหนุน')
                }
                if (clean.includes('รายได้') || clean.includes('บำรุงการศึกษา') || clean.includes('บริจาค')) {
                    return bf.includes('รายได้')
                }
                return false
            })
            return matchedByKeyword?.id || banks[0]?.id || ''
        }

        // ยอดเงินสดในมือปัจจุบันแยกตามประเภทเงิน
        const cashByFund = new Map<string, number>()
        if (latestReport?.fund_balances?.length) {
            latestReport.fund_balances.forEach((f: any) => {
                const ft = String(f.fund_type || '').trim()
                if (ft) cashByFund.set(ft, round2(f.cash_balance))
            })
        }

        let postTxQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('trans_date, trans_type, fund_type, amount')
            .eq('school_id', school.id)

        if (latestReport?.report_date) {
            postTxQuery = postTxQuery.gt('trans_date', latestReport.report_date)
        }
        const { data: postTxs } = await postTxQuery

        ;(postTxs || []).forEach((tx: any) => {
            const ft = String(tx.fund_type || '').trim()
            if (!ft) return
            const tType = String(tx.trans_type || '').trim()
            const amt = round2(tx.amount)
            const cur = cashByFund.get(ft) || 0
            if (CASH_IN_TYPES.has(tType)) cashByFund.set(ft, round2(cur + amt))
            else if (CASH_OUT_TYPES.has(tType)) cashByFund.set(ft, round2(cur - amt))
        })

        const cashByBankId: Record<string, number> = {}
        banks.forEach((b: any) => {
            cashByBankId[b.id] = 0
        })
        cashByFund.forEach((cashAmt, ft) => {
            const bid = resolveBankIdForFund(ft)
            if (bid) {
                cashByBankId[bid] = round2((cashByBankId[bid] || 0) + cashAmt)
            }
        })

        // 1) สัญญายืมเงินรอจ่าย
        const disbursedLoanNos = new Set<string>()
        ;(disbursedLoanTxRes.data || []).forEach((t: any) => {
            if (t.doc_no?.trim()) disbursedLoanNos.add(t.doc_no.trim())
            if (t.ref_request_no?.trim()) disbursedLoanNos.add(t.ref_request_no.trim())
        })

        const loanCandidates: CandidateWithdrawalItem[] = (loansRes.data || [])
            .filter((l: any) => isPendingDisbursementLoan(l, disbursedLoanNos))
            .map((l: any) => {
                const ft = String(l.fund_type || 'เงินอุดหนุนรายหัว').trim()
                const desc = [l.purpose || 'จ่ายเงินยืม', l.borrower_name ? `(${l.borrower_name})` : '']
                    .filter(Boolean)
                    .join(' ')
                return {
                    uid: `LOAN_${l.id}`,
                    source_type: 'LOAN',
                    source_id: l.id,
                    date: l.loan_date || '',
                    doc_no: l.loan_no || '-',
                    description: desc,
                    fund_type: ft,
                    suggested_bank_account_id: resolveBankIdForFund(ft),
                    amount: round2(l.loan_amount),
                    status_label: l.status || 'รอจ่าย'
                }
            })

        // 2) คำขออนุมัติใช้งบประมาณ (core.activity_requests)
        const activityRequestCandidates: CandidateWithdrawalItem[] = approvedReqs
            .filter((r: any) => round2(r.requested_budget) > 0)
            .map((r: any) => {
                const act = activityMap.get(r.activity_id)
                const proj = projectMap.get(r.project_id)
                const ft = String(act?.fund_type || proj?.fund_type || 'เงินอุดหนุนรายหัว').trim()
                const actTitle = String(
                    act?.activity_name || act?.name || act?.title || proj?.project_name || proj?.name || 'ขออนุมัติใช้งบประมาณ'
                ).trim()
                const requesterName = r.emp_code ? empNameByCode.get(r.emp_code) : ''
                const desc = requesterName ? `${actTitle} (${requesterName})` : actTitle

                return {
                    uid: `ACTREQ_${r.id}`,
                    source_type: 'ACTIVITY_REQUEST',
                    source_id: r.id,
                    date: r.request_date || '',
                    doc_no: r.request_no || '-',
                    description: desc,
                    fund_type: ft,
                    suggested_bank_account_id: resolveBankIdForFund(ft),
                    amount: round2(r.requested_budget),
                    status_label: r.require_procurement ? 'อนุมัติแล้ว (จัดซื้อ/จ้าง)' : 'อนุมัติแล้ว'
                }
            })

        // 3) ฎีกาจ่ายเงินสด
        const voucherCandidates: CandidateWithdrawalItem[] = (vouchersRes.data || []).map((v: any) => {
            const ft = String(v.fund_type || 'เงินอุดหนุนรายหัว').trim()
            const baseItem = String(v.sub_item || v.purpose || 'จ่ายตามฎีกา').trim()
            const desc = v.related_person && !baseItem.includes(v.related_person)
                ? `${baseItem} (${v.related_person})`
                : baseItem
            return {
                uid: `VOUCHER_${v.id}`,
                source_type: 'VOUCHER',
                source_id: v.id,
                date: v.trans_date || '',
                doc_no: v.doc_no || '-',
                description: desc,
                fund_type: ft,
                suggested_bank_account_id: resolveBankIdForFund(ft, v.bank_account_id),
                amount: round2(v.amount),
                status_label: v.trans_type || 'จ่ายเงินสด'
            }
        })

        const allFundSet = new Set<string>(SCHOOL_FUND_TYPES)
        schoolFundTypes.forEach((sf: any) => {
            if (sf.fund_name?.trim()) allFundSet.add(sf.fund_name.trim())
        })

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: school.address || settingsRes.data?.address || ''
                },
                departments: uniqueSubDepts,
                defaultSubdepartmentId,
                autoDocInfo,
                bankAccounts: banks,
                schoolFundTypes,
                allFundTypes: Array.from(allFundSet),
                cashByBankId,
                cashAsOfDate: latestReport?.report_date || null,
                loanCandidates,
                activityRequestCandidates,
                voucherCandidates,
                withdrawnByMemoMap,
                history: allMemos.slice(0, 40),
                signatoryContext: signatoryContext as SchoolSignatoryContext,
                warnings
            }
        }
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'ไม่สามารถโหลดข้อมูลตั้งต้นได้') }
    }
}

// ============================================================================
// 2. บันทึก / อัปเดตร่างบันทึกข้อความ
// ============================================================================

export async function saveBankWithdrawalMemo(
    payload: BankWithdrawalMemoPayload
): Promise<ActionSaveMemoResult> {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const targetSchoolId = currentSchool.id
        const fiscalYear = getThaiFiscalYear(payload.memo_date)
        const cleanItems = (payload.items || [])
            .map(i => ({
                ...i,
                doc_no: String(i.doc_no || '').trim(),
                description: String(i.description || '').trim(),
                fund_type: String(i.fund_type || '').trim(),
                amount: round2(i.amount)
            }))
            .filter(i => i.amount > 0 && i.bank_account_id)

        const cleanReserves: Record<string, BankReserveConfig> = {}
        Object.entries(payload.reserves || {}).forEach(([bankId, cfg]) => {
            if (cfg.enabled && round2(cfg.amount) > 0) {
                cleanReserves[bankId] = {
                    bank_account_id: bankId,
                    enabled: true,
                    fund_type: String(cfg.fund_type || '').trim(),
                    amount: round2(cfg.amount)
                }
            }
        })

        const itemsTotal = cleanItems.reduce((s, i) => s + i.amount, 0)
        const reserveTotal = Object.values(cleanReserves).reduce((s, r) => s + r.amount, 0)
        const grandTotal = round2(itemsTotal + reserveTotal)

        if (grandTotal <= 0) {
            return { success: false, error: 'กรุณาเพิ่มรายการขอถอนเงินหรือสำรองจ่ายอย่างน้อย 1 รายการ' }
        }

        const actReqIds = Array.from(
            new Set(
                cleanItems
                    .filter((i): i is WithdrawalLineItem & { source_id: string } =>
                        i.source_type === 'ACTIVITY_REQUEST' && Boolean(i.source_id)
                    )
                    .map(i => i.source_id)
            )
        )
        const singleActivityRequestId = actReqIds.length === 1 ? actReqIds[0] : null

        let finalMemoNo = payload.memo_no?.trim() || ''
        let pendingDocLog: {
            department_id: string
            fiscal_year: number
            doc_prefix: string
            running_no: number
        } | null = null

        if (!payload.id && payload.origin_subdepartment_id) {
            const nextRes = await computeNextDocNoWithClient(
                supabase,
                targetSchoolId,
                payload.origin_subdepartment_id,
                payload.memo_date
            )
            if (nextRes.success) {
                if (!finalMemoNo) {
                    finalMemoNo = nextRes.data.full_doc_no
                }
                pendingDocLog = {
                    department_id: nextRes.data.department_id,
                    fiscal_year: nextRes.data.fiscal_year,
                    doc_prefix: nextRes.data.doc_prefix,
                    running_no: nextRes.data.running_no
                }
            }
        }

        const memoData = {
            origin_subdepartment_id: payload.origin_subdepartment_id || '',
            items: cleanItems,
            reserves: cleanReserves,
            cashLimitSettings: payload.cashLimitSettings,
            signatories: payload.signatories,
            show_cash_limit_note_on_print: Boolean(payload.show_cash_limit_note_on_print)
        }

        if (payload.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .update({
                    fiscal_year: fiscalYear,
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: 'ขออนุมัติถอนเงินจากธนาคาร',
                    total_amount: grandTotal,
                    activity_request_id: singleActivityRequestId,
                    approver_mode: payload.signatories?.approver_mode || 'DIRECTOR',
                    memo_data: memoData,
                    updated_at: new Date().toISOString()
                })
                .eq('id', payload.id)
                .eq('school_id', targetSchoolId)
                .select('*')
                .single()

            if (error) throw error

            if (data?.status === 'POSTED') {
                const syncRes = await postBankWithdrawalToLedger(data.id)
                if (!syncRes.success) {
                    return { success: false, error: syncRes.error }
                }
            }

            revalidateWithdrawalPaths()
            return { success: true, record: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .insert({
                    school_id: targetSchoolId,
                    fiscal_year: fiscalYear,
                    memo_type: 'BANK_WITHDRAWAL',
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: 'ขออนุมัติถอนเงินจากธนาคาร',
                    total_amount: grandTotal,
                    status: 'DRAFT',
                    activity_request_id: singleActivityRequestId,
                    approver_mode: payload.signatories?.approver_mode || 'DIRECTOR',
                    memo_data: memoData
                })
                .select('*')
                .single()

            if (error) throw error

            if (pendingDocLog && finalMemoNo) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: targetSchoolId,
                    department_id: pendingDocLog.department_id,
                    fiscal_year: pendingDocLog.fiscal_year,
                    doc_prefix: pendingDocLog.doc_prefix,
                    running_no: pendingDocLog.running_no,
                    full_doc_no: finalMemoNo,
                    doc_date: payload.memo_date,
                    subject: 'ขออนุมัติถอนเงินจากธนาคาร'
                })
            }

            revalidateWithdrawalPaths()
            return { success: true, record: data }
        }
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'ไม่สามารถบันทึกข้อมูลได้') }
    }
}

// ============================================================================
// 3. อนุมัติและลงบัญชี "เปลี่ยนสภาพถอนจากธนาคาร"
// ============================================================================

export async function postBankWithdrawalToLedger(memoId: string): Promise<ActionPostLedgerResult> {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: memo, error: memoErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .select('*')
            .eq('id', memoId)
            .eq('school_id', currentSchool.id)
            .single()

        if (memoErr || !memo) return { success: false, error: 'ไม่พบบันทึกขออนุมัติถอนเงิน' }

        const memoData = memo.memo_data || {}
        const items: WithdrawalLineItem[] = memoData.items || []
        const reserves: Record<string, BankReserveConfig> = memoData.reserves || {}
        const officerName = String(memoData.signatories?.finance_officer_name || '').trim()
        const oldLinkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []

        const groupedMap = new Map<string, {
            bank_account_id: string
            fund_type: string
            amount: number
            details: string[]
        }>()

        const addGroup = (bankId: string, fundType: string, amount: number, detail: string) => {
            const ft = fundType || 'เงินอุดหนุนรายหัว'
            const key = `${bankId}__${ft}`
            const existing = groupedMap.get(key) || {
                bank_account_id: bankId,
                fund_type: ft,
                amount: 0,
                details: []
            }
            existing.amount = round2(existing.amount + amount)
            if (detail) existing.details.push(detail)
            groupedMap.set(key, existing)
        }

        items.forEach(item => {
            if (item.amount > 0 && item.bank_account_id) {
                addGroup(
                    item.bank_account_id,
                    item.fund_type,
                    item.amount,
                    `${item.doc_no ? `[${item.doc_no}] ` : ''}${item.description}`.trim()
                )
            }
        })

        Object.values(reserves).forEach(res => {
            if (res.enabled && res.amount > 0 && res.bank_account_id) {
                addGroup(res.bank_account_id, res.fund_type, res.amount, 'สำรองจ่าย ณ ที่ทำการ')
            }
        })

        const newTxPayloads = Array.from(groupedMap.values()).map((g, idx) => ({
            school_id: memo.school_id,
            fiscal_year: memo.fiscal_year,
            trans_date: memo.memo_date,
            doc_no: memo.memo_no ? `${memo.memo_no}` : `ถง.${idx + 1}/${memo.fiscal_year}`,
            trans_category: 'TRANSFER',
            trans_type: 'เปลี่ยนสภาพถอนจากธนาคาร',
            sub_item: g.fund_type,
            purpose: `ถอนเงินจากธนาคาร: ${g.details.slice(0, 3).join(', ')}${g.details.length > 3 ? ` และอื่น ๆ (${g.details.length} รายการ)` : ''}`,
            fund_type: g.fund_type,
            bank_account_id: g.bank_account_id,
            amount: g.amount,
            evidence_type: 'สมุดบัญชีเงินฝาก',
            related_person: officerName || 'เจ้าหน้าที่การเงิน'
        }))

        if (newTxPayloads.length === 0) {
            return { success: false, error: 'ไม่พบรายการขอถอนเงินที่มียอดเงินมากกว่า 0 บาท' }
        }

        let earliestAffectedDate: string = memo.memo_date
        if (oldLinkedIds.length > 0) {
            const { data: oldTxs } = await supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date')
                .eq('school_id', currentSchool.id)
                .in('id', oldLinkedIds)

            ;(oldTxs || []).forEach((t: any) => {
                if (t.trans_date && t.trans_date < earliestAffectedDate) {
                    earliestAffectedDate = t.trans_date
                }
            })

            const { error: delErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .eq('school_id', currentSchool.id)
                .in('id', oldLinkedIds)
            if (delErr) throw delErr
        }

        const { data: insertedTxs, error: insErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert(newTxPayloads)
            .select('id')

        if (insErr) throw insErr

        const newLinkedIds = (insertedTxs || []).map((t: any) => t.id)

        const { error: updErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .update({
                status: 'POSTED',
                linked_tx_ids: newLinkedIds,
                posted_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', memoId)
            .eq('school_id', currentSchool.id)

        if (updErr) throw updErr

        await cascadeRecalculateReports(supabase, memo.school_id, earliestAffectedDate)
        revalidateWithdrawalPaths()

        return { success: true, linkedCount: newLinkedIds.length }
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'ไม่สามารถลงบัญชีถอนเงินได้') }
    }
}

// ============================================================================
// 4. ลบบันทึกขออนุมัติถอนเงิน
// ============================================================================

export async function deleteBankWithdrawalMemo(memoId: string): Promise<ActionDeleteMemoResult> {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: memo, error: fetchErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .select('id, school_id, memo_date, linked_tx_ids')
            .eq('id', memoId)
            .eq('school_id', currentSchool.id)
            .single()

        if (fetchErr || !memo) return { success: false, error: 'ไม่พบข้อมูลบันทึกที่ต้องการลบ' }

        const linkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []
        if (linkedIds.length > 0) {
            const { error: delTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .eq('school_id', currentSchool.id)
                .in('id', linkedIds)
            if (delTxErr) throw delTxErr
        }

        const { error: delMemoErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .delete()
            .eq('id', memoId)
            .eq('school_id', currentSchool.id)
        if (delMemoErr) throw delMemoErr

        if (linkedIds.length > 0) {
            await cascadeRecalculateReports(supabase, memo.school_id, memo.memo_date)
        }

        revalidateWithdrawalPaths()
        return { success: true }
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, 'ไม่สามารถลบบันทึกได้') }
    }
}