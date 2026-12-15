'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

async function resolveCurrentSchoolId(supabase: any): Promise<string | null> {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    const { data: ownedSchool } = await supabase
        .schema('core')
        .from('schools')
        .select('id')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (ownedSchool?.id) return ownedSchool.id

    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) return empByUid.school_id

    if (user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()
        if (empByEmail?.school_id) return empByEmail.school_id
    }

    return null
}

const LEARNING_AREA_KEYWORDS: { key: string; label: string; keywords: string[] }[] = [
    { key: 'THAI', label: 'ภาษาไทย', keywords: ['ภาษาไทย'] },
    { key: 'MATH', label: 'คณิตศาสตร์', keywords: ['คณิตศาสตร์', 'คณิต'] },
    { key: 'SCI', label: 'วิทยาศาสตร์และเทคโนโลยี', keywords: ['วิทยาศาสตร์', 'เทคโนโลยี', 'คอมพิวเตอร์', 'ฟิสิกส์', 'เคมี', 'ชีววิทยา'] },
    { key: 'SOC', label: 'สังคมศึกษา ศาสนา และวัฒนธรรม', keywords: ['สังคมศึกษา', 'ประวัติศาสตร์', 'พระพุทธศาสนา'] },
    { key: 'PE', label: 'สุขศึกษาและพลศึกษา', keywords: ['สุขศึกษา', 'พลศึกษา', 'พละ'] },
    { key: 'ART', label: 'ศิลปะ', keywords: ['ศิลปะ', 'ดนตรี', 'นาฏศิลป์', 'ทัศนศิลป์'] },
    { key: 'OCC', label: 'การงานอาชีพ', keywords: ['การงานอาชีพ', 'การงาน', 'เกษตร', 'คหกรรม'] },
    { key: 'LANG', label: 'ภาษาต่างประเทศ', keywords: ['ภาษาต่างประเทศ', 'ภาษาอังกฤษ', 'ภาษาจีน', 'ภาษาญี่ปุ่น'] },
    { key: 'GUIDANCE', label: 'แนะแนว / กิจกรรมพัฒนาผู้เรียน', keywords: ['แนะแนว', 'พัฒนาผู้เรียน', 'ห้องสมุด'] }
]

export async function getAcademicOverviewData(academicYearParam?: string) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false as const, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const [schoolRes, settingsRes, employeesRes, deptsRes] = await Promise.all([
            supabase.schema('core').from('schools').select('*').eq('id', schoolId).maybeSingle(),
            supabase.schema('core').from('school_settings').select('*').eq('school_id', schoolId).maybeSingle(),
            supabase.schema('core').from('employees').select('*').eq('school_id', schoolId).order('emp_code', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', schoolId)
        ])

        const schoolRow = schoolRes.data as any
        const settings = settingsRes.data as any
        const currentPlan = String(
            settings?.subscription_tier ||
            settings?.plan ||
            settings?.subscription_plan ||
            schoolRow?.subscription_tier ||
            schoolRow?.plan ||
            schoolRow?.subscription_plan ||
            'FREE'
        )
        const activeAcademicYear =
            academicYearParam || String(settings?.academic_year || (new Date().getFullYear() + 543))

        const [studentsRes, homeroomsRes, mediaRes] = await Promise.all([
            supabase
                .schema('core')
                .from('academic_students')
                .select('*')
                .eq('school_id', schoolId)
                .eq('academic_year', activeAcademicYear)
                .eq('status', 'ACTIVE')
                .order('grade_level', { ascending: true })
                .order('room_no', { ascending: true })
                .order('seat_no', { ascending: true }),
            supabase
                .schema('core')
                .from('academic_homerooms')
                .select('*')
                .eq('school_id', schoolId)
                .eq('academic_year', activeAcademicYear),
            supabase
                .schema('core')
                .from('academic_media')
                .select('id, usage_count, avg_rating')
                .eq('school_id', schoolId)
                .eq('is_active', true)
        ])

        const employees = employeesRes.data || []
        const departments = deptsRes.data || []

        // แผนที่ subdepartment_id -> ชื่อกลุ่มสาระ/งานย่อย
        const subDeptMap = new Map<string, string>()
        departments.forEach((d: any) => {
            if (d.subdepartment_id) {
                subDeptMap.set(
                    String(d.subdepartment_id),
                    `${d.subdepartment_name || ''} ${d.department_name || ''}`.trim()
                )
            }
        })

        // จำแนกบุคลากรฝ่ายบริหาร (ผู้อำนวยการ / รองผู้อำนวยการ) และกลุ่มสาระการเรียนรู้
        let directorCount = 0
        let deputyDirectorCount = 0
        const directorNames: string[] = []
        const deputyNames: string[] = []

        const areaCounts = new Map<string, { key: string; label: string; count: number }>()
        LEARNING_AREA_KEYWORDS.forEach(a => areaCounts.set(a.key, { key: a.key, label: a.label, count: 0 }))
        areaCounts.set('OTHER', { key: 'OTHER', label: 'บุคลากรสายสนับสนุน / อื่นๆ', count: 0 })

        employees.forEach((emp: any) => {
            const fullName = `${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim()
            const posText = `${emp.position_title || ''} ${emp.role_name || ''} ${emp.academic_standing || ''}`.trim()
            const subDeptText = emp.subdepartment_id ? subDeptMap.get(String(emp.subdepartment_id)) || '' : ''
            const combinedText = `${posText} ${subDeptText} ${emp.department || ''} ${emp.learning_area || ''}`

            if (posText.includes('รองผู้อำนวยการ')) {
                deputyDirectorCount++
                if (fullName) deputyNames.push(fullName)
            } else if (
                posText.includes('ผู้อำนวยการโรงเรียน') ||
                posText.includes('ผู้อำนวยการสถานศึกษา') ||
                emp.position_title === 'ผู้อำนวยการ'
            ) {
                directorCount++
                if (fullName) directorNames.push(fullName)
            }

            let matchedKey = 'OTHER'
            for (const area of LEARNING_AREA_KEYWORDS) {
                if (area.keywords.some(kw => combinedText.includes(kw))) {
                    matchedKey = area.key
                    break
                }
            }
            areaCounts.get(matchedKey)!.count += 1
        })

        // สรุปสถิตินักเรียนแยกตามระดับชั้น, เพศ และจำนวนห้อง
        const students = studentsRes.data || []
        const gradeStatsMap = new Map<
            string,
            { gradeLevel: string; male: number; female: number; total: number; rooms: Set<number> }
        >()

        let totalMale = 0
        let totalFemale = 0

        students.forEach((st: any) => {
            const g = String(st.grade_level || 'ไม่ระบุชั้น').trim()
            if (!gradeStatsMap.has(g)) {
                gradeStatsMap.set(g, { gradeLevel: g, male: 0, female: 0, total: 0, rooms: new Set() })
            }
            const entry = gradeStatsMap.get(g)!
            entry.total += 1
            entry.rooms.add(Number(st.room_no) || 1)

            const isMale =
                st.gender === 'ชาย' ||
                String(st.prefix || '').startsWith('เด็กชาย') ||
                String(st.prefix || '').startsWith('นาย')
            if (isMale) {
                entry.male += 1
                totalMale += 1
            } else {
                entry.female += 1
                totalFemale += 1
            }
        })

        const gradeStats = Array.from(gradeStatsMap.values()).map(g => ({
            gradeLevel: g.gradeLevel,
            male: g.male,
            female: g.female,
            total: g.total,
            roomCount: g.rooms.size
        }))

        const mediaItems = mediaRes.error ? [] : mediaRes.data || []

        return {
            success: true as const,
            data: {
                school: {
                    id: schoolId,
                    name: settings?.school_name || schoolRow?.name || 'สถานศึกษา',
                    serviceArea: settings?.educational_service_area || '',
                    logoUrl: settings?.logo_url || '',
                    academicYear: activeAcademicYear,
                    plan: currentPlan,
                    subscription_tier: currentPlan,
                    subscription_plan: currentPlan,
                    tier: currentPlan
                },
                staffSummary: {
                    totalEmployees: employees.length,
                    directorCount,
                    deputyDirectorCount,
                    directorNames,
                    deputyNames,
                    learningAreas: Array.from(areaCounts.values())
                },
                studentSummary: {
                    totalStudents: students.length,
                    totalMale,
                    totalFemale,
                    totalRooms: gradeStats.reduce((s, g) => s + g.roomCount, 0),
                    gradeStats
                },
                mediaCount: mediaItems.length,
                students,
                homerooms: homeroomsRes.data || [],
                employees
            }
        }
    } catch (error: any) {
        console.error('getAcademicOverviewData Error:', error)
        return { success: false as const, error: error.message || 'ไม่สามารถโหลดข้อมูลงานบริหารวิชาการได้' }
    }
}

export async function importStudentsAndHomerooms(payload: {
    academicYear: string
    replaceExisting: boolean
    students: {
        grade_level: string
        room_no: number
        seat_no: number
        student_code?: string
        prefix?: string
        first_name: string
        last_name: string
        gender?: string
        club_name?: string
    }[]
    homerooms?: {
        grade_level: string
        room_no: number
        advisor_1_emp_code?: string
        advisor_1_name?: string
        advisor_1_phone?: string
        advisor_2_emp_code?: string
        advisor_2_name?: string
        advisor_2_phone?: string
    }[]
}) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false as const, error: 'ไม่พบข้อมูลสถานศึกษา' }

        if (payload.replaceExisting) {
            await supabase
                .schema('core')
                .from('academic_students')
                .delete()
                .eq('school_id', schoolId)
                .eq('academic_year', payload.academicYear)
        }

        if (payload.students.length > 0) {
            const rowsToInsert = payload.students.map(st => ({
                school_id: schoolId,
                academic_year: payload.academicYear,
                grade_level: st.grade_level.trim(),
                room_no: Number(st.room_no) || 1,
                seat_no: Number(st.seat_no) || 1,
                student_code: st.student_code?.trim() || null,
                prefix: st.prefix?.trim() || null,
                first_name: st.first_name.trim(),
                last_name: st.last_name.trim(),
                gender: st.gender?.trim() || null,
                club_name: st.club_name?.trim() || null,
                status: 'ACTIVE'
            }))

            const { error: insertErr } = await supabase
                .schema('core')
                .from('academic_students')
                .insert(rowsToInsert)

            if (insertErr) throw insertErr
        }

        if (payload.homerooms && payload.homerooms.length > 0) {
            const hrRows = payload.homerooms.map(hr => ({
                school_id: schoolId,
                academic_year: payload.academicYear,
                grade_level: hr.grade_level.trim(),
                room_no: Number(hr.room_no) || 1,
                advisor_1_emp_code: hr.advisor_1_emp_code?.trim() || null,
                advisor_1_name: hr.advisor_1_name?.trim() || null,
                advisor_1_phone: hr.advisor_1_phone?.trim() || null,
                advisor_2_emp_code: hr.advisor_2_emp_code?.trim() || null,
                advisor_2_name: hr.advisor_2_name?.trim() || null,
                advisor_2_phone: hr.advisor_2_phone?.trim() || null,
                updated_at: new Date().toISOString()
            }))

            const { error: hrErr } = await supabase
                .schema('core')
                .from('academic_homerooms')
                .upsert(hrRows, { onConflict: 'school_id, academic_year, grade_level, room_no' })

            if (hrErr) throw hrErr
        }

        revalidatePath('/smartschool/academic')
        revalidatePath('/smartschool/academic/students')
        return { success: true as const, importedCount: payload.students.length }
    } catch (error: any) {
        return { success: false as const, error: error.message || 'นำเข้าข้อมูลไม่สำเร็จ' }
    }
}

export async function saveHomeroomAdvisors(payload: {
    academicYear: string
    grade_level: string
    room_no: number
    advisor_1_emp_code?: string
    advisor_1_name?: string
    advisor_1_phone?: string
    advisor_2_emp_code?: string
    advisor_2_name?: string
    advisor_2_phone?: string
}) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false as const, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const { error } = await supabase
            .schema('core')
            .from('academic_homerooms')
            .upsert(
                {
                    school_id: schoolId,
                    academic_year: payload.academicYear,
                    grade_level: payload.grade_level,
                    room_no: Number(payload.room_no) || 1,
                    advisor_1_emp_code: payload.advisor_1_emp_code || null,
                    advisor_1_name: payload.advisor_1_name || null,
                    advisor_1_phone: payload.advisor_1_phone || null,
                    advisor_2_emp_code: payload.advisor_2_emp_code || null,
                    advisor_2_name: payload.advisor_2_name || null,
                    advisor_2_phone: payload.advisor_2_phone || null,
                    updated_at: new Date().toISOString()
                },
                { onConflict: 'school_id, academic_year, grade_level, room_no' }
            )

        if (error) throw error
        revalidatePath('/smartschool/academic/students')
        return { success: true as const }
    } catch (error: any) {
        return { success: false as const, error: error.message || 'บันทึกครูที่ปรึกษาไม่สำเร็จ' }
    }
}