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

function calcReportTotal(report: any): number {
    if (!report) return 0
    const cash = round2(report.cash_closing)
    const bank = (report.bank_balances || []).reduce((s: number, b: any) => round2(s + round2(b.closing)), 0)
    const loan = (report.outstanding_loans || []).reduce((s: number, l: any) => round2(s + round2(l.amount)), 0)
    return round2(cash + bank + loan)
}

function classifyFundCategory(fundType?: string | null): 'budget' | 'stateRevenue' | 'nonBudget' {
    const name = (fundType || '').trim()
    if (name === 'เงินรายได้แผ่นดิน') return 'stateRevenue'
    if (name === 'เงินงบประมาณ' || (name.includes('งบประมาณ') && !name.includes('นอกงบประมาณ'))) return 'budget'
    return 'nonBudget'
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
// 1. ดึงข้อมูลสมุดเงินสดประจำเดือน
// ============================================================================

export async function getCashbookData(yearMonth: string, onlyClosedReports = true) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const ymMatch = String(yearMonth || '').trim().match(/^(\d{4})-(\d{1,2})$/)
        if (!ymMatch) {
            return { success: false, error: 'รูปแบบปี-เดือนไม่ถูกต้อง (ต้องเป็น YYYY-MM)' }
        }

        const year = Number(ymMatch[1])
        const month = Number(ymMatch[2])
        if (month < 1 || month > 12) {
            return { success: false, error: 'เดือนที่เลือกไม่ถูกต้อง' }
        }

        const startDate = `${year}-${String(month).padStart(2, '0')}-01`
        const lastDay = new Date(year, month, 0).getDate()
        const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

        const [settingsRes, prevReportRes, midMonthOpeningRes, monthReportsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area, address')
                .eq('school_id', school.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .lt('report_date', startDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('*')
                .eq('school_id', school.id)
                .eq('is_opening_balance', true)
                .gte('report_date', startDate)
                .lte('report_date', endDate)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('id, report_date, is_verified, is_opening_balance')
                .eq('school_id', school.id)
                .gte('report_date', startDate)
                .lte('report_date', endDate)
                .order('report_date', { ascending: true })
        ])

        if (prevReportRes.error) throw prevReportRes.error
        if (midMonthOpeningRes.error) throw midMonthOpeningRes.error
        if (monthReportsRes.error) throw monthReportsRes.error

        const isMidMonthOpening = !prevReportRes.data && Boolean(midMonthOpeningRes.data)
        const prev = prevReportRes.data || midMonthOpeningRes.data || null

        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', school.id)
            .or('affects_cashbook.eq.true,affects_cashbook.is.null')
            .lte('trans_date', endDate)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (isMidMonthOpening && prev?.report_date) {
            // กรณีเริ่มใช้งานระบบกลางเดือน: นับเฉพาะรายการหลังวันที่ตั้งยอดยกมาเริ่มต้น
            txQuery = txQuery.gt('trans_date', prev.report_date)
        } else {
            txQuery = txQuery.gte('trans_date', startDate)
        }

        if (onlyClosedReports) {
            txQuery = txQuery.not('daily_report_id', 'is', null)
        }

        const { data: transactions, error: txErr } = await txQuery
        if (txErr) throw txErr

        // คำนวณยอดยกมาแยกลง 3 ช่อง (เงินงบประมาณ / เงินรายได้แผ่นดิน / เงินนอกงบประมาณ)
        const openingTotal = calcReportTotal(prev)
        let openBudget = 0
        let openStateRevenue = 0
        let openNonBudget = 0

        if (prev?.fund_balances?.length) {
            prev.fund_balances.forEach((f: any) => {
                const amt = round2(f.balance)
                const cat = classifyFundCategory(f.fund_type)
                if (cat === 'budget') openBudget = round2(openBudget + amt)
                else if (cat === 'stateRevenue') openStateRevenue = round2(openStateRevenue + amt)
                else openNonBudget = round2(openNonBudget + amt)
            })
            // ปรับสมดุลส่วนต่างเข้าเงินนอกงบประมาณหากยอดย่อยรวมไม่ตรงยอดทรัพย์สินสุทธิ
            const diff = round2(openingTotal - round2(openBudget + openStateRevenue + openNonBudget))
            if (diff !== 0) openNonBudget = round2(openNonBudget + diff)
        } else {
            openNonBudget = openingTotal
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
                yearMonth,
                startDate,
                endDate,
                openingBalance: openingTotal,
                openingBreakdown: {
                    total: openingTotal,
                    budget: round2(openBudget),
                    stateRevenue: round2(openStateRevenue),
                    nonBudget: round2(openNonBudget)
                },
                openingDate: prev?.report_date || null,
                transactions: transactions || [],
                monthReports: monthReportsRes.data || []
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. ยืนยัน / ปลดล็อกรายงานเงินคงเหลือประจำวันจากหน้าสมุดเงินสด
// ============================================================================

export async function verifyDailyReportFromCashbook(reportId: string, isVerified: boolean) {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { error } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .update({
                is_verified: isVerified,
                verified_at: isVerified ? new Date().toISOString() : null
            })
            .eq('id', reportId)
            .eq('school_id', school.id)

        if (error) throw error

        revalidatePath('/smartschool/finance/cashbook')
        revalidatePath('/smartschool/finance/daily-report')
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}