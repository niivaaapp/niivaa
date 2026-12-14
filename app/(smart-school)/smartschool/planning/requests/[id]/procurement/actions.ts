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

// === บล็อกที่ 1: ดึงข้อมูลตั้งต้นสำหรับหน้าตั้งค่าพัสดุ ===
export async function getProcurementSetupData(requestId: string) {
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

        const [activityRes, projectRes, settingsRes, employeesRes, materialsRes, existingProcRes] = await Promise.all([
            req.activity_id
                ? supabase
                      .schema('core')
                      .from('activities')
                      .select('*')
                      .eq('id', req.activity_id)
                      .eq('school_id', currentSchool.id)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            req.project_id
                ? supabase
                      .schema('core')
                      .from('projects')
                      .select('*')
                      .eq('id', req.project_id)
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
                .limit(1)
        ])

        const existingProcurement = existingProcRes.data?.[0] || null
        let existingCommittees: any[] = []

        if (existingProcurement) {
            const { data: commData } = await supabase
                .schema('core')
                .from('procurement_committees')
                .select('*')
                .eq('procurement_id', existingProcurement.id)
                .order('seq_no', { ascending: true })
            existingCommittees = commData || []
        }

        let deptInfo = null
        if (activityRes.data?.subdepartment_id) {
            const { data: deptData } = await supabase
                .schema('core')
                .from('departments')
                .select('*')
                .eq('school_id', currentSchool.id)
                .eq('subdepartment_id', activityRes.data.subdepartment_id)
                .limit(1)
            deptInfo = deptData?.[0] || null
        }

        return {
            success: true,
            data: {
                req,
                activity: activityRes.data || null,
                project: projectRes.data || null,
                school: {
                    ...currentSchool,
                    name: settingsRes.data?.school_name || currentSchool.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: currentSchool.address || settingsRes.data?.address || ''
                },
                deptInfo,
                employees: employeesRes.data || [],
                materials: materialsRes.data || [],
                existingProcurement,
                existingCommittees
            }
        }
    } catch (error: any) {
        console.error('getProcurementSetupData Error:', error)
        return { success: false, error: error.message }
    }
}

// === บล็อกที่ 2: บันทึกข้อมูลรายงานขอซื้อขอจ้างและคณะกรรมการ ===
export async function saveProcurementData(payload: any) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        const { procurementId, requestId, form, committees, meta } = payload

        // ตรวจสอบว่า requestId อยู่ในโรงเรียนนี้จริง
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

        let finalReportNo = String(form.report_no || '').trim()
        let finalMedianOrderNo = String(form.median_order_no || '').trim()
        let finalOrderNo = String(form.order_no || '').trim()
        const issuedOrderLogIds: string[] = []

        // 1. ออกเลขที่รายงานขอซื้อขอจ้างอัตโนมัติ (ถ้ายังไม่มีเลข) โดยดึง doc_prefix ของ "งานพัสดุ"
        if (!finalReportNo) {
            const { data: supplyDept } = await supabase
                .schema('core')
                .from('departments')
                .select('department_id, subdepartment_id, doc_prefix')
                .eq('school_id', targetSchoolId)
                .ilike('subdepartment_name', '%พัสดุ%')
                .limit(1)
                .maybeSingle()

            const docPrefix = supplyDept?.doc_prefix || 'งปม.พด.'
            const deptId = String(supplyDept?.subdepartment_id || supplyDept?.department_id || 'SUPPLY')

            finalReportNo = await issueDepartmentDocNo(supabase, {
                schoolId: targetSchoolId,
                departmentId: deptId,
                docPrefix,
                docDate: form.report_date,
                subject: `รายงานขอซื้อขอจ้าง (${meta?.activityName || '-'})`
            })
        }

        // 2. ออกเลขที่คำสั่ง กก.กำหนดราคากลาง (เฉพาะงานก่อสร้าง และยังไม่มีเลข) — ออกก่อนเพื่อให้เลขเรียงลำดับ
        if (form.procurement_type === 'CONSTRUCTION' && !finalMedianOrderNo) {
            const medianIssued = await issueSchoolOrderNo(supabase, {
                schoolId: targetSchoolId,
                orderDate: form.median_order_date || form.report_date,
                subject: `แต่งตั้งคณะกรรมการกำหนดราคากลาง (${meta?.activityName || '-'})`,
                subdepartmentName: meta?.subdepartmentName || 'งานพัสดุ',
                departmentName: meta?.departmentName || 'กลุ่มบริหารงบประมาณ',
                ownerName: meta?.ownerName || '-',
                refProcurementId: procurementId || null
            })
            finalMedianOrderNo = medianIssued.fullOrderNo
            if (medianIssued.logId) issuedOrderLogIds.push(medianIssued.logId)
        }

        // 3. ออกเลขที่คำสั่งแต่งตั้ง กก.จัดซื้อจัดจ้าง (ถ้ายังไม่มีเลข)
        if (!finalOrderNo) {
            const orderIssued = await issueSchoolOrderNo(supabase, {
                schoolId: targetSchoolId,
                orderDate: form.order_date || form.report_date,
                subject: `แต่งตั้งคณะกรรมการซื้อหรือจ้างและตรวจรับพัสดุ (${meta?.activityName || '-'})`,
                subdepartmentName: meta?.subdepartmentName || 'งานพัสดุ',
                departmentName: meta?.departmentName || 'กลุ่มบริหารงบประมาณ',
                ownerName: meta?.ownerName || '-',
                refProcurementId: procurementId || null
            })
            finalOrderNo = orderIssued.fullOrderNo
            if (orderIssued.logId) issuedOrderLogIds.push(orderIssued.logId)
        }

        const isConstruction = form.procurement_type === 'CONSTRUCTION'

        const recordData = {
            school_id: targetSchoolId,
            request_id: requestId,
            report_no: finalReportNo || null,
            report_date: form.report_date || null,
            order_no: finalOrderNo || null,
            order_date: form.order_date || null,
            median_order_no: isConstruction ? finalMedianOrderNo || null : null,
            median_order_date: isConstruction ? form.median_order_date || null : null,
            median_report_date: isConstruction ? form.median_report_date || null : null,
            procurement_type: form.procurement_type,
            is_wor_119: Boolean(form.is_wor_119),
            procurement_method: form.procurement_method,
            price_source: form.price_source,
            median_price: round2(form.median_price),
            total_budget: round2(form.total_budget),
            reason_text: form.reason_text || null,
            delivery_due_date: form.delivery_due_date || null,
            consider_days: Number(form.consider_days) || 2,
            inspect_days: Number(form.inspect_days) || 5,
            inspector_type: form.inspector_type,
            officer_emp_code: form.officer_emp_code || null,
            head_officer_emp_code: form.head_officer_emp_code || null,
            status: 'READY',
            updated_at: new Date().toISOString()
        }

        let savedProcId = procurementId || null

        // 2.1 Insert หรือ Update ตารางหลัก core.procurements
        if (savedProcId) {
            const { error: updateErr } = await supabase
                .schema('core')
                .from('procurements')
                .update(recordData)
                .eq('id', savedProcId)
                .eq('school_id', targetSchoolId)
            if (updateErr) throw updateErr
        } else {
            const { data: insertData, error: insertErr } = await supabase
                .schema('core')
                .from('procurements')
                .insert(recordData)
                .select('id')
                .single()
            if (insertErr) throw insertErr
            savedProcId = insertData.id

            // ผูก ref_procurement_id กลับไปยังคำสั่งโรงเรียนที่เพิ่งออกเลข
            if (issuedOrderLogIds.length > 0 && savedProcId) {
                await supabase
                    .schema('core')
                    .from('school_order_logs')
                    .update({ ref_procurement_id: savedProcId })
                    .eq('school_id', targetSchoolId)
                    .in('id', issuedOrderLogIds)
            }
        }

        // 2.2 ลบรายชื่อกรรมการชุดเดิม (ถ้ามี) แล้วบันทึกชุดใหม่ลง core.procurement_committees
        await supabase
            .schema('core')
            .from('procurement_committees')
            .delete()
            .eq('procurement_id', savedProcId)

        const validCommittees = (committees || [])
            .filter((c: any) => c.emp_code)
            .map((c: any, idx: number) => ({
                procurement_id: savedProcId,
                committee_group: c.committee_group,
                emp_code: c.emp_code,
                role_in_committee: c.role_in_committee,
                seq_no: Number(c.seq_no) || idx + 1
            }))

        if (validCommittees.length > 0) {
            const { error: commErr } = await supabase
                .schema('core')
                .from('procurement_committees')
                .insert(validCommittees)
            if (commErr) throw commErr
        }

        revalidatePath(`/smartschool/planning/requests/${requestId}`)
        revalidatePath(`/smartschool/planning/requests/${requestId}/procurement`)
        revalidatePath(`/smartschool/planning/requests/${requestId}/procurement/execution`)
        revalidatePath('/smartschool/finance/payment-memos')

        return {
            success: true,
            id: savedProcId,
            reportNo: finalReportNo,
            orderNo: finalOrderNo,
            medianOrderNo: isConstruction ? finalMedianOrderNo : null
        }
    } catch (error: any) {
        console.error('saveProcurementData Error:', error)
        return { success: false, error: error.message }
    }
}

// === ฟังก์ชันช่วย: ออกเลขที่หนังสือภายใน (core.department_doc_logs) ===
async function issueDepartmentDocNo(
    supabase: any,
    params: {
        schoolId: string
        departmentId: string
        docPrefix: string
        docDate: string
        subject: string
    }
) {
    const fiscalYear = getThaiFiscalYear(params.docDate)

    const { data: lastLog } = await supabase
        .schema('core')
        .from('department_doc_logs')
        .select('running_no')
        .eq('school_id', params.schoolId)
        .eq('doc_prefix', params.docPrefix)
        .eq('fiscal_year', fiscalYear)
        .order('running_no', { ascending: false })
        .limit(1)
        .maybeSingle()

    const nextRunningNo = (lastLog?.running_no || 0) + 1
    const fullDocNo = `${params.docPrefix}/${String(nextRunningNo).padStart(2, '0')}`

    const { error } = await supabase
        .schema('core')
        .from('department_doc_logs')
        .insert({
            school_id: params.schoolId,
            department_id: params.departmentId,
            fiscal_year: fiscalYear,
            doc_prefix: params.docPrefix,
            running_no: nextRunningNo,
            full_doc_no: fullDocNo,
            doc_date: params.docDate || new Date().toISOString().split('T')[0],
            subject: params.subject
        })

    if (error) throw error
    return fullDocNo
}

// === ฟังก์ชันช่วย: ออกเลขที่คำสั่งโรงเรียน (core.school_order_logs) ===
async function issueSchoolOrderNo(
    supabase: any,
    params: {
        schoolId: string
        orderDate: string
        subject: string
        subdepartmentName: string
        departmentName: string
        ownerName: string
        refProcurementId?: string | null
    }
): Promise<{ logId: string | null; fullOrderNo: string }> {
    const fiscalYear = getThaiFiscalYear(params.orderDate)

    const { data: lastOrder } = await supabase
        .schema('core')
        .from('school_order_logs')
        .select('running_no')
        .eq('school_id', params.schoolId)
        .eq('fiscal_year', fiscalYear)
        .order('running_no', { ascending: false })
        .limit(1)
        .maybeSingle()

    const nextRunningNo = (lastOrder?.running_no || 0) + 1
    const fullOrderNo = `${nextRunningNo}/${fiscalYear}`

    const { data: insertedOrder, error } = await supabase
        .schema('core')
        .from('school_order_logs')
        .insert({
            school_id: params.schoolId,
            fiscal_year: fiscalYear,
            running_no: nextRunningNo,
            full_order_no: fullOrderNo,
            order_date: params.orderDate || new Date().toISOString().split('T')[0],
            subject: params.subject,
            subdepartment_name: params.subdepartmentName,
            department_name: params.departmentName,
            owner_name: params.ownerName,
            ref_procurement_id: params.refProcurementId || null
        })
        .select('id')
        .single()

    if (error) throw error
    return {
        logId: insertedOrder?.id || null,
        fullOrderNo
    }
}