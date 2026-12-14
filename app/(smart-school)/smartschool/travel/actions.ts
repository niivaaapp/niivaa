'use server'

import { revalidatePath } from 'next/cache'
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

function getThaiFiscalYear(dateStr?: string | null): number {
    if (dateStr) {
        const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (match) {
            const y = Number(match[1])
            const m = Number(match[2])
            return (m >= 10 ? y + 1 : y) + 543
        }
    }
    const d = dateStr ? new Date(dateStr) : new Date()
    if (isNaN(d.getTime())) {
        const now = new Date()
        return (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543
    }
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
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

function revalidateTravelPaths() {
    revalidatePath('/smartschool/travel')
    revalidatePath('/smartschool/loans')
    revalidatePath('/smartschool/finance/bank-withdrawal')
    revalidatePath('/smartschool/finance/transactions')
    revalidatePath('/smartschool/finance/payment-memos')
    revalidatePath('/smartschool/print-center')
}

async function computeDepartmentDocNo(
    supabase: any,
    schoolId: string,
    subdepartmentId: string,
    docDate?: string
) {
    const { data: dept } = await supabase
        .schema('core')
        .from('departments')
        .select('department_id, doc_prefix, subdepartment_name')
        .eq('school_id', schoolId)
        .eq('subdepartment_id', subdepartmentId)
        .limit(1)
        .maybeSingle()

    if (!dept) return { success: false, error: 'ไม่พบข้อมูลงานย่อยต้นเรื่อง' }

    const fiscalYear = getThaiFiscalYear(docDate)
    const prefix = String(dept.doc_prefix || dept.department_id || 'ศธ').trim()

    const { data: lastLog } = await supabase
        .schema('core')
        .from('department_doc_logs')
        .select('running_no')
        .eq('school_id', schoolId)
        .eq('department_id', dept.department_id)
        .eq('fiscal_year', fiscalYear)
        .order('running_no', { ascending: false })
        .limit(1)
        .maybeSingle()

    const nextRunning = (lastLog?.running_no || 0) + 1
    const fullDocNo = `${prefix} ${String(nextRunning).padStart(3, '0')}/${fiscalYear}`

    return {
        success: true,
        data: {
            department_id: dept.department_id,
            doc_prefix: prefix,
            fiscal_year: fiscalYear,
            running_no: nextRunning,
            full_doc_no: fullDocNo
        }
    }
}

// ============================================================================
// 1. ดึงข้อมูลตั้งต้นหน้าขออนุญาตไปราชการและยืมเงิน
// ============================================================================

export async function getTravelSetupData(travelId?: string | null) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) throw new Error('ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้')

        const [activitiesRes, employeesRes, settingsRes, vehiclesRes, deptsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('activities')
                .select('*')
                .eq('school_id', school.id)
                .order('activity_code', { ascending: true }),
            supabase
                .schema('core')
                .from('employees')
                .select('*')
                .eq('school_id', school.id)
                .order('first_name', { ascending: true }),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('school_vehicles')
                .select('*')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('vehicle_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id)
        ])

        const activities = activitiesRes.data || []

        // ดึงค่า unique จาก fund_type ตาราง activities ยกเว้น "เงินปัจจัยพื้นฐาน"
        const fundTypes = Array.from(
            new Set(
                activities
                    .map((a: any) => String(a.fund_type || '').trim())
                    .filter((f: string) => f && !f.includes('เงินปัจจัยพื้นฐาน'))
            )
        )

        const fiscalYear = getThaiFiscalYear()
        const { data: lastLoan } = await supabase
            .schema('core')
            .from('loan_contracts')
            .select('running_no')
            .eq('school_id', school.id)
            .eq('fiscal_year', fiscalYear)
            .order('running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextLoanRunning = (lastLoan?.running_no || 0) + 1
        const autoLoanNo = `บย ${nextLoanRunning}/${fiscalYear}`

        let existingTravel: any = null
        let existingLoan: any = null
        if (travelId) {
            const { data: tData } = await supabase
                .schema('core')
                .from('travel_requests')
                .select('*')
                .eq('id', travelId)
                .eq('school_id', school.id)
                .maybeSingle()
            existingTravel = tData || null

            if (existingTravel) {
                const { data: lData } = await supabase
                    .schema('core')
                    .from('loan_contracts')
                    .select('*')
                    .eq('ref_travel_request_id', existingTravel.id)
                    .eq('school_id', school.id)
                    .maybeSingle()
                existingLoan = lData || null
            }
        }

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: school.address || settingsRes.data?.address || ''
                },
                schoolSettings: settingsRes.data || null,
                activities,
                fundTypes,
                employees: employeesRes.data || [],
                vehicles: vehiclesRes.data || [],
                departments: deptsRes.data || [],
                existingTravel,
                existingLoan,
                autoLoanInfo: { fiscal_year: fiscalYear, running_no: nextLoanRunning, loan_no: autoLoanNo }
            }
        }
    } catch (error: any) {
        console.error('getTravelSetupData Error:', error)
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. บันทึกคำขออนุญาตไปราชการ + สัญญายืมเงินไปราชการ
// ============================================================================

export async function saveTravelAndLoan(payload: {
    id?: string | null
    schoolId: string
    travel: any
    loan?: {
        enabled: boolean
        loan_no: string
        loan_date: string
        due_date: string
        borrower_emp_code: string
        borrower_name: string
        borrower_position: string
        loan_amount: number
        autoLoanInfo?: { fiscal_year: number; running_no: number; loan_no: string }
    }
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        const tRecord = {
            ...payload.travel,
            school_id: targetSchoolId,
            updated_at: new Date().toISOString()
        }

        let travelId = payload.id || null
        if (!travelId) {
            const { data: ins, error } = await supabase
                .schema('core')
                .from('travel_requests')
                .insert(tRecord)
                .select('id')
                .single()
            if (error) throw error
            travelId = ins.id
        } else {
            const { error } = await supabase
                .schema('core')
                .from('travel_requests')
                .update(tRecord)
                .eq('id', travelId)
                .eq('school_id', targetSchoolId)
            if (error) throw error
        }

        if (travelId) {
            const { data: existLoan } = await supabase
                .schema('core')
                .from('loan_contracts')
                .select('id, status, fiscal_year, running_no, loan_no')
                .eq('ref_travel_request_id', travelId)
                .eq('school_id', targetSchoolId)
                .maybeSingle()

            if (payload.loan?.enabled) {
                const loanAmt = round2(payload.loan.loan_amount)
                if (loanAmt <= 0) {
                    return { success: false, error: 'จำนวนเงินยืมต้องมากกว่า 0 บาท' }
                }

                const loanDate = payload.loan.loan_date || payload.travel.doc_date
                const resolvedFY = getThaiFiscalYear(loanDate)
                const purposeText = `ค่าใช้จ่ายในการเดินทางไปราชการ ${String(payload.travel.training_title || '').trim()}`.trim()
                const fundType = String(payload.travel.fund_type || 'เงินอุดหนุนรายหัว').trim()

                if (!existLoan) {
                    let runningNo = Number(payload.loan.autoLoanInfo?.running_no) || 0
                    let loanNo = String(payload.loan.loan_no || '').trim()

                    // ตรวจสอบเลขรันและกันเลขที่สัญญาซ้ำในโรงเรียนเดียวกัน
                    let needRecompute =
                        runningNo <= 0 ||
                        !loanNo ||
                        (payload.loan.autoLoanInfo?.fiscal_year &&
                            Number(payload.loan.autoLoanInfo.fiscal_year) !== resolvedFY)

                    if (!needRecompute && loanNo) {
                        const { data: dupLoan } = await supabase
                            .schema('core')
                            .from('loan_contracts')
                            .select('id')
                            .eq('school_id', targetSchoolId)
                            .eq('loan_no', loanNo)
                            .limit(1)
                            .maybeSingle()
                        if (dupLoan) needRecompute = true
                    }

                    if (needRecompute) {
                        const { data: lastLoan } = await supabase
                            .schema('core')
                            .from('loan_contracts')
                            .select('running_no')
                            .eq('school_id', targetSchoolId)
                            .eq('fiscal_year', resolvedFY)
                            .order('running_no', { ascending: false })
                            .limit(1)
                            .maybeSingle()
                        runningNo = (lastLoan?.running_no || 0) + 1
                        loanNo = `บย ${runningNo}/${resolvedFY}`
                    }

                    const { error: lErr } = await supabase.schema('core').from('loan_contracts').insert({
                        school_id: targetSchoolId,
                        loan_type: 'TRAVEL',
                        activity_id: payload.travel.activity_id || null,
                        fiscal_year: resolvedFY,
                        running_no: runningNo,
                        loan_no: loanNo,
                        loan_date: loanDate,
                        due_date: payload.loan.due_date || null,
                        borrower_emp_code: payload.loan.borrower_emp_code || null,
                        borrower_name: String(payload.loan.borrower_name || '').trim(),
                        borrower_position: String(payload.loan.borrower_position || '').trim(),
                        fund_type: fundType,
                        loan_amount: loanAmt,
                        purpose: purposeText,
                        status: 'DRAFT',
                        ref_travel_request_id: travelId
                    })
                    if (lErr) throw lErr
                } else {
                    const { error: lErr } = await supabase
                        .schema('core')
                        .from('loan_contracts')
                        .update({
                            activity_id: payload.travel.activity_id || null,
                            loan_date: loanDate,
                            due_date: payload.loan.due_date || null,
                            borrower_emp_code: payload.loan.borrower_emp_code || null,
                            borrower_name: String(payload.loan.borrower_name || '').trim(),
                            borrower_position: String(payload.loan.borrower_position || '').trim(),
                            fund_type: fundType,
                            loan_amount: loanAmt,
                            purpose: purposeText,
                            updated_at: new Date().toISOString()
                        })
                        .eq('id', existLoan.id)
                        .eq('school_id', targetSchoolId)
                    if (lErr) throw lErr
                }
            } else if (existLoan) {
                // หากผู้ใช้ยกเลิกการยืมเงิน: ลบได้เฉพาะสัญญาที่ยังไม่จ่ายเงิน (DRAFT / APPROVED)
                const st = String(existLoan.status || 'DRAFT').toUpperCase()
                if (['DRAFT', 'APPROVED'].includes(st)) {
                    await supabase
                        .schema('core')
                        .from('loan_contracts')
                        .delete()
                        .eq('id', existLoan.id)
                        .eq('school_id', targetSchoolId)
                } else {
                    return {
                        success: false,
                        error: `ไม่สามารถยกเลิกสัญญายืมเงินเลขที่ ${existLoan.loan_no} ได้ เนื่องจากมีการจ่ายเงิน/ลงบัญชีไปแล้ว`
                    }
                }
            }
        }

        // บันทึกเลขที่บันทึกข้อความลง core.department_doc_logs (กรณีสร้างใหม่และมีงานย่อยต้นเรื่อง)
        if (!payload.id && payload.travel.origin_subdepartment_id && payload.travel.doc_no) {
            const nextRes = await computeDepartmentDocNo(
                supabase,
                targetSchoolId,
                payload.travel.origin_subdepartment_id,
                payload.travel.doc_date
            )
            if (nextRes.success && nextRes.data) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: targetSchoolId,
                    department_id: nextRes.data.department_id,
                    fiscal_year: nextRes.data.fiscal_year,
                    doc_prefix: nextRes.data.doc_prefix,
                    running_no: nextRes.data.running_no,
                    full_doc_no: String(payload.travel.doc_no).trim(),
                    doc_date: payload.travel.doc_date,
                    subject: `ขออนุมัติไปราชการ ${payload.travel.training_title || ''}`.trim()
                })
            }
        }

        revalidateTravelPaths()
        return { success: true, id: travelId }
    } catch (error: any) {
        console.error('saveTravelAndLoan Error:', error)
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. รันเลขที่บันทึกข้อความตามงานย่อยต้นเรื่อง
// ============================================================================

export async function getNextDepartmentDocNo(schoolId: string, subdepartmentId: string, docDate?: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        return await computeDepartmentDocNo(supabase, targetSchoolId, subdepartmentId, docDate)
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ดึงรายการขออนุมัติไปราชการทั้งหมดของโรงเรียน
// ============================================================================

export async function getTravelList() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const schoolId = school.id

        const [travelRes, loanRes, empRes] = await Promise.all([
            supabase
                .schema('core')
                .from('travel_requests')
                .select('*')
                .eq('school_id', schoolId)
                .order('doc_date', { ascending: false })
                .order('created_at', { ascending: false }),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('id, ref_travel_request_id, loan_no, loan_amount, loan_date, due_date, status')
                .eq('school_id', schoolId),
            supabase
                .schema('core')
                .from('employees')
                .select('emp_code, prefix, first_name, last_name')
                .eq('school_id', schoolId)
        ])

        if (travelRes.error) throw travelRes.error

        const loanMap = new Map<string, any>()
        ;(loanRes.data || []).forEach((l: any) => {
            if (l.ref_travel_request_id) loanMap.set(l.ref_travel_request_id, l)
        })

        const empMap = new Map<string, string>()
        ;(empRes.data || []).forEach((e: any) => {
            empMap.set(e.emp_code, `${e.prefix || ''}${e.first_name} ${e.last_name}`.trim())
        })

        const items = (travelRes.data || []).map((t: any) => ({
            ...t,
            requester_name: empMap.get(t.requester_emp_code) || '-',
            loan: loanMap.get(t.id) || null
        }))

        return { success: true, data: items }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. อัปเดตสถานะ / ลบคำขอไปราชการ (ป้องกันการลบหากจ่ายเงินยืมแล้ว)
// ============================================================================

export async function updateTravelStatus(id: string, status: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const cleanStatus = String(status || '').trim().toUpperCase()
        const { error } = await supabase
            .schema('core')
            .from('travel_requests')
            .update({
                status: cleanStatus,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .eq('school_id', currentSchool.id)

        if (error) throw error

        revalidateTravelPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteTravelRequest(id: string) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        // ตรวจสอบสัญญายืมเงินที่ผูกอยู่ก่อนลบ
        const { data: linkedLoan } = await supabase
            .schema('core')
            .from('loan_contracts')
            .select('id, loan_no, status')
            .eq('ref_travel_request_id', id)
            .eq('school_id', currentSchool.id)
            .maybeSingle()

        if (linkedLoan) {
            const st = String(linkedLoan.status || 'DRAFT').toUpperCase()
            if (!['DRAFT', 'APPROVED', 'CANCELLED'].includes(st)) {
                return {
                    success: false,
                    error: `ไม่สามารถลบคำขอไปราชการนี้ได้ เนื่องจากสัญญายืมเงินเลขที่ ${linkedLoan.loan_no} ถูกเบิกจ่าย/ลงบัญชีไปแล้ว`
                }
            }

            const { count: txCount } = await supabase
                .schema('core')
                .from('financial_transactions')
                .select('id', { count: 'exact', head: true })
                .eq('school_id', currentSchool.id)
                .eq('ref_loan_id', linkedLoan.id)

            if ((txCount || 0) > 0) {
                return {
                    success: false,
                    error: `ไม่สามารถลบได้ เนื่องจากมีรายการเดินบัญชีผูกกับสัญญายืมเงินเลขที่ ${linkedLoan.loan_no}`
                }
            }
        }

        await supabase
            .schema('core')
            .from('travel_settlements')
            .delete()
            .eq('travel_request_id', id)
            .eq('school_id', currentSchool.id)

        await supabase
            .schema('core')
            .from('loan_contracts')
            .delete()
            .eq('ref_travel_request_id', id)
            .eq('school_id', currentSchool.id)

        const { error } = await supabase
            .schema('core')
            .from('travel_requests')
            .delete()
            .eq('id', id)
            .eq('school_id', currentSchool.id)

        if (error) throw error

        revalidateTravelPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 6. ดึงข้อมูลและบันทึกรายงานผลการเดินทางไปราชการ / ส่งใช้คืนเงินยืม (แบบ 8708)
// ============================================================================

export async function getSettlementSetup(travelId: string) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) throw new Error('ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้')

        const [travelRes, loanRes, settleRes, empRes, settingsRes, deptsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('travel_requests')
                .select('*')
                .eq('id', travelId)
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('*')
                .eq('ref_travel_request_id', travelId)
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('travel_settlements')
                .select('*')
                .eq('travel_request_id', travelId)
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id)
        ])

        if (travelRes.error) throw travelRes.error
        if (!travelRes.data) return { success: false, error: 'ไม่พบข้อมูลคำขอเดินทางไปราชการ' }

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: school.address || settingsRes.data?.address || ''
                },
                schoolSettings: settingsRes.data || null,
                employees: empRes.data || [],
                departments: deptsRes.data || [],
                travel: travelRes.data,
                loan: loanRes.data || null,
                settlement: settleRes.data || null
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function saveSettlement(payload: {
    schoolId: string
    travelRequestId: string
    loanContractId?: string | null
    settlement: any
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) {
            return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }
        }

        // ค้นหา loan_contract_id อัตโนมัติหากไม่ได้ส่งมา เพื่อเชื่อมเข้าคิวส่งใช้คืนเงินยืมฝ่ายการเงิน
        let resolvedLoanId = payload.loanContractId || null
        if (!resolvedLoanId) {
            const { data: linkedLoan } = await supabase
                .schema('core')
                .from('loan_contracts')
                .select('id')
                .eq('ref_travel_request_id', payload.travelRequestId)
                .eq('school_id', targetSchoolId)
                .maybeSingle()
            resolvedLoanId = linkedLoan?.id || null
        }

        const record = {
            ...payload.settlement,
            school_id: targetSchoolId,
            travel_request_id: payload.travelRequestId,
            loan_contract_id: resolvedLoanId,
            updated_at: new Date().toISOString()
        }

        const { data, error } = await supabase
            .schema('core')
            .from('travel_settlements')
            .upsert(record, { onConflict: 'travel_request_id' })
            .select('id')
            .single()

        if (error) throw error

        // อัปเดตสถานะใน travel_requests และข้อมูลวันส่งใช้ใน loan_contracts เมื่อส่งใช้เสร็จสิ้น
        if (payload.settlement.status === 'COMPLETED') {
            await supabase
                .schema('core')
                .from('travel_requests')
                .update({
                    status: 'SETTLED',
                    updated_at: new Date().toISOString()
                })
                .eq('id', payload.travelRequestId)
                .eq('school_id', targetSchoolId)

            if (resolvedLoanId) {
                const claimedAmt = round2(
                    payload.settlement.claimed_amount ?? payload.settlement.eligible_grand_total ?? 0
                )
                const settleDate = payload.settlement.settle_date || new Date().toISOString().slice(0, 10)
                await supabase
                    .schema('core')
                    .from('loan_contracts')
                    .update({
                        settled_date: settleDate,
                        settled_amount: claimedAmt,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', resolvedLoanId)
                    .eq('school_id', targetSchoolId)
            }
        }

        revalidateTravelPaths()
        return { success: true, id: data.id }
    } catch (error: any) {
        console.error('saveSettlement Error:', error)
        return { success: false, error: error.message }
    }
}