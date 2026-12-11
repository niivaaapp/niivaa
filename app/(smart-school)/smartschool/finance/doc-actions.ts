'use server'

import { createClient } from '@/utils/supabase/server'
import { generateDailyReportForDate } from './daily-report/actions'

export type AccountingDocType = 'บค' | 'บจ' | 'บย' | 'บร' | 'บถ' | 'บฝ'
export type TaxFormType = 'ภ.ง.ด.1' | 'ภ.ง.ด.3' | 'ภ.ง.ด.53'

function round2(val: unknown): number {
    const n = Number(val || 0)
    if (!Number.isFinite(n)) return 0
    const r = Math.round((n + Number.EPSILON) * 100) / 100
    return Object.is(r, -0) ? 0 : r
}

// คำนวณปีงบประมาณไทย (ต.ค. - ก.ย.) จากวันที่
function getThaiFiscalYear(dateStr?: string | null): number {
    if (dateStr) {
        const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
        if (m) {
            const y = Number(m[1])
            const mo = Number(m[2])
            return (mo >= 10 ? y + 1 : y) + 543
        }
    }
    const d = dateStr ? new Date(dateStr) : new Date()
    const year = d.getFullYear()
    const month = d.getMonth()
    return (month >= 9 ? year + 1 : year) + 543
}

function detectTaxFormType(name: string): TaxFormType {
    const s = String(name || '').trim()
    if (
        s.includes('บริษัท') ||
        s.includes('บจก') ||
        s.includes('หจก') ||
        s.includes('ห้างหุ้นส่วน') ||
        s.includes('จำกัด') ||
        s.includes('สหกรณ์')
    ) {
        return 'ภ.ง.ด.53'
    }
    if (s.includes('วิทยากร') || s.includes('ค่าจ้าง') || s.includes('อัตราจ้าง')) {
        return 'ภ.ง.ด.1'
    }
    return 'ภ.ง.ด.3'
}

async function resolveBankAccountForFund(supabase: any, schoolId: string, fundType: string, explicitBankId?: string | null) {
    if (explicitBankId) return explicitBankId

    const [fundRes, banksRes] = await Promise.all([
        supabase
            .schema('core')
            .from('school_fund_types')
            .select('fund_name, default_bank_account_id')
            .eq('school_id', schoolId),
        supabase
            .schema('core')
            .from('bank_accounts')
            .select('id, fund_type, alias_name, is_active')
            .eq('school_id', schoolId)
            .order('account_code', { ascending: true })
    ])

    const cleanFund = String(fundType || '').trim()
    const matchedFund = (fundRes.data || []).find((f: any) => String(f.fund_name || '').trim() === cleanFund)
    if (matchedFund?.default_bank_account_id) return matchedFund.default_bank_account_id

    const activeBanks = (banksRes.data || []).filter((b: any) => b.is_active !== false)
    const exactBank = activeBanks.find((b: any) => String(b.fund_type || '').trim() === cleanFund)
    if (exactBank?.id) return exactBank.id

    const keywordBank = activeBanks.find((b: any) => {
        const bf = `${b.fund_type || ''} ${b.alias_name || ''}`
        if (cleanFund.includes('อุดหนุน') || cleanFund.includes('หนังสือ') || cleanFund.includes('อุปกรณ์') || cleanFund.includes('เครื่องแบบ') || cleanFund.includes('กิจกรรมพัฒนา') || cleanFund.includes('ปัจจัยพื้นฐาน')) {
            return bf.includes('อุดหนุน')
        }
        if (cleanFund.includes('รายได้') || cleanFund.includes('บำรุงการศึกษา') || cleanFund.includes('บริจาค')) {
            return bf.includes('รายได้')
        }
        return false
    })

    return keywordBank?.id || activeBanks[0]?.id || null
}

async function cascadeRecalculateReports(supabase: any, schoolId: string, fromDate: string) {
    const { data: reports } = await supabase
        .schema('core')
        .from('daily_balance_reports')
        .select('report_date, is_opening_balance')
        .eq('school_id', schoolId)
        .gte('report_date', fromDate)
        .order('report_date', { ascending: true })

    for (const rep of reports || []) {
        if (rep.is_opening_balance) continue
        await generateDailyReportForDate(rep.report_date)
    }
}

/**
 * 1. คำนวณเลขที่ใบสำคัญอัตโนมัติ (บค / บจ / บย / บร / บถ / บฝ)
 */
export async function generateAccountingDocNo(params: {
    schoolId: string
    docType: AccountingDocType
    entryDate?: string
    receiptBookNo?: string
    receiptNo?: string
}) {
    const supabase = await createClient()
    const fiscalYear = getThaiFiscalYear(params.entryDate)

    if (params.docType === 'บร') {
        const book = (params.receiptBookNo || '').trim()
        const no = (params.receiptNo || '').trim()
        const docNo = book ? `บร ${book}/${no}` : `บร ${no}`
        return { fiscalYear, docRunningNo: null, docNo }
    }

    const { data: lastEntry } = await supabase
        .schema('core')
        .from('cash_book_entries')
        .select('doc_running_no')
        .eq('school_id', params.schoolId)
        .eq('fiscal_year', fiscalYear)
        .eq('doc_type', params.docType)
        .not('doc_running_no', 'is', null)
        .order('doc_running_no', { ascending: false })
        .limit(1)
        .maybeSingle()

    const nextNo = (lastEntry?.doc_running_no || 0) + 1
    return {
        fiscalYear,
        docRunningNo: nextNo,
        docNo: `${params.docType} ${nextNo}/${fiscalYear}`
    }
}

/**
 * 2. ออกเลขที่ฎีกา + เลขที่ใบสำคัญ (บค/บจ/บย) + ลงสมุดเงินสด + เชื่อมทะเบียนหักภาษี ณ ที่จ่าย และสมุดบัญชีรับ-จ่ายอัตโนมัติ
 */
export async function issueVoucherAndCashBook(payload: {
    schoolId: string
    sourceType: 'WOR119' | 'PROCUREMENT_NORMAL' | 'LOAN' | 'OTHER'
    docType: 'บค' | 'บจ' | 'บย'
    paymentChannel: 'CASH' | 'BANK' | 'LOAN'
    entryDate: string
    fundType: string
    expenseCategory: string
    payeeName: string
    description: string
    amount: number
    requestId?: string | null
    procurementId?: string | null
    wor119ReceiptId?: string | null
    // ฟิลด์เพิ่มเติมสำหรับเชื่อมโยงทะเบียนหักภาษี ณ ที่จ่าย และสมุดบัญชีกลาง
    whtAmount?: number
    baseAmount?: number
    taxFormType?: TaxFormType
    payeeTaxId?: string | null
    payeeAddress?: string | null
    penaltyAmount?: number
    bankAccountId?: string | null
    syncFinancialLedger?: boolean
}) {
    const supabase = await createClient()
    try {
        const fiscalYear = getThaiFiscalYear(payload.entryDate)
        const grossAmount = round2(payload.amount)
        const whtAmt = round2(payload.whtAmount || 0)
        const baseAmt = round2(payload.baseAmount ?? grossAmount)
        const shouldSyncLedger = payload.syncFinancialLedger !== false

        // 1) ออกเลขที่ฎีกาถัดไปของโรงเรียนในปีงบประมาณนี้
        const { data: lastVoucher } = await supabase
            .schema('core')
            .from('payment_vouchers')
            .select('voucher_running_no')
            .eq('school_id', payload.schoolId)
            .eq('fiscal_year', fiscalYear)
            .order('voucher_running_no', { ascending: false })
            .limit(1)
            .maybeSingle()

        const nextVoucherNo = (lastVoucher?.voucher_running_no || 0) + 1
        const voucherNo = `${nextVoucherNo}/${fiscalYear}`

        // 2) ออกเลขที่ใบสำคัญ (บค / บจ / บย)
        const docInfo = await generateAccountingDocNo({
            schoolId: payload.schoolId,
            docType: payload.docType,
            entryDate: payload.entryDate
        })

        // 3) บันทึกทะเบียนคุมฎีกา (core.payment_vouchers)
        const { data: voucher, error: vErr } = await supabase
            .schema('core')
            .from('payment_vouchers')
            .insert({
                school_id: payload.schoolId,
                fiscal_year: fiscalYear,
                voucher_running_no: nextVoucherNo,
                voucher_no: voucherNo,
                voucher_date: payload.entryDate,
                request_id: payload.requestId || null,
                procurement_id: payload.procurementId || null,
                wor119_receipt_id: payload.wor119ReceiptId || null,
                source_type: payload.sourceType,
                fund_type: payload.fundType,
                expense_category: payload.expenseCategory,
                payee_name: payload.payeeName,
                description: payload.description,
                amount: grossAmount,
                payment_doc_no: docInfo.docNo,
                status: 'PAID'
            })
            .select('id')
            .single()
        if (vErr) throw vErr

        // 4) บันทึกลงสมุดเงินสดอัตโนมัติ (core.cash_book_entries)
        const { error: cbErr } = await supabase
            .schema('core')
            .from('cash_book_entries')
            .insert({
                school_id: payload.schoolId,
                fiscal_year: fiscalYear,
                entry_date: payload.entryDate,
                doc_type: payload.docType,
                doc_running_no: docInfo.docRunningNo,
                doc_no: docInfo.docNo,
                voucher_no: voucherNo,
                fund_type: payload.fundType,
                expense_category: payload.expenseCategory,
                counterparty_name: payload.payeeName,
                description: payload.description,
                cash_out: payload.paymentChannel === 'CASH' ? grossAmount : 0,
                bank_out: payload.paymentChannel === 'BANK' ? grossAmount : 0,
                loan_out: payload.paymentChannel === 'LOAN' ? grossAmount : 0,
                ref_voucher_id: voucher.id,
                ref_request_id: payload.requestId || null,
                ref_procurement_id: payload.procurementId || null,
                ref_wor119_receipt_id: payload.wor119ReceiptId || null
            })
        if (cbErr) throw cbErr

        // 5) ซิงก์รายการจ่ายเข้า core.financial_transactions (เฉพาะจ่ายเงินสด / โอนธนาคาร ไม่ซ้ำกับเงินยืมที่ตัดตอนจ่ายสัญญา)
        let sourcePaymentTxId: string | null = null
        let ledgerUpdated = false

        if (shouldSyncLedger && (payload.paymentChannel === 'CASH' || payload.paymentChannel === 'BANK')) {
            const bankAccId =
                payload.paymentChannel === 'BANK'
                    ? await resolveBankAccountForFund(supabase, payload.schoolId, payload.fundType, payload.bankAccountId)
                    : null

            const { data: payTx, error: payTxErr } = await supabase
                .schema('core')
                .from('financial_transactions')
                .insert({
                    school_id: payload.schoolId,
                    fiscal_year: fiscalYear,
                    trans_date: payload.entryDate,
                    doc_no: voucherNo,
                    trans_category: 'EXPENSE',
                    trans_type: payload.paymentChannel === 'BANK' ? 'จ่ายจากบัญชีธนาคาร' : 'จ่ายเงินสด',
                    sub_item: payload.expenseCategory || 'ค่าวัสดุ',
                    purpose: payload.description,
                    fund_type: payload.fundType,
                    bank_account_id: bankAccId,
                    amount: grossAmount,
                    evidence_type: payload.docType === 'บค' ? 'ใบสำคัญรับเงิน' : 'ใบเสร็จรับเงิน/ใบส่งของ',
                    related_person: payload.payeeName
                })
                .select('id')
                .single()

            if (payTxErr) throw payTxErr
            sourcePaymentTxId = payTx.id
            ledgerUpdated = true
        }

        // 6) หากมีการหักภาษี ณ ที่จ่าย -> ลงรับเงินภาษีในสมุดบัญชี + ลงทะเบียน core.withholding_tax_registry อัตโนมัติ
        let taxDocNo: string | null = null

        if (whtAmt > 0) {
            const { data: lastTax } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .select('running_no')
                .eq('school_id', payload.schoolId)
                .eq('fiscal_year', fiscalYear)
                .order('running_no', { ascending: false })
                .limit(1)
                .maybeSingle()

            const nextTaxRunning = (lastTax?.running_no || 0) + 1
            taxDocNo = `ภ ${nextTaxRunning}/${fiscalYear}`

            let receiptTxId: string | null = null
            if (shouldSyncLedger) {
                const { data: taxTx, error: taxTxErr } = await supabase
                    .schema('core')
                    .from('financial_transactions')
                    .insert({
                        school_id: payload.schoolId,
                        fiscal_year: fiscalYear,
                        trans_date: payload.entryDate,
                        doc_no: taxDocNo,
                        trans_category: 'INCOME',
                        trans_type: 'รับเงินภาษีหัก ณ ที่จ่าย',
                        sub_item: 'รับเงินภาษีหัก ณ ที่จ่าย',
                        purpose: `รับเงินภาษีหัก ณ ที่จ่าย ${payload.payeeName} (${payload.description})`,
                        fund_type: 'เงินภาษีหัก ณ ที่จ่าย',
                        bank_account_id: null,
                        amount: whtAmt,
                        evidence_type: 'หนังสือรับรองการหักภาษี ณ ที่จ่าย',
                        related_person: payload.payeeName
                    })
                    .select('id')
                    .single()

                if (taxTxErr) throw taxTxErr
                receiptTxId = taxTx.id
                ledgerUpdated = true
            }

            const { error: whtErr } = await supabase
                .schema('core')
                .from('withholding_tax_registry')
                .insert({
                    school_id: payload.schoolId,
                    fiscal_year: fiscalYear,
                    running_no: nextTaxRunning,
                    tax_date: payload.entryDate,
                    tax_doc_no: taxDocNo,
                    voucher_no: voucherNo,
                    form_type: payload.taxFormType || detectTaxFormType(`${payload.payeeName} ${payload.description}`),
                    payee_name: payload.payeeName,
                    payee_tax_id: payload.payeeTaxId?.trim() || null,
                    payee_address: payload.payeeAddress?.trim() || null,
                    detail: payload.description,
                    source_fund_type: payload.fundType,
                    base_amount: baseAmt,
                    amount: whtAmt,
                    status: 'PENDING',
                    ref_transaction_id: receiptTxId,
                    source_payment_tx_id: sourcePaymentTxId
                })

            if (whtErr) throw whtErr
        }

        // 7) คำนวณรายงานเงินคงเหลือประจำวันใหม่ตั้งแต่วันที่จ่ายจนถึงวันล่าสุด
        if (ledgerUpdated) {
            await cascadeRecalculateReports(supabase, payload.schoolId, payload.entryDate)
        }

        // 8) อัปเดตเลขที่กลับไปยังตารางเอกสารต้นทาง
        if (payload.wor119ReceiptId) {
            await supabase
                .schema('core')
                .from('wor119_receipts')
                .update({
                    voucher_no: voucherNo,
                    payment_doc_type: payload.docType,
                    payment_doc_no: docInfo.docNo
                })
                .eq('id', payload.wor119ReceiptId)
        } else if (payload.procurementId) {
            await supabase
                .schema('core')
                .from('procurements')
                .update({
                    voucher_no: voucherNo,
                    payment_doc_type: payload.docType,
                    payment_doc_no: docInfo.docNo
                })
                .eq('id', payload.procurementId)
        }

        return { success: true, voucherNo, paymentDocNo: docInfo.docNo, taxDocNo }
    } catch (error: any) {
        console.error('issueVoucherAndCashBook Error:', error)
        return { success: false, error: error.message }
    }
}