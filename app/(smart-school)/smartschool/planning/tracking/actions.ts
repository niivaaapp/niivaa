'use server'

import { createClient } from '@/utils/supabase/server'

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

async function resolveCurrentSchoolId(supabase: any): Promise<string | null> {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    // 1) ค้นหาจากตารางบุคลากรด้วย user_id
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) return empByUid.school_id

    // 2) ค้นหาจากอีเมลในตารางบุคลากร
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

    // 3) ค้นหาจากผู้สร้าง/เจ้าของโรงเรียน (owner_id)
    const { data: ownedSchool } = await supabase
        .schema('core')
        .from('schools')
        .select('id')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

    if (ownedSchool?.id) return ownedSchool.id

    return null
}

// ============================================================================
// ดึงข้อมูลติดตามผลการดำเนินงานและการใช้งบประมาณ (Multi-Tenant Safe)
// ============================================================================

export async function getTrackingData(fiscalYear?: number) {
    const supabase = await createClient()
    const emptyFallback = {
        school: null,
        projects: [] as any[],
        activities: [] as any[],
        departments: [] as any[],
        employees: [] as any[],
        requests: [] as any[]
    }

    try {
        const school_id = await resolveCurrentSchoolId(supabase)
        if (!school_id) {
            return {
                success: false,
                error: 'ไม่พบข้อมูลสถานศึกษาของผู้ใช้งานนี้',
                ...emptyFallback
            }
        }

        let projectsQuery = supabase
            .schema('core')
            .from('projects')
            .select('*')
            .eq('school_id', school_id)
            .order('project_code', { ascending: true })

        if (fiscalYear) {
            projectsQuery = projectsQuery.eq('fiscal_year', Number(fiscalYear))
        }

        const [schoolRes, settingsRes, projectsRes, activitiesRes, departmentsRes, employeesRes, requestsRes] =
            await Promise.all([
                supabase.schema('core').from('schools').select('id, name').eq('id', school_id).maybeSingle(),
                supabase
                    .schema('core')
                    .from('school_settings')
                    .select('school_name, educational_service_area')
                    .eq('school_id', school_id)
                    .maybeSingle(),
                projectsQuery,
                supabase
                    .schema('core')
                    .from('activities')
                    .select('*')
                    .eq('school_id', school_id)
                    .order('activity_code', { ascending: true }),
                supabase.schema('core').from('departments').select('*').eq('school_id', school_id),
                supabase
                    .schema('core')
                    .from('employees')
                    .select('emp_code, prefix, first_name, last_name, position_title')
                    .eq('school_id', school_id)
                    .order('first_name', { ascending: true }),
                supabase
                    .schema('core')
                    .from('activity_requests')
                    .select('id, activity_id, project_id, request_no, request_date, requested_budget, status')
                    .eq('school_id', school_id)
            ])

        if (projectsRes.error) throw projectsRes.error
        if (activitiesRes.error) throw activitiesRes.error
        if (departmentsRes.error) throw departmentsRes.error
        if (employeesRes.error) throw employeesRes.error

        const projects = projectsRes.data || []
        const projectIdSet = new Set<string>(projects.map((p: any) => p.id))

        // กรองกิจกรรมให้ตรงกับโครงการ (กรณีระบุปีงบประมาณ)
        const rawActivities = (activitiesRes.data || []).filter((a: any) =>
            fiscalYear ? projectIdSet.has(a.project_id) : true
        )

        // คำนวณยอดกันเงินผูกพัน (คำขออนุมัติที่ยังไม่ PAID และยังไม่ถูกยกเลิก) แยกรายกิจกรรม
        const pendingCommitByActivity = new Map<string, number>()
        const reqCountByActivity = new Map<string, number>()

        ;(requestsRes.data || []).forEach((r: any) => {
            if (!r.activity_id) return
            const st = String(r.status || '').trim().toUpperCase()
            if (['DRAFT', 'CANCELLED', 'CANCELED', 'REJECTED', 'VOID'].includes(st)) return

            reqCountByActivity.set(r.activity_id, (reqCountByActivity.get(r.activity_id) || 0) + 1)

            if (st !== 'PAID') {
                const prev = pendingCommitByActivity.get(r.activity_id) || 0
                pendingCommitByActivity.set(r.activity_id, round2(prev + round2(r.requested_budget)))
            }
        })

        const enrichedActivities = rawActivities.map((a: any) => {
            const allocated = round2(a.budget_allocated)
            const actualUsed = round2(a.used_budget)
            const pendingCommitted = round2(pendingCommitByActivity.get(a.id) || 0)
            const effectiveUsed = round2(actualUsed + pendingCommitted)
            const remainingBudget = round2(Math.max(0, allocated - effectiveUsed))

            return {
                ...a,
                budget_allocated: allocated,
                used_budget: actualUsed,
                actual_used: actualUsed,
                pending_committed: pendingCommitted,
                effective_used: effectiveUsed,
                remaining_budget: remainingBudget,
                request_count: reqCountByActivity.get(a.id) || 0
            }
        })

        return {
            success: true,
            school: {
                id: school_id,
                name: settingsRes.data?.school_name || schoolRes.data?.name || 'สถานศึกษา',
                educational_service_area: settingsRes.data?.educational_service_area || ''
            },
            projects,
            activities: enrichedActivities,
            departments: departmentsRes.data || [],
            employees: employeesRes.data || [],
            requests: requestsRes.data || []
        }
    } catch (error: any) {
        console.error('Fetch Tracking Data Error:', error)
        return {
            success: false,
            error: error?.message || 'ไม่สามารถโหลดข้อมูลติดตามโครงการได้',
            ...emptyFallback
        }
    }
}