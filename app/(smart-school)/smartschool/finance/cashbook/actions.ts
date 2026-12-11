'use server'

import { createClient } from '@/utils/supabase/server'

function calcReportTotal(report: any): number {
    if (!report) return 0
    const cash = Number(report.cash_closing || 0)
    const bank = (report.bank_balances || []).reduce((s: number, b: any) => s + Number(b.closing || 0), 0)
    const loan = (report.outstanding_loans || []).reduce((s: number, l: any) => s + Number(l.amount || 0), 0)
    return Number((cash + bank + loan).toFixed(2))
}

function classifyFundCategory(fundType?: string | null): 'budget' | 'stateRevenue' | 'nonBudget' {
    const name = (fundType || '').trim()
    if (name === 'เงินรายได้แผ่นดิน') return 'stateRevenue'
    if (name === 'เงินงบประมาณ' || (name.includes('งบประมาณ') && !name.includes('นอกงบประมาณ'))) return 'budget'
    return 'nonBudget'
}

export async function getCashbookData(yearMonth: string, onlyClosedReports = true) {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase.schema('core').from('schools').select('*').limit(1)
        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const [yStr, mStr] = yearMonth.split('-')
        const year = Number(yStr)
        const month = Number(mStr)
        const startDate = `${year}-${String(month).padStart(2, '0')}-01`
        const lastDay = new Date(year, month, 0).getDate()
        const endDate = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

        const [prevReportRes, monthReportsRes] = await Promise.all([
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
                .select('id, report_date, is_verified, is_opening_balance')
                .eq('school_id', school.id)
                .gte('report_date', startDate)
                .lte('report_date', endDate)
                .order('report_date', { ascending: true })
        ])

        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', school.id)
            .eq('affects_cashbook', true)
            .gte('trans_date', startDate)
            .lte('trans_date', endDate)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (onlyClosedReports) {
            txQuery = txQuery.not('daily_report_id', 'is', null)
        }

        const { data: transactions, error: txErr } = await txQuery
        if (txErr) throw txErr

        // คำนวณยอดยกมาแยกลง 3 ช่อง (เงินงบประมาณ / เงินรายได้แผ่นดิน / เงินนอกงบประมาณ)
        const prev = prevReportRes.data
        const openingTotal = calcReportTotal(prev)
        let openBudget = 0
        let openStateRevenue = 0
        let openNonBudget = 0

        if (prev?.fund_balances?.length) {
            prev.fund_balances.forEach((f: any) => {
                const amt = Number(f.balance || 0)
                const cat = classifyFundCategory(f.fund_type)
                if (cat === 'budget') openBudget += amt
                else if (cat === 'stateRevenue') openStateRevenue += amt
                else openNonBudget += amt
            })
            // ปรับสมดุลส่วนต่างเข้าเงินนอกงบประมาณหากยอดย่อยรวมไม่ตรงยอดทรัพย์สินสุทธิ
            const diff = Number((openingTotal - (openBudget + openStateRevenue + openNonBudget)).toFixed(2))
            if (diff !== 0) openNonBudget = Number((openNonBudget + diff).toFixed(2))
        } else {
            openNonBudget = openingTotal
        }

        return {
            success: true,
            data: {
                school,
                yearMonth,
                startDate,
                endDate,
                openingBalance: openingTotal,
                openingBreakdown: {
                    total: openingTotal,
                    budget: Number(openBudget.toFixed(2)),
                    stateRevenue: Number(openStateRevenue.toFixed(2)),
                    nonBudget: Number(openNonBudget.toFixed(2))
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

export async function verifyDailyReportFromCashbook(reportId: string, isVerified: boolean) {
    const supabase = await createClient()
    try {
        const { error } = await supabase
            .schema('core')
            .from('daily_balance_reports')
            .update({
                is_verified: isVerified,
                verified_at: isVerified ? new Date().toISOString() : null
            })
            .eq('id', reportId)

        if (error) throw error
        return { success: true }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}