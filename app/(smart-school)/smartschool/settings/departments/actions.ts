'use server'

import { createClient } from '@/utils/supabase/server'

const cleanCell = (val: unknown): string => {
    if (val === undefined || val === null) return ''
    const str = String(val).trim()
    return str === 'undefined' || str === 'null' ? '' : str
}

// Auto-generate doc_prefix จาก subdepartment_id (หรือ department_id) กรณีไม่ได้ระบุมาในไฟล์
function generateDocPrefix(subdepartmentId: string, departmentId: string): string {
    const sub = subdepartmentId.trim().toUpperCase()
    const dept = departmentId.trim().toUpperCase()

    const prefixMap: Record<string, string> = {
        S01: 'วก.',
        D01: 'วก.',
        S02: 'ทป.',
        D02: 'ทป.',
        S03: 'งปม.',
        D03: 'งปม.',
        S04: 'บค.',
        D04: 'บค.'
    }

    const headKey = sub.slice(0, 3) || dept.slice(0, 3)
    const basePrefix = prefixMap[headKey] || ''
    if (!basePrefix) return ''

    const dashIdx = sub.indexOf('-')
    const numPart = dashIdx !== -1 ? sub.slice(dashIdx + 1).trim() : ''
    return `${basePrefix}${numPart}`
}

// 1. ฟังก์ชันนำเข้าจาก Excel (รองรับ doc_prefix + auto-generate สำรอง)
export async function importDepartmentData(jsonData: any[]) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id').limit(1)
        const school_id = schools?.[0]?.id
        if (!school_id) throw new Error('ไม่พบรหัสสถานศึกษาในระบบ')

        const headerNoiseWords = new Set(['department_id', 'รหัสกลุ่มบริหาร'])

        const departmentsToInsert = (jsonData || [])
            .map(row => {
                const department_id = cleanCell(row.department_id)
                const subdepartment_id = cleanCell(row.subdepartment_id)
                const rawDocPrefix = cleanCell(row.doc_prefix)
                const doc_prefix = rawDocPrefix || generateDocPrefix(subdepartment_id, department_id)

                return {
                    school_id,
                    department_id,
                    department_name: cleanCell(row.department_name),
                    subdepartment_id,
                    subdepartment_name: cleanCell(row.subdepartment_name),
                    subdepartment_role_id: cleanCell(row.subdepartment_role_id),
                    subdepartment_role_name: cleanCell(row.subdepartment_role_name),
                    doc_prefix: doc_prefix || null
                }
            })
            .filter(dept =>
                dept.department_id !== '' &&
                !headerNoiseWords.has(dept.department_id.toLowerCase()) &&
                dept.subdepartment_name !== ''
            )

        if (departmentsToInsert.length === 0) {
            throw new Error('ไม่พบข้อมูลที่ถูกต้องในไฟล์ (ตรวจสอบว่าข้อมูลเริ่มที่แถวที่ 3)')
        }

        // ตรวจเช็กข้อมูลซ้ำในไฟล์ก่อนลบของเดิม เพื่อป้องกันข้อมูลเดิมหายหาก Insert ไม่ผ่าน
        const seenRoleIds = new Set<string>()
        const duplicateRoles: string[] = []
        departmentsToInsert.forEach(d => {
            if (d.subdepartment_role_id) {
                if (seenRoleIds.has(d.subdepartment_role_id)) duplicateRoles.push(d.subdepartment_role_id)
                seenRoleIds.add(d.subdepartment_role_id)
            }
        })
        if (duplicateRoles.length > 0) {
            throw new Error(`พบรหัสบทบาทหน้าที่ (subdepartment_role_id) ซ้ำในไฟล์: ${Array.from(new Set(duplicateRoles)).join(', ')}`)
        }

        const { error: delError } = await supabase
            .schema('core')
            .from('departments')
            .delete()
            .eq('school_id', school_id)
        if (delError) throw delError

        const { error: insertError } = await supabase
            .schema('core')
            .from('departments')
            .insert(departmentsToInsert)
        if (insertError) throw insertError

        return {
            success: true,
            message: `นำเข้าโครงสร้างหน่วยงานสำเร็จจำนวน ${departmentsToInsert.length} รายการ`
        }
    } catch (error: any) {
        return { success: false, message: error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' }
    }
}

// 2. ดึงข้อมูลโครงสร้างทั้งหมด (สำหรับแสดงในตาราง)
export async function getDepartments(searchQuery: string = '') {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id').limit(1)
        const school_id = schools?.[0]?.id
        if (!school_id) return []

        let query = supabase
            .schema('core')
            .from('departments')
            .select('*')
            .eq('school_id', school_id)
            .order('department_id', { ascending: true })
            .order('subdepartment_id', { ascending: true })
            .order('subdepartment_role_id', { ascending: true })

        if (searchQuery) {
            query = query.or(
                `department_name.ilike.%${searchQuery}%,subdepartment_name.ilike.%${searchQuery}%,subdepartment_role_name.ilike.%${searchQuery}%,doc_prefix.ilike.%${searchQuery}%`
            )
        }

        const { data, error } = await query
        if (error) throw error
        return data || []
    } catch (error) {
        console.error('Get Departments Error:', error)
        return []
    }
}

// 3. บันทึกข้อมูลทีละรายการ (เพิ่ม / แก้ไข)
export async function saveDepartment(departmentData: any) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id').limit(1)
        const school_id = schools?.[0]?.id
        if (!school_id) throw new Error('ไม่พบข้อมูลสถานศึกษา')

        const subId = cleanCell(departmentData.subdepartment_id)
        const deptId = cleanCell(departmentData.department_id)
        const rawPrefix = cleanCell(departmentData.doc_prefix)

        const dataToSave = {
            ...departmentData,
            school_id,
            doc_prefix: rawPrefix || generateDocPrefix(subId, deptId) || null
        }

        if (dataToSave.id) {
            const { error } = await supabase
                .schema('core')
                .from('departments')
                .update(dataToSave)
                .eq('id', dataToSave.id)
            if (error) throw error
        } else {
            const { error } = await supabase.schema('core').from('departments').insert([dataToSave])
            if (error) throw error
        }
        return { success: true, message: 'บันทึกข้อมูลสำเร็จ' }
    } catch (error: any) {
        console.error('Save Department Error:', error)
        if (error.code === '23505') {
            return { success: false, message: 'รหัสหน้าที่ (Role ID) นี้ซ้ำกับที่มีอยู่ในระบบแล้ว กรุณาเปลี่ยนรหัสใหม่' }
        }
        return { success: false, message: error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' }
    }
}

// 4. ลบข้อมูล
export async function deleteDepartment(id: string) {
    const supabase = await createClient()
    try {
        const { error } = await supabase.schema('core').from('departments').delete().eq('id', id)
        if (error) throw error
        return { success: true, message: 'ลบข้อมูลสำเร็จ' }
    } catch (error: any) {
        console.error('Delete Department Error:', error)
        return { success: false, message: 'เกิดข้อผิดพลาดในการลบข้อมูล' }
    }
}