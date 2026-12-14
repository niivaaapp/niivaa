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

function revalidateLoanPaths() {
    revalidatePath('/smartschool/loans')
    revalidatePath('/smartschool/finance/bank-withdrawal')
    revalidatePath('/smartschool/finance/transactions')
    revalidatePath('/smartschool/finance/daily-report')
}

// ============================================================================
// 1. ทะเบียนคุมสัญญายืมเงินทั้งหมดของโรงเรียน
// ============================================================================

export async function getLoanRegistry() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [loansRes, settlementsRes, travelsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('loan_contracts')
                .select('*')
                .eq('school_id', school.id)
                .order('fiscal_year', { ascending: false })
                .order('running_no', { ascending: false }),
            supabase
                .schema('core')
                .from('travel_settlements')
                .select('id, travel_request_id, loan_contract_id, settle_date, eligible_grand_total, is_partial_claim, claimed_amount, diff_amount, status')
                .eq('school_id', school.id),
            supabase
                .schema('core')
                .from('travel_requests')
                .select('id, doc_no, training_title, status')
                .eq('school_id', school.id)
        ])

        if (loansRes.error) throw loansRes.error

        const settleByLoan = new Map<string, any>()
        const settleByTravel = new Map<string, any>()
        ;(settlementsRes.data || []).forEach((s: any) => {
            if (s.loan_contract_id) settleByLoan.set(s.loan_contract_id, s)
            if (s.travel_request_id) settleByTravel.set(s.travel_request_id, s)
        })

        const travelMap = new Map<string, any>()
        ;(travelsRes.data || []).forEach((t: any) => travelMap.set(t.id, t))

        const items = (loansRes.data || []).map((l: any) => {
            const settlement =
                settleByLoan.get(l.id) ||
                (l.ref_travel_request_id ? settleByTravel.get(l.ref_travel_request_id) : null) ||
                null
            const travel = l.ref_travel_request_id ? travelMap.get(l.ref_travel_request_id) || null : null
            return { ...l, settlement, travel }
        })

        return {
            success: true,
            data: {
                school: { id: school.id, name: school.name },
                items
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. อัปเดตสถานะสัญญายืมเงิน
// ============================================================================

export async function updateLoanStatus(loanId: string, status: string) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const cleanStatus = String(status || '').trim().toUpperCase()
        if (!cleanStatus) return { success: false, error: 'สถานะสัญญายืมเงินไม่ถูกต้อง' }

        const { error } = await supabase
            .schema('core')
            .from('loan_contracts')
            .update({
                status: cleanStatus,
                updated_at: new Date().toISOString()
            })
            .eq('id', loanId)
            .eq('school_id', school.id)

        if (error) throw error

        revalidateLoanPaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 3. ดึงข้อมูลพิมพ์สัญญายืมเงิน (A4)
// ============================================================================

export async function getLoanPrintData(loanId: string) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const { data: loan, error: loanErr } = await supabase
            .schema('core')
            .from('loan_contracts')
            .select('*')
            .eq('id', loanId)
            .eq('school_id', school.id)
            .maybeSingle()

        if (loanErr) throw loanErr
        if (!loan) return { success: false, error: 'ไม่พบข้อมูลสัญญาการยืมเงิน' }

        const [settingsRes, empRes, deptRes, travelRes, settleRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id),
            loan.ref_travel_request_id
                ? supabase
                      .schema('core')
                      .from('travel_requests')
                      .select('*')
                      .eq('id', loan.ref_travel_request_id)
                      .eq('school_id', school.id)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            loan.ref_travel_request_id
                ? supabase
                      .schema('core')
                      .from('travel_settlements')
                      .select('*')
                      .eq('travel_request_id', loan.ref_travel_request_id)
                      .eq('school_id', school.id)
                      .order('created_at', { ascending: false })
                      .limit(1)
                      .maybeSingle()
                : supabase
                      .schema('core')
                      .from('travel_settlements')
                      .select('*')
                      .eq('loan_contract_id', loan.id)
                      .eq('school_id', school.id)
                      .order('created_at', { ascending: false })
                      .limit(1)
                      .maybeSingle()
        ])

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || '',
                    address: school.address || settingsRes.data?.address || ''
                },
                loan,
                employees: empRes.data || [],
                departments: deptRes.data || [],
                travel: travelRes.data || null,
                settlement: settleRes.data || null
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 4. ข้อมูลตั้งต้นหน้าสร้างสัญญายืมเงินโครงการ/กิจกรรม
// ============================================================================

export async function getNewLoanSetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const fiscalYear = getThaiFiscalYear()
        const [activitiesRes, employeesRes, lastLoanRes] = await Promise.all([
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
                .from('loan_contracts')
                .select('running_no')
                .eq('school_id', school.id)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()
        ])

        const nextRunning = (lastLoanRes.data?.running_no || 0) + 1
        return {
            success: true,
            data: {
                school,
                activities: activitiesRes.data || [],
                employees: employeesRes.data || [],
                autoLoanInfo: {
                    fiscal_year: fiscalYear,
                    running_no: nextRunning,
                    loan_no: `บย ${nextRunning}/${fiscalYear}`
                }
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 5. สร้างสัญญายืมเงินโครงการ/กิจกรรมใหม่
// ============================================================================

export async function createGeneralLoan(payload: {
    schoolId: string
    activity_id?: string | null
    loan_no: string
    fiscal_year: number
    running_no: number
    loan_date: string
    due_date: string
    borrower_emp_code: string
    borrower_name: string
    borrower_position: string
    fund_type: string
    loan_amount: number
    purpose: string
}) {
    const supabase = await createClient()
    try {
        const currentSchool = await resolveCurrentSchool(supabase)
        const targetSchoolId = currentSchool?.id || payload.schoolId
        if (!targetSchoolId) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const cleanBorrower = String(payload.borrower_name || '').trim()
        if (!cleanBorrower) return { success: false, error: 'กรุณาระบุชื่อผู้ยืมเงิน' }

        const loanAmount = round2(payload.loan_amount)
        if (loanAmount <= 0) return { success: false, error: 'จำนวนเงินยืมต้องมากกว่า 0 บาท' }

        // คำนวณปีงบประมาณตามวันที่ยืมเงินจริง และตรวจสอบเลขรันป้องกันเลขซ้ำ
        const resolvedFiscalYear = payload.loan_date
            ? getThaiFiscalYear(payload.loan_date)
            : Number(payload.fiscal_year) || getThaiFiscalYear()

        let resolvedRunningNo = Number(payload.running_no) || 0
        let resolvedLoanNo = String(payload.loan_no || '').trim()

        const needRecompute =
            resolvedRunningNo <= 0 ||
            !resolvedLoanNo ||
            resolvedFiscalYear !== Number(payload.fiscal_year)

        if (needRecompute) {
            const { data: lastLoan } = await supabase
                .schema('core')
                .from('loan_contracts')
                .select('running_no')
                .eq('school_id', targetSchoolId)
                .eq('fiscal_year', resolvedFiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            resolvedRunningNo = (lastLoan?.running_no || 0) + 1
            resolvedLoanNo = `บย ${resolvedRunningNo}/${resolvedFiscalYear}`
        } else {
            // ตรวจสอบว่าเลขที่สัญญานี้ถูกใช้ไปแล้วในโรงเรียนเดียวกันหรือไม่
            const { data: dupLoan } = await supabase
                .schema('core')
                .from('loan_contracts')
                .select('id')
                .eq('school_id', targetSchoolId)
                .eq('loan_no', resolvedLoanNo)
                .limit(1)
                .maybeSingle()

            if (dupLoan) {
                const { data: lastLoan } = await supabase
                    .schema('core')
                    .from('loan_contracts')
                    .select('running_no')
                    .eq('school_id', targetSchoolId)
                    .eq('fiscal_year', resolvedFiscalYear)
                    .order('running_no', { ascending: false })
                    .limit(1)
                    .maybeSingle()

                resolvedRunningNo = (lastLoan?.running_no || 0) + 1
                resolvedLoanNo = `บย ${resolvedRunningNo}/${resolvedFiscalYear}`
            }
        }

        const { data, error } = await supabase
            .schema('core')
            .from('loan_contracts')
            .insert({
                school_id: targetSchoolId,
                loan_type: 'PROJECT',
                activity_id: payload.activity_id || null,
                fiscal_year: resolvedFiscalYear,
                running_no: resolvedRunningNo,
                loan_no: resolvedLoanNo,
                loan_date: payload.loan_date,
                due_date: payload.due_date || null,
                borrower_emp_code: payload.borrower_emp_code || null,
                borrower_name: cleanBorrower,
                borrower_position: String(payload.borrower_position || '').trim(),
                fund_type: String(payload.fund_type || 'เงินอุดหนุนรายหัว').trim(),
                loan_amount: loanAmount,
                purpose: String(payload.purpose || '').trim(),
                status: 'DRAFT'
            })
            .select('id, loan_no')
            .single()

        if (error) throw error

        revalidateLoanPaths()
        return { success: true, id: data.id, loan_no: data.loan_no }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}