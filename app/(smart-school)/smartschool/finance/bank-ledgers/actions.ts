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
    '(จ่าย)ส่งใช้คืนเงินยืม',
    'เปลี่ยนสภาพนำฝากส่วนราชการผู้เบิก'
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
    'จ่ายจากบัญชีธนาคาร',
    'จ่ายเช็ค',
    'เปลี่ยนสภาพถอนจากธนาคาร',
    'จ่ายค่าธรรมเนียมธนาคาร',
    'หักค่าธรรมเนียมธนาคาร'
])

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

/** หาโรงเรียนของผู้ใช้ที่ล็อกอินอยู่จริง (Multi-Tenant Safe) */
async function resolveCurrentSchool(supabase: any): Promise<{ id: string; name: string } | null> {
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
            .select('id, name')
            .eq('owner_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

        return ownedSchool?.id ? { id: ownedSchool.id, name: ownedSchool.name } : null
    }

    const { data: school } = await supabase
        .schema('core')
        .from('schools')
        .select('id, name')
        .eq('id', schoolId)
        .maybeSingle()

    return school?.id ? { id: school.id, name: school.name } : null
}

function classifyBankEffect(tx: any): 'DEPOSIT' | 'WITHDRAW' | null {
    const tType = String(tx.trans_type || '').trim()
    const tCat = String(tx.trans_category || '').trim()

    if (CASH_ONLY_TYPES.has(tType)) return null
    if (DEPOSIT_TYPES.has(tType)) return 'DEPOSIT'
    if (WITHDRAW_TYPES.has(tType)) return 'WITHDRAW'
    if (tCat === 'RECEIPT' || tCat === 'INCOME') return 'DEPOSIT'
    if (tCat === 'PAYMENT' || tCat === 'EXPENSE') return 'WITHDRAW'
    return null
}

// 1. ดึงข้อมูลโรงเรียน + สังกัด + รายการบัญชีเงินฝากธนาคารทั้งหมดที่เปิดใช้งาน
export async function getBankLedgerSetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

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
                .select('school_name, educational_service_area')
                .eq('school_id', school.id)
                .maybeSingle()
        ])

        if (banksRes.error) throw banksRes.error

        return {
            success: true,
            data: {
                school: {
                    id: school.id,
                    name: settingsRes.data?.school_name || school.name,
                    educational_service_area: settingsRes.data?.educational_service_area || ''
                },
                bankAccounts: (banksRes.data || []).map((b: any) => ({
                    id: b.id,
                    account_code: b.account_code,
                    alias_name: b.alias_name,
                    bank_name: b.bank_name || '',
                    fund_type: b.fund_type || '',
                    opening_balance: round2(b.opening_balance)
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
        const currentSchool = await resolveCurrentSchool(supabase)
        if (!currentSchool) return { success: false, error: 'ไม่พบสิทธิ์เข้าถึงข้อมูลโรงเรียน' }

        const { data: bank, error: bankErr } = await supabase
            .schema('core')
            .from('bank_accounts')
            .select('*')
            .eq('id', params.bankAccountId)
            .eq('school_id', currentSchool.id)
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
            supabase.schema('core').from('schools').select('id, name').eq('id', currentSchool.id).single(),
            supabase
                .schema('core')
                .from('school_settings')
                .select('school_name, educational_service_area')
                .eq('school_id', currentSchool.id)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, bank_balances')
                .eq('school_id', currentSchool.id)
                .lt('report_date', fyStartDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, bank_balances')
                .eq('school_id', currentSchool.id)
                .eq('is_opening_balance', true)
                .gte('report_date', fyStartDate)
                .lte('report_date', fyEndDate)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle()
        ])

        if (prevYearRepRes.error) throw prevYearRepRes.error
        if (midYearOpenRes.error) throw midYearOpenRes.error

        const openingReport = prevYearRepRes.data || midYearOpenRes.data || null
        const isMidYearOpening = !prevYearRepRes.data && Boolean(midYearOpenRes.data)
        const baseOpeningDate = openingReport?.report_date || fyStartDate
        const effectiveOpeningDate = isMidYearOpening ? baseOpeningDate : fyStartDate

        // ดึงยอดยกมาเริ่มต้นของบัญชีนี้
        let runningBalance = round2(bank.opening_balance)
        if (openingReport?.bank_balances?.length) {
            const matched = openingReport.bank_balances.find((b: any) => b.account_code === bank.account_code)
            if (matched) runningBalance = round2(matched.closing)
        }

        // ดึงรายการทางการเงินทั้งหมดที่ผูกกับบัญชีนี้จนถึงวันสิ้นสุดงวด
        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', currentSchool.id)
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
            const amt = round2(tx.amount)

            if (params.monthFilter && tx.trans_date < filterStart) {
                runningBalance = round2(effect === 'DEPOSIT' ? runningBalance + amt : runningBalance - amt)
            } else {
                displayTxs.push({ ...tx, _effect: effect })
            }
        })

        const openingBalance = runningBalance
        const displayOpeningDate =
            params.monthFilter && filterStart > effectiveOpeningDate ? filterStart : effectiveOpeningDate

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
            const amt = round2(tx.amount)
            const isDeposit = tx._effect === 'DEPOSIT'

            if (isDeposit) {
                runningBalance = round2(runningBalance + amt)
                totalDeposit = round2(totalDeposit + amt)
            } else {
                runningBalance = round2(runningBalance - amt)
                totalWithdraw = round2(totalWithdraw + amt)
            }

            if (runningBalance < -0.005) hasNegativeBalance = true

            const ft = String(tx.fund_type || 'ไม่ระบุ').trim()
            if (!fundMoveMap.has(ft)) fundMoveMap.set(ft, { fund_type: ft, deposit: 0, withdraw: 0 })
            const fm = fundMoveMap.get(ft)!
            if (isDeposit) fm.deposit = round2(fm.deposit + amt)
            else fm.withdraw = round2(fm.withdraw + amt)

            // ประกอบคำอธิบายในช่อง "รายการ"
            const descText = [tx.sub_item, tx.purpose]
                .filter(Boolean)
                .filter((v, idx, arr) => idx === 0 || !String(arr[0]).includes(String(v)))
                .join(' — ')

            // ช่อง "หมายเหตุ": แสดงประเภทเงิน + เลขเช็ค/อ้างอิง (ถ้ามี)
            const noteParts = [ft]
            if (tx.payment_ref) {
                noteParts.push(tx.payment_ref)
            } else if (
                tx.trans_type &&
                !['รับเงินโอน', 'จ่ายเงินโอน', 'จ่ายจากบัญชีธนาคาร'].includes(tx.trans_type)
            ) {
                noteParts.push(String(tx.trans_type).replace(/^เปลี่ยนสภาพ/, ''))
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
                    id: currentSchool.id,
                    name: settingsRes.data?.school_name || schoolRes.data?.name || currentSchool.name,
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