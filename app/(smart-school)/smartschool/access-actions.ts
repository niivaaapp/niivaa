'use server'

import { createClient } from '@/utils/supabase/server'
import {
    ALL_PERMISSION_KEYS,
    ROLE_PRESETS,
    resolveUserPermissions,
    type PermissionKey,
    type RolePresetCode
} from './nav-registry'

export interface SmartSchoolUserContext {
    isAuthenticated: boolean
    isSuspended: boolean
    isAdminOrOwner: boolean
    accessSource: 'OWNER' | 'EMPLOYEE' | 'DEV_FALLBACK' | 'GUEST'
    displayName: string
    positionLabel: string
    roleLabel: string
    roleCode: RolePresetCode
    email: string
    permissions: PermissionKey[]
    school: {
        id: string
        name: string
        educational_service_area: string
        logo_url: string
        current_academic_year: string
        current_term: string
        affiliation_type: string
        director_name: string
    } | null
}

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

/** แปลงค่า system_role เดิม (Admin/HR/Finance/User) และค่าใหม่ ให้เป็นชุด RolePresetCode */
function mapSystemRoleToPresets(systemRole?: string | null): {
    presets: RolePresetCode[]
    primaryRole: RolePresetCode
    label: string
} {
    const raw = String(systemRole || '').trim()
    const upper = raw.toUpperCase()

    // รองรับค่า Preset ใหม่โดยตรง
    if (upper in ROLE_PRESETS) {
        const code = upper as RolePresetCode
        return { presets: [code], primaryRole: code, label: ROLE_PRESETS[code].label }
    }

    // รองรับค่าเดิมจากหน้า /smartschool/users
    switch (raw.toLowerCase()) {
        case 'admin':
            return { presets: ['SCHOOL_ADMIN'], primaryRole: 'SCHOOL_ADMIN', label: 'ผู้ดูแลระบบโรงเรียน (Admin)' }
        case 'director':
            return { presets: ['DIRECTOR'], primaryRole: 'DIRECTOR', label: ROLE_PRESETS.DIRECTOR.label }
        case 'hr':
            return { presets: ['HR_OFFICER'], primaryRole: 'HR_OFFICER', label: ROLE_PRESETS.HR_OFFICER.label }
        case 'finance':
            // ค่าเดิมใน /smartschool/users ระบุว่า "Finance (การเงิน/พัสดุ)" จึงให้สิทธิ์ทั้ง 2 ฝ่ายเพื่อไม่ให้กระทบผู้ใช้เดิม
            return {
                presets: ['FINANCE_OFFICER', 'PROCUREMENT_OFFICER'],
                primaryRole: 'FINANCE_OFFICER',
                label: 'เจ้าหน้าที่การเงิน / พัสดุ'
            }
        case 'procurement':
            return {
                presets: ['PROCUREMENT_OFFICER'],
                primaryRole: 'PROCUREMENT_OFFICER',
                label: ROLE_PRESETS.PROCUREMENT_OFFICER.label
            }
        case 'plan':
        case 'planning':
            return { presets: ['PLAN_OFFICER'], primaryRole: 'PLAN_OFFICER', label: ROLE_PRESETS.PLAN_OFFICER.label }
        case 'user':
        default:
            return { presets: ['TEACHER'], primaryRole: 'TEACHER', label: ROLE_PRESETS.TEACHER.label }
    }
}

export async function getSmartSchoolUserContext(): Promise<SmartSchoolUserContext> {
    const supabase = await createClient()
    const isDev = process.env.NODE_ENV !== 'production'

    const { data: authData } = await supabase.auth.getUser()
    const authUser = authData?.user || null

    // 1. ค้นหาข้อมูลพนักงานที่ผูกกับบัญชีที่ล็อกอิน (เรียง ACTIVE ขึ้นก่อน และใส่ limit(1) ป้องกัน Error กรณีมีหลายแถว)
    let employee: any = null
    if (authUser) {
        const { data: empByUid } = await supabase
            .schema('core')
            .from('employees')
            .select('*')
            .eq('user_id', authUser.id)
            .order('account_status', { ascending: true })
            .limit(1)
            .maybeSingle()

        employee = empByUid || null

        if (!employee && authUser.email) {
            const { data: empByEmail } = await supabase
                .schema('core')
                .from('employees')
                .select('*')
                .ilike('email', escapeIlikePattern(authUser.email.trim()))
                .order('account_status', { ascending: true })
                .limit(1)
                .maybeSingle()
            employee = empByEmail || null
        }
    }

    // 2. ตรวจสอบความเป็นเจ้าของโรงเรียน (core.schools.owner_id) และ SmartSchool Workspace
    let ownedSchoolRow: any = null
    let hasSmartSchoolWorkspace = false
    let workspaceLogo = ''

    if (authUser) {
        const [ownedSchoolRes, ownedWorkspacesRes] = await Promise.all([
            supabase
                .schema('core')
                .from('schools')
                .select('*')
                .eq('owner_id', authUser.id)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .from('workspaces')
                .select('id, service_code, workspace_name, logo_url')
                .eq('owner_id', authUser.id)
        ])

        ownedSchoolRow = ownedSchoolRes.data || null

        const smartWorkspaces = (ownedWorkspacesRes.data || []).filter((w: any) =>
            String(w.service_code || '').toLowerCase().includes('school')
        )
        if (smartWorkspaces.length > 0) {
            hasSmartSchoolWorkspace = true
            workspaceLogo = smartWorkspaces[0]?.logo_url || ''
        }
    }

    // 3. โหลดข้อมูลโรงเรียนและ school_settings ตามสิทธิ์จริงของผู้ใช้ (Multi-Tenant Isolation)
    let schoolRow: any = null
    if (employee?.school_id) {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('*')
            .eq('id', employee.school_id)
            .maybeSingle()
        schoolRow = data || null
    }

    if (!schoolRow && ownedSchoolRow) {
        schoolRow = ownedSchoolRow
    }

    // ใช้ fallback .limit(1) เฉพาะโหมดพัฒนา (Development) เท่านั้น เพื่อไม่ให้ข้อมูลโรงเรียนรั่วไหลใน Production
    if (!schoolRow && isDev) {
        const { data } = await supabase.schema('core').from('schools').select('*').limit(1)
        schoolRow = data?.[0] || null
    }

    let settingsRow: any = null
    if (schoolRow?.id) {
        const { data } = await supabase
            .schema('core')
            .from('school_settings')
            .select('*')
            .eq('school_id', schoolRow.id)
            .maybeSingle()
        settingsRow = data || null
    }

    const schoolInfo = schoolRow
        ? {
              id: schoolRow.id,
              name: settingsRow?.school_name || schoolRow.name || 'สถานศึกษา',
              educational_service_area: settingsRow?.educational_service_area || '',
              logo_url: settingsRow?.logo_url || workspaceLogo || '',
              current_academic_year: settingsRow?.current_academic_year || '',
              current_term: settingsRow?.current_term || '',
              affiliation_type: settingsRow?.affiliation_type || '',
              director_name: settingsRow?.director_name || ''
          }
        : null

    const isOwnerOfCurrentSchool = Boolean(
        authUser &&
            ((schoolRow?.owner_id && schoolRow.owner_id === authUser.id) ||
                (!schoolRow && hasSmartSchoolWorkspace))
    )

    // 4. กรณีบัญชีถูกระงับ
    if (employee && employee.account_status === 'INACTIVE' && !isOwnerOfCurrentSchool) {
        return {
            isAuthenticated: true,
            isSuspended: true,
            isAdminOrOwner: false,
            accessSource: 'EMPLOYEE',
            displayName: `${employee.prefix || ''}${employee.first_name || ''} ${employee.last_name || ''}`.trim(),
            positionLabel: employee.position_title || employee.role_name || '',
            roleLabel: 'บัญชีถูกระงับการใช้งาน',
            roleCode: 'TEACHER',
            email: authUser?.email || employee.email || '',
            permissions: [],
            school: schoolInfo
        }
    }

    // 5. กรณีเจ้าของโรงเรียน/Workspace SmartSchool หรือพนักงานที่เป็น Admin
    const isEmpAdmin =
        String(employee?.system_role || '').toLowerCase() === 'admin' ||
        String(employee?.system_role || '').toUpperCase() === 'SCHOOL_ADMIN'

    if (isOwnerOfCurrentSchool || isEmpAdmin) {
        const fullName = employee
            ? `${employee.prefix || ''}${employee.first_name || ''} ${employee.last_name || ''}`.trim()
            : authUser?.user_metadata?.full_name || authUser?.email?.split('@')[0] || 'ผู้ดูแลระบบโรงเรียน'

        return {
            isAuthenticated: Boolean(authUser),
            isSuspended: false,
            isAdminOrOwner: true,
            accessSource: isOwnerOfCurrentSchool ? 'OWNER' : 'EMPLOYEE',
            displayName: fullName,
            positionLabel: employee?.position_title || employee?.role_name || 'ผู้ดูแลระบบสถานศึกษา',
            roleLabel: 'ผู้ดูแลระบบโรงเรียน (Admin)',
            roleCode: 'SCHOOL_ADMIN',
            email: authUser?.email || employee?.email || '',
            permissions: [...ALL_PERMISSION_KEYS],
            school: schoolInfo
        }
    }

    // 6. กรณีพนักงานทั่วไปที่มีแถวใน core.employees
    if (employee) {
        const mapped = mapSystemRoleToPresets(employee.system_role)
        let customPerms: PermissionKey[] = []
        if (Array.isArray(employee.custom_permissions)) {
            customPerms = employee.custom_permissions
        } else if (typeof employee.custom_permissions === 'string' && employee.custom_permissions.trim()) {
            try {
                const parsed = JSON.parse(employee.custom_permissions)
                if (Array.isArray(parsed)) customPerms = parsed
            } catch {
                customPerms = []
            }
        }

        // ตรวจเพิ่มเติมจาก role_name เผื่อแอดมินตั้งตำแหน่งผู้อำนวยการไว้ใน HR
        const roleText = `${employee.role_name || ''} ${employee.position_title || ''}`
        const isDirectorByTitle =
            roleText.includes('ผู้อำนวยการ') &&
            !roleText.includes('รองผู้อำนวยการ') &&
            !roleText.includes('ผู้ช่วยผู้อำนวยการ')
        const effectivePresets: RolePresetCode[] = isDirectorByTitle
            ? Array.from(new Set([...mapped.presets, 'DIRECTOR']))
            : mapped.presets

        const permSet = resolveUserPermissions({
            roles: effectivePresets,
            customPermissions: customPerms
        })

        return {
            isAuthenticated: true,
            isSuspended: false,
            isAdminOrOwner: false,
            accessSource: 'EMPLOYEE',
            displayName: `${employee.prefix || ''}${employee.first_name || ''} ${employee.last_name || ''}`.trim(),
            positionLabel: employee.role_name || employee.position_title || 'ครูและบุคลากร',
            roleLabel: isDirectorByTitle ? ROLE_PRESETS.DIRECTOR.label : mapped.label,
            roleCode: isDirectorByTitle ? 'DIRECTOR' : mapped.primaryRole,
            email: authUser?.email || employee.email || '',
            permissions: Array.from(permSet),
            school: schoolInfo
        }
    }

    // 7. กรณีอยู่ระหว่างพัฒนา (ยังไม่ได้ล็อกอินหรือยังไม่มีแถวผูกใน core.employees)
    // บน Development เปิดโหมดผู้ดูแลระบบให้ทดสอบได้เต็มที่ พร้อมแสดงป้ายแจ้งเตือนชัดเจน
    if (isDev) {
        return {
            isAuthenticated: Boolean(authUser),
            isSuspended: false,
            isAdminOrOwner: true,
            accessSource: 'DEV_FALLBACK',
            displayName: authUser?.email || 'โหมดพัฒนา (Admin Preview)',
            positionLabel: 'ยังไม่ได้ผูกบัญชีกับ core.employees',
            roleLabel: 'โหมดทดสอบสิทธิ์ (Admin)',
            roleCode: 'SCHOOL_ADMIN',
            email: authUser?.email || '',
            permissions: [...ALL_PERMISSION_KEYS],
            school: schoolInfo
        }
    }

    // Production แต่ล็อกอินแล้วไม่มีแถวใน employees และไม่ได้เป็นเจ้าของโรงเรียน -> ไม่เปิดเผยข้อมูลโรงเรียนอื่น
    if (authUser) {
        return {
            isAuthenticated: true,
            isSuspended: false,
            isAdminOrOwner: false,
            accessSource: 'GUEST',
            displayName: authUser.email || 'ผู้ใช้งาน',
            positionLabel: 'รอผู้ดูแลระบบผูกข้อมูลบุคลากร',
            roleLabel: ROLE_PRESETS.TEACHER.label,
            roleCode: 'TEACHER',
            email: authUser.email || '',
            permissions: [...ROLE_PRESETS.TEACHER.permissions],
            school: null
        }
    }

    return {
        isAuthenticated: false,
        isSuspended: false,
        isAdminOrOwner: false,
        accessSource: 'GUEST',
        displayName: 'ผู้เยี่ยมชม',
        positionLabel: 'กรุณาเข้าสู่ระบบ',
        roleLabel: 'ยังไม่เข้าสู่ระบบ',
        roleCode: 'TEACHER',
        email: '',
        permissions: [],
        school: null
    }
}