'use server'

import { revalidatePath } from 'next/cache'
import { createClient as createServerClient } from '@/utils/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'

const getAdminSupabase = () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !serviceKey) {
        throw new Error('ไม่พบการตั้งค่า SUPABASE_SERVICE_ROLE_KEY ในระบบ')
    }
    return createAdminClient(url, serviceKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    })
}

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

function isValidEmailFormat(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** ตรวจสอบบริบทโรงเรียนและยืนยันว่าผู้เรียกใช้งานเป็น Admin หรือเจ้าของโรงเรียน */
async function getAuthorizedAdminContext(supabase: any) {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    // 1) ตรวจสอบจากตารางบุคลากร core.employees ด้วย user_id
    const { data: emp } = await supabase
        .schema('core')
        .from('employees')
        .select('id, school_id, system_role')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (emp?.school_id) {
        const { data: school } = await supabase
            .schema('core')
            .from('schools')
            .select('id, owner_id, org_id')
            .eq('id', emp.school_id)
            .maybeSingle()

        const isAdmin = emp.system_role === 'Admin' || school?.owner_id === user.id
        return {
            userId: user.id,
            schoolId: emp.school_id as string,
            orgId: (school?.org_id as string) || null,
            isAdmin
        }
    }

    // 2) กรณีเป็นเจ้าของโรงเรียน (owner_id) ที่อาจยังไม่ได้ผูกแถวใน employees
    const { data: ownedSchool } = await supabase
        .schema('core')
        .from('schools')
        .select('id, org_id')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (ownedSchool?.id) {
        return {
            userId: user.id,
            schoolId: ownedSchool.id as string,
            orgId: (ownedSchool.org_id as string) || null,
            isAdmin: true
        }
    }

    return null
}

function buildDefaultPassword(emp: any): string {
    const nid = String(emp.national_id || '').trim()
    if (nid.length >= 6) return nid
    const phone = String(emp.phone || '').replace(/[^0-9]/g, '')
    if (phone.length >= 6) return phone
    return `NiiVaa@${emp.emp_code || '2569'}`
}

function mapSystemRoleToOrgRole(systemRole: string): string {
    switch (systemRole) {
        case 'Admin':
        case 'Director':
            return 'admin'
        case 'Academic':
        case 'Planning':
        case 'Finance':
        case 'HR':
            return 'staff'
        default:
            return 'teacher'
    }
}

// 1. สร้างบัญชีอัตโนมัติ (รองรับทั้งสร้างใหม่และผูกบัญชีเดิมบน niivaa.com)
export async function generateUserAccounts() {
    const supabase = await createServerClient()

    try {
        const adminAuth = getAdminSupabase()
        const ctx = await getAuthorizedAdminContext(supabase)
        if (!ctx?.schoolId) throw new Error('ไม่พบข้อมูลสถานศึกษา กรุณาตั้งค่าโรงเรียนก่อน')
        if (!ctx.isAdmin) throw new Error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถสร้างบัญชีผู้ใช้งานได้')

        const schoolTag = ctx.schoolId.replace(/-/g, '').slice(0, 6).toLowerCase()

        // ดึงรายชื่อบุคลากรทั้งหมดในโรงเรียนเพื่อเช็กการผูกบัญชีซ้ำซ้อน
        const { data: allSchoolEmps, error: fetchError } = await supabase
            .schema('core')
            .from('employees')
            .select('*')
            .eq('school_id', ctx.schoolId)
            .order('emp_code', { ascending: true })

        if (fetchError) throw fetchError

        const linkedUserIds = new Set<string>()
        const usedEmailsInSchool = new Set<string>()
        ;(allSchoolEmps || []).forEach((e: any) => {
            if (e.user_id) {
                linkedUserIds.add(String(e.user_id))
                if (e.email) usedEmailsInSchool.add(String(e.email).trim().toLowerCase())
            }
        })

        const pendingEmployees = (allSchoolEmps || []).filter((e: any) => !e.user_id)
        if (pendingEmployees.length === 0) {
            return { success: true, message: 'ไม่มีบุคลากรที่ต้องสร้างบัญชี (ทุกคนมีบัญชีครบแล้ว)' }
        }

        let createdCount = 0
        let linkedExistingCount = 0
        let errorCount = 0

        for (const emp of pendingEmployees) {
            const safeEmpCode = String(emp.emp_code || '').replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase() || 'staff'
            const rawEmail = emp.email ? String(emp.email).trim().toLowerCase() : ''

            if (rawEmail && !isValidEmailFormat(rawEmail)) {
                console.error(`Invalid email format for ${emp.emp_code}: ${rawEmail}`)
                errorCount++
                continue
            }

            const email = rawEmail || `${safeEmpCode}.${schoolTag}@school.niivaa.com`

            // ป้องกันการใช้อีเมลซ้ำกับบุคลากรอื่นที่ผูกบัญชีไปแล้วในโรงเรียนเดียวกัน
            if (usedEmailsInSchool.has(email)) {
                console.error(`Duplicate email in school for ${emp.emp_code}: ${email}`)
                errorCount++
                continue
            }

            const password = buildDefaultPassword(emp)
            let targetUserId: string | null = null
            let initialStatus: 'ACTIVE' | 'PENDING_ONBOARDING' = 'PENDING_ONBOARDING'
            let isLinkedFromExisting = false

            // ตรวจสอบด้วย Service Role (ข้าม RLS) ว่าอีเมลนี้เคยสมัครบัญชี NiiVaa Workspace ไว้แล้วหรือไม่
            if (rawEmail) {
                const { data: existingProfile } = await adminAuth
                    .from('profiles')
                    .select('id')
                    .ilike('email', escapeIlikePattern(rawEmail))
                    .limit(1)
                    .maybeSingle()

                if (existingProfile?.id) {
                    targetUserId = existingProfile.id
                    initialStatus = 'ACTIVE'
                    isLinkedFromExisting = true
                }
            }

            // หากยังไม่พบใน profiles ให้สร้างใหม่ใน Supabase Auth (พร้อมดักจับกรณีมีใน auth.users อยู่แล้ว)
            if (!targetUserId) {
                const { data: authData, error: authError } = await adminAuth.auth.admin.createUser({
                    email,
                    password,
                    email_confirm: true,
                    user_metadata: {
                        emp_code: emp.emp_code,
                        school_id: ctx.schoolId,
                        system_role: emp.system_role || 'User'
                    }
                })

                if (authError || !authData.user) {
                    const errMsg = String(authError?.message || '').toLowerCase()
                    if (errMsg.includes('already') || errMsg.includes('registered') || errMsg.includes('exists')) {
                        // กรณีมีบัญชีใน auth.users แล้วแต่ยังไม่มีแถวใน profiles
                        const { data: listData } = await adminAuth.auth.admin.listUsers({ page: 1, perPage: 1000 })
                        const matchedAuthUser = (listData?.users || []).find(
                            (u: any) => String(u.email || '').trim().toLowerCase() === email
                        )
                        if (matchedAuthUser?.id) {
                            targetUserId = matchedAuthUser.id
                            initialStatus = 'ACTIVE'
                            isLinkedFromExisting = true
                        }
                    }

                    if (!targetUserId) {
                        console.error(`Error ${emp.emp_code}:`, authError?.message)
                        errorCount++
                        continue
                    }
                } else {
                    targetUserId = authData.user.id
                }
            }

            // ป้องกันการผูก user_id เดียวกันกับบุคลากรหลายคนในโรงเรียนเดียวกัน
            if (linkedUserIds.has(targetUserId)) {
                console.error(`Duplicate user_id in school for ${emp.emp_code}: ${targetUserId}`)
                errorCount++
                continue
            }

            // บันทึก user_id กลับลงตาราง core.employees
            const { error: updEmpErr } = await supabase
                .schema('core')
                .from('employees')
                .update({
                    user_id: targetUserId,
                    email,
                    account_status: initialStatus
                })
                .eq('id', emp.id)
                .eq('school_id', ctx.schoolId)

            if (updEmpErr) {
                console.error(`Update employee error ${emp.emp_code}:`, updEmpErr.message)
                errorCount++
                continue
            }

            linkedUserIds.add(targetUserId)
            usedEmailsInSchool.add(email)
            if (isLinkedFromExisting) linkedExistingCount++
            else createdCount++

            // ซิงก์เข้าตารางสมาชิกองค์กรกลาง (public.organization_members) เพื่อใช้ร่วมกับ SmartExam / SmartEvent
            if (ctx.orgId && targetUserId) {
                const { error: orgErr } = await adminAuth
                    .from('organization_members')
                    .upsert(
                        {
                            org_id: ctx.orgId,
                            profile_id: targetUserId,
                            org_role: mapSystemRoleToOrgRole(emp.system_role || 'User')
                        },
                        { onConflict: 'org_id,profile_id' }
                    )
                if (orgErr) {
                    console.error(`Sync organization_members warning (${emp.emp_code}):`, orgErr.message)
                }
            }
        }

        revalidatePath('/smartschool/users')

        const parts = []
        if (createdCount > 0) parts.push(`สร้างบัญชีใหม่ ${createdCount} บัญชี`)
        if (linkedExistingCount > 0) parts.push(`เชื่อมบัญชีเดิมที่มีอยู่แล้ว ${linkedExistingCount} บัญชี`)
        if (errorCount > 0) parts.push(`ผิดพลาด/ซ้ำ ${errorCount} บัญชี`)

        return {
            success: true,
            message: parts.length > 0 ? `ดำเนินการสำเร็จ: ${parts.join(', ')}` : 'ดำเนินการเรียบร้อยแล้ว'
        }
    } catch (error: any) {
        return { success: false, message: error.message || 'เกิดข้อผิดพลาดในการสร้างบัญชี' }
    }
}

// 2. ดึงข้อมูลรายชื่อผู้ใช้งาน (เฉพาะผู้ดูแลระบบของโรงเรียนตนเอง)
export async function getUsersList(searchQuery: string = '') {
    const supabase = await createServerClient()
    try {
        const ctx = await getAuthorizedAdminContext(supabase)
        if (!ctx?.schoolId || !ctx.isAdmin) {
            return { users: [], currentUserId: ctx?.userId || null }
        }

        let query = supabase
            .schema('core')
            .from('employees')
            .select(
                'id, emp_code, prefix, first_name, last_name, email, phone, national_id, system_role, account_status, failed_pin_attempts, user_id'
            )
            .eq('school_id', ctx.schoolId)
            .order('emp_code', { ascending: true })

        if (searchQuery.trim()) {
            const q = escapeIlikePattern(searchQuery.trim())
            query = query.or(
                `first_name.ilike.%${q}%,last_name.ilike.%${q}%,emp_code.ilike.%${q}%,email.ilike.%${q}%`
            )
        }

        const { data, error } = await query
        if (error) throw error
        return { users: data || [], currentUserId: ctx.userId }
    } catch (error) {
        console.error('Get Users Error:', error)
        return { users: [], currentUserId: null }
    }
}

// 3. อัปเดตสิทธิ์การใช้งาน (System Role) หรือสถานะบัญชี
export async function updateUserAccess(
    employeeId: string,
    field: 'system_role' | 'account_status',
    value: string
) {
    const supabase = await createServerClient()

    try {
        const adminAuth = getAdminSupabase()
        const ctx = await getAuthorizedAdminContext(supabase)
        if (!ctx?.schoolId || !ctx.isAdmin) {
            return { success: false, message: 'คุณไม่มีสิทธิ์แก้ไขข้อมูลผู้ใช้งาน' }
        }

        const cleanValue = String(value || '').trim()
        if (!cleanValue) {
            return { success: false, message: 'ค่าที่ต้องการอัปเดตไม่ถูกต้อง' }
        }

        const { data: targetEmp } = await supabase
            .schema('core')
            .from('employees')
            .select('id, user_id')
            .eq('id', employeeId)
            .eq('school_id', ctx.schoolId)
            .maybeSingle()

        if (!targetEmp) return { success: false, message: 'ไม่พบข้อมูลบุคลากร' }

        // ป้องกันแอดมินลดสิทธิ์หรือระงับบัญชีของตนเอง
        if (targetEmp.user_id === ctx.userId) {
            if (field === 'system_role' && cleanValue !== 'Admin') {
                return { success: false, message: 'ไม่สามารถลดระดับสิทธิ์ของบัญชีที่กำลังใช้งานอยู่ได้' }
            }
            if (field === 'account_status' && cleanValue === 'INACTIVE') {
                return { success: false, message: 'ไม่สามารถระงับบัญชีของตนเองได้' }
            }
        }

        const { error } = await supabase
            .schema('core')
            .from('employees')
            .update({ [field]: cleanValue })
            .eq('id', employeeId)
            .eq('school_id', ctx.schoolId)

        if (error) throw error

        // ซิงก์ Role ไปยังตารางองค์กรกลาง (organization_members)
        if (field === 'system_role' && ctx.orgId && targetEmp.user_id) {
            const { error: orgErr } = await adminAuth
                .from('organization_members')
                .upsert(
                    {
                        org_id: ctx.orgId,
                        profile_id: targetEmp.user_id,
                        org_role: mapSystemRoleToOrgRole(cleanValue)
                    },
                    { onConflict: 'org_id,profile_id' }
                )
            if (orgErr) {
                console.error('Sync organization_members role error:', orgErr.message)
            }
        }

        revalidatePath('/smartschool/users')
        return { success: true, message: 'อัปเดตข้อมูลสำเร็จ' }
    } catch (error: any) {
        return { success: false, message: error.message || 'เกิดข้อผิดพลาดในการอัปเดต' }
    }
}

// 4. รีเซ็ตรหัสผ่านกลับไปเป็นรหัสตั้งต้น
export async function resetUserPassword(employeeId: string) {
    const supabase = await createServerClient()

    try {
        const adminAuth = getAdminSupabase()
        const ctx = await getAuthorizedAdminContext(supabase)
        if (!ctx?.schoolId || !ctx.isAdmin) {
            return { success: false, message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่รีเซ็ตรหัสผ่านได้' }
        }

        const { data: emp } = await supabase
            .schema('core')
            .from('employees')
            .select('id, user_id, emp_code, email, national_id, phone')
            .eq('id', employeeId)
            .eq('school_id', ctx.schoolId)
            .maybeSingle()

        if (!emp?.user_id) {
            return { success: false, message: 'บุคลากรคนนี้ยังไม่มีบัญชีผู้ใช้งาน' }
        }

        const resetPwd = buildDefaultPassword(emp)

        const { error: authErr } = await adminAuth.auth.admin.updateUserById(emp.user_id, {
            password: resetPwd
        })

        if (authErr) throw authErr

        const { error: updErr } = await supabase
            .schema('core')
            .from('employees')
            .update({
                account_status: 'PENDING_ONBOARDING',
                failed_pin_attempts: 0
            })
            .eq('id', emp.id)
            .eq('school_id', ctx.schoolId)

        if (updErr) throw updErr

        revalidatePath('/smartschool/users')
        return {
            success: true,
            message: `รีเซ็ตรหัสผ่านสำเร็จ\nบัญชี: ${emp.email}\nรหัสผ่านตั้งต้นใหม่: ${resetPwd}`
        }
    } catch (error: any) {
        return { success: false, message: error.message || 'รีเซ็ตรหัสผ่านไม่สำเร็จ' }
    }
}

// 5. ปลดล็อครหัส PIN (ล้างจำนวนครั้งที่กดผิด)
export async function unlockUserPin(employeeId: string) {
    const supabase = await createServerClient()
    try {
        const ctx = await getAuthorizedAdminContext(supabase)
        if (!ctx?.schoolId || !ctx.isAdmin) {
            return { success: false, message: 'เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่ปลดล็อค PIN ได้' }
        }

        const { error } = await supabase
            .schema('core')
            .from('employees')
            .update({ failed_pin_attempts: 0 })
            .eq('id', employeeId)
            .eq('school_id', ctx.schoolId)

        if (error) throw error

        revalidatePath('/smartschool/users')
        return { success: true, message: 'ปลดล็อครหัส PIN เรียบร้อยแล้ว' }
    } catch (error: any) {
        return { success: false, message: error.message || 'ปลดล็อค PIN ไม่สำเร็จ' }
    }
}