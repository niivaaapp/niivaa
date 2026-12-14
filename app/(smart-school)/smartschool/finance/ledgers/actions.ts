'use server'

import { createClient } from '@/utils/supabase/server'
import { FUND_CATALOG } from '../fund-types/fundCatalog'

// ============================================================================
// Types & Constants
// ============================================================================

export interface LedgerBookMeta {
    ledger_key: string
    ledger_title: string
    report_group: string
    fund_names: string[]
    sort_order: number
}

export interface LedgerRow {
    id: string
    date: string
    doc_no: string
    description: string
    receipt_amt: number | null
    payment_amt: number | null
    cash_bal: number
    transfer_text: string
    bank_bal: number
    loan_bal: number
    total_bal: number
    note: string
    is_opening?: boolean
    trans_type?: string
    fund_type?: string
}

const SUBSIDY_NAMES = new Set([
    'เงินอุดหนุนรายหัว',
    'เงินปัจจัยพื้นฐานฯ',
    'เงินค่าอาหารนักเรียนพักนอน',
    'เงินค่าอุปกรณ์การเรียน',
    'เงินค่าเครื่องแบบนักเรียน',
    'เงินค่าหนังสือเรียน',
    'ค่ากิจกรรมพัฒนาผู้เรียน'
])

const CATALOG_GROUP_MAP = new Map<string, string>(
    FUND_CATALOG.map(c => [c.default_name.trim(), c.report_group])
)

const TUITION_KEYWORDS = [
    'บำรุงการศึกษา', 'ห้องเรียนพิเศษ', 'EP', 'MEP', 'SME', 'ค่าประกันชีวิต', 'ประกันอุบัติเหตุ',
    'ค่าสอนคอมพิวเตอร์', 'ค่าจ้างครู', 'ค่าจ้างบุคลากร', 'สาธารณูปโภค', 'คู่มือนักเรียน',
    'บัตรประจำตัว', 'ปฐมนิเทศ', 'วารสารโรงเรียน', 'วิทยากรภายนอก', 'ปรับพื้นฐาน',
    'ทักษะความถนัด', 'ทัศนศึกษา', 'ตรวจสุขภาพ', 'ค่าอาหารนักเรียน', 'ค่าหอพัก', 'ค่าซักรีด'
]

const BANK_RECEIPT_TYPES = new Set([
    'รับเงินโอน',
    'รับดอกเบี้ยเงินฝาก',
    'รับดอกเบี้ย',
    'รับดอกเบี้ยธนาคาร'
])

const BANK_PAYMENT_TYPES = new Set([
    'จ่ายเงินโอน',
    'จ่ายจากบัญชีธนาคาร',
    'จ่ายเช็ค',
    'จ่ายค่าธรรมเนียมธนาคาร',
    'หักค่าธรรมเนียมธนาคาร'
])

const DEPOSIT_TRANSFER_TYPES = new Set([
    'เปลี่ยนสภาพนำฝากธนาคาร',
    'เปลี่ยนสภาพนำเช็คฝากธนาคาร'
])

const LOAN_SETTLE_CASH_TYPES = new Set([
    'เปลี่ยนสภาพรับคืนเงินยืม',
    'รับคืนเงินยืม'
])

// ============================================================================
// Helpers & Multi-Tenant School Resolver
// ============================================================================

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

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

function fmtThaiMoney(val: number): string {
    return round2(val).toLocaleString('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })
}

function inferReportGroup(fundName: string): string {
    const name = fundName.trim()
    if (CATALOG_GROUP_MAP.has(name)) return CATALOG_GROUP_MAP.get(name)!
    if (SUBSIDY_NAMES.has(name)) return 'SUBSIDY'
    if (TUITION_KEYWORDS.some(k => name.includes(k))) return 'REV_TUITION'
    if (name.includes('บริจาค') || name.includes('ระดมทรัพยากร') || name.includes('กองทุนพัฒนา')) return 'REV_DONATION'
    if (name === 'เงินรายได้สถานศึกษา' || name.includes('บำรุงสถานที่') || name.includes('ดอกเบี้ย') || name.includes('ค่าปรับ')) return 'REV_OTHER'
    return 'OTHER_DEPOSIT'
}

// ============================================================================
// 1. ดึงรายชื่อเล่มทะเบียนคุมทั้งหมดของโรงเรียน
// ============================================================================

export async function getLedgerBooksSetup() {
    const supabase = await createClient()
    try {
        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        const [fundTypesRes, txFundsRes, recentReportsRes, openingReportRes] = await Promise.all([
            supabase
                .schema('core')
                .from('school_fund_types')
                .select('fund_name, report_group, ledger_key, ledger_title, sort_order, is_active')
                .eq('school_id', school.id)
                .eq('is_active', true)
                .order('sort_order', { ascending: true })
                .order('fund_name', { ascending: true }),
            supabase
                .schema('core')
                .from('financial_transactions')
                .select('fund_type')
                .eq('school_id', school.id),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('fund_balances')
                .eq('school_id', school.id)
                .order('report_date', { ascending: false })
                .limit(10),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('fund_balances')
                .eq('school_id', school.id)
                .eq('is_opening_balance', true)
                .limit(1)
                .maybeSingle()
        ])

        if (fundTypesRes.error) throw fundTypesRes.error
        if (txFundsRes.error) throw txFundsRes.error
        if (recentReportsRes.error) throw recentReportsRes.error
        if (openingReportRes.error) throw openingReportRes.error

        const bookMap = new Map<string, LedgerBookMeta>()
        const assignedFundNames = new Set<string>()

        // 1. สร้างเล่มจากผังประเภทเงินที่โรงเรียนตั้งค่าไว้
        ;(fundTypesRes.data || []).forEach((sf: any, idx: number) => {
            const fundName = String(sf.fund_name || '').trim()
            if (!fundName) return
            assignedFundNames.add(fundName)

            const key = String(sf.ledger_key || fundName).trim()
            const title = String(sf.ledger_title || fundName).trim()
            const order = Number(sf.sort_order ?? (idx + 1) * 10)

            if (!bookMap.has(key)) {
                bookMap.set(key, {
                    ledger_key: key,
                    ledger_title: title,
                    report_group: sf.report_group || inferReportGroup(fundName),
                    fund_names: [fundName],
                    sort_order: order
                })
            } else {
                const book = bookMap.get(key)!
                if (!book.fund_names.includes(fundName)) book.fund_names.push(fundName)
                if (order < book.sort_order) book.sort_order = order
            }
        })

        // 2. เก็บตกประเภทเงินที่เคยเคลื่อนไหวหรือมียอดยกมาแต่ยังไม่ได้ตั้งค่าใน school_fund_types
        const extraNames = new Set<string>()
        ;(txFundsRes.data || []).forEach((t: any) => {
            const clean = String(t.fund_type || '').trim()
            if (clean) extraNames.add(clean)
        })

        const reportSources = [
            ...(recentReportsRes.data || []),
            ...(openingReportRes.data ? [openingReportRes.data] : [])
        ]
        reportSources.forEach((r: any) => {
            ;(r.fund_balances || []).forEach((f: any) => {
                const clean = String(f.fund_type || '').trim()
                if (clean) extraNames.add(clean)
            })
        })

        extraNames.forEach(name => {
            if (assignedFundNames.has(name)) return
            const group = inferReportGroup(name)
            const title = name === 'เงินอุดหนุนรายหัว'
                ? 'เงินอุดหนุนค่าใช้จ่ายการศึกษาขั้นพื้นฐาน (อุดหนุนรายหัว)'
                : name

            if (bookMap.has(name)) {
                const existing = bookMap.get(name)!
                if (!existing.fund_names.includes(name)) existing.fund_names.push(name)
                return
            }

            bookMap.set(name, {
                ledger_key: name,
                ledger_title: title,
                report_group: group,
                fund_names: [name],
                sort_order: group === 'SUBSIDY' ? 50 : 900
            })
        })

        const books = Array.from(bookMap.values()).sort((a, b) => {
            if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
            return a.ledger_title.localeCompare(b.ledger_title, 'th')
        })

        return {
            success: true,
            data: { school, books }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}

// ============================================================================
// 2. ประมวลผลรายการเดินบัญชีทะเบียนคุมเงินนอกงบประมาณ 1 เล่ม ประจำปีงบประมาณ
// ============================================================================

export async function getLedgerStatement(params: {
    fiscalYear: number
    ledgerKey: string
    ledgerTitle: string
    fundNames: string[]
    onlyClosedReports?: boolean
}) {
    const supabase = await createClient()
    try {
        const cleanFundNames = Array.from(
            new Set((params.fundNames || []).map(n => String(n || '').trim()).filter(Boolean))
        )
        if (cleanFundNames.length === 0) {
            return { success: false, error: 'ไม่พบประเภทเงินในเล่มทะเบียนคุมที่เลือก' }
        }
        const fundNameSet = new Set(cleanFundNames)

        const school = await resolveCurrentSchool(supabase)
        if (!school) return { success: false, error: 'ไม่พบข้อมูลโรงเรียนของผู้ใช้งานนี้' }

        // ช่วงปีงบประมาณไทย (1 ต.ค. ปีก่อนหน้า ถึง 30 ก.ย. ปีงบประมาณ)
        const adEndYear = params.fiscalYear - 543
        const adStartYear = adEndYear - 1
        const startDate = `${adStartYear}-10-01`
        const endDate = `${adEndYear}-09-30`

        // ค้นหารายงานยอดยกมา: ลำดับแรกใช้รายงานล่าสุดก่อน 1 ต.ค., ถ้าเริ่มใช้ระบบกลางปีให้ใช้รายงานตั้งต้น (is_opening_balance)
        const [prevYearReportRes, midYearOpeningRes] = await Promise.all([
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, fund_balances')
                .eq('school_id', school.id)
                .lt('report_date', startDate)
                .order('report_date', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .schema('core')
                .from('daily_balance_reports')
                .select('report_date, fund_balances')
                .eq('school_id', school.id)
                .eq('is_opening_balance', true)
                .gte('report_date', startDate)
                .lte('report_date', endDate)
                .order('report_date', { ascending: true })
                .limit(1)
                .maybeSingle()
        ])

        if (prevYearReportRes.error) throw prevYearReportRes.error
        if (midYearOpeningRes.error) throw midYearOpeningRes.error

        const openingReport = prevYearReportRes.data || midYearOpeningRes.data || null
        const isMidYearOpening = !prevYearReportRes.data && Boolean(midYearOpeningRes.data)
        const openingDisplayDate = isMidYearOpening && openingReport?.report_date
            ? openingReport.report_date
            : startDate

        // รวมยอดยกมาของทุก fund_name ที่อยู่ในเล่มนี้
        let cashBal = 0
        let bankBal = 0
        let loanBal = 0
        let totalBal = 0

        if (openingReport?.fund_balances?.length) {
            openingReport.fund_balances.forEach((f: any) => {
                const fName = String(f.fund_type || '').trim()
                if (!fundNameSet.has(fName)) return

                const hasSplit =
                    f.cash_balance !== undefined ||
                    f.bank_balance !== undefined ||
                    f.loan_balance !== undefined

                if (hasSplit) {
                    const c = round2(f.cash_balance)
                    const b = round2(f.bank_balance)
                    const l = round2(f.loan_balance)
                    const t = f.balance !== undefined ? round2(f.balance) : round2(c + b + l)
                    cashBal = round2(cashBal + c)
                    bankBal = round2(bankBal + b)
                    loanBal = round2(loanBal + l)
                    totalBal = round2(totalBal + t)
                } else {
                    const amt = round2(f.balance)
                    bankBal = round2(bankBal + amt)
                    totalBal = round2(totalBal + amt)
                }
            })
        }

        const openingTotal = totalBal

        // ดึงรายการทางการเงินของทุก fund_name ในเล่มนี้
        let txQuery = supabase
            .schema('core')
            .from('financial_transactions')
            .select('*')
            .eq('school_id', school.id)
            .in('fund_type', cleanFundNames)
            .lte('trans_date', endDate)
            .order('trans_date', { ascending: true })
            .order('created_at', { ascending: true })

        if (isMidYearOpening && openingReport?.report_date) {
            // เริ่มใช้ระบบกลางปี: นับเฉพาะรายการหลังวันที่ตั้งยอดยกมาเริ่มต้น
            txQuery = txQuery.gt('trans_date', openingReport.report_date)
        } else {
            txQuery = txQuery.gte('trans_date', startDate)
        }

        if (params.onlyClosedReports) {
            txQuery = txQuery.not('daily_report_id', 'is', null)
        }

        const { data: txs, error: txErr } = await txQuery
        if (txErr) throw txErr

        const rows: LedgerRow[] = [
            {
                id: 'OPENING',
                date: openingDisplayDate,
                doc_no: 'เปิดบัญชี',
                description: 'ยอดยกมา',
                receipt_amt: openingTotal > 0 ? openingTotal : null,
                payment_amt: null,
                cash_bal: cashBal,
                transfer_text: '',
                bank_bal: bankBal,
                loan_bal: loanBal,
                total_bal: totalBal,
                note: loanBal > 0.005 ? `มีลูกหนี้เงินยืมยกมา ${fmtThaiMoney(loanBal)}` : '',
                is_opening: true
            }
        ]

        let sumReceipt = 0
        let sumPayment = 0

        ;(txs || []).forEach((tx: any) => {
            const amt = round2(tx.amount)
            const tType = String(tx.trans_type || '').trim()
            const txCat = String(tx.trans_category || '').trim()
            const txFund = String(tx.fund_type || '').trim()

            let receiptAmt: number | null = null
            let paymentAmt: number | null = null
            let transferText = ''
            const notes: string[] = []

            if (cleanFundNames.length > 1 && txFund) {
                notes.push(txFund)
            }

            // ตรวจลำดับตามความจำเพาะ: เงินยืม & เปลี่ยนสภาพ -> ส่งใช้ใบสำคัญ -> รับจริง -> จ่ายจริง
            if (tType === 'เปลี่ยนสภาพจ่ายเงินยืม') {
                cashBal = round2(cashBal - amt)
                loanBal = round2(loanBal + amt)
                transferText = `ยืม ${fmtThaiMoney(amt)}`
                notes.push(`จ่ายเงินยืม ${tx.doc_no || ''}`.trim())
            } else if (LOAN_SETTLE_CASH_TYPES.has(tType)) {
                cashBal = round2(cashBal + amt)
                loanBal = round2(loanBal - amt)
                transferText = `คืนสด ${fmtThaiMoney(amt)}`
                notes.push(`รับคืนเงินสดเหลือจ่าย ${tx.ref_request_no || ''}`.trim())
            } else if (tType === '(จ่าย)ส่งใช้คืนเงินยืม' || txCat === 'LOAN_SETTLE_VOUCHER') {
                paymentAmt = amt
                sumPayment = round2(sumPayment + amt)
                loanBal = round2(loanBal - amt)
                totalBal = round2(totalBal - amt)
                notes.push('ส่งใช้เงินยืม (ใบสำคัญ)')
            } else if (DEPOSIT_TRANSFER_TYPES.has(tType)) {
                cashBal = round2(cashBal - amt)
                bankBal = round2(bankBal + amt)
                transferText = `ฝาก ${fmtThaiMoney(amt)}`
                notes.push(tType === 'เปลี่ยนสภาพนำเช็คฝากธนาคาร' ? 'นำเช็คฝากธนาคาร' : 'นำฝากธนาคาร')
            } else if (tType === 'เปลี่ยนสภาพถอนจากธนาคาร') {
                bankBal = round2(bankBal - amt)
                cashBal = round2(cashBal + amt)
                transferText = `ถอน ${fmtThaiMoney(amt)}`
                notes.push('ถอนจากธนาคาร')
            } else if (tType === 'เปลี่ยนสภาพนำฝากส่วนราชการผู้เบิก') {
                cashBal = round2(cashBal - amt)
                bankBal = round2(bankBal + amt)
                transferText = `ฝาก ${fmtThaiMoney(amt)}`
                notes.push('นำฝากส่วนราชการผู้เบิก')
            } else if (txCat === 'RECEIPT' || txCat === 'INCOME') {
                receiptAmt = amt
                sumReceipt = round2(sumReceipt + amt)
                totalBal = round2(totalBal + amt)

                if (BANK_RECEIPT_TYPES.has(tType)) {
                    bankBal = round2(bankBal + amt)
                    if (tType.includes('ดอกเบี้ย')) notes.push('ดอกเบี้ยเงินฝาก')
                } else {
                    cashBal = round2(cashBal + amt)
                    if (tType === 'รับเช็ค') notes.push('รับเช็ค')
                }
            } else if (txCat === 'PAYMENT' || txCat === 'EXPENSE') {
                paymentAmt = amt
                sumPayment = round2(sumPayment + amt)
                totalBal = round2(totalBal - amt)

                if (BANK_PAYMENT_TYPES.has(tType)) {
                    bankBal = round2(bankBal - amt)
                    if (tType.includes('ค่าธรรมเนียม')) notes.push('ค่าธรรมเนียมธนาคาร')
                } else {
                    cashBal = round2(cashBal - amt)
                }
            }

            if (loanBal > 0.005) {
                notes.push(`ลูกหนี้ค้าง ${fmtThaiMoney(loanBal)}`)
            }

            const baseDesc = String(tx.sub_item || tx.purpose || tType || '-').trim()
            const person = String(tx.related_person || '').trim()
            const description = person && !baseDesc.includes(person)
                ? `${baseDesc} — ${person}`
                : baseDesc

            rows.push({
                id: tx.id,
                date: tx.trans_date,
                doc_no: tx.doc_no || tx.payment_ref || '-',
                description,
                receipt_amt: receiptAmt,
                payment_amt: paymentAmt,
                cash_bal: cashBal,
                transfer_text: transferText,
                bank_bal: bankBal,
                loan_bal: loanBal,
                total_bal: totalBal,
                note: notes.join(' • '),
                trans_type: tType,
                fund_type: txFund
            })
        })

        return {
            success: true,
            data: {
                school,
                fiscalYear: params.fiscalYear,
                ledgerKey: params.ledgerKey,
                ledgerTitle: params.ledgerTitle,
                fundNames: cleanFundNames,
                openingTotal,
                totalReceipt: sumReceipt,
                totalPayment: sumPayment,
                closingCash: cashBal,
                closingBank: bankBal,
                closingLoan: loanBal,
                closingTotal: totalBal,
                rows
            }
        }
    } catch (error: any) {
        return { success: false, error: error.message }
    }
}