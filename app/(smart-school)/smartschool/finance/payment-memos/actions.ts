'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getSchoolSignatoryContext, type SchoolSignatoryContext } from '../signatoryActions'
import { generateDailyReportForDate } from '../daily-report/actions'
import { generateAccountingDocNo } from '../doc-actions'
import { SCHOOL_FUND_TYPES } from '../transactions/masterData'
import {
    getPendingActivityDisbursements,
    syncActivityBudgetAfterPayment
} from '@/utils/smartschool/budgetSync'

// ============================================================================
// Types
// ============================================================================

export type PaymentMemoCategory = 'UTILITY' | 'SPEAKER' | 'GENERAL'
export type TaxFormType = 'ภ.ง.ด.1' | 'ภ.ง.ด.3' | 'ภ.ง.ด.53'
export type BudgetSourceModule = 'PROCUREMENT' | 'TRAVEL' | 'ACTIVITY_REQUEST' | 'GENERAL'

export interface PaymentMemoLineItem {
    uid: string
    description: string
    ref_no: string
    qty: number
    unit: string
    unit_price: number
    amount: number
}

export interface PaymentMemoSignatories {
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
}

export interface GeneralPaymentMemoPayload {
    id?: string
    schoolId: string
    origin_subdepartment_id?: string
    memo_no: string
    memo_date: string
    pay_date: string
    category_mode: PaymentMemoCategory
    expense_category: string
    subject: string
    intro_detail: string
    activity_id?: string
    activity_label?: string
    activity_request_id?: string
    source_module?: BudgetSourceModule
    source_ref_id?: string
    fund_type: string
    pay_channel: 'CASH' | 'BANK'
    bank_account_id?: string
    payee_name: string
    payee_tax_id?: string
    payee_address?: string
    billing_period?: string
    items: PaymentMemoLineItem[]
    has_wht: boolean
    wht_form_type: TaxFormType
    wht_amount: number
    signatories: PaymentMemoSignatories
    include_payment_receipt: boolean
    include_receipt_attach: boolean
}

export interface AutoDocNoInfo {
    department_id: string
    subdepartment_id: string
    doc_prefix: string
    fiscal_year: number
    running_no: number
    full_doc_no: string
}

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

async function resolveCurrentSchool(supabase: any) {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null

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

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function getThaiFiscalYear(dateStr?: string | null): number {
    if (dateStr) {
        const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (m) {
            const y = Number(m[1])
            const mo = Number(m[2])
            return (mo >= 10 ? y + 1 : y) + 543
        }
    }
    const d = new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

async function computeNextDocNo(
    supabase: any,
    schoolId: string,
    subdepartmentId: string,
    docDate?: string
): Promise<{ success: boolean; data?: AutoDocNoInfo; error?: string }> {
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

export async function getNextPaymentMemoDocNo(schoolId: string, subdepartmentId: string, docDate?: string) {
    const supabase = await createClient()
    try {
        return await computeNextDocNo(supabase, schoolId, subdepartmentId, docDate)
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getSchoolPendingDisbursementsAction(schoolId?: string) {
    const supabase = await createClient()
    try {
        let targetSchoolId = schoolId
        if (!targetSchoolId) {
            const school = await resolveCurrentSchool(supabase)
            targetSchoolId = school?.id
        }
        if (!targetSchoolId) return []
        return await getPendingActivityDisbursements(targetSchoolId)
    } catch {
        return []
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

export async function getGeneralPaymentMemoSetup() {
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
            activitiesRes,
            memosRes,
            signatoryContext,
            pendingDisbursements
        ] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('*')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('departments')
                .select('*')
                .eq('school_id', school.id),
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
                .from('activities')
                .select('*')
                .eq('school_id', school.id)
                .order('activity_code', { ascending: true }),
            supabase
                .schema('core')
                .from('finance_approval_memos')
                .select('*')
                .eq('school_id', school.id)
                .eq('memo_type', 'GENERAL_PAYMENT')
                .neq('status', 'CANCELLED')
                .order('memo_date', { ascending: false })
                .order('updated_at', { ascending: false })
                .limit(80),
            getSchoolSignatoryContext(school.id),
            getPendingActivityDisbursements(school.id).catch(() => [])
        ])

        if (memosRes.error) warnings.push(`finance_approval_memos: ${memosRes.error.message}`)
        if (banksRes.error) warnings.push(`bank_accounts: ${banksRes.error.message}`)

        const banks = (banksRes.data || []).filter((b: any) => b.is_active !== false)
        const schoolFundTypes = (fundTypesRes.data || [])
            .filter((sf: any) => sf.is_active !== false)
            .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999))

        const allFundSet = new Set<string>(SCHOOL_FUND_TYPES)
        schoolFundTypes.forEach((sf: any) => {
            if (sf.fund_name?.trim()) allFundSet.add(sf.fund_name.trim())
        })
        const allFundTypes = Array.from(allFundSet)

        const deptMap = new Map<string, any>()
        ;(deptsRes.data || []).forEach((d: any) => {
            if (d.subdepartment_id && !deptMap.has(String(d.subdepartment_id))) {
                deptMap.set(String(d.subdepartment_id), d)
            }
        })
        const uniqueSubDepts = Array.from(deptMap.values())

        const findSubDept = (kws: string[]) =>
            uniqueSubDepts.find((d: any) => {
                const text = `${d.subdepartment_name || ''} ${d.subdepartment_role_name || ''} ${d.department_name || ''} ${d.doc_prefix || ''}`
                return kws.some(k => text.includes(k))
            })

        const defaultSubDept =
            findSubDept(['งานการเงิน', 'การเงิน']) ||
            findSubDept(['งบประมาณ', 'งปม']) ||
            uniqueSubDepts[0] ||
            null
        const defaultSubdepartmentId = defaultSubDept ? String(defaultSubDept.subdepartment_id) : ''

        let autoDocInfo: AutoDocNoInfo | null = null
        if (defaultSubdepartmentId) {
            const docRes = await computeNextDocNo(supabase, school.id, defaultSubdepartmentId)
            if (docRes.success && docRes.data) autoDocInfo = docRes.data
        }

        const settings = settingsRes.data || null

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    educational_service_area: settings?.educational_service_area || '',
                    address: school.address || settings?.address || ''
                },
                departments: uniqueSubDepts,
                defaultSubdepartmentId,
                autoDocInfo,
                bankAccounts: banks,
                schoolFundTypes,
                allFundTypes,
                activities: activitiesRes.data || [],
                pendingDisbursements: pendingDisbursements || [],
                history: memosRes.data || [],
                signatoryContext: signatoryContext as SchoolSignatoryContext,
                warnings
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. บันทึกร่าง / อัปเดตบันทึกข้อความขออนุมัติจ่ายทั่วไป
// ============================================================================

export async function saveGeneralPaymentMemo(payload: GeneralPaymentMemoPayload) {
    const supabase = await createClient()
    try {
        const cleanItems = (payload.items || [])
            .map(i => ({
                ...i,
                description: String(i.description || '').trim(),
                ref_no: String(i.ref_no || '').trim(),
                qty: Number(i.qty) || 0,
                unit: String(i.unit || '').trim(),
                unit_price: round2(i.unit_price),
                amount: round2(i.amount)
            }))
            .filter(i => i.amount > 0)

        if (cleanItems.length === 0) {
            return { success: false, error: 'กรุณาเพิ่มรายการขออนุมัติจ่ายอย่างน้อย 1 รายการ (ยอดเงินมากกว่า 0)' }
        }
        if (!payload.payee_name?.trim()) {
            return { success: false, error: 'กรุณาระบุชื่อผู้รับเงิน / หน่วยงานผู้ให้บริการ' }
        }

        const grossTotal = round2(cleanItems.reduce((s, i) => s + i.amount, 0))
        const whtAmount = payload.has_wht ? Math.min(grossTotal, round2(payload.wht_amount)) : 0
        const fiscalYear = getThaiFiscalYear(payload.memo_date)
        const cleanSubject = payload.subject?.trim() || 'ขออนุมัติเบิกจ่ายเงิน'

        let finalMemoNo = payload.memo_no?.trim() || ''
        let pendingDocLog: AutoDocNoInfo | null = null

        if (!payload.id && payload.origin_subdepartment_id) {
            const nextRes = await computeNextDocNo(
                supabase,
                payload.schoolId,
                payload.origin_subdepartment_id,
                payload.memo_date
            )
            if (nextRes.success && nextRes.data) {
                if (!finalMemoNo) finalMemoNo = nextRes.data.full_doc_no
                pendingDocLog = nextRes.data
            }
        }

        // คงเลขที่ฎีกา / ใบสำคัญเดิมไว้หากเคยออกแล้ว
        let prevAccountingRefs: Record<string, any> = {}
        if (payload.id) {
            const { data: oldRec } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .select('memo_data')
                .eq('id', payload.id)
                .maybeSingle()
            const omd = oldRec?.memo_data || {}
            if (omd.voucher_id) prevAccountingRefs.voucher_id = omd.voucher_id
            if (omd.voucher_no) prevAccountingRefs.voucher_no = omd.voucher_no
            if (omd.voucher_running_no) prevAccountingRefs.voucher_running_no = omd.voucher_running_no
            if (omd.payment_doc_type) prevAccountingRefs.payment_doc_type = omd.payment_doc_type
            if (omd.payment_doc_no) prevAccountingRefs.payment_doc_no = omd.payment_doc_no
            if (omd.payment_doc_running_no) prevAccountingRefs.payment_doc_running_no = omd.payment_doc_running_no
            if (omd.tax_doc_no) prevAccountingRefs.tax_doc_no = omd.tax_doc_no
        }

        const resolvedSourceModule: BudgetSourceModule =
            payload.source_module ||
            (payload.activity_id ? 'ACTIVITY_REQUEST' : 'GENERAL')

        const memoData = {
            ...prevAccountingRefs,
            origin_subdepartment_id: payload.origin_subdepartment_id || '',
            pay_date: payload.pay_date || payload.memo_date,
            category_mode: payload.category_mode,
            expense_category: payload.expense_category || 'ค่าสาธารณูปโภค',
            intro_detail: payload.intro_detail || '',
            activity_id: payload.activity_id || '',
            activity_label: payload.activity_label || '',
            activity_request_id: payload.activity_request_id || '',
            source_module: resolvedSourceModule,
            source_ref_id: payload.source_ref_id || payload.activity_request_id || '',
            fund_type: payload.fund_type || 'เงินอุดหนุนรายหัว',
            pay_channel: payload.pay_channel,
            bank_account_id: payload.pay_channel === 'BANK' ? (payload.bank_account_id || '') : '',
            payee_name: payload.payee_name.trim(),
            payee_tax_id: payload.payee_tax_id?.trim() || '',
            payee_address: payload.payee_address?.trim() || '',
            billing_period: payload.billing_period?.trim() || '',
            items: cleanItems,
            has_wht: Boolean(payload.has_wht && whtAmount > 0),
            wht_form_type: payload.wht_form_type || 'ภ.ง.ด.3',
            wht_amount: whtAmount,
            net_pay_amount: round2(grossTotal - whtAmount),
            signatories: payload.signatories,
            include_payment_receipt: Boolean(payload.include_payment_receipt),
            include_receipt_attach: Boolean(payload.include_receipt_attach)
        }

        if (payload.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .update({
                    fiscal_year: fiscalYear,
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: cleanSubject,
                    total_amount: grossTotal,
                    approver_mode: payload.signatories?.approver_mode || 'DIRECTOR',
                    memo_data: memoData,
                    updated_at: new Date().toISOString()
                })
                .eq('id', payload.id)
                .select('*')
                .single()

            if (error) throw error

            if (data?.status === 'POSTED') {
                const syncRes = await postGeneralPaymentToLedger(data.id)
                if (!syncRes.success) return syncRes
                return {
                    success: true,
                    record: syncRes.record || data,
                    voucherNo: syncRes.voucherNo,
                    paymentDocNo: syncRes.paymentDocNo,
                    taxDocNo: syncRes.taxDocNo
                }
            }

            return { success: true, record: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .insert({
                    school_id: payload.schoolId,
                    fiscal_year: fiscalYear,
                    memo_type: 'GENERAL_PAYMENT',
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: cleanSubject,
                    total_amount: grossTotal,
                    status: 'DRAFT',
                    approver_mode: payload.signatories?.approver_mode || 'DIRECTOR',
                    memo_data: memoData
                })
                .select('*')
                .single()

            if (error) throw error

            if (pendingDocLog && finalMemoNo) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: payload.schoolId,
                    department_id: pendingDocLog.department_id,
                    fiscal_year: pendingDocLog.fiscal_year,
                    doc_prefix: pendingDocLog.doc_prefix,
                    running_no: pendingDocLog.running_no,
                    full_doc_no: finalMemoNo,
                    doc_date: payload.memo_date,
                    subject: cleanSubject
                })
            }

            return { success: true, record: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. ยืนยันอนุมัติจ่าย + ออกเลขที่ฎีกา & ใบสำคัญ + ลงสมุดเงินสด + ตัดยอดกิจกรรม
// ============================================================================

export async function postGeneralPaymentToLedger(memoId: string) {
    const supabase = await createClient()
    try {
        const { data: memo, error: memoErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .select('*')
            .eq('id', memoId)
            .single()

        if (memoErr || !memo) return { success: false, error: 'ไม่พบบันทึกขออนุมัติจ่าย' }

        const md = memo.memo_data || {}
        const items: PaymentMemoLineItem[] = Array.isArray(md.items) ? md.items : []
        if (items.length === 0) return { success: false, error: 'ไม่มีรายการขออนุมัติจ่าย' }

        const payDate: string = md.pay_date || memo.memo_date
        const payFiscalYear = getThaiFiscalYear(payDate)
        const grossTotal = round2(items.reduce((s, i) => s + Number(i.amount || 0), 0))
        const hasWht = Boolean(md.has_wht && round2(md.wht_amount) > 0)
        const whtAmount = hasWht ? Math.min(grossTotal, round2(md.wht_amount)) : 0
        const oldLinkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []

        if (oldLinkedIds.length > 0) {
            const { data: remittedTax } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('tax_doc_no, status')
                .in('ref_transaction_id', oldLinkedIds)
                .eq('status', 'REMITTED')
                .limit(1)
                .maybeSingle()

            if (remittedTax) {
                return {
                    success: false,
                    error: `ไม่สามารถแก้ไขการลงบัญชีได้ เนื่องจากภาษีหัก ณ ที่จ่าย (${remittedTax.tax_doc_no}) ถูกนำส่งสรรพากรไปแล้ว`
                }
            }
        }

        let earliestAffectedDate: string = payDate

        if (oldLinkedIds.length > 0) {
            const { data: oldTxs } = await supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date')
                .in('id', oldLinkedIds)

            ;(oldTxs || []).forEach((t: any) => {
                if (t.trans_date && t.trans_date < earliestAffectedDate) earliestAffectedDate = t.trans_date
            })

            const { error: delErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .in('id', oldLinkedIds)
            if (delErr) throw delErr
        }

        const payChannel: 'CASH' | 'BANK' = md.pay_channel === 'CASH' ? 'CASH' : 'BANK'
        const bankAccountId: string | null = payChannel === 'BANK' && md.bank_account_id ? md.bank_account_id : null
        const fundType: string = String(md.fund_type || 'เงินอุดหนุนรายหัว').trim()
        const payeeName: string = String(md.payee_name || 'ไม่ระบุผู้รับเงิน').trim()
        const expenseCategory: string = String(md.expense_category || 'ค่าสาธารณูปโภค').trim()
        const itemSummary = items.map(i => i.description).filter(Boolean).slice(0, 3).join(', ')
        const purposeText = `${memo.subject || expenseCategory}${itemSummary ? `: ${itemSummary}` : ''}`
        const docType: 'บค' | 'บจ' = md.include_payment_receipt ? 'บค' : 'บจ'

        const linkedActivityId: string | null = md.activity_id ? String(md.activity_id).trim() : null
        const linkedRequestId: string | null = md.activity_request_id ? String(md.activity_request_id).trim() : null
        const linkedSourceModule: BudgetSourceModule =
            md.source_module || (linkedActivityId ? 'ACTIVITY_REQUEST' : 'GENERAL')
        const linkedSourceRefId: string | null = md.source_ref_id ? String(md.source_ref_id).trim() : linkedRequestId

        // 1) ออกหรืออัปเดตเลขที่ฎีกา (core.payment_vouchers) และเลขที่ใบสำคัญ (core.cash_book_entries)
        let voucherId: string | null = md.voucher_id || null
        let voucherNo: string = md.voucher_no || ''
        let voucherRunningNo: number = Number(md.voucher_running_no || 0)
        let paymentDocNo: string = md.payment_doc_no || ''
        let paymentDocRunningNo: number | null = md.payment_doc_running_no ? Number(md.payment_doc_running_no) : null

        const needNewVoucher = !voucherId || !voucherNo
        const needNewPaymentDoc = !paymentDocNo || md.payment_doc_type !== docType

        if (needNewPaymentDoc) {
            const docInfo = await generateAccountingDocNo({
                schoolId: memo.school_id,
                docType,
                entryDate: payDate
            })
            paymentDocNo = docInfo.docNo
            paymentDocRunningNo = docInfo.docRunningNo
        }

        if (needNewVoucher) {
            const { data: lastVoucher } = await supabase
                .schema('core')
                .from('payment_vouchers')
                .select('voucher_running_no')
                .eq('school_id', memo.school_id)
                .eq('fiscal_year', payFiscalYear)
                .order('voucher_running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            voucherRunningNo = (lastVoucher?.voucher_running_no || 0) + 1
            voucherNo = `${voucherRunningNo}/${payFiscalYear}`

            const { data: newVoucher, error: vErr } = await supabase
                .schema('core')
                .from('payment_vouchers')
                .insert({
                    school_id: memo.school_id,
                    fiscal_year: payFiscalYear,
                    voucher_running_no: voucherRunningNo,
                    voucher_no: voucherNo,
                    voucher_date: payDate,
                    source_type: linkedSourceModule === 'GENERAL' ? 'OTHER' : linkedSourceModule,
                    fund_type: fundType,
                    expense_category: expenseCategory,
                    payee_name: payeeName,
                    description: purposeText,
                    amount: grossTotal,
                    payment_doc_no: paymentDocNo,
                    activity_id: linkedActivityId,
                    activity_request_id: linkedRequestId,
                    source_module: linkedSourceModule,
                    source_ref_id: linkedSourceRefId,
                    status: 'PAID'
                })
                .select('id')
                .single()

            if (vErr) throw vErr
            voucherId = newVoucher.id
        } else {
            const { error: vUpdErr } = await supabase
                .schema('core')
                .from('payment_vouchers')
                .update({
                    voucher_date: payDate,
                    fund_type: fundType,
                    expense_category: expenseCategory,
                    payee_name: payeeName,
                    description: purposeText,
                    amount: grossTotal,
                    payment_doc_no: paymentDocNo,
                    activity_id: linkedActivityId,
                    activity_request_id: linkedRequestId,
                    source_module: linkedSourceModule,
                    source_ref_id: linkedSourceRefId,
                    status: 'PAID'
                })
                .eq('id', voucherId)

            if (vUpdErr) throw vUpdErr

            // ล้างรายการสมุดเงินสดเดิมของฎีกานี้เพื่ออัปเดตใหม่ให้ตรงกัน
            await supabase
                .schema('core')
                .from('cash_book_entries')
                .delete()
                .eq('ref_voucher_id', voucherId)
        }

        // บันทึกลงสมุดเงินสด/ธนาคาร (core.cash_book_entries)
        const { error: cbErr } = await supabase
            .schema('core')
            .from('cash_book_entries')
            .insert({
                school_id: memo.school_id,
                fiscal_year: payFiscalYear,
                entry_date: payDate,
                doc_type: docType,
                doc_running_no: paymentDocRunningNo,
                doc_no: paymentDocNo,
                voucher_no: voucherNo,
                fund_type: fundType,
                expense_category: expenseCategory,
                counterparty_name: payeeName,
                description: purposeText,
                cash_out: payChannel === 'CASH' ? grossTotal : 0,
                bank_out: payChannel === 'BANK' ? grossTotal : 0,
                loan_out: 0,
                ref_voucher_id: voucherId
            })
        if (cbErr) throw cbErr

        // 2) ลงรายการจ่ายในสมุดบัญชีรับ-จ่าย (core.financial_transactions) โดยอ้างอิงเลขฎีกา
        const { data: payTx, error: payErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert({
                school_id: memo.school_id,
                fiscal_year: payFiscalYear,
                trans_date: payDate,
                doc_no: voucherNo,
                trans_category: 'EXPENSE',
                trans_type: payChannel === 'BANK' ? 'จ่ายจากบัญชีธนาคาร' : 'จ่ายเงินสด',
                sub_item: expenseCategory,
                purpose: purposeText,
                fund_type: fundType,
                bank_account_id: bankAccountId,
                amount: grossTotal,
                evidence_type: docType === 'บค' ? 'ใบสำคัญรับเงิน' : 'ใบเสร็จรับเงิน/ใบแจ้งหนี้',
                related_person: payeeName
            })
            .select('id')
            .single()

        if (payErr) throw payErr

        const newLinkedIds: string[] = [payTx.id]
        let taxDocNo: string | null = null

        // 3) หากมีการหักภาษี ณ ที่จ่าย -> ลงรับเงินภาษีในสมุดบัญชี + ลงทะเบียน core.withholding_tax_registry อัตโนมัติ
        if (hasWht && whtAmount > 0) {
            const { data: lastTax } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', memo.school_id)
                .eq('fiscal_year', payFiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextTaxRunning = (lastTax?.running_no || 0) + 1
            taxDocNo = `ภ ${nextTaxRunning}/${payFiscalYear}`

            const { data: taxTx, error: taxTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .insert({
                    school_id: memo.school_id,
                    fiscal_year: payFiscalYear,
                    trans_date: payDate,
                    doc_no: taxDocNo,
                    trans_category: 'INCOME',
                    trans_type: 'รับเงินภาษีหัก ณ ที่จ่าย',
                    sub_item: 'รับเงินภาษีหัก ณ ที่จ่าย',
                    purpose: `รับเงินภาษีหัก ณ ที่จ่าย ${payeeName} (${purposeText})`,
                    fund_type: 'เงินภาษีหัก ณ ที่จ่าย',
                    bank_account_id: null,
                    amount: whtAmount,
                    evidence_type: 'หนังสือรับรองการหักภาษี ณ ที่จ่าย',
                    related_person: payeeName
                })
                .select('id')
                .single()

            if (taxTxErr) throw taxTxErr
            newLinkedIds.push(taxTx.id)

            const { error: whtErr } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .insert({
                    school_id: memo.school_id,
                    fiscal_year: payFiscalYear,
                    running_no: nextTaxRunning,
                    tax_date: payDate,
                    tax_doc_no: taxDocNo,
                    voucher_no: voucherNo,
                    form_type: md.wht_form_type || 'ภ.ง.ด.3',
                    payee_name: payeeName,
                    payee_tax_id: md.payee_tax_id || null,
                    payee_address: md.payee_address || null,
                    detail: itemSummary || memo.subject || expenseCategory,
                    source_fund_type: fundType,
                    base_amount: grossTotal,
                    amount: whtAmount,
                    status: 'PENDING',
                    ref_transaction_id: taxTx.id,
                    source_payment_tx_id: payTx.id
                })

            if (whtErr) throw whtErr
        }

        const updatedMemoData = {
            ...md,
            voucher_id: voucherId,
            voucher_no: voucherNo,
            voucher_running_no: voucherRunningNo,
            payment_doc_type: docType,
            payment_doc_no: paymentDocNo,
            payment_doc_running_no: paymentDocRunningNo,
            tax_doc_no: taxDocNo
        }

        const { data: updatedMemo, error: updErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .update({
                status: 'POSTED',
                total_amount: grossTotal,
                linked_tx_ids: newLinkedIds,
                memo_data: updatedMemoData,
                posted_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', memoId)
            .select('*')
            .single()

        if (updErr) throw updErr

        // 4) คำนวณรายงานเงินคงเหลือประจำวันใหม่
        await cascadeRecalculateReports(supabase, memo.school_id, earliestAffectedDate)

        // 5) ตัดยอดงบประมาณของกิจกรรมในแผนปฏิบัติการอัตโนมัติ (รองรับทั้งงานพัสดุและงานไปราชการ)
        if ((linkedActivityId || linkedRequestId) && voucherId) {
            await syncActivityBudgetAfterPayment({
                schoolId: memo.school_id,
                voucherId,
                voucherNo,
                activityId: linkedActivityId,
                activityRequestId: linkedRequestId,
                sourceModule: linkedSourceModule,
                sourceRefId: linkedSourceRefId,
                paidAmount: grossTotal
            })
        }

        return {
            success: true,
            record: updatedMemo,
            voucherNo,
            paymentDocNo,
            taxDocNo,
            linkedCount: newLinkedIds.length
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ลบบันทึกขออนุมัติจ่ายทั่วไป (พร้อมล้างฎีกา/ใบสำคัญ/บัญชี และคืนยอดกิจกรรม)
// ============================================================================

export async function deleteGeneralPaymentMemo(memoId: string) {
    const supabase = await createClient()
    try {
        const { data: memo, error: fetchErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .select('id, school_id, memo_date, memo_data, linked_tx_ids')
            .eq('id', memoId)
            .single()

        if (fetchErr || !memo) return { success: false, error: 'ไม่พบข้อมูลบันทึกที่ต้องการลบ' }

        const linkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []
        const affectDate = memo.memo_data?.pay_date || memo.memo_date
        const voucherId: string | null = memo.memo_data?.voucher_id || null
        const linkedActivityId: string | null = memo.memo_data?.activity_id || null
        const linkedRequestId: string | null = memo.memo_data?.activity_request_id || null

        if (linkedIds.length > 0) {
            const { data: remittedTax } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('tax_doc_no')
                .in('ref_transaction_id', linkedIds)
                .eq('status', 'REMITTED')
                .limit(1)
                .maybeSingle()

            if (remittedTax) {
                return {
                    success: false,
                    error: `ไม่สามารถลบได้ เนื่องจากใบหักภาษี ${remittedTax.tax_doc_no} ถูกนำส่งสรรพากรแล้ว`
                }
            }

            const { error: delTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .in('id', linkedIds)
            if (delTxErr) throw delTxErr
        }

        if (voucherId) {
            await supabase.schema('core').from('cash_book_entries').delete().eq('ref_voucher_id', voucherId)
            await supabase.schema('core').from('payment_vouchers').delete().eq('id', voucherId)
        }

        // คืนสถานะคำขอต้นเรื่องกลับเป็น APPROVED (ยังไม่จ่าย)
        if (linkedRequestId) {
            await supabase
                .schema('core')
                .from('activity_requests')
                .update({
                    status: 'APPROVED',
                    paid_amount: 0,
                    paid_at: null,
                    voucher_no: null
                })
                .eq('id', linkedRequestId)
                .eq('school_id', memo.school_id)
        }

        // คำนวณยอด used_budget ของกิจกรรมใหม่หลังลบฎีกาออก
        if (linkedActivityId) {
            const { data: remainingVouchers } = await supabase
                .schema('core')
                .from('payment_vouchers')
                .select('amount, total_amount, status')
                .eq('school_id', memo.school_id)
                .eq('activity_id', linkedActivityId)

            const recalculatedUsed = (remainingVouchers || [])
                .filter((v: any) => ['APPROVED', 'PAID', 'POSTED'].includes(String(v.status || '').toUpperCase()))
                .reduce((sum: number, v: any) => sum + (Number(v.total_amount ?? v.amount) || 0), 0)

            await supabase
                .schema('core')
                .from('activities')
                .update({
                    used_budget: recalculatedUsed,
                    updated_at: new Date().toISOString()
                })
                .eq('id', linkedActivityId)
                .eq('school_id', memo.school_id)

            revalidatePath('/smartschool/planning')
            revalidatePath('/smartschool/planning/tracking')
        }

        const { error: delMemoErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .delete()
            .eq('id', memoId)
        if (delMemoErr) throw delMemoErr

        if (linkedIds.length > 0) {
            await cascadeRecalculateReports(supabase, memo.school_id, affectDate)
        }

        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}