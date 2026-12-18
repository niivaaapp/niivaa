'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ALLOWED_PROCUREMENT_METHODS = new Set(['NONE', 'NORMAL', 'WOR119', 'WOR804'])
const ALLOWED_EXPENSE_NATURES = new Set(['PROCUREMENT_ONLY', 'NON_PROCUREMENT_ONLY', 'MIXED'])

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

function getBangkokTodayIso(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date())
}

function getThaiFiscalYear(dateStr?: string | null): number {
    const target = dateStr || getBangkokTodayIso()
    const m = String(target).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) {
        const y = Number(m[1])
        const mo = Number(m[2])
        return (mo >= 10 ? y + 1 : y) + 543
    }
    const d = new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

function formatEmpName(e: any): string {
    if (!e) return ''
    if (e.full_name?.trim()) return String(e.full_name).trim()
    return `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.replace(/\s+/g, ' ').trim()
}

function normalizeText(s: unknown): string {
    return String(s || '').replace(/\s+/g, '').trim().toLowerCase()
}

function normalizeDeptCore(s: unknown): string {
    return normalizeText(s).replace(/^กลุ่มงานบริหาร|^กลุ่มบริหาร|^ฝ่ายบริหาร|^กลุ่มงาน|^กลุ่ม|^ฝ่าย/, '')
}

function empRoleNorm(e: any): string {
    return normalizeText(`${e?.role_name || ''} ${e?.position_title || ''}`)
}

function isDeputyEmp(e: any): boolean {
    const t = empRoleNorm(e)
    return (
        t.includes('รองผู้อำนวยการ') ||
        t.includes('รองผอ') ||
        t.includes('ผู้ช่วยผู้อำนวยการ') ||
        t.includes('ผู้ช่วยผอ')
    )
}

function isDirectorEmp(e: any): boolean {
    if (isDeputyEmp(e)) return false
    const t = empRoleNorm(e)
    return (
        t.includes('ผู้อำนวยการโรงเรียน') ||
        t.includes('ผู้อำนวยการสถานศึกษา') ||
        normalizeText(e?.role_name) === 'ผู้อำนวยการ' ||
        normalizeText(e?.position_title) === 'ผู้อำนวยการ'
    )
}

function revalidateRequestPaths() {
    revalidatePath('/smartschool/planning')
    revalidatePath('/smartschool/planning/requests')
    revalidatePath('/smartschool/planning/tracking')
    revalidatePath('/smartschool/procurement')
    revalidatePath('/smartschool/procurement/wor804')
    revalidatePath('/smartschool/print-center')
    revalidatePath('/smartschool/finance/bank-withdrawal')
    revalidatePath('/smartschool/finance/payment-memos')
}

/** ระบุ school_id และ emp_code ของผู้ใช้งานที่ล็อกอินอยู่เท่านั้น (Multi-Tenant Safe) */
async function resolveCurrentUserSchool(supabase: any): Promise<{
    schoolId: string | null
    schoolName: string
    empCode: string | null
}> {
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) {
        return { schoolId: null, schoolName: 'โรงเรียน...', empCode: null }
    }

    // 1) ตรวจจากตารางบุคลากร (ได้ทั้ง school_id และ emp_code จริงของผู้ล็อกอิน)
    let empRow: any = null
    const { data: empByUid } = await supabase
        .schema('core')
        .from('employees')
        .select('school_id, emp_code')
        .eq('user_id', user.id)
        .order('account_status', { ascending: true })
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        empRow = empByUid
    } else if (user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id, emp_code')
            .ilike('email', escapeIlikePattern(user.email.trim()))
            .order('account_status', { ascending: true })
            .limit(1)
            .maybeSingle()
        if (empByEmail?.school_id) empRow = empByEmail
    }

    // 2) ตรวจจากโรงเรียนที่ผู้ใช้นี้เป็นเจ้าของ (owner_id)
    let schoolRow: any = null
    if (empRow?.school_id) {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .eq('id', empRow.school_id)
            .maybeSingle()
        schoolRow = data
    } else {
        const { data } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        schoolRow = data
    }

    if (!schoolRow?.id) {
        return { schoolId: null, schoolName: 'โรงเรียน...', empCode: empRow?.emp_code || null }
    }

    // 3) ดึงชื่อสถานศึกษาล่าสุดจาก school_settings (ถ้าตั้งค่าไว้แล้ว)
    const { data: settings } = await supabase
        .schema('core')
        .from('school_settings')
        .select('school_name')
        .eq('school_id', schoolRow.id)
        .maybeSingle()

    return {
        schoolId: schoolRow.id,
        schoolName: String(settings?.school_name || schoolRow.name || 'โรงเรียน...').trim(),
        empCode: empRow?.emp_code || null
    }
}

// ==========================================
// 1. ฟังก์ชันดึงข้อมูล Master Data (สำหรับหน้า Form ขาเข้า)
// ==========================================
export async function getRequestMasterData() {
    const supabase = await createClient()
    try {
        const { schoolId, schoolName, empCode } = await resolveCurrentUserSchool(supabase)
        if (!schoolId) return { success: false, data: null }

        const [projects, activities, employees, departments, materials] = await Promise.all([
            supabase.schema('core').from('projects').select('*').eq('school_id', schoolId).order('project_code', { ascending: true }),
            supabase.schema('core').from('activities').select('*').eq('school_id', schoolId).order('activity_code', { ascending: true }),
            supabase.schema('core').from('employees').select('*').eq('school_id', schoolId).order('emp_code', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', schoolId),
            // ดึงทั้งคลังพัสดุมาตรฐานกลาง (school_id IS NULL) และรายการสะสมของโรงเรียนนี้
            supabase
                .schema('core')
                .from('material_catalog')
                .select('*')
                .or(`school_id.is.null,school_id.eq.${schoolId}`)
                .order('item_name', { ascending: true })
        ])

        return {
            success: true,
            data: {
                schoolId,
                schoolName,
                currentUserEmpCode: empCode,
                projects: projects.data || [],
                activities: activities.data || [],
                employees: employees.data || [],
                departments: departments.data || [],
                materials: materials.data || []
            }
        }
    } catch (error) {
        console.error('Fetch Master Data Error:', error)
        return { success: false, data: null }
    }
}

// ==========================================
// 2. ฟังก์ชันบันทึกข้อมูล (Save)
// ==========================================
export async function saveActivityRequest(payload: any) {
    const supabase = await createClient()
    try {
        const { schoolId, empCode: loggedInEmpCode } = await resolveCurrentUserSchool(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา กรุณาตั้งค่าโรงเรียนก่อน' }

        const {
            formData,
            materialExpenses = [],
            generalExpenses = [],
            budgetSources = [],
            requestMode,
            status,
            projectId,
            empCode,
            grandTotal
        } = payload

        if (!formData?.activity_id) {
            return { success: false, error: 'กรุณาเลือกกิจกรรมที่ต้องการดำเนินการ' }
        }

        // ตรวจสอบว่ากิจกรรมที่เลือกอยู่ในโรงเรียนนี้จริง และดึงข้อมูลประกอบสำหรับออกเลขที่หนังสือ
        const { data: targetActivity, error: actErr } = await supabase
            .schema('core')
            .from('activities')
            .select('id, project_id, subdepartment_id, activity_name, emp_code')
            .eq('id', formData.activity_id)
            .eq('school_id', schoolId)
            .maybeSingle()

        if (actErr) throw new Error(actErr.message)
        if (!targetActivity) {
            return { success: false, error: 'ไม่พบข้อมูลกิจกรรมในสถานศึกษาของคุณ' }
        }

        const resolvedProjectId = projectId || targetActivity.project_id || null

        // ตรวจสอบว่ามีส่วนที่เข้าข่ายระเบียบพัสดุหรือไม่ (ตารางพัสดุ หรือ ค่าจ้างเหมาบริการ)
        const hasContractItem = generalExpenses.some(
            (g: any) => String(g.expense_category || '').toUpperCase() === 'CONTRACT'
        )
        const hasNonProcurementItem = generalExpenses.some(
            (g: any) => String(g.expense_category || '').toUpperCase() !== 'CONTRACT'
        )
        const hasProcurementPart = materialExpenses.length > 0 || hasContractItem

        const rawExpenseNature = String(formData.expense_nature || '').trim().toUpperCase()
        const computedExpenseNature = ALLOWED_EXPENSE_NATURES.has(rawExpenseNature)
            ? rawExpenseNature
            : hasProcurementPart && hasNonProcurementItem
              ? 'MIXED'
              : !hasProcurementPart && hasNonProcurementItem
                ? 'NON_PROCUREMENT_ONLY'
                : 'PROCUREMENT_ONLY'

        // ตรวจสอบค่าที่อนุญาต และตั้ง fallback เป็น NORMAL แทน WOR119 เมื่อมีรายการพัสดุ
        const rawProcurementMethod = String(formData.procurement_method || '').trim().toUpperCase()
        const computedProcurementMethod = hasProcurementPart
            ? ALLOWED_PROCUREMENT_METHODS.has(rawProcurementMethod) && rawProcurementMethod !== 'NONE'
                ? rawProcurementMethod
                : 'NORMAL'
            : ALLOWED_PROCUREMENT_METHODS.has(rawProcurementMethod)
              ? rawProcurementMethod
              : 'NONE'

        const computedPaymentMethod =
            formData.payment_method || (computedProcurementMethod === 'WOR804' ? 'BORROW' : 'DIRECT')

        // ยึดผู้รับผิดชอบกิจกรรมจริงเป็นหลัก (ตรงกับหน้า new/page.tsx) แล้วค่อย fallback เป็น empCode หรือผู้ล็อกอิน
        const candidateEmpCodes = Array.from(
            new Set(
                [targetActivity.emp_code, empCode, loggedInEmpCode]
                    .map(c => String(c || '').trim())
                    .filter(Boolean)
            )
        )

        let resolvedEmpCode: string | null = null
        let resolvedEmpSubDeptId: string | null = null
        for (const code of candidateEmpCodes) {
            const { data: validEmp } = await supabase
                .schema('core')
                .from('employees')
                .select('emp_code, subdepartment_id')
                .eq('school_id', schoolId)
                .eq('emp_code', code)
                .limit(1)
                .maybeSingle()

            if (validEmp?.emp_code) {
                resolvedEmpCode = validEmp.emp_code
                resolvedEmpSubDeptId = validEmp.subdepartment_id || null
                break
            }
        }

        const effectiveRequestDate = formData.request_date || getBangkokTodayIso()

        // ออกเลขที่บันทึกข้อความอัตโนมัติเมื่อส่งขออนุมัติ (ไม่ใช่ DRAFT) และยังไม่มีเลขที่คำขอ
        const normalizedStatus = String(status || 'DRAFT').trim().toUpperCase()
        let finalRequestNo = String(formData.request_no || '').trim() || null
        let pendingDocLog: {
            department_id: string
            fiscal_year: number
            doc_prefix: string
            running_no: number
            full_doc_no: string
        } | null = null

        if (!finalRequestNo && normalizedStatus !== 'DRAFT') {
            const targetSubDeptId =
                formData.subdepartment_id || targetActivity.subdepartment_id || resolvedEmpSubDeptId || null

            if (targetSubDeptId) {
                const { data: deptInfo } = await supabase
                    .schema('core')
                    .from('departments')
                    .select('department_id, doc_prefix')
                    .eq('school_id', schoolId)
                    .eq('subdepartment_id', targetSubDeptId)
                    .limit(1)
                    .maybeSingle()

                if (deptInfo) {
                    const fiscalYear = getThaiFiscalYear(effectiveRequestDate)
                    const prefix = String(deptInfo.doc_prefix || deptInfo.department_id || 'ศธ').trim()
                    const { data: lastLog } = await supabase
                        .schema('core')
                        .from('department_doc_logs')
                        .select('running_no')
                        .eq('school_id', schoolId)
                        .eq('department_id', deptInfo.department_id)
                        .eq('fiscal_year', fiscalYear)
                        .order('running_no', { ascending: false })
                        .limit(1)
                        .maybeSingle()

                    const nextRunning = (lastLog?.running_no || 0) + 1
                    const fullDocNo = `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`
                    finalRequestNo = fullDocNo
                    pendingDocLog = {
                        department_id: deptInfo.department_id,
                        fiscal_year: fiscalYear,
                        doc_prefix: prefix,
                        running_no: nextRunning,
                        full_doc_no: fullDocNo
                    }
                }
            }
        }

        const isWor804 = computedProcurementMethod === 'WOR804'

        const { data: requestData, error: requestError } = await supabase
            .schema('core')
            .from('activity_requests')
            .insert({
                school_id: schoolId,
                emp_code: resolvedEmpCode,
                project_id: resolvedProjectId,
                activity_id: formData.activity_id,
                request_no: finalRequestNo,
                request_date: effectiveRequestDate,
                start_date: formData.start_date || null,
                end_date: formData.end_date || null,
                requested_budget: round2(grandTotal),
                location_name: formData.location?.trim() || null,
                target_executives: Math.max(0, Math.floor(Number(formData.target_executives) || 0)),
                target_teachers: Math.max(0, Math.floor(Number(formData.target_teachers) || 0)),
                target_students: Math.max(0, Math.floor(Number(formData.target_students) || 0)),
                target_student_level: formData.target_student_level || null,
                target_others: formData.target_others || null,
                target_others_count: Math.max(0, Math.floor(Number(formData.target_others_count) || 0)),
                status: normalizedStatus,
                request_iteration: Math.max(1, Math.floor(Number(formData.request_iteration) || 1)),
                require_procurement: hasProcurementPart,
                expense_nature: computedExpenseNature,
                procurement_method: computedProcurementMethod,
                payment_method: computedPaymentMethod,
                buyer_emp_code: isWor804 ? (formData.buyer_emp_code || null) : null,
                buyer_name: isWor804 ? (formData.buyer_name?.trim() || null) : null,
                buyer_position: isWor804 ? (formData.buyer_position?.trim() || null) : null,
                finance_tags: Array.isArray(formData.finance_tags) ? formData.finance_tags : []
            })
            .select('id')
            .single()

        if (requestError) throw new Error(requestError.message)
        const requestId = requestData.id

        try {
            const expenseItems: any[] = []
            let seq = 1

            for (const mat of materialExpenses) {
                const qtyA = round2(mat.qty)
                const unitPrice = round2(mat.unit_price)
                const totalPrice = round2(mat.total ?? qtyA * unitPrice)
                expenseItems.push({
                    request_id: requestId,
                    expense_type: 'MATERIAL',
                    expense_category: 'MATERIAL',
                    item_code: mat.item_code || 'NON-CATALOG',
                    item_name: String(mat.item_name || '').trim(),
                    brand: mat.brand?.trim() || null,
                    qty_a: qtyA,
                    unit_a: String(mat.unit || 'ชิ้น').trim(),
                    qty_b: null,
                    unit_b: null,
                    unit_price: unitPrice,
                    total_price: totalPrice,
                    seq_no: seq++
                })
            }

            for (const gen of generalExpenses) {
                const qtyA = round2(gen.qty_a)
                const hasQtyB = gen.qty_b !== '' && gen.qty_b !== null && gen.qty_b !== undefined
                const qtyB = hasQtyB ? round2(gen.qty_b) : null
                const unitPrice = round2(gen.unit_price)
                const calcTotal = hasQtyB ? qtyA * (qtyB || 0) * unitPrice : qtyA * unitPrice
                const totalPrice = round2(gen.total ?? calcTotal)

                expenseItems.push({
                    request_id: requestId,
                    expense_type: 'GENERAL',
                    expense_category: gen.expense_category || 'OTHER',
                    item_code: null,
                    item_name: String(gen.item_name || '').trim(),
                    brand: null,
                    qty_a: qtyA,
                    unit_a: gen.unit_a?.trim() || null,
                    qty_b: qtyB,
                    unit_b: gen.unit_b?.trim() || null,
                    unit_price: unitPrice,
                    total_price: totalPrice,
                    seq_no: seq++
                })
            }

            if (expenseItems.length > 0) {
                const { error: itemsError } = await supabase
                    .schema('core')
                    .from('request_expense_items')
                    .insert(expenseItems)
                if (itemsError) throw new Error(itemsError.message)
            }

            if ((requestMode === 2 || requestMode === 3) && Array.isArray(budgetSources) && budgetSources.length > 0) {
                const transfers = budgetSources
                    .filter((s: any) => s.fromActivityId && round2(s.amount) > 0)
                    .map((s: any) => ({
                        request_id: requestId,
                        from_activity_id: s.fromActivityId,
                        transfer_amount: round2(s.amount)
                    }))

                if (transfers.length > 0) {
                    const { error: transferError } = await supabase
                        .schema('core')
                        .from('request_budget_transfers')
                        .insert(transfers)
                    if (transferError) throw new Error(transferError.message)
                }
            }

            if (pendingDocLog) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: schoolId,
                    department_id: pendingDocLog.department_id,
                    fiscal_year: pendingDocLog.fiscal_year,
                    doc_prefix: pendingDocLog.doc_prefix,
                    running_no: pendingDocLog.running_no,
                    full_doc_no: pendingDocLog.full_doc_no,
                    doc_date: effectiveRequestDate,
                    subject: `ขออนุมัติดำเนินโครงการ/กิจกรรม (${targetActivity.activity_name || ''})`
                })
            }
        } catch (childErr) {
            // ลบหัวคำขอคืนหากบันทึกรายการย่อยไม่สำเร็จ เพื่อไม่ให้เกิดคำขอค้างที่ไม่มีรายการ
            await supabase
                .schema('core')
                .from('activity_requests')
                .delete()
                .eq('id', requestId)
                .eq('school_id', schoolId)
            throw childErr
        }

        revalidateRequestPaths()
        return { success: true, id: requestId, requestNo: finalRequestNo }
    } catch (error: any) {
        console.error('Save Data Error:', error)
        return { success: false, error: error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล' }
    }
}

// ==========================================
// 3. ฟังก์ชันดึงข้อมูลแบบเจาะจง ID หรือ request_no (สำหรับหน้า Print Preview)
// ==========================================
export async function getActivityRequestById(rawParam: string) {
    const supabase = await createClient()
    try {
        const cleanParam = decodeURIComponent(String(rawParam || '')).trim()
        if (!cleanParam) return { success: false, error: 'ไม่พบรหัสคำขอ' }

        const { schoolId: currentSchoolId } = await resolveCurrentUserSchool(supabase)
        if (!currentSchoolId) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลสถานศึกษา' }
        }

        // บังคับกรอง school_id ทุกกรณีทั้งค้นหาด้วย UUID และเลขที่คำขอ (Multi-Tenant Isolation)
        let reqQuery = supabase
            .schema('core')
            .from('activity_requests')
            .select('*')
            .eq('school_id', currentSchoolId)

        if (UUID_REGEX.test(cleanParam)) {
            reqQuery = reqQuery.eq('id', cleanParam)
        } else {
            reqQuery = reqQuery.eq('request_no', cleanParam)
        }

        const { data: req, error: reqError } = await reqQuery.limit(1).maybeSingle()
        if (reqError) throw reqError
        if (!req) return { success: false, error: `ไม่พบคำขออนุมัติ (${cleanParam}) ในสถานศึกษาของคุณ` }

        const requestId = req.id

        const [
            activityRes,
            projectRes,
            schoolRes,
            settingsRes,
            employeesRes,
            departmentsRes,
            expensesRes,
            transfersRes,
            otherReqsRes
        ] = await Promise.all([
            req.activity_id
                ? supabase
                      .schema('core')
                      .from('activities')
                      .select('*')
                      .eq('id', req.activity_id)
                      .eq('school_id', currentSchoolId)
                      .maybeSingle()
                : Promise.resolve({ data: null, error: null }),
            req.project_id
                ? supabase
                      .schema('core')
                      .from('projects')
                      .select('*')
                      .eq('id', req.project_id)
                      .eq('school_id', currentSchoolId)
                      .maybeSingle()
                : Promise.resolve({ data: null, error: null }),
            supabase.schema('core').from('schools').select('*').eq('id', currentSchoolId).maybeSingle(),
            supabase.schema('core').from('school_settings').select('*').eq('school_id', currentSchoolId).maybeSingle(),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', currentSchoolId)
                .order('first_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', currentSchoolId),
            supabase
                .schema('core')
                .from('request_expense_items')
                .select('*')
                .eq('request_id', requestId)
                .order('seq_no', { ascending: true }),
            supabase.schema('core').from('request_budget_transfers').select('*').eq('request_id', requestId),
            req.activity_id
                ? supabase
                      .schema('core')
                      .from('activity_requests')
                      .select('id, requested_budget, status')
                      .eq('school_id', currentSchoolId)
                      .eq('activity_id', req.activity_id)
                      .neq('id', requestId)
                : Promise.resolve({ data: [], error: null })
        ])

        const activity = activityRes.data || null
        const project = projectRes.data || null
        const school = schoolRes.data || null
        const schoolSettings = settingsRes.data || null
        const employees = employeesRes.data || []
        const departments = departmentsRes.data || []

        const findEmpByCode = (code: unknown) => {
            const target = String(code || '').trim().toLowerCase()
            if (!target) return null
            return (
                employees.find((e: any) => String(e.emp_code || '').trim().toLowerCase() === target) ||
                null
            )
        }

        // จับคู่ผู้รับผิดชอบกิจกรรมก่อน (ตรงกับหน้า new/page.tsx) แล้วค่อย fallback เป็น req.emp_code
        const activityOwnerEmp = findEmpByCode(activity?.emp_code)
        const requesterEmp = findEmpByCode(req.emp_code)
        const employee = activityOwnerEmp || requesterEmp || null

        // จับคู่ข้อมูลงานย่อยต้นเรื่องจากกิจกรรมก่อน (ตรงกับหน้า new/page.tsx)
        const targetSubDeptId = activity?.subdepartment_id || employee?.subdepartment_id || null
        const deptInfo = targetSubDeptId
            ? departments.find((d: any) => String(d.subdepartment_id).trim() === String(targetSubDeptId).trim()) || null
            : null

        // ออกเลขที่บันทึกข้อความตามรูปแบบมาตรฐานของ department_doc_logs (prefix 001/25xx)
        let docNo = ''
        const existingReqNo = String(req.request_no || '').trim()
        const isInternalReqCode = /^REQ[-_]/i.test(existingReqNo)
        if (existingReqNo && !isInternalReqCode) {
            docNo = existingReqNo
        } else if (deptInfo) {
            const fiscalYear = getThaiFiscalYear(req.request_date)
            const prefix = String(deptInfo.doc_prefix || deptInfo.department_id || 'ศธ').trim()
            const { data: lastLog } = await supabase
                .schema('core')
                .from('department_doc_logs')
                .select('running_no')
                .eq('school_id', currentSchoolId)
                .eq('department_id', deptInfo.department_id)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextRunning = (lastLog?.running_no || 0) + 1
            docNo = `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`
        }

        // รายละเอียดโอนงบประมาณ
        const transfers = transfersRes.data || []
        let transferDetails: any[] = []
        if (transfers.length > 0) {
            const activityIds = transfers.map((t: any) => t.from_activity_id).filter(Boolean)
            const { data: transferActivities } =
                activityIds.length > 0
                    ? await supabase
                          .schema('core')
                          .from('activities')
                          .select('id, activity_name')
                          .eq('school_id', currentSchoolId)
                          .in('id', activityIds)
                    : { data: [] }
            transferDetails = transfers.map((t: any) => ({
                ...t,
                from_activity: (transferActivities || []).find((a: any) => a.id === t.from_activity_id)
            }))
        }

        // คำนวณงบคงเหลือก่อนขอครั้งนี้ (หักเฉพาะคำขออื่นที่ไม่ใช่ DRAFT/CANCELLED/REJECTED)
        const priorUsedBudget = round2(
            (otherReqsRes.data || [])
                .filter((r: any) => !['DRAFT', 'CANCELLED', 'CANCELED', 'REJECTED'].includes(String(r.status || '').toUpperCase()))
                .reduce((sum: number, r: any) => sum + Number(r.requested_budget || 0), 0)
        )
        const allocatedBudget = round2(activity?.budget_allocated)
        const remainingBeforeThis = round2(Math.max(0, allocatedBudget - priorUsedBudget))

        // Helper หาหัวหน้าจากรหัสผู้รับผิดชอบที่ระบุตรงในตาราง departments (ถ้ามี)
        const findDeptHeadByCode = (deptRow: any, excludeDeputy = true) => {
            if (!deptRow) return null
            const emp = findEmpByCode(deptRow.head_emp_code || deptRow.emp_code)
            if (!emp) return null
            if (excludeDeputy && isDeputyEmp(emp)) return null
            return emp
        }

        // Helper หาหัวหน้างานย่อยภายในหน่วยงานเดียวกัน (กรองเฉพาะคนที่มีคำว่า "หัวหน้า")
        const findSubDeptHeadInUnit = (targetDeptRow: any) => {
            if (!targetDeptRow?.subdepartment_id) return null
            const targetSubId = String(targetDeptRow.subdepartment_id).trim()
            const inUnit = employees.filter(
                (e: any) =>
                    String(e.subdepartment_id || '').trim() === targetSubId &&
                    !isDeputyEmp(e) &&
                    normalizeText(e.role_name).includes('หัวหน้า')
            )
            return (
                inUnit.find((e: any) => {
                    const r = normalizeText(e.role_name)
                    return !r.includes('หัวหน้ากลุ่ม') && !r.includes('หัวหน้าฝ่าย')
                }) ||
                inUnit[0] ||
                null
            )
        }

        // Helper ค้นหาจาก role_name ก่อน แล้วจึง position_title (เรียงตามความเฉพาะเจาะจงของ keyword)
        const findEmpByRoleKeywords = (
            keywords: string[],
            options?: { excludeDeputy?: boolean }
        ) => {
            const cleanKeywords = keywords.map(normalizeText).filter(Boolean)
            if (cleanKeywords.length === 0) return null

            const candidatesPool = options?.excludeDeputy
                ? employees.filter((e: any) => !isDeputyEmp(e))
                : employees

            for (const kw of cleanKeywords) {
                const found = candidatesPool.find((e: any) => normalizeText(e.role_name).includes(kw))
                if (found) return found
            }
            for (const kw of cleanKeywords) {
                const found = candidatesPool.find((e: any) => normalizeText(e.position_title).includes(kw))
                if (found) return found
            }
            return null
        }

        // Helper หารอง ผอ. ประจำกลุ่มบริหาร (บังคับเป็นรอง/ผู้ช่วย ผอ. และให้รอง ผอ. มาก่อน)
        const findDeputyInDeptGroup = (targetDeptName: string, extraKeywords: string[] = []) => {
            const normDept = normalizeText(targetDeptName)
            const core = normalizeDeptCore(targetDeptName)
            const shortCore = core.replace(/^งาน/, '')

            const kwList = Array.from(
                new Set(
                    [
                        normDept ? `รองผู้อำนวยการ${normDept}` : '',
                        core ? `รองผู้อำนวยการกลุ่มบริหาร${core}` : '',
                        core ? `รองผู้อำนวยการฝ่ายบริหาร${core}` : '',
                        core ? `รองผู้อำนวยการกลุ่ม${core}` : '',
                        core ? `รองผู้อำนวยการฝ่าย${core}` : '',
                        shortCore ? `รองผู้อำนวยการกลุ่ม${shortCore}` : '',
                        shortCore ? `รองผู้อำนวยการฝ่าย${shortCore}` : '',
                        ...extraKeywords,
                        core,
                        shortCore
                    ]
                        .map(normalizeText)
                        .filter(k => k.length >= 3)
                )
            )

            const deputies = employees.filter(isDeputyEmp)
            const orderedDeputies = [
                ...deputies.filter((e: any) => !empRoleNorm(e).includes('ผู้ช่วยผู้อำนวยการ') && !empRoleNorm(e).includes('ผู้ช่วยผอ')),
                ...deputies.filter((e: any) => empRoleNorm(e).includes('ผู้ช่วยผู้อำนวยการ') || empRoleNorm(e).includes('ผู้ช่วยผอ'))
            ]

            for (const kw of kwList) {
                const found = orderedDeputies.find((e: any) => normalizeText(e.role_name).includes(kw))
                if (found) return found
            }
            for (const kw of kwList) {
                const found = orderedDeputies.find((e: any) => normalizeText(e.position_title).includes(kw))
                if (found) return found
            }

            // fallback สุดท้าย: รอง ผอ. ที่สังกัดงานย่อยภายใต้กลุ่มบริหารเดียวกัน
            if (normDept) {
                const groupSubIds = new Set(
                    departments
                        .filter((d: any) => normalizeText(d.department_name) === normDept && d.subdepartment_id)
                        .map((d: any) => String(d.subdepartment_id).trim())
                )
                if (groupSubIds.size > 0) {
                    return (
                        orderedDeputies.find(
                            (e: any) => e.subdepartment_id && groupSubIds.has(String(e.subdepartment_id).trim())
                        ) || null
                    )
                }
            }
            return null
        }

        const deptName = deptInfo?.department_name || ''
        const subDeptRoleName = deptInfo?.subdepartment_role_name || ''
        const origDeptCore = normalizeDeptCore(deptName)
        const origDeptShort = origDeptCore.replace(/^งาน/, '')

        // 1. หัวหน้างานย่อยต้นเรื่อง
        const step1Emp = deptInfo
            ? findDeptHeadByCode(deptInfo, true) ||
              findEmpByRoleKeywords(
                  [
                      subDeptRoleName,
                      deptInfo.subdepartment_name ? `หัวหน้า${deptInfo.subdepartment_name}` : ''
                  ].filter(Boolean),
                  { excludeDeputy: true }
              ) ||
              findSubDeptHeadInUnit(deptInfo)
            : null

        // หัวหน้ากลุ่มบริหารต้นเรื่อง (ส่งคืนไว้ใน signers.origDeptHeadName)
        const origDeptHeadEmp = deptName
            ? findEmpByRoleKeywords(
                  [
                      `หัวหน้า${deptName}`,
                      origDeptCore ? `หัวหน้ากลุ่มบริหาร${origDeptCore}` : '',
                      origDeptCore ? `หัวหน้าฝ่ายบริหาร${origDeptCore}` : '',
                      origDeptShort ? `หัวหน้ากลุ่ม${origDeptShort}` : '',
                      origDeptShort ? `หัวหน้าฝ่าย${origDeptShort}` : ''
                  ].filter(Boolean),
                  { excludeDeputy: true }
              ) ||
              (origDeptShort
                  ? employees.find((e: any) => {
                        if (isDeputyEmp(e)) return false
                        const r = empRoleNorm(e)
                        return (r.includes('หัวหน้ากลุ่ม') || r.includes('หัวหน้าฝ่าย')) && r.includes(origDeptShort)
                    }) || null
                  : null)
            : null

        // 2. รองผู้อำนวยการกลุ่มบริหารต้นเรื่อง
        const step2Emp = deptName ? findDeputyInDeptGroup(deptName) : null

        // 3. หัวหน้างานแผนงาน (ให้แถวชื่อตรง "งานแผนงาน" / "หัวหน้างานแผนงาน" มาก่อน)
        const planDeptRow =
            departments.find((d: any) => normalizeText(d.subdepartment_name) === 'งานแผนงาน') ||
            departments.find((d: any) => normalizeText(d.subdepartment_role_name) === 'หัวหน้างานแผนงาน') ||
            departments.find((d: any) => {
                const sub = normalizeText(d.subdepartment_name)
                const role = normalizeText(d.subdepartment_role_name)
                return sub.includes('แผนงาน') || role.includes('แผนงาน')
            }) ||
            null

        const step3Emp =
            findDeptHeadByCode(planDeptRow, true) ||
            findEmpByRoleKeywords(
                ['หัวหน้างานแผนงาน', 'หัวหน้างานแผน', 'หัวหน้าฝ่ายแผนงาน', 'หัวหน้าแผนงาน'],
                { excludeDeputy: true }
            ) ||
            findSubDeptHeadInUnit(planDeptRow) ||
            employees.find(
                (e: any) =>
                    !isDeputyEmp(e) &&
                    empRoleNorm(e).includes('หัวหน้า') &&
                    empRoleNorm(e).includes('แผนงาน')
            ) ||
            null

        // 4. หัวหน้ากลุ่มบริหารงบประมาณ
        const step4Emp =
            findEmpByRoleKeywords(
                [
                    'หัวหน้ากลุ่มบริหารงบประมาณ',
                    'หัวหน้าฝ่ายบริหารงบประมาณ',
                    'หัวหน้ากลุ่มงานบริหารงบประมาณ',
                    'หัวหน้ากลุ่มงบประมาณ',
                    'หัวหน้างานงบประมาณ',
                    'หัวหน้าฝ่ายงบประมาณ'
                ],
                { excludeDeputy: true }
            ) ||
            employees.find((e: any) => {
                if (isDeputyEmp(e)) return false
                const r = empRoleNorm(e)
                return (r.includes('หัวหน้ากลุ่ม') || r.includes('หัวหน้าฝ่าย')) && r.includes('งบประมาณ')
            }) ||
            null

        // 5. รองผู้อำนวยการกลุ่มบริหารงบประมาณ
        const step5Emp = findDeputyInDeptGroup('กลุ่มบริหารงบประมาณ', [
            'รองผู้อำนวยการกลุ่มบริหารงบประมาณ',
            'รองผู้อำนวยการฝ่ายบริหารงบประมาณ',
            'รองผู้อำนวยการงบประมาณ'
        ])

        // 6. ผู้อำนวยการโรงเรียน
        const step6Emp = employees.find(isDirectorEmp) || null

        const directorName =
            String(school?.finance_signatories?.director_name || '').trim() ||
            String(schoolSettings?.director_name || '').trim() ||
            formatEmpName(step6Emp)

        const signers = {
            step1Name: formatEmpName(step1Emp),
            step2Name: formatEmpName(step2Emp),
            step3Name: formatEmpName(step3Emp),
            step4Name: formatEmpName(step4Emp),
            step5Name: formatEmpName(step5Emp),
            step6Name: directorName,
            origDeptHeadName: formatEmpName(origDeptHeadEmp)
        }

        const employeeCandidates = employees
            .map((e: any, idx: number) => {
                const pos = String(e.role_name || e.position_title || e.academic_standing || '').trim()
                return {
                    id: String(e.id || e.emp_code || idx),
                    empCode: String(e.emp_code || ''),
                    fullName: formatEmpName(e),
                    position: pos,
                    isDeputy: isDeputyEmp(e)
                }
            })
            .filter((c: any) => Boolean(c.fullName))

        return {
            success: true,
            data: {
                req,
                activity,
                project,
                employee,
                school: school
                    ? {
                          ...school,
                          name: schoolSettings?.school_name || school.name
                      }
                    : null,
                schoolSettings,
                expenses: expensesRes.data || [],
                transfers: transferDetails,
                deptInfo,
                docNo,
                remainingBeforeThis,
                signers,
                employeeCandidates
            }
        }
    } catch (error: any) {
        console.error('Fetch Data Error:', error)
        return { success: false, error: error.message }
    }
}
// ==========================================
// 4. ฟังก์ชันแก้ไขคำขอเดิม (คง id และเลขที่คำขอเดิมไว้)
// ==========================================
export async function updateActivityRequest(requestId: string, payload: any) {
    const supabase = await createClient()
    try {
        const cleanId = String(requestId || '').trim()
        if (!UUID_REGEX.test(cleanId)) {
            return { success: false, error: 'รหัสคำขอไม่ถูกต้อง' }
        }

        const { schoolId, empCode: loggedInEmpCode } = await resolveCurrentUserSchool(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา กรุณาตั้งค่าโรงเรียนก่อน' }

        const { data: existingReq, error: existErr } = await supabase
            .schema('core')
            .from('activity_requests')
            .select('*')
            .eq('id', cleanId)
            .eq('school_id', schoolId)
            .maybeSingle()

        if (existErr) throw new Error(existErr.message)
        if (!existingReq) {
            return { success: false, error: 'ไม่พบคำขออนุมัติรายการนี้ในสถานศึกษาของคุณ' }
        }

        const {
            formData,
            materialExpenses = [],
            generalExpenses = [],
            budgetSources = [],
            requestMode,
            status,
            projectId,
            empCode,
            grandTotal
        } = payload

        if (!formData?.activity_id) {
            return { success: false, error: 'กรุณาเลือกกิจกรรมที่ต้องการดำเนินการ' }
        }

        const { data: targetActivity, error: actErr } = await supabase
            .schema('core')
            .from('activities')
            .select('id, project_id, subdepartment_id, activity_name, emp_code')
            .eq('id', formData.activity_id)
            .eq('school_id', schoolId)
            .maybeSingle()

        if (actErr) throw new Error(actErr.message)
        if (!targetActivity) {
            return { success: false, error: 'ไม่พบข้อมูลกิจกรรมในสถานศึกษาของคุณ' }
        }

        const resolvedProjectId = projectId || targetActivity.project_id || null

        const hasContractItem = generalExpenses.some(
            (g: any) => String(g.expense_category || '').toUpperCase() === 'CONTRACT'
        )
        const hasNonProcurementItem = generalExpenses.some(
            (g: any) => String(g.expense_category || '').toUpperCase() !== 'CONTRACT'
        )
        const hasProcurementPart = materialExpenses.length > 0 || hasContractItem

        const rawExpenseNature = String(formData.expense_nature || '').trim().toUpperCase()
        const computedExpenseNature = ALLOWED_EXPENSE_NATURES.has(rawExpenseNature)
            ? rawExpenseNature
            : hasProcurementPart && hasNonProcurementItem
              ? 'MIXED'
              : !hasProcurementPart && hasNonProcurementItem
                ? 'NON_PROCUREMENT_ONLY'
                : 'PROCUREMENT_ONLY'

        const rawProcurementMethod = String(formData.procurement_method || '').trim().toUpperCase()
        const computedProcurementMethod = hasProcurementPart
            ? ALLOWED_PROCUREMENT_METHODS.has(rawProcurementMethod) && rawProcurementMethod !== 'NONE'
                ? rawProcurementMethod
                : 'NORMAL'
            : ALLOWED_PROCUREMENT_METHODS.has(rawProcurementMethod)
              ? rawProcurementMethod
              : 'NONE'

        const computedPaymentMethod =
            formData.payment_method || (computedProcurementMethod === 'WOR804' ? 'BORROW' : 'DIRECT')

        const candidateEmpCodes = Array.from(
            new Set(
                [targetActivity.emp_code, empCode, existingReq.emp_code, loggedInEmpCode]
                    .map(c => String(c || '').trim())
                    .filter(Boolean)
            )
        )

        let resolvedEmpCode: string | null = existingReq.emp_code || null
        let resolvedEmpSubDeptId: string | null = null
        for (const code of candidateEmpCodes) {
            const { data: validEmp } = await supabase
                .schema('core')
                .from('employees')
                .select('emp_code, subdepartment_id')
                .eq('school_id', schoolId)
                .eq('emp_code', code)
                .limit(1)
                .maybeSingle()

            if (validEmp?.emp_code) {
                resolvedEmpCode = validEmp.emp_code
                resolvedEmpSubDeptId = validEmp.subdepartment_id || null
                break
            }
        }

        const effectiveRequestDate = formData.request_date || existingReq.request_date || getBangkokTodayIso()
        const existingStatus = String(existingReq.status || 'DRAFT').trim().toUpperCase()
        const requestedStatus = String(status || existingStatus).trim().toUpperCase()
        // ป้องกันการลดสถานะจาก PENDING/APPROVED กลับเป็น DRAFT โดยไม่ตั้งใจ
        const finalStatus =
            existingStatus !== 'DRAFT' && requestedStatus === 'DRAFT' ? existingStatus : requestedStatus

        // คงเลขที่คำขอเดิมไว้ (ออกเลขใหม่เฉพาะกรณีเดิมยังไม่มีเลขและกำลังส่งอนุมัติ)
        let finalRequestNo = String(existingReq.request_no || '').trim() || null
        let pendingDocLog: {
            department_id: string
            fiscal_year: number
            doc_prefix: string
            running_no: number
            full_doc_no: string
        } | null = null

        if (!finalRequestNo && finalStatus !== 'DRAFT') {
            const targetSubDeptId =
                formData.subdepartment_id || targetActivity.subdepartment_id || resolvedEmpSubDeptId || null

            if (targetSubDeptId) {
                const { data: deptInfo } = await supabase
                    .schema('core')
                    .from('departments')
                    .select('department_id, doc_prefix')
                    .eq('school_id', schoolId)
                    .eq('subdepartment_id', targetSubDeptId)
                    .limit(1)
                    .maybeSingle()

                if (deptInfo) {
                    const fiscalYear = getThaiFiscalYear(effectiveRequestDate)
                    const prefix = String(deptInfo.doc_prefix || deptInfo.department_id || 'ศธ').trim()
                    const { data: lastLog } = await supabase
                        .schema('core')
                        .from('department_doc_logs')
                        .select('running_no')
                        .eq('school_id', schoolId)
                        .eq('department_id', deptInfo.department_id)
                        .eq('fiscal_year', fiscalYear)
                        .order('running_no', { ascending: false })
                        .limit(1)
                        .maybeSingle()

                    const nextRunning = (lastLog?.running_no || 0) + 1
                    const fullDocNo = `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`
                    finalRequestNo = fullDocNo
                    pendingDocLog = {
                        department_id: deptInfo.department_id,
                        fiscal_year: fiscalYear,
                        doc_prefix: prefix,
                        running_no: nextRunning,
                        full_doc_no: fullDocNo
                    }
                }
            }
        }

        const isWor804 = computedProcurementMethod === 'WOR804'

        // สำรองรายการย่อยเดิมไว้คืนค่าหากขั้นตอนลบ/แทรกเกิดข้อผิดพลาด
        const [{ data: prevExpenses }, { data: prevTransfers }] = await Promise.all([
            supabase.schema('core').from('request_expense_items').select('*').eq('request_id', cleanId),
            supabase.schema('core').from('request_budget_transfers').select('*').eq('request_id', cleanId)
        ])

        const { error: updErr } = await supabase
            .schema('core')
            .from('activity_requests')
            .update({
                emp_code: resolvedEmpCode,
                project_id: resolvedProjectId,
                activity_id: formData.activity_id,
                request_no: finalRequestNo,
                request_date: effectiveRequestDate,
                start_date: formData.start_date || null,
                end_date: formData.end_date || null,
                requested_budget: round2(grandTotal),
                location_name: formData.location?.trim() || null,
                target_executives: Math.max(0, Math.floor(Number(formData.target_executives) || 0)),
                target_teachers: Math.max(0, Math.floor(Number(formData.target_teachers) || 0)),
                target_students: Math.max(0, Math.floor(Number(formData.target_students) || 0)),
                target_student_level: formData.target_student_level || null,
                target_others: formData.target_others || null,
                target_others_count: Math.max(0, Math.floor(Number(formData.target_others_count) || 0)),
                status: finalStatus,
                request_iteration: Math.max(1, Math.floor(Number(formData.request_iteration) || 1)),
                require_procurement: hasProcurementPart,
                expense_nature: computedExpenseNature,
                procurement_method: computedProcurementMethod,
                payment_method: computedPaymentMethod,
                buyer_emp_code: isWor804 ? (formData.buyer_emp_code || null) : null,
                buyer_name: isWor804 ? (formData.buyer_name?.trim() || null) : null,
                buyer_position: isWor804 ? (formData.buyer_position?.trim() || null) : null,
                finance_tags: Array.isArray(formData.finance_tags) ? formData.finance_tags : []
            })
            .eq('id', cleanId)
            .eq('school_id', schoolId)

        if (updErr) throw new Error(updErr.message)

        try {
            const { error: delItemsErr } = await supabase
                .schema('core')
                .from('request_expense_items')
                .delete()
                .eq('request_id', cleanId)
            if (delItemsErr) throw new Error(delItemsErr.message)

            const expenseItems: any[] = []
            let seq = 1

            for (const mat of materialExpenses) {
                const qtyA = round2(mat.qty)
                const unitPrice = round2(mat.unit_price)
                const totalPrice = round2(mat.total ?? qtyA * unitPrice)
                expenseItems.push({
                    request_id: cleanId,
                    expense_type: 'MATERIAL',
                    expense_category: 'MATERIAL',
                    item_code: mat.item_code || 'NON-CATALOG',
                    item_name: String(mat.item_name || '').trim(),
                    brand: mat.brand?.trim() || null,
                    qty_a: qtyA,
                    unit_a: String(mat.unit || 'ชิ้น').trim(),
                    qty_b: null,
                    unit_b: null,
                    unit_price: unitPrice,
                    total_price: totalPrice,
                    seq_no: seq++
                })
            }

            for (const gen of generalExpenses) {
                const qtyA = round2(gen.qty_a)
                const hasQtyB = gen.qty_b !== '' && gen.qty_b !== null && gen.qty_b !== undefined
                const qtyB = hasQtyB ? round2(gen.qty_b) : null
                const unitPrice = round2(gen.unit_price)
                const calcTotal = hasQtyB ? qtyA * (qtyB || 0) * unitPrice : qtyA * unitPrice
                const totalPrice = round2(gen.total ?? calcTotal)

                expenseItems.push({
                    request_id: cleanId,
                    expense_type: 'GENERAL',
                    expense_category: gen.expense_category || 'OTHER',
                    item_code: null,
                    item_name: String(gen.item_name || '').trim(),
                    brand: null,
                    qty_a: qtyA,
                    unit_a: gen.unit_a?.trim() || null,
                    qty_b: qtyB,
                    unit_b: gen.unit_b?.trim() || null,
                    unit_price: unitPrice,
                    total_price: totalPrice,
                    seq_no: seq++
                })
            }

            if (expenseItems.length > 0) {
                const { error: itemsErr } = await supabase
                    .schema('core')
                    .from('request_expense_items')
                    .insert(expenseItems)
                if (itemsErr) throw new Error(itemsErr.message)
            }

            const { error: delTrErr } = await supabase
                .schema('core')
                .from('request_budget_transfers')
                .delete()
                .eq('request_id', cleanId)
            if (delTrErr) throw new Error(delTrErr.message)

            if ((requestMode === 2 || requestMode === 3) && Array.isArray(budgetSources) && budgetSources.length > 0) {
                const transfers = budgetSources
                    .filter((s: any) => s.fromActivityId && round2(s.amount) > 0)
                    .map((s: any) => ({
                        request_id: cleanId,
                        from_activity_id: s.fromActivityId,
                        transfer_amount: round2(s.amount)
                    }))

                if (transfers.length > 0) {
                    const { error: trErr } = await supabase
                        .schema('core')
                        .from('request_budget_transfers')
                        .insert(transfers)
                    if (trErr) throw new Error(trErr.message)
                }
            }

            if (pendingDocLog) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: schoolId,
                    department_id: pendingDocLog.department_id,
                    fiscal_year: pendingDocLog.fiscal_year,
                    doc_prefix: pendingDocLog.doc_prefix,
                    running_no: pendingDocLog.running_no,
                    full_doc_no: pendingDocLog.full_doc_no,
                    doc_date: effectiveRequestDate,
                    subject: `ขออนุมัติดำเนินโครงการ/กิจกรรม (${targetActivity.activity_name || ''})`
                })
            }
        } catch (childErr) {
            if (prevExpenses && prevExpenses.length > 0) {
                const restoreExp = prevExpenses.map(({ id: _id, ...rest }: any) => rest)
                await supabase.schema('core').from('request_expense_items').delete().eq('request_id', cleanId)
                await supabase.schema('core').from('request_expense_items').insert(restoreExp)
            }
            if (prevTransfers && prevTransfers.length > 0) {
                const restoreTr = prevTransfers.map(({ id: _id, ...rest }: any) => rest)
                await supabase.schema('core').from('request_budget_transfers').delete().eq('request_id', cleanId)
                await supabase.schema('core').from('request_budget_transfers').insert(restoreTr)
            }
            const { id: _reqId, created_at: _c, updated_at: _u, ...restoreReq } = existingReq
            await supabase
                .schema('core')
                .from('activity_requests')
                .update(restoreReq)
                .eq('id', cleanId)
                .eq('school_id', schoolId)
            throw childErr
        }

        revalidateRequestPaths()
        revalidatePath(`/smartschool/planning/requests/${cleanId}`)
        revalidatePath(`/smartschool/planning/requests/${cleanId}/procurement/normal`)
        revalidatePath(`/smartschool/planning/requests/${cleanId}/procurement/wor119`)
        revalidatePath(`/smartschool/planning/requests/${cleanId}/procurement/wor804`)
        return { success: true, id: cleanId, requestNo: finalRequestNo, status: finalStatus }
    } catch (error: any) {
        console.error('Update Data Error:', error)
        return { success: false, error: error.message || 'เกิดข้อผิดพลาดในการบันทึกการแก้ไข' }
    }
}