'use server'

import { createClient } from '@/utils/supabase/server'

// ============================================================================
// Types
// ============================================================================

export interface ProjectListSummary {
    request_id: string
    fiscal_year: number
    request_no: string
    request_date: string
    activity_id: string
    activity_code: string
    activity_name: string
    project_name: string
    fund_type: string
    subdepartment_name: string
    department_name: string
    requester_name: string
    requested_budget: number
    item_count: number
    has_procurement: boolean
    procurement_id: string | null
    procurement_type: string | null
    is_wor_119: boolean
    report_no: string | null
    order_no: string | null
    has_execution: boolean
    po_no: string | null
    inspection_no: string | null
    inspection_date: string | null
    requisition_no: string | null
    has_assets: boolean
    asset_count: number
}

export interface PlanSignatoryChain {
    requesterName: string
    requesterPosition: string
    subdeptHeadTitle: string
    subdeptHeadName: string
    deptDeputyTitle: string
    deptDeputyName: string
    planHeadName: string
    budgetHeadName: string
    deputyBudgetName: string
    directorName: string
}

export interface ProjectPrintBundle {
    school: any
    settings: any
    req: any
    activity: any
    project: any
    deptInfo: any
    resolvedDocNo: string
    materials: any[]
    allExpenseItems: any[]
    procurement: any | null
    committees: any[]
    execution: any | null
    wor119Receipts?: any[]
    vendor: any | null
    employees: any[]
    linkedAssets: any[]
    linkedVoucher: any | null
    signatoryChain: PlanSignatoryChain
    directorName: string
    supplyOfficerName: string
    headOfficerName: string
    financeOfficerName: string
}

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function getThaiFiscalYear(dateStr?: string | null): number {
    if (dateStr) {
        const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (m) {
            const y = Number(m[1])
            const mo = Number(m[2])
            return (mo >= 10 ? y + 1 : y) + 543
        }
    }
    const d = new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

function formatEmpName(e: any): string {
    if (!e) return ''
    return `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim()
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(supabase: any) {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    let schoolId: string | null = null

    // 1) ค้นหาจากตารางบุคลากรด้วย user_id
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id')
        .eq('user_id', user.id)
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        schoolId = empByUid.school_id
    }

    // 2) ค้นหาจากอีเมลในตารางบุคลากร
    if (!schoolId && user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id')
            .ilike('email', user.email)
            .limit(1)
            .maybeSingle()

        if (empByEmail?.school_id) {
            schoolId = empByEmail.school_id
        }
    }

    // 3) ค้นหาจากผู้สร้าง/เจ้าของโรงเรียน (owner_id)
    if (!schoolId) {
        const { data: ownedSchool } = await supabase
            .schema('core')
            .from('schools')
            .select('*')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool || null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('*')
        .eq('id', schoolId)
        .maybeSingle()

    return school || null
}

// ============================================================================
// 1. โหลดข้อมูลตั้งต้นของศูนย์กลางการสั่งพิมพ์ (ทั้ง 2 โหมด)
// ============================================================================

export async function getPrintCenterSetup() {
    const supabase = await createClient()
    const warnings: string[] = []
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [
            settingsRes,
            deptsRes,
            employeesRes,
            projectsRes,
            activitiesRes,
            requestsRes,
            procsRes,
            execsRes,
            ordersRes,
            vouchersRes,
            memosRes,
            assetsRes,
            matItemsRes
        ] = await Promise.all([
            supabase.schema('core').from('school_settings').select('*').eq('school_id', school.id).maybeSingle(),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', school.id)
                .order('first_name', { ascending: true }),
            supabase.schema('core').from('projects').select('*').eq('school_id', school.id),
            supabase.schema('core').from('activities').select('*').eq('school_id', school.id),
            supabase
                .schema('core')
                .from('activity_requests')
                .select('*')
                .eq('school_id', school.id)
                .order('created_at', { ascending: false })
                .limit(200),
            supabase.schema('core').from('procurements').select('*').eq('school_id', school.id),
            supabase.schema('core').from('procurement_executions').select('*').eq('school_id', school.id),
            supabase
                .schema('core')
                .from('school_order_logs')
                .select('*')
                .eq('school_id', school.id)
                .order('order_date', { ascending: false })
                .limit(200),
            supabase
                .schema('core')
                .from('payment_vouchers')
                .select('*')
                .eq('school_id', school.id)
                .order('voucher_date', { ascending: false })
                .limit(200),
            supabase
                .schema('core')
                .from('finance_approval_memos')
                .select('*')
                .eq('school_id', school.id)
                .neq('status', 'CANCELLED')
                .order('memo_date', { ascending: false })
                .limit(200),
            supabase
                .schema('core')
                .from('fixed_assets')
                .select('*')
                .eq('school_id', school.id)
                .order('acquired_date', { ascending: false })
                .limit(300),
            supabase
                .schema('core')
                .from('material_items')
                .select('*')
                .eq('school_id', school.id)
                .order('material_code', { ascending: true })
        ])

        if (requestsRes.error) warnings.push(`activity_requests: ${requestsRes.error.message}`)
        if (ordersRes.error) warnings.push(`school_order_logs: ${ordersRes.error.message}`)
        if (vouchersRes.error) warnings.push(`payment_vouchers: ${vouchersRes.error.message}`)
        if (assetsRes.error) warnings.push(`fixed_assets: ${assetsRes.error.message}`)
        if (matItemsRes.error) warnings.push(`material_items: ${matItemsRes.error.message}`)

        // ดึงรายการค่าใช้จ่ายเฉพาะของคำขออนุมัติในโรงเรียนนี้ (ปลอดภัยแม้ไม่มีคอลัมน์ school_id บน request_expense_items)
        const requestIds = (requestsRes.data || []).map((r: any) => r.id).filter(Boolean)
        let reqItemsData: any[] = []
        if (requestIds.length > 0) {
            const { data: itemsData, error: itemsErr } = await supabase
                .schema('core')
                .from('request_expense_items')
                .select('id, request_id, expense_type, total_price, procurement_id')
                .in('request_id', requestIds)
            if (itemsErr) warnings.push(`request_expense_items: ${itemsErr.message}`)
            reqItemsData = itemsData || []
        }

        const deptMap = new Map<string, any>()
        const deptByMainIdMap = new Map<string, any>()
        ;(deptsRes.data || []).forEach((d: any) => {
            if (d.subdepartment_id) deptMap.set(String(d.subdepartment_id), d)
            if (d.department_id && !deptByMainIdMap.has(String(d.department_id))) {
                deptByMainIdMap.set(String(d.department_id), d)
            }
        })

        const projMap = new Map<string, any>((projectsRes.data || []).map((p: any) => [p.id, p]))
        const actMap = new Map<string, any>((activitiesRes.data || []).map((a: any) => [a.id, a]))
        const empMap = new Map<string, any>((employeesRes.data || []).map((e: any) => [e.emp_code, e]))

        const procByReqMap = new Map<string, any>()
        ;(procsRes.data || []).forEach((pr: any) => {
            if (pr.request_id && !procByReqMap.has(pr.request_id)) procByReqMap.set(pr.request_id, pr)
        })

        const execByProcMap = new Map<string, any>()
        ;(execsRes.data || []).forEach((ex: any) => {
            if (ex.procurement_id) execByProcMap.set(ex.procurement_id, ex)
        })

        const itemsByReqMap = new Map<string, any[]>()
        reqItemsData.forEach((it: any) => {
            const arr = itemsByReqMap.get(it.request_id) || []
            arr.push(it)
            itemsByReqMap.set(it.request_id, arr)
        })

        const assetCountByProc = new Map<string, number>()
        ;(assetsRes.data || []).forEach((fa: any) => {
            if (fa.procurement_id) {
                assetCountByProc.set(fa.procurement_id, (assetCountByProc.get(fa.procurement_id) || 0) + 1)
            }
        })

        const projectList: ProjectListSummary[] = (requestsRes.data || []).map((req: any) => {
            const act = actMap.get(req.activity_id) || null
            const proj = projMap.get(req.project_id || act?.project_id) || null
            const dept =
                (act?.subdepartment_id ? deptMap.get(String(act.subdepartment_id)) : null) ||
                (req.subdepartment_id ? deptMap.get(String(req.subdepartment_id)) : null) ||
                (req.department_id ? deptByMainIdMap.get(String(req.department_id)) : null) ||
                null
            const proc = procByReqMap.get(req.id) || null
            const exec = proc ? execByProcMap.get(proc.id) || null : null
            const items = itemsByReqMap.get(req.id) || []
            const reqDate = String(req.request_date || req.doc_date || req.memo_date || req.created_at || '').slice(0, 10)
            const fiscalYear = Number(req.fiscal_year || act?.fiscal_year || getThaiFiscalYear(reqDate))
            const sumItems = round2(items.reduce((s, x) => s + Number(x.total_price || 0), 0))
            const empOwner =
                (req.requester_emp_code ? empMap.get(req.requester_emp_code) : null) ||
                (req.emp_code ? empMap.get(req.emp_code) : null) ||
                (act?.owner_emp_code ? empMap.get(act.owner_emp_code) : null)
            const reqName =
                req.requester_name ||
                req.owner_name ||
                req.proposer_name ||
                (empOwner ? formatEmpName(empOwner) : '') ||
                '-'
            const assetCount = proc ? assetCountByProc.get(proc.id) || 0 : 0

            return {
                request_id: req.id,
                fiscal_year: fiscalYear,
                request_no: String(req.request_no || req.doc_no || req.memo_no || '').trim(),
                request_date: reqDate,
                activity_id: req.activity_id || '',
                activity_code: act?.activity_code || '',
                activity_name: act?.activity_name || req.subject || req.purpose || 'ไม่ระบุชื่อกิจกรรม',
                project_name: proj?.project_name || '',
                fund_type: act?.fund_type || req.fund_type || 'เงินอุดหนุนรายหัว',
                subdepartment_name: dept?.subdepartment_name || '',
                department_name: dept?.department_name || '',
                requester_name: reqName,
                requested_budget: round2(
                    req.requested_budget || req.total_budget || req.budget_amount || proc?.total_budget || sumItems || 0
                ),
                item_count: items.length,
                has_procurement: Boolean(proc),
                procurement_id: proc?.id || null,
                procurement_type: proc?.procurement_type || null,
                is_wor_119: Boolean(proc?.is_wor_119),
                report_no: proc?.report_no || null,
                order_no: proc?.order_no || null,
                has_execution: Boolean(exec),
                po_no: exec?.po_no || null,
                inspection_no: exec?.inspection_no || null,
                inspection_date: exec?.inspection_date || null,
                requisition_no: exec?.requisition_no || null,
                has_assets: assetCount > 0,
                asset_count: assetCount
            }
        })

        const procMap = new Map<string, any>((procsRes.data || []).map((p: any) => [p.id, p]))
        const projectByProcIdMap = new Map<string, ProjectListSummary>()
        projectList.forEach(p => {
            if (p.procurement_id) projectByProcIdMap.set(p.procurement_id, p)
        })

        const inspectionList = (execsRes.data || [])
            .filter((ex: any) => ex.inspection_no || ex.inspection_date)
            .map((ex: any) => {
                const proc = procMap.get(ex.procurement_id) || null
                const reqSummary = projectByProcIdMap.get(ex.procurement_id) || null
                return {
                    id: ex.id,
                    request_id: reqSummary?.request_id || proc?.request_id || '',
                    procurement_id: ex.procurement_id,
                    fiscal_year: Number(ex.fiscal_year || getThaiFiscalYear(ex.inspection_date)),
                    inspection_no: ex.inspection_no || '-',
                    inspection_date: ex.inspection_date || ex.delivery_date || '',
                    po_no: ex.po_no || '-',
                    requisition_no: ex.requisition_no || null,
                    activity_name: reqSummary?.activity_name || proc?.reason_text || proc?.reason || 'รายการจัดซื้อจัดจ้าง',
                    net_amount: round2(ex.net_amount || ex.quoted_total || proc?.total_budget || 0),
                    procurement_type: proc?.procurement_type || 'BUY'
                }
            })
            .sort((a: any, b: any) => String(b.inspection_date).localeCompare(String(a.inspection_date)))

        const settings = settingsRes.data || null
        const activeMaterialItems = (matItemsRes.data || []).filter((m: any) => m.is_active !== false)

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settings?.school_name || school.name || 'โรงเรียน',
                    educational_service_area: settings?.educational_service_area || '',
                    address: school.address || settings?.address || '',
                    director_name: settings?.director_name || ''
                },
                projectList,
                crossModule: {
                    orders: ordersRes.data || [],
                    inspections: inspectionList,
                    vouchers: vouchersRes.data || [],
                    financeMemos: memosRes.data || [],
                    fixedAssets: assetsRes.data || [],
                    materialItems: activeMaterialItems
                },
                warnings
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. โหลดชุดเอกสารสมบูรณ์ของโครงการที่เลือก (Project Bundle)
// ============================================================================

export async function getProjectPrintBundle(requestId: string): Promise<{
    success: boolean
    data?: ProjectPrintBundle
    error?: string
}> {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        const { data: req, error: reqErr } = await supabase
            .schema('core')
            .from('activity_requests')
            .select('*')
            .eq('id', requestId)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (reqErr) throw reqErr
        if (!req) return { success: false, error: 'ไม่พบข้อมูลคำขออนุมัติโครงการในสถานศึกษาของคุณ' }

        const [
            settingsRes,
            activityRes,
            projectRes,
            allItemsRes,
            employeesRes,
            deptsRes,
            procRes,
            docLogsRes
        ] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('*')
                .eq('school_id', currentSchool.id)
                .maybeSingle(),
            req.activity_id
                ? supabase
                      .schema('core')
                      .from('activities')
                      .select('*')
                      .eq('id', req.activity_id)
                      .eq('school_id', currentSchool.id)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            req.project_id
                ? supabase
                      .schema('core')
                      .from('projects')
                      .select('*')
                      .eq('id', req.project_id)
                      .eq('school_id', currentSchool.id)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            supabase
                .schema('core')
                .from('request_expense_items')
                .select('*')
                .eq('request_id', requestId)
                .order('seq_no', { ascending: true }),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', currentSchool.id)
                .order('first_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', currentSchool.id),
            supabase
                .schema('core')
                .from('procurements')
                .select('*')
                .eq('request_id', requestId)
                .eq('school_id', currentSchool.id)
                .limit(1),
            supabase
                .schema('core')
                .from('department_doc_logs')
                .select('*')
                .eq('school_id', currentSchool.id)
                .order('created_at', { ascending: false })
                .limit(100)
        ])

        const activity = activityRes.data || null
        let project = projectRes.data || null
        if (!project && activity?.project_id) {
            const { data: p2 } = await supabase
                .schema('core')
                .from('projects')
                .select('*')
                .eq('id', activity.project_id)
                .eq('school_id', currentSchool.id)
                .maybeSingle()
            project = p2 || null
        }

        const allDepts = deptsRes.data || []
        const deptInfo =
            (activity?.subdepartment_id
                ? allDepts.find((d: any) => String(d.subdepartment_id) === String(activity.subdepartment_id))
                : null) ||
            (req.subdepartment_id
                ? allDepts.find((d: any) => String(d.subdepartment_id) === String(req.subdepartment_id))
                : null) ||
            (req.department_id
                ? allDepts.find((d: any) => String(d.department_id) === String(req.department_id))
                : null) ||
            null

        // หาเลขที่บันทึกข้อความ (เช่น ทป.09 001/2570)
        const docLogs = docLogsRes.data || []
        const directDocNo = String(req.doc_no || req.request_no || req.memo_no || req.doc_number || '').trim()
        const matchedLog =
            !directDocNo && deptInfo?.doc_prefix
                ? docLogs.find(
                      (l: any) =>
                          l.doc_prefix === deptInfo.doc_prefix &&
                          (l.subject?.includes(activity?.activity_name || '') ||
                              l.doc_date === (req.request_date || req.doc_date))
                  )
                : null
        const resolvedDocNo = directDocNo || matchedLog?.full_doc_no || ''

        const procurement = procRes.data?.[0] || null
        let committees: any[] = []
        let execution: any = null
        let wor119Receipts: any[] = []
        let vendor: any = null
        let linkedAssets: any[] = []
        let linkedVoucher: any = null

        if (procurement) {
            const [commRes, execRes, assetsRes, wor119Res] = await Promise.all([
                supabase
                    .schema('core')
                    .from('procurement_committees')
                    .select('*')
                    .eq('procurement_id', procurement.id)
                    .order('seq_no', { ascending: true }),
                supabase
                    .schema('core')
                    .from('procurement_executions')
                    .select('*')
                    .eq('procurement_id', procurement.id)
                    .eq('school_id', currentSchool.id)
                    .maybeSingle(),
                supabase
                    .schema('core')
                    .from('fixed_assets')
                    .select('*')
                    .eq('procurement_id', procurement.id)
                    .eq('school_id', currentSchool.id)
                    .order('asset_code', { ascending: true }),
                procurement.is_wor_119
                    ? supabase
                          .schema('core')
                          .from('wor119_receipts')
                          .select('*')
                          .eq('procurement_id', procurement.id)
                          .eq('school_id', currentSchool.id)
                          .order('seq_no', { ascending: true })
                    : Promise.resolve({ data: [] as any[] })
            ])
            committees = commRes.data || []
            execution = execRes.data || null
            linkedAssets = assetsRes.data || []
            wor119Receipts = wor119Res.data || []

            if (execution?.vendor_id) {
                const { data: vData } = await supabase
                    .schema('core')
                    .from('vendors')
                    .select('*')
                    .eq('id', execution.vendor_id)
                    .eq('school_id', currentSchool.id)
                    .maybeSingle()
                vendor = vData || null
            }

            if (procurement.voucher_no || execution?.voucher_no) {
                const vNo = procurement.voucher_no || execution?.voucher_no
                const { data: vRec } = await supabase
                    .schema('core')
                    .from('payment_vouchers')
                    .select('*')
                    .eq('school_id', currentSchool.id)
                    .eq('voucher_no', vNo)
                    .maybeSingle()
                linkedVoucher = vRec || null
            }
        }

        const employees = employeesRes.data || []
        const empMap = new Map<string, any>(employees.map((e: any) => [e.emp_code, e]))
        const findByRole = (kws: string[]) =>
            employees.find((e: any) => {
                const txt = `${e.role_name || ''} ${e.position_title || ''}`
                return kws.some(k => txt.includes(k))
            })

        const settings = settingsRes.data || null
        const directorEmp = findByRole(['ผู้อำนวยการโรงเรียน', 'ผู้อำนวยการสถานศึกษา'])
        const directorName = settings?.director_name || formatEmpName(directorEmp) || ''

        // สายผู้ลงนาม 6 ตำแหน่งสำหรับบันทึกขออนุญาตดำเนินโครงการ
        const reqOwnerEmp =
            (req.requester_emp_code ? empMap.get(req.requester_emp_code) : null) ||
            (req.emp_code ? empMap.get(req.emp_code) : null) ||
            (req.proposer_emp_code ? empMap.get(req.proposer_emp_code) : null) ||
            (activity?.owner_emp_code ? empMap.get(activity.owner_emp_code) : null) ||
            (deptInfo?.subdepartment_id
                ? employees.find((e: any) => String(e.subdepartment_id) === String(deptInfo.subdepartment_id))
                : null)

        const requesterName = String(
            req.requester_name || req.owner_name || req.proposer_name || formatEmpName(reqOwnerEmp) || ''
        ).trim()
        const requesterPosition = String(
            req.requester_position ||
                req.proposer_role ||
                deptInfo?.subdepartment_role_name ||
                reqOwnerEmp?.role_name ||
                reqOwnerEmp?.position_title ||
                'ผู้รับผิดชอบโครงการ/กิจกรรม'
        ).trim()

        // หัวหน้างานต้นสังกัด & รองฯ กลุ่มบริหารต้นสังกัด
        const originSubId = String(deptInfo?.subdepartment_id || activity?.subdepartment_id || '')
        const originDeptId = String(deptInfo?.department_id || '')
        const originSubName = String(deptInfo?.subdepartment_name || '').trim()
        const originDeptName = String(deptInfo?.department_name || '').trim()

        const subdeptHeadEmp =
            (originSubId
                ? employees.find(
                      (e: any) =>
                          String(e.subdepartment_id) === originSubId &&
                          `${e.role_name || ''} ${e.position_title || ''}`.includes('หัวหน้า')
                  )
                : null) ||
            (originSubName
                ? employees.find((e: any) => `${e.role_name || ''}`.includes(`หัวหน้า${originSubName}`))
                : null)

        const deptDeputyEmp =
            (originDeptId
                ? employees.find(
                      (e: any) =>
                          String(e.department_id) === originDeptId &&
                          `${e.role_name || ''} ${e.position_title || ''}`.includes('รองผู้อำนวยการ')
                  )
                : null) ||
            (originDeptName
                ? employees.find((e: any) =>
                      `${e.role_name || ''} ${e.position_title || ''}`.includes(`รองผู้อำนวยการ${originDeptName}`)
                  )
                : null) ||
            findByRole(['รองผู้อำนวยการกลุ่มบริหารทั่วไป', 'รองผู้อำนวยการกลุ่มบริหารวิชาการ'])

        const planHeadEmp = findByRole(['หัวหน้างานแผนงาน', 'หัวหน้าแผนงาน'])
        const budgetHeadEmp = findByRole(['หัวหน้ากลุ่มบริหารงบประมาณ'])
        const deputyBudgetEmp = findByRole(['รองผู้อำนวยการกลุ่มบริหารงบประมาณ'])

        const signatoryChain: PlanSignatoryChain = {
            requesterName,
            requesterPosition,
            subdeptHeadTitle: originSubName ? `หัวหน้า${originSubName}` : 'หัวหน้างาน',
            subdeptHeadName: String(req.subdept_head_name || formatEmpName(subdeptHeadEmp) || '').trim(),
            deptDeputyTitle: originDeptName ? `รองผู้อำนวยการ${originDeptName}` : 'รองผู้อำนวยการกลุ่มบริหารงาน',
            deptDeputyName: String(req.dept_deputy_name || formatEmpName(deptDeputyEmp) || '').trim(),
            planHeadName: String(req.plan_head_name || formatEmpName(planHeadEmp) || '').trim(),
            budgetHeadName: String(req.budget_head_name || formatEmpName(budgetHeadEmp) || '').trim(),
            deputyBudgetName: String(req.deputy_budget_name || formatEmpName(deputyBudgetEmp) || '').trim(),
            directorName
        }

        const supplyOfficerEmp =
            (procurement?.officer_emp_code ? empMap.get(procurement.officer_emp_code) : null) ||
            findByRole(['เจ้าหน้าที่พัสดุ'])
        const headOfficerEmp =
            (procurement?.head_officer_emp_code ? empMap.get(procurement.head_officer_emp_code) : null) ||
            findByRole(['หัวหน้าเจ้าหน้าที่'])
        const financeOfficerEmp = findByRole(['เจ้าหน้าที่การเงิน'])

        const allExpenseItems = allItemsRes.data || []
        const materials = allExpenseItems.filter((i: any) => i.expense_type === 'MATERIAL')

        return {
            success: true,
            data: {
                school: {
                    ...currentSchool,
                    name: settings?.school_name || currentSchool.name || 'โรงเรียน',
                    educational_service_area: settings?.educational_service_area || '',
                    address: currentSchool.address || settings?.address || '',
                    director_name: directorName
                },
                settings,
                req,
                activity,
                project,
                deptInfo,
                resolvedDocNo,
                materials,
                allExpenseItems,
                procurement,
                committees,
                execution,
                wor119Receipts,
                vendor,
                employees,
                linkedAssets,
                linkedVoucher,
                signatoryChain,
                directorName,
                supplyOfficerName: formatEmpName(supplyOfficerEmp),
                headOfficerName: formatEmpName(headOfficerEmp),
                financeOfficerName: formatEmpName(financeOfficerEmp)
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}