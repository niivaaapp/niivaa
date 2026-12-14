'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import { getSchoolSignatoryContext, type SchoolSignatoryContext } from '../signatoryActions'
import { generateDailyReportForDate } from '../daily-report/actions'
import { SCHOOL_FUND_TYPES } from '../transactions/masterData'

// ============================================================================
// Types
// ============================================================================

export type TaxFormType = 'ภ.ง.ด.1' | 'ภ.ง.ด.3' | 'ภ.ง.ด.53'

export interface TaxRecordInput {
    id?: string
    schoolId: string
    tax_date: string
    cert_no?: string
    form_type: TaxFormType
    voucher_no?: string
    payee_name: string
    payee_tax_id?: string
    payee_address?: string
    purchase_description?: string
    fund_type: string
    base_amount: number
    tax_amount: number
    rd_receipt_no?: string
}

export interface TaxRemitSignatories {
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

export interface TaxRemitMemoPayload {
    id?: string
    schoolId: string
    origin_subdepartment_id?: string
    memo_no: string
    memo_date: string
    remit_date: string
    rd_receipt_no?: string
    pay_channel: 'CASH' | 'BANK'
    bank_account_id?: string
    ledger_fund_type: string
    record_ids: string[]
    signatories: TaxRemitSignatories
    show_detail_in_memo: boolean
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

function revalidateTaxPaths() {
    revalidatePath('/smartschool/finance/withholding-tax')
    revalidatePath('/smartschool/finance/daily-report')
    revalidatePath('/smartschool/finance/cashbook')
    revalidatePath('/smartschool/finance/ledgers')
    revalidatePath('/smartschool/finance/bank-ledgers')
    revalidatePath('/smartschool/finance/monthly-balance')
    revalidatePath('/smartschool/finance/transactions')
}

function detectTaxFormType(name: string): TaxFormType {
    const s = String(name || '').trim()
    if (
        s.includes('บริษัท') ||
        s.includes('บจก') ||
        s.includes('หจก') ||
        s.includes('ห้างหุ้นส่วน') ||
        s.includes('จำกัด') ||
        s.includes('สหกรณ์')
    ) {
        return 'ภ.ง.ด.53'
    }
    if (s.includes('วิทยากร') || s.includes('ค่าจ้าง') || s.includes('อัตราจ้าง')) {
        return 'ภ.ง.ด.1'
    }
    return 'ภ.ง.ด.3'
}

// แปลงแถวจาก core.withholding_tax_registry ให้เข้ากับโครงสร้างที่หน้าเว็บใช้งาน
function normalizeRegistryRow(r: any) {
    const rawDetail = String(r.detail || '').trim()
    const strippedDetail = rawDetail.replace(/^รับเงินภาษีหัก\s*ณ\s*ที่จ่าย\s*/i, '').trim()
    const payeeName = String(r.payee_name || '').trim() || strippedDetail || rawDetail || '-'
    const status = r.status || (r.remit_date ? 'REMITTED' : 'PENDING')

    return {
        id: r.id,
        school_id: r.school_id,
        fiscal_year: Number(r.fiscal_year || 0),
        running_no: Number(r.running_no || 0),
        cert_no: String(r.tax_doc_no || '').trim(),
        tax_date: r.tax_date,
        form_type: (r.form_type || detectTaxFormType(`${payeeName} ${rawDetail}`)) as TaxFormType,
        voucher_no: r.voucher_no || '',
        payee_name: payeeName,
        payee_tax_id: r.payee_tax_id || '',
        payee_address: r.payee_address || '',
        purchase_description: rawDetail,
        fund_type: r.source_fund_type || 'เงินอุดหนุนรายหัว',
        base_amount: round2(r.base_amount),
        tax_amount: round2(r.amount),
        status,
        remit_date: r.remit_date || null,
        remit_memo_id: r.remit_memo_id || null,
        remit_memo_no: r.remit_memo_no || null,
        rd_receipt_no: r.rd_receipt_no || null,
        receipt_tx_id: r.ref_transaction_id || null,
        source_payment_tx_id: r.source_payment_tx_id || null,
        remit_tx_id: r.remit_tx_id || null,
        created_at: r.created_at
    }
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

export async function getNextTaxDocNo(schoolId: string, subdepartmentId: string, docDate?: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        return await computeNextDocNo(supabase, targetSchoolId, subdepartmentId, docDate)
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
// 1. โหลดข้อมูลตั้งต้น
// ============================================================================

export async function getWithholdingTaxSetup(fiscalYearFilter?: number) {
    const supabase = await createClient()
    const warnings: string[] = []
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const targetFY = fiscalYearFilter || getThaiFiscalYear()

        const [
            settingsRes,
            deptsRes,
            banksRes,
            fundTypesRes,
            recordsRes,
            memosRes,
            ledgerTaxTxRes,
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
                .from('withholding_tax_registry')
                .select('*')
                .eq('school_id', school.id)
                .order('tax_date', { ascending: false })
                .order('running_no', { ascending: false }),
            supabase
                .schema('core')
                .from('finance_approval_memos')
                .select('*')
                .eq('school_id', school.id)
                .eq('memo_type', 'TAX_REMIT')
                .neq('status', 'CANCELLED')
                .order('memo_date', { ascending: false })
                .order('updated_at', { ascending: false })
                .limit(60),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date, doc_no, amount')
                .eq('school_id', school.id)
                .eq('trans_type', 'รับเงินภาษีหัก ณ ที่จ่าย'),
            getSchoolSignatoryContext(school.id)
        ])

        if (recordsRes.error) warnings.push(`withholding_tax_registry: ${recordsRes.error.message}`)
        if (memosRes.error) warnings.push(`finance_approval_memos: ${memosRes.error.message}`)

        const allRecords = (recordsRes.data || []).map(normalizeRegistryRow)
        const syncedReceiptIds = new Set(allRecords.map((r: any) => r.receipt_tx_id).filter(Boolean))
        const unsyncedLedgerCount = (ledgerTaxTxRes.data || []).filter((t: any) => !syncedReceiptIds.has(t.id)).length

        const banks = (banksRes.data || []).filter((b: any) => b.is_active !== false)
        const schoolFundTypes = (fundTypesRes.data || [])
            .filter((sf: any) => sf.is_active !== false)
            .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999))

        const allFundSet = new Set<string>(SCHOOL_FUND_TYPES)
        schoolFundTypes.forEach((sf: any) => {
            if (sf.fund_name?.trim()) allFundSet.add(sf.fund_name.trim())
        })
        const allFundTypes = Array.from(allFundSet)

        const defaultTaxFundType =
            allFundTypes.find(f => f.includes('ภาษีหัก ณ ที่จ่าย') || f.includes('ภาษี')) || 'เงินภาษีหัก ณ ที่จ่าย'

        // งานย่อยต้นเรื่อง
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

        const maxRunningInFY = allRecords
            .filter((r: any) => Number(r.fiscal_year) === targetFY)
            .reduce((mx: number, r: any) => Math.max(mx, Number(r.running_no || 0)), 0)

        const fiscalYearsSet = new Set<number>([targetFY, getThaiFiscalYear()])
        allRecords.forEach((r: any) => {
            if (r.fiscal_year) fiscalYearsSet.add(Number(r.fiscal_year))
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
                allFundTypes,
                defaultTaxFundType,
                records: allRecords,
                unsyncedLedgerCount,
                nextCertNo: `ภ ${maxRunningInFY + 1}/${targetFY}`,
                fiscalYears: Array.from(fiscalYearsSet).sort((a, b) => b - a),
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
// 2. ดึงรายการ "รับเงินภาษีหัก ณ ที่จ่าย" จากสมุดบัญชีเข้าทะเบียนอัตโนมัติ
// ============================================================================

export async function syncTaxFromLedger(schoolId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const [txRes, existingRes, payTxRes] = await Promise.all([
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('*')
                .eq('school_id', targetSchoolId)
                .eq('trans_type', 'รับเงินภาษีหัก ณ ที่จ่าย')
                .order('trans_date', { ascending: true })
                .order('created_at', { ascending: true }),
            supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('ref_transaction_id, fiscal_year, running_no')
                .eq('school_id', targetSchoolId),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date, doc_no, fund_type, sub_item, purpose, related_person, amount')
                .eq('school_id', targetSchoolId)
                .in('trans_type', ['จ่ายเงินสด', 'จ่ายเงินโอน', 'จ่ายเช็ค', 'จ่ายจากบัญชีธนาคาร', 'โอนเงินจ่ายจากธนาคาร'])
        ])

        if (txRes.error) throw txRes.error
        if (existingRes.error) throw existingRes.error

        const existingReceiptIds = new Set((existingRes.data || []).map((r: any) => r.ref_transaction_id).filter(Boolean))
        const maxRunningByFY = new Map<number, number>()
        ;(existingRes.data || []).forEach((r: any) => {
            const fy = Number(r.fiscal_year || 0)
            const rn = Number(r.running_no || 0)
            if (rn > (maxRunningByFY.get(fy) || 0)) maxRunningByFY.set(fy, rn)
        })

        const paymentTxs = payTxRes.data || []
        const newTxs = (txRes.data || []).filter((t: any) => !existingReceiptIds.has(t.id))
        if (newTxs.length === 0) {
            return { success: true, importedCount: 0, message: 'ข้อมูลในทะเบียนตรงกับสมุดบัญชีแล้ว ไม่มีรายการใหม่' }
        }

        const inserts = newTxs.map((tx: any) => {
            const fy = Number(tx.fiscal_year) || getThaiFiscalYear(tx.trans_date)
            const nextRun = (maxRunningByFY.get(fy) || 0) + 1
            maxRunningByFY.set(fy, nextRun)

            const rawPerson = String(tx.related_person || '').trim()
            const rawPurpose = String(tx.purpose || tx.sub_item || '').trim()
            const cleanedFromPurpose = rawPurpose.replace(/^รับเงินภาษีหัก\s*ณ\s*ที่จ่าย\s*/i, '').trim()

            const matchedPay = paymentTxs.find((p: any) => {
                if (tx.doc_no && p.doc_no && String(tx.doc_no).trim() === String(p.doc_no).trim()) return true
                if (p.trans_date === tx.trans_date && rawPerson && String(p.related_person || '').includes(rawPerson)) {
                    return true
                }
                return false
            })

            const payeeName =
                rawPerson ||
                String(matchedPay?.related_person || '').trim() ||
                cleanedFromPurpose ||
                'ไม่ระบุผู้ขาย/ผู้รับจ้าง'
            const purchaseDesc =
                String(matchedPay?.purpose || matchedPay?.sub_item || '').trim() ||
                cleanedFromPurpose ||
                'จัดซื้อจัดจ้างตามฎีกา'

            const sourceFundType =
                (matchedPay?.fund_type && !String(matchedPay.fund_type).includes('ภาษี') ? matchedPay.fund_type : '') ||
                (tx.fund_type && !String(tx.fund_type).includes('ภาษี') ? tx.fund_type : 'เงินอุดหนุนรายหัว')

            const taxAmt = round2(tx.amount)
            const baseAmt = matchedPay ? round2(matchedPay.amount) : round2(taxAmt * 100)

            return {
                school_id: targetSchoolId,
                fiscal_year: fy,
                running_no: nextRun,
                tax_date: tx.trans_date,
                tax_doc_no: `ภ ${nextRun}/${fy}`,
                form_type: detectTaxFormType(`${payeeName} ${purchaseDesc}`),
                voucher_no: String(matchedPay?.doc_no || tx.doc_no || '').trim() || null,
                payee_name: payeeName,
                detail: purchaseDesc,
                source_fund_type: sourceFundType,
                base_amount: baseAmt,
                amount: taxAmt,
                status: 'PENDING',
                ref_transaction_id: tx.id,
                source_payment_tx_id: matchedPay?.id || null
            }
        })

        const { error: insErr } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .insert(inserts)
        if (insErr) throw insErr

        revalidateTaxPaths()
        return {
            success: true,
            importedCount: inserts.length,
            message: `ดึงรายการหักภาษีจากสมุดบัญชีเข้าทะเบียนสำเร็จ ${inserts.length} รายการ`
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. เพิ่ม / แก้ไข / ลบ รายการในทะเบียนหักภาษี
// ============================================================================

export async function saveTaxRecord(input: TaxRecordInput) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || input.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const fy = getThaiFiscalYear(input.tax_date)
        const taxAmt = round2(input.tax_amount)
        const baseAmt = round2(input.base_amount)
        const cleanPayee = String(input.payee_name || '').trim()
        const cleanDetail = String(input.purchase_description || '').trim() || cleanPayee || 'รับเงินภาษีหัก ณ ที่จ่าย'

        if (!cleanPayee) return { success: false, error: 'กรุณาระบุชื่อผู้ขาย / ผู้รับจ้าง' }
        if (taxAmt <= 0) return { success: false, error: 'จำนวนเงินภาษีต้องมากกว่า 0' }

        if (input.id) {
            const { data: existing, error: exErr } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('fiscal_year, running_no, tax_doc_no')
                .eq('id', input.id)
                .eq('school_id', targetSchoolId)
                .single()
            if (exErr) throw exErr

            let nextRunning = existing.running_no
            if (Number(existing.fiscal_year) !== fy) {
                const { data: lastRec } = await supabase
                    .schema('core')
                    .from('withholding_tax_registry')
                    .select('running_no')
                    .eq('school_id', targetSchoolId)
                    .eq('fiscal_year', fy)
                    .order('running_no', { ascending: false })
                    .limit(1)
                    .maybeSingle()
                nextRunning = (lastRec?.running_no || 0) + 1
            }

            const { data, error } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .update({
                    fiscal_year: fy,
                    running_no: nextRunning,
                    tax_date: input.tax_date,
                    tax_doc_no: input.cert_no?.trim() || existing.tax_doc_no,
                    form_type: input.form_type,
                    voucher_no: input.voucher_no?.trim() || null,
                    payee_name: cleanPayee,
                    payee_tax_id: input.payee_tax_id?.trim() || null,
                    payee_address: input.payee_address?.trim() || null,
                    detail: cleanDetail,
                    source_fund_type: input.fund_type.trim() || 'เงินอุดหนุนรายหัว',
                    base_amount: baseAmt,
                    amount: taxAmt,
                    rd_receipt_no: input.rd_receipt_no?.trim() || null,
                    updated_at: new Date().toISOString()
                })
                .eq('id', input.id)
                .eq('school_id', targetSchoolId)
                .select('*')
                .single()

            if (error) throw error
            revalidateTaxPaths()
            return { success: true, record: normalizeRegistryRow(data) }
        } else {
            const { data: lastRec } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fy)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextRunning = (lastRec?.running_no || 0) + 1
            const certNo = input.cert_no?.trim() || `ภ ${nextRunning}/${fy}`

            const { data, error } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .insert({
                    school_id: targetSchoolId,
                    fiscal_year: fy,
                    running_no: nextRunning,
                    tax_date: input.tax_date,
                    tax_doc_no: certNo,
                    form_type: input.form_type,
                    voucher_no: input.voucher_no?.trim() || null,
                    payee_name: cleanPayee,
                    payee_tax_id: input.payee_tax_id?.trim() || null,
                    payee_address: input.payee_address?.trim() || null,
                    detail: cleanDetail,
                    source_fund_type: input.fund_type.trim() || 'เงินอุดหนุนรายหัว',
                    base_amount: baseAmt,
                    amount: taxAmt,
                    status: 'PENDING'
                })
                .select('*')
                .single()

            if (error) throw error
            revalidateTaxPaths()
            return { success: true, record: normalizeRegistryRow(data) }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteTaxRecord(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: rec } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .select('status, remit_date, remit_memo_no')
            .eq('id', id)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (!rec) {
            return { success: false, error: 'ไม่พบรายการในทะเบียนหักภาษี' }
        }

        if (rec.status === 'REMITTED' || rec.remit_date) {
            return {
                success: false,
                error: `รายการนี้นำส่งแล้ว (${rec.remit_memo_no || 'ลงวันที่นำส่งไว้แล้ว'}) กรุณายกเลิก/ลบบันทึกนำส่งก่อนจึงจะลบได้`
            }
        }

        const { error } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .delete()
            .eq('id', id)
            .eq('school_id', currentSchool.id)
        if (error) throw error

        revalidateTaxPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. บันทึกร่างบันทึกข้อความขออนุมัตินำส่งภาษี
// ============================================================================

export async function saveTaxRemitMemo(payload: TaxRemitMemoPayload) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        if (!payload.record_ids || payload.record_ids.length === 0) {
            return { success: false, error: 'กรุณาติ๊กเลือกรายการภาษีที่จะนำส่งอย่างน้อย 1 รายการ' }
        }

        if (payload.pay_channel === 'BANK' && !payload.bank_account_id) {
            return { success: false, error: 'กรุณาเลือกบัญชีเงินฝากธนาคารที่ใช้นำส่งภาษี' }
        }

        const { data: rawRecords, error: selErr } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .select('*')
            .eq('school_id', targetSchoolId)
            .in('id', payload.record_ids)
            .order('running_no', { ascending: true })

        if (selErr) throw selErr
        if (!rawRecords || rawRecords.length === 0) {
            return { success: false, error: 'ไม่พบรายการภาษีที่เลือก' }
        }

        const selectedRecords = rawRecords.map(normalizeRegistryRow)
        const totalAmount = round2(selectedRecords.reduce((s: number, r: any) => s + Number(r.tax_amount || 0), 0))
        const fiscalYear = getThaiFiscalYear(payload.memo_date)

        let finalMemoNo = payload.memo_no?.trim() || ''
        let pendingDocLog: AutoDocNoInfo | null = null

        if (!payload.id && payload.origin_subdepartment_id) {
            const nextRes = await computeNextDocNo(
                supabase,
                targetSchoolId,
                payload.origin_subdepartment_id,
                payload.memo_date
            )
            if (nextRes.success && nextRes.data) {
                if (!finalMemoNo) finalMemoNo = nextRes.data.full_doc_no
                pendingDocLog = nextRes.data
            }
        }

        const memoData = {
            origin_subdepartment_id: payload.origin_subdepartment_id || '',
            record_ids: selectedRecords.map((r: any) => r.id),
            remit_date: payload.remit_date || payload.memo_date,
            rd_receipt_no: payload.rd_receipt_no?.trim() || '',
            pay_channel: payload.pay_channel,
            bank_account_id: payload.pay_channel === 'BANK' ? (payload.bank_account_id || '') : '',
            ledger_fund_type: payload.ledger_fund_type || 'เงินภาษีหัก ณ ที่จ่าย',
            signatories: payload.signatories,
            show_detail_in_memo: Boolean(payload.show_detail_in_memo),
            items_snapshot: selectedRecords.map((r: any) => ({
                id: r.id,
                cert_no: r.cert_no,
                form_type: r.form_type,
                voucher_no: r.voucher_no,
                payee_name: r.payee_name,
                purchase_description: r.purchase_description,
                fund_type: r.fund_type,
                tax_amount: round2(r.tax_amount)
            }))
        }

        if (payload.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .update({
                    fiscal_year: fiscalYear,
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: 'ขออนุมัตินำส่งเงินภาษีหัก ณ ที่จ่าย',
                    total_amount: totalAmount,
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
                const syncRes = await postTaxRemittanceToLedger(data.id)
                if (!syncRes.success) return syncRes
            }

            revalidateTaxPaths()
            return { success: true, record: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .insert({
                    school_id: targetSchoolId,
                    fiscal_year: fiscalYear,
                    memo_type: 'TAX_REMIT',
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: 'ขออนุมัตินำส่งเงินภาษีหัก ณ ที่จ่าย',
                    total_amount: totalAmount,
                    status: 'DRAFT',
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
                    subject: 'ขออนุมัตินำส่งเงินภาษีหัก ณ ที่จ่าย'
                })
            }

            revalidateTaxPaths()
            return { success: true, record: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. ยืนยันนำส่งภาษี + อัปเดตทะเบียน + ลงบัญชีจ่าย + คำนวณรายงานประจำวันอัตโนมัติ
// ============================================================================

export async function postTaxRemittanceToLedger(memoId: string) {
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

        if (memoErr || !memo) return { success: false, error: 'ไม่พบบันทึกขออนุมัตินำส่งภาษี' }

        const md = memo.memo_data || {}
        const recordIds: string[] = Array.isArray(md.record_ids) ? md.record_ids : []
        if (recordIds.length === 0) return { success: false, error: 'ไม่มีรายการภาษีในบันทึกนี้' }

        const remitDate: string = md.remit_date || memo.memo_date
        const rdReceiptNo: string = String(md.rd_receipt_no || '').trim()
        const payChannel: 'CASH' | 'BANK' = md.pay_channel === 'BANK' ? 'BANK' : 'CASH'
        const bankAccountId: string | null = payChannel === 'BANK' && md.bank_account_id ? md.bank_account_id : null

        if (payChannel === 'BANK' && !bankAccountId) {
            return { success: false, error: 'กรุณาระบุบัญชีเงินฝากธนาคารที่ใช้นำส่งภาษีก่อนยืนยันลงบัญชี' }
        }

        const ledgerFundType: string = String(md.ledger_fund_type || 'เงินภาษีหัก ณ ที่จ่าย').trim()
        const oldLinkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []

        const { data: records, error: recErr } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .select('*')
            .eq('school_id', currentSchool.id)
            .in('id', recordIds)
            .order('running_no', { ascending: true })
        if (recErr) throw recErr

        if (!records || records.length === 0) {
            return { success: false, error: 'ไม่พบรายการภาษีในทะเบียนที่ตรงกับบันทึกนี้' }
        }

        let earliestAffectedDate: string = remitDate

        if (oldLinkedIds.length > 0) {
            const { data: oldTxs } = await supabase
                .schema('core')
                .from('financial_transactions')
                .select('id, trans_date')
                .eq('school_id', currentSchool.id)
                .in('id', oldLinkedIds)

            ;(oldTxs || []).forEach((t: any) => {
                if (t.trans_date && t.trans_date < earliestAffectedDate) earliestAffectedDate = t.trans_date
            })

            const { error: delTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .eq('school_id', currentSchool.id)
                .in('id', oldLinkedIds)
            if (delTxErr) throw delTxErr
        }

        // คืนสถานะรายการเดิมที่เคยผูกกับบันทึกนี้ก่อน (เผื่อมีการปลดติ๊กบางใบออกตอนแก้ไข)
        await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .update({
                status: 'PENDING',
                remit_date: null,
                remit_memo_id: null,
                remit_memo_no: null,
                rd_receipt_no: null,
                remit_tx_id: null,
                updated_at: new Date().toISOString()
            })
            .eq('school_id', currentSchool.id)
            .eq('remit_memo_id', memoId)

        const totalTax = round2(records.reduce((s: number, r: any) => s + Number(r.amount || 0), 0))
        const certSummary = records.map((r: any) => r.tax_doc_no).slice(0, 5).join(', ')
        const moreLabel = records.length > 5 ? ` และอื่น ๆ (${records.length} รายการ)` : ''

        const { data: insertedTx, error: insTxErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert({
                school_id: memo.school_id,
                fiscal_year: getThaiFiscalYear(remitDate),
                trans_date: remitDate,
                doc_no: rdReceiptNo || memo.memo_no || `ภส.${memo.fiscal_year}`,
                trans_category: 'PAYMENT',
                trans_type: payChannel === 'BANK' ? 'จ่ายเงินโอน' : 'จ่ายเงินสด',
                sub_item: 'นำส่งเงินภาษีหัก ณ ที่จ่าย',
                purpose: `นำส่งเงินภาษีหัก ณ ที่จ่าย (${certSummary}${moreLabel})`,
                fund_type: ledgerFundType,
                bank_account_id: bankAccountId,
                amount: totalTax,
                evidence_type: rdReceiptNo ? 'ใบเสร็จรับเงินกรมสรรพากร' : 'บันทึกข้อความขออนุมัตินำส่งภาษี',
                related_person: 'สำนักงานสรรพากรพื้นที่',
                affects_cashbook: true
            })
            .select('id')
            .single()

        if (insTxErr) throw insTxErr

        const { error: updTaxErr } = await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .update({
                status: 'REMITTED',
                remit_date: remitDate,
                remit_memo_id: memoId,
                remit_memo_no: memo.memo_no || null,
                rd_receipt_no: rdReceiptNo || null,
                remit_tx_id: insertedTx.id,
                updated_at: new Date().toISOString()
            })
            .eq('school_id', currentSchool.id)
            .in('id', recordIds)
        if (updTaxErr) throw updTaxErr

        const { error: updMemoErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .update({
                status: 'POSTED',
                total_amount: totalTax,
                linked_tx_ids: [insertedTx.id],
                posted_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', memoId)
            .eq('school_id', currentSchool.id)
        if (updMemoErr) throw updMemoErr

        await cascadeRecalculateReports(supabase, memo.school_id, earliestAffectedDate)
        revalidateTaxPaths()

        return { success: true, remittedCount: records.length, totalTax }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 6. ลบบันทึกขออนุมัตินำส่งภาษี (คืนสถานะทะเบียนเป็น PENDING + คำนวณรายงานใหม่)
// ============================================================================

export async function deleteTaxRemitMemo(memoId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: memo, error: fetchErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .select('id, school_id, memo_date, memo_data, linked_tx_ids')
            .eq('id', memoId)
            .eq('school_id', currentSchool.id)
            .single()

        if (fetchErr || !memo) return { success: false, error: 'ไม่พบข้อมูลบันทึกที่ต้องการลบ' }

        const linkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []
        const affectDate = memo.memo_data?.remit_date || memo.memo_date

        await supabase
            .schema('core')
            .from('withholding_tax_registry')
            .update({
                status: 'PENDING',
                remit_date: null,
                remit_memo_id: null,
                remit_memo_no: null,
                rd_receipt_no: null,
                remit_tx_id: null,
                updated_at: new Date().toISOString()
            })
            .eq('school_id', currentSchool.id)
            .eq('remit_memo_id', memoId)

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
            await cascadeRecalculateReports(supabase, memo.school_id, affectDate)
        }

        revalidateTaxPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}