'use server'

import { createClient } from '@/utils/supabase/server'

export interface BankAccountItem {
    id: string
    account_code: string
    alias_name: string
    bank_name: string | null
    fund_type: string | null
    opening_balance: number
}

export interface BankLedgerRow {
    id: string
    date: string
    doc_no: string
    description: string
    deposit_amt: number | null
    withdraw_amt: number | null
    balance: number
    related_person: string
    note: string
    fund_type: string
    trans_type: string
    is_opening?: boolean
}

const CASH_ONLY_TYPES = new Set([
    'รับเงินสด',
    'รับเงินภาษีหัก ณ ที่จ่าย',
    'จ่ายเงินสด',
    'จ่ายคืนเงินหลักประกันสัญญา',
    'เปลี่ยนสภาพจ่ายเงินยืม',
    'เปลี่ยนสภาพรับคืนเงินยืม',
    'รับคืนเงินยืม',
    '(จ่าย)ส่งใช้คืนเงินยืม'
])

const DEPOSIT_TYPES = new Set([
    'รับเงินโอน',
    'รับดอกเบี้ย',
    'รับดอกเบี้ยเงินฝาก',
    'รับดอกเบี้ยธนาคาร',
    'เปลี่ยนสภาพนำฝากธนาคาร',
    'เปลี่ยนสภาพนำเช็คฝากธนาคาร'
])

const WITHDRAW_TYPES = new Set([
    'จ่ายเงินโอน',
    'จ่ายเช็ค',
    'เปลี่ยนสภาพถอนจากธนาคาร',
    'จ่ายค่าธรรมเนียมธนาคาร',
    'หักค่าธรรมเนียมธนาคาร'
])

function classifyBankEffect(tx: any): 'DEPOSIT' | 'WITHDRAW' | null {
    const tType = String(tx.trans_type || '').trim()
    if (CASH_ONLY_TYPES.has(tType)) return null
    if (DEPOSIT_TYPES.has(tType)) return 'DEPOSIT'
    if (WITHDRAW_TYPES.has(tType)) return 'WITHDRAW'
    if (tx.trans_category === 'RECEIPT') return 'DEPOSIT'
    if (tx.trans_category === 'PAYMENT') return 'WITHDRAW'
    return null
}

// 1. ดึงข้อมูลโรงเรียน + สังกัด + รายการบัญชีเงินฝากธนาคารทั้งหมดที่เปิดใช้งาน
export async function getBankLedgerSetup() {
    const supabase = await createClient()
    try {
        const { data: schools } = await supabase
            .schema('core')
            .from('schools')
            .select('id, name')
            .limit(1)

        const school = schools?.[0] || null
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียน' }

        const [banksRes, settingsRes] = await Promise.all([
            supabase
                .schema('core')
                .from('bank_accounts')
                .select('id, account_code, alias_name, bank_name, fund_type, opening_balance')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('account_code', { ascending: true }),
            supabase
                .schema('core')
                .from('school_settings')
                .select('educational_service_area')
                .limit(1)
                .maybeSingle()
        ])

        if (banksRes.error) throw banksRes.error

        return {
            success: true,
            data: {
                school: {
                    ...school,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                bankAccounts: (banksRes.data || []).map((b: any) => ({
                    id: b.id,
                    account_code: b.account_code,
                    alias_name: b.alias_name,
                    bank_name: b.bank_name || '',
                    fund_type: b.fund_type || '',
                    opening_balance: Number(b.opening_balance || 0)
                })) as BankAccountItem[]
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// 2. ประมวลผลรายการเดินบัญชีทะเบียนคุมเงินฝากธนาคาร 1 บัญชี (รองรับทั้งปีงบฯ และกรองรายเดือน)
export async function getBankLedgerStatement(params: {
    bankAccountId: string
    fiscalYear: number
    monthFilter?: number | null // 1-12 หรือ null = ทั้งปีงบประมาณ
    onlyClosedReports?: boolean
}) {
    const supabase = await createClient()
    try {
        const { data: bank, error: bankErr } = await supabase
            .schema('core')
            .from('bank_accounts')
            .select('*')
            .eq('id', params.bankAccountId)
            .single()

        if (bankErr || !bank) return { success: false, error: 'ไม่พบข้อมูลบัญชีเงินฝากธนาคาร' }

        const adEndYear = params.fiscalYear - 543
        const adStartYear = adEndYear - 1
        const fyStartDate = `${adStartYear}-10-01`
        const fyEndDate = `${adEndYear}-09-30`

        // ช่วงวันที่สำหรับกรองรายเดือน (ถ้าเลือกเดือน)
        let filterStart = fyStartDate
        let filterEnd = fyEndDate
        if (params.monthFilter && params.monthFilter >= 1 && params.monthFilter <= 12) {
            const targetAdYear = params.monthFilter >= 10 ? adStartYear : adEndYear
            const mm = String(params.monthFilter).padStart(2, '0')
            const lastDay = new Date(targetAdYear, params.monthFilter, 0).getDate()
            filterStart = `${targetAdYear}-${mm}-01`
            filterEnd = `${targetAdYear}-${mm}-${String(lastDay).padStart(2, '0')}`
        }

        const [schoolRes, settingsRes, prevYearRepRes, midYearOpenRes] = await Promise.all([
            supabase.schema('core').from('schools').select('id, name').eq('id', bank.school_id).single(),
            supabase.schema('core').from('school_settings').select('educational_service_area').limit(1).maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, bank_balances')
                .eq('school_id', bank.school_id)
                .lt('report_date', fyStartDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, bank_balances')
                .eq('school_id', bank.school_id)
                .eq('is_opening_balance', true)
                .gte('report_date', fyStartDate)
                .lte('report_date', fyEndDate)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle()
        ])

        const openingReport = prevYearRepRes.data || midYearOpenRes.data || null
        const isMidYearOpening = !prevYearRepRes.data && Boolean(midYearOpenRes.data)
        const baseOpeningDate = openingReport?.report_date || fyStartDate

        // ดึงยอดยกมาเริ่มต้นของบัญชีนี้
        let runningBalance = Number(bank.opening_balance || 0)
        if (openingReport?.bank_balances?.length) {
            const matched = openingReport.bank_balances.find((b: any) => b.account_code === bank.account_code)
            if (matched) runningBalance = Number(matched.closing || 0)
        }
        runningBalance = Number(runningBalance.toFixed(2))

        // ดึงรายการทางการเงินทั้งหมดที่ผูกกับบัญชีนี้จนถึงวันสิ้นสุดงวด
        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', bank.school_id)
            .eq('bank_account_id', bank.id)
            .lte('trans_date', filterEnd)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (isMidYearOpening) {
            txQuery = txQuery.gt('trans_date', baseOpeningDate)
        } else {
            txQuery = txQuery.gte('trans_date', fyStartDate)
        }

        if (params.onlyClosedReports) {
            txQuery = txQuery.not('daily_report_id', 'is', null)
        }

        const { data: allTxs, error: txErr } = await txQuery
        if (txErr) throw txErr

        // หากเลือกกรองรายเดือน ให้ทบยอดรายการก่อนต้นเดือนเข้าสู่ยอดยกมาก่อน
        const displayTxs: any[] = []
        ;(allTxs || []).forEach((tx: any) => {
            const effect = classifyBankEffect(tx)
            if (!effect) return
            const amt = Number(tx.amount || 0)

            if (params.monthFilter && tx.trans_date < filterStart) {
                runningBalance = Number((effect === 'DEPOSIT' ? runningBalance + amt : runningBalance - amt).toFixed(2))
            } else {
                displayTxs.push({ ...tx, _effect: effect })
            }
        })

        const openingBalance = runningBalance
        const displayOpeningDate = params.monthFilter && filterStart > baseOpeningDate ? filterStart : baseOpeningDate

        const rows: BankLedgerRow[] = [
            {
                id: 'OPENING',
                date: displayOpeningDate,
                doc_no: '',
                description: 'ยอดยกมา',
                deposit_amt: null,
                withdraw_amt: null,
                balance: openingBalance,
                related_person: '',
                note: '',
                fund_type: '',
                trans_type: '',
                is_opening: true
            }
        ]

        let totalDeposit = 0
        let totalWithdraw = 0
        let hasNegativeBalance = openingBalance < -0.005

        // สรุปความเคลื่อนไหวแยกตามประเภทเงินภายในบัญชีนี้
        const fundMoveMap = new Map<string, { fund_type: string; deposit: number; withdraw: number }>()

        displayTxs.forEach((tx: any) => {
            const amt = Number(tx.amount || 0)
            const isDeposit = tx._effect === 'DEPOSIT'

            if (isDeposit) {
                runningBalance = Number((runningBalance + amt).toFixed(2))
                totalDeposit = Number((totalDeposit + amt).toFixed(2))
            } else {
                runningBalance = Number((runningBalance - amt).toFixed(2))
                totalWithdraw = Number((totalWithdraw + amt).toFixed(2))
            }

            if (runningBalance < -0.005) hasNegativeBalance = true

            const ft = (tx.fund_type || 'ไม่ระบุ').trim()
            if (!fundMoveMap.has(ft)) fundMoveMap.set(ft, { fund_type: ft, deposit: 0, withdraw: 0 })
            const fm = fundMoveMap.get(ft)!
            if (isDeposit) fm.deposit = Number((fm.deposit + amt).toFixed(2))
            else fm.withdraw = Number((fm.withdraw + amt).toFixed(2))

            // ประกอบคำอธิบายในช่อง "รายการ"
            const descText = [tx.sub_item, tx.purpose]
                .filter(Boolean)
                .filter((v, idx, arr) => idx === 0 || !String(arr[0]).includes(String(v)))
                .join(' — ')

            // ช่อง "หมายเหตุ": แสดงประเภทเงิน + เลขเช็ค/อ้างอิง (ถ้ามี)
            const noteParts = [ft]
            if (tx.payment_ref) noteParts.push(tx.payment_ref)
            else if (tx.trans_type && !['รับเงินโอน', 'จ่ายเงินโอน'].includes(tx.trans_type)) {
                noteParts.push(tx.trans_type.replace(/^เปลี่ยนสภาพ/, ''))
            }

            rows.push({
                id: tx.id,
                date: tx.trans_date,
                doc_no: tx.doc_no || tx.payment_ref || '',
                description: descText || tx.trans_type || '-',
                deposit_amt: isDeposit ? amt : null,
                withdraw_amt: isDeposit ? null : amt,
                balance: runningBalance,
                related_person: tx.related_person || '',
                note: noteParts.join(' • '),
                fund_type: ft,
                trans_type: tx.trans_type || ''
            })
        })

        return {
            success: true,
            data: {
                school: {
                    ...schoolRes.data,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                bank: {
                    id: bank.id,
                    account_code: bank.account_code,
                    alias_name: bank.alias_name,
                    bank_name: bank.bank_name || '',
                    fund_type: bank.fund_type || ''
                },
                fiscalYear: params.fiscalYear,
                monthFilter: params.monthFilter || null,
                openingBalance,
                totalDeposit,
                totalWithdraw,
                closingBalance: runningBalance,
                hasNegativeBalance,
                fundSummary: Array.from(fundMoveMap.values()),
                rows
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}