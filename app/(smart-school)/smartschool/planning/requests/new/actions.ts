'use server'

import { createClient } from '@/utils/supabase/server'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
    if (e.full_name?.trim()) return String(e.full_name).trim()
    return `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.replace(/\s+/g, ' ').trim()
}

/** ระบุ school_id และ emp_code ของผู้ใช้งานที่ล็อกอินอยู่เท่านั้น (ไม่ใช้ .limit(1) แบบไม่กรอง) */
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
        .limit(1)
        .maybeSingle()

    if (empByUid?.school_id) {
        empRow = empByUid
    } else if (user.email) {
        const { data: empByEmail } = await supabase
            .schema('core')
            .from('employees')
            .select('school_id, emp_code')
            .ilike('email', user.email)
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
            supabase.schema('core').from('projects').select('*').eq('school_id', schoolId),
            supabase.schema('core').from('activities').select('*').eq('school_id', schoolId),
            supabase.schema('core').from('employees').select('*').eq('school_id', schoolId).order('emp_code', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', schoolId),
            supabase.schema('core').from('material_catalog').select('*').eq('school_id', schoolId)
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

        // ตรวจสอบว่ามีส่วนที่เข้าข่ายระเบียบพัสดุหรือไม่ (ตารางพัสดุ หรือ ค่าจ้างเหมาบริการ)
        const hasContractItem = generalExpenses.some(
            (g: any) => String(g.expense_category || '').toUpperCase() === 'CONTRACT'
        )
        const hasNonProcurementItem = generalExpenses.some(
            (g: any) => String(g.expense_category || '').toUpperCase() !== 'CONTRACT'
        )
        const hasProcurementPart = materialExpenses.length > 0 || hasContractItem

        const computedExpenseNature =
            formData.expense_nature ||
            (hasProcurementPart && hasNonProcurementItem
                ? 'MIXED'
                : !hasProcurementPart && hasNonProcurementItem
                  ? 'NON_PROCUREMENT_ONLY'
                  : 'PROCUREMENT_ONLY')

        const computedProcurementMethod =
            formData.procurement_method || (hasProcurementPart ? 'WOR119' : 'NONE')

        const computedPaymentMethod =
            formData.payment_method || (computedProcurementMethod === 'WOR804' ? 'BORROW' : 'DIRECT')

        const resolvedEmpCode = loggedInEmpCode || empCode || null

        const { data: requestData, error: requestError } = await supabase
            .schema('core')
            .from('activity_requests')
            .insert({
                school_id: schoolId,
                emp_code: resolvedEmpCode,
                project_id: projectId,
                activity_id: formData.activity_id,
                request_date: formData.request_date,
                start_date: formData.start_date || null,
                end_date: formData.end_date || null,
                requested_budget: Number(grandTotal) || 0,
                location_name: formData.location || null,
                target_executives: Number(formData.target_executives) || 0,
                target_teachers: Number(formData.target_teachers) || 0,
                target_students: Number(formData.target_students) || 0,
                target_student_level: formData.target_student_level || null,
                target_others: formData.target_others || null,
                target_others_count: Number(formData.target_others_count) || 0,
                status: status || 'DRAFT',
                request_iteration: Number(formData.request_iteration) || 1,
                require_procurement: hasProcurementPart,
                expense_nature: computedExpenseNature,
                procurement_method: computedProcurementMethod,
                payment_method: computedPaymentMethod,
                buyer_emp_code: formData.buyer_emp_code || null,
                buyer_name: formData.buyer_name || null,
                buyer_position: formData.buyer_position || null,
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
                expenseItems.push({
                    request_id: requestId,
                    expense_type: 'MATERIAL',
                    expense_category: 'MATERIAL',
                    item_code: mat.item_code || 'NON-CATALOG',
                    item_name: mat.item_name,
                    brand: mat.brand || null,
                    qty_a: Number(mat.qty) || 0,
                    unit_a: mat.unit || 'ชิ้น',
                    qty_b: null,
                    unit_b: null,
                    unit_price: Number(mat.unit_price) || 0,
                    total_price: Number(mat.total) || 0,
                    seq_no: seq++
                })
            }

            for (const gen of generalExpenses) {
                expenseItems.push({
                    request_id: requestId,
                    expense_type: 'GENERAL',
                    expense_category: gen.expense_category || 'OTHER',
                    item_code: null,
                    item_name: gen.item_name,
                    brand: null,
                    qty_a: Number(gen.qty_a) || 0,
                    unit_a: gen.unit_a || null,
                    qty_b: gen.qty_b !== '' && gen.qty_b !== null && gen.qty_b !== undefined ? Number(gen.qty_b) : null,
                    unit_b: gen.unit_b || null,
                    unit_price: Number(gen.unit_price) || 0,
                    total_price: Number(gen.total) || 0,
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
                    .filter((s: any) => s.fromActivityId && Number(s.amount) > 0)
                    .map((s: any) => ({
                        request_id: requestId,
                        from_activity_id: s.fromActivityId,
                        transfer_amount: Number(s.amount)
                    }))

                if (transfers.length > 0) {
                    const { error: transferError } = await supabase
                        .schema('core')
                        .from('request_budget_transfers')
                        .insert(transfers)
                    if (transferError) throw new Error(transferError.message)
                }
            }
        } catch (childErr) {
            // ลบหัวคำขอคืนหากบันทึกรายการย่อยไม่สำเร็จ เพื่อไม่ให้เกิดคำขอค้างที่ไม่มีรายการ
            await supabase.schema('core').from('activity_requests').delete().eq('id', requestId)
            throw childErr
        }

        return { success: true, id: requestId }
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

        // รองรับทั้งการส่ง UUID และเลขที่คำขอ (กรอง school_id ด้วยเมื่อค้นจาก request_no)
        let reqQuery = supabase.schema('core').from('activity_requests').select('*')
        if (UUID_REGEX.test(cleanParam)) {
            reqQuery = reqQuery.eq('id', cleanParam)
        } else {
            reqQuery = reqQuery.eq('request_no', cleanParam)
            if (currentSchoolId) {
                reqQuery = reqQuery.eq('school_id', currentSchoolId)
            }
        }

        const { data: req, error: reqError } = await reqQuery.maybeSingle()
        if (reqError) throw reqError
        if (!req) return { success: false, error: `ไม่พบคำขออนุมัติ (${cleanParam})` }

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
                ? supabase.schema('core').from('activities').select('*').eq('id', req.activity_id).maybeSingle()
                : Promise.resolve({ data: null, error: null }),
            req.project_id
                ? supabase.schema('core').from('projects').select('*').eq('id', req.project_id).maybeSingle()
                : Promise.resolve({ data: null, error: null }),
            supabase.schema('core').from('schools').select('*').eq('id', req.school_id).maybeSingle(),
            supabase.schema('core').from('school_settings').select('*').eq('school_id', req.school_id).maybeSingle(),
            supabase.schema('core').from('employees').select('*').eq('school_id', req.school_id).order('first_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', req.school_id),
            supabase.schema('core').from('request_expense_items').select('*').eq('request_id', requestId).order('seq_no', { ascending: true }),
            supabase.schema('core').from('request_budget_transfers').select('*').eq('request_id', requestId),
            req.activity_id
                ? supabase
                      .schema('core')
                      .from('activity_requests')
                      .select('id, requested_budget, status')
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

        // จับคู่ผู้ขอ (ถ้าไม่พบ emp_code จากคำขอ ให้ fallback ไปหา emp_code ของเจ้าของกิจกรรม)
        const employee =
            employees.find((e: any) => e.emp_code === req.emp_code) ||
            employees.find((e: any) => e.emp_code === activity?.emp_code) ||
            null

        // จับคู่ข้อมูลงานย่อยต้นเรื่องจาก subdepartment_id ของกิจกรรม หรือของผู้ขอ
        const targetSubDeptId = activity?.subdepartment_id || employee?.subdepartment_id || null
        const deptInfo = targetSubDeptId
            ? departments.find((d: any) => String(d.subdepartment_id) === String(targetSubDeptId)) || null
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
                .eq('school_id', req.school_id)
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
                    ? await supabase.schema('core').from('activities').select('id, activity_name').in('id', activityIds)
                    : { data: [] }
            transferDetails = transfers.map((t: any) => ({
                ...t,
                from_activity: (transferActivities || []).find((a: any) => a.id === t.from_activity_id)
            }))
        }

        // คำนวณงบคงเหลือก่อนขอครั้งนี้ (หักเฉพาะคำขออื่นที่ไม่ใช่ DRAFT/CANCELLED/REJECTED)
        const priorUsedBudget = (otherReqsRes.data || [])
            .filter((r: any) => !['DRAFT', 'CANCELLED', 'CANCELED', 'REJECTED'].includes(String(r.status || '').toUpperCase()))
            .reduce((sum: number, r: any) => sum + Number(r.requested_budget || 0), 0)
        const allocatedBudget = Number(activity?.budget_allocated || 0)
        const remainingBeforeThis = Math.max(0, allocatedBudget - priorUsedBudget)

        // ค้นหาผู้ลงนามทั้ง 6 ขั้นตอนแบบยืดหยุ่น
        const findEmpByKeywords = (keywords: string[], excludeDeputy = false) => {
            const matchedDepts = departments.filter((d: any) => {
                const text = `${d.subdepartment_role_name || ''} ${d.subdepartment_name || ''} ${d.department_name || ''}`
                return keywords.some(k => text.includes(k))
            })
            const subIds = matchedDepts.map((d: any) => String(d.subdepartment_id || '')).filter(Boolean)
            const deptEmpCodes = matchedDepts.map((d: any) => d.emp_code || d.head_emp_code).filter(Boolean)

            return employees.find((e: any) => {
                const text = `${e.role_name || ''} ${e.position_title || ''} ${e.academic_standing || ''}`.trim()
                if (excludeDeputy && text.includes('รองผู้อำนวยการ')) return false
                return (
                    (e.subdepartment_id && subIds.includes(String(e.subdepartment_id))) ||
                    deptEmpCodes.includes(e.emp_code) ||
                    keywords.some(k => text.includes(k))
                )
            })
        }

        const deptName = deptInfo?.department_name || ''
        const subDeptRoleName = deptInfo?.subdepartment_role_name || ''

        const step1Emp = subDeptRoleName
            ? findEmpByKeywords([subDeptRoleName])
            : deptInfo?.subdepartment_name
              ? findEmpByKeywords([`หัวหน้า${deptInfo.subdepartment_name}`])
              : null

        const step2Emp = deptName
            ? findEmpByKeywords([`รองผู้อำนวยการ${deptName}`, `รองผู้อำนวยการฝ่าย${deptName.replace('กลุ่ม', '')}`, deptName])
            : null

        const step3Emp = findEmpByKeywords(['หัวหน้างานแผนงาน', 'งานแผนงาน'])
        const step4Emp = findEmpByKeywords(['หัวหน้ากลุ่มบริหารงบประมาณ', 'หัวหน้าฝ่ายบริหารงบประมาณ', 'บริหารงบประมาณ'], true)
        const step5Emp = findEmpByKeywords(['รองผู้อำนวยการกลุ่มบริหารงบประมาณ', 'รองผู้อำนวยการฝ่ายบริหารงบประมาณ'])
        const step6Emp = employees.find((e: any) => {
            const text = `${e.role_name || ''} ${e.position_title || ''}`.trim()
            return (
                !text.includes('รองผู้อำนวยการ') &&
                (text.includes('ผู้อำนวยการโรงเรียน') ||
                    text.includes('ผู้อำนวยการสถานศึกษา') ||
                    e.position_title === 'ผู้อำนวยการ')
            )
        })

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
            step6Name: directorName
        }

        const employeeCandidates = employees
            .map((e: any, idx: number) => {
                const pos = String(e.role_name || e.position_title || e.academic_standing || '').trim()
                const isDeputy = pos.includes('รองผู้อำนวยการ') || pos.includes('ผู้ช่วยผู้อำนวยการ')
                return {
                    id: String(e.id || e.emp_code || idx),
                    empCode: String(e.emp_code || ''),
                    fullName: formatEmpName(e),
                    position: pos,
                    isDeputy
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
                school,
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