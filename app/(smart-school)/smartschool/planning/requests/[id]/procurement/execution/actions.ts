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
    const year = d.getFullYear()
    const month = d.getMonth() + 1
    return month >= 10 ? year + 544 : year + 543
}

function extractRunningNumber(docNo?: string | null): number | null {
    const match = String(docNo || '').match(/(\d+)\s*(?:\/\s*\d{4})?$/)
    if (!match) return null
    const num = Number(match[1])
    return Number.isFinite(num) && num > 0 ? num : null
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

// === 1. ดึงข้อมูลตั้งต้นสำหรับหน้า Execution ===
export async function getExecutionSetupData(requestId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: req, error: reqError } = await supabase
            .schema('core')
            .from('activity_requests')
            .select('*')
            .eq('id', requestId)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (reqError) throw reqError
        if (!req) return { success: false, error: 'ไม่พบข้อมูลคำขออนุมัติในสถานศึกษาของคุณ' }

        const [activityRes, settingsRes, employeesRes, materialsRes, procRes, vendorsRes] = await Promise.all([
            req.activity_id
                ? supabase
                      .schema('core')
                      .from('activities')
                      .select('*')
                      .eq('id', req.activity_id)
                      .eq('school_id', currentSchool.id)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', currentSchool.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', currentSchool.id)
                .order('first_name', { ascending: true }),
            supabase
                .schema('core')
                .from('request_expense_items')
                .select('*')
                .eq('request_id', requestId)
                .eq('expense_type', 'MATERIAL')
                .order('seq_no', { ascending: true }),
            supabase
                .schema('core')
                .from('procurements')
                .select('*')
                .eq('request_id', requestId)
                .eq('school_id', currentSchool.id)
                .limit(1),
            supabase
                .schema('core')
                .from('vendors')
                .select('*')
                .eq('school_id', currentSchool.id)
                .order('vendor_name', { ascending: true })
        ])

        const procurement = procRes.data?.[0] || null
        let existingExecution = null

        if (procurement) {
            const { data: execData } = await supabase
                .schema('core')
                .from('procurement_executions')
                .select('*')
                .eq('procurement_id', procurement.id)
                .eq('school_id', currentSchool.id)
                .maybeSingle()
            existingExecution = execData || null
        }

        return {
            success: true,
            data: {
                req,
                activity: activityRes.data || null,
                school: {
                    ...currentSchool,
                    name: settingsRes.data?.school_name || currentSchool.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: currentSchool.address || settingsRes.data?.address || ''
                },
                employees: employeesRes.data || [],
                materials: materialsRes.data || [],
                procurement,
                vendors: vendorsRes.data || [],
                existingExecution
            }
        }
    } catch (error: any) {
        console.error('getExecutionSetupData Error:', error)
        return { success: false, error: error.message }
    }
}

// === 2. เพิ่มร้านค้า/ผู้รับจ้างใหม่เข้าทะเบียนกลาง ===
export async function createVendor(payload: {
    school_id: string
    vendor_name: string
    vendor_type: string
    tax_id?: string
    address?: string
    phone?: string
    bank_name?: string
    bank_account_no?: string
    bank_account_name?: string
    is_vat_registered: boolean
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.school_id
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const cleanName = String(payload.vendor_name || '').trim()
        if (!cleanName) return { success: false, error: 'กรุณาระบุชื่อร้านค้า / ผู้รับจ้าง' }

        // ตรวจสอบชื่อร้านค้าซ้ำภายในโรงเรียนเดียวกัน
        const { data: existingVendor } = await supabase
            .schema('core')
            .from('vendors')
            .select('id')
            .eq('school_id', targetSchoolId)
            .eq('vendor_name', cleanName)
            .limit(1)
            .maybeSingle()

        if (existingVendor) {
            return { success: false, error: `ร้านค้า "${cleanName}" มีอยู่ในทะเบียนผู้ขายแล้ว` }
        }

        const { data, error } = await supabase
            .schema('core')
            .from('vendors')
            .insert({
                school_id: targetSchoolId,
                vendor_name: cleanName,
                vendor_type: String(payload.vendor_type || 'บุคคลธรรมดา').trim(),
                tax_id: payload.tax_id?.trim() || null,
                address: payload.address?.trim() || null,
                phone: payload.phone?.trim() || null,
                bank_name: payload.bank_name?.trim() || null,
                bank_account_no: payload.bank_account_no?.trim() || null,
                bank_account_name: payload.bank_account_name?.trim() || null,
                is_vat_registered: Boolean(payload.is_vat_registered)
            })
            .select('*')
            .single()

        if (error) throw error
        return { success: true, data }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// === 3. บันทึกข้อมูลการดำเนินการ + รันเลข PO / ใบตรวจรับ / ใบเบิกอัตโนมัติ ===
export async function saveExecutionData(payload: {
    executionId?: string | null
    schoolId: string
    procurementId: string
    procurementType: string
    form: any
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { procurementId, procurementType, form } = payload

        // ตรวจสอบว่า procurementId อยู่ในโรงเรียนนี้จริง และดึง request_id มาใช้ revalidate
        const { data: proc, error: procErr } = await supabase
            .schema('core')
            .from('procurements')
            .select('id, request_id, procurement_type')
            .eq('id', procurementId)
            .eq('school_id', targetSchoolId)
            .maybeSingle()

        if (procErr) throw procErr
        if (!proc) return { success: false, error: 'ไม่พบข้อมูลรายการจัดซื้อจัดจ้างในสถานศึกษาของคุณ' }

        const normalizedType = String(procurementType || proc.procurement_type || 'BUY').trim().toUpperCase()
        const isBuyJob = normalizedType === 'BUY' || normalizedType === 'PURCHASE' || normalizedType === 'ซื้อ'

        // ดึงข้อมูล Execution เดิม (ถ้ามี) เพื่อรักษาเลขรันเดิมตอนแก้ไข
        const { data: prevExec } = await supabase
            .schema('core')
            .from('procurement_executions')
            .select('*')
            .eq('procurement_id', procurementId)
            .eq('school_id', targetSchoolId)
            .maybeSingle()

        const fiscalYear = getThaiFiscalYear(form.po_date || form.quotation_date || prevExec?.po_date)

        let poNo = String(form.po_no || '').trim()
        let poRunningNo: number | null =
            Number(form.po_running_no) || extractRunningNumber(poNo) || prevExec?.po_running_no || null

        let inspectionNo = String(form.inspection_no || '').trim()
        let inspectionRunningNo: number | null =
            Number(form.inspection_running_no) ||
            extractRunningNumber(inspectionNo) ||
            prevExec?.inspection_running_no ||
            null

        let requisitionNo = String(form.requisition_no || '').trim()
        let requisitionRunningNo: number | null =
            Number(form.requisition_running_no) ||
            extractRunningNumber(requisitionNo) ||
            prevExec?.requisition_running_no ||
            null

        // รันเลขใบสั่งซื้อ/สั่งจ้าง (PO) อัตโนมัติถ้าเว้นว่าง
        if (!poNo) {
            const { data: lastPo } = await supabase
                .schema('core')
                .from('procurement_executions')
                .select('po_running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fiscalYear)
                .not('po_running_no', 'is', null)
                .order('po_running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            poRunningNo = (lastPo?.po_running_no || 0) + 1
            poNo = `${poRunningNo}/${fiscalYear}`
        }

        // รันเลขใบตรวจรับพัสดุอัตโนมัติถ้าเว้นว่าง
        if (!inspectionNo) {
            const { data: lastInsp } = await supabase
                .schema('core')
                .from('procurement_executions')
                .select('inspection_running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fiscalYear)
                .not('inspection_running_no', 'is', null)
                .order('inspection_running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            inspectionRunningNo = (lastInsp?.inspection_running_no || 0) + 1
            inspectionNo = `ร ${String(inspectionRunningNo).padStart(3, '0')}/${fiscalYear}`
        }

        // รันเลขใบเบิกพัสดุอัตโนมัติ (เฉพาะงานซื้อวัสดุ)
        if (isBuyJob && !requisitionNo) {
            const { data: lastReq } = await supabase
                .schema('core')
                .from('procurement_executions')
                .select('requisition_running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', fiscalYear)
                .not('requisition_running_no', 'is', null)
                .order('requisition_running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            requisitionRunningNo = (lastReq?.requisition_running_no || 0) + 1
            requisitionNo = `บ ${String(requisitionRunningNo).padStart(3, '0')}/${fiscalYear}`
        }

        const record = {
            school_id: targetSchoolId,
            procurement_id: procurementId,
            vendor_id: form.vendor_id || null,
            fiscal_year: fiscalYear,
            quoted_total: round2(form.quoted_total),
            vat_mode: form.vat_mode || 'NONE',
            vat_amount: round2(form.vat_amount),
            net_amount: round2(form.net_amount),
            quotation_no: form.quotation_no?.trim() || null,
            po_running_no: poRunningNo,
            po_no: poNo,
            delivery_note_no: form.delivery_note_no?.trim() || null,
            incoming_doc_no: form.incoming_doc_no?.trim() || null,
            incoming_doc_date: form.incoming_doc_date || null,
            inspection_running_no: inspectionRunningNo,
            inspection_no: inspectionNo,
            requisition_running_no: isBuyJob ? requisitionRunningNo : null,
            requisition_no: isBuyJob ? requisitionNo : null,
            quotation_date: form.quotation_date || null,
            eval_report_date: form.eval_report_date || null,
            announce_date: form.announce_date || null,
            po_date: form.po_date || null,
            delivery_date: form.delivery_date || null,
            inspection_date: form.inspection_date || null,
            requisition_date: isBuyJob ? form.requisition_date || null : null,
            credit_days: Number(form.credit_days) || 30,
            warranty_days: Number(form.warranty_days) || 0,
            guarantee_type: form.guarantee_type?.trim() || null,
            guarantee_amount: round2(form.guarantee_amount),
            requester_emp_code: isBuyJob ? form.requester_emp_code || null : null,
            status: 'READY',
            updated_at: new Date().toISOString()
        }

        const { data, error } = await supabase
            .schema('core')
            .from('procurement_executions')
            .upsert(record, { onConflict: 'procurement_id' })
            .select('*')
            .single()

        if (error) throw error

        if (proc.request_id) {
            revalidatePath(`/smartschool/planning/requests/${proc.request_id}`)
            revalidatePath(`/smartschool/planning/requests/${proc.request_id}/procurement`)
            revalidatePath(`/smartschool/planning/requests/${proc.request_id}/procurement/execution`)
        }
        revalidatePath('/smartschool/inventory')
        revalidatePath('/smartschool/finance/payment-memos')

        return { success: true, id: data.id, data }
    } catch (error: any) {
        console.error('saveExecutionData Error:', error)
        return { success: false, error: error.message }
    }
}