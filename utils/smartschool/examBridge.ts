'use server'

import { createClient } from '@/utils/supabase/server'

export interface UnifiedOrgContext {
    userId: string
    isLinkedToSchool: boolean
    schoolId: string | null
    orgId: string | null
    schoolName: string
    academicYear: string
    empCode: string | null
    teacherName: string
    systemRole: string
}

/** 1. ดึงบริบทองค์กรและโรงเรียนของผู้ใช้งานปัจจุบัน (ใช้ร่วมกันทุกแอป) */
export async function getUnifiedOrgContext(): Promise<UnifiedOrgContext | null> {
    const supabase = await createClient()
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null
    let empCode: string | null = null
    let teacherName = user.email || 'ผู้ใช้งาน'
    let systemRole = 'User'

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
            userId: user.id,
            isLinkedToSchool: false,
            schoolId: null,
            orgId: null,
            schoolName: '',
            academicYear: String(new Date().getFullYear() + 543),
            empCode: null,
            teacherName,
            systemRole: 'User'
        }
    }

    const [schoolRes, settingsRes] = await Promise.all([
        supabase.schema('core').from('schools').select('id, name, org_id').eq('id', schoolId).maybeSingle(),
        supabase.schema('core').from('school_settings').select('school_name, academic_year').eq('school_id', schoolId).maybeSingle()
    ])

    return {
        userId: user.id,
        isLinkedToSchool: true,
        schoolId,
        orgId: schoolRes.data?.org_id || null,
        schoolName: settingsRes.data?.school_name || schoolRes.data?.name || 'สถานศึกษา',
        academicYear: String(settingsRes.data?.academic_year || new Date().getFullYear() + 543),
        empCode,
        teacherName,
        systemRole
    }
}

/** 2. นำเข้ารายชื่อนักเรียนจาก SmartSchool (core.academic_students) เข้าตาราง ปพ.5 (public.student_grades) */
export async function syncStudentsToPorPor5Gradebook(params: {
    gradebookId: string
    gradeLevel: string
    roomNo: number
    academicYear?: string
}) {
    const supabase = await createClient()
    const ctx = await getUnifiedOrgContext()
    if (!ctx?.isLinkedToSchool || !ctx.schoolId) {
        return { success: false, error: 'บัญชีนี้ยังไม่ได้ผูกกับสถานศึกษาใน SmartSchool' }
    }

    const targetYear = params.academicYear || ctx.academicYear

    const { data: students, error: stuErr } = await supabase
        .schema('core')
        .from('academic_students')
        .select('id, student_code, seat_no, prefix, first_name, last_name')
        .eq('school_id', ctx.schoolId)
        .eq('academic_year', targetYear)
        .eq('grade_level', params.gradeLevel)
        .eq('room_no', Number(params.roomNo))
        .eq('status', 'ACTIVE')
        .order('seat_no', { ascending: true })

    if (stuErr) return { success: false, error: stuErr.message }
    if (!students || students.length === 0) {
        return {
            success: false,
            error: `ไม่พบรายชื่อนักเรียนชั้น ${params.gradeLevel}/${params.roomNo} ปีการศึกษา ${targetYear} ในระบบทะเบียนนักเรียน`
        }
    }

    await supabase
        .from('gradebooks')
        .update({
            school_id: ctx.schoolId,
            org_id: ctx.orgId,
            academic_year: targetYear,
            grade_level: params.gradeLevel,
            room_no: Number(params.roomNo)
        })
        .eq('id', params.gradebookId)

    const gradeRows = students.map((st: any) => ({
        gradebook_id: params.gradebookId,
        academic_student_id: st.id,
        student_code: st.student_code || `NO-${st.seat_no}`,
        student_name: `${st.prefix || ''}${st.first_name || ''} ${st.last_name || ''}`.trim(),
        order_number: Number(st.seat_no) || 1
    }))

    const { error: upsertErr } = await supabase
        .from('student_grades')
        .upsert(gradeRows, { onConflict: 'gradebook_id,student_code' })

    if (upsertErr) return { success: false, error: upsertErr.message }

    return {
        success: true,
        syncedCount: gradeRows.length,
        schoolName: ctx.schoolName
    }
}

/** 3. ดึงสรุปผลวัดและประเมินผลจาก SmartExam มาแสดงในหน้างานวิชาการของ SmartSchool */
export async function getSchoolAssessmentSummary() {
    const supabase = await createClient()
    const ctx = await getUnifiedOrgContext()
    if (!ctx?.isLinkedToSchool || !ctx.schoolId) {
        return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }
    }

    const [examsRes, sessionsRes, gradebooksRes] = await Promise.all([
        supabase
            .from('exams')
            .select('id, title, subject_category, education_level, total_score, author_name, grade_level, room_no, created_at')
            .eq('school_id', ctx.schoolId)
            .order('created_at', { ascending: false }),
        supabase
            .from('exam_sessions')
            .select('id, session_name, start_time, end_time, status, grade_level, room_no')
            .eq('school_id', ctx.schoolId)
            .order('start_time', { ascending: false }),
        supabase
            .from('gradebooks')
            .select('*')
            .eq('school_id', ctx.schoolId)
            .order('created_at', { ascending: false })
    ])

    return {
        success: true,
        data: {
            context: ctx,
            exams: examsRes.data || [],
            sessions: sessionsRes.data || [],
            gradebooks: gradebooksRes.data || []
        }
    }
}