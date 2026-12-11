'use server'

import { createClient } from '@/utils/supabase/server'
import { getSchoolSignatoryContext, type SchoolSignatoryContext } from '../signatoryActions'
import { generateDailyReportForDate } from '../daily-report/actions'
import { generateAccountingDocNo } from '../doc-actions'
import { SCHOOL_FUND_TYPES } from '../transactions/masterData'

// ============================================================================
// Types
// ============================================================================

export type TaxFormType = 'ภ.ง.ด.1' | 'ภ.ง.ด.3' | 'ภ.ง.ด.53'

export interface InspectorItem {
    emp_code: string
    fullName: string
    position: string
    roleLabel: string
}

export interface ContractSignatories {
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

export interface ServiceContractInput {
    id?: string
    schoolId: string
    contract_no: string
    contract_date: string
    start_date: string
    end_date: string
    total_months: number
    monthly_rate: number
    contractor_name: string
    contractor_id_card?: string
    contractor_address?: string
    contractor_phone?: string
    position_role: string
    job_scope?: string
    report_no?: string
    report_date?: string
    order_no?: string
    order_date?: string
    inspector_type: 'SINGLE' | 'COMMITTEE'
    inspectors: InspectorItem[]
    officer_emp_code?: string
    head_officer_emp_code?: string
    activity_id?: string
    fund_type: string
    expense_category: string
    pay_channel: 'CASH' | 'BANK'
    bank_account_id?: string
    has_wht: boolean
    wht_form_type: TaxFormType
    default_wht_amount: number
    security_deposit?: number
    status?: 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
}

export interface ServiceInstallmentInput {
    id?: string
    contract_id: string
    schoolId: string
    origin_subdepartment_id?: string
    installment_no: number
    period_month: number
    period_year_be: number
    period_label: string
    work_days_note: string
    delivery_date: string
    inspection_date: string
    inspection_no: string
    memo_no: string
    memo_date: string
    pay_date: string
    gross_amount: number
    deduction_amount: number
    has_wht: boolean
    wht_form_type: TaxFormType
    wht_amount: number
    pay_channel: 'CASH' | 'BANK'
    bank_account_id?: string
    include_payment_receipt: boolean
    signatories: ContractSignatories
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
// Helpers
// ============================================================================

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

export async function getNextServiceContractDocNo(schoolId: string, subdepartmentId: string, docDate?: string) {
    const supabase = await createClient()
    try {
        return await computeNextDocNo(supabase, schoolId, subdepartmentId, docDate)
    } catch (error: any) {
        return { success: false, error: error.message }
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
// 1. โหลดข้อมูลตั้งต้นทั้งหมดของโมดูลจ้างเหมาบริการรายปี
// ============================================================================

export async function getServiceContractsSetup() {
    const supabase = await createClient()
    const warnings: string[] = []
    try {
        const { data: schools, error: schErr } = await supabase
            .schema('core')
            .from('schools')
            .select('*')
            .limit(1)
        if (schErr) throw schErr

        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const [
            settingsRes,
            deptsRes,
            employeesRes,
            banksRes,
            fundTypesRes,
            activitiesRes,
            contractsRes,
            installmentsRes,
            signatoryContext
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
                .from('employees')
                .select('*')
                .eq('school_id', school.id)
                .order('first_name', { ascending: true }),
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
                .from('service_contracts')
                .select('*')
                .eq('school_id', school.id)
                .order('contract_date', { ascending: false })
                .order('created_at', { ascending: false }),
            supabase
                .schema('core')
                .from('service_contract_installments')
                .select('*')
                .eq('school_id', school.id)
                .order('installment_no', { ascending: true }),
            getSchoolSignatoryContext(school.id)
        ])

        if (contractsRes.error) warnings.push(`service_contracts: ${contractsRes.error.message}`)
        if (installmentsRes.error) warnings.push(`service_contract_installments: ${installmentsRes.error.message}`)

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
            findSubDept(['งานพัสดุ', 'พัสดุ']) ||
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
                employees: employeesRes.data || [],
                bankAccounts: banks,
                allFundTypes,
                activities: activitiesRes.data || [],
                contracts: contractsRes.data || [],
                installments: installmentsRes.data || [],
                signatoryContext: signatoryContext as SchoolSignatoryContext,
                warnings
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. สร้าง / แก้ไข / ลบ สัญญาจ้างเหมาบริการรายปี
// ============================================================================

export async function saveServiceContract(input: ServiceContractInput) {
    const supabase = await createClient()
    try {
        if (!input.contractor_name?.trim()) return { success: false, error: 'กรุณาระบุชื่อ-สกุล ผู้รับจ้าง' }
        if (!input.contract_no?.trim()) return { success: false, error: 'กรุณาระบุเลขที่สัญญาจ้าง' }
        if (Number(input.monthly_rate) <= 0) return { success: false, error: 'อัตราค่าจ้างรายเดือนต้องมากกว่า 0' }

        const totalMonths = Math.max(1, Math.round(Number(input.total_months) || 12))
        const monthlyRate = round2(input.monthly_rate)
        const totalValue = round2(totalMonths * monthlyRate)
        const fiscalYear = getThaiFiscalYear(input.start_date || input.contract_date)

        const payload = {
            school_id: input.schoolId,
            fiscal_year: fiscalYear,
            contract_no: input.contract_no.trim(),
            contract_date: input.contract_date,
            start_date: input.start_date,
            end_date: input.end_date,
            total_months: totalMonths,
            monthly_rate: monthlyRate,
            total_contract_value: totalValue,
            contractor_name: input.contractor_name.trim(),
            contractor_id_card: input.contractor_id_card?.trim() || null,
            contractor_address: input.contractor_address?.trim() || null,
            contractor_phone: input.contractor_phone?.trim() || null,
            position_role: input.position_role?.trim() || 'ครูอัตราจ้าง',
            job_scope: input.job_scope?.trim() || null,
            report_no: input.report_no?.trim() || null,
            report_date: input.report_date || null,
            order_no: input.order_no?.trim() || null,
            order_date: input.order_date || null,
            inspector_type: input.inspector_type || 'SINGLE',
            inspectors: input.inspectors || [],
            officer_emp_code: input.officer_emp_code || null,
            head_officer_emp_code: input.head_officer_emp_code || null,
            activity_id: input.activity_id || null,
            fund_type: input.fund_type || 'เงินอุดหนุนรายหัว',
            expense_category: input.expense_category || 'ค่าตอบแทน',
            pay_channel: input.pay_channel === 'CASH' ? 'CASH' : 'BANK',
            bank_account_id: input.pay_channel === 'BANK' ? (input.bank_account_id || null) : null,
            has_wht: Boolean(input.has_wht),
            wht_form_type: input.wht_form_type || 'ภ.ง.ด.1',
            default_wht_amount: input.has_wht ? round2(input.default_wht_amount) : 0,
            security_deposit: round2(input.security_deposit || 0),
            status: input.status || 'ACTIVE',
            updated_at: new Date().toISOString()
        }

        if (input.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('service_contracts')
                .update(payload)
                .eq('id', input.id)
                .select('*')
                .single()
            if (error) throw error
            return { success: true, contract: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('service_contracts')
                .insert(payload)
                .select('*')
                .single()
            if (error) throw error
            return { success: true, contract: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteServiceContract(contractId: string) {
    const supabase = await createClient()
    try {
        const { data: postedInst } = await supabase
            .schema('core')
            .from('service_contract_installments')
            .select('installment_no, period_label')
            .eq('contract_id', contractId)
            .eq('status', 'POSTED')
            .limit(1)
            .maybeSingle()

        if (postedInst) {
            return {
                success: false,
                error: `ไม่สามารถลบสัญญาได้ เนื่องจากงวดที่ ${postedInst.installment_no} (${postedInst.period_label}) ลงบัญชีจ่ายไปแล้ว กรุณาลบงวดที่ลงบัญชีออกก่อน`
            }
        }

        const { error } = await supabase
            .schema('core')
            .from('service_contracts')
            .delete()
            .eq('id', contractId)
        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. บันทึกร่างงวดเบิกจ่ายรายเดือน (ส่งมอบงาน + ตรวจรับ + บันทึกขออนุมัติจ่าย)
// ============================================================================

export async function saveServiceInstallment(input: ServiceInstallmentInput) {
    const supabase = await createClient()
    try {
        const gross = round2(input.gross_amount)
        const deduction = round2(input.deduction_amount)
        const netBeforeTax = Math.max(0, round2(gross - deduction))
        if (netBeforeTax <= 0) {
            return { success: false, error: 'ยอดเงินขอเบิกหลังหักค่าปรับต้องมากกว่า 0' }
        }

        const whtAmount = input.has_wht ? Math.min(netBeforeTax, round2(input.wht_amount)) : 0
        const netPayAmount = round2(netBeforeTax - whtAmount)
        const fiscalYear = getThaiFiscalYear(input.memo_date || input.pay_date)

        let finalMemoNo = input.memo_no?.trim() || ''
        let pendingDocLog: AutoDocNoInfo | null = null

        if (!input.id && input.origin_subdepartment_id) {
            const nextRes = await computeNextDocNo(supabase, input.schoolId, input.origin_subdepartment_id, input.memo_date)
            if (nextRes.success && nextRes.data) {
                if (!finalMemoNo) finalMemoNo = nextRes.data.full_doc_no
                pendingDocLog = nextRes.data
            }
        }

        let finalInspNo = input.inspection_no?.trim() || ''
        if (!input.id && !finalInspNo) {
            const { count } = await supabase
                .schema('core')
                .from('service_contract_installments')
                .select('id', { count: 'exact', head: true })
                .eq('school_id', input.schoolId)
                .eq('fiscal_year', fiscalYear)
            finalInspNo = `ร ${String((count || 0) + 1).padStart(3, '0')}/${fiscalYear}`
        }

        const meta = {
            origin_subdepartment_id: input.origin_subdepartment_id || '',
            pay_channel: input.pay_channel,
            bank_account_id: input.pay_channel === 'BANK' ? (input.bank_account_id || '') : '',
            include_payment_receipt: Boolean(input.include_payment_receipt),
            signatories: input.signatories
        }

        const rowPayload = {
            contract_id: input.contract_id,
            school_id: input.schoolId,
            fiscal_year: fiscalYear,
            installment_no: Math.max(1, Math.round(Number(input.installment_no) || 1)),
            period_month: Math.min(12, Math.max(1, Math.round(Number(input.period_month) || 1))),
            period_year_be: Math.round(Number(input.period_year_be) || fiscalYear),
            period_label: input.period_label.trim(),
            work_days_note: input.work_days_note?.trim() || '',
            delivery_date: input.delivery_date,
            inspection_date: input.inspection_date,
            inspection_no: finalInspNo,
            memo_no: finalMemoNo || null,
            memo_date: input.memo_date,
            pay_date: input.pay_date,
            gross_amount: gross,
            deduction_amount: deduction,
            net_before_tax: netBeforeTax,
            has_wht: Boolean(input.has_wht && whtAmount > 0),
            wht_form_type: input.wht_form_type || 'ภ.ง.ด.1',
            wht_amount: whtAmount,
            net_pay_amount: netPayAmount,
            installment_meta: meta,
            updated_at: new Date().toISOString()
        }

        if (input.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('service_contract_installments')
                .update(rowPayload)
                .eq('id', input.id)
                .select('*')
                .single()
            if (error) throw error

            if (data?.status === 'POSTED') {
                const syncRes = await postServiceInstallmentToLedger(data.id)
                if (!syncRes.success) return syncRes
                return {
                    success: true,
                    installment: syncRes.installment || data,
                    voucherNo: syncRes.voucherNo,
                    paymentDocNo: syncRes.paymentDocNo,
                    taxDocNo: syncRes.taxDocNo
                }
            }

            return { success: true, installment: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('service_contract_installments')
                .insert({ ...rowPayload, status: 'DRAFT' })
                .select('*')
                .single()
            if (error) {
                if (error.code === '23505') {
                    return { success: false, error: `งวดที่ ${rowPayload.installment_no} ของสัญญานี้ถูกสร้างไว้แล้ว` }
                }
                throw error
            }

            if (pendingDocLog && finalMemoNo) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: input.schoolId,
                    department_id: pendingDocLog.department_id,
                    fiscal_year: pendingDocLog.fiscal_year,
                    doc_prefix: pendingDocLog.doc_prefix,
                    running_no: pendingDocLog.running_no,
                    full_doc_no: finalMemoNo,
                    doc_date: input.memo_date,
                    subject: `ขออนุมัติจ่ายค่าจ้างเหมาบริการ งวดที่ ${rowPayload.installment_no} (${rowPayload.period_label})`
                })
            }

            return { success: true, installment: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ยืนยันอนุมัติจ่ายรายเดือน -> ออกเลขฎีกา & ใบสำคัญ -> ลงบัญชี + หักภาษี + รายงานประจำวัน
// ============================================================================

export async function postServiceInstallmentToLedger(installmentId: string) {
    const supabase = await createClient()
    try {
        const { data: inst, error: instErr } = await supabase
            .schema('core')
            .from('service_contract_installments')
            .select('*')
            .eq('id', installmentId)
            .single()
        if (instErr || !inst) return { success: false, error: 'ไม่พบข้อมูลงวดที่ต้องการลงบัญชี' }

        const { data: contract, error: cErr } = await supabase
            .schema('core')
            .from('service_contracts')
            .select('*')
            .eq('id', inst.contract_id)
            .single()
        if (cErr || !contract) return { success: false, error: 'ไม่พบข้อมูลสัญญาจ้าง' }

        const oldLinkedIds: string[] = Array.isArray(inst.linked_tx_ids) ? inst.linked_tx_ids : []
        if (oldLinkedIds.length > 0) {
            const { data: remittedTax } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('tax_doc_no')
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

        const payDate: string = inst.pay_date || inst.memo_date
        const payFiscalYear = getThaiFiscalYear(payDate)
        const netBeforeTax = round2(inst.net_before_tax)
        const hasWht = Boolean(inst.has_wht && round2(inst.wht_amount) > 0)
        const whtAmount = hasWht ? Math.min(netBeforeTax, round2(inst.wht_amount)) : 0
        const meta = inst.installment_meta || {}
        const payChannel: 'CASH' | 'BANK' = (meta.pay_channel || contract.pay_channel) === 'CASH' ? 'CASH' : 'BANK'
        const bankAccountId: string | null = payChannel === 'BANK' ? (meta.bank_account_id || contract.bank_account_id || null) : null
        const docType: 'บค' | 'บจ' = meta.include_payment_receipt ? 'บค' : 'บจ'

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

        const purposeText = `ค่าจ้างเหมาบริการ (${contract.position_role}) งวดที่ ${inst.installment_no}/${contract.total_months} ประจำเดือน${inst.period_label} สัญญาเลขที่ ${contract.contract_no}`

        // 1) ออกหรืออัปเดตเลขที่ฎีกา + เลขที่ใบสำคัญ (บค / บจ)
        let voucherId: string | null = inst.voucher_id || null
        let voucherNo: string = inst.voucher_no || ''
        let voucherRunningNo: number = Number(inst.voucher_running_no || 0)
        let paymentDocNo: string = inst.payment_doc_no || ''
        let paymentDocRunningNo: number | null = inst.payment_doc_running_no ? Number(inst.payment_doc_running_no) : null

        const needNewPaymentDoc = !paymentDocNo || inst.payment_doc_type !== docType
        if (needNewPaymentDoc) {
            const docInfo = await generateAccountingDocNo({
                schoolId: inst.school_id,
                docType,
                entryDate: payDate
            })
            paymentDocNo = docInfo.docNo
            paymentDocRunningNo = docInfo.docRunningNo
        }

        if (!voucherId || !voucherNo) {
            const { data: lastVoucher } = await supabase
                .schema('core')
                .from('payment_vouchers')
                .select('voucher_running_no')
                .eq('school_id', inst.school_id)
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
                    school_id: inst.school_id,
                    fiscal_year: payFiscalYear,
                    voucher_running_no: voucherRunningNo,
                    voucher_no: voucherNo,
                    voucher_date: payDate,
                    source_type: 'OTHER',
                    fund_type: contract.fund_type,
                    expense_category: contract.expense_category || 'ค่าตอบแทน',
                    payee_name: contract.contractor_name,
                    description: purposeText,
                    amount: netBeforeTax,
                    payment_doc_no: paymentDocNo,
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
                    fund_type: contract.fund_type,
                    expense_category: contract.expense_category || 'ค่าตอบแทน',
                    payee_name: contract.contractor_name,
                    description: purposeText,
                    amount: netBeforeTax,
                    payment_doc_no: paymentDocNo,
                    status: 'PAID'
                })
                .eq('id', voucherId)
            if (vUpdErr) throw vUpdErr

            await supabase.schema('core').from('cash_book_entries').delete().eq('ref_voucher_id', voucherId)
        }

        // 2) ลงสมุดเงินสด/ธนาคาร (core.cash_book_entries)
        const { error: cbErr } = await supabase
            .schema('core')
            .from('cash_book_entries')
            .insert({
                school_id: inst.school_id,
                fiscal_year: payFiscalYear,
                entry_date: payDate,
                doc_type: docType,
                doc_running_no: paymentDocRunningNo,
                doc_no: paymentDocNo,
                voucher_no: voucherNo,
                fund_type: contract.fund_type,
                expense_category: contract.expense_category || 'ค่าตอบแทน',
                counterparty_name: contract.contractor_name,
                description: purposeText,
                cash_out: payChannel === 'CASH' ? netBeforeTax : 0,
                bank_out: payChannel === 'BANK' ? netBeforeTax : 0,
                loan_out: 0,
                ref_voucher_id: voucherId
            })
        if (cbErr) throw cbErr

        // 3) ลงสมุดบัญชีรับ-จ่าย (core.financial_transactions)
        const { data: payTx, error: payErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert({
                school_id: inst.school_id,
                fiscal_year: payFiscalYear,
                trans_date: payDate,
                doc_no: voucherNo,
                trans_category: 'EXPENSE',
                trans_type: payChannel === 'BANK' ? 'จ่ายจากบัญชีธนาคาร' : 'จ่ายเงินสด',
                sub_item: contract.expense_category || 'ค่าตอบแทน',
                purpose: purposeText,
                fund_type: contract.fund_type,
                bank_account_id: bankAccountId,
                amount: netBeforeTax,
                evidence_type: docType === 'บค' ? 'ใบสำคัญรับเงิน' : 'ใบเสร็จรับเงิน/ใบสำคัญจ่าย',
                related_person: contract.contractor_name
            })
            .select('id')
            .single()
        if (payErr) throw payErr

        const newLinkedIds: string[] = [payTx.id]
        let taxDocNo: string | null = null

        // 4) หากหักภาษี ณ ที่จ่าย -> ลงรับภาษี + ทะเบียนหักภาษี 11 คอลัมน์อัตโนมัติ
        if (hasWht && whtAmount > 0) {
            const { data: lastTax } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', inst.school_id)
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
                    school_id: inst.school_id,
                    fiscal_year: payFiscalYear,
                    trans_date: payDate,
                    doc_no: taxDocNo,
                    trans_category: 'INCOME',
                    trans_type: 'รับเงินภาษีหัก ณ ที่จ่าย',
                    sub_item: 'รับเงินภาษีหัก ณ ที่จ่าย',
                    purpose: `รับเงินภาษีหัก ณ ที่จ่าย ${contract.contractor_name} (${purposeText})`,
                    fund_type: 'เงินภาษีหัก ณ ที่จ่าย',
                    bank_account_id: null,
                    amount: whtAmount,
                    evidence_type: 'หนังสือรับรองการหักภาษี ณ ที่จ่าย',
                    related_person: contract.contractor_name
                })
                .select('id')
                .single()
            if (taxTxErr) throw taxTxErr
            newLinkedIds.push(taxTx.id)

            const { error: whtErr } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .insert({
                    school_id: inst.school_id,
                    fiscal_year: payFiscalYear,
                    running_no: nextTaxRunning,
                    tax_date: payDate,
                    tax_doc_no: taxDocNo,
                    voucher_no: voucherNo,
                    form_type: inst.wht_form_type || contract.wht_form_type || 'ภ.ง.ด.1',
                    payee_name: contract.contractor_name,
                    payee_tax_id: contract.contractor_id_card || null,
                    payee_address: contract.contractor_address || null,
                    detail: purposeText,
                    source_fund_type: contract.fund_type,
                    base_amount: netBeforeTax,
                    amount: whtAmount,
                    status: 'PENDING',
                    ref_transaction_id: taxTx.id,
                    source_payment_tx_id: payTx.id
                })
            if (whtErr) throw whtErr
        }

        // 5) อัปเดตงวดเป็น POSTED
        const { data: updatedInst, error: updErr } = await supabase
            .schema('core')
            .from('service_contract_installments')
            .update({
                status: 'POSTED',
                voucher_id: voucherId,
                voucher_no: voucherNo,
                voucher_running_no: voucherRunningNo,
                payment_doc_type: docType,
                payment_doc_no: paymentDocNo,
                payment_doc_running_no: paymentDocRunningNo,
                tax_doc_no: taxDocNo,
                linked_tx_ids: newLinkedIds,
                posted_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', installmentId)
            .select('*')
            .single()
        if (updErr) throw updErr

        await cascadeRecalculateReports(supabase, inst.school_id, earliestAffectedDate)

        return {
            success: true,
            installment: updatedInst,
            voucherNo,
            paymentDocNo,
            taxDocNo
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteServiceInstallment(installmentId: string) {
    const supabase = await createClient()
    try {
        const { data: inst, error: fetchErr } = await supabase
            .schema('core')
            .from('service_contract_installments')
            .select('*')
            .eq('id', installmentId)
            .single()
        if (fetchErr || !inst) return { success: false, error: 'ไม่พบข้อมูลงวดที่ต้องการลบ' }

        const linkedIds: string[] = Array.isArray(inst.linked_tx_ids) ? inst.linked_tx_ids : []
        const affectDate = inst.pay_date || inst.memo_date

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
                    error: `ไม่สามารถลบงวดนี้ได้ เนื่องจากใบหักภาษี ${remittedTax.tax_doc_no} ถูกนำส่งสรรพากรไปแล้ว`
                }
            }

            const { error: delTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .in('id', linkedIds)
            if (delTxErr) throw delTxErr
        }

        if (inst.voucher_id) {
            await supabase.schema('core').from('cash_book_entries').delete().eq('ref_voucher_id', inst.voucher_id)
            await supabase.schema('core').from('payment_vouchers').delete().eq('id', inst.voucher_id)
        }

        const { error: delErr } = await supabase
            .schema('core')
            .from('service_contract_installments')
            .delete()
            .eq('id', installmentId)
        if (delErr) throw delErr

        if (linkedIds.length > 0) {
            await cascadeRecalculateReports(supabase, inst.school_id, affectDate)
        }

        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}