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

const SUSPENDED_STATUSES = new Set(['INACTIVE', 'SUSPENDED', 'DISABLED'])

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

function formatEmpName(e: any, fallback = ''): string {
    if (!e) return fallback
    if (e.full_name?.trim()) return String(e.full_name).trim()
    const joined = `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.replace(/\s+/g, ' ').trim()
    return joined || fallback
}

function parseCustomPermissions(raw: unknown): PermissionKey[] {
    let list: unknown[] = []
    if (Array.isArray(raw)) {
        list = raw
    } else if (typeof raw === 'string' && raw.trim()) {
        try {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) list = parsed
        } catch {
            return []
        }
    }
    const allowed = new Set<string>(ALL_PERMISSION_KEYS)
    return list.filter((item): item is PermissionKey => typeof item === 'string' && allowed.has(item))
}

/** ตรวจตำแหน่งผู้อำนวยการจริง (กัน false positive เช่น เลขานุการผู้อำนวยการ / รอง ผอ.) */
function isDirectorTitle(roleName?: unknown, positionTitle?: unknown): boolean {
    const norm = (s: unknown) => String(s || '').replace(/\s+/g, '').trim().toLowerCase()
    const r = norm(roleName)
    const p = norm(positionTitle)
    const combined = `${r} ${p}`

    const excluded = [
        'รองผู้อำนวยการ',
        'รองผอ',
        'ผู้ช่วยผู้อำนวยการ',
        'ผู้ช่วยผอ',
        'เลขานุการ',
        'เลขา',
        'หน้าห้อง',
        'ประจำห้อง',
        'ผู้ประสานงาน'
    ]
    if (excluded.some(kw => combined.includes(kw))) return false

    return (
        combined.includes('ผู้อำนวยการโรงเรียน') ||
        combined.includes('ผู้อำนวยการสถานศึกษา') ||
        combined.includes('ผอ.โรงเรียน') ||
        combined.includes('ผอ.สถานศึกษา') ||
        r === 'ผู้อำนวยการ' ||
        p === 'ผู้อำนวยการ' ||
        r === 'ผอ.' ||
        p === 'ผอ.'
    )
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
        case 'teacher':
        case 'academic':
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

        // หากเปิด Confirm Email บน Supabase ครบแล้ว สามารถเพิ่มเงื่อนไข && (isDev || authUser.email_confirmed_at) เพื่อเพิ่มความปลอดภัย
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

    const isOwnerOfCurrentSchool = Boolean(
        authUser &&
            ((schoolRow?.owner_id && schoolRow.owner_id === authUser.id) ||
                (!schoolRow && hasSmartSchoolWorkspace))
    )

    const schoolInfo = schoolRow
        ? {
              id: schoolRow.id,
              name: settingsRow?.school_name || schoolRow.name || 'สถานศึกษา',
              educational_service_area: settingsRow?.educational_service_area || '',
              logo_url:
                  settingsRow?.school_logo_url ||
                  settingsRow?.logo_url ||
                  schoolRow?.logo_url ||
                  (isOwnerOfCurrentSchool ? workspaceLogo : ''),
              current_academic_year: settingsRow?.current_academic_year || '',
              current_term: settingsRow?.current_term || '',
              affiliation_type: settingsRow?.affiliation_type || '',
              director_name:
                  settingsRow?.director_name ||
                  schoolRow?.finance_signatories?.director_name ||
                  ''
          }
        : null

    // 4. กรณีบัญชีถูกระงับ
    const empStatusUpper = String(employee?.account_status || '').trim().toUpperCase()
    if (employee && SUSPENDED_STATUSES.has(empStatusUpper) && !isOwnerOfCurrentSchool) {
        return {
            isAuthenticated: true,
            isSuspended: true,
            isAdminOrOwner: false,
            accessSource: 'EMPLOYEE',
            displayName: formatEmpName(employee, authUser?.email || 'บุคลากร'),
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
        String(employee?.system_role || '').trim().toLowerCase() === 'admin' ||
        String(employee?.system_role || '').trim().toUpperCase() === 'SCHOOL_ADMIN'

    if (isOwnerOfCurrentSchool || isEmpAdmin) {
        const fallbackAdminName =
            authUser?.user_metadata?.full_name ||
            authUser?.email?.split('@')[0] ||
            'ผู้ดูแลระบบโรงเรียน'

        return {
            isAuthenticated: Boolean(authUser),
            isSuspended: false,
            isAdminOrOwner: true,
            accessSource: isOwnerOfCurrentSchool ? 'OWNER' : 'EMPLOYEE',
            displayName: formatEmpName(employee, fallbackAdminName),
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
        const customPerms = parseCustomPermissions(employee.custom_permissions)
        const isDirectorByTitle = isDirectorTitle(employee.role_name, employee.position_title)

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
            displayName: formatEmpName(employee, authUser?.email || 'บุคลากร'),
            positionLabel: employee.role_name || employee.position_title || 'ครูและบุคลากร',
            roleLabel: isDirectorByTitle ? ROLE_PRESETS.DIRECTOR.label : mapped.label,
            roleCode: isDirectorByTitle ? 'DIRECTOR' : mapped.primaryRole,
            email: authUser?.email || employee.email || '',
            permissions: Array.from(permSet),
            school: schoolInfo
        }
    }

    // 7. กรณีอยู่ระหว่างพัฒนา (ยังไม่ได้ล็อกอินหรือยังไม่มีแถวผูกใน core.employees)
    // บน Development เปิดโหมดผู้ดูแลระบบให้ทดสอบได้เต็มที่ พร้อมระบุ accessSource = 'DEV_FALLBACK'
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

    // Production แต่ล็อกอินแล้วไม่มีแถวใน employees และไม่ได้เป็นเจ้าของโรงเรียน -> ไม่เปิดเผยข้อมูลโรงเรียนและยังไม่ให้สิทธิ์เมนู
    if (authUser) {
        return {
            isAuthenticated: true,
            isSuspended: false,
            isAdminOrOwner: false,
            accessSource: 'GUEST',
            displayName: authUser.email || 'ผู้ใช้งาน',
            positionLabel: 'รอผู้ดูแลระบบผูกข้อมูลบุคลากร',
            roleLabel: 'รอผูกบัญชีกับสถานศึกษา',
            roleCode: 'TEACHER',
            email: authUser.email || '',
            permissions: [],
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