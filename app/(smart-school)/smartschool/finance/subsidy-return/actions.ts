'use server'

import { createClient } from '@/utils/supabase/server'
import { getSchoolSignatoryContext, type SchoolSignatoryContext } from '../signatoryActions'
import { generateDailyReportForDate } from '../daily-report/actions'
import { SCHOOL_FUND_TYPES } from '../transactions/masterData'

// ============================================================================
// Types
// ============================================================================

export type ReturnRemitChannel = 'CASH' | 'BANK_TRANSFER' | 'CHEQUE' | 'EPAYMENT'

export interface SubsidyReturnLineItem {
    uid: string
    subsidy_category: string   // ปัจจัยพื้นฐานฯ | ค่าอาหารนักเรียนพักนอน | อุปกรณ์การเรียน | เครื่องแบบนักเรียน | หนังสือเรียน
    fund_type: string          // ประเภทเงินที่ตัดยอดในสมุดบัญชี
    academic_term: string      // เช่น ภาคเรียนที่ 1/2569
    education_level: string    // เช่น ม.ต้น / ม.ปลาย / ทุกระดับชั้น
    allocated_students: number // จำนวนนักเรียนที่ได้รับโอนมา
    eligible_students: number  // จำนวนนักเรียนที่พึงได้รับจริง
    excess_students: number    // ส่วนเกิน (คน)
    rate_per_student: number   // อัตราต่อคน (บาท)
    reason_note: string        // เช่น นักเรียนย้ายออก/ลาออก/ซ้ำซ้อน
    amount: number             // จำนวนเงินที่นำส่งคืน (บาท)
}

export interface SubsidyReturnSignatories {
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

export interface ExternalLetterMeta {
    external_doc_no: string
    external_doc_date: string
    school_address: string
    recipient_title: string
    reference_text: string     // อ้างถึง (ถ้ามี เช่น หนังสือ สพท. ที่ ... ลงวันที่ ...)
    enclosures: string[]
    contact_unit: string
    contact_phone: string
    contact_email: string
    remit_ref_no: string       // เลขที่หลักฐานโอน / เช็ค / ใบเสร็จ สพท.
}

export interface SubsidyReturnMemoPayload {
    id?: string
    schoolId: string
    origin_subdepartment_id?: string
    memo_no: string
    memo_date: string
    remit_date: string
    remit_channel: ReturnRemitChannel
    bank_account_id?: string
    items: SubsidyReturnLineItem[]
    letterMeta: ExternalLetterMeta
    signatories: SubsidyReturnSignatories
}

export interface AutoDocNoInfo {
    department_id: string
    subdepartment_id: string
    doc_prefix: string
    fiscal_year: number
    running_no: number
    full_doc_no: string
}

export interface AutoExternalDocNoInfo {
    year_be: number
    doc_prefix: string
    running_no: number
    full_doc_no: string
    table_ready: boolean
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

function getThaiCalendarYearBE(dateStr?: string | null): number {
    if (dateStr) {
        const m = String(dateStr).match(/^(\d{4})/)
        if (m) return Number(m[1]) + 543
    }
    return new Date().getFullYear() + 543
}

function normalizeOfficialPrefix(rawPrefix?: string | null): string {
    const clean = String(rawPrefix || '').trim()
    if (!clean) return 'ศธ 04......./'
    return clean.endsWith('/') ? clean : `${clean}/`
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

async function computeNextExternalDocNo(
    supabase: any,
    schoolId: string,
    rawPrefix?: string | null,
    docDate?: string
): Promise<{ success: boolean; data: AutoExternalDocNoInfo; warning?: string }> {
    let prefixSource = rawPrefix
    if (!prefixSource) {
        const { data: settings } = await supabase
            .schema('core')
            .from('school_settings')
            .select('official_doc_prefix')
            .eq('school_id', schoolId)
            .maybeSingle()
        prefixSource = settings?.official_doc_prefix || ''
    }

    const prefix = normalizeOfficialPrefix(prefixSource)
    const yearBE = getThaiCalendarYearBE(docDate)

    const { data: lastOut, error: outErr } = await supabase
        .schema('core')
        .from('outgoing_doc_logs')
        .select('running_no')
        .eq('school_id', schoolId)
        .eq('year_be', yearBE)
        .order('running_no', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (outErr) {
        return {
            success: true,
            data: {
                year_be: yearBE,
                doc_prefix: prefix,
                running_no: 1,
                full_doc_no: `${prefix}001`,
                table_ready: false
            },
            warning: `outgoing_doc_logs (${outErr.message})`
        }
    }

    const nextRunning = (lastOut?.running_no || 0) + 1
    return {
        success: true,
        data: {
            year_be: yearBE,
            doc_prefix: prefix,
            running_no: nextRunning,
            full_doc_no: `${prefix}${String(nextRunning).padStart(3, '0')}`,
            table_ready: true
        }
    }
}

export async function getNextSubsidyReturnDocNo(schoolId: string, subdepartmentId: string, docDate?: string) {
    const supabase = await createClient()
    try {
        return await computeNextDocNo(supabase, schoolId, subdepartmentId, docDate)
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getNextExternalSubsidyDocNo(schoolId: string, docDate?: string) {
    const supabase = await createClient()
    try {
        const res = await computeNextExternalDocNo(supabase, schoolId, undefined, docDate)
        return { success: true, data: res.data, warning: res.warning }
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

export async function getSubsidyReturnSetup() {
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
            banksRes,
            fundTypesRes,
            memosRes,
            employeesRes,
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
                .from('finance_approval_memos')
                .select('*')
                .eq('school_id', school.id)
                .eq('memo_type', 'SUBSIDY_RETURN')
                .neq('status', 'CANCELLED')
                .order('memo_date', { ascending: false })
                .order('updated_at', { ascending: false })
                .limit(60),
            supabase
                .schema('core')
                .from('employees')
                .select('role_name, phone')
                .eq('school_id', school.id),
            getSchoolSignatoryContext(school.id)
        ])

        if (memosRes.error) warnings.push(`finance_approval_memos: ${memosRes.error.message}`)
        if (banksRes.error) warnings.push(`bank_accounts: ${banksRes.error.message}`)

        const settings = settingsRes.data || null
        const banks = (banksRes.data || []).filter((b: any) => b.is_active !== false)
        const schoolFundTypes = (fundTypesRes.data || [])
            .filter((sf: any) => sf.is_active !== false)
            .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999))

        const allFundSet = new Set<string>([
            'เงินอุดหนุนปัจจัยพื้นฐานนักเรียนยากจน',
            'เงินอุดหนุนค่าอาหารนักเรียนพักนอน',
            'เงินอุดหนุนค่าอุปกรณ์การเรียน',
            'เงินอุดหนุนค่าเครื่องแบบนักเรียน',
            'เงินอุดหนุนค่าหนังสือเรียน',
            ...SCHOOL_FUND_TYPES
        ])
        schoolFundTypes.forEach((sf: any) => {
            if (sf.fund_name?.trim()) allFundSet.add(sf.fund_name.trim())
        })
        const allFundTypes = Array.from(allFundSet)

        // งานย่อยต้นเรื่อง (เลือกงานการเงินเป็นค่าเริ่มต้น)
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

        const defaultSubDept = findSubDept(['งานการเงิน', 'การเงิน']) || findSubDept(['งบประมาณ', 'งปม']) || uniqueSubDepts[0] || null
        const defaultSubdepartmentId = defaultSubDept ? String(defaultSubDept.subdepartment_id) : ''

        let autoDocInfo: AutoDocNoInfo | null = null
        if (defaultSubdepartmentId) {
            const docRes = await computeNextDocNo(supabase, school.id, defaultSubdepartmentId)
            if (docRes.success && docRes.data) autoDocInfo = docRes.data
        }

        const extDocRes = await computeNextExternalDocNo(supabase, school.id, settings?.official_doc_prefix)
        if (extDocRes.warning) warnings.push(extDocRes.warning)

        const empList = employeesRes.data || []
        const exactFinanceEmp = empList.find((e: any) => String(e.role_name || '').trim() === 'เจ้าหน้าที่การเงิน')
        const fallbackFinanceEmp = empList.find((e: any) => String(e.role_name || '').includes('เจ้าหน้าที่การเงิน'))
        const financeOfficerPhone = String(exactFinanceEmp?.phone || fallbackFinanceEmp?.phone || '').trim()

        const composedAddress = [
            school.address || settings?.address || '',
            settings?.district ? `อำเภอ${settings.district}` : '',
            settings?.province ? `จังหวัด${settings.province}` : ''
        ]
            .filter(Boolean)
            .join(' ')
            .trim()

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    educational_service_area: settings?.educational_service_area || '',
                    official_doc_prefix: settings?.official_doc_prefix || '',
                    address: school.address || settings?.address || composedAddress,
                    phone: school.phone || settings?.phone || '',
                    email: school.email || settings?.email || ''
                },
                financeOfficerPhone,
                departments: uniqueSubDepts,
                defaultSubdepartmentId,
                autoDocInfo,
                autoExternalDocInfo: extDocRes.data,
                bankAccounts: banks,
                allFundTypes,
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
// 2. บันทึกร่าง / อัปเดตชุดเอกสารนำส่งคืนเงินอุดหนุน (2 เอกสารคู่)
// ============================================================================

export async function saveSubsidyReturnMemo(payload: SubsidyReturnMemoPayload) {
    const supabase = await createClient()
    try {
        const cleanItems = (payload.items || [])
            .map(i => ({
                ...i,
                subsidy_category: String(i.subsidy_category || '').trim(),
                fund_type: String(i.fund_type || 'เงินอุดหนุนรายหัว').trim(),
                academic_term: String(i.academic_term || '').trim(),
                education_level: String(i.education_level || '').trim(),
                allocated_students: Math.max(0, Math.round(Number(i.allocated_students) || 0)),
                eligible_students: Math.max(0, Math.round(Number(i.eligible_students) || 0)),
                excess_students: Math.max(0, Math.round(Number(i.excess_students) || 0)),
                rate_per_student: round2(i.rate_per_student),
                reason_note: String(i.reason_note || '').trim(),
                amount: round2(i.amount)
            }))
            .filter(i => i.amount > 0 && i.subsidy_category !== '')

        if (cleanItems.length === 0) {
            return { success: false, error: 'กรุณาเพิ่มรายการนำส่งคืนเงินอุดหนุนอย่างน้อย 1 รายการ (ยอดเงินมากกว่า 0)' }
        }

        const totalAmount = round2(cleanItems.reduce((s, i) => s + i.amount, 0))
        const fiscalYear = getThaiFiscalYear(payload.memo_date)
        const docSubject = 'ขออนุมัตินำส่งคืนเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน'

        let finalMemoNo = payload.memo_no?.trim() || ''
        let pendingDocLog: AutoDocNoInfo | null = null

        if (!payload.id && payload.origin_subdepartment_id) {
            const nextRes = await computeNextDocNo(supabase, payload.schoolId, payload.origin_subdepartment_id, payload.memo_date)
            if (nextRes.success && nextRes.data) {
                if (!finalMemoNo) finalMemoNo = nextRes.data.full_doc_no
                pendingDocLog = nextRes.data
            }
        }

        const extDate = payload.letterMeta?.external_doc_date || payload.memo_date
        let finalExternalDocNo = String(payload.letterMeta?.external_doc_no || '').trim()
        let pendingExtLog: AutoExternalDocNoInfo | null = null

        if (!payload.id) {
            const nextExtRes = await computeNextExternalDocNo(supabase, payload.schoolId, undefined, extDate)
            if (nextExtRes.data.table_ready) {
                if (!finalExternalDocNo || finalExternalDocNo.endsWith('/')) {
                    finalExternalDocNo = nextExtRes.data.full_doc_no
                }
                pendingExtLog = nextExtRes.data
            }
        }

        const finalLetterMeta: ExternalLetterMeta = {
            ...payload.letterMeta,
            external_doc_no: finalExternalDocNo
        }

        const memoData = {
            origin_subdepartment_id: payload.origin_subdepartment_id || '',
            remit_date: payload.remit_date || payload.memo_date,
            remit_channel: payload.remit_channel,
            bank_account_id: payload.remit_channel !== 'CASH' ? (payload.bank_account_id || '') : '',
            items: cleanItems,
            letterMeta: finalLetterMeta,
            signatories: payload.signatories
        }

        if (payload.id) {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .update({
                    fiscal_year: fiscalYear,
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: docSubject,
                    total_amount: totalAmount,
                    approver_mode: payload.signatories?.approver_mode || 'DIRECTOR',
                    memo_data: memoData,
                    updated_at: new Date().toISOString()
                })
                .eq('id', payload.id)
                .select('*')
                .single()

            if (error) throw error

            if (data?.status === 'POSTED') {
                const syncRes = await postSubsidyReturnToLedger(data.id)
                if (!syncRes.success) return syncRes
            }

            return { success: true, record: data }
        } else {
            const { data, error } = await supabase
                .schema('core')
                .from('finance_approval_memos')
                .insert({
                    school_id: payload.schoolId,
                    fiscal_year: fiscalYear,
                    memo_type: 'SUBSIDY_RETURN',
                    memo_no: finalMemoNo || null,
                    memo_date: payload.memo_date,
                    subject: docSubject,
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
                    school_id: payload.schoolId,
                    department_id: pendingDocLog.department_id,
                    fiscal_year: pendingDocLog.fiscal_year,
                    doc_prefix: pendingDocLog.doc_prefix,
                    running_no: pendingDocLog.running_no,
                    full_doc_no: finalMemoNo,
                    doc_date: payload.memo_date,
                    subject: docSubject
                })
            }

            if (pendingExtLog && finalExternalDocNo) {
                await supabase.schema('core').from('outgoing_doc_logs').insert({
                    school_id: payload.schoolId,
                    year_be: pendingExtLog.year_be,
                    doc_prefix: pendingExtLog.doc_prefix,
                    running_no: pendingExtLog.running_no,
                    full_doc_no: finalExternalDocNo,
                    doc_date: extDate,
                    recipient: finalLetterMeta.recipient_title || null,
                    subject: 'นำส่งคืนเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน',
                    ref_memo_id: data.id
                })
            }

            return { success: true, record: data }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. ยืนยันนำส่งคืนเงินอุดหนุน + ลงบัญชีจ่ายแยกตามประเภทเงิน + คำนวณรายงานประจำวัน
// ============================================================================

export async function postSubsidyReturnToLedger(memoId: string) {
    const supabase = await createClient()
    try {
        const { data: memo, error: memoErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .select('*')
            .eq('id', memoId)
            .single()

        if (memoErr || !memo) return { success: false, error: 'ไม่พบบันทึกขอนำส่งคืนเงินอุดหนุน' }

        const md = memo.memo_data || {}
        const items: SubsidyReturnLineItem[] = Array.isArray(md.items) ? md.items : []
        if (items.length === 0) return { success: false, error: 'ไม่มีรายการนำส่งคืนเงินอุดหนุน' }

        const remitDate: string = md.remit_date || memo.memo_date
        const remitChannel: ReturnRemitChannel = md.remit_channel || 'BANK_TRANSFER'
        const isBankChannel = remitChannel !== 'CASH'
        const bankAccountId: string | null = isBankChannel && md.bank_account_id ? md.bank_account_id : null
        const letterMeta: ExternalLetterMeta = md.letterMeta || ({} as ExternalLetterMeta)
        const oldLinkedIds: string[] = Array.isArray(memo.linked_tx_ids) ? memo.linked_tx_ids : []

        let earliestAffectedDate: string = remitDate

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

        // รวมยอดแยกตามประเภทเงิน (fund_type) เพื่อให้ยอดคงเหลือแต่ละกองทุนในรายงานประจำวันตรงกัน
        const grouped = new Map<string, { fund_type: string; amount: number; labels: string[] }>()
        items.forEach(item => {
            const ft = String(item.fund_type || item.subsidy_category || 'เงินอุดหนุนรายหัว').trim()
            const cur = grouped.get(ft) || { fund_type: ft, amount: 0, labels: [] }
            cur.amount = round2(cur.amount + item.amount)
            const detailPart = [
                item.subsidy_category,
                item.academic_term,
                item.excess_students > 0 ? `เกิน ${item.excess_students} คน` : ''
            ]
                .filter(Boolean)
                .join(' ')
            cur.labels.push(detailPart)
            grouped.set(ft, cur)
        })

        const recipientName = String(letterMeta.recipient_title || 'สำนักงานเขตพื้นที่การศึกษา').replace(/^ผู้อำนวยการ/, '').trim() || 'สำนักงานเขตพื้นที่การศึกษา'
        const docRefNo = String(letterMeta.remit_ref_no || letterMeta.external_doc_no || memo.memo_no || `คน.${memo.fiscal_year}`).trim()

        const txPayloads = Array.from(grouped.values()).map(g => ({
            school_id: memo.school_id,
            fiscal_year: getThaiFiscalYear(remitDate),
            trans_date: remitDate,
            doc_no: docRefNo,
            trans_category: 'EXPENSE',
            trans_type: isBankChannel ? 'จ่ายจากบัญชีธนาคาร' : 'จ่ายเงินสด',
            sub_item: 'ส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน',
            purpose: `นำส่งคืนเงินเกินจำนวนนักเรียน: ${g.labels.join(', ')}`,
            fund_type: g.fund_type,
            bank_account_id: bankAccountId,
            amount: g.amount,
            evidence_type: letterMeta.remit_ref_no ? 'หลักฐานการโอน/ใบเสร็จรับเงิน สพท.' : 'หนังสือนำส่งคืนเงินอุดหนุน',
            related_person: recipientName
        }))

        const { data: insertedTxs, error: insErr } = await supabase
            .schema('core')
            .from('financial_transactions')
            .insert(txPayloads)
            .select('id')

        if (insErr) throw insErr

        const newLinkedIds = (insertedTxs || []).map((t: any) => t.id)
        const totalAmount = round2(items.reduce((s, i) => s + i.amount, 0))

        const { error: updErr } = await supabase
            .schema('core')
            .from('finance_approval_memos')
            .update({
                status: 'POSTED',
                total_amount: totalAmount,
                linked_tx_ids: newLinkedIds,
                posted_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', memoId)

        if (updErr) throw updErr

        await cascadeRecalculateReports(supabase, memo.school_id, earliestAffectedDate)

        return { success: true, linkedCount: newLinkedIds.length, totalAmount }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ลบบันทึกนำส่งคืนเงินอุดหนุน
// ============================================================================

export async function deleteSubsidyReturnMemo(memoId: string) {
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
        const affectDate = memo.memo_data?.remit_date || memo.memo_date

        await supabase
            .schema('core')
            .from('outgoing_doc_logs')
            .delete()
            .eq('ref_memo_id', memoId)

        if (linkedIds.length > 0) {
            const { error: delTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .delete()
                .in('id', linkedIds)
            if (delTxErr) throw delTxErr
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