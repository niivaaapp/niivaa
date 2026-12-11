'use server'

import { createClient } from '@/utils/supabase/server'

export async function getConstructionPrepData(prepId?: string | null) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('*').limit(1)
        const school = schools?.[0] || null
        if (!school) throw new Error('ไม่พบข้อมูลโรงเรียน')

        const [projectsRes, activitiesRes, employeesRes, deptsRes, settingsRes] = await Promise.all([
            supabase.schema('core').from('projects').select('*').eq('school_id', school.id).order('project_code', { ascending: true }),
            supabase.schema('core').from('activities').select('*').eq('school_id', school.id).order('activity_code', { ascending: true }),
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id).order('first_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id),
            supabase.schema('core').from('school_settings').select('educational_service_area').eq('school_id', school.id).maybeSingle()
        ])

        const allDepts = deptsRes.data || []
        const now = new Date()
        const fiscalYear = (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543

        // 1. คำนวณเลขที่บันทึกข้อความอัตโนมัติของ "งานพัสดุ"
        const supplyDept = allDepts.find((d: any) =>
            (d.subdepartment_name || d.department_name || '').includes('พัสดุ')
        )
        const supplyDeptId = supplyDept ? String(supplyDept.subdepartment_id || supplyDept.id) : 'SUPPLY'
        const supplyPrefix = supplyDept?.doc_prefix || supplyDept?.code || 'พด.'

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
        const activePrefix = lastLog?.doc_prefix || supplyPrefix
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

        // กรณีแก้ไข: ดึงข้อมูลเดิม
        let existingPrep: any = null
        if (prepId) {
            const { data: prepData } = await supabase
                .schema('core')
                .from('construction_preparations')
                .select('*')
                .eq('id', prepId)
                .maybeSingle()
            existingPrep = prepData
        }

        return {
            success: true,
            data: {
                school,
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
        const record = {
            school_id: payload.schoolId,
            project_id: payload.project_id || null,
            activity_id: payload.activity_id || null,
            construction_name: payload.construction_name,
            location: payload.location || '',
            reason: payload.reason || '',
            budget_estimate: Number(payload.budget_estimate) || 0,
            propose_doc_no: payload.propose_doc_no || '',
            propose_date: payload.propose_date || null,
            median_order_no: payload.median_order_no || '',
            median_order_date: payload.median_order_date || null,
            committee_members: payload.committee_members || [],
            officer_emp_code: payload.officer_emp_code || null,
            head_officer_emp_code: payload.head_officer_emp_code || null,
            report_doc_no: payload.report_doc_no || '',
            report_date: payload.report_date || null,
            median_price: Number(payload.median_price) || 0,
            boq_summary: payload.boq_summary || [],
            boq_file_url: payload.boq_file_url || '',
            status: Number(payload.median_price) > 0 ? 'MEDIAN_APPROVED' : 'DRAFT',
            updated_at: new Date().toISOString()
        }

        let savedId = payload.id

        if (!savedId) {
            const { data: inserted, error: insErr } = await supabase
                .schema('core')
                .from('construction_preparations')
                .insert(record)
                .select('id')
                .single()
            if (insErr) throw insErr
            savedId = inserted.id

            // 1) ลงทะเบียนเลขที่บันทึกข้อความงานพัสดุ
            if (payload.autoDocInfo && payload.propose_doc_no === payload.autoDocInfo.full_doc_no) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: payload.schoolId,
                    department_id: payload.autoDocInfo.department_id,
                    fiscal_year: payload.autoDocInfo.fiscal_year,
                    doc_prefix: payload.autoDocInfo.doc_prefix,
                    running_no: payload.autoDocInfo.running_no,
                    full_doc_no: payload.autoDocInfo.full_doc_no,
                    doc_date: payload.propose_date || new Date().toISOString().split('T')[0],
                    subject: `ขอแต่งตั้งคณะกรรมการกำหนดราคากลางและกำหนด TOR งาน${payload.construction_name}`
                })
            }

            // 2) ลงทะเบียนเลขที่คำสั่งโรงเรียนอัตโนมัติ (กลุ่มบริหารงบประมาณ / งานพัสดุ)
            if (payload.autoOrderInfo && payload.median_order_no === payload.autoOrderInfo.full_order_no) {
                await supabase.schema('core').from('school_order_logs').insert({
                    school_id: payload.schoolId,
                    fiscal_year: payload.autoOrderInfo.fiscal_year,
                    running_no: payload.autoOrderInfo.running_no,
                    full_order_no: payload.autoOrderInfo.full_order_no,
                    order_date: payload.median_order_date || new Date().toISOString().split('T')[0],
                    subject: `แต่งตั้งคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR) งาน${payload.construction_name}`,
                    subdepartment_name: 'งานพัสดุ',
                    department_name: 'กลุ่มบริหารงบประมาณ',
                    owner_name: payload.officer_full_name || 'เจ้าหน้าที่พัสดุ'
                })
            }
        } else {
            const { error: updErr } = await supabase
                .schema('core')
                .from('construction_preparations')
                .update(record)
                .eq('id', savedId)
            if (updErr) throw updErr
        }

        return { success: true, id: savedId }
    } catch (error: any) {
        console.error('saveConstructionPrep Error:', error)
        return { success: false, error: error.message }
    }
}