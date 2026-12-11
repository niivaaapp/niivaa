'use server'

import { createClient } from '@/utils/supabase/server'

export async function getLoanRegistry() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id, name').limit(1)
        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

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
            const settlement = settleByLoan.get(l.id) || (l.ref_travel_request_id ? settleByTravel.get(l.ref_travel_request_id) : null) || null
            const travel = l.ref_travel_request_id ? travelMap.get(l.ref_travel_request_id) || null : null
            return { ...l, settlement, travel }
        })

        return { success: true, data: { school, items } }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function updateLoanStatus(loanId: string, status: string) {
    const supabase = await createClient()
    try {
        const { error } = await supabase
            .schema('core')
            .from('loan_contracts')
            .update({ status })
            .eq('id', loanId)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function getLoanPrintData(loanId: string) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('*').limit(1)
        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const { data: loan, error: loanErr } = await supabase
            .schema('core')
            .from('loan_contracts')
            .select('*')
            .eq('id', loanId)
            .maybeSingle()

        if (loanErr) throw loanErr
        if (!loan) return { success: false, error: 'ไม่พบข้อมูลสัญญาการยืมเงิน' }

        const [empRes, deptRes, travelRes, settleRes] = await Promise.all([
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id),
            loan.ref_travel_request_id
                ? supabase.schema('core').from('travel_requests').select('*').eq('id', loan.ref_travel_request_id).maybeSingle()
                : Promise.resolve({ data: null }),
            loan.ref_travel_request_id
                ? supabase.schema('core').from('travel_settlements').select('*').eq('travel_request_id', loan.ref_travel_request_id).maybeSingle()
                : supabase.schema('core').from('travel_settlements').select('*').eq('loan_contract_id', loan.id).maybeSingle()
        ])

        return {
            success: true,
            data: {
                school,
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
function getThaiFiscalYear(dateStr?: string | null): number {
    const d = dateStr ? new Date(dateStr) : new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

export async function getNewLoanSetup() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('*').limit(1)
        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const fiscalYear = getThaiFiscalYear()
        const [activitiesRes, employeesRes, lastLoanRes] = await Promise.all([
            supabase.schema('core').from('activities').select('*').eq('school_id', school.id).order('activity_code', { ascending: true }),
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id).order('first_name', { ascending: true }),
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
        const { data, error } = await supabase
            .schema('core')
            .from('loan_contracts')
            .insert({
                school_id: payload.schoolId,
                loan_type: 'PROJECT',
                activity_id: payload.activity_id || null,
                fiscal_year: payload.fiscal_year,
                running_no: payload.running_no,
                loan_no: payload.loan_no,
                loan_date: payload.loan_date,
                due_date: payload.due_date,
                borrower_emp_code: payload.borrower_emp_code || null,
                borrower_name: payload.borrower_name,
                borrower_position: payload.borrower_position || '',
                fund_type: payload.fund_type,
                loan_amount: Number(payload.loan_amount) || 0,
                purpose: payload.purpose,
                status: 'DRAFT'
            })
            .select('id')
            .single()

        if (error) throw error
        return { success: true, id: data.id }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}