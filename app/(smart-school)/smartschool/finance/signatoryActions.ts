'use server'

import { createClient } from '@/utils/supabase/server'

export interface DirectorCandidate {
    id: string
    empCode: string
    fullName: string
    position: string
    roleName: string
    isDirector: boolean
    isDeputy: boolean
}

export interface SchoolSignatoryContext {
    defaultDirectorName: string
    defaultFinanceOfficerName: string
    defaultBudgetHeadName: string
    defaultDeputyBudgetName: string
    candidates: DirectorCandidate[]
}

function formatEmployeeName(e: any): string {
    if (e?.full_name?.trim()) return String(e.full_name).trim()
    return `${e?.prefix || ''}${e?.first_name || ''} ${e?.last_name || ''}`.replace(/\s+/g, ' ').trim()
}

function extractRoleText(e: any): string {
    return `${e?.role_name || ''} ${e?.position_title || ''} ${e?.position || ''} ${e?.position_name || ''} ${e?.academic_standing || ''}`
        .replace(/\s+/g, ' ')
        .trim()
}

export async function getSchoolSignatoryContext(schoolId: string): Promise<SchoolSignatoryContext> {
    const supabase = await createClient()

    const [schoolRes, settingsRes, empRes] = await Promise.all([
        supabase
            .schema('core')
            .from('schools')
            .select('id, name, finance_signatories')
            .eq('id', schoolId)
            .maybeSingle(),
        supabase
            .schema('core')
            .from('school_settings')
            .select('*')
            .limit(1)
            .maybeSingle(),
        supabase
            .schema('core')
            .from('employees')
            .select('*')
            .eq('school_id', schoolId)
            .order('first_name', { ascending: true })
    ])

    const school = schoolRes.data
    const settings = settingsRes.data
    const rawEmployees = empRes.data || []

    const findEmpByKeywords = (keywords: string[]) =>
        rawEmployees.find((e: any) => {
            const text = extractRoleText(e)
            return keywords.some(k => text.includes(k))
        })

    const candidates: DirectorCandidate[] = rawEmployees
        .map((e: any, idx: number) => {
            const fullName = formatEmployeeName(e)
            const roleName = String(e?.role_name || '').trim()
            const posTitle = String(e?.position_title || e?.position || e?.academic_standing || '').trim()
            const combined = `${roleName} ${posTitle}`.trim()

            const isDeputy = combined.includes('รองผู้อำนวยการ') || combined.includes('ผู้ช่วยผู้อำนวยการ')
            const isDirector =
                !isDeputy &&
                (roleName === 'ผู้อำนวยการโรงเรียน' ||
                    posTitle === 'ผู้อำนวยการ' ||
                    combined.includes('ผู้อำนวยการสถานศึกษา') ||
                    combined.includes('ผู้อำนวยการโรงเรียน') ||
                    combined.includes('ผู้อำนวยการ'))

            return {
                id: String(e.id || e.emp_code || idx),
                empCode: String(e.emp_code || ''),
                fullName,
                position: roleName || posTitle,
                roleName,
                isDirector,
                isDeputy
            }
        })
        .filter((c: DirectorCandidate) => Boolean(c.fullName))
        .sort((a: DirectorCandidate, b: DirectorCandidate) => {
            if (a.isDirector !== b.isDirector) return a.isDirector ? -1 : 1
            if (a.isDeputy !== b.isDeputy) return a.isDeputy ? -1 : 1
            return a.fullName.localeCompare(b.fullName, 'th')
        })

    const autoDirectorFromEmp = candidates.find(c => c.isDirector)?.fullName || ''
    const autoFinanceEmp = findEmpByKeywords(['เจ้าหน้าที่การเงิน', 'งานการเงิน', 'การเงิน'])
    const autoBudgetHeadEmp = findEmpByKeywords(['หัวหน้ากลุ่มบริหารงบประมาณ', 'หัวหน้าฝ่ายบริหารงบประมาณ'])
    const autoDeputyBudgetEmp =
        findEmpByKeywords(['รองผู้อำนวยการกลุ่มบริหารงบประมาณ', 'รองผู้อำนวยการฝ่ายบริหารงบประมาณ']) ||
        candidates.find(c => c.isDeputy)

    const defaultDirectorName =
        String(school?.finance_signatories?.director_name || '').trim() ||
        String(settings?.director_name || '').trim() ||
        autoDirectorFromEmp

    const defaultFinanceOfficerName =
        String(school?.finance_signatories?.finance_officer_name || '').trim() ||
        (autoFinanceEmp ? formatEmployeeName(autoFinanceEmp) : '')

    const defaultBudgetHeadName = autoBudgetHeadEmp ? formatEmployeeName(autoBudgetHeadEmp) : ''
    const defaultDeputyBudgetName = autoDeputyBudgetEmp
        ? ('fullName' in autoDeputyBudgetEmp ? autoDeputyBudgetEmp.fullName : formatEmployeeName(autoDeputyBudgetEmp))
        : ''

    return {
        defaultDirectorName,
        defaultFinanceOfficerName,
        defaultBudgetHeadName,
        defaultDeputyBudgetName,
        candidates
    }
}

export async function saveSchoolDirectorDefault(schoolId: string, directorName: string) {
    const supabase = await createClient()
    try {
        const { data: school, error: fetchErr } = await supabase
            .schema('core')
            .from('schools')
            .select('finance_signatories')
            .eq('id', schoolId)
            .single()

        if (fetchErr) throw fetchErr

        const prev = school?.finance_signatories || {}
        const nextSignatories = {
            finance_officer_name: prev.finance_officer_name || '',
            committee: Array.isArray(prev.committee)
                ? prev.committee
                : [
                      { name: '', role: 'กรรมการ' },
                      { name: '', role: 'กรรมการ' },
                      { name: '', role: 'กรรมการ' }
                  ],
            ...prev,
            director_name: directorName.trim()
        }

        const { error: updateErr } = await supabase
            .schema('core')
            .from('schools')
            .update({ finance_signatories: nextSignatories })
            .eq('id', schoolId)

        if (updateErr) throw updateErr
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}