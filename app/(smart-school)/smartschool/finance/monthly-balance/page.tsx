'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    ClipboardList, Printer, ArrowLeft, Calendar, Download,
    CheckCircle2, AlertTriangle, Eye, EyeOff, FileText, Landmark
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import {
    getMonthlyBalanceSetup,
    getMonthlyFundBalanceReport,
    type ReportDateOption,
    type MonthlyBalanceItem,
    type RevenueSubItem
} from './actions'

const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]

const FISCAL_MONTH_OPTIONS = [
    { value: 10, label: 'ตุลาคม' },
    { value: 11, label: 'พฤศจิกายน' },
    { value: 12, label: 'ธันวาคม' },
    { value: 1, label: 'มกราคม' },
    { value: 2, label: 'กุมภาพันธ์' },
    { value: 3, label: 'มีนาคม' },
    { value: 4, label: 'เมษายน' },
    { value: 5, label: 'พฤษภาคม' },
    { value: 6, label: 'มิถุนายน' },
    { value: 7, label: 'กรกฎาคม' },
    { value: 8, label: 'สิงหาคม' },
    { value: 9, label: 'กันยายน' }
]

const getCurrentThaiFiscalYear = () => {
    const now = new Date()
    return (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543
}

const toThaiFullDate = (dateStr?: string | null) => {
    if (!dateStr) return '....................................'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `${Number(m[3])} ${THAI_MONTHS[Number(m[2]) - 1]} พ.ศ. ${Number(m[1]) + 543}`
}

const fmtAmt = (val?: number | null, blankIfZero = false) => {
    const n = Number(val || 0)
    if (blankIfZero && Math.abs(n) < 0.005) return ''
    return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const buildFundCompositionNote = (item: { cash_balance: number; bank_balance: number; loan_balance: number; amount: number }) => {
    if (Math.abs(item.amount) < 0.005) return ''
    const parts: string[] = []
    if (Math.abs(item.cash_balance) > 0.005) parts.push(`สด ${fmtAmt(item.cash_balance)}`)
    if (Math.abs(item.bank_balance) > 0.005) parts.push(`ฝาก ${fmtAmt(item.bank_balance)}`)
    if (Math.abs(item.loan_balance) > 0.005) parts.push(`ยืม ${fmtAmt(item.loan_balance)}`)
    return parts.join(' / ')
}

export default function MonthlyFundBalancePage() {
    const defaultFY = useMemo(() => getCurrentThaiFiscalYear(), [])
    const fyOptions = useMemo(() => [defaultFY - 2, defaultFY - 1, defaultFY, defaultFY + 1], [defaultFY])

    const [selectMode, setSelectMode] = useState<'BY_REPORT' | 'BY_MONTH'>('BY_REPORT')
    const [fiscalYear, setFiscalYear] = useState(defaultFY)
    const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1)
    const [reportOptions, setReportOptions] = useState<ReportDateOption[]>([])
    const [selectedReportId, setSelectedReportId] = useState<string>('')

    // ตัวเลือกปรับแต่งการพิมพ์ A4
    const [showRevenueSubItems, setShowRevenueSubItems] = useState(true)
    const [showCompositionNotes, setShowCompositionNotes] = useState(false)
    const [showStorageSummary, setShowStorageSummary] = useState(true)
    const [showPreparerSign, setShowPreparerSign] = useState(false)
    const [showZeroCoreRows, setShowZeroCoreRows] = useState(true)
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [guaranteeCountText, setGuaranteeCountText] = useState('')

    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [isLoadingSetup, setIsLoadingSetup] = useState(true)
    const [isLoadingReport, setIsLoadingReport] = useState(false)
    const [data, setData] = useState<any>(null)

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (raw) setLocalBankMap(JSON.parse(raw))
        } catch {
            // ignore
        }

        const init = async () => {
            setIsLoadingSetup(true)
            const res = await getMonthlyBalanceSetup()
            if (res.success && res.data) {
                const list = res.data.reports || []
                setReportOptions(list)
                if (list.length > 0) setSelectedReportId(list[0].id)
            }
            setIsLoadingSetup(false)
        }
        init()
    }, [])

    useEffect(() => {
        if (isLoadingSetup) return
        if (selectMode === 'BY_REPORT' && !selectedReportId) {
            setData(null)
            return
        }

        const load = async () => {
            setIsLoadingReport(true)
            const res = await getMonthlyFundBalanceReport(
                selectMode === 'BY_REPORT'
                    ? { reportId: selectedReportId }
                    : { fiscalYear, month: selectedMonth }
            )
            if (res.success && res.data) setData(res.data)
            setIsLoadingReport(false)
        }
        load()
    }, [isLoadingSetup, selectMode, selectedReportId, fiscalYear, selectedMonth])

    // ส่งออก Excel (.csv)
    const handleExportCsv = () => {
        if (!data?.report) return
        const { sections, totals, storage } = data
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const lines: string[] = [
            ['หมวด/ประเภทเงินคงเหลือ', 'จำนวนเงิน', 'เงินสด', 'เงินฝากธนาคาร', 'ลูกหนี้เงินยืม', 'หมายเหตุ'].map(esc).join(','),
            ['1. เงินงบประมาณ', totals.section1Total.toFixed(2), '', '', '', ''].map(esc).join(',')
        ]
        sections.budgetItems.forEach((item: MonthlyBalanceItem) => {
            lines.push([`  ${item.label}`, item.amount.toFixed(2), item.cash_balance.toFixed(2), item.bank_balance.toFixed(2), item.loan_balance.toFixed(2), ''].map(esc).join(','))
        })
        lines.push(['2. เงินนอกงบประมาณ', '', '', '', '', ''].map(esc).join(','))
        sections.subsidyItems.forEach((item: MonthlyBalanceItem) => {
            lines.push([`  ${item.label}`, item.amount.toFixed(2), item.cash_balance.toFixed(2), item.bank_balance.toFixed(2), item.loan_balance.toFixed(2), ''].map(esc).join(','))
        })
        const rev = sections.revenueSummary
        lines.push([`  ${rev.label}`, rev.amount.toFixed(2), rev.cash_balance.toFixed(2), rev.bank_balance.toFixed(2), rev.loan_balance.toFixed(2), ''].map(esc).join(','))
        if (showRevenueSubItems) {
            sections.revenueSubItems.forEach((sub: RevenueSubItem) => {
                lines.push([`    - ${sub.display_name} (รายการย่อย)`, `(${sub.amount.toFixed(2)})`, sub.cash_balance.toFixed(2), sub.bank_balance.toFixed(2), sub.loan_balance.toFixed(2), 'รวมในยอดรายได้สถานศึกษาด้านบนแล้ว'].map(esc).join(','))
            })
        }
        sections.nonBudgetPostRevenueItems.forEach((item: MonthlyBalanceItem) => {
            lines.push([`  ${item.label}`, item.amount.toFixed(2), item.cash_balance.toFixed(2), item.bank_balance.toFixed(2), item.loan_balance.toFixed(2), ''].map(esc).join(','))
        })
        lines.push(['3. เงินรายได้แผ่นดิน', '', '', '', '', ''].map(esc).join(','))
        sections.treasuryItems.forEach((item: MonthlyBalanceItem) => {
            lines.push([`  ${item.label}`, item.amount.toFixed(2), item.cash_balance.toFixed(2), item.bank_balance.toFixed(2), item.loan_balance.toFixed(2), ''].map(esc).join(','))
        })
        lines.push(['รวมเป็นเงินทั้งสิ้น', totals.grandTotalByFund.toFixed(2), storage.cashClosing.toFixed(2), storage.bankTotal.toFixed(2), storage.loanTotal.toFixed(2), ''].map(esc).join(','))
        lines.push([`เอกสารแทนตัวเงิน: สัญญาการยืมเงิน ${storage.loanCount} ฉบับ`, storage.loanTotal.toFixed(2), '', '', '', 'รวมอยู่ในยอดประเภทเงินข้างต้นแล้ว'].map(esc).join(','))

        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `รายงานประเภทเงินคงเหลือ-${data.report.report_date}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        padding: '12mm 15mm',
        fontSize: '14pt',
        lineHeight: 1.25
    }

    const report = data?.report || null
    const school = data?.school || null
    const sections = data?.sections || null
    const totals = data?.totals || null
    const storage = data?.storage || null
    const sig = school?.finance_signatories || null

    const diffFromPrev =
        data?.prevGrandTotal !== null && data?.prevGrandTotal !== undefined && totals
            ? Number((totals.grandTotalByFund - data.prevGrandTotal).toFixed(2))
            : null

    const isReconciled = storage ? Math.abs(storage.reconcileDiff) < 0.01 : true

    const renderFundRow = (item: MonthlyBalanceItem, customLabel?: string) => {
        if (!showZeroCoreRows && Math.abs(item.amount) < 0.005 && item.isCoreRow) {
            return null
        }
        const isZero = Math.abs(item.amount) < 0.005
        const noteText = showCompositionNotes ? buildFundCompositionNote(item) : ''

        return (
            <tr key={item.key}>
                <td className="border border-black w-[34px]"></td>
                <td className="border border-black py-1 px-2">{customLabel || item.label}</td>
                <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                    {isZero ? (item.key === 'GUARANTEE' || item.key === 'WITHHOLDING_TAX' || item.key === 'LOCAL_GOV' ? '' : '0.00') : fmtAmt(item.amount)}
                </td>
                <td className="border border-black py-1 px-2 text-[11pt] text-gray-800">
                    {noteText}
                </td>
            </tr>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= TOOLBAR & KPI (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[210mm] mx-auto space-y-4 mb-5 print:hidden">
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300 hover:text-[#98FB98] hover:underline transition-colors mb-1 print:hidden"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>กลับหน้าหลัก SmartSchool</span>
                        </Link>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-lg font-bold text-[#98FB98] flex items-center gap-2">
                            <ClipboardList className="w-5 h-5" /> รายงานประเภทเงินคงเหลือ (รายเดือน)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            สรุปยอดเงินคงเหลือแยกตามประเภทเงิน (เงินงบประมาณ / นอกงบประมาณ / รายได้แผ่นดิน) จากรายงานประจำวันอัตโนมัติ
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            disabled={!report}
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                            <Download className="w-4 h-4" /> ส่งออก Excel (.csv)
                        </button>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'
                                }`}
                        >
                            {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                        </button>
                        <button
                            type="button"
                            disabled={!report}
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ A4
                        </button>
                    </div>
                </div>

                {/* แถบเลือกงวดรายงาน + ตัวเลือกปรับแต่งหน้ากระดาษ */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="w-44">
                            <label className="text-teal-300 font-bold block mb-1 flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" /> วิธีเลือกงวด
                            </label>
                            <select
                                value={selectMode}
                                onChange={e => setSelectMode(e.target.value as 'BY_REPORT' | 'BY_MONTH')}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-2.5 py-2 text-white font-bold"
                            >
                                <option value="BY_REPORT">เลือกจากวันปิดรายงาน</option>
                                <option value="BY_MONTH">เลือกตามเดือน/ปีงบฯ</option>
                            </select>
                        </div>

                        {selectMode === 'BY_REPORT' ? (
                            <div className="flex-1 min-w-[230px]">
                                <label className="text-gray-300 block mb-1">รายงานเงินคงเหลือประจำวัน ณ วันที่:</label>
                                <select
                                    value={selectedReportId}
                                    onChange={e => setSelectedReportId(e.target.value)}
                                    disabled={isLoadingSetup || reportOptions.length === 0}
                                    className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                                >
                                    {reportOptions.length === 0 ? (
                                        <option value="">-- ยังไม่มีรายงานประจำวัน --</option>
                                    ) : (
                                        reportOptions.map(opt => (
                                            <option key={opt.id} value={opt.id}>
                                                {toThaiFullDate(opt.report_date)}
                                                {opt.is_opening_balance ? ' (ยอดยกมาตั้งต้น)' : opt.is_verified ? ' ✓ ตรวจแล้ว' : ''}
                                            </option>
                                        ))
                                    )}
                                </select>
                            </div>
                        ) : (
                            <>
                                <div className="w-36">
                                    <label className="text-gray-300 block mb-1">ปีงบประมาณ</label>
                                    <select
                                        value={fiscalYear}
                                        onChange={e => setFiscalYear(Number(e.target.value))}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-2 text-white font-bold"
                                    >
                                        {fyOptions.map(fy => (
                                            <option key={fy} value={fy}>ปีงบฯ {fy}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="w-40">
                                    <label className="text-gray-300 block mb-1">ประจำเดือน</label>
                                    <select
                                        value={selectedMonth}
                                        onChange={e => setSelectedMonth(Number(e.target.value))}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-2 text-white font-bold"
                                    >
                                        {FISCAL_MONTH_OPTIONS.map(m => (
                                            <option key={m.value} value={m.value}>{m.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </>
                        )}

                        <div className="w-40">
                            <label className="text-amber-300 block mb-1">จำนวนประกันสัญญา (รายการ)</label>
                            <input
                                type="text"
                                value={guaranteeCountText}
                                onChange={e => setGuaranteeCountText(e.target.value)}
                                placeholder="เว้นว่าง = จุดไข่ปลา"
                                className="w-full bg-[#0B1528] border border-amber-500/50 rounded-lg px-2.5 py-2 text-amber-200"
                            />
                        </div>
                    </div>

                    {/* ตัวเลือกสลับการแสดงผลบนหน้าพิมพ์ A4 */}
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-700/80">
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showRevenueSubItems} onChange={e => setShowRevenueSubItems(e.target.checked)} className="accent-teal-400" />
                            <span>แตกย่อยเงินรายได้สถานศึกษา</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showCompositionNotes} onChange={e => setShowCompositionNotes(e.target.checked)} className="accent-teal-400" />
                            <span>แสดง สด/ฝาก/ยืม ในหมายเหตุ</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showStorageSummary} onChange={e => setShowStorageSummary(e.target.checked)} className="accent-teal-400" />
                            <span>แสดงสรุปเก็บรักษาเงินท้ายตาราง</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showPreparerSign} onChange={e => setShowPreparerSign(e.target.checked)} className="accent-teal-400" />
                            <span>แสดงช่องลงนามผู้จัดทำ</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showZeroCoreRows} onChange={e => setShowZeroCoreRows(e.target.checked)} className="accent-teal-400" />
                            <span>คงรายการมาตรฐานที่ยอด 0</span>
                        </label>
                        {showStorageSummary && (
                            <button
                                type="button"
                                onClick={() => setShowRealBankInfo(p => !p)}
                                className={`px-2.5 py-1.5 rounded-lg font-bold border flex items-center gap-1 ${showRealBankInfo ? 'bg-teal-800 border-teal-400' : 'bg-[#0B1528] border-amber-500/50 text-amber-300'
                                    }`}
                            >
                                {showRealBankInfo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                                {showRealBankInfo ? 'สวมชื่อบัญชีจริง' : 'แสดงรหัสแทน'}
                            </button>
                        )}
                    </div>
                </div>

                {/* แถบตรวจสมดุล (รวมประเภทเงิน vs เงินสด+ธนาคาร+เงินยืม) */}
                {report && totals && storage && (
                    <div
                        className={`rounded-xl px-4 py-3 border flex flex-wrap justify-between items-center gap-2 text-xs ${isReconciled
                                ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'
                                : 'bg-amber-950/60 border-amber-500/60 text-amber-200'
                            }`}
                    >
                        <div className="flex items-center gap-2 font-bold">
                            {isReconciled ? (
                                <>
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    ยอดรวมประเภทเงินตรงกับยอดเก็บรักษาเงินจริง (สด + ฝาก + ยืม) ครบถ้วน
                                </>
                            ) : (
                                <>
                                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                                    พบผลต่างระหว่างรวมประเภทเงินกับยอดเก็บรักษาเงิน {fmtAmt(storage.reconcileDiff)} บาท
                                </>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-3 font-mono">
                            <span>รวมทั้งสิ้น: <strong className="text-white">{fmtAmt(totals.grandTotalByFund)} ฿</strong></span>
                            {diffFromPrev !== null && (
                                <span className={diffFromPrev >= 0 ? 'text-emerald-300' : 'text-amber-300'}>
                                    เทียบงวดก่อน: {diffFromPrev >= 0 ? '+' : ''}{fmtAmt(diffFromPrev)} ฿
                                </span>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* ================= หน้ากระดาษ A4 แนวตั้ง ================= */}
            <div className="bg-white text-black w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={pageStyle}>
                {isLoadingSetup || isLoadingReport ? (
                    <div className="py-20 text-center text-teal-700 font-bold text-base font-sans">
                        กำลังประมวลผลรายงานประเภทเงินคงเหลือ...
                    </div>
                ) : !report || !sections || !totals || !storage ? (
                    <div className="py-20 text-center text-gray-500 space-y-2 font-sans text-sm">
                        <FileText className="w-10 h-10 mx-auto text-gray-400" />
                        <div>{data?.message || 'ยังไม่มีข้อมูลรายงานเงินคงเหลือประจำวันในช่วงเวลาที่เลือก'}</div>
                        <Link href="/smartschool/finance/daily-report" className="inline-block text-blue-600 underline">
                            ไปสร้างรายงานเงินคงเหลือประจำวันก่อน
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* หัวรายงาน 3 บรรทัด */}
                        <div className="text-center space-y-0.5 mb-3">
                            <div className="font-bold text-[17pt]">รายงานประเภทเงินคงเหลือ</div>
                            <div className="font-bold text-[15pt]">
                                {school?.name}
                                {school?.educational_service_area ? ` ${school.educational_service_area}` : ''}
                            </div>
                            <div className="text-[14pt]">ณ วันที่ {toThaiFullDate(report.report_date)}</div>
                        </div>

                        {/* ตารางหลักตรงตามแบบฟอร์ม */}
                        <table className="w-full border-collapse border border-black text-[13pt] leading-snug">
                            <thead>
                                <tr className="bg-gray-100 text-center font-bold">
                                    <th colSpan={2} className="border border-black py-1.5 px-2">ประเภทเงินคงเหลือ</th>
                                    <th className="border border-black py-1.5 px-2 w-[23%]">จำนวนเงิน</th>
                                    <th className="border border-black py-1.5 px-2 w-[24%]">หมายเหตุ</th>
                                </tr>
                            </thead>

                            <tbody>
                                {/* 1. เงินงบประมาณ */}
                                <tr className="font-bold bg-gray-50/60">
                                    <td colSpan={2} className="border border-black py-1 px-2">1. เงินงบประมาณ</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                                        {totals.section1Total !== 0 ? fmtAmt(totals.section1Total) : ''}
                                    </td>
                                    <td className="border border-black py-1 px-2"></td>
                                </tr>
                                {sections.budgetItems.map((item: MonthlyBalanceItem) => renderFundRow(item))}

                                {/* 2. เงินนอกงบประมาณ */}
                                <tr className="font-bold bg-gray-50/60">
                                    <td colSpan={2} className="border border-black py-1 px-2">2. เงินนอกงบประมาณ</td>
                                    <td className="border border-black py-1 px-2"></td>
                                    <td className="border border-black py-1 px-2"></td>
                                </tr>

                                {/* 2.1 เงินอุดหนุน */}
                                {sections.subsidyItems.map((item: MonthlyBalanceItem) => renderFundRow(item))}

                                {/* 2.2 เงินรายได้สถานศึกษา (รวมทุกประเภทย่อย) */}
                                <tr className="font-bold">
                                    <td className="border border-black w-[34px]"></td>
                                    <td className="border border-black py-1 px-2">
                                        {sections.revenueSummary.label}
                                    </td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                                        {fmtAmt(sections.revenueSummary.amount)}
                                    </td>
                                    <td className="border border-black py-1 px-2 text-[11pt] font-normal text-gray-800">
                                        {showCompositionNotes ? buildFundCompositionNote(sections.revenueSummary) : ''}
                                    </td>
                                </tr>

                                {/* รายการย่อยใต้เงินรายได้สถานศึกษา (แสดงยอดในวงเล็บเพื่อไม่ให้นับซ้ำ) */}
                                {showRevenueSubItems &&
                                    sections.revenueSubItems.length > 0 &&
                                    sections.revenueSubItems.map((sub: RevenueSubItem) => (
                                        <tr key={`rev-sub-${sub.fund_type}`} className="text-[12pt] text-gray-800">
                                            <td className="border border-black w-[34px]"></td>
                                            <td className="border border-black py-0.5 pl-6 pr-2">
                                                – {sub.display_name}
                                            </td>
                                            <td className="border border-black py-0.5 px-2 text-right whitespace-nowrap text-gray-700">
                                                ({fmtAmt(sub.amount)})
                                            </td>
                                            <td className="border border-black py-0.5 px-2 text-[10.5pt] text-gray-700">
                                                {showCompositionNotes ? buildFundCompositionNote(sub) : ''}
                                            </td>
                                        </tr>
                                    ))}

                                {/* 2.3 อปท., กสศ., กยศ., เงินฝากอื่น, ประกันสัญญา, ภาษีหัก ณ ที่จ่าย */}
                                {sections.nonBudgetPostRevenueItems.map((item: MonthlyBalanceItem) => {
                                    if (item.key === 'GUARANTEE') {
                                        const countDisplay = guaranteeCountText.trim()
                                            ? `${guaranteeCountText.trim()} รายการ`
                                            : '.................. รายการ'
                                        return renderFundRow(item, `เงินประกันสัญญา ${countDisplay}`)
                                    }
                                    return renderFundRow(item)
                                })}

                                {/* 3. เงินรายได้แผ่นดิน */}
                                <tr className="font-bold bg-gray-50/60">
                                    <td colSpan={2} className="border border-black py-1 px-2">3. เงินรายได้แผ่นดิน</td>
                                    <td className="border border-black py-1 px-2"></td>
                                    <td className="border border-black py-1 px-2"></td>
                                </tr>
                                {sections.treasuryItems.map((item: MonthlyBalanceItem) => renderFundRow(item))}

                                {/* แถวรวมเป็นเงินทั้งสิ้น */}
                                <tr className="font-bold bg-gray-100 text-[13.5pt]">
                                    <td colSpan={2} className="border border-black py-1.5 px-2 text-center">
                                        รวมเป็นเงินทั้งสิ้น
                                    </td>
                                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap underline decoration-double">
                                        {fmtAmt(totals.grandTotalByFund)}
                                    </td>
                                    <td className="border border-black py-1.5 px-2"></td>
                                </tr>

                                {/* เอกสารแทนตัวเงิน */}
                                <tr className="font-bold bg-gray-50/60">
                                    <td colSpan={2} className="border border-black py-1 px-2">เอกสารแทนตัวเงิน</td>
                                    <td className="border border-black py-1 px-2"></td>
                                    <td className="border border-black py-1 px-2"></td>
                                </tr>
                                <tr>
                                    <td className="border border-black w-[34px]"></td>
                                    <td className="border border-black py-1 px-2">
                                        สัญญาการยืมเงิน {storage.loanCount > 0 ? storage.loanCount : '.....'} ฉบับ
                                    </td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                                        {storage.loanTotal > 0 ? `(${fmtAmt(storage.loanTotal)})` : ''}
                                    </td>
                                    <td className="border border-black py-1 px-2 text-[11pt] text-gray-800">
                                        {storage.loanTotal > 0 ? 'รวมในยอดประเภทเงินข้างต้นแล้ว' : ''}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* กล่องสรุปการเก็บรักษาเงินท้ายตาราง (เลือกเปิด/ปิดได้) */}
                        {showStorageSummary && (
                            <div className="mt-3 border border-black p-2.5 text-[11.5pt] leading-tight break-inside-avoid">
                                <div className="font-bold mb-1">
                                    สรุปการเก็บรักษาเงิน ณ วันที่ {toThaiFullDate(report.report_date)} (กระทบยอดรวม {fmtAmt(storage.storageTotal)} บาท):
                                </div>
                                <div className="grid grid-cols-2 gap-x-6 gap-y-0.5">
                                    <div className="flex justify-between">
                                        <span>• เงินสดในมือ</span>
                                        <span className="whitespace-nowrap">{fmtAmt(storage.cashClosing)} บาท</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span>• สัญญาการยืมเงิน ({storage.loanCount} ฉบับ)</span>
                                        <span className="whitespace-nowrap">{fmtAmt(storage.loanTotal)} บาท</span>
                                    </div>
                                    {storage.banks.map((b: any, i: number) => {
                                        const secret = localBankMap[b.account_code]
                                        const bankLabel = showRealBankInfo && secret?.real_account_name
                                            ? secret.real_account_name
                                            : b.alias_name
                                        return (
                                            <div key={i} className="flex justify-between gap-2 min-w-0">
                                                <span className="truncate">• บช.{bankLabel}</span>
                                                <span className="whitespace-nowrap">{fmtAmt(b.closing)} บาท</span>
                                            </div>
                                        )
                                    })}
                                    {storage.treasuryDeposit > 0 && (
                                        <div className="flex justify-between">
                                            <span>• ฝากส่วนราชการผู้เบิก (ประกันสัญญา)</span>
                                            <span className="whitespace-nowrap">{fmtAmt(storage.treasuryDeposit)} บาท</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* คำรับรองและส่วนลงนาม */}
                        <div className="mt-6 space-y-6 text-[13.5pt] break-inside-avoid">
                            <div className="pl-10">
                                ขอรับรองว่า จำนวนเงินคงเหลือ ณ วันที่ {toThaiFullDate(report.report_date)} ทุกประเภท ถูกต้อง
                            </div>

                            {showPreparerSign ? (
                                <div className="grid grid-cols-2 gap-8 text-center pt-2">
                                    <div className="space-y-1">
                                        <div>ลงชื่อ...............................................</div>
                                        <div>({sig?.finance_officer_name?.trim() || '...............................................'})</div>
                                        <div>เจ้าหน้าที่การเงินและบัญชี</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div>ลงชื่อ...............................................</div>
                                        <div>({sig?.director_name?.trim() || '...............................................'})</div>
                                        <div>ผู้อำนวยการ{school?.name || 'โรงเรียน'}</div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex justify-end pt-2 pr-6">
                                    <div className="text-center space-y-1 min-w-[230px]">
                                        <div>ลงชื่อ...............................................</div>
                                        <div>({sig?.director_name?.trim() || '...............................................'})</div>
                                        <div>ผู้อำนวยการ{school?.name || 'โรงเรียน'}</div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}