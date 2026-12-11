'use server'

import { createClient } from '@/utils/supabase/server'

function getThaiFiscalYear(dateStr?: string | null): number {
    const d = dateStr ? new Date(dateStr) : new Date()
    return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
}

export async function getTravelSetupData(travelId?: string | null) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('*').limit(1)
        const school = schools?.[0] || null
        if (!school) throw new Error('ไม่พบข้อมูลโรงเรียน')

        const [activitiesRes, employeesRes, settingsRes, vehiclesRes, deptsRes] = await Promise.all([
            supabase.schema('core').from('activities').select('*').eq('school_id', school.id).order('activity_code', { ascending: true }),
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id).order('first_name', { ascending: true }),
            supabase.schema('core').from('school_settings').select('educational_service_area').eq('school_id', school.id).maybeSingle(),
            supabase.schema('core').from('school_vehicles').select('*').eq('school_id', school.id).eq('is_active', true).order('vehicle_name', { ascending: true }),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id)
        ])

        const activities = activitiesRes.data || []

        // ดึงค่า unique จาก fund_type ตาราง activities ยกเว้น "เงินปัจจัยพื้นฐาน"
        const fundTypes = Array.from(
            new Set(
                activities
                    .map((a: any) => (a.fund_type || '').trim())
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
            const { data: tData } = await supabase.schema('core').from('travel_requests').select('*').eq('id', travelId).maybeSingle()
            existingTravel = tData
            if (tData) {
                const { data: lData } = await supabase.schema('core').from('loan_contracts').select('*').eq('ref_travel_request_id', tData.id).maybeSingle()
                existingLoan = lData
            }
        }

        return {
            success: true,
            data: {
                school,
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
        const tRecord = {
            school_id: payload.schoolId,
            ...payload.travel,
            updated_at: new Date().toISOString()
        }

        let travelId = payload.id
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
            if (error) throw error
        }

        if (payload.loan?.enabled && travelId) {
            const { data: existLoan } = await supabase
                .schema('core')
                .from('loan_contracts')
                .select('id')
                .eq('ref_travel_request_id', travelId)
                .maybeSingle()

            const loanRecord = {
                school_id: payload.schoolId,
                fiscal_year: payload.loan.autoLoanInfo?.fiscal_year || getThaiFiscalYear(payload.loan.loan_date),
                running_no: payload.loan.autoLoanInfo?.running_no || 1,
                loan_no: payload.loan.loan_no,
                loan_date: payload.loan.loan_date,
                due_date: payload.loan.due_date || null,
                borrower_emp_code: payload.loan.borrower_emp_code || null,
                borrower_name: payload.loan.borrower_name,
                borrower_position: payload.loan.borrower_position || '',
                fund_type: payload.travel.fund_type || 'เงินอุดหนุนรายหัว',
                loan_amount: Number(payload.loan.loan_amount) || 0,
                purpose: `ค่าใช้จ่ายในการเดินทางไปราชการ ${payload.travel.training_title || ''}`,
                ref_travel_request_id: travelId
            }

            if (!existLoan) {
                const { error: lErr } = await supabase.schema('core').from('loan_contracts').insert(loanRecord)
                if (lErr) throw lErr
            } else {
                const { error: lErr } = await supabase
                    .schema('core')
                    .from('loan_contracts')
                    .update({
                        loan_date: loanRecord.loan_date,
                        due_date: loanRecord.due_date,
                        borrower_emp_code: loanRecord.borrower_emp_code,
                        borrower_name: loanRecord.borrower_name,
                        borrower_position: loanRecord.borrower_position,
                        fund_type: loanRecord.fund_type,
                        loan_amount: loanRecord.loan_amount,
                        purpose: loanRecord.purpose
                    })
                    .eq('id', existLoan.id)
                if (lErr) throw lErr
            }
        }
// บันทึกเลขที่บันทึกข้อความลง core.department_doc_logs (กรณีสร้างใหม่และมีงานย่อยต้นเรื่อง)
        if (!payload.id && payload.travel.origin_subdepartment_id && payload.travel.doc_no) {
            const nextRes = await getNextDepartmentDocNo(
                payload.schoolId,
                payload.travel.origin_subdepartment_id,
                payload.travel.doc_date
            )
            if (nextRes.success && nextRes.data) {
                await supabase.schema('core').from('department_doc_logs').insert({
                    school_id: payload.schoolId,
                    department_id: nextRes.data.department_id,
                    fiscal_year: nextRes.data.fiscal_year,
                    doc_prefix: nextRes.data.doc_prefix,
                    running_no: nextRes.data.running_no,
                    full_doc_no: payload.travel.doc_no,
                    doc_date: payload.travel.doc_date,
                    subject: `ขออนุมัติไปราชการ ${payload.travel.training_title || ''}`.trim()
                })
            }
        }
        return { success: true, id: travelId }
    } catch (error: any) {
        console.error('saveTravelAndLoan Error:', error)
        return { success: false, error: error.message }
    }
}
export async function getNextDepartmentDocNo(schoolId: string, subdepartmentId: string, docDate?: string) {
    const supabase = await createClient()
    try {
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
        const prefix = (dept.doc_prefix || dept.department_id || 'ศธ').trim()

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
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}
export async function getTravelList() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('id').limit(1)
        const schoolId = schools?.[0]?.id || null
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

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

export async function updateTravelStatus(id: string, status: string) {
    const supabase = await createClient()
    try {
        const { error } = await supabase
            .schema('core')
            .from('travel_requests')
            .update({ status })
            .eq('id', id)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

export async function deleteTravelRequest(id: string) {
    const supabase = await createClient()
    try {
        await supabase
            .schema('core')
            .from('loan_contracts')
            .delete()
            .eq('ref_travel_request_id', id)

        const { error } = await supabase
            .schema('core')
            .from('travel_requests')
            .delete()
            .eq('id', id)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}
export async function getSettlementSetup(travelId: string) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('*').limit(1)
        const school = schools?.[0] || null
        if (!school) throw new Error('ไม่พบข้อมูลโรงเรียน')

        const [travelRes, loanRes, settleRes, empRes, settingsRes, deptsRes] = await Promise.all([
            supabase.schema('core').from('travel_requests').select('*').eq('id', travelId).maybeSingle(),
            supabase.schema('core').from('loan_contracts').select('*').eq('ref_travel_request_id', travelId).maybeSingle(),
            supabase.schema('core').from('travel_settlements').select('*').eq('travel_request_id', travelId).maybeSingle(),
            supabase.schema('core').from('employees').select('*').eq('school_id', school.id),
            supabase.schema('core').from('school_settings').select('educational_service_area').eq('school_id', school.id).maybeSingle(),
            supabase.schema('core').from('departments').select('*').eq('school_id', school.id)
        ])

        if (travelRes.error) throw travelRes.error
        if (!travelRes.data) return { success: false, error: 'ไม่พบข้อมูลคำขอเดินทางไปราชการ' }

        return {
            success: true,
            data: {
                school,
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
        const record = {
            school_id: payload.schoolId,
            travel_request_id: payload.travelRequestId,
            loan_contract_id: payload.loanContractId || null,
            ...payload.settlement,
            updated_at: new Date().toISOString()
        }

        const { data, error } = await supabase
            .schema('core')
            .from('travel_settlements')
            .upsert(record, { onConflict: 'travel_request_id' })
            .select('id')
            .single()

        if (error) throw error

        // อัปเดตสถานะใน travel_requests เมื่อส่งใช้เสร็จสิ้น
        if (payload.settlement.status === 'COMPLETED') {
            await supabase
                .schema('core')
                .from('travel_requests')
                .update({ status: 'SETTLED' })
                .eq('id', payload.travelRequestId)
        }

        return { success: true, id: data.id }
    } catch (error: any) {
        console.error('saveSettlement Error:', error)
        return { success: false, error: error.message }
    }
}