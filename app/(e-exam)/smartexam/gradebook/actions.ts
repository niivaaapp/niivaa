'use server'

import { createClient } from '@/utils/supabase/server'

export interface SmartSchoolStudentItem {
    id: string
    school_id: string
    academic_year: string
    grade_level: string
    room_no: number
    seat_no: number
    student_code: string
    prefix: string
    first_name: string
    last_name: string
    full_name: string
    gender: string
    club_name: string
}

export interface SmartSchoolGradebookContext {
    hasSchool: boolean
    userId: string
    userEmail: string
    userDisplayName: string
    schoolId: string
    schoolName: string
    academicYear: string
    term: string
    teacherName: string
    empCode: string | null
}

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

function isMissingTableError(error: any): boolean {
    if (!error) return false
    const code = String(error.code || '')
    const msg = String(error.message || '').toLowerCase()
    return (
        code === 'PGRST205' ||
        code === '42P01' ||
        msg.includes('schema cache') ||
        msg.includes('does not exist')
    )
}

async function resolveCurrentUserSchoolContext(supabase: any): Promise<SmartSchoolGradebookContext | null> {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    const userEmail = String(user.email || '').trim()
    const metaName = String(
        user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            ''
    ).trim()

    // 1) ค้นหาจากตารางบุคลากร core.employees (ผูก user_id หรือ email)
    let empRow: any = null
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id, emp_code, prefix, first_name, last_name')
        .eq('user_id', user.id)
        .order('account_status', { ascending: true })
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        empRow = empByUid
    } else if (userEmail) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id, emp_code, prefix, first_name, last_name')
            .ilike('email', escapeIlikePattern(userEmail))
            .order('account_status', { ascending: true })
            .limit(1)
            .maybeSingle()
        if (empByEmail?.school_id) empRow = empByEmail
    }

    // 2) ค้นหาข้อมูลโรงเรียน (จาก employees หรือ owner_id)
    let schoolRow: any = null
    if (empRow?.school_id) {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .eq('id', empRow.school_id)
            .maybeSingle()
        schoolRow = data
    } else {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        schoolRow = data
    }

    const empFullName = empRow
        ? `${empRow.prefix || ''}${empRow.first_name || ''} ${empRow.last_name || ''}`.replace(/\s+/g, ' ').trim()
        : ''
    const displayName = empFullName || metaName || userEmail || 'ผู้ใช้งานทั่วไป'

    // กรณีผู้ใช้งานสมัครอิสระ (ยังไม่ได้ผูกกับโรงเรียนในระบบ SmartSchool)
    if (!schoolRow?.id) {
        return {
            hasSchool: false,
            userId: user.id,
            userEmail,
            userDisplayName: displayName,
            schoolId: '',
            schoolName: '',
            academicYear: '2569',
            term: '1',
            teacherName: empFullName || metaName || '',
            empCode: empRow?.emp_code || null
        }
    }

    // 3) ดึงชื่อโรงเรียนและปีการศึกษาปัจจุบันจาก school_settings
    const { data: settings } = await supabase
        .schema('core')
        .from('school_settings')
        .select('school_name, current_academic_year, current_term')
        .eq('school_id', schoolRow.id)
        .maybeSingle()

    return {
        hasSchool: true,
        userId: user.id,
        userEmail,
        userDisplayName: displayName,
        schoolId: String(schoolRow.id),
        schoolName: String(settings?.school_name || schoolRow.name || '').trim(),
        academicYear: String(settings?.current_academic_year || '2569').trim(),
        term: String(settings?.current_term || '1').trim(),
        teacherName: displayName,
        empCode: empRow?.emp_code || null
    }
}

/** 1. ดึงบริบทผู้ใช้และสถานศึกษาสำหรับหน้า ปพ.5 (รองรับทั้งสมาชิกโรงเรียนและผู้ใช้อิสระ) */
export async function getSmartSchoolContextForGradebook(): Promise<{
    success: boolean
    data?: SmartSchoolGradebookContext
    error?: string
}> {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserSchoolContext(supabase)
        if (!ctx) {
            return {
                success: false,
                error: 'กรุณาเข้าสู่ระบบก่อนใช้งานสมุดบันทึก ปพ.5'
            }
        }
        return { success: true, data: ctx }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

/** 2. ดึงรายชื่อนักเรียนจาก SmartSchool เฉพาะ school_id ของผู้ใช้งานที่ล็อกอินอยู่เท่านั้น */
export async function fetchSmartSchoolStudentsForGradebook(expectedSchoolId?: string | null): Promise<{
    success: boolean
    data?: {
        schoolId: string
        schoolName: string
        defaultAcademicYear: string
        students: SmartSchoolStudentItem[]
    }
    error?: string
}> {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserSchoolContext(supabase)
        if (!ctx || !ctx.hasSchool || !ctx.schoolId) {
            return {
                success: false,
                error: 'บัญชีนี้ใช้งานในโหมดผู้ใช้อิสระ (ยังไม่ได้เชื่อมโยงกับสถานศึกษาในระบบ SmartSchool) กรุณานำเข้ารายชื่อด้วยปุ่ม "วางรายชื่อจาก Excel"'
            }
        }

        // ป้องกันการนำเข้านักเรียนข้ามโรงเรียนหากสมุด ปพ.5 เล่มนี้ถูกผูกไว้กับโรงเรียนอื่น
        const cleanExpected = String(expectedSchoolId || '').trim()
        if (cleanExpected && cleanExpected !== 'SCH-001' && cleanExpected !== ctx.schoolId) {
            return {
                success: false,
                error: 'รหัสสถานศึกษาของสมุด ปพ.5 เล่มนี้ไม่ตรงกับโรงเรียนที่คุณสังกัดอยู่'
            }
        }

        const candidateTargets: Array<{ schema?: string; table: string }> = [
            { schema: 'core', table: 'school_students' },
            { schema: 'core', table: 'students' },
            { table: 'students' },
            { schema: 'core', table: 'academic_students' },
            { table: 'school_students' }
        ]

        let rawStudents: any[] | null = null
        let lastError: any = null

        for (const target of candidateTargets) {
            const baseQuery = target.schema
                ? supabase.schema(target.schema).from(target.table)
                : supabase.from(target.table)

            const { data, error } = await baseQuery
                .select('*')
                .eq('school_id', ctx.schoolId)

            if (!error) {
                rawStudents = data || []
                lastError = null
                break
            }

            lastError = error
            if (!isMissingTableError(error)) {
                throw error
            }
        }

        if (rawStudents === null) {
            return {
                success: false,
                error: `ไม่พบตารางรายชื่อนักเรียนในฐานข้อมูล (${lastError?.message || 'schema cache'})`
            }
        }

        const students: SmartSchoolStudentItem[] = rawStudents
            .map((s: any, idx: number) => {
                const seatNo = Number(s.seat_no ?? s.student_no ?? s.order_number ?? idx + 1) || idx + 1
                const prefix = String(s.prefix || '').trim()
                const firstName = String(s.first_name || '').trim()
                const lastName = String(s.last_name || '').trim()
                const fullName = s.full_name?.trim()
                    ? String(s.full_name).trim()
                    : `${prefix}${firstName} ${lastName}`.replace(/\s+/g, ' ').trim()

                return {
                    id: String(s.id),
                    school_id: String(s.school_id),
                    academic_year: String(s.academic_year || s.school_year || ctx.academicYear || '2569').trim(),
                    grade_level: String(s.grade_level ?? s.grade ?? '').trim(),
                    room_no: Number(s.room_no ?? s.room ?? 1) || 1,
                    seat_no: seatNo,
                    student_code: String(s.student_code ?? s.student_id ?? '').trim() || `STD-${seatNo}`,
                    prefix,
                    first_name: firstName,
                    last_name: lastName,
                    full_name: fullName,
                    gender: String(s.gender || '').trim(),
                    club_name: String(s.club_name || '').trim()
                }
            })
            .sort((a, b) => {
                if (a.grade_level !== b.grade_level) return a.grade_level.localeCompare(b.grade_level)
                if (a.room_no !== b.room_no) return a.room_no - b.room_no
                return a.seat_no - b.seat_no
            })

        return {
            success: true,
            data: {
                schoolId: ctx.schoolId,
                schoolName: ctx.schoolName,
                defaultAcademicYear: ctx.academicYear,
                students
            }
        }
    } catch (error: any) {
        console.error('fetchSmartSchoolStudentsForGradebook Error:', error)
        return {
            success: false,
            error: error.message || 'ไม่สามารถดึงรายชื่อนักเรียนจาก SmartSchool ได้'
        }
    }
}