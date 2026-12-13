'use server'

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

export async function getPlanningDashboardData(requestedFiscalYear?: number) {
    const supabase = await createClient()

    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) {
            return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }
        }

        const [schoolRes, settingsRes, allProjectsRes, departmentsRes] = await Promise.all([
            supabase.schema('core').from('schools').select('id, name').eq('id', schoolId).maybeSingle(),
            supabase.schema('core').from('school_settings').select('school_name, educational_service_area').eq('school_id', schoolId).maybeSingle(),
            supabase.schema('core').from('projects').select('*').eq('school_id', schoolId).order('project_code', { ascending: true }),
            supabase.schema('core').from('departments').select('department_id, department_name').eq('school_id', schoolId)
        ])

        const allProjects = allProjectsRes.data || []
        const currentThaiFy = (new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear()) + 543

        const fiscalYearsSet = new Set<number>(allProjects.map((p: any) => Number(p.fiscal_year)).filter(Boolean))
        if (fiscalYearsSet.size === 0) fiscalYearsSet.add(currentThaiFy)
        const availableFiscalYears = Array.from(fiscalYearsSet).sort((a, b) => b - a)

        const activeFiscalYear =
            requestedFiscalYear && availableFiscalYears.includes(requestedFiscalYear)
                ? requestedFiscalYear
                : availableFiscalYears[0] || currentThaiFy

        const projects = allProjects.filter((p: any) => Number(p.fiscal_year) === activeFiscalYear)
        const projectIds = projects.map((p: any) => p.id)

        // แผนที่ชื่อกลุ่มบริหารจาก department_id
        const deptNameMap = new Map<string, string>()
        ;(departmentsRes.data || []).forEach((d: any) => {
            if (d.department_id && d.department_name && !deptNameMap.has(String(d.department_id))) {
                deptNameMap.set(String(d.department_id), String(d.department_name).trim())
            }
        })

        // ดึงกิจกรรมของโครงการในปีงบประมาณที่เลือก
        let activities: any[] = []
        if (projectIds.length > 0) {
            const { data: actsData } = await supabase
                .schema('core')
                .from('activities')
                .select('*')
                .eq('school_id', schoolId)
                .in('project_id', projectIds)
            activities = actsData || []
        }

        const activityIds = activities.map((a: any) => a.id)

        // ดึงคำขออนุมัติงบประมาณที่ผูกกับกิจกรรมเหล่านี้
        let requests: any[] = []
        if (activityIds.length > 0) {
            const { data: reqData } = await supabase
                .schema('core')
                .from('activity_requests')
                .select('id, activity_id, requested_budget, status')
                .eq('school_id', schoolId)
                .in('activity_id', activityIds)
            requests = reqData || []
        }

        // ดึงข้อมูลประมาณการรายรับและจำนวนนักเรียน (รองรับกรณีที่ยังไม่ได้สร้างตารางเสริม)
        let estimatedRevenueTotal = 0
        let totalStudents = 0

        const revRes = await supabase
            .schema('core')
            .from('annual_revenue_estimates')
            .select('estimated_amount, is_active')
            .eq('school_id', schoolId)
            .eq('fiscal_year', activeFiscalYear)

        if (!revRes.error && Array.isArray(revRes.data)) {
            estimatedRevenueTotal = revRes.data
                .filter((r: any) => r.is_active !== false)
                .reduce((sum: number, r: any) => sum + (Number(r.estimated_amount) || 0), 0)
        }

        const stuRes = await supabase
            .schema('core')
            .from('school_student_counts')
            .select('group_totals')
            .eq('school_id', schoolId)
            .eq('fiscal_year', activeFiscalYear)
            .maybeSingle()

        if (!stuRes.error && stuRes.data?.group_totals) {
            totalStudents = Number(stuRes.data.group_totals.ALL) || 0
        }

        // คำนวณตัวเลขภาพรวม
        const totalAllocated = activities.reduce((sum, a) => sum + (Number(a.budget_allocated) || 0), 0)
        const totalUsedDirect = activities.reduce((sum, a) => sum + (Number(a.used_budget) || 0), 0)

        const validRequests = requests.filter(
            r => !['DRAFT', 'CANCELLED', 'CANCELED', 'REJECTED'].includes(String(r.status || '').toUpperCase())
        )
        const totalRequested = validRequests.reduce((sum, r) => sum + (Number(r.requested_budget) || 0), 0)
        const effectiveCommitted = Math.max(totalUsedDirect, totalRequested)

        // จัดกลุ่มตามกลุ่มบริหาร (Department Breakdown)
        const projectMap = new Map<string, any>()
        projects.forEach((p: any) => projectMap.set(p.id, p))

        const deptAgg = new Map<
            string,
            {
                departmentId: string
                departmentName: string
                projectIds: Set<string>
                activityCount: number
                allocated: number
                committed: number
            }
        >()

        projects.forEach((p: any) => {
            const deptId = String(p.department_id || 'UNASSIGNED')
            const deptName = deptNameMap.get(deptId) || (deptId === 'UNASSIGNED' ? 'ไม่ระบุกลุ่มบริหาร' : `กลุ่มงาน ${deptId}`)
            if (!deptAgg.has(deptId)) {
                deptAgg.set(deptId, {
                    departmentId: deptId,
                    departmentName: deptName,
                    projectIds: new Set([p.id]),
                    activityCount: 0,
                    allocated: 0,
                    committed: 0
                })
            } else {
                deptAgg.get(deptId)!.projectIds.add(p.id)
            }
        })

        // ยอดขอใช้งบรายกิจกรรม
        const reqByActivity = new Map<string, number>()
        validRequests.forEach((r: any) => {
            const prev = reqByActivity.get(r.activity_id) || 0
            reqByActivity.set(r.activity_id, prev + (Number(r.requested_budget) || 0))
        })

        // จัดกลุ่มตามประเภทเงิน (Fund Type Breakdown)
        const fundAgg = new Map<string, { fundType: string; allocated: number; count: number }>()

        // นับสถานะกิจกรรม
        let pendingCount = 0
        let inProgressCount = 0
        let completedCount = 0

        activities.forEach((a: any) => {
            const proj = projectMap.get(a.project_id)
            const deptId = String(proj?.department_id || 'UNASSIGNED')
            const deptName = deptNameMap.get(deptId) || (deptId === 'UNASSIGNED' ? 'ไม่ระบุกลุ่มบริหาร' : `กลุ่มงาน ${deptId}`)

            if (!deptAgg.has(deptId)) {
                deptAgg.set(deptId, {
                    departmentId: deptId,
                    departmentName: deptName,
                    projectIds: new Set(proj?.id ? [proj.id] : []),
                    activityCount: 0,
                    allocated: 0,
                    committed: 0
                })
            }

            const alloc = Number(a.budget_allocated) || 0
            const used = Math.max(Number(a.used_budget) || 0, reqByActivity.get(a.id) || 0)

            const dEntry = deptAgg.get(deptId)!
            dEntry.activityCount += 1
            dEntry.allocated += alloc
            dEntry.committed += used

            const fName = String(a.fund_type || 'เงินอุดหนุนทั่วไป').trim() || 'เงินอุดหนุนทั่วไป'
            if (!fundAgg.has(fName)) {
                fundAgg.set(fName, { fundType: fName, allocated: 0, count: 0 })
            }
            const fEntry = fundAgg.get(fName)!
            fEntry.allocated += alloc
            fEntry.count += 1

            const st = String(a.status || 'PENDING').toUpperCase()
            if (['COMPLETED', 'DONE', 'FINISHED'].includes(st)) completedCount++
            else if (used > 0 || ['IN_PROGRESS', 'APPROVED', 'ACTIVE'].includes(st)) inProgressCount++
            else pendingCount++
        })

        const departmentStats = Array.from(deptAgg.values())
            .map(d => ({
                departmentId: d.departmentId,
                departmentName: d.departmentName,
                projectCount: d.projectIds.size,
                activityCount: d.activityCount,
                allocated: d.allocated,
                committed: d.committed
            }))
            .sort((a, b) => b.allocated - a.allocated)

        const fundTypeStats = Array.from(fundAgg.values()).sort((a, b) => b.allocated - a.allocated)

        // โครงการที่มีงบประมาณสูงสุด 5 อันดับแรก
        const projectBudgetMap = new Map<string, { allocated: number; committed: number; activityCount: number }>()
        activities.forEach((a: any) => {
            const cur = projectBudgetMap.get(a.project_id) || { allocated: 0, committed: 0, activityCount: 0 }
            cur.allocated += Number(a.budget_allocated) || 0
            cur.committed += Math.max(Number(a.used_budget) || 0, reqByActivity.get(a.id) || 0)
            cur.activityCount += 1
            projectBudgetMap.set(a.project_id, cur)
        })

        const topProjects = projects
            .map((p: any) => {
                const agg = projectBudgetMap.get(p.id) || { allocated: 0, committed: 0, activityCount: 0 }
                const deptName = deptNameMap.get(String(p.department_id)) || ''
                return {
                    id: p.id,
                    projectCode: p.project_code,
                    projectName: p.project_name,
                    departmentName: deptName,
                    activityCount: agg.activityCount,
                    allocated: agg.allocated,
                    committed: agg.committed
                }
            })
            .sort((a: any, b: any) => b.allocated - a.allocated)
            .slice(0, 5)

        return {
            success: true,
            data: {
                schoolName: settingsRes.data?.school_name || schoolRes.data?.name || 'สถานศึกษา',
                serviceArea: settingsRes.data?.educational_service_area || '',
                activeFiscalYear,
                availableFiscalYears,
                summary: {
                    estimatedRevenueTotal,
                    totalStudents,
                    totalAllocated,
                    effectiveCommitted,
                    remainingBudget: Math.max(0, totalAllocated - effectiveCommitted),
                    projectCount: projects.length,
                    activityCount: activities.length,
                    pendingCount,
                    inProgressCount,
                    completedCount
                },
                departmentStats,
                fundTypeStats,
                topProjects
            }
        }
    } catch (error: any) {
        console.error('getPlanningDashboardData Error:', error)
        return { success: false, error: error.message || 'ไม่สามารถโหลดข้อมูลงานแผนงานได้' }
    }
}