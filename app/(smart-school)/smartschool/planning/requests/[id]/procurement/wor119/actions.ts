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

// ============================================================================
// 1. ดึงข้อมูลตั้งต้นสำหรับหน้าจัดซื้อจัดจ้างตามแนวทาง ว 119 (ไม่เกิน 10,000 บาท)
// ============================================================================

export async function getWor119SetupData(requestId: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        const { data: req, error: reqError } = await supabase
            .schema('core')
            .from('activity_requests')
            .select('*')
            .eq('id', requestId)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (reqError) throw reqError
        if (!req) {
            return { success: false, error: 'ไม่พบข้อมูลคำขออนุมัติในสถานศึกษาของคุณ' }
        }

        const [
            activityRes,
            settingsRes,
            materialsRes,
            procRes,
            vendorsRes,
            employeesRes,
            deptsRes
        ] = await Promise.all([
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
                .from('request_expense_items')
                .select('*')
                .eq('request_id', requestId)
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
                .order('vendor_name', { ascending: true }),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', currentSchool.id)
                .order('first_name', { ascending: true }),
            supabase
                .schema('core')
                .from('departments')
                .select('*')
                .eq('school_id', currentSchool.id)
        ])

        const activity = activityRes.data || null

        // ดึงข้อมูลโครงการ (เพื่อเอา project_code)
        let project: any = null
        if (activity?.project_id) {
            const { data: projData } = await supabase
                .schema('core')
                .from('projects')
                .select('*')
                .eq('id', activity.project_id)
                .eq('school_id', currentSchool.id)
                .maybeSingle()
            project = projData
        }

        const vendors = vendorsRes.data || []

        // แยกรายการจาก request_expense_items เป็น 2 กลุ่มที่เข้าเกณฑ์ ว 119
        const allReqItems = materialsRes.data || []

        // 1) รายการพัสดุ (MATERIAL)
        const materials = allReqItems.filter(
            (it: any) => String(it.expense_type || '').toUpperCase() === 'MATERIAL'
        )

        // 2) รายการค่าใช้จ่ายอื่นที่จัดซื้อจัดจ้างตามระเบียบพัสดุ (งานจ้างเหมา CONTRACT + ค่าอาหาร/อาหารว่าง FOOD)
        const generalProcureItems = allReqItems.filter((it: any) => {
            if (String(it.expense_type || '').toUpperCase() === 'MATERIAL') return false
            const cat = String(it.expense_category || '').toUpperCase()
            const name = String(it.item_name || '')
            if (cat === 'CONTRACT' || cat === 'FOOD') return true
            return /จ้างเหมา|ค่าจ้าง|ค่าเช่า|อาหารว่าง|ค่าอาหาร|ไวนิล|เครื่องเสียง|จัดสถานที่|ตัดหญ้า|แต่งหน้า/.test(name)
        })

        const allDepts = deptsRes.data || []
        const deptInfo =
            allDepts.find(
                (d: any) =>
                    String(d.subdepartment_id) === String(activity?.subdepartment_id) ||
                    String(d.id) === String(req.department_id)
            ) || null

        // === คำนวณเลขที่บันทึกข้อความอัตโนมัติของงานย่อย "งานพัสดุ" ===
        const fiscalYear = getThaiFiscalYear(req.request_date)
        const supplyDept = allDepts.find((d: any) =>
            `${d.subdepartment_name || ''} ${d.department_name || ''}`.includes('พัสดุ')
        )
        const supplyDeptId = supplyDept ? String(supplyDept.subdepartment_id || supplyDept.id) : 'SUPPLY'
        const supplyPrefix = supplyDept?.doc_prefix || supplyDept?.code || 'พด.'

        const { data: lastLog } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .select('running_no, doc_prefix')
            .eq('school_id', currentSchool.id)
            .eq('department_id', supplyDeptId)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextRunningNo = (lastLog?.running_no || 0) + 1
        const activePrefix = lastLog?.doc_prefix || supplyPrefix
        const autoDocNo = `${activePrefix} ${String(nextRunningNo).padStart(3, '0')}/${fiscalYear}`

        // === ดึงคลังพัสดุกลาง (เฉพาะรายการมาตรฐานกลาง + รายการของโรงเรียนนี้เท่านั้น) ===
        let catalogMaterials: any[] = []
        const coreCatalogRes = await supabase
            .schema('core')
            .from('material_catalog')
            .select('*')
            .or(`school_id.is.null,school_id.eq.${currentSchool.id}`)
            .order('item_name', { ascending: true })
            .range(0, 999)

        if (!coreCatalogRes.error && coreCatalogRes.data) {
            catalogMaterials = coreCatalogRes.data
        }

        const procurement = procRes.data?.[0] || null
        let receipts: any[] = []

        if (procurement) {
            const { data: recData } = await supabase
                .schema('core')
                .from('wor119_receipts')
                .select('*')
                .eq('procurement_id', procurement.id)
                .eq('school_id', currentSchool.id)
                .order('seq_no', { ascending: true })
            receipts = recData || []
        }

        return {
            success: true,
            data: {
                req,
                activity,
                project,
                school: {
                    ...currentSchool,
                    name: settingsRes.data?.school_name || currentSchool.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: currentSchool.address || settingsRes.data?.address || ''
                },
                deptInfo,
                departments: allDepts,
                materials,
                generalProcureItems,
                catalogMaterials,
                procurement,
                vendors,
                employees: employeesRes.data || [],
                receipts,
                autoDocInfo: {
                    department_id: supplyDeptId,
                    fiscal_year: fiscalYear,
                    doc_prefix: activePrefix,
                    running_no: nextRunningNo,
                    full_doc_no: autoDocNo
                }
            }
        }
    } catch (error: any) {
        console.error('getWor119SetupData Error:', error)
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. บันทึกเอกสารจัดซื้อจัดจ้างตามแนวทาง ว 119 (วงเงินไม่เกิน 10,000 บาท)
// ============================================================================

export async function saveWor119Receipts(payload: {
    schoolId: string
    requestId: string
    procurementId?: string | null
    activityName?: string
    autoDocInfo?: {
        department_id: string
        fiscal_year: number
        doc_prefix: string
        running_no: number
        full_doc_no: string
    }
    procHeader: {
        report_no: string
        report_date: string
        delivery_due_date: string
        reason: string
        officer_emp_code: string
        head_officer_emp_code: string
    }
    receipts: any[]
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        const { requestId, procHeader, autoDocInfo, activityName } = payload

        // ตรวจสอบว่าคำขออนุมัติอยู่ในโรงเรียนนี้จริง
        const { data: validReq, error: reqCheckErr } = await supabase
            .schema('core')
            .from('activity_requests')
            .select('id')
            .eq('id', requestId)
            .eq('school_id', targetSchoolId)
            .maybeSingle()

        if (reqCheckErr) throw reqCheckErr
        if (!validReq) {
            return { success: false, error: 'ไม่พบข้อมูลคำขออนุมัติในสถานศึกษาของคุณ' }
        }

        // ทำความสะอาดข้อมูลใบเสร็จแต่ละชุดและปัดเศษทศนิยมป้องกัน Floating Point Error
        const cleanedReceipts = (payload.receipts || [])
            .map(r => {
                const cleanedItems = Array.isArray(r.items)
                    ? r.items.map((it: any) => ({
                          ...it,
                          item_name: String(it.item_name || '').trim(),
                          unit: String(it.unit || 'รายการ').trim(),
                          qty: round2(it.qty || 0),
                          unit_price: round2(it.unit_price || 0),
                          amount: round2(it.amount ?? round2(it.qty) * round2(it.unit_price))
                      }))
                    : []

                const totalAmt = round2(r.total_amount)
                return {
                    expense_category: r.expense_category || 'BUY',
                    title_label:
                        String(r.title_label || '').trim() ||
                        (r.expense_category === 'HIRE' ? 'ค่าจ้าง' : 'ค่าวัสดุ'),
                    vendor_id: r.vendor_id || null,
                    vendor_name: String(r.vendor_name || '').trim(),
                    vendor_address: String(r.vendor_address || '').trim(),
                    receipt_book_no: String(r.receipt_book_no || '').trim(),
                    receipt_no: String(r.receipt_no || '').trim(),
                    receipt_date: r.receipt_date || null,
                    items: cleanedItems,
                    total_amount: totalAmt
                }
            })
            .filter(r => r.total_amount > 0 || r.items.length > 0 || r.vendor_name)

        const grandTotal = round2(
            cleanedReceipts.reduce((sum, r) => sum + round2(r.total_amount), 0)
        )

        if (grandTotal > 10000) {
            return {
                success: false,
                error: 'วงเงินรวมเกิน 10,000 บาท ไม่สามารถบันทึกตามแนวทาง ว 119 ได้'
            }
        }

        let procurementId = payload.procurementId || null
        const isNewProc = !procurementId

        if (!procurementId) {
            const { data: newProc, error: procInsErr } = await supabase
                .schema('core')
                .from('procurements')
                .insert({
                    school_id: targetSchoolId,
                    request_id: requestId,
                    is_wor_119: true,
                    procurement_type: 'BUY',
                    procurement_method: 'SPECIFIC',
                    report_no: String(procHeader.report_no || '').trim(),
                    report_date: procHeader.report_date || null,
                    delivery_due_date: procHeader.delivery_due_date || null,
                    reason: String(procHeader.reason || '').trim(),
                    officer_emp_code: procHeader.officer_emp_code || null,
                    head_officer_emp_code: procHeader.head_officer_emp_code || null,
                    total_budget: grandTotal,
                    updated_at: new Date().toISOString()
                })
                .select('id')
                .single()

            if (procInsErr) throw procInsErr
            procurementId = newProc.id
        } else {
            const { error: procUpdErr } = await supabase
                .schema('core')
                .from('procurements')
                .update({
                    is_wor_119: true,
                    report_no: String(procHeader.report_no || '').trim(),
                    report_date: procHeader.report_date || null,
                    delivery_due_date: procHeader.delivery_due_date || null,
                    reason: String(procHeader.reason || '').trim(),
                    officer_emp_code: procHeader.officer_emp_code || null,
                    head_officer_emp_code: procHeader.head_officer_emp_code || null,
                    total_budget: grandTotal,
                    updated_at: new Date().toISOString()
                })
                .eq('id', procurementId)
                .eq('school_id', targetSchoolId)

            if (procUpdErr) throw procUpdErr
        }

        if (
            isNewProc &&
            autoDocInfo &&
            String(procHeader.report_no || '').trim() === autoDocInfo.full_doc_no
        ) {
            await supabase.schema('core').from('department_doc_logs').insert({
                school_id: targetSchoolId,
                department_id: autoDocInfo.department_id,
                fiscal_year: autoDocInfo.fiscal_year,
                doc_prefix: autoDocInfo.doc_prefix,
                running_no: autoDocInfo.running_no,
                full_doc_no: autoDocInfo.full_doc_no,
                doc_date: procHeader.report_date || new Date().toISOString().split('T')[0],
                subject: `ขอความเห็นชอบการจัดซื้อจัดจ้างพัสดุ (ว 119) กิจกรรม${activityName || ''}`
            })
        }

        const { error: delError } = await supabase
            .schema('core')
            .from('wor119_receipts')
            .delete()
            .eq('procurement_id', procurementId)
            .eq('school_id', targetSchoolId)

        if (delError) throw delError

        if (cleanedReceipts.length > 0) {
            const rowsToInsert = cleanedReceipts.map((r, idx) => ({
                school_id: targetSchoolId,
                procurement_id: procurementId,
                seq_no: idx + 1,
                expense_category: r.expense_category,
                title_label: r.title_label,
                vendor_id: r.vendor_id,
                vendor_name: r.vendor_name,
                vendor_address: r.vendor_address,
                receipt_book_no: r.receipt_book_no,
                receipt_no: r.receipt_no,
                receipt_date: r.receipt_date,
                items: r.items,
                total_amount: r.total_amount,
                updated_at: new Date().toISOString()
            }))

            const { error: insError } = await supabase
                .schema('core')
                .from('wor119_receipts')
                .insert(rowsToInsert)

            if (insError) throw insError
        }

        revalidatePath(`/smartschool/planning/requests/${requestId}`)
        revalidatePath(`/smartschool/planning/requests/${requestId}/procurement`)
        revalidatePath(`/smartschool/planning/requests/${requestId}/procurement/wor119`)
        revalidatePath('/smartschool/finance/payment-memos')
        revalidatePath('/smartschool/inventory')

        return { success: true, procurementId }
    } catch (error: any) {
        console.error('saveWor119Receipts Error:', error)
        return { success: false, error: error.message }
    }
}