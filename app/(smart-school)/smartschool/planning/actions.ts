'use server'

import { createClient } from '@/utils/supabase/server'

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

export async function getPlanningDashboardData(requestedFiscalYear?: number) {
    const supabase = await createClient()

    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) {
            return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }
        }

        const [schoolRes, settingsRes, allProjectsRes, departmentsRes] = await Promise.all([
            supabase.schema('core').from('schools').select('id, name').eq('id', schoolId).maybeSingle(),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, academic_year')
                .eq('school_id', schoolId)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('projects')
                .select('*')
                .eq('school_id', schoolId)
                .order('project_code', { ascending: true }),
            supabase
                .schema('core')
                .from('departments')
                .select('department_id, department_name')
                .eq('school_id', schoolId)
        ])

        const allProjects = allProjectsRes.data || []
        const currentThaiFy =
            (new Date().getMonth() >= 9 ? new Date().getFullYear() + 1 : new Date().getFullYear()) + 543

        const fiscalYearsSet = new Set<number>(
            allProjects.map((p: any) => Number(p.fiscal_year)).filter(Boolean)
        )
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

        // ดึงข้อมูลประมาณการรายรับและจำนวนนักเรียน (รองรับกรณีที่ยังไม่ได้ตั้งค่าตารางเสริม)
        let estimatedRevenueTotal = 0
        let totalStudents = 0

        const [revRes, stuRes] = await Promise.all([
            supabase
                .schema('core')
                .from('annual_revenue_estimates')
                .select('estimated_amount, is_active')
                .eq('school_id', schoolId)
                .eq('fiscal_year', activeFiscalYear),
            supabase
                .schema('core')
                .from('school_student_counts')
                .select('group_totals')
                .eq('school_id', schoolId)
                .eq('fiscal_year', activeFiscalYear)
                .maybeSingle()
        ])

        if (!revRes.error && Array.isArray(revRes.data)) {
            estimatedRevenueTotal = round2(
                revRes.data
                    .filter((r: any) => r.is_active !== false)
                    .reduce((sum: number, r: any) => sum + (Number(r.estimated_amount) || 0), 0)
            )
        }

        if (!stuRes.error && stuRes.data?.group_totals) {
            totalStudents = Number(stuRes.data.group_totals.ALL) || 0
        }

        // หากยังไม่มีข้อมูลใน school_student_counts ให้ดึงยอดนับจริงจากทะเบียนนักเรียน (core.academic_students)
        if (totalStudents === 0) {
            const targetAcademicYear = String(settingsRes.data?.academic_year || activeFiscalYear)
            const { count: rosterCount, error: rosterErr } = await supabase
                .schema('core')
                .from('academic_students')
                .select('*', { count: 'exact', head: true })
                .eq('school_id', schoolId)
                .eq('academic_year', targetAcademicYear)
                .eq('status', 'ACTIVE')

            if (!rosterErr && typeof rosterCount === 'number') {
                totalStudents = rosterCount
            }
        }

        // =========================================================================
        // คำนวณตัวเลขงบประมาณ 3 สถานะ:
        // 1) totalAllocated        = งบประมาณตั้งไว้ตามแผน
        // 2) totalActualUsed       = ยอดตัดจ่ายจริงจากฎีกา (activities.used_budget)
        // 3) totalPendingCommitted = ยอดกันเงิน/ผูกพันที่รออนุมัติจ่าย (ไม่รวมรายการที่ PAID แล้ว)
        // =========================================================================
        const totalAllocated = round2(
            activities.reduce((sum, a) => sum + (Number(a.budget_allocated) || 0), 0)
        )
        const totalActualUsed = round2(
            activities.reduce((sum, a) => sum + (Number(a.used_budget) || 0), 0)
        )

        const pendingCommitments = requests.filter(
            r => !['DRAFT', 'CANCELLED', 'CANCELED', 'REJECTED', 'PAID'].includes(String(r.status || '').toUpperCase())
        )

        // ยอดกันเงินที่รอการเงินจ่ายแยกตามกิจกรรม
        const pendingReqByActivity = new Map<string, number>()
        pendingCommitments.forEach((r: any) => {
            const prev = pendingReqByActivity.get(r.activity_id) || 0
            pendingReqByActivity.set(r.activity_id, round2(prev + (Number(r.requested_budget) || 0)))
        })

        const totalPendingCommitted = round2(
            pendingCommitments.reduce((sum, r) => sum + (Number(r.requested_budget) || 0), 0)
        )
        const effectiveCommitted = round2(totalActualUsed + totalPendingCommitted)
        const remainingBudget = round2(Math.max(0, totalAllocated - effectiveCommitted))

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
                actualUsed: number
                pendingCommitted: number
                committed: number
            }
        >()

        projects.forEach((p: any) => {
            const deptId = String(p.department_id || 'UNASSIGNED')
            const deptName =
                deptNameMap.get(deptId) ||
                (deptId === 'UNASSIGNED' ? 'ไม่ระบุกลุ่มบริหาร' : `กลุ่มงาน ${deptId}`)
            if (!deptAgg.has(deptId)) {
                deptAgg.set(deptId, {
                    departmentId: deptId,
                    departmentName: deptName,
                    projectIds: new Set([p.id]),
                    activityCount: 0,
                    allocated: 0,
                    actualUsed: 0,
                    pendingCommitted: 0,
                    committed: 0
                })
            } else {
                deptAgg.get(deptId)!.projectIds.add(p.id)
            }
        })

        // จัดกลุ่มตามประเภทเงิน (Fund Type Breakdown)
        const fundAgg = new Map<string, { fundType: string; allocated: number; count: number }>()

        // นับสถานะกิจกรรม
        let pendingCount = 0
        let inProgressCount = 0
        let completedCount = 0

        // เตรียมยอดสรุปรายโครงการ (Top 5)
        const projectBudgetMap = new Map<
            string,
            { allocated: number; actualUsed: number; pendingCommitted: number; committed: number; activityCount: number }
        >()

        activities.forEach((a: any) => {
            const proj = projectMap.get(a.project_id)
            const deptId = String(proj?.department_id || 'UNASSIGNED')
            const deptName =
                deptNameMap.get(deptId) ||
                (deptId === 'UNASSIGNED' ? 'ไม่ระบุกลุ่มบริหาร' : `กลุ่มงาน ${deptId}`)

            if (!deptAgg.has(deptId)) {
                deptAgg.set(deptId, {
                    departmentId: deptId,
                    departmentName: deptName,
                    projectIds: new Set(proj?.id ? [proj.id] : []),
                    activityCount: 0,
                    allocated: 0,
                    actualUsed: 0,
                    pendingCommitted: 0,
                    committed: 0
                })
            }

            const alloc = round2(Number(a.budget_allocated) || 0)
            const actualUsed = round2(Number(a.used_budget) || 0)
            const pendingCommit = round2(pendingReqByActivity.get(a.id) || 0)
            const totalEngaged = round2(actualUsed + pendingCommit)

            const dEntry = deptAgg.get(deptId)!
            dEntry.activityCount += 1
            dEntry.allocated = round2(dEntry.allocated + alloc)
            dEntry.actualUsed = round2(dEntry.actualUsed + actualUsed)
            dEntry.pendingCommitted = round2(dEntry.pendingCommitted + pendingCommit)
            dEntry.committed = round2(dEntry.committed + totalEngaged)

            // สะสมยอดรายโครงการ
            if (a.project_id) {
                const pCur = projectBudgetMap.get(a.project_id) || {
                    allocated: 0,
                    actualUsed: 0,
                    pendingCommitted: 0,
                    committed: 0,
                    activityCount: 0
                }
                pCur.allocated = round2(pCur.allocated + alloc)
                pCur.actualUsed = round2(pCur.actualUsed + actualUsed)
                pCur.pendingCommitted = round2(pCur.pendingCommitted + pendingCommit)
                pCur.committed = round2(pCur.committed + totalEngaged)
                pCur.activityCount += 1
                projectBudgetMap.set(a.project_id, pCur)
            }

            const fName = String(a.fund_type || 'เงินอุดหนุนทั่วไป').trim() || 'เงินอุดหนุนทั่วไป'
            if (!fundAgg.has(fName)) {
                fundAgg.set(fName, { fundType: fName, allocated: 0, count: 0 })
            }
            const fEntry = fundAgg.get(fName)!
            fEntry.allocated = round2(fEntry.allocated + alloc)
            fEntry.count += 1

            const st = String(a.status || 'PENDING').toUpperCase()
            if (['COMPLETED', 'DONE', 'FINISHED'].includes(st)) completedCount++
            else if (totalEngaged > 0 || ['IN_PROGRESS', 'APPROVED', 'ACTIVE'].includes(st)) inProgressCount++
            else pendingCount++
        })

        const departmentStats = Array.from(deptAgg.values())
            .map(d => ({
                departmentId: d.departmentId,
                departmentName: d.departmentName,
                projectCount: d.projectIds.size,
                activityCount: d.activityCount,
                allocated: d.allocated,
                actualUsed: d.actualUsed,
                pendingCommitted: d.pendingCommitted,
                committed: d.committed
            }))
            .sort((a, b) => b.allocated - a.allocated)

        const fundTypeStats = Array.from(fundAgg.values()).sort((a, b) => b.allocated - a.allocated)

        const topProjects = projects
            .map((p: any) => {
                const agg = projectBudgetMap.get(p.id) || {
                    allocated: 0,
                    actualUsed: 0,
                    pendingCommitted: 0,
                    committed: 0,
                    activityCount: 0
                }
                const deptName = deptNameMap.get(String(p.department_id)) || ''
                return {
                    id: p.id,
                    projectCode: p.project_code,
                    projectName: p.project_name,
                    departmentName: deptName,
                    activityCount: agg.activityCount,
                    allocated: agg.allocated,
                    actualUsed: agg.actualUsed,
                    pendingCommitted: agg.pendingCommitted,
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
                    totalActualUsed,
                    totalPendingCommitted,
                    effectiveCommitted,
                    remainingBudget,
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