'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/utils/supabase/server'
import {
    computeGroupTotals,
    EducationScopeCode,
    GradeGroupCode,
    inferDefaultEducationScope,
    RevenueCategoryCode
} from './studentConfig'

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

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

function getCurrentThaiFiscalYear(): number {
    const now = new Date()
    return (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543
}

function sanitizeGradeCounts(raw?: Record<string, number> | null): Record<string, number> {
    const cleaned: Record<string, number> = {}
    if (!raw || typeof raw !== 'object') return cleaned
    for (const [k, v] of Object.entries(raw)) {
        const n = Math.floor(Number(v) || 0)
        cleaned[k] = n > 0 ? n : 0
    }
    return cleaned
}

function revalidatePlanningRevenuePaths() {
    revalidatePath('/smartschool/planning/revenue')
    revalidatePath('/smartschool/planning/students')
    revalidatePath('/smartschool/planning')
}

// ============================================================================
// 1. โหลดข้อมูลตั้งต้นหน้าประมาณการรายรับและจำนวนนักเรียนรายปีงบประมาณ
// ============================================================================

export async function getPlanningRevenueSetup(fiscalYearParam?: number) {
    const supabase = await createClient()
    const fiscalYear = Number(fiscalYearParam) || getCurrentThaiFiscalYear()

    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const [schoolRes, settingsRes, studentRes, fundTypesRes, estimatesRes, projectsRes] = await Promise.all([
            supabase.schema('core').from('schools').select('id, name').eq('id', schoolId).maybeSingle(),
            supabase.schema('core').from('school_settings').select('*').eq('school_id', schoolId).maybeSingle(),
            supabase
                .schema('core')
                .from('school_student_counts')
                .select('*')
                .eq('school_id', schoolId)
                .eq('fiscal_year', fiscalYear)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('id, fund_name, short_name, report_group, is_active')
                .eq('school_id', schoolId)
                .eq('is_active', true)
                .order('sort_order', { ascending: true }),
            supabase
                .schema('core')
                .from('annual_revenue_estimates')
                .select('*')
                .eq('school_id', schoolId)
                .eq('fiscal_year', fiscalYear)
                .order('sort_order', { ascending: true })
                .order('created_at', { ascending: true }),
            supabase
                .schema('core')
                .from('projects')
                .select('id, fiscal_year')
                .eq('school_id', schoolId)
                .eq('fiscal_year', fiscalYear)
        ])

        if (estimatesRes.error) throw estimatesRes.error
        if (projectsRes.error) throw projectsRes.error

        const school = schoolRes.data
        const settings = settingsRes.data
        const defaultScope = inferDefaultEducationScope(settings?.affiliation_type)
        const gradeCounts = sanitizeGradeCounts(studentRes.data?.grade_counts as Record<string, number>)
        const groupTotals = computeGroupTotals(gradeCounts)

        // คำนวณงบประมาณที่จัดสรรลงโครงการ/กิจกรรมในแผนปฏิบัติการของปีงบประมาณนี้แล้ว
        const projectIds = (projectsRes.data || []).map((p: any) => p.id)
        let allocatedToActivities = 0
        if (projectIds.length > 0) {
            const { data: acts, error: actErr } = await supabase
                .schema('core')
                .from('activities')
                .select('budget_allocated')
                .eq('school_id', schoolId)
                .in('project_id', projectIds)

            if (actErr) throw actErr

            allocatedToActivities = round2(
                (acts || []).reduce((sum: number, a: any) => sum + (Number(a.budget_allocated) || 0), 0)
            )
        }

        return {
            success: true,
            data: {
                fiscalYear,
                school: {
                    id: schoolId,
                    name: settings?.school_name || school?.name || 'สถานศึกษา',
                    affiliation_type: settings?.affiliation_type || 'OBEC'
                },
                studentConfig: {
                    id: studentRes.data?.id || null,
                    education_scope: (studentRes.data?.education_scope as EducationScopeCode) || defaultScope,
                    grade_counts: gradeCounts,
                    group_totals: groupTotals,
                    note: studentRes.data?.note || ''
                },
                fundTypes: fundTypesRes.data || [],
                estimates: estimatesRes.data || [],
                allocatedToActivities
            }
        }
    } catch (error: any) {
        console.error('getPlanningRevenueSetup Error:', error)
        return { success: false, error: error.message || 'โหลดข้อมูลประมาณการรายรับไม่สำเร็จ' }
    }
}

// ============================================================================
// 2. บันทึกจำนวนนักเรียนรายชั้น + คำนวณรายการรายหัวใหม่ (ถ้าเลือก)
// ============================================================================

export async function saveSchoolStudentCounts(payload: {
    fiscal_year: number
    education_scope: EducationScopeCode
    grade_counts: Record<string, number>
    note?: string
    recalculateEstimates?: boolean
}) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const cleanGrades = sanitizeGradeCounts(payload.grade_counts)
        const groupTotals = computeGroupTotals(cleanGrades)

        const { error } = await supabase
            .schema('core')
            .from('school_student_counts')
            .upsert(
                {
                    school_id: schoolId,
                    fiscal_year: Number(payload.fiscal_year),
                    education_scope: payload.education_scope,
                    grade_counts: cleanGrades,
                    group_totals: groupTotals,
                    note: payload.note?.trim() || null,
                    updated_at: new Date().toISOString()
                },
                { onConflict: 'school_id, fiscal_year' }
            )

        if (error) throw error

        // อัปเดตยอดประมาณการรายรับทุกรายการที่ผูกสูตรคำนวณรายหัว (PER_HEAD) ตามจำนวนนักเรียนใหม่
        if (payload.recalculateEstimates) {
            const { data: rows, error: rowsErr } = await supabase
                .schema('core')
                .from('annual_revenue_estimates')
                .select('*')
                .eq('school_id', schoolId)
                .eq('fiscal_year', Number(payload.fiscal_year))
                .eq('calc_mode', 'PER_HEAD')

            if (rowsErr) throw rowsErr

            for (const r of rows || []) {
                if (r.student_count_override !== null && r.student_count_override !== undefined) continue
                const groupKey = (r.target_grade_group || 'ALL') as GradeGroupCode
                const studentCnt = Number(groupTotals[groupKey] ?? groupTotals.ALL) || 0
                const rate = Number(r.rate_per_unit) || 0
                const mult = Number(r.multiplier) || 1
                const newTotal = round2(studentCnt * rate * mult)

                await supabase
                    .schema('core')
                    .from('annual_revenue_estimates')
                    .update({
                        estimated_amount: newTotal,
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', r.id)
                    .eq('school_id', schoolId)
            }
        }

        revalidatePlanningRevenuePaths()
        return { success: true, groupTotals }
    } catch (error: any) {
        return { success: false, error: error.message || 'บันทึกจำนวนนักเรียนไม่สำเร็จ' }
    }
}

// ============================================================================
// 3. เพิ่ม / แก้ไข / ลบ รายการประมาณการรายรับประจำปี
// ============================================================================

export async function createRevenueEstimateItem(payload: {
    fiscal_year: number
    fund_type_id?: string | null
    revenue_category: RevenueCategoryCode
    item_name: string
    short_name?: string
    calc_mode: 'PER_HEAD' | 'FIXED'
    target_grade_group: GradeGroupCode
    student_count_override?: number | null
    rate_per_unit: number
    multiplier: number
    estimated_amount: number
    sort_order?: number
    note?: string
}) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const cleanName = String(payload.item_name || '').trim()
        if (!cleanName) {
            return { success: false, error: 'กรุณาระบุชื่อรายการประมาณการรายรับ' }
        }

        const overrideCount =
            payload.student_count_override !== undefined && payload.student_count_override !== null
                ? Math.max(0, Math.floor(Number(payload.student_count_override) || 0))
                : null

        const { error } = await supabase
            .schema('core')
            .from('annual_revenue_estimates')
            .insert({
                school_id: schoolId,
                fiscal_year: Number(payload.fiscal_year),
                fund_type_id: payload.fund_type_id || null,
                revenue_category: payload.revenue_category,
                item_name: cleanName,
                short_name: payload.short_name?.trim() || null,
                calc_mode: payload.calc_mode,
                target_grade_group: payload.target_grade_group,
                student_count_override: overrideCount,
                rate_per_unit: round2(payload.rate_per_unit),
                multiplier: Number(payload.multiplier) || 1,
                estimated_amount: round2(payload.estimated_amount),
                sort_order: Number(payload.sort_order) || 100,
                is_active: true,
                note: payload.note?.trim() || null
            })

        if (error) throw error
        revalidatePlanningRevenuePaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || 'เพิ่มรายการประมาณการรายรับไม่สำเร็จ' }
    }
}

export async function updateRevenueEstimateItem(
    id: string,
    payload: {
        fund_type_id?: string | null
        revenue_category: RevenueCategoryCode
        item_name: string
        short_name?: string | null
        calc_mode: 'PER_HEAD' | 'FIXED'
        target_grade_group: GradeGroupCode
        student_count_override?: number | null
        rate_per_unit: number
        multiplier: number
        estimated_amount: number
        sort_order: number
        is_active: boolean
        note?: string | null
    }
) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const cleanName = String(payload.item_name || '').trim()
        if (!cleanName) {
            return { success: false, error: 'กรุณาระบุชื่อรายการประมาณการรายรับ' }
        }

        const overrideCount =
            payload.student_count_override !== undefined && payload.student_count_override !== null
                ? Math.max(0, Math.floor(Number(payload.student_count_override) || 0))
                : null

        const { error } = await supabase
            .schema('core')
            .from('annual_revenue_estimates')
            .update({
                fund_type_id: payload.fund_type_id || null,
                revenue_category: payload.revenue_category,
                item_name: cleanName,
                short_name: payload.short_name?.trim() || null,
                calc_mode: payload.calc_mode,
                target_grade_group: payload.target_grade_group,
                student_count_override: overrideCount,
                rate_per_unit: round2(payload.rate_per_unit),
                multiplier: Number(payload.multiplier) || 1,
                estimated_amount: round2(payload.estimated_amount),
                sort_order: Number(payload.sort_order) || 100,
                is_active: Boolean(payload.is_active),
                note: payload.note?.trim() || null,
                updated_at: new Date().toISOString()
            })
            .eq('id', id)
            .eq('school_id', schoolId)

        if (error) throw error
        revalidatePlanningRevenuePaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || 'แก้ไขรายการไม่สำเร็จ' }
    }
}

export async function deleteRevenueEstimateItem(id: string) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }

        const { error } = await supabase
            .schema('core')
            .from('annual_revenue_estimates')
            .delete()
            .eq('id', id)
            .eq('school_id', schoolId)

        if (error) throw error
        revalidatePlanningRevenuePaths()
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message || 'ลบรายการไม่สำเร็จ' }
    }
}

// ============================================================================
// 4. นำเข้าชุดรายการประมาณการรายรับมาตรฐาน (ป้องกันรายการซ้ำ)
// ============================================================================

export async function importRevenueEstimateItems(
    fiscalYear: number,
    items: {
        fund_type_id?: string | null
        revenue_category: RevenueCategoryCode
        item_name: string
        short_name?: string
        calc_mode: 'PER_HEAD' | 'FIXED'
        target_grade_group: GradeGroupCode
        rate_per_unit: number
        multiplier: number
        estimated_amount: number
        sort_order: number
        note?: string
    }[]
) {
    const supabase = await createClient()
    try {
        const schoolId = await resolveCurrentSchoolId(supabase)
        if (!schoolId) return { success: false, error: 'ไม่พบข้อมูลสถานศึกษา' }
        if (!items || items.length === 0) return { success: true, insertedCount: 0 }

        const fy = Number(fiscalYear)

        // ดึงรายการที่มีอยู่แล้วในปีงบประมาณนี้เพื่อป้องกันการนำเข้าซ้ำ
        const { data: existingRows, error: exErr } = await supabase
            .schema('core')
            .from('annual_revenue_estimates')
            .select('item_name, revenue_category')
            .eq('school_id', schoolId)
            .eq('fiscal_year', fy)

        if (exErr) throw exErr

        const existingKeys = new Set(
            (existingRows || []).map(
                (r: any) => `${String(r.revenue_category || '').trim()}__${String(r.item_name || '').trim().toLowerCase()}`
            )
        )

        const rowsToInsert: any[] = []
        for (const it of items) {
            const cleanName = String(it.item_name || '').trim()
            if (!cleanName) continue

            const dedupKey = `${String(it.revenue_category || '').trim()}__${cleanName.toLowerCase()}`
            if (existingKeys.has(dedupKey)) continue
            existingKeys.add(dedupKey)

            rowsToInsert.push({
                school_id: schoolId,
                fiscal_year: fy,
                fund_type_id: it.fund_type_id || null,
                revenue_category: it.revenue_category,
                item_name: cleanName,
                short_name: it.short_name?.trim() || null,
                calc_mode: it.calc_mode,
                target_grade_group: it.target_grade_group,
                rate_per_unit: round2(it.rate_per_unit),
                multiplier: Number(it.multiplier) || 1,
                estimated_amount: round2(it.estimated_amount),
                sort_order: Number(it.sort_order) || 100,
                is_active: true,
                note: it.note?.trim() || null
            })
        }

        if (rowsToInsert.length === 0) {
            return { success: true, insertedCount: 0 }
        }

        const { error } = await supabase.schema('core').from('annual_revenue_estimates').insert(rowsToInsert)
        if (error) throw error

        revalidatePlanningRevenuePaths()
        return { success: true, insertedCount: rowsToInsert.length }
    } catch (error: any) {
        return { success: false, error: error.message || 'นำเข้ารายการไม่สำเร็จ' }
    }
}