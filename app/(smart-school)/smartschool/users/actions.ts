'use server'

import { createClient as createServerClient } from '@/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

const getAdminSupabase = () => {
    return createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
}

/** หา school_id ของผู้ใช้ที่ล็อกอินอยู่เท่านั้น */
async function getCurrentSchoolId(supabase: any): Promise<string | null> {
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

// 1. สร้างบัญชีอัตโนมัติ (เฉพาะบุคลากรในโรงเรียนของตนเอง)
export async function generateUserAccounts() {
    const supabase = await createServerClient()
    const adminAuth = getAdminSupabase()

    try {
        const school_id = await getCurrentSchoolId(supabase)
        if (!school_id) throw new Error('ไม่พบข้อมูลสถานศึกษา กรุณาตั้งค่าโรงเรียนก่อน')

        const schoolTag = school_id.replace(/-/g, '').slice(0, 6).toLowerCase()

        const { data: employees, error: fetchError } = await supabase
            .schema('core')
            .from('employees')
            .select('*')
            .eq('school_id', school_id)
            .is('user_id', null)

        if (fetchError) throw fetchError
        if (!employees || employees.length === 0) {
            return { success: true, message: 'ไม่มีบุคลากรที่ต้องสร้างบัญชี (ทุกคนมีบัญชีครบแล้ว)' }
        }

        let successCount = 0
        let errorCount = 0

        for (const emp of employees) {
            const safeEmpCode = String(emp.emp_code || '').replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() || 'staff'
            const email = (emp.email && String(emp.email).trim()) || `${safeEmpCode}.${schoolTag}@school.niivaa.com`
            const password = emp.national_id || emp.phone || `NiiVaa@${emp.emp_code}`

            const { data: authData, error: authError } = await adminAuth.auth.admin.createUser({
                email,
                password,
                email_confirm: true,
                user_metadata: {
                    emp_code: emp.emp_code,
                    school_id,
                    system_role: emp.system_role || 'User'
                }
            })

            if (authError) {
                console.error(`Error ${emp.emp_code}:`, authError.message)
                errorCount++
                continue
            }

            if (authData.user) {
                await supabase
                    .schema('core')
                    .from('employees')
                    .update({
                        user_id: authData.user.id,
                        email,
                        account_status: 'PENDING_ONBOARDING'
                    })
                    .eq('id', emp.id)
                    .eq('school_id', school_id)
                successCount++
            }
        }

        return { success: true, message: `สร้างบัญชีสำเร็จ ${successCount} บัญชี, ผิดพลาด ${errorCount} บัญชี` }
    } catch (error: any) {
        return { success: false, message: error.message || 'เกิดข้อผิดพลาดในการสร้างบัญชี' }
    }
}

// 2. ดึงข้อมูลรายชื่อผู้ใช้งาน (เฉพาะโรงเรียนตนเอง)
export async function getUsersList(searchQuery: string = '') {
    const supabase = await createServerClient()
    try {
        const school_id = await getCurrentSchoolId(supabase)
        if (!school_id) return []

        let query = supabase
            .schema('core')
            .from('employees')
            .select('id, emp_code, prefix, first_name, last_name, email, system_role, account_status, failed_pin_attempts, user_id')
            .eq('school_id', school_id)
            .order('emp_code', { ascending: true })

        if (searchQuery) {
            query = query.or(`first_name.ilike.%${searchQuery}%,emp_code.ilike.%${searchQuery}%`)
        }

        const { data, error } = await query
        if (error) throw error
        return data || []
    } catch (error) {
        console.error('Get Users Error:', error)
        return []
    }
}

// 3. อัปเดตสิทธิ์การใช้งาน (System Role) หรือสถานะบัญชี (ผูก school_id กันแก้ข้ามโรงเรียน)
export async function updateUserAccess(
    employeeId: string,
    field: 'system_role' | 'account_status',
    value: string
) {
    const supabase = await createServerClient()
    try {
        const school_id = await getCurrentSchoolId(supabase)
        if (!school_id) throw new Error('ไม่พบสิทธิ์สถานศึกษา')

        const { error } = await supabase
            .schema('core')
            .from('employees')
            .update({ [field]: value })
            .eq('id', employeeId)
            .eq('school_id', school_id)

        if (error) throw error
        return { success: true, message: 'อัปเดตข้อมูลสำเร็จ' }
    } catch (error: any) {
        return { success: false, message: 'เกิดข้อผิดพลาดในการอัปเดต' }
    }
}