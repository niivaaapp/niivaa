'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

// ============================================================================
// Types & Constants
// ============================================================================

export type BankAccountType = 'SAVINGS' | 'SAVINGS_WITH_CURRENT' | 'CURRENT'

export interface CheckReconcileItem {
    check_no: string
    description?: string
    date?: string
    amount: number
}

export interface UnrecordedDepositItem {
    description: string
    date?: string
    amount: number
}

export interface BankAccountOption {
    id: string
    account_code: string
    alias_name: string
    bank_name: string
    fund_type: string
    account_type: BankAccountType
    opening_balance: number
}

export interface BankReconciliationRecord {
    id: string
    school_id: string
    bank_account_id: string
    fiscal_year: number
    as_of_date: string
    current_statement_balance: number
    savings_passbook_balance: number
    outstanding_checks: CheckReconcileItem[]
    unrecorded_deposits: UnrecordedDepositItem[]
    deposits_in_transit: CheckReconcileItem[]
    adjusted_bank_balance: number
    ledger_balance: number
    difference_amount: number
    preparer_name: string
    preparer_position: string
    director_name: string
    note: string
    created_at?: string
    updated_at?: string
}

const CASH_ONLY_TYPES = new Set([
    'รับเงินสด',
    'รับเงินภาษีหัก ณ ที่จ่าย',
    'จ่ายเงินสด',
    'จ่ายคืนเงินหลักประกันสัญญา',
    'เปลี่ยนสภาพจ่ายเงินยืม',
    'เปลี่ยนสภาพรับคืนเงินยืม',
    'รับคืนเงินยืม',
    '(จ่าย)ส่งใช้คืนเงินยืม',
    'เปลี่ยนสภาพนำฝากส่วนราชการผู้เบิก'
])

const DEPOSIT_TYPES = new Set([
    'รับเงินโอน',
    'รับดอกเบี้ย',
    'รับดอกเบี้ยเงินฝาก',
    'รับดอกเบี้ยธนาคาร',
    'เปลี่ยนสภาพนำฝากธนาคาร',
    'เปลี่ยนสภาพนำเช็คฝากธนาคาร'
])

const WITHDRAW_TYPES = new Set([
    'จ่ายเงินโอน',
    'จ่ายจากบัญชีธนาคาร',
    'จ่ายเช็ค',
    'เปลี่ยนสภาพถอนจากธนาคาร',
    'จ่ายค่าธรรมเนียมธนาคาร',
    'หักค่าธรรมเนียมธนาคาร'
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

function classifyBankEffect(tx: any): 'DEPOSIT' | 'WITHDRAW' | null {
    const tType = String(tx.trans_type || '').trim()
    const tCat = String(tx.trans_category || '').trim()

    if (CASH_ONLY_TYPES.has(tType)) return null
    if (DEPOSIT_TYPES.has(tType)) return 'DEPOSIT'
    if (WITHDRAW_TYPES.has(tType)) return 'WITHDRAW'
    if (tCat === 'RECEIPT' || tCat === 'INCOME') return 'DEPOSIT'
    if (tCat === 'PAYMENT' || tCat === 'EXPENSE') return 'WITHDRAW'
    return null
}

// ============================================================================
// 1. โหลดข้อมูลตั้งต้นและประวัติงบเทียบยอดทั้งหมด
// ============================================================================

export async function getReconciliationDashboard() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [banksRes, settingsRes, historyRes] = await Promise.all([
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('id, account_code, alias_name, bank_name, fund_type, account_type, opening_balance')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('bank_reconciliations')
                .select('*')
                .eq('school_id', school.id)
                .order('as_of_date', { ascending: false })
                .order('updated_at', { ascending: false })
        ])

        if (banksRes.error) throw banksRes.error
        if (historyRes.error) throw historyRes.error

        return {
            success: true,
            data: {
                school: {
                    id: school.id,
                    name: settingsRes.data?.school_name || school.name,
                    finance_signatories: school.finance_signatories,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                bankAccounts: (banksRes.data || []).map((b: any) => ({
                    id: b.id,
                    account_code: b.account_code,
                    alias_name: b.alias_name,
                    bank_name: b.bank_name || '',
                    fund_type: b.fund_type || '',
                    account_type: (b.account_type || 'SAVINGS') as BankAccountType,
                    opening_balance: round2(b.opening_balance)
                })) as BankAccountOption[],
                history: (historyRes.data || []) as BankReconciliationRecord[]
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. คำนวณยอดคงเหลือในทะเบียนคุมเงินฝากธนาคาร ณ วันที่เลือก + ดึงเช็คในงวด
// ============================================================================

export async function getBankBookSnapshot(params: {
    bankAccountId: string
    asOfDate: string
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: bank, error: bankErr } = await supabase
            .schema('core')
            .from('bank_accounts')
            .select('*')
            .eq('id', params.bankAccountId)
            .eq('school_id', currentSchool.id)
            .single()

        if (bankErr || !bank) return { success: false, error: 'ไม่พบข้อมูลบัญชีธนาคาร' }

        const fiscalYear = getThaiFiscalYear(params.asOfDate)
        const adEndYear = fiscalYear - 543
        const adStartYear = adEndYear - 1
        const fyStartDate = `${adStartYear}-10-01`
        const fyEndDate = `${adEndYear}-09-30`

        const [prevYearRepRes, midYearOpenRes, existingRecRes, receivedChecksRes] = await Promise.all([
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, bank_balances')
                .eq('school_id', currentSchool.id)
                .lt('report_date', fyStartDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, bank_balances')
                .eq('school_id', currentSchool.id)
                .eq('is_opening_balance', true)
                .gte('report_date', fyStartDate)
                .lte('report_date', fyEndDate)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('bank_reconciliations')
                .select('*')
                .eq('school_id', currentSchool.id)
                .eq('bank_account_id', bank.id)
                .eq('as_of_date', params.asOfDate)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date, doc_no, payment_ref, sub_item, related_person, amount, fund_type')
                .eq('school_id', currentSchool.id)
                .eq('trans_type', 'รับเช็ค')
                .gte('trans_date', fyStartDate)
                .lte('trans_date', params.asOfDate)
                .order('trans_date', { ascending: false })
                .limit(30)
        ])

        if (prevYearRepRes.error) throw prevYearRepRes.error
        if (midYearOpenRes.error) throw midYearOpenRes.error
        if (existingRecRes.error) throw existingRecRes.error
        if (receivedChecksRes.error) throw receivedChecksRes.error

        const openingReport = prevYearRepRes.data || midYearOpenRes.data || null
        const isMidYearOpening = !prevYearRepRes.data && Boolean(midYearOpenRes.data)
        const baseOpeningDate = openingReport?.report_date || fyStartDate

        let ledgerBalance = round2(bank.opening_balance)
        if (openingReport?.bank_balances?.length) {
            const matched = openingReport.bank_balances.find((b: any) => b.account_code === bank.account_code)
            if (matched) ledgerBalance = round2(matched.closing)
        }

        // ดึงรายการที่ผูกบัญชีนี้จนถึง asOfDate
        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('id, trans_date, trans_type, trans_category, doc_no, payment_ref, sub_item, related_person, amount, fund_type')
            .eq('school_id', currentSchool.id)
            .eq('bank_account_id', bank.id)
            .lte('trans_date', params.asOfDate)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (isMidYearOpening) {
            txQuery = txQuery.gt('trans_date', baseOpeningDate)
        } else {
            txQuery = txQuery.gte('trans_date', fyStartDate)
        }

        const { data: bankTxs, error: txErr } = await txQuery
        if (txErr) throw txErr

        const issuedChecks: CheckReconcileItem[] = []

        ;(bankTxs || []).forEach((tx: any) => {
            const effect = classifyBankEffect(tx)
            const amt = round2(tx.amount)
            if (effect === 'DEPOSIT') ledgerBalance = round2(ledgerBalance + amt)
            else if (effect === 'WITHDRAW') ledgerBalance = round2(ledgerBalance - amt)

            if (tx.trans_type === 'จ่ายเช็ค') {
                issuedChecks.push({
                    check_no: tx.payment_ref || tx.doc_no || '',
                    description: [tx.sub_item, tx.related_person].filter(Boolean).join(' — '),
                    date: tx.trans_date,
                    amount: amt
                })
            }
        })

        const receivedChecks: CheckReconcileItem[] = (receivedChecksRes.data || []).map((tx: any) => ({
            check_no: tx.payment_ref || tx.doc_no || '',
            description: [tx.sub_item, tx.related_person].filter(Boolean).join(' — '),
            date: tx.trans_date,
            amount: round2(tx.amount)
        }))

        return {
            success: true,
            data: {
                fiscalYear,
                ledgerBalance,
                issuedChecks: issuedChecks.reverse(), // เรียงล่าสุดขึ้นก่อน
                receivedChecks,
                existingRecord: (existingRecRes.data || null) as BankReconciliationRecord | null
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. บันทึก / อัปเดต / ลบ งบเทียบยอดเงินฝากธนาคาร
// ============================================================================

export async function saveBankReconciliation(input: {
    schoolId: string
    bankAccountId: string
    asOfDate: string
    currentStatementBalance: number
    savingsPassbookBalance: number
    outstandingChecks: CheckReconcileItem[]
    unrecordedDeposits: UnrecordedDepositItem[]
    depositsInTransit: CheckReconcileItem[]
    ledgerBalance: number
    preparerName: string
    preparerPosition: string
    directorName: string
    note?: string
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        // ตรวจสอบว่าบัญชีธนาคารที่เลือกอยู่ในโรงเรียนของผู้ใช้งานจริง
        const { data: validBank } = await supabase
            .schema('core')
            .from('bank_accounts')
            .select('id')
            .eq('id', input.bankAccountId)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (!validBank) {
            return { success: false, error: 'ไม่พบข้อมูลบัญชีธนาคารในสถานศึกษาของคุณ' }
        }

        const targetSchoolId = currentSchool.id
        const fiscalYear = getThaiFiscalYear(input.asOfDate)

        const cleanOutChecks = (input.outstandingChecks || [])
            .map(c => ({
                check_no: String(c.check_no || '').trim(),
                description: String(c.description || '').trim(),
                date: c.date || '',
                amount: round2(c.amount)
            }))
            .filter(c => c.check_no || c.description || c.amount > 0)

        const cleanUnrecorded = (input.unrecordedDeposits || [])
            .map(u => ({
                description: String(u.description || '').trim(),
                date: u.date || '',
                amount: round2(u.amount)
            }))
            .filter(u => u.description || u.amount > 0)

        const cleanInTransit = (input.depositsInTransit || [])
            .map(t => ({
                check_no: String(t.check_no || '').trim(),
                description: String(t.description || '').trim(),
                date: t.date || '',
                amount: round2(t.amount)
            }))
            .filter(t => t.check_no || t.description || t.amount > 0)

        const curBal = round2(input.currentStatementBalance)
        const savBal = round2(input.savingsPassbookBalance)
        const sumOutChecks = round2(cleanOutChecks.reduce((s, i) => s + i.amount, 0))
        const sumUnrecorded = round2(cleanUnrecorded.reduce((s, i) => s + i.amount, 0))
        const sumInTransit = round2(cleanInTransit.reduce((s, i) => s + i.amount, 0))

        const adjustedBankBalance = round2(curBal + savBal - sumOutChecks - sumUnrecorded + sumInTransit)
        const ledgerBal = round2(input.ledgerBalance)
        const diffAmount = round2(adjustedBankBalance - ledgerBal)

        const { data, error } = await supabase
            .schema('core')
            .from('bank_reconciliations')
            .upsert(
                {
                    school_id: targetSchoolId,
                    bank_account_id: input.bankAccountId,
                    fiscal_year: fiscalYear,
                    as_of_date: input.asOfDate,
                    current_statement_balance: curBal,
                    savings_passbook_balance: savBal,
                    outstanding_checks: cleanOutChecks,
                    unrecorded_deposits: cleanUnrecorded,
                    deposits_in_transit: cleanInTransit,
                    adjusted_bank_balance: adjustedBankBalance,
                    ledger_balance: ledgerBal,
                    difference_amount: diffAmount,
                    preparer_name: input.preparerName?.trim() || null,
                    preparer_position: input.preparerPosition?.trim() || null,
                    director_name: input.directorName?.trim() || null,
                    note: input.note?.trim() || null,
                    updated_at: new Date().toISOString()
                },
                { onConflict: 'school_id,bank_account_id,as_of_date' }
            )
            .select('id')
            .single()

        if (error) throw error

        revalidatePath('/smartschool/finance/bank-reconciliation')
        return { success: true, id: data?.id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteBankReconciliation(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { error } = await supabase
            .schema('core')
            .from('bank_reconciliations')
            .delete()
            .eq('id', id)
            .eq('school_id', currentSchool.id)

        if (error) throw error

        revalidatePath('/smartschool/finance/bank-reconciliation')
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ดึงข้อมูลสำหรับหน้าพรีวิว / พิมพ์ A4 แนวตั้ง
// ============================================================================

export async function getBankReconciliationPrintData(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: rec, error: recErr } = await supabase
            .schema('core')
            .from('bank_reconciliations')
            .select('*')
            .eq('id', id)
            .eq('school_id', currentSchool.id)
            .single()

        if (recErr || !rec) return { success: false, error: 'ไม่พบข้อมูลงบเทียบยอดเงินฝากธนาคาร' }

        const [schoolRes, settingsRes, bankRes] = await Promise.all([
            supabase
                .schema('core')
                .from('schools')
                .select('id, name, finance_signatories')
                .eq('id', currentSchool.id)
                .single(),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area')
                .eq('school_id', currentSchool.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('id, account_code, alias_name, bank_name, fund_type, account_type')
                .eq('id', rec.bank_account_id)
                .eq('school_id', currentSchool.id)
                .single()
        ])

        if (schoolRes.error) throw schoolRes.error
        if (bankRes.error || !bankRes.data) {
            return { success: false, error: 'ไม่พบข้อมูลบัญชีเงินฝากธนาคารที่ผูกกับงบเทียบยอดนี้' }
        }

        return {
            success: true,
            data: {
                record: rec as BankReconciliationRecord,
                school: {
                    ...schoolRes.data,
                    name: settingsRes.data?.school_name || schoolRes.data.name,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                bank: bankRes.data
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}