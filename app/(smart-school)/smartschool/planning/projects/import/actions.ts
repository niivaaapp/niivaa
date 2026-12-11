'use server'

import { createClient } from '@/utils/supabase/server'

const cleanStr = (val: unknown): string => {
    if (val === undefined || val === null) return ''
    const s = String(val).trim()
    return s === 'undefined' || s === 'null' ? '' : s
}

const parseBudget = (val: unknown): number => {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0
    const cleaned = cleanStr(val).replace(/,/g, '').replace(/[^\d.-]/g, '')
    const num = parseFloat(cleaned)
    return Number.isFinite(num) ? num : 0
}

// แปลงวันที่จาก Excel (Serial Number, YYYY-MM-DD, DD/MM/YYYY ทั้ง ค.ศ. และ พ.ศ.) เป็น YYYY-MM-DD
const parseDate = (val: unknown): string | null => {
    if (val === undefined || val === null || val === '') return null

    if (typeof val === 'number' && Number.isFinite(val)) {
        const utcMs = Math.round((val - 25569) * 86400 * 1000)
        const d = new Date(utcMs)
        return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0]
    }

    const s = cleanStr(val)
    if (!s) return null

    // รูปแบบ YYYY-MM-DD หรือ YYYY/MM/DD (รองรับ พ.ศ. เช่น 2569-11-19)
    const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
    if (isoMatch) {
        let year = Number(isoMatch[1])
        if (year > 2400) year -= 543
        const month = String(Number(isoMatch[2])).padStart(2, '0')
        const day = String(Number(isoMatch[3])).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    // รูปแบบ DD/MM/YYYY หรือ DD-MM-YYYY (รองรับ พ.ศ. เช่น 19/11/2569)
    const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)
    if (dmyMatch) {
        let year = Number(dmyMatch[3])
        if (year > 2400) year -= 543
        const month = String(Number(dmyMatch[2])).padStart(2, '0')
        const day = String(Number(dmyMatch[1])).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    return null
}

export async function importPlanData(jsonData: any[]) {
    const supabase = await createClient()

    try {
        // 1. ตรวจสอบ School ID
        const { data: schools, error: schoolError } = await supabase
            .schema('core')
            .from('schools')
            .select('id')
            .limit(1)
        if (schoolError) throw schoolError

        const school_id = schools?.[0]?.id
        if (!school_id) throw new Error('ไม่พบข้อมูลสถานศึกษา กรุณาตั้งค่าโรงเรียนก่อน')

        if (!jsonData || jsonData.length === 0) {
            throw new Error('ไม่พบข้อมูลที่ถูกต้องในไฟล์ Excel')
        }

        const defaultFiscalYear = new Date().getFullYear() + 543

        // 2. สกัดข้อมูลโครงการแบบไม่ซ้ำกัน (Unique Projects)
        const uniqueProjectsMap = new Map<string, any>()

        for (const row of jsonData) {
            const projectCode = cleanStr(row['projects.id'] ?? row['project_code'])
            if (!projectCode) continue

            if (!uniqueProjectsMap.has(projectCode)) {
                const fiscalYearRaw = parseInt(cleanStr(row['fiscal_year']), 10)
                uniqueProjectsMap.set(projectCode, {
                    school_id,
                    fiscal_year: Number.isFinite(fiscalYearRaw) ? fiscalYearRaw : defaultFiscalYear,
                    department_id: cleanStr(row['department_id']) || null,
                    project_code: projectCode,
                    project_name: cleanStr(row['projects.name'] ?? row['project_name']) || projectCode,
                    status: 'DRAFT'
                })
            }
        }

        const projectsToInsert = Array.from(uniqueProjectsMap.values())
        if (projectsToInsert.length === 0) {
            throw new Error('ไม่พบรหัสโครงการ (projects.id) ในไฟล์')
        }

        // 3. บันทึกข้อมูลโครงการ (Upsert)
        const { data: insertedProjects, error: projectInsertError } = await supabase
            .schema('core')
            .from('projects')
            .upsert(projectsToInsert, { onConflict: 'school_id, project_code' })
            .select('id, project_code')

        if (projectInsertError) {
            throw new Error('บันทึกข้อมูลโครงการล้มเหลว: ' + projectInsertError.message)
        }

        const projectUuidMap = new Map<string, string>()
        ;(insertedProjects || []).forEach((p: any) => projectUuidMap.set(p.project_code, p.id))

        // 4. เตรียมข้อมูลกิจกรรม (ตัดซ้ำด้วย Map ป้องกัน Error กรณี activity_code ซ้ำในไฟล์เดียว)
        const uniqueActivitiesMap = new Map<string, any>()

        for (const row of jsonData) {
            const projectCode = cleanStr(row['projects.id'] ?? row['project_code'])
            const activityCode = cleanStr(row['activity.id'] ?? row['activity_code'])
            const projectId = projectUuidMap.get(projectCode)

            if (!projectId || !activityCode) continue

            const subDeptId = cleanStr(row['subdepartment_id'] ?? row['sub_department_id'])
            const empCode = cleanStr(row['emp_code'])

            uniqueActivitiesMap.set(activityCode, {
                school_id,
                project_id: projectId,
                activity_code: activityCode,
                activity_name: cleanStr(row['activity.name'] ?? row['activity_name']) || activityCode,
                subdepartment_id: subDeptId || null,
                emp_code: empCode || null,
                objective: cleanStr(row['objective']) || null,
                budget_allocated: parseBudget(row['budget_allocated']),
                fund_type: cleanStr(row['fund_type']) || null,
                start_date: parseDate(row['start_date']),
                end_date: parseDate(row['end_date']),
                status: 'PENDING'
            })
        }

        const activitiesToInsert = Array.from(uniqueActivitiesMap.values())
        if (activitiesToInsert.length === 0) {
            throw new Error('ไม่พบข้อมูลกิจกรรม (activity.id) ที่สมบูรณ์ในไฟล์')
        }

        // 5. บันทึกข้อมูลกิจกรรม (Upsert)
        const { error: activityInsertError } = await supabase
            .schema('core')
            .from('activities')
            .upsert(activitiesToInsert, { onConflict: 'school_id, activity_code' })

        if (activityInsertError) {
            throw new Error('บันทึกข้อมูลกิจกรรมล้มเหลว: ' + activityInsertError.message)
        }

        return {
            success: true,
            message: `นำเข้าข้อมูลสำเร็จ: โครงการ ${projectsToInsert.length} รายการ, กิจกรรม ${activitiesToInsert.length} รายการ`
        }
    } catch (error: any) {
        console.error('Import Plan Error:', error)
        return {
            success: false,
            message: error.message || 'เกิดข้อผิดพลาดไม่ทราบสาเหตุ'
        }
    }
}