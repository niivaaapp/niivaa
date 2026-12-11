'use client'

import { useState, useEffect, useMemo, type ReactNode } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, ArrowLeft, Eye, EyeOff, Banknote, TrendingUp, FileWarning, LayoutList, Users } from 'lucide-react'
import { getDailyReportPrintData, saveCashDenominations, saveDailyReportSignatories, type ReportSignatories } from '../../actions'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../../../accounts/page'
import { FUND_CATALOG } from '../../../fund-types/fundCatalog'
import CashDenominationModal, { CashDenominations, formatDenomSummary } from './CashDenominationModal'
import OutstandingLoansModal, { OutstandingLoanItem } from '../../OutstandingLoansModal'
import SignatoriesModal, { normalizeSignatories } from './SignatoriesModal'
const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]

const parseLocalYMD = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    const d = new Date(dateStr)
    return isNaN(d.getTime()) ? null : d
}

const toThaiDate = (dateStr?: string | null) => {
    const d = parseLocalYMD(dateStr)
    if (!d) return '........................'
    return `${d.getDate()} เดือน${THAI_MONTHS[d.getMonth()]} พ.ศ. ${d.getFullYear() + 543}`
}

const fmtNum = (val: number) => Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })

const normalizeLoanNo = (no?: string | null) =>
    String(no || '').replace(/^(บย\.?\s*)/i, '').replace(/\s+/g, '').trim()

function toThaiBahtText(amount: number): string {
    const txtNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const txtPos = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    const convertInt = (nStr: string): string => {
        if (!nStr || Number(nStr) === 0) return ''
        let out = ''
        const len = nStr.length
        for (let i = 0; i < len; i++) {
            const d = Number(nStr[i])
            const pos = (len - i - 1) % 6
            if (d !== 0) {
                if (pos === 1 && d === 1) out += 'สิบ'
                else if (pos === 1 && d === 2) out += 'ยี่สิบ'
                else if (pos === 0 && d === 1 && len > 1 && Number(nStr[i - 1]) !== 0) out += 'เอ็ด'
                else out += txtNum[d] + txtPos[pos]
            }
            if (pos === 0 && len - i - 1 >= 6) out += 'ล้าน'
        }
        return out
    }
    const fixed = Math.abs(Number(amount || 0)).toFixed(2)
    const [intPart, decPart] = fixed.split('.')
    const bahtText = Number(intPart) === 0 ? 'ศูนย์บาท' : `${convertInt(intPart)}บาท`
    const satangText = Number(decPart) === 0 ? 'ถ้วน' : `${convertInt(decPart)}สตางค์`
    return bahtText + satangText
}

const SUBSIDY_NAMES = [
    'เงินอุดหนุนรายหัว',
    'เงินปัจจัยพื้นฐานฯ',
    'เงินค่าอาหารนักเรียนพักนอน',
    'เงินค่าอุปกรณ์การเรียน',
    'เงินค่าเครื่องแบบนักเรียน',
    'เงินค่าหนังสือเรียน',
    'ค่ากิจกรรมพัฒนาผู้เรียน'
]

const CATALOG_GROUP_MAP = new Map<string, string>(
    FUND_CATALOG.map(c => [c.default_name, c.report_group])
)

const TUITION_KEYWORDS = [
    'บำรุงการศึกษา', 'ห้องเรียนพิเศษ', 'EP', 'MEP', 'SME', 'ค่าประกันชีวิต', 'ประกันอุบัติเหตุ',
    'ค่าสอนคอมพิวเตอร์', 'ค่าจ้างครู', 'ค่าจ้างบุคลากร', 'สาธารณูปโภค', 'คู่มือนักเรียน',
    'บัตรประจำตัว', 'ปฐมนิเทศ', 'วารสารโรงเรียน', 'วิทยากรภายนอก', 'ปรับพื้นฐาน',
    'ทักษะความถนัด', 'ทัศนศึกษา', 'ตรวจสุขภาพ', 'ค่าอาหารนักเรียน', 'ค่าหอพัก', 'ค่าซักรีด'
]

export default function DailyReportPreviewPage() {
    const params = useParams()
    const reportId = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [showDiffToggle, setShowDiffToggle] = useState(true)
    const [revenueViewMode, setRevenueViewMode] = useState<'AUTO' | 'BY_BANK' | 'BY_GROUP'>('AUTO')
    const [isDenomOpen, setIsDenomOpen] = useState(false)
    const [isLoanModalOpen, setIsLoanModalOpen] = useState(false)
    // เพิ่ม State ใกล้ๆ isDenomOpen
    const [isSignModalOpen, setIsSignModalOpen] = useState(false)
    const loadData = async () => {
        if (!reportId) return
        const res = await getDailyReportPrintData(reportId)
        if (res.success && res.data) setData(res.data)
        setIsLoading(false)
    }

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (raw) setLocalBankMap(JSON.parse(raw))
        } catch {
            // ignore
        }
        loadData()
    }, [reportId])

    const noActivityNote = useMemo(() => {
        const prev = parseLocalYMD(data?.prevReport?.report_date)
        const curr = parseLocalYMD(data?.report?.report_date)
        if (!prev || !curr) return ''
        const diffDays = Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24))
        if (diffDays <= 1) return ''
        const startGap = new Date(prev); startGap.setDate(startGap.getDate() + 1)
        const endGap = new Date(curr); endGap.setDate(endGap.getDate() - 1)
        const fmt = (d: Date) => `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
        return diffDays === 2
            ? `หมายเหตุ วันที่ ${fmt(startGap)} ไม่มีการรับ-จ่าย`
            : `หมายเหตุ วันที่ ${fmt(startGap)} ถึง ${fmt(endGap)} ไม่มีการรับ-จ่าย`
    }, [data?.prevReport, data?.report])

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-300 flex justify-center items-center font-bold">กำลังโหลดรายงานเงินคงเหลือประจำวัน...</div>
    if (!data?.report) return <div className="min-h-screen bg-[#0B1528] text-white flex justify-center items-center">ไม่พบข้อมูลรายงาน</div>

    const { school, report, transactions, prevReport, schoolFundTypes, bankAccounts, loanContracts,employees } = data
    const activeSignatories = normalizeSignatories(report.signatories || school?.finance_signatories)

    const handleSaveSignatories = async (nextVal: ReportSignatories, saveAsDefault: boolean) => {
        const res = await saveDailyReportSignatories({
            reportId: report.id,
            schoolId: report.school_id,
            signatories: nextVal,
            saveAsSchoolDefault: saveAsDefault
        })
        if (res.success) await loadData()
        else alert('บันทึกผู้ลงนามไม่สำเร็จ: ' + res.error)
    }
    const banks: any[] = report.bank_balances || []
    const loans: any[] = report.outstanding_loans || []
    const funds: any[] = report.fund_balances || []
    const denom: CashDenominations | null = report.cash_denominations || null

    const cashClosing = Number(report.cash_closing || 0)
    const guaranteeFund = funds.find(f => f.fund_type === 'เงินหลักประกันสัญญา')
    const guaranteeAmt = Number(guaranteeFund?.balance || 0)
    const bankTotal = banks.reduce((s, b) => s + Number(b.closing || 0), 0)
    const loanTotal = loans.reduce((s, l) => s + Number(l.amount || 0), 0)
    const grandTotal = cashClosing + bankTotal + loanTotal

    // ผูกข้อมูลวันครบกำหนดส่งใช้และรายละเอียดสัญญาเข้ากับยอดคงค้างของรายงานวันนี้ (สำหรับ Popup Modal)
    const loanModalItems: OutstandingLoanItem[] = loans.map(l => {
        const key = normalizeLoanNo(l.loan_no)
        const matched = (loanContracts || []).find((c: any) => normalizeLoanNo(c.loan_no) === key)
        return {
            id: matched?.id || null,
            loan_no: matched?.loan_no || l.loan_no,
            borrower_name: l.borrower_name || matched?.borrower_name || '-',
            fund_type: l.fund_type || matched?.fund_type || '-',
            amount: Number(l.amount || 0),
            loan_date: matched?.loan_date || null,
            due_date: matched?.due_date || null,
            purpose: matched?.purpose || null,
            loan_type: matched?.loan_type || null
        }
    })

    // เทียบยอดรวมและยอดเงินสดกับวันก่อนหน้า
    const prevGrandTotal = prevReport
        ? Number(prevReport.cash_closing || 0) +
        (prevReport.bank_balances || []).reduce((s: number, b: any) => s + Number(b.closing || 0), 0) +
        (prevReport.outstanding_loans || []).reduce((s: number, l: any) => s + Number(l.amount || 0), 0)
        : null
    const diffFromPrev = prevGrandTotal !== null ? Number((grandTotal - prevGrandTotal).toFixed(2)) : null

    const prevCashMap = new Map<string, number>()
        ; (prevReport?.fund_balances || []).forEach((f: any) => {
            prevCashMap.set(f.fund_type, Number(f.cash_balance || 0))
        })

    // ความเคลื่อนไหวเงินยืม / ถอน-ฝากเฉพาะวันนี้
    const todayNewLoans = transactions.filter((t: any) => t.trans_type === 'เปลี่ยนสภาพจ่ายเงินยืม')
    const todayBankMoves = transactions.filter((t: any) =>
        ['เปลี่ยนสภาพถอนจากธนาคาร', 'เปลี่ยนสภาพนำฝากธนาคาร', 'เปลี่ยนสภาพนำเช็คฝากธนาคาร'].includes(t.trans_type)
    )

    const todaySettleGrouped = (() => {
        const map = new Map<string, { loanNo: string; person: string; voucher: number; cash: number }>()
        transactions.forEach((t: any) => {
            const isVoucher = t.trans_type === '(จ่าย)ส่งใช้คืนเงินยืม' || t.trans_category === 'LOAN_SETTLE_VOUCHER'
            const isCash = t.trans_type === 'เปลี่ยนสภาพรับคืนเงินยืม' || t.trans_type === 'รับคืนเงินยืม'
            if (!isVoucher && !isCash) return
            const loanNo = t.ref_request_no || t.doc_no || '-'
            const key = t.ref_loan_id || loanNo
            if (!map.has(key)) {
                map.set(key, { loanNo, person: t.related_person || '', voucher: 0, cash: 0 })
            }
            const entry = map.get(key)!
            if (!entry.person && t.related_person) entry.person = t.related_person
            if (isVoucher) entry.voucher += Number(t.amount || 0)
            if (isCash) entry.cash += Number(t.amount || 0)
        })
        return Array.from(map.values())
    })()

    // แผนที่เมตาของประเภทเงินและบัญชีธนาคาร
    const fundMetaMap = new Map<string, any>()
    const sortOrderMap = new Map<string, number>()
        ; (schoolFundTypes || []).forEach((s: any, idx: number) => {
            fundMetaMap.set(s.fund_name, s)
            sortOrderMap.set(s.fund_name, s.sort_order ?? (idx + 1) * 10)
        })

    const bankById = new Map<string, any>()
        ; (bankAccounts || []).forEach((b: any) => bankById.set(b.id, b))

    const getBankDisplayName = (bank: any) => {
        if (!bank) return 'บัญชีเงินรายได้สถานศึกษา'
        const secret = localBankMap[bank.account_code]
        return showRealBankInfo && secret?.real_account_name ? secret.real_account_name : bank.alias_name
    }

    const getFundDisplayName = (fundType: string) => {
        const meta = fundMetaMap.get(fundType)
        return meta?.short_name?.trim() || fundType
    }

    const getGroup = (name: string): string => {
        const meta = fundMetaMap.get(name)
        if (meta?.report_group) return meta.report_group
        if (CATALOG_GROUP_MAP.has(name)) return CATALOG_GROUP_MAP.get(name)!
        if (SUBSIDY_NAMES.includes(name)) return 'SUBSIDY'
        if (TUITION_KEYWORDS.some(k => name.includes(k))) return 'REV_TUITION'
        if (name.includes('บริจาค') || name.includes('ระดมทรัพยากร') || name.includes('กองทุนพัฒนา')) return 'REV_DONATION'
        if (name === 'เงินรายได้สถานศึกษา' || name.includes('บำรุงสถานที่') || name.includes('ดอกเบี้ย') || name.includes('ค่าปรับ')) return 'REV_OTHER'
        return 'OTHER_DEPOSIT'
    }

    const sortFunds = (list: any[]) =>
        [...list].sort((a, b) => {
            const oa = sortOrderMap.get(a.fund_type) ?? 999
            const ob = sortOrderMap.get(b.fund_type) ?? 999
            if (oa !== ob) return oa - ob
            return String(a.fund_type).localeCompare(String(b.fund_type), 'th')
        })

    const cashByFund = sortFunds(funds.filter(f => Number(f.cash_balance || 0) > 0))

    // กลุ่ม 1: เงินอุดหนุนทั่วไป
    const subsidyPrimary = SUBSIDY_NAMES
        .map(name => funds.find(f => f.fund_type === name && Number(f.balance || 0) !== 0))
        .filter(Boolean) as any[]
    const subsidyExtra = sortFunds(
        funds.filter(f => getGroup(f.fund_type) === 'SUBSIDY' && !SUBSIDY_NAMES.includes(f.fund_type) && Number(f.balance || 0) !== 0)
    )
    const subsidyFunds = [...subsidyPrimary, ...subsidyExtra]
    const subsidyTotal = subsidyFunds.reduce((s, f) => s + Number(f.balance || 0), 0)

    // กลุ่ม 2: เงินรายได้สถานศึกษา
    const tuitionFunds = sortFunds(funds.filter(f => getGroup(f.fund_type) === 'REV_TUITION' && Number(f.balance || 0) !== 0))
    const donationFunds = sortFunds(funds.filter(f => getGroup(f.fund_type) === 'REV_DONATION' && Number(f.balance || 0) !== 0))
    const otherRevFunds = sortFunds(funds.filter(f => getGroup(f.fund_type) === 'REV_OTHER' && Number(f.balance || 0) !== 0))

    const allRevenueFunds = [...tuitionFunds, ...donationFunds, ...otherRevFunds]
    const tuitionTotal = tuitionFunds.reduce((s, f) => s + Number(f.balance || 0), 0)
    const donationTotal = donationFunds.reduce((s, f) => s + Number(f.balance || 0), 0)
    const otherRevTotal = otherRevFunds.reduce((s, f) => s + Number(f.balance || 0), 0)
    const schoolRevenueTotal = tuitionTotal + donationTotal + otherRevTotal
    const revenueSubGroupCount = (tuitionFunds.length > 0 ? 1 : 0) + (donationFunds.length > 0 ? 1 : 0) + (otherRevFunds.length > 0 ? 1 : 0)

    // จัดกลุ่มเงินรายได้สถานศึกษาตามบัญชีธนาคารที่ผูกไว้ (รองรับกรณีมีบัญชีรายได้มากกว่า 1 เล่ม)
    const mainRevenueBank = (bankAccounts || []).find((b: any) =>
        b.fund_type === 'เงินรายได้สถานศึกษา' || b.alias_name?.includes('เงินรายได้สถานศึกษา')
    )

    const revenueByBankGroups = (() => {
        const map = new Map<string, { bankKey: string; bank: any | null; label: string; items: any[]; total: number }>()
        allRevenueFunds.forEach(f => {
            const meta = fundMetaMap.get(f.fund_type)
            let targetBank = meta?.default_bank_account_id ? bankById.get(meta.default_bank_account_id) : null
            if (!targetBank) {
                targetBank = (bankAccounts || []).find((b: any) => b.fund_type === f.fund_type) || mainRevenueBank || null
            }
            const bankKey = targetBank ? targetBank.id : 'UNASSIGNED'
            if (!map.has(bankKey)) {
                map.set(bankKey, {
                    bankKey,
                    bank: targetBank,
                    label: targetBank ? `บช.${getBankDisplayName(targetBank)}` : 'บัญชีเงินรายได้สถานศึกษา (รวม)',
                    items: [],
                    total: 0
                })
            }
            const g = map.get(bankKey)!
            g.items.push(f)
            g.total += Number(f.balance || 0)
        })
        return Array.from(map.values())
    })()

    const distinctRevenueBanks = revenueByBankGroups.filter(g => g.bank !== null).length
    const effectiveRevenueMode: 'BY_BANK' | 'BY_GROUP' =
        revenueViewMode === 'AUTO'
            ? (distinctRevenueBanks > 1 ? 'BY_BANK' : 'BY_GROUP')
            : revenueViewMode

    // กลุ่ม 3: เงินฝากอื่น
    const otherDepositFunds = sortFunds(
        funds.filter(
            f =>
                f.fund_type !== 'เงินหลักประกันสัญญา' &&
                getGroup(f.fund_type) === 'OTHER_DEPOSIT' &&
                Number(f.balance || 0) !== 0
        )
    )

    const handleSaveDenom = async (nextVal: CashDenominations) => {
        const res = await saveCashDenominations(report.id, nextVal as any)
        if (res.success) await loadData()
        else alert('บันทึกไม่สำเร็จ: ' + res.error)
    }

    const reportThaiYear = report?.report_date
        ? Number(String(report.report_date).slice(0, 4)) + 543
        : new Date().getFullYear() + 543

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        padding: '10mm 12mm',
        fontSize: '13pt',
        lineHeight: 1.15
    }

    const LeftRow = ({ label, amount, bold = false }: { label: ReactNode; amount?: number | null; bold?: boolean }) => {
        const hasVal = amount !== undefined && amount !== null && amount !== 0
        return (
            <div className={`flex border-b border-gray-300 last:border-b-0 ${bold ? 'font-bold' : ''}`}>
                <div style={{ width: '72%' }} className="py-0.5 px-2 border-r border-black break-words">{label}</div>
                <div style={{ width: '28%' }} className="py-0.5 px-2 text-right whitespace-nowrap">
                    {hasVal ? fmtNum(Number(amount)) : ''}
                </div>
            </div>
        )
    }

    const renderTwoColFunds = (list: any[]) => (
        <div className="grid grid-cols-2 gap-y-0.5" style={{ columnGap: '18px' }}>
            {list.map((f, i) => (
                <div key={i} className="flex justify-between gap-1.5 min-w-0">
                    <span className="truncate">{getFundDisplayName(f.fund_type)}</span>
                    <span className="whitespace-nowrap">{fmtNum(f.balance)}</span>
                </div>
            ))}
        </div>
    )

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <div className="max-w-[210mm] mx-auto mb-5 bg-[#002B49] border border-teal-500/60 rounded-xl p-4 text-white shadow-xl print:hidden flex flex-wrap justify-between items-center gap-2">
                <div>
                    <Link href="/smartschool/finance/daily-report" className="text-[11px] text-teal-300 hover:underline flex items-center gap-1">
                        <ArrowLeft className="w-3 h-3" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                    </Link>
                    <h1 className="font-bold text-sm text-[#98FB98]">รายงานเงินคงเหลือประจำวัน — {toThaiDate(report.report_date)}</h1>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                    <button
                        type="button"
                        onClick={() => setIsLoanModalOpen(true)}
                        className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 border ${loans.length > 0
                            ? 'bg-amber-700 hover:bg-amber-600 border-amber-400 text-white'
                            : 'bg-[#0B1528] hover:bg-gray-800 border-gray-600 text-gray-300'
                            }`}
                    >
                        <FileWarning className="w-4 h-4" /> สัญญายืมค้าง ({loans.length})
                    </button>
                    <button onClick={() => setIsDenomOpen(true)} className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1">
                        <Banknote className="w-4 h-4" /> นับธนบัตร/เหรียญ
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsSignModalOpen(true)}
                        className="px-3 py-1.5 bg-purple-700 hover:bg-purple-600 rounded-lg font-bold flex items-center gap-1"
                    >
                        <Users className="w-4 h-4" /> คณะกรรมการ/ผู้ลงนาม
                    </button>
                    <button
                        type="button"
                        onClick={() =>
                            setRevenueViewMode(prev =>
                                prev === 'AUTO'
                                    ? (effectiveRevenueMode === 'BY_BANK' ? 'BY_GROUP' : 'BY_BANK')
                                    : prev === 'BY_BANK' ? 'BY_GROUP' : 'BY_BANK'
                            )
                        }
                        className="px-3 py-1.5 rounded-lg font-bold border bg-[#0B1528] border-teal-500/60 text-teal-200 hover:bg-teal-900/50 flex items-center gap-1"
                        title="สลับรูปแบบการแสดงเงินรายได้สถานศึกษาในช่องหมายเหตุ"
                    >
                        <LayoutList className="w-3.5 h-3.5" />
                        {effectiveRevenueMode === 'BY_BANK' ? 'หมายเหตุ: แยกตามบัญชี' : 'หมายเหตุ: แยกตามหมวด'}
                    </button>
                    <button onClick={() => setShowRealBankInfo(p => !p)} className={`px-3 py-1.5 rounded-lg font-bold border flex items-center gap-1 ${showRealBankInfo ? 'bg-teal-700 border-teal-300' : 'bg-[#0B1528] border-amber-500/60 text-amber-300'}`}>
                        {showRealBankInfo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {showRealBankInfo ? 'สวมเลขบัญชีจริง' : 'แสดงรหัสแทน'}
                    </button>
                    <button onClick={() => setShowDiffToggle(p => !p)} className={`px-3 py-1.5 rounded-lg font-bold border flex items-center gap-1 ${showDiffToggle ? 'bg-blue-800 border-blue-400' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                        <TrendingUp className="w-3.5 h-3.5" /> ยอดเพิ่ม/ลด
                    </button>
                    <button onClick={() => setUseThaiNumFont(p => !p)} className={`px-3 py-1.5 rounded-lg font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'}`}>
                        {useThaiNumFont ? 'เลขไทย' : 'อารบิก'}
                    </button>
                    <button onClick={() => window.print()} className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1 shadow">
                        <Printer className="w-4 h-4" /> พิมพ์ A4
                    </button>
                </div>
            </div>

            {/* ================= หน้ากระดาษ A4 แนวตั้ง ================= */}
            <div className="bg-white text-black w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={pageStyle}>
                {/* เหนือตาราง 3 แถว */}
                <div className="text-center space-y-0.5 mb-2">
                    <div className="font-bold text-[16pt]">รายงานเงินคงเหลือประจำวัน</div>
                    <div className="text-[13.5pt]">ส่วนราชการ <span className="font-bold">{school?.name}</span></div>
                    <div className="text-[13.5pt]">ประจำวันที่ <span className="font-bold">{toThaiDate(report.report_date)}</span></div>
                </div>

                {/* ตารางหลัก */}
                <div className="border border-black">
                    <div className="flex border-b border-black bg-gray-100 font-bold text-center text-[12.5pt]">
                        <div style={{ width: '50%' }} className="flex border-r border-black">
                            <div style={{ width: '72%' }} className="py-1 border-r border-black">รายการ</div>
                            <div style={{ width: '28%' }} className="py-1">จำนวนเงิน</div>
                        </div>
                        <div style={{ width: '50%' }} className="py-1">หมายเหตุ</div>
                    </div>

                    <div className="flex min-h-[124mm]">
                        {/* ฝั่งซ้าย (50%) */}
                        <div style={{ width: '50%' }} className="border-r border-black text-[11.5pt]">
                            <LeftRow label="เงินสดในมือ" amount={cashClosing} bold />
                            <LeftRow label="เช็ค ........................ ฉบับ" />
                            <LeftRow label="ธนาณัติ ...................... ฉบับ" />
                            <LeftRow label="ใบสำคัญรองจ่าย ............ ฉบับ" />
                            <LeftRow
                                label={
                                    <span className="inline-flex items-center gap-1.5">
                                        <span>สัญญาการยืมเงิน {loans.length > 0 ? loans.length : '.....'} ฉบับ</span>
                                        {loans.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setIsLoanModalOpen(true)}
                                                className="print:hidden text-[9pt] px-1.5 py-0 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-400 font-normal"
                                            >
                                                ดูรายละเอียด
                                            </button>
                                        )}
                                    </span>
                                }
                                amount={loanTotal}
                                bold={loanTotal > 0}
                            />
                            <LeftRow label="ใบเบิกเงินเพื่อจ่ายในราชการ ..... ฉบับ" />
                            <LeftRow label={`สมุดคู่ฝากส่วนราชการผู้เบิก ${guaranteeAmt > 0 ? '1' : '.....'} เล่ม (หลักประกันสัญญา)`} amount={guaranteeAmt} />
                            <LeftRow label={`สมุดคู่ฝากธนาคาร ${banks.length} เล่ม`} bold />
                            {banks.map((b, i) => {
                                const secret = localBankMap[b.account_code]
                                const name = showRealBankInfo && secret?.real_account_name ? secret.real_account_name : b.alias_name
                                const accNo = showRealBankInfo && secret?.real_account_no ? ` (${secret.real_account_no})` : ` [${b.account_code}]`
                                return (
                                    <LeftRow
                                        key={i}
                                        label={<span className="pl-2 text-[10.5pt]">{i + 1}. {name}{accNo}</span>}
                                        amount={Number(b.closing || 0)}
                                    />
                                )
                            })}
                        </div>

                        {/* ฝั่งขวา: หมายเหตุอิสระ (50%) */}
                        <div style={{ width: '50%' }} className="p-2 text-[10.5pt] space-y-1.5 leading-tight">
                            {/* 1. ผลนับธนบัตรจริง */}
                            {denom && formatDenomSummary(denom) && (
                                <div className="border-b border-dotted border-gray-400 pb-1">
                                    <span className="font-bold">นับเงินสดจริง: </span>
                                    <span className="break-words">{formatDenomSummary(denom)}</span>
                                </div>
                            )}

                            {/* 2. รายละเอียดเงินสดแยกประเภท (ขีดเส้นใต้ยอดที่เปลี่ยนจากวันก่อนหน้า) */}
                            {cashByFund.length > 0 && (
                                <div className="border-b border-dotted border-gray-400 pb-1">
                                    <div className="font-bold mb-0.5">รายละเอียดเงินสดแยกประเภท:</div>
                                    <div className="grid grid-cols-2 gap-y-0.5" style={{ columnGap: '18px' }}>
                                        {cashByFund.map((f, i) => {
                                            const currCash = Number(f.cash_balance || 0)
                                            const prevCash = prevCashMap.get(f.fund_type) ?? 0
                                            const isChanged = Boolean(prevReport) && Math.abs(currCash - prevCash) > 0.005
                                            return (
                                                <div key={i} className="flex justify-between gap-1.5 min-w-0">
                                                    <span className="truncate">{getFundDisplayName(f.fund_type)}</span>
                                                    <span className={`whitespace-nowrap ${isChanged ? 'underline decoration-black underline-offset-2 font-bold' : ''}`}>
                                                        {fmtNum(currCash)}
                                                    </span>
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* 3. ความเคลื่อนไหวเงินยืม / ถอน-ฝากเฉพาะวันนี้ */}
                            {(todayNewLoans.length > 0 || todaySettleGrouped.length > 0 || todayBankMoves.length > 0) && (
                                <div className="border-b border-dotted border-gray-400 pb-1 space-y-0.5">
                                    {todayNewLoans.map((t: any, i: number) => (
                                        <div key={`nl-${i}`}>• ยืมใหม่ {t.doc_no} ({t.related_person}) {fmtNum(t.amount)}</div>
                                    ))}
                                    {todaySettleGrouped.map((s, i) => {
                                        const totalCleared = s.voucher + s.cash
                                        let breakdown = ''
                                        if (s.voucher > 0 && s.cash > 0) breakdown = ` (ใบสำคัญ ${fmtNum(s.voucher)} + เงินสด ${fmtNum(s.cash)})`
                                        else if (s.voucher > 0) breakdown = ' (ใบสำคัญ)'
                                        else if (s.cash > 0) breakdown = ' (เงินสด)'
                                        return (
                                            <div key={`sl-${i}`}>
                                                • ส่งใช้เงินยืม {s.loanNo} ({s.person}) {fmtNum(totalCleared)}{breakdown}
                                            </div>
                                        )
                                    })}
                                    {todayBankMoves.map((t: any, i: number) => (
                                        <div key={`bm-${i}`}>• {t.trans_type} ({getFundDisplayName(t.fund_type)}) {fmtNum(t.amount)}</div>
                                    ))}
                                </div>
                            )}

                            {/* 4. เงินอุดหนุนทั่วไป */}
                            {subsidyFunds.length > 0 && (
                                <div className="border-b border-dotted border-gray-400 pb-1">
                                    <div className="font-bold mb-0.5">เงินอุดหนุนทั่วไป: ({fmtNum(subsidyTotal)})</div>
                                    {renderTwoColFunds(subsidyFunds)}
                                </div>
                            )}

                            {/* 5. เงินรายได้สถานศึกษา (ปรับยืดหยุ่น: แยกตามบัญชีธนาคาร หรือ แยกตามหมวดระเบียบ) */}
                            {schoolRevenueTotal !== 0 && (
                                <div className="space-y-1">
                                    <div className="font-bold">เงินรายได้สถานศึกษา: ({fmtNum(schoolRevenueTotal)})</div>

                                    {effectiveRevenueMode === 'BY_BANK' ? (
                                        <div className="space-y-1">
                                            {revenueByBankGroups.map(group => {
                                                // หากบัญชีเฉพาะมีเพียง 1 ประเภทเงิน ยุบจบใน 1 บรรทัดเพื่อประหยัดพื้นที่ A4
                                                if (group.items.length === 1) {
                                                    const singleItem = group.items[0]
                                                    const itemLabel = getFundDisplayName(singleItem.fund_type)
                                                    const displayTitle = group.label.includes(itemLabel)
                                                        ? group.label
                                                        : `${group.label} — ${itemLabel}`
                                                    return (
                                                        <div key={group.bankKey} className="flex justify-between gap-2 pl-1 text-[10pt]">
                                                            <span className="font-bold truncate">• {displayTitle}</span>
                                                            <span className="whitespace-nowrap font-bold">{fmtNum(group.total)}</span>
                                                        </div>
                                                    )
                                                }

                                                const subTuition = group.items.filter(f => getGroup(f.fund_type) === 'REV_TUITION')
                                                const subOther = group.items.filter(f => getGroup(f.fund_type) !== 'REV_TUITION')
                                                const useSubSplit = group.items.length > 4 && subTuition.length > 0 && subOther.length > 0

                                                return (
                                                    <div key={group.bankKey} className="pl-1 space-y-0.5">
                                                        <div className="font-bold text-[10pt] text-gray-900">
                                                            • {group.label} ({fmtNum(group.total)})
                                                        </div>
                                                        {useSubSplit ? (
                                                            <div className="pl-1.5 space-y-0.5">
                                                                <div className="italic text-[9.5pt] text-gray-700">บำรุงการศึกษา (ศธ. 2554):</div>
                                                                {renderTwoColFunds(subTuition)}
                                                                <div className="italic text-[9.5pt] text-gray-700 pt-0.5">บริจาคและรายได้อื่น:</div>
                                                                {renderTwoColFunds(subOther)}
                                                            </div>
                                                        ) : (
                                                            <div className="pl-1.5">{renderTwoColFunds(group.items)}</div>
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <div className="space-y-1">
                                            {allRevenueFunds.length <= 4 && revenueSubGroupCount <= 1 ? (
                                                <div className="pl-1">{renderTwoColFunds(allRevenueFunds)}</div>
                                            ) : (
                                                <>
                                                    {tuitionFunds.length > 0 && (
                                                        <div className="pl-1.5">
                                                            <div className="font-bold text-[10pt] text-gray-800">
                                                                เงินบำรุงการศึกษา (ศธ. 2554){revenueSubGroupCount > 1 ? ` (${fmtNum(tuitionTotal)})` : ''}
                                                            </div>
                                                            {renderTwoColFunds(tuitionFunds)}
                                                        </div>
                                                    )}
                                                    {donationFunds.length > 0 && (
                                                        <div className="pl-1.5">
                                                            <div className="font-bold text-[10pt] text-gray-800">
                                                                เงินบริจาค/ระดมทรัพยากร{revenueSubGroupCount > 1 ? ` (${fmtNum(donationTotal)})` : ''}
                                                            </div>
                                                            {renderTwoColFunds(donationFunds)}
                                                        </div>
                                                    )}
                                                    {otherRevFunds.length > 0 && (
                                                        <div className="pl-1.5">
                                                            {revenueSubGroupCount > 1 && (
                                                                <div className="font-bold text-[10pt] text-gray-800">
                                                                    ค่าบำรุงสถานที่และอื่นๆ ({fmtNum(otherRevTotal)})
                                                                </div>
                                                            )}
                                                            {renderTwoColFunds(otherRevFunds)}
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 6. เงินฝากอื่น (ตัดหลักประกันสัญญาออกแล้ว) */}
                            {otherDepositFunds.length > 0 && (
                                <div className="border-t border-dotted border-gray-400 pt-1">
                                    {renderTwoColFunds(otherDepositFunds)}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* แถวรวม */}
                    <div className="flex border-t border-black font-bold bg-gray-100 text-[11.5pt]">
                        <div style={{ width: '50%' }} className="flex border-r border-black">
                            <div style={{ width: '72%' }} className="py-1 px-2 border-r border-black text-right">
                                <span className="text-[10pt] font-normal mr-1.5">({toThaiBahtText(grandTotal)})</span>
                                <span className="whitespace-nowrap">รวม</span>
                            </div>
                            <div style={{ width: '28%' }} className="py-1 px-2 text-right whitespace-nowrap">
                                {fmtNum(grandTotal)}
                            </div>
                        </div>
                        <div style={{ width: '50%' }} className="py-1 px-2 text-[10.5pt] font-normal flex items-center">
                            {showDiffToggle && diffFromPrev !== null && (
                                <span>
                                    {diffFromPrev === 0
                                        ? 'ยอดรวมเท่าเดิมจากวันก่อนหน้า'
                                        : diffFromPrev > 0
                                            ? `เพิ่มขึ้นจากวันก่อนหน้า +${fmtNum(diffFromPrev)} บาท`
                                            : `ลดลงจากวันก่อนหน้า ${fmtNum(diffFromPrev)} บาท`}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {noActivityNote && <div className="text-[11.5pt] font-bold mt-1.5">{noActivityNote}</div>}

                {/* ส่วนลงนาม 3 ชุด */}
                <div className="space-y-3.5 text-[11.5pt] mt-4">
                    {/* ชุดที่ 1: เจ้าหน้าที่การเงิน & ผู้อำนวยการ */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex items-start justify-center">
                            <div className="inline-flex flex-col items-center whitespace-nowrap">
                                <div>ลงชื่อ ................................</div>
                                <div className="mt-0.5">
                                    ({activeSignatories.finance_officer_name.trim() || '................................'})
                                </div>
                            </div>
                            <div className="ml-1.5 whitespace-nowrap">เจ้าหน้าที่การเงิน/ผู้จัดทำรายงาน</div>
                        </div>
                        <div className="flex items-start justify-center">
                            <div className="inline-flex flex-col items-center whitespace-nowrap">
                                <div>ลงชื่อ ................................</div>
                                <div className="mt-0.5">
                                    ({activeSignatories.director_name.trim() || '................................'})
                                </div>
                            </div>
                            <div className="ml-1.5 whitespace-nowrap">ผู้อำนวยการโรงเรียน</div>
                        </div>
                    </div>

                    {/* ชุดที่ 2: คณะกรรมการเก็บรักษาเงิน 3 คน */}
                    <div className="border-t border-gray-400 pt-2">
                        <div className="mb-2.5">
                            คณะกรรมการเก็บรักษาเงินได้ตรวจสอบนับเงินสดและหลักฐานแทนตัวเงินถูกต้องตามรายการข้างต้นแล้ว และได้นำเงินสดเก็บรักษาไว้ในตู้นิรภัยเป็นที่เรียบร้อยแล้ว
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            {activeSignatories.committee.map((member, idx) => (
                                <div key={idx}>
                                    <div>ลงชื่อ .....................................</div>
                                    <div className="mt-0.5">
                                        ({member.name.trim() || '.....................................'})
                                    </div>
                                    <div>{member.role.trim() || 'กรรมการ'}</div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="border-t border-gray-400 pt-2">
                        <div className="mb-2.5">
                            ข้าพเจ้าผู้ได้รับมอบหมายได้รับเงินสดและเอกสารแทนตัวเงินตามรายการข้างต้นแล้ว เมื่อวันที่ ............ เดือน........................ พ.ศ. {reportThaiYear}
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-center">
                            <div className="whitespace-nowrap">ลงชื่อ .............................. ผู้รับเงิน</div>
                            <div className="whitespace-nowrap">ลงชื่อ ............................ หัวหน้าหน่วยงานย่อยผู้มอบหมาย</div>
                        </div>
                    </div>
                </div>
            </div>

            <CashDenominationModal
                isOpen={isDenomOpen}
                onClose={() => setIsDenomOpen(false)}
                targetCash={cashClosing}
                initialValue={denom}
                onSave={handleSaveDenom}
            />

            <OutstandingLoansModal
                isOpen={isLoanModalOpen}
                onClose={() => setIsLoanModalOpen(false)}
                loans={loanModalItems}
                referenceDate={report.report_date}
                title={`สรุปสัญญาการยืมเงินคงค้าง — รายงานวันที่ ${toThaiDate(report.report_date)}`}
            />
            <SignatoriesModal
                isOpen={isSignModalOpen}
                onClose={() => setIsSignModalOpen(false)}
                initialValue={report.signatories || school?.finance_signatories}
                schoolDefault={school?.finance_signatories}
                employees={employees || []}
                onSave={handleSaveSignatories}
            />

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
            
        </div>
    )
}