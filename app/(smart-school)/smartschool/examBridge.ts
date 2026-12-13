'use server'

import { createClient } from '@/utils/supabase/server'

export interface SmartExamSchoolContext {
    isLinkedToSchool: boolean
    userId: string
    schoolId: string | null
    schoolName: string
    academicYear: string
    empCode: string | null
    teacherName: string
    systemRole: string // 'Admin' | 'Director' | 'Academic' | 'User'
}

/** ตรวจสอบว่า user_id ที่ล็อกอินอยู่ผูกกับโรงเรียนใดใน SmartSchool */
export async function getSmartExamSchoolContext(): Promise<SmartExamSchoolContext | null> {
    const supabase = await createClient()
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null
    let empCode: string | null = null
    let teacherName = user.email || 'ครูผู้สอน'
    let systemRole = 'User'

    // 1) ค้นหาจากตารางบุคลากร core.employees ด้วย user_id หรือ email
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id, emp_code, prefix, first_name, last_name, system_role')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        schoolId = empByUid.school_id
        empCode = empByUid.emp_code
        teacherName = `${empByUid.prefix || ''}${empByUid.first_name || ''} ${empByUid.last_name || ''}`.trim()
        systemRole = empByUid.system_role || 'User'
    } else if (user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id, emp_code, prefix, first_name, last_name, system_role')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()

        if (empByEmail?.school_id) {
            schoolId = empByEmail.school_id
            empCode = empByEmail.emp_code
            teacherName = `${empByEmail.prefix || ''}${empByEmail.first_name || ''} ${empByEmail.last_name || ''}`.trim()
            systemRole = empByEmail.system_role || 'User'
        }
    }

    // 2) หากเป็นผู้สร้าง/เจ้าของโรงเรียน (owner_id)
    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('id')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        if (ownedSchool?.id) {
            schoolId = ownedSchool.id
            systemRole = 'Admin'
        }
    }

    if (!schoolId) {
        return {
            isLinkedToSchool: false,
            userId: user.id,
            schoolId: null,
            schoolName: '',
            academicYear: String(new Date().getFullYear() + 543),
            empCode: null,
            teacherName,
            systemRole: 'User'
        }
    }

    const { data: settings } = await supabase
        .schema('core')
        .from('school_settings')
        .select('school_name, academic_year')
        .eq('school_id', schoolId)
        .maybeSingle()

    return {
        isLinkedToSchool: true,
        userId: user.id,
        schoolId,
        schoolName: settings?.school_name || 'สถานศึกษา',
        academicYear: String(settings?.academic_year || new Date().getFullYear() + 543),
        empCode,
        teacherName,
        systemRole
    }
}

/** ดึงรายชื่อนักเรียนจาก SmartSchool (core.academic_students) เพื่อนำไปสร้างตารางคะแนน ปพ.5 ใน SmartExam */
export async function getStudentsForPorPor5(params: {
    gradeLevel: string
    roomNo: number
    academicYear?: string
}) {
    const supabase = await createClient()
    const ctx = await getSmartExamSchoolContext()
    if (!ctx?.isLinkedToSchool || !ctx.schoolId) {
        return { success: false, error: 'บัญชีนี้ยังไม่ได้ผูกกับสถานศึกษาใน SmartSchool', students: [] }
    }

    const targetYear = params.academicYear || ctx.academicYear

    const { data, error } = await supabase
        .schema('core')
        .from('academic_students')
        .select('id, student_code, seat_no, prefix, first_name, last_name, gender')
        .eq('school_id', ctx.schoolId)
        .eq('academic_year', targetYear)
        .eq('grade_level', params.gradeLevel)
        .eq('room_no', Number(params.roomNo))
        .eq('status', 'ACTIVE')
        .order('seat_no', { ascending: true })

    if (error) {
        return { success: false, error: error.message, students: [] }
    }

    return {
        success: true,
        schoolName: ctx.schoolName,
        academicYear: targetYear,
        students: (data || []).map((st: any) => ({
            academic_student_id: st.id,
            student_code: st.student_code || '',
            seat_no: st.seat_no,
            full_name: `${st.prefix || ''}${st.first_name || ''} ${st.last_name || ''}`.trim(),
            gender: st.gender || ''
        }))
    }
}