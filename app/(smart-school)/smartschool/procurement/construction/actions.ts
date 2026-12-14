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

function revalidateConstructionPaths() {
    revalidatePath('/smartschool/procurement/construction')
    revalidatePath('/smartschool/procurement/construction/new')
    revalidatePath('/smartschool/print-center')
    revalidatePath('/smartschool/planning')
}

// ============================================================================
// 1. ดึงข้อมูลตั้งต้นสำหรับหน้าเตรียมการจ้างก่อสร้าง / กำหนดราคากลางและ TOR
// ============================================================================

export async function getConstructionPrepData(prepId?: string | null) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) throw new Error('ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้')

        const [projectsRes, activitiesRes, employeesRes, deptsRes, settingsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('projects')
                .select('*')
                .eq('school_id', school.id)
                .order('project_code', { ascending: true }),
            supabase
                .schema('core')
                .from('activities')
                .select('*')
                .eq('school_id', school.id)
                .order('activity_code', { ascending: true }),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', school.id)
                .order('first_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address, director_name')
                .eq('school_id', school.id)
                .maybeSingle()
        ])

        const allDepts = deptsRes.data || []
        const fiscalYear = getThaiFiscalYear()

        // 1. คำนวณเลขที่บันทึกข้อความอัตโนมัติของ "งานพัสดุ"
        const supplyDept = allDepts.find((d: any) =>
            `${d.subdepartment_name || ''} ${d.department_name || ''}`.includes('พัสดุ')
        )
        const supplyDeptId = supplyDept
            ? String(supplyDept.subdepartment_id || supplyDept.department_id || supplyDept.id)
            : 'SUPPLY'
        const supplyPrefix = String(supplyDept?.doc_prefix || supplyDept?.code || 'พด.').trim()

        const { data: lastLog } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .select('running_no, doc_prefix')
            .eq('school_id', school.id)
            .eq('department_id', supplyDeptId)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextRunningNo = (lastLog?.running_no || 0) + 1
        const activePrefix = String(lastLog?.doc_prefix || supplyPrefix).trim()
        const autoDocNo = `${activePrefix} ${String(nextRunningNo).padStart(3, '0')}/${fiscalYear}`

        // 2. คำนวณเลขที่คำสั่งโรงเรียนอัตโนมัติจาก core.school_order_logs
        const { data: lastOrder } = await supabase
            .schema('core')
            .from('school_order_logs')
            .select('running_no')
            .eq('school_id', school.id)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextOrderRunningNo = (lastOrder?.running_no || 0) + 1
        const autoOrderNo = `${String(nextOrderRunningNo).padStart(3, '0')}/${fiscalYear}`

        // กรณีแก้ไข: ดึงข้อมูลเดิมเฉพาะของโรงเรียนที่ล็อกอินอยู่เท่านั้น
        let existingPrep: any = null
        if (prepId) {
            const { data: prepData, error: prepErr } = await supabase
                .schema('core')
                .from('construction_preparations')
                .select('*')
                .eq('id', prepId)
                .eq('school_id', school.id)
                .maybeSingle()

            if (prepErr) throw prepErr
            existingPrep = prepData || null
        }

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: school.address || settingsRes.data?.address || '',
                    director_name: settingsRes.data?.director_name || ''
                },
                schoolSettings: settingsRes.data || null,
                projects: projectsRes.data || [],
                activities: activitiesRes.data || [],
                employees: employeesRes.data || [],
                departments: allDepts,
                existingPrep,
                autoDocInfo: {
                    department_id: supplyDeptId,
                    fiscal_year: fiscalYear,
                    doc_prefix: activePrefix,
                    running_no: nextRunningNo,
                    full_doc_no: autoDocNo
                },
                autoOrderInfo: {
                    fiscal_year: fiscalYear,
                    running_no: nextOrderRunningNo,
                    full_order_no: autoOrderNo
                }
            }
        }
    } catch (error: any) {
        console.error('getConstructionPrepData Error:', error)
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. บันทึกข้อมูลการเตรียมการจ้างก่อสร้าง / กำหนดราคากลางและ TOR
// ============================================================================

export async function saveConstructionPrep(payload: {
    id?: string | null
    schoolId: string
    project_id?: string | null
    activity_id?: string | null
    construction_name: string
    location: string
    reason: string
    budget_estimate: number
    propose_doc_no: string
    propose_date: string
    median_order_no: string
    median_order_date: string
    committee_members: any[]
    officer_emp_code: string
    officer_full_name?: string
    head_officer_emp_code: string
    report_doc_no: string
    report_date: string
    median_price: number
    boq_summary: { item_name: string; amount: number }[]
    boq_file_url: string
    autoDocInfo?: {
        department_id: string
        fiscal_year: number
        doc_prefix: string
        running_no: number
        full_doc_no: string
    }
    autoOrderInfo?: {
        fiscal_year: number
        running_no: number
        full_order_no: string
    }
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        const cleanConstructionName = String(payload.construction_name || '').trim()
        if (!cleanConstructionName) {
            return { success: false, error: 'กรุณาระบุชื่องานก่อสร้าง / รายการปรับปรุงซ่อมแซม' }
        }

        // ตรวจสอบว่า project_id และ activity_id (ถ้ามี) อยู่ในโรงเรียนนี้จริง
        let validProjectId = payload.project_id || null
        let validActivityId = payload.activity_id || null

        if (validActivityId) {
            const { data: actRow } = await supabase
                .schema('core')
                .from('activities')
                .select('id, project_id')
                .eq('id', validActivityId)
                .eq('school_id', targetSchoolId)
                .maybeSingle()

            if (!actRow) {
                validActivityId = null
            } else if (!validProjectId && actRow.project_id) {
                validProjectId = actRow.project_id
            }
        }

        if (validProjectId) {
            const { data: projRow } = await supabase
                .schema('core')
                .from('projects')
                .select('id')
                .eq('id', validProjectId)
                .eq('school_id', targetSchoolId)
                .maybeSingle()

            if (!projRow) {
                validProjectId = null
            }
        }

        const cleanBoqSummary = (Array.isArray(payload.boq_summary) ? payload.boq_summary : [])
            .map(item => ({
                item_name: String(item.item_name || '').trim(),
                amount: round2(item.amount)
            }))
            .filter(item => item.item_name || item.amount > 0)

        const cleanProposeDocNo = String(payload.propose_doc_no || '').trim()
        const cleanMedianOrderNo = String(payload.median_order_no || '').trim()
        const medianPriceVal = round2(payload.median_price)

        const record = {
            school_id: targetSchoolId,
            project_id: validProjectId,
            activity_id: validActivityId,
            construction_name: cleanConstructionName,
            location: String(payload.location || '').trim(),
            reason: String(payload.reason || '').trim(),
            budget_estimate: round2(payload.budget_estimate),
            propose_doc_no: cleanProposeDocNo,
            propose_date: payload.propose_date || null,
            median_order_no: cleanMedianOrderNo,
            median_order_date: payload.median_order_date || null,
            committee_members: Array.isArray(payload.committee_members) ? payload.committee_members : [],
            officer_emp_code: payload.officer_emp_code || null,
            head_officer_emp_code: payload.head_officer_emp_code || null,
            report_doc_no: String(payload.report_doc_no || '').trim(),
            report_date: payload.report_date || null,
            median_price: medianPriceVal,
            boq_summary: cleanBoqSummary,
            boq_file_url: String(payload.boq_file_url || '').trim(),
            status: medianPriceVal > 0 ? 'MEDIAN_APPROVED' : 'DRAFT',
            updated_at: new Date().toISOString()
        }

        let savedId = payload.id || null

        if (!savedId) {
            const { data: inserted, error: insErr } = await supabase
                .schema('core')
                .from('construction_preparations')
                .insert(record)
                .select('id')
                .single()
            if (insErr) throw insErr
            savedId = inserted.id
        } else {
            const { data: updated, error: updErr } = await supabase
                .schema('core')
                .from('construction_preparations')
                .update(record)
                .eq('id', savedId)
                .eq('school_id', targetSchoolId)
                .select('id')
                .maybeSingle()

            if (updErr) throw updErr
            if (!updated) {
                return { success: false, error: 'ไม่พบรายการเตรียมการจ้างก่อสร้างในสถานศึกษาของคุณ' }
            }
        }

        // 1) ลงทะเบียนเลขที่บันทึกข้อความงานพัสดุ (ป้องกันการบันทึกเลขซ้ำ)
        if (payload.autoDocInfo && cleanProposeDocNo === payload.autoDocInfo.full_doc_no) {
            const { data: dupDoc } = await supabase
                .schema('core')
                .from('department_doc_logs')
                .select('id')
                .eq('school_id', targetSchoolId)
                .eq('department_id', payload.autoDocInfo.department_id)
                .eq('fiscal_year', payload.autoDocInfo.fiscal_year)
                .eq('full_doc_no', cleanProposeDocNo)
                .limit(1)
                .maybeSingle()

            if (!dupDoc) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: targetSchoolId,
                    department_id: payload.autoDocInfo.department_id,
                    fiscal_year: payload.autoDocInfo.fiscal_year,
                    doc_prefix: payload.autoDocInfo.doc_prefix,
                    running_no: payload.autoDocInfo.running_no,
                    full_doc_no: cleanProposeDocNo,
                    doc_date: payload.propose_date || new Date().toISOString().split('T')[0],
                    subject: `ขอแต่งตั้งคณะกรรมการกำหนดราคากลางและกำหนด TOR งาน${cleanConstructionName}`
                })
            }
        }

        // 2) ลงทะเบียนเลขที่คำสั่งโรงเรียนอัตโนมัติ (ป้องกันการบันทึกเลขซ้ำ)
        if (payload.autoOrderInfo && cleanMedianOrderNo === payload.autoOrderInfo.full_order_no) {
            const { data: dupOrder } = await supabase
                .schema('core')
                .from('school_order_logs')
                .select('id')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', payload.autoOrderInfo.fiscal_year)
                .eq('full_order_no', cleanMedianOrderNo)
                .limit(1)
                .maybeSingle()

            if (!dupOrder) {
                await supabase.schema('core').from('school_order_logs').insert({
                    school_id: targetSchoolId,
                    fiscal_year: payload.autoOrderInfo.fiscal_year,
                    running_no: payload.autoOrderInfo.running_no,
                    full_order_no: cleanMedianOrderNo,
                    order_date: payload.median_order_date || new Date().toISOString().split('T')[0],
                    subject: `แต่งตั้งคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR) งาน${cleanConstructionName}`,
                    subdepartment_name: 'งานพัสดุ',
                    department_name: 'กลุ่มบริหารงบประมาณ',
                    owner_name: String(payload.officer_full_name || 'เจ้าหน้าที่พัสดุ').trim()
                })
            }
        }

        revalidateConstructionPaths()
        return { success: true, id: savedId }
    } catch (error: any) {
        console.error('saveConstructionPrep Error:', error)
        return { success: false, error: error.message }
    }
}