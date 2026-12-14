'use server'

import { SCHOOL_FUND_TYPES } from '../transactions/masterData'
import { createClient } from '@/utils/supabase/server'

// ============================================================================
// Types & Constants
// ============================================================================

export interface CommitteeMember {
    name: string
    role: string
}

export interface ReportSignatories {
    finance_officer_name: string
    director_name: string
    committee: [CommitteeMember, CommitteeMember, CommitteeMember]
}

interface CurrentSchoolInfo {
    id: string
    name: string
    finance_signatories: ReportSignatories | null
}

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

const BANK_DEPOSIT_TYPES = new Set([
    'รับเงินโอน',
    'รับดอกเบี้ยเงินฝาก',
    'รับดอกเบี้ย',
    'รับดอกเบี้ยธนาคาร',
    'เปลี่ยนสภาพนำฝากธนาคาร',
    'เปลี่ยนสภาพนำเช็คฝากธนาคาร'
])

const BANK_WITHDRAW_TYPES = new Set([
    'จ่ายเงินโอน',
    'จ่ายเช็ค',
    'จ่ายค่าธรรมเนียมธนาคาร',
    'หักค่าธรรมเนียมธนาคาร',
    'เปลี่ยนสภาพถอนจากธนาคาร'
])

const LOAN_SETTLE_CASH_TYPES = new Set([
    'รับคืนเงินยืม',
    'เปลี่ยนสภาพรับคืนเงินยืม'
])

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

async function resolveCurrentSchool(supabase: any): Promise<CurrentSchoolInfo | null> {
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

    // 2) หากยังไม่พบ ค้นหาจากอีเมลในตารางบุคลากร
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

    // 3) หากยังไม่พบ ค้นหาจากผู้สร้าง/เจ้าของโรงเรียน (owner_id)
    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name, finance_signatories')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (ownedSchool?.id) {
            return {
                id: ownedSchool.id,
                name: ownedSchool.name,
                finance_signatories: ownedSchool.finance_signatories || null
            }
        }
        return null
    }

    // ดึงข้อมูลโรงเรียนตาม school_id ที่พบ
    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name, finance_signatories')
        .eq('id', schoolId)
        .maybeSingle()

    if (!school?.id) return null

    return {
        id: school.id,
        name: school.name,
        finance_signatories: school.finance_signatories || null
    }
}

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
    const d = dateStr ? new Date(dateStr) : new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

function normalizeLoanNo(no?: string | null): string {
    return String(no || '')
        .replace(/^(บย\.?\s*)/i, '')
        .replace(/\s+/g, '')
        .trim()
}

// ============================================================================
// 1. Dashboard หน้ารวมรายงานเงินคงเหลือประจำวัน
// ============================================================================

export async function getDailyReportDashboard() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [reportsRes, pendingTxRes] = await Promise.all([
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .order('report_date', { ascending: false }),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date, trans_type, amount')
                .eq('school_id', school.id)
                .is('daily_report_id', null)
                .order('trans_date', { ascending: true })
        ])

        if (reportsRes.error) throw reportsRes.error
        if (pendingTxRes.error) throw pendingTxRes.error

        // จัดกลุ่มวันที่ที่มีรายการเคลื่อนไหวแต่ยังไม่ได้สร้างรายงานประจำวัน (1 วัน = 1 รายงาน)
        const pendingMap = new Map<string, { date: string; count: number; totalAmount: number }>()
        ;(pendingTxRes.data || []).forEach((tx: any) => {
            const cur = pendingMap.get(tx.trans_date) || { date: tx.trans_date, count: 0, totalAmount: 0 }
            cur.count += 1
            cur.totalAmount = round2(cur.totalAmount + Number(tx.amount || 0))
            pendingMap.set(tx.trans_date, cur)
        })

        return {
            success: true,
            data: {
                school: { id: school.id, name: school.name },
                reports: reportsRes.data || [],
                pendingDates: Array.from(pendingMap.values()).sort((a, b) => a.date.localeCompare(b.date))
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. สร้าง / คำนวณรายงานเงินคงเหลือประจำวัน (แบบวันต่อวัน)
// ============================================================================

export async function generateDailyReportForDate(reportDate: string) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const fiscalYear = getThaiFiscalYear(reportDate)

        const [prevReportRes, existingTodayRes, banksRes, dayTxRes, allLoansRes] = await Promise.all([
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .lt('report_date', reportDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('id, is_opening_balance, signatories')
                .eq('school_id', school.id)
                .eq('report_date', reportDate)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('*')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('*')
                .eq('school_id', school.id)
                .eq('trans_date', reportDate)
                .order('created_at', { ascending: true }),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('id, loan_no, borrower_name, fund_type')
                .eq('school_id', school.id)
        ])

        if (prevReportRes.error) throw prevReportRes.error
        if (existingTodayRes.error) throw existingTodayRes.error
        if (banksRes.error) throw banksRes.error
        if (dayTxRes.error) throw dayTxRes.error
        if (allLoansRes.error) throw allLoansRes.error

        const existingToday = existingTodayRes.data
        if (existingToday?.is_opening_balance) {
            return {
                success: false,
                error: 'วันที่นี้เป็นรายงานยอดยกมาเริ่มต้น กรุณาแก้ไขผ่านหน้า "ตั้งยอดยกมาเริ่มต้น" แทนการคำนวณใหม่'
            }
        }

        const prevReport = prevReportRes.data
        const banks = banksRes.data || []
        const dayTxs = dayTxRes.data || []

        // แผนที่อ้างอิงเลขสัญญาจาก loan_id
        const loanLookupById = new Map<string, any>()
        ;(allLoansRes.data || []).forEach((l: any) => loanLookupById.set(l.id, l))

        // 2.1 ยอดเงินสดในมือ (ยกมา -> ยกไป)
        const cashOpening = round2(prevReport?.cash_closing)
        let cashClosing = cashOpening

        // 2.2 ยอดบัญชีเงินฝากธนาคารแต่ละบัญชี
        const prevBankMap = new Map<string, number>()
        ;(prevReport?.bank_balances || []).forEach((b: any) => {
            prevBankMap.set(b.account_code, round2(b.closing))
        })

        const bankState = banks.map((b: any) => {
            const opening = prevBankMap.has(b.account_code)
                ? prevBankMap.get(b.account_code)!
                : round2(b.opening_balance)
            return {
                id: b.id,
                account_code: b.account_code,
                alias_name: b.alias_name,
                bank_name: b.bank_name,
                fund_type: b.fund_type,
                opening,
                closing: opening
            }
        })

        // 2.3 ยอดสัญญาการยืมเงินคงค้าง
        interface LoanState {
            loan_no: string
            borrower_name: string
            amount: number
            fund_type: string
        }
        const loanList: LoanState[] = (prevReport?.outstanding_loans || []).map((l: any) => ({
            loan_no: l.loan_no || '',
            borrower_name: l.borrower_name || '',
            amount: round2(l.amount),
            fund_type: l.fund_type || ''
        }))

        const findLoanIndex = (tx: any): number => {
            const refLoan = tx.ref_loan_id ? loanLookupById.get(tx.ref_loan_id) : null
            const candidates = [refLoan?.loan_no, tx.ref_request_no, tx.doc_no]
                .map(normalizeLoanNo)
                .filter(Boolean)
            if (candidates.length > 0) {
                const idx = loanList.findIndex(l => candidates.includes(normalizeLoanNo(l.loan_no)))
                if (idx >= 0) return idx
            }
            if (tx.related_person) {
                return loanList.findIndex(l => l.borrower_name && l.borrower_name === tx.related_person)
            }
            return -1
        }

        // 2.4 ยอดยกมาแยกตามประเภทเงิน
        interface FundState {
            fund_type: string
            bank_balance: number
            cash_balance: number
            loan_balance: number
            balance: number
        }
        const fundMap = new Map<string, FundState>()
        const ensureFund = (ft: string): FundState => {
            const key = (ft || 'อื่นๆ').trim()
            if (!fundMap.has(key)) {
                fundMap.set(key, { fund_type: key, bank_balance: 0, cash_balance: 0, loan_balance: 0, balance: 0 })
            }
            return fundMap.get(key)!
        }

        if (prevReport?.fund_balances?.length) {
            prevReport.fund_balances.forEach((f: any) => {
                const entry = ensureFund(f.fund_type)
                const hasSplit = f.cash_balance !== undefined || f.bank_balance !== undefined || f.loan_balance !== undefined
                if (hasSplit) {
                    entry.bank_balance = round2(f.bank_balance)
                    entry.cash_balance = round2(f.cash_balance)
                    entry.loan_balance = round2(f.loan_balance)
                    entry.balance = round2(f.balance ?? (entry.bank_balance + entry.cash_balance + entry.loan_balance))
                } else {
                    entry.bank_balance = round2(f.balance)
                    entry.balance = round2(f.balance)
                }
            })
        } else {
            bankState.forEach((b: any) => {
                const entry = ensureFund(b.fund_type)
                entry.bank_balance = round2(entry.bank_balance + b.opening)
                entry.balance = round2(entry.balance + b.opening)
            })
        }

        // 2.5 ประมวลผลรายการทางการเงินของวันนั้น
        dayTxs.forEach((tx: any) => {
            const amt = round2(tx.amount)
            const tType = String(tx.trans_type || '').trim()
            const entry = ensureFund(tx.fund_type)

            // ผลกระทบต่อเงินสดในมือ
            if (CASH_IN_TYPES.has(tType)) {
                cashClosing = round2(cashClosing + amt)
                entry.cash_balance = round2(entry.cash_balance + amt)
            } else if (CASH_OUT_TYPES.has(tType)) {
                cashClosing = round2(cashClosing - amt)
                entry.cash_balance = round2(entry.cash_balance - amt)
            }

            // ผลกระทบต่อบัญชีเงินฝากธนาคาร
            const isBankDeposit = BANK_DEPOSIT_TYPES.has(tType)
            const isBankWithdraw = BANK_WITHDRAW_TYPES.has(tType)

            if (isBankDeposit) {
                entry.bank_balance = round2(entry.bank_balance + amt)
            } else if (isBankWithdraw) {
                entry.bank_balance = round2(entry.bank_balance - amt)
            }

            if (tx.bank_account_id) {
                const targetBank = bankState.find((b: any) => b.id === tx.bank_account_id)
                if (targetBank) {
                    if (isBankDeposit) {
                        targetBank.closing = round2(targetBank.closing + amt)
                    } else if (isBankWithdraw) {
                        targetBank.closing = round2(targetBank.closing - amt)
                    }
                }
            }

            // ผลกระทบต่อสัญญาเงินยืมคงค้างรายวัน + ลูกหนี้แยกตามประเภทเงิน
            if (tType === 'เปลี่ยนสภาพจ่ายเงินยืม') {
                entry.loan_balance = round2(entry.loan_balance + amt)
                const idx = findLoanIndex(tx)
                if (idx >= 0) {
                    loanList[idx].amount = round2(loanList[idx].amount + amt)
                } else {
                    const refLoan = tx.ref_loan_id ? loanLookupById.get(tx.ref_loan_id) : null
                    loanList.push({
                        loan_no: refLoan?.loan_no || tx.doc_no || tx.ref_request_no || 'ไม่ระบุ',
                        borrower_name: tx.related_person || refLoan?.borrower_name || '',
                        amount: amt,
                        fund_type: tx.fund_type || refLoan?.fund_type || ''
                    })
                }
            } else if (
                tType === '(จ่าย)ส่งใช้คืนเงินยืม' ||
                tx.trans_category === 'LOAN_SETTLE_VOUCHER' ||
                LOAN_SETTLE_CASH_TYPES.has(tType)
            ) {
                entry.loan_balance = round2(entry.loan_balance - amt)
                const idx = findLoanIndex(tx)
                if (idx >= 0) {
                    loanList[idx].amount = round2(loanList[idx].amount - amt)
                }
            }

            // ผลกระทบต่อยอดรวมแยกตามประเภทเงิน
            if (tx.trans_category === 'RECEIPT') {
                entry.balance = round2(entry.balance + amt)
            } else if (tx.trans_category === 'PAYMENT' || tx.trans_category === 'LOAN_SETTLE_VOUCHER') {
                entry.balance = round2(entry.balance - amt)
            }
        })

        const outstandingLoans = loanList
            .filter(l => l.amount > 0.005)
            .map(l => ({ ...l, amount: round2(l.amount) }))

        const fundBalances = Array.from(fundMap.values())
            .map(f => ({
                fund_type: f.fund_type,
                bank_balance: round2(f.bank_balance),
                cash_balance: round2(f.cash_balance),
                loan_balance: round2(f.loan_balance),
                balance: round2(f.balance)
            }))
            .sort((a, b) => a.fund_type.localeCompare(b.fund_type, 'th'))

        const resolvedSignatories = existingToday?.signatories ?? school.finance_signatories ?? null

        // 2.6 บันทึกหรืออัปเดตรายงานเงินคงเหลือประจำวัน
        const { data: savedReport, error: saveErr } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .upsert(
                {
                    school_id: school.id,
                    fiscal_year: fiscalYear,
                    report_date: reportDate,
                    cash_opening: round2(cashOpening),
                    cash_closing: round2(cashClosing),
                    bank_balances: bankState.map(({ id, opening, closing, ...rest }: any) => ({
                        ...rest,
                        opening: round2(opening),
                        closing: round2(closing)
                    })),
                    outstanding_loans: outstandingLoans,
                    fund_balances: fundBalances,
                    signatories: resolvedSignatories
                },
                { onConflict: 'school_id,report_date' }
            )
            .select('id')
            .single()

        if (saveErr) throw saveErr

        if (dayTxs.length > 0 && savedReport?.id) {
            const { error: linkErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .update({ daily_report_id: savedReport.id })
                .eq('school_id', school.id)
                .eq('trans_date', reportDate)
            if (linkErr) throw linkErr
        }

        return { success: true, reportId: savedReport?.id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. ยืนยัน / ปลดล็อกรายงาน และบันทึกผลนับธนบัตร
// ============================================================================

export async function toggleVerifyDailyReport(reportId: string, isVerified: boolean) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const { error } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .update({
                is_verified: isVerified,
                verified_at: isVerified ? new Date().toISOString() : null
            })
            .eq('id', reportId)
            .eq('school_id', school.id)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function saveCashDenominations(reportId: string, denominations: Record<string, number>) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const { error } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .update({ cash_denominations: denominations })
            .eq('id', reportId)
            .eq('school_id', school.id)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ดึงข้อมูลสำหรับหน้า Preview / พิมพ์ A4
// ============================================================================

export async function getDailyReportPrintData(reportId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const { data: report, error: repErr } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .select('*')
            .eq('id', reportId)
            .eq('school_id', currentSchool.id)
            .single()
        if (repErr || !report) return { success: false, error: 'ไม่พบรายงานเงินคงเหลือประจำวัน' }

        const [
            schoolRes,
            txRes,
            prevRes,
            fundTypesRes,
            bankAccRes,
            loanContractsRes,
            employeesRes
        ] = await Promise.all([
            supabase
                .schema('core')
                .from('schools')
                .select('*')
                .eq('id', report.school_id)
                .single(),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('*')
                .eq('school_id', report.school_id)
                .eq('trans_date', report.report_date)
                .order('created_at', { ascending: true }),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', report.school_id)
                .lt('report_date', report.report_date)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('id, fund_name, short_name, report_group, default_bank_account_id, ledger_key, ledger_title, sort_order')
                .eq('school_id', report.school_id)
                .eq('is_active', true)
                .order('sort_order', { ascending: true }),
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('id, account_code, alias_name, bank_name, fund_type')
                .eq('school_id', report.school_id)
                .eq('is_active', true)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('id, loan_no, borrower_name, borrower_position, loan_date, due_date, loan_amount, settled_amount, fund_type, purpose, loan_type, status')
                .eq('school_id', report.school_id),
            supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name')
                .eq('school_id', report.school_id)
                .order('first_name', { ascending: true })
        ])

        return {
            success: true,
            data: {
                school: schoolRes.data,
                report,
                transactions: txRes.data || [],
                prevReport: prevRes.data || null,
                schoolFundTypes: fundTypesRes.data || [],
                bankAccounts: bankAccRes.data || [],
                loanContracts: loanContractsRes.data || [],
                employees: employeesRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. ตั้งค่ายอดยกมาเริ่มต้น (Opening Balance)
// ============================================================================

export async function getOpeningBalanceSetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [banksRes, schoolFundsRes, existingOpeningRes, loansRes] = await Promise.all([
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('*')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('id, fund_name, short_name, report_group, default_bank_account_id, sort_order')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('sort_order', { ascending: true })
                .order('fund_name', { ascending: true }),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .eq('is_opening_balance', true)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('id, loan_no, borrower_name, loan_amount, settled_amount, fund_type')
                .eq('school_id', school.id)
                .in('status', ['DISBURSED', 'PARTIAL_SETTLED'])
                .order('loan_no', { ascending: true })
        ])

        if (banksRes.error) throw banksRes.error
        if (schoolFundsRes.error) throw schoolFundsRes.error
        if (existingOpeningRes.error) throw existingOpeningRes.error
        if (loansRes.error) throw loansRes.error

        const fundSet = new Set<string>(SCHOOL_FUND_TYPES)
        ;(schoolFundsRes.data || []).forEach((c: any) => {
            if (c.fund_name?.trim()) fundSet.add(c.fund_name.trim())
        })

        const activeLoans = (loansRes.data || [])
            .map((l: any) => ({
                ...l,
                loan_amount: round2(Number(l.loan_amount || 0) - Number(l.settled_amount || 0))
            }))
            .filter(l => l.loan_amount > 0.005)

        return {
            success: true,
            data: {
                school: { id: school.id, name: school.name },
                bankAccounts: banksRes.data || [],
                schoolFundTypes: schoolFundsRes.data || [],
                allFundTypes: Array.from(fundSet),
                existingOpening: existingOpeningRes.data || null,
                activeLoans
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function saveOpeningBalanceReport(payload: {
    schoolId: string
    reportDate: string
    cashClosing: number
    bankBalances: { id: string; account_code: string; alias_name: string; bank_name: string; fund_type: string; closing: number }[]
    outstandingLoans: { loan_no: string; borrower_name: string; amount: number; fund_type: string }[]
    fundBalances: { fund_type: string; bank_balance: number; cash_balance: number; loan_balance: number; balance: number }[]
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const targetSchoolId = currentSchool.id
        const fiscalYear = getThaiFiscalYear(payload.reportDate)

        // เคลียร์ธง is_opening_balance ของวันอื่น (กรณีเปลี่ยนวันที่ตั้งต้น)
        await supabase
            .schema('core')
            .from('daily_balance_reports')
            .update({ is_opening_balance: false })
            .eq('school_id', targetSchoolId)
            .eq('is_opening_balance', true)
            .neq('report_date', payload.reportDate)

        const { data: saved, error: saveErr } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .upsert(
                {
                    school_id: targetSchoolId,
                    fiscal_year: fiscalYear,
                    report_date: payload.reportDate,
                    cash_opening: round2(payload.cashClosing),
                    cash_closing: round2(payload.cashClosing),
                    bank_balances: payload.bankBalances.map(b => ({
                        account_code: b.account_code,
                        alias_name: b.alias_name,
                        bank_name: b.bank_name,
                        fund_type: b.fund_type,
                        opening: round2(b.closing),
                        closing: round2(b.closing)
                    })),
                    outstanding_loans: payload.outstandingLoans.map(l => ({
                        loan_no: l.loan_no.trim(),
                        borrower_name: l.borrower_name.trim(),
                        amount: round2(l.amount),
                        fund_type: l.fund_type
                    })),
                    fund_balances: payload.fundBalances
                        .filter(
                            f =>
                                Math.abs(Number(f.balance || 0)) > 0.005 ||
                                Math.abs(Number(f.bank_balance || 0)) > 0.005 ||
                                Math.abs(Number(f.cash_balance || 0)) > 0.005 ||
                                Math.abs(Number(f.loan_balance || 0)) > 0.005
                        )
                        .map(f => ({
                            fund_type: f.fund_type,
                            bank_balance: round2(f.bank_balance),
                            cash_balance: round2(f.cash_balance),
                            loan_balance: round2(f.loan_balance),
                            balance: round2(f.balance)
                        })),
                    is_opening_balance: true,
                    is_verified: true,
                    verified_at: new Date().toISOString()
                },
                { onConflict: 'school_id,report_date' }
            )
            .select('id')
            .single()

        if (saveErr) throw saveErr

        // อัปเดตยอดยกมาของแต่ละบัญชีธนาคาร (เฉพาะบัญชีของโรงเรียนนี้)
        await Promise.all(
            payload.bankBalances
                .filter(b => Boolean(b.id))
                .map(b =>
                    supabase
                        .schema('core')
                        .from('bank_accounts')
                        .update({ opening_balance: round2(b.closing) })
                        .eq('id', b.id)
                        .eq('school_id', targetSchoolId)
                )
        )

        return { success: true, reportId: saved?.id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 6. Popup สรุปสัญญาเงินยืมคงค้าง & บันทึกผู้ลงนาม/คณะกรรมการเก็บรักษาเงิน
// ============================================================================

export async function getActiveOutstandingLoans() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้', data: [] }

        const { data, error } = await supabase
            .schema('core')
            .from('loan_contracts')
            .select('id, loan_no, borrower_name, borrower_position, loan_date, due_date, loan_amount, settled_amount, fund_type, purpose, loan_type, status')
            .eq('school_id', school.id)
            .in('status', ['DISBURSED', 'PARTIAL_SETTLED'])
            .order('due_date', { ascending: true, nullsFirst: false })

        if (error) throw error

        const list = (data || [])
            .map((l: any) => ({
                id: l.id,
                loan_no: l.loan_no,
                borrower_name: l.borrower_name,
                fund_type: l.fund_type || 'ไม่ระบุ',
                amount: round2(Number(l.loan_amount || 0) - Number(l.settled_amount || 0)),
                loan_date: l.loan_date,
                due_date: l.due_date,
                purpose: l.purpose,
                loan_type: l.loan_type
            }))
            .filter(l => l.amount > 0.005)

        return { success: true, data: list }
    } catch (error: any) {
        return { success: false, error: error.message, data: [] }
    }
}

export async function saveDailyReportSignatories(params: {
    reportId: string
    schoolId: string
    signatories: ReportSignatories
    saveAsSchoolDefault: boolean
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const { error: repErr } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .update({ signatories: params.signatories })
            .eq('id', params.reportId)
            .eq('school_id', currentSchool.id)

        if (repErr) throw repErr

        if (params.saveAsSchoolDefault) {
            const { error: schErr } = await supabase
                .schema('core')
                .from('schools')
                .update({ finance_signatories: params.signatories })
                .eq('id', currentSchool.id)

            if (schErr) throw schErr
        }

        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}