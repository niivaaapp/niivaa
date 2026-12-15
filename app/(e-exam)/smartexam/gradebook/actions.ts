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
    schoolLogoUrl: string
    schoolLocationText: string
    directorName: string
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

    let schoolRow: any = null
    if (empRow?.school_id) {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('*')
            .eq('id', empRow.school_id)
            .maybeSingle()
        schoolRow = data
    } else {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('*')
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

    if (!schoolRow?.id) {
        return {
            hasSchool: false,
            userId: user.id,
            userEmail,
            userDisplayName: displayName,
            schoolId: '',
            schoolName: '',
            schoolLogoUrl: '',
            schoolLocationText: '',
            directorName: '',
            academicYear: '2569',
            term: '1',
            teacherName: empFullName || metaName || '',
            empCode: empRow?.emp_code || null
        }
    }

    // ดึงข้อมูลจาก core.school_settings (รองรับทั้ง school_logo_url และ logo_url)
    const { data: settings } = await supabase
        .schema('core')
        .from('school_settings')
        .select('*')
        .eq('school_id', schoolRow.id)
        .maybeSingle()

    const district = String(settings?.district || schoolRow.district || '').trim()
    const province = String(settings?.province || schoolRow.province || '').trim()
    const locParts = [
        district ? (district.startsWith('อำเภอ') || district.startsWith('อ.') ? district : `อำเภอ${district}`) : '',
        province ? (province.startsWith('จังหวัด') || province.startsWith('จ.') ? province : `จังหวัด${province}`) : ''
    ].filter(Boolean)

    const resolvedLogoUrl = String(
        settings?.school_logo_url ||
        settings?.logo_url ||
        schoolRow.school_logo_url ||
        schoolRow.logo_url ||
        ''
    ).trim()

    return {
        hasSchool: true,
        userId: user.id,
        userEmail,
        userDisplayName: displayName,
        schoolId: String(schoolRow.id),
        schoolName: String(settings?.school_name || schoolRow.name || '').trim(),
        schoolLogoUrl: resolvedLogoUrl,
        schoolLocationText: locParts.join(' '),
        directorName: String(settings?.director_name || '').trim(),
        academicYear: String(settings?.current_academic_year || '2569').trim(),
        term: String(settings?.current_term || '1').trim(),
        teacherName: displayName,
        empCode: empRow?.emp_code || null
    }
}

/** 1. ดึงบริบทผู้ใช้และสถานศึกษาสำหรับหน้า ปพ.5 */
export async function getSmartSchoolContextForGradebook(): Promise<{
    success: boolean
    data?: SmartSchoolGradebookContext
    error?: string
}> {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserSchoolContext(supabase)
        if (!ctx) {
            return { success: false, error: 'กรุณาเข้าสู่ระบบก่อนใช้งานสมุดบันทึก ปพ.5' }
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
                error: 'บัญชีนี้ใช้งานในโหมดผู้ใช้อิสระ กรุณานำเข้ารายชื่อด้วยปุ่ม "วางรายชื่อจาก Excel"'
            }
        }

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

            const { data, error } = await baseQuery.select('*').eq('school_id', ctx.schoolId)
            if (!error) {
                rawStudents = data || []
                lastError = null
                break
            }
            lastError = error
            if (!isMissingTableError(error)) throw error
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
        return {
            success: false,
            error: error.message || 'ไม่สามารถดึงรายชื่อนักเรียนจาก SmartSchool ได้'
        }
    }
}

/** 3. ดึงข้อมูลครบชุดสำหรับหน้าสร้างปก ปพ.5 และพิมพ์หลอมรวมเล่ม */
export async function getGradebookCoverFullData(gbId: string) {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserSchoolContext(supabase)
        if (!ctx) {
            return { success: false, error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }
        }

        const { data: gb, error: gbErr } = await supabase
            .from('gradebooks')
            .select('*')
            .eq('id', gbId)
            .single()

        if (gbErr || !gb) {
            return { success: false, error: 'ไม่พบข้อมูลสมุดบันทึก ปพ.5 รายการนี้' }
        }

        const { data: studentRows, error: stdErr } = await supabase
            .from('student_grades')
            .select('*')
            .eq('gradebook_id', gbId)
            .order('order_number', { ascending: true })

        if (stdErr) throw stdErr

        let schoolEmployees: any[] = []
        let homeroomAdvisors: { advisor1: string; advisor2: string } = { advisor1: '', advisor2: '' }

        if (ctx.hasSchool && ctx.schoolId) {
            const { data: emps } = await supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name, position_title, role_name')
                .eq('school_id', ctx.schoolId)
                .order('emp_code', { ascending: true })

            schoolEmployees = (emps || []).map((e: any) => ({
                emp_code: e.emp_code || '',
                full_name: `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.replace(/\s+/g, ' ').trim(),
                position_title: e.position_title || '',
                role_name: e.role_name || ''
            }))

            const roomNum = parseInt(String(gb.room || '').replace(/\D/g, ''), 10) || 1
            const gradeStr = String(gb.grade_level || '').trim()

            if (gradeStr) {
                for (const tableName of ['academic_homerooms', 'homerooms']) {
                    const { data: hrRow, error: hrErr } = await supabase
                        .schema('core')
                        .from(tableName)
                        .select('*')
                        .eq('school_id', ctx.schoolId)
                        .eq('grade_level', gradeStr)
                        .eq('room_no', roomNum)
                        .limit(1)
                        .maybeSingle()

                    if (!hrErr && hrRow) {
                        homeroomAdvisors = {
                            advisor1: String(hrRow.advisor_1_name || '').trim(),
                            advisor2: String(hrRow.advisor_2_name || '').trim()
                        }
                        break
                    }
                    if (hrErr && !isMissingTableError(hrErr)) break
                }
            }
        }

        return {
            success: true,
            data: {
                context: ctx,
                gradebook: gb,
                students: studentRows || [],
                schoolEmployees,
                homeroomAdvisors
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message || 'ไม่สามารถโหลดข้อมูลหน้าปก ปพ.5 ได้' }
    }
}

/** 4. บันทึกการตั้งค่าหน้าปก ปพ.5 ลงใน gradebooks */
export async function saveGradebookCoverConfig(params: {
    gbId: string
    headerPatch: {
        school_name: string
        department: string
        subject_code: string
        subject_name: string
        credits: string
        teacher_name: string
        grade_level: string
        room: string
        term: string
    }
    coverConfig: Record<string, any>
}) {
    const supabase = await createClient()
    try {
        const { data: authData } = await supabase.auth.getUser()
        if (!authData?.user) return { success: false, error: 'กรุณาเข้าสู่ระบบ' }

        const { data: existing } = await supabase
            .from('gradebooks')
            .select('columns_config')
            .eq('id', params.gbId)
            .eq('teacher_id', authData.user.id)
            .single()

        const currentCols = existing?.columns_config || {
            preMidterm: [{ id: 'pre_1', name: '1', maxScore: 10 }],
            midterm: [{ id: 'mid_1', name: '1', maxScore: 20 }],
            postMidterm: [{ id: 'post_1', name: '1', maxScore: 10 }],
            final: [{ id: 'fin_1', name: '1', maxScore: 20 }]
        }

        const mergedColumnsConfig = {
            ...currentCols,
            cover_config: params.coverConfig
        }

        const { error } = await supabase
            .from('gradebooks')
            .update({
                school_name: params.headerPatch.school_name,
                department: params.headerPatch.department,
                subject_code: params.headerPatch.subject_code,
                subject_name: params.headerPatch.subject_name,
                credits: params.headerPatch.credits,
                teacher_name: params.headerPatch.teacher_name,
                grade_level: params.headerPatch.grade_level,
                room: params.headerPatch.room,
                term: params.headerPatch.term,
                columns_config: mergedColumnsConfig
            })
            .eq('id', params.gbId)
            .eq('teacher_id', authData.user.id)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}
/** 5. ดึงข้อมูลแบบบันทึกเวลาเรียน 20 สัปดาห์ของสมุด ปพ.5 */
export async function getGradebookAttendanceData(gbId: string) {
    const supabase = await createClient()
    try {
        const ctx = await resolveCurrentUserSchoolContext(supabase)
        if (!ctx) {
            return { success: false, error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }
        }

        const { data: gb, error: gbErr } = await supabase
            .from('gradebooks')
            .select('*')
            .eq('id', gbId)
            .single()

        if (gbErr || !gb) {
            return { success: false, error: 'ไม่พบข้อมูลสมุดบันทึก ปพ.5 รายการนี้' }
        }

        const { data: studentRows, error: stdErr } = await supabase
            .from('student_grades')
            .select('id, student_code, student_name, order_number, scores, evaluations')
            .eq('gradebook_id', gbId)
            .order('order_number', { ascending: true })

        if (stdErr) throw stdErr

        return {
            success: true,
            data: {
                context: ctx,
                gradebook: gb,
                students: studentRows || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message || 'ไม่สามารถโหลดข้อมูลเวลาเรียนได้' }
    }
}

/** 6. บันทึกข้อมูลการเช็กชื่อและตั้งค่าตาราง 20 สัปดาห์ลงใน gradebooks */
export async function saveGradebookAttendanceData(params: {
    gbId: string
    attendanceConfig: Record<string, any>
}) {
    const supabase = await createClient()
    try {
        const { data: authData } = await supabase.auth.getUser()
        if (!authData?.user) return { success: false, error: 'กรุณาเข้าสู่ระบบ' }

        const { data: existing, error: fetchErr } = await supabase
            .from('gradebooks')
            .select('columns_config')
            .eq('id', params.gbId)
            .eq('teacher_id', authData.user.id)
            .single()

        if (fetchErr) throw fetchErr

        const currentCols = existing?.columns_config || {
            preMidterm: [{ id: 'pre_1', name: '1', maxScore: 10 }],
            midterm: [{ id: 'mid_1', name: '1', maxScore: 20 }],
            postMidterm: [{ id: 'post_1', name: '1', maxScore: 10 }],
            final: [{ id: 'fin_1', name: '1', maxScore: 20 }]
        }

        const mergedColumnsConfig = {
            ...currentCols,
            attendance_config: params.attendanceConfig
        }

        const { error: updErr } = await supabase
            .from('gradebooks')
            .update({ columns_config: mergedColumnsConfig })
            .eq('id', params.gbId)
            .eq('teacher_id', authData.user.id)

        if (updErr) throw updErr
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || 'ไม่สามารถบันทึกข้อมูลเวลาเรียนได้' }
    }
}