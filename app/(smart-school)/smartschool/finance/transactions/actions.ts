'use server'

import { createClient } from '@/utils/supabase/server'
function getThaiFiscalYear(dateStr?: string | null): number {
    const d = dateStr ? new Date(dateStr) : new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

export async function getFinanceEntrySetup() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id, name').limit(1)
        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const [banksRes, transRes, loansRes, empRes, customFundsRes, whtRes] = await Promise.all([
            supabase.schema('core').from('bank_accounts').select('*').eq('school_id', school.id).order('account_code', { ascending: true }),
            supabase.schema('core').from('financial_transactions').select('*').eq('school_id', school.id).order('trans_date', { ascending: false }).order('created_at', { ascending: false }).limit(50),
            supabase.schema('core').from('loan_contracts').select('*').eq('school_id', school.id).in('status', ['DRAFT', 'APPROVED']).order('loan_date', { ascending: false }),
            supabase.schema('core').from('employees').select('emp_code, prefix, first_name, last_name, position_title').eq('school_id', school.id).order('first_name', { ascending: true }),
            supabase.schema('core').from('school_fund_types').select('*').eq('school_id', school.id).eq('is_active', true).order('fund_group', { ascending: true }).order('fund_name', { ascending: true }),
            supabase.schema('core').from('withholding_tax_registry').select('*').eq('school_id', school.id).order('fiscal_year', { ascending: false }).order('running_no', { ascending: false }).limit(20)
        ])

        return {
            success: true,
            data: {
                school,
                bankAccounts: banksRes.data || [],
                transactions: transRes.data || [],
                pendingLoans: loansRes.data || [],
                employees: empRes.data || [],
                customFundTypes: customFundsRes.data || [],
                whtRegistry: whtRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function addSchoolCustomFundType(schoolId: string, fundName: string, fundGroup: 'LOCAL_GOV' | 'SPECIAL_PROJECT') {
    const supabase = await createClient()
    try {
        const { data, error } = await supabase
            .schema('core')
            .from('school_fund_types')
            .insert({ school_id: schoolId, fund_name: fundName.trim(), fund_group: fundGroup })
            .select('*')
            .single()
        if (error) throw error
        return { success: true, data }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getNextDocNo(schoolId: string, prefix: string, transDate?: string, evidenceType?: string) {
    const supabase = await createClient()
    try {
        const fiscalYear = getThaiFiscalYear(transDate)

        // กรณีหลักฐานเป็น "หนังสือรับรองการหักภาษี ณ ที่จ่าย" ให้รันเลขจากตาราง withholding_tax_registry
        if (evidenceType === 'หนังสือรับรองการหักภาษี ณ ที่จ่าย') {
            const { data: lastWht } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', schoolId)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextRunning = (lastWht?.running_no || 0) + 1
            return { success: true, docNo: `ภ ${nextRunning}/${fiscalYear}`, runningNo: nextRunning }
        }

        const { count } = await supabase
            .schema('core')
            .from('financial_transactions')
            .select('id', { count: 'exact', head: true })
            .eq('school_id', schoolId)
            .eq('fiscal_year', fiscalYear)
            .ilike('doc_no', `${prefix}%`)

        const nextNo = (count || 0) + 1
        return { success: true, docNo: `${prefix} ${nextNo}/${fiscalYear}`, runningNo: nextNo }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function saveFinancialTransaction(payload: any) {
    const supabase = await createClient()
    try {
        const fiscalYear = getThaiFiscalYear(payload.trans_date)
        const { data, error } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert({
                school_id: payload.schoolId,
                fiscal_year: fiscalYear,
                trans_date: payload.trans_date,
                doc_no: payload.doc_no || null,
                trans_category: payload.trans_category,
                trans_type: payload.trans_type,
                sub_item: payload.sub_item,
                purpose: payload.purpose || null,
                related_person: payload.related_person || null,
                fund_type: payload.fund_type,
                amount: Number(payload.amount) || 0,
                bank_account_id: payload.bank_account_id || null,
                evidence_type: payload.evidence_type || null,
                ref_request_no: payload.ref_request_no || null,
                voucher_no: payload.voucher_no || null,
                payment_ref: payload.payment_ref || null,
                expense_category: payload.expense_category || null,
                affects_cashbook: Boolean(payload.affects_cashbook),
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
                .eq('school_id', payload.schoolId)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextRunning = (lastWht?.running_no || 0) + 1
            const taxDocNo = payload.doc_no?.trim() || `ภ ${nextRunning}/${fiscalYear}`

            const { error: whtErr } = await supabase.schema('core').from('withholding_tax_registry').insert({
                school_id: payload.schoolId,
                fiscal_year: fiscalYear,
                running_no: nextRunning,
                tax_date: payload.trans_date,
                tax_doc_no: taxDocNo,
                voucher_no: payload.voucher_no || null,
                detail: payload.wht_detail?.trim() || payload.related_person || payload.sub_item,
                amount: Number(payload.amount) || 0,
                source_fund_type: payload.wht_source_fund_type || payload.fund_type,
                remit_date: payload.wht_remit_date || null,
                ref_transaction_id: data.id
            })
            if (whtErr) throw whtErr
        }

        if (payload.ref_loan_id && payload.trans_type === 'เปลี่ยนสภาพจ่ายเงินยืม') {
            await supabase.schema('core').from('loan_contracts').update({ status: 'DISBURSED', disbursed_date: payload.trans_date }).eq('id', payload.ref_loan_id)
        }
        if (payload.ref_loan_id && payload.trans_type === '(จ่าย)ส่งใช้คืนเงินยืม') {
            await supabase.schema('core').from('loan_contracts').update({ status: 'SETTLED', settled_date: payload.trans_date, settled_amount: Number(payload.amount) || 0 }).eq('id', payload.ref_loan_id)
        }

        return { success: true, id: data.id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteFinancialTransaction(id: string) {
    const supabase = await createClient()
    try {
        const { error } = await supabase.schema('core').from('financial_transactions').delete().eq('id', id)
        if (error) throw error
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

// 1. ดึงคิวรายการส่งใช้คืนเงินยืมที่ยังไม่ได้ลงบัญชีใน core.financial_transactions
export async function getPendingLoanSettlementQueue() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id').limit(1)
        const schoolId = schools?.[0]?.id
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน', data: [] }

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
            const hasSettledOnContract = Number(loan.settled_amount || 0) > 0 || loan.status === 'SETTLED'
            if (!ts && !hasSettledOnContract) return

            const loanAmt = Number(loan.loan_amount || 0)
            let voucherAmt = 0
            let cashReturnAmt = 0
            let extraPayAmt = 0

            if (ts) {
                const claimed = Number(ts.claimed_amount || ts.eligible_grand_total || 0)
                if (claimed <= loanAmt) {
                    voucherAmt = Number(claimed.toFixed(2))
                    cashReturnAmt = Number((loanAmt - claimed).toFixed(2))
                } else {
                    voucherAmt = Number(loanAmt.toFixed(2))
                    extraPayAmt = Number((claimed - loanAmt).toFixed(2))
                }
            } else {
                const settled = Number(loan.settled_amount || loanAmt)
                voucherAmt = Number(Math.min(settled, loanAmt).toFixed(2))
                cashReturnAmt = Number(Math.max(0, loanAmt - voucherAmt).toFixed(2))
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

// 2. กดยืนยันลงบัญชี 1-Click (สร้างรายการส่งใช้ด้วยใบสำคัญ + คืนเงินสด/จ่ายเพิ่ม พร้อมปิดสัญญา)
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
        // ตรวจสอบป้องกันการลงบัญชีซ้ำ
        const { data: existing } = await supabase
            .schema('core')
            .from('financial_transactions')
            .select('id')
            .eq('ref_loan_id', input.loan_id)
            .in('trans_type', ['(จ่าย)ส่งใช้คืนเงินยืม', 'เปลี่ยนสภาพรับคืนเงินยืม'])
            .limit(1)

        if (existing && existing.length > 0) {
            return { success: false, error: `สัญญา ${input.loan_no} ถูกลงบัญชีส่งใช้คืนไปแล้ว` }
        }

        const fiscalYear = getThaiFiscalYear(input.trans_date)
        const rowsToInsert: any[] = []

        // แถวที่ 1: ส่งใช้ด้วยใบสำคัญ -> ลงสมุดเงินสดด้านจ่าย + ลดลูกหนี้เงินยืม
        if (Number(input.voucher_amount) > 0) {
            rowsToInsert.push({
                school_id: input.school_id,
                fiscal_year: fiscalYear,
                trans_date: input.trans_date,
                doc_no: input.voucher_no?.trim() || input.loan_no,
                trans_category: 'LOAN_SETTLE_VOUCHER',
                trans_type: '(จ่าย)ส่งใช้คืนเงินยืม',
                sub_item: `ส่งใช้คืนเงินยืม ${input.loan_no} (${input.purpose})`,
                purpose: input.purpose,
                related_person: input.borrower_name,
                fund_type: input.fund_type,
                amount: Number(input.voucher_amount),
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
        if (Number(input.cash_return_amount) > 0) {
            rowsToInsert.push({
                school_id: input.school_id,
                fiscal_year: fiscalYear,
                trans_date: input.trans_date,
                doc_no: input.receipt_no?.trim() || input.loan_no,
                trans_category: 'CHANGE_STATE',
                trans_type: 'เปลี่ยนสภาพรับคืนเงินยืม',
                sub_item: `รับคืนเงินสดเหลือจ่าย ${input.loan_no} (${input.borrower_name})`,
                purpose: input.purpose,
                related_person: input.borrower_name,
                fund_type: input.fund_type,
                amount: Number(input.cash_return_amount),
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
        if (Number(input.extra_pay_amount) > 0) {
            const isTransfer = input.extra_pay_method === 'TRANSFER' && input.extra_pay_bank_account_id
            rowsToInsert.push({
                school_id: input.school_id,
                fiscal_year: fiscalYear,
                trans_date: input.trans_date,
                doc_no: input.voucher_no?.trim() || input.loan_no,
                trans_category: 'PAYMENT',
                trans_type: isTransfer ? 'จ่ายเงินโอน' : 'จ่ายเงินสด',
                sub_item: `จ่ายเบิกเพิ่มเกินเงินยืม ${input.loan_no} (${input.purpose})`,
                purpose: input.purpose,
                related_person: input.borrower_name,
                fund_type: input.fund_type,
                amount: Number(input.extra_pay_amount),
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
        const totalCleared = Number((Number(input.voucher_amount || 0) + Number(input.cash_return_amount || 0)).toFixed(2))
        await supabase
            .schema('core')
            .from('loan_contracts')
            .update({
                status: 'SETTLED',
                settled_date: input.trans_date,
                settled_amount: totalCleared
            })
            .eq('id', input.loan_id)

        if (input.travel_settlement_id) {
            await supabase
                .schema('core')
                .from('travel_settlements')
                .update({ status: 'COMPLETED', updated_at: new Date().toISOString() })
                .eq('id', input.travel_settlement_id)
        }

        return { success: true, count: rowsToInsert.length }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}