'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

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
    const d = dateStr ? new Date(dateStr) : new Date()
    if (isNaN(d.getTime())) {
        const now = new Date()
        return (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543
    }
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(supabase: any): Promise<{ id: string; name: string } | null> {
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
            .select('id, name')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool?.id ? { id: ownedSchool.id, name: ownedSchool.name } : null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name')
        .eq('id', schoolId)
        .maybeSingle()

    return school?.id ? { id: school.id, name: school.name } : null
}

function revalidateFinanceTransactionPaths() {
    revalidatePath('/smartschool/finance/transactions')
    revalidatePath('/smartschool/finance/daily-report')
    revalidatePath('/smartschool/finance/cashbook')
    revalidatePath('/smartschool/finance/ledgers')
    revalidatePath('/smartschool/finance/bank-ledgers')
    revalidatePath('/smartschool/finance/monthly-balance')
    revalidatePath('/smartschool/finance/revenue-report')
}

// ============================================================================
// 1. โหลดข้อมูลตั้งต้นหน้าบันทึกรายการทางการเงิน
// ============================================================================

export async function getFinanceEntrySetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [banksRes, transRes, loansRes, empRes, customFundsRes, whtRes] = await Promise.all([
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('*')
                .eq('school_id', school.id)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('*')
                .eq('school_id', school.id)
                .order('trans_date', { ascending: false })
                .order('created_at', { ascending: false })
                .limit(50),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('*')
                .eq('school_id', school.id)
                .in('status', ['DRAFT', 'APPROVED'])
                .order('loan_date', { ascending: false }),
            supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name, position_title')
                .eq('school_id', school.id)
                .order('first_name', { ascending: true }),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('*')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('sort_order', { ascending: true })
                .order('fund_name', { ascending: true }),
            supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('*')
                .eq('school_id', school.id)
                .order('fiscal_year', { ascending: false })
                .order('running_no', { ascending: false })
                .limit(20)
        ])

        if (banksRes.error) throw banksRes.error
        if (transRes.error) throw transRes.error

        const activeBanks = (banksRes.data || []).filter((b: any) => b.is_active !== false)
        const normalizedFundTypes = (customFundsRes.data || []).map((f: any) => ({
            ...f,
            fund_group: f.fund_group || f.report_group || 'OTHER_DEPOSIT'
        }))

        return {
            success: true,
            data: {
                school,
                bankAccounts: activeBanks,
                transactions: transRes.data || [],
                pendingLoans: loansRes.data || [],
                employees: empRes.data || [],
                customFundTypes: normalizedFundTypes,
                whtRegistry: whtRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. เพิ่มประเภทเงินย่อยของโรงเรียน
// ============================================================================

export async function addSchoolCustomFundType(
    schoolId: string,
    fundName: string,
    fundGroup: 'LOCAL_GOV' | 'SPECIAL_PROJECT'
) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const cleanName = String(fundName || '').trim()
        if (!cleanName) return { success: false, error: 'กรุณาระบุชื่อประเภทเงิน' }

        // ตรวจสอบว่ามีชื่อประเภทเงินนี้อยู่แล้วหรือไม่
        const { data: existing } = await supabase
            .schema('core')
            .from('school_fund_types')
            .select('*')
            .eq('school_id', targetSchoolId)
            .eq('fund_name', cleanName)
            .limit(1)
            .maybeSingle()

        if (existing) {
            if (existing.is_active === false) {
                const { data: reactivated, error: updErr } = await supabase
                    .schema('core')
                    .from('school_fund_types')
                    .update({ is_active: true })
                    .eq('id', existing.id)
                    .eq('school_id', targetSchoolId)
                    .select('*')
                    .single()
                if (updErr) throw updErr
                revalidateFinanceTransactionPaths()
                return {
                    success: true,
                    data: { ...reactivated, fund_group: reactivated.report_group || fundGroup }
                }
            }
            return { success: false, error: `ประเภทเงิน "${cleanName}" มีอยู่ในระบบแล้ว` }
        }

        const mappedReportGroup = fundGroup === 'LOCAL_GOV' ? 'OTHER_DEPOSIT' : 'REV_OTHER'

        const { data, error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .insert({
                school_id: targetSchoolId,
                fund_name: cleanName,
                report_group: mappedReportGroup,
                ledger_key: cleanName,
                ledger_title: cleanName,
                sort_order: 200,
                is_active: true
            })
            .select('*')
            .single()

        if (error) throw error

        revalidateFinanceTransactionPaths()
        return {
            success: true,
            data: { ...data, fund_group: data.report_group || fundGroup }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. รันเลขที่เอกสารอัตโนมัติ (ค้นหาเลขสูงสุดเดิมของปีงบประมาณ ป้องกันเลขซ้ำเมื่อมีการลบ)
// ============================================================================

export async function getNextDocNo(schoolId: string, prefix: string, transDate?: string, evidenceType?: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const fiscalYear = getThaiFiscalYear(transDate)

        // กรณีหลักฐานเป็น "หนังสือรับรองการหักภาษี ณ ที่จ่าย" ให้รันเลขจากตาราง withholding_tax_registry
        if (evidenceType === 'หนังสือรับรองการหักภาษี ณ ที่จ่าย') {
            const { data: lastWht } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextRunning = (lastWht?.running_no || 0) + 1
            return { success: true, docNo: `ภ ${nextRunning}/${fiscalYear}`, runningNo: nextRunning }
        }

        const cleanPrefix = String(prefix || '').trim()
        const { data: existingDocs, error: docErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .select('doc_no')
            .eq('school_id', targetSchoolId)
            .eq('fiscal_year', fiscalYear)
            .ilike('doc_no', `${cleanPrefix}%`)

        if (docErr) throw docErr

        let maxNo = 0
        const escapedPrefix = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const regex = new RegExp(`^${escapedPrefix}\\s*(\\d+)`, 'i')

        ;(existingDocs || []).forEach((row: any) => {
            const match = String(row.doc_no || '').trim().match(regex)
            if (match) {
                const num = Number(match[1])
                if (Number.isFinite(num) && num > maxNo) maxNo = num
            }
        })

        const nextNo = maxNo + 1
        return { success: true, docNo: `${cleanPrefix} ${nextNo}/${fiscalYear}`, runningNo: nextNo }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. บันทึกรายการรับ-จ่ายทางการเงิน
// ============================================================================

export async function saveFinancialTransaction(payload: any) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const amt = round2(payload.amount)
        if (amt <= 0) return { success: false, error: 'จำนวนเงินต้องมากกว่า 0 บาท' }

        const fiscalYear = getThaiFiscalYear(payload.trans_date)
        const { data, error } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert({
                school_id: targetSchoolId,
                fiscal_year: fiscalYear,
                trans_date: payload.trans_date,
                doc_no: payload.doc_no || null,
                trans_category: payload.trans_category,
                trans_type: payload.trans_type,
                sub_item: payload.sub_item,
                purpose: payload.purpose || null,
                related_person: payload.related_person || null,
                fund_type: payload.fund_type,
                amount: amt,
                bank_account_id: payload.bank_account_id || null,
                evidence_type: payload.evidence_type || null,
                ref_request_no: payload.ref_request_no || null,
                voucher_no: payload.voucher_no || null,
                payment_ref: payload.payment_ref || null,
                expense_category: payload.expense_category || null,
                affects_cashbook: payload.affects_cashbook === undefined ? true : Boolean(payload.affects_cashbook),
                ref_loan_id: payload.ref_loan_id || null,
                ref_travel_id: payload.ref_travel_id || null,
                ref_activity_id: payload.ref_activity_id || null
            })
            .select('id')
            .single()

        if (error) throw error

        // หากหลักฐานเป็น "หนังสือรับรองการหักภาษี ณ ที่จ่าย" บันทึกลงทะเบียนหักภาษีอัตโนมัติ
        if (payload.evidence_type === 'หนังสือรับรองการหักภาษี ณ ที่จ่าย') {
            const { data: lastWht } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextRunning = (lastWht?.running_no || 0) + 1
            const taxDocNo = payload.doc_no?.trim() || `ภ ${nextRunning}/${fiscalYear}`

            const { error: whtErr } = await supabase.schema('core').from('withholding_tax_registry').insert({
                school_id: targetSchoolId,
                fiscal_year: fiscalYear,
                running_no: nextRunning,
                tax_date: payload.trans_date,
                tax_doc_no: taxDocNo,
                voucher_no: payload.voucher_no || null,
                detail: payload.wht_detail?.trim() || payload.related_person || payload.sub_item,
                amount: amt,
                source_fund_type: payload.wht_source_fund_type || payload.fund_type,
                remit_date: payload.wht_remit_date || null,
                status: 'PENDING',
                ref_transaction_id: data.id
            })
            if (whtErr) throw whtErr
        }

        // อัปเดตสถานะสัญญาเงินยืมที่เกี่ยวข้อง
        if (payload.ref_loan_id && payload.trans_type === 'เปลี่ยนสภาพจ่ายเงินยืม') {
            await supabase
                .schema('core')
                .from('loan_contracts')
                .update({ status: 'DISBURSED', disbursed_date: payload.trans_date })
                .eq('id', payload.ref_loan_id)
                .eq('school_id', targetSchoolId)
        }
        if (payload.ref_loan_id && payload.trans_type === '(จ่าย)ส่งใช้คืนเงินยืม') {
            await supabase
                .schema('core')
                .from('loan_contracts')
                .update({ status: 'SETTLED', settled_date: payload.trans_date, settled_amount: amt })
                .eq('id', payload.ref_loan_id)
                .eq('school_id', targetSchoolId)
        }

        revalidateFinanceTransactionPaths()
        return { success: true, id: data.id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. ลบรายการทางการเงิน (พร้อมตรวจสอบภาษีหัก ณ ที่จ่าย และคืนสถานะสัญญาเงินยืม)
// ============================================================================

export async function deleteFinancialTransaction(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: tx, error: fetchErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .select('id, school_id, trans_type, ref_loan_id, daily_report_id')
            .eq('id', id)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (fetchErr) throw fetchErr
        if (!tx) return { success: false, error: 'ไม่พบรายการบัญชีที่ต้องการลบ' }

        // ตรวจสอบว่าผูกกับใบหักภาษี ณ ที่จ่ายที่นำส่งสรรพากรไปแล้วหรือไม่
        const { data: whtRec } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .select('id, tax_doc_no, status')
            .eq('school_id', currentSchool.id)
            .eq('ref_transaction_id', id)
            .limit(1)
            .maybeSingle()

        if (whtRec?.status === 'REMITTED') {
            return {
                success: false,
                error: `ไม่สามารถลบได้ เนื่องจากรายการภาษีหัก ณ ที่จ่าย (${whtRec.tax_doc_no}) ถูกนำส่งสรรพากรไปแล้ว`
            }
        }

        if (whtRec?.id) {
            await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .delete()
                .eq('id', whtRec.id)
                .eq('school_id', currentSchool.id)
        }

        const { error } = await supabase
            .schema('core')
            .from('financial_transactions')
            .delete()
            .eq('id', id)
            .eq('school_id', currentSchool.id)
        if (error) throw error

        // คืนสถานะสัญญาเงินยืมหากลบรายการจ่ายเงินยืมหรือส่งใช้เงินยืม
        if (tx.ref_loan_id) {
            if (tx.trans_type === 'เปลี่ยนสภาพจ่ายเงินยืม') {
                await supabase
                    .schema('core')
                    .from('loan_contracts')
                    .update({ status: 'APPROVED', disbursed_date: null })
                    .eq('id', tx.ref_loan_id)
                    .eq('school_id', currentSchool.id)
            } else if (
                tx.trans_type === '(จ่าย)ส่งใช้คืนเงินยืม' ||
                tx.trans_type === 'เปลี่ยนสภาพรับคืนเงินยืม'
            ) {
                const { count: remainingSettles } = await supabase
                    .schema('core')
                    .from('financial_transactions')
                    .select('id', { count: 'exact', head: true })
                    .eq('school_id', currentSchool.id)
                    .eq('ref_loan_id', tx.ref_loan_id)
                    .in('trans_type', ['(จ่าย)ส่งใช้คืนเงินยืม', 'เปลี่ยนสภาพรับคืนเงินยืม'])

                if ((remainingSettles || 0) === 0) {
                    await supabase
                        .schema('core')
                        .from('loan_contracts')
                        .update({ status: 'DISBURSED', settled_date: null, settled_amount: 0 })
                        .eq('id', tx.ref_loan_id)
                        .eq('school_id', currentSchool.id)
                }
            }
        }

        revalidateFinanceTransactionPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export interface PendingLoanSettlementItem {
    loan_id: string
    school_id: string
    loan_no: string
    loan_type: string
    borrower_name: string
    purpose: string
    fund_type: string
    loan_amount: number
    settle_date: string
    voucher_amount: number
    cash_return_amount: number
    extra_pay_amount: number
    ref_travel_request_id: string | null
    activity_id: string | null
    travel_settlement_id: string | null
    default_evidence: string
}

// ============================================================================
// 6. ดึงคิวรายการส่งใช้คืนเงินยืมที่ยังไม่ได้ลงบัญชีใน core.financial_transactions
// ============================================================================

export async function getPendingLoanSettlementQueue() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้', data: [] }

        const schoolId = school.id

        const [loansRes, travelSettleRes, postedTxRes] = await Promise.all([
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('*')
                .eq('school_id', schoolId)
                .in('status', ['DISBURSED', 'SETTLED', 'PARTIAL_SETTLED'])
                .order('loan_date', { ascending: false }),
            supabase
                .schema('core')
                .from('travel_settlements')
                .select('*')
                .eq('school_id', schoolId)
                .not('loan_contract_id', 'is', null),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('ref_loan_id, trans_category, trans_type')
                .eq('school_id', schoolId)
                .not('ref_loan_id', 'is', null)
        ])

        if (loansRes.error) throw loansRes.error

        // รวบรวม ref_loan_id ที่เคยลงบัญชีส่งใช้คืนไปแล้ว (กันลงซ้ำ)
        const postedLoanIds = new Set<string>()
        ;(postedTxRes.data || []).forEach((tx: any) => {
            if (
                tx.trans_category === 'LOAN_SETTLE_VOUCHER' ||
                tx.trans_type === '(จ่าย)ส่งใช้คืนเงินยืม' ||
                tx.trans_type === 'เปลี่ยนสภาพรับคืนเงินยืม'
            ) {
                postedLoanIds.add(tx.ref_loan_id)
            }
        })

        // จับคู่ข้อมูลส่งใช้จาก travel_settlements ตาม loan_contract_id
        const tsMap = new Map<string, any>()
        ;(travelSettleRes.data || []).forEach((ts: any) => {
            if (ts.loan_contract_id) tsMap.set(ts.loan_contract_id, ts)
        })

        const queue: PendingLoanSettlementItem[] = []

        ;(loansRes.data || []).forEach((loan: any) => {
            if (postedLoanIds.has(loan.id)) return

            const ts = tsMap.get(loan.id)
            const hasSettledOnContract = round2(loan.settled_amount) > 0 || loan.status === 'SETTLED'
            if (!ts && !hasSettledOnContract) return

            const loanAmt = round2(loan.loan_amount)
            let voucherAmt = 0
            let cashReturnAmt = 0
            let extraPayAmt = 0

            if (ts) {
                const claimed = round2(ts.claimed_amount || ts.eligible_grand_total)
                if (claimed <= loanAmt) {
                    voucherAmt = round2(claimed)
                    cashReturnAmt = round2(loanAmt - claimed)
                } else {
                    voucherAmt = round2(loanAmt)
                    extraPayAmt = round2(claimed - loanAmt)
                }
            } else {
                const settled = round2(loan.settled_amount || loanAmt)
                voucherAmt = round2(Math.min(settled, loanAmt))
                cashReturnAmt = round2(Math.max(0, loanAmt - voucherAmt))
            }

            const settleDate = ts?.settle_date || loan.settled_date || new Date().toISOString().slice(0, 10)

            queue.push({
                loan_id: loan.id,
                school_id: loan.school_id,
                loan_no: loan.loan_no,
                loan_type: loan.loan_type || 'TRAVEL',
                borrower_name: loan.borrower_name,
                purpose: loan.purpose || 'ค่าใช้จ่ายตามสัญญาการยืมเงิน',
                fund_type: loan.fund_type || 'เงินอุดหนุนรายหัว',
                loan_amount: loanAmt,
                settle_date: settleDate,
                voucher_amount: voucherAmt,
                cash_return_amount: cashReturnAmt,
                extra_pay_amount: extraPayAmt,
                ref_travel_request_id: loan.ref_travel_request_id || ts?.travel_request_id || null,
                activity_id: loan.activity_id || null,
                travel_settlement_id: ts?.id || null,
                default_evidence: loan.loan_type === 'TRAVEL' ? 'ใบสำคัญแบบ 8708' : 'ใบสำคัญรับเงิน'
            })
        })

        return { success: true, data: queue }
    } catch (error: any) {
        return { success: false, error: error.message, data: [] }
    }
}

// ============================================================================
// 7. กดยืนยันลงบัญชี 1-Click (สร้างรายการส่งใช้ด้วยใบสำคัญ + คืนเงินสด/จ่ายเพิ่ม พร้อมปิดสัญญา)
// ============================================================================

export async function postLoanSettlementToFinance(input: {
    loan_id: string
    school_id: string
    loan_no: string
    borrower_name: string
    purpose: string
    fund_type: string
    trans_date: string
    voucher_amount: number
    cash_return_amount: number
    extra_pay_amount: number
    voucher_no: string
    receipt_no: string
    expense_category: string
    evidence_type: string
    extra_pay_method?: 'CASH' | 'TRANSFER'
    extra_pay_bank_account_id?: string | null
    ref_travel_request_id?: string | null
    activity_id?: string | null
    travel_settlement_id?: string | null
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || input.school_id
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        // ตรวจสอบว่าสัญญาเงินยืมอยู่ในโรงเรียนนี้จริง
        const { data: loanRec } = await supabase
            .schema('core')
            .from('loan_contracts')
            .select('id')
            .eq('id', input.loan_id)
            .eq('school_id', targetSchoolId)
            .maybeSingle()

        if (!loanRec) {
            return { success: false, error: 'ไม่พบข้อมูลสัญญาการยืมเงินในสถานศึกษาของคุณ' }
        }

        // ตรวจสอบป้องกันการลงบัญชีซ้ำ
        const { data: existing } = await supabase
            .schema('core')
            .from('financial_transactions')
            .select('id')
            .eq('school_id', targetSchoolId)
            .eq('ref_loan_id', input.loan_id)
            .in('trans_type', ['(จ่าย)ส่งใช้คืนเงินยืม', 'เปลี่ยนสภาพรับคืนเงินยืม'])
            .limit(1)

        if (existing && existing.length > 0) {
            return { success: false, error: `สัญญา ${input.loan_no} ถูกลงบัญชีส่งใช้คืนไปแล้ว` }
        }

        const fiscalYear = getThaiFiscalYear(input.trans_date)
        const rowsToInsert: any[] = []
        const voucherAmt = round2(input.voucher_amount)
        const cashReturnAmt = round2(input.cash_return_amount)
        const extraPayAmt = round2(input.extra_pay_amount)

        // แถวที่ 1: ส่งใช้ด้วยใบสำคัญ -> ลงสมุดเงินสดด้านจ่าย + ลดลูกหนี้เงินยืม
        if (voucherAmt > 0) {
            rowsToInsert.push({
                school_id: targetSchoolId,
                fiscal_year: fiscalYear,
                trans_date: input.trans_date,
                doc_no: input.voucher_no?.trim() || input.loan_no,
                trans_category: 'LOAN_SETTLE_VOUCHER',
                trans_type: '(จ่าย)ส่งใช้คืนเงินยืม',
                sub_item: `ส่งใช้คืนเงินยืม ${input.loan_no} (${input.purpose})`,
                purpose: input.purpose,
                related_person: input.borrower_name,
                fund_type: input.fund_type,
                amount: voucherAmt,
                bank_account_id: null,
                evidence_type: input.evidence_type || 'ใบสำคัญแบบ 8708',
                ref_request_no: input.loan_no,
                voucher_no: input.voucher_no?.trim() || null,
                payment_ref: null,
                expense_category: input.expense_category || 'ค่าใช้สอย',
                affects_cashbook: true,
                ref_loan_id: input.loan_id,
                ref_travel_id: input.ref_travel_request_id || null,
                ref_activity_id: input.activity_id || null
            })
        }

        // แถวที่ 2: คืนเงินสดส่วนต่าง -> ไม่ลงสมุดเงินสด + เพิ่มเงินสดในมือ + ลดลูกหนี้เงินยืม
        if (cashReturnAmt > 0) {
            rowsToInsert.push({
                school_id: targetSchoolId,
                fiscal_year: fiscalYear,
                trans_date: input.trans_date,
                doc_no: input.receipt_no?.trim() || input.loan_no,
                trans_category: 'CHANGE_STATE',
                trans_type: 'เปลี่ยนสภาพรับคืนเงินยืม',
                sub_item: `รับคืนเงินสดเหลือจ่าย ${input.loan_no} (${input.borrower_name})`,
                purpose: input.purpose,
                related_person: input.borrower_name,
                fund_type: input.fund_type,
                amount: cashReturnAmt,
                bank_account_id: null,
                evidence_type: 'ใบเสร็จรับเงิน',
                ref_request_no: input.loan_no,
                voucher_no: null,
                payment_ref: input.receipt_no?.trim() || null,
                expense_category: null,
                affects_cashbook: false,
                ref_loan_id: input.loan_id,
                ref_travel_id: input.ref_travel_request_id || null,
                ref_activity_id: input.activity_id || null
            })
        }

        // แถวที่ 3 (กรณีเบิกจริงเกินเงินยืม): จ่ายส่วนต่างเพิ่มให้ผู้ยืม -> ลงสมุดเงินสดด้านจ่าย
        if (extraPayAmt > 0) {
            const isTransfer = input.extra_pay_method === 'TRANSFER' && input.extra_pay_bank_account_id
            rowsToInsert.push({
                school_id: targetSchoolId,
                fiscal_year: fiscalYear,
                trans_date: input.trans_date,
                doc_no: input.voucher_no?.trim() || input.loan_no,
                trans_category: 'PAYMENT',
                trans_type: isTransfer ? 'จ่ายเงินโอน' : 'จ่ายเงินสด',
                sub_item: `จ่ายเบิกเพิ่มเกินเงินยืม ${input.loan_no} (${input.purpose})`,
                purpose: input.purpose,
                related_person: input.borrower_name,
                fund_type: input.fund_type,
                amount: extraPayAmt,
                bank_account_id: isTransfer ? input.extra_pay_bank_account_id : null,
                evidence_type: input.evidence_type || 'ใบสำคัญแบบ 8708',
                ref_request_no: input.loan_no,
                voucher_no: input.voucher_no?.trim() || null,
                payment_ref: null,
                expense_category: input.expense_category || 'ค่าใช้สอย',
                affects_cashbook: true,
                ref_loan_id: input.loan_id,
                ref_travel_id: input.ref_travel_request_id || null,
                ref_activity_id: input.activity_id || null
            })
        }

        if (rowsToInsert.length === 0) {
            return { success: false, error: 'ยอดส่งใช้เป็น 0 ไม่สามารถลงบัญชีได้' }
        }

        const { error: insertErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert(rowsToInsert)

        if (insertErr) throw insertErr

        // อัปเดตสถานะสัญญาเงินยืมเป็น SETTLED และสรุปยอดส่งใช้
        const totalCleared = round2(voucherAmt + cashReturnAmt)
        await supabase
            .schema('core')
            .from('loan_contracts')
            .update({
                status: 'SETTLED',
                settled_date: input.trans_date,
                settled_amount: totalCleared
            })
            .eq('id', input.loan_id)
            .eq('school_id', targetSchoolId)

        if (input.travel_settlement_id) {
            await supabase
                .schema('core')
                .from('travel_settlements')
                .update({ status: 'COMPLETED', updated_at: new Date().toISOString() })
                .eq('id', input.travel_settlement_id)
                .eq('school_id', targetSchoolId)
        }

        revalidateFinanceTransactionPaths()
        return { success: true, count: rowsToInsert.length }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}