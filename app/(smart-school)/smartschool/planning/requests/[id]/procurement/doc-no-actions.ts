'use server'

import { createClient } from '@/utils/supabase/server'

export interface ProcurementAutoDocInfo {
    affiliation: string
    department_id: string
    subdepartment_id: string
    subdepartment_name: string
    doc_prefix: string
    fiscal_year: number
    running_no: number
    full_doc_no: string
    is_registered: boolean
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

function findProcurementSubDept(departments: any[]) {
    const list = departments || []
    // 1) เจาะจง "งานพัสดุ" ที่อยู่ใน "กลุ่มบริหารงบประมาณ" (D03 / งปม.)
    const exact = list.find((d: any) => {
        const subText = `${d.subdepartment_name || ''} ${d.subdepartment_role_name || ''}`
        const deptText = `${d.department_name || ''} ${d.department_id || ''} ${d.doc_prefix || ''}`
        return subText.includes('พัสดุ') && (deptText.includes('งบประมาณ') || deptText.includes('งปม') || String(d.department_id || '').toUpperCase() === 'D03')
    })
    if (exact) return exact

    // 2) สำรอง: ค้นหางานย่อยที่มีคำว่า "พัสดุ"
    const bySub = list.find((d: any) =>
        `${d.subdepartment_name || ''} ${d.subdepartment_role_name || ''}`.includes('พัสดุ')
    )
    if (bySub) return bySub

    // 3) สำรอง: ค้นหากลุ่มบริหารงบประมาณ
    return (
        list.find((d: any) =>
            `${d.department_name || ''} ${d.doc_prefix || ''}`.includes('งบประมาณ') ||
            String(d.doc_prefix || '').includes('งปม')
        ) || null
    )
}

/**
 * 1. ดึงชื่อสำนักงานเขตพื้นที่ + เลขที่บันทึกข้อความอัตโนมัติของ "งานพัสดุ กลุ่มบริหารงบประมาณ"
 */
export async function getProcurementHeaderAndDocNo(params: {
    schoolId: string
    docDate?: string | null
    subjectKey?: string
}): Promise<{ success: boolean; data?: ProcurementAutoDocInfo; error?: string }> {
    const supabase = await createClient()
    try {
        const [settingsRes, deptsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('educational_service_area')
                .eq('school_id', params.schoolId)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('departments')
                .select('department_id, department_name, subdepartment_id, subdepartment_name, subdepartment_role_name, doc_prefix')
                .eq('school_id', params.schoolId)
        ])

        const affiliation = String(settingsRes.data?.educational_service_area || '').trim()
        const fiscalYear = getThaiFiscalYear(params.docDate)
        const procDept = findProcurementSubDept(deptsRes.data || [])

        if (!procDept) {
            return {
                success: true,
                data: {
                    affiliation,
                    department_id: 'D03',
                    subdepartment_id: '',
                    subdepartment_name: 'งานพัสดุ',
                    doc_prefix: 'งปม.',
                    fiscal_year: fiscalYear,
                    running_no: 1,
                    full_doc_no: `งปม. 001/${fiscalYear}`,
                    is_registered: false
                }
            }
        }

        const prefix = String(procDept.doc_prefix || procDept.department_id || 'งปม.').trim()

        // หากเคยลงทะเบียนเลขหนังสือของเอกสารชุดนี้ไว้แล้ว ให้ดึงเลขเดิมกลับมาแสดงทันที
        if (params.subjectKey) {
            const { data: existingLog } = await supabase
                .schema('core')
                .from('department_doc_logs')
                .select('running_no, full_doc_no, fiscal_year, doc_prefix')
                .eq('school_id', params.schoolId)
                .eq('department_id', procDept.department_id)
                .eq('subject', params.subjectKey)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle()

            if (existingLog?.full_doc_no) {
                return {
                    success: true,
                    data: {
                        affiliation,
                        department_id: procDept.department_id,
                        subdepartment_id: String(procDept.subdepartment_id || ''),
                        subdepartment_name: String(procDept.subdepartment_name || 'งานพัสดุ'),
                        doc_prefix: existingLog.doc_prefix || prefix,
                        fiscal_year: Number(existingLog.fiscal_year || fiscalYear),
                        running_no: Number(existingLog.running_no || 1),
                        full_doc_no: existingLog.full_doc_no,
                        is_registered: true
                    }
                }
            }
        }

        // ดึงเลขรันล่าสุดของกลุ่มบริหารงบประมาณในปีงบประมาณเดียวกัน + 1
        const { data: lastLog } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .select('running_no')
            .eq('school_id', params.schoolId)
            .eq('department_id', procDept.department_id)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextRunning = (lastLog?.running_no || 0) + 1
        const fullDocNo = `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`

        return {
            success: true,
            data: {
                affiliation,
                department_id: procDept.department_id,
                subdepartment_id: String(procDept.subdepartment_id || ''),
                subdepartment_name: String(procDept.subdepartment_name || 'งานพัสดุ'),
                doc_prefix: prefix,
                fiscal_year: fiscalYear,
                running_no: nextRunning,
                full_doc_no: fullDocNo,
                is_registered: false
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

/**
 * 2. บันทึกออกเลขที่บันทึกข้อความของ "งานพัสดุ" ลง core.department_doc_logs
 */
export async function registerProcurementDocNo(payload: {
    schoolId: string
    departmentId: string
    docPrefix: string
    docDate: string
    customFullDocNo?: string
    subject: string
}) {
    const supabase = await createClient()
    try {
        const fiscalYear = getThaiFiscalYear(payload.docDate)

        // ตรวจซ้ำว่าเอกสารนี้เคยลงทะเบียนแล้วหรือไม่
        const { data: dupLog } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .select('full_doc_no, running_no')
            .eq('school_id', payload.schoolId)
            .eq('department_id', payload.departmentId)
            .eq('subject', payload.subject)
            .limit(1)
            .maybeSingle()

        if (dupLog?.full_doc_no) {
            return { success: true, fullDocNo: dupLog.full_doc_no, runningNo: dupLog.running_no, alreadyExisted: true }
        }

        // อ่าน running_no ล่าสุดก่อน Insert เพื่อกันเลขชน unique_doc_running
        const { data: lastLog } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .select('running_no')
            .eq('school_id', payload.schoolId)
            .eq('department_id', payload.departmentId)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextRunning = (lastLog?.running_no || 0) + 1
        const prefix = String(payload.docPrefix || 'งปม.').trim()
        const fullDocNo = payload.customFullDocNo?.trim() || `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`

        const { error: insErr } = await supabase
            .schema('core')
            .from('department_doc_logs')
            .insert({
                school_id: payload.schoolId,
                department_id: payload.departmentId,
                fiscal_year: fiscalYear,
                doc_prefix: prefix,
                running_no: nextRunning,
                full_doc_no: fullDocNo,
                doc_date: payload.docDate,
                subject: payload.subject
            })

        if (insErr) throw insErr

        return { success: true, fullDocNo, runningNo: nextRunning, alreadyExisted: false }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}