'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    FileSpreadsheet, Printer, ArrowLeft, BookOpen, Layers,
    Filter, Download, RotateCcw, Calendar, SlidersHorizontal, FileBarChart2
} from 'lucide-react'
import {
    getSchoolRevenueReceiptLedger,
    type PeriodMode,
    type RevenueColumnKey,
    type RevenueLedgerRow
} from './actions'

const LOCAL_OVERRIDE_KEY = 'niivaa_revenue_ledger_col_override_v1'
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const REVENUE_COLUMNS: Array<{ key: RevenueColumnKey; shortLabel: string; groupLabel: string }> = [
    { key: 'state_property', shortLabel: 'ผลประโยชน์จากที่ราชพัสดุ', groupLabel: 'ที่ราชพัสดุ' },
    { key: 'study_leave_fine', shortLabel: 'เบี้ยปรับลาศึกษา', groupLabel: 'เบี้ยปรับลาศึกษา' },
    { key: 'procurement_fine', shortLabel: 'เบี้ยปรับซื้อ/จ้าง', groupLabel: 'เบี้ยปรับซื้อ/จ้าง' },
    { key: 'donation_specific', shortLabel: 'ผู้มอบให้ (ชัดแจ้ง)', groupLabel: 'บริจาคชัดแจ้ง' },
    { key: 'donation_general', shortLabel: 'ผู้มอบให้ (ไม่ชัดแจ้ง)', groupLabel: 'บริจาคไม่ชัดแจ้ง' },
    { key: 'tuition_fundraising', shortLabel: 'เงินระดมฯ / เงิน บกศ.', groupLabel: 'ระดมฯ / บกศ.' },
    { key: 'other_revenue', shortLabel: 'รายได้อื่นๆ', groupLabel: 'รายได้อื่นๆ' }
]

const getDefaultAcademicYear = () => {
    const now = new Date()
    const y = now.getFullYear()
    const m = now.getMonth() + 1
    // หลัง 15 พ.ค. นับเป็นปีการศึกษาปัจจุบัน, ก่อนกลาง พ.ค. ยังเป็นปีการศึกษาก่อนหน้า
    return (m > 5 || (m === 5 && now.getDate() >= 16) ? y : y - 1) + 543
}

const fmtAmt = (val?: number | null, showZero = false) => {
    if (val === null || val === undefined) return ''
    const n = Number(val)
    if (Math.abs(n) < 0.005 && !showZero) return ''
    return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `${Number(m[3])} ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
}

export default function SchoolRevenueReceiptLedgerPage() {
    const defaultYear = useMemo(() => getDefaultAcademicYear(), [])
    const yearOptions = useMemo(() => [defaultYear - 2, defaultYear - 1, defaultYear, defaultYear + 1], [defaultYear])

    const [periodMode, setPeriodMode] = useState<PeriodMode>('ACADEMIC_YEAR')
    const [thaiYear, setThaiYear] = useState<number>(defaultYear)
    const [customStart, setCustomStart] = useState<string>(() => `${defaultYear - 543}-05-16`)
    const [customEnd, setCustomEnd] = useState<string>(() => `${defaultYear - 543 + 1}-05-15`)
    const [onlyClosedReports, setOnlyClosedReports] = useState(false)

    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [showNoteText, setShowNoteText] = useState(true)
    const [enableColAdjust, setEnableColAdjust] = useState(false)
    const [colOverrides, setColOverrides] = useState<Record<string, RevenueColumnKey>>({})

    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_OVERRIDE_KEY)
            if (raw) setColOverrides(JSON.parse(raw))
        } catch {
            // ignore
        }
    }, [])

    useEffect(() => {
        const load = async () => {
            setIsLoading(true)
            const res = await getSchoolRevenueReceiptLedger({
                periodMode,
                thaiYear,
                customStart,
                customEnd,
                onlyClosedReports
            })
            if (res.success && res.data) setData(res.data)
            setIsLoading(false)
        }
        load()
    }, [periodMode, thaiYear, customStart, customEnd, onlyClosedReports])

    const handleOverrideColumn = (txId: string, autoCol: RevenueColumnKey, nextCol: RevenueColumnKey) => {
        const next = { ...colOverrides }
        if (nextCol === autoCol) delete next[txId]
        else next[txId] = nextCol
        setColOverrides(next)
        try {
            localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(next))
        } catch {
            // ignore
        }
    }

    const handleResetOverrides = () => {
        if (!confirm('ล้างการย้ายช่องด้วยตนเองทั้งหมดกลับไปใช้การจัดกลุ่มอัตโนมัติใช่หรือไม่?')) return
        setColOverrides({})
        try {
            localStorage.removeItem(LOCAL_OVERRIDE_KEY)
        } catch {
            // ignore
        }
    }

    const rows: RevenueLedgerRow[] = data?.rows || []

    // ประมวลผลช่องจริงและยอดรวมทั้ง 7 คอลัมน์
    const computed = useMemo(() => {
        const totals: Record<RevenueColumnKey, number> = {
            state_property: 0,
            study_leave_fine: 0,
            procurement_fine: 0,
            donation_specific: 0,
            donation_general: 0,
            tuition_fundraising: 0,
            other_revenue: 0
        }
        let grandTotal = 0

        const items = rows.map(row => {
            const activeCol: RevenueColumnKey = colOverrides[row.id] || row.auto_column
            totals[activeCol] = Number((totals[activeCol] + row.amount).toFixed(2))
            grandTotal = Number((grandTotal + row.amount).toFixed(2))
            return { ...row, activeCol }
        })

        const yearsPresent = Array.from(new Set(items.map(r => r.buddhist_year))).sort((a, b) => a - b)
        const yearHeaderLabel =
            yearsPresent.length === 0
                ? `พ.ศ. ${thaiYear}`
                : yearsPresent.length === 1
                    ? `พ.ศ. ${yearsPresent[0]}`
                    : `พ.ศ. ${yearsPresent[0]}–${String(yearsPresent[yearsPresent.length - 1]).slice(-2)}`

        return { items, totals, grandTotal, yearHeaderLabel }
    }, [rows, colOverrides, thaiYear])

    const overrideCount = Object.keys(colOverrides).length

    // ส่งออกไฟล์ CSV (UTF-8 BOM เปิดใน Excel ภาษาไทยไม่เพี้ยน)
    const handleExportCsv = () => {
        const headers = [
            'พ.ศ.', 'เดือน', 'วันที่', 'ที่เอกสาร', 'รายการ',
            'ผลประโยชน์จากที่ราชพัสดุ', 'เบี้ยปรับลาศึกษา', 'เบี้ยปรับซื้อ/จ้าง',
            'เงินที่มีผู้มอบให้ (ระบุชัดแจ้ง)', 'เงินที่มีผู้มอบให้ (ระบุไม่ชัดแจ้ง)',
            'เงินระดมฯ เงิน บกศ.', 'รายได้อื่นๆ', 'รวม', 'หมายเหตุ'
        ]
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`

        const lines = [
            headers.map(esc).join(','),
            ...computed.items.map(r => [
                r.buddhist_year,
                THAI_SHORT_MONTHS[r.month_num - 1] || '',
                r.day_num,
                r.doc_no,
                r.description,
                r.activeCol === 'state_property' ? r.amount.toFixed(2) : '',
                r.activeCol === 'study_leave_fine' ? r.amount.toFixed(2) : '',
                r.activeCol === 'procurement_fine' ? r.amount.toFixed(2) : '',
                r.activeCol === 'donation_specific' ? r.amount.toFixed(2) : '',
                r.activeCol === 'donation_general' ? r.amount.toFixed(2) : '',
                r.activeCol === 'tuition_fundraising' ? r.amount.toFixed(2) : '',
                r.activeCol === 'other_revenue' ? r.amount.toFixed(2) : '',
                r.amount.toFixed(2),
                showNoteText ? r.note : ''
            ].map(esc).join(',')),
            [
                '', '', '', '', 'รวมทั้งสิ้น',
                computed.totals.state_property.toFixed(2),
                computed.totals.study_leave_fine.toFixed(2),
                computed.totals.procurement_fine.toFixed(2),
                computed.totals.donation_specific.toFixed(2),
                computed.totals.donation_general.toFixed(2),
                computed.totals.tuition_fundraising.toFixed(2),
                computed.totals.other_revenue.toFixed(2),
                computed.grandTotal.toFixed(2),
                ''
            ].map(esc).join(',')
        ]

        const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `ทะเบียนคุมรายรับเงินรายได้สถานศึกษา-${thaiYear}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    const fontStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif"
    }

    const sig = data?.school?.finance_signatories || null

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แถบเครื่องมือ & KPI (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[1440px] mx-auto space-y-4 mb-5 print:hidden">
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <FileSpreadsheet className="w-5 h-5" /> ทะเบียนคุมรายรับเงินรายได้สถานศึกษา (ศธ 04012/143)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ดึงรายการรับเงินรายได้สถานศึกษาและจำแนกเข้า 7 ช่องรายรับตามหนังสือ ศธ 04012/143 ลว 15 มี.ค. 2550 อัตโนมัติ
                        </p>
                        <Link
                            href="/smartschool/finance/revenue-report"
                            className="px-3 py-2 bg-cyan-700 hover:bg-cyan-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <FileBarChart2 className="w-4 h-4" /> รายงานรับ–จ่ายเงินรายได้ฯ
                        </Link>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Link href="/smartschool/finance/ledgers" className="px-3 py-2 bg-teal-800 hover:bg-teal-700 rounded-lg font-bold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" /> ทะเบียนคุมเงินนอกฯ
                        </Link>
                        <Link href="/smartschool/finance/fund-types" className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Layers className="w-4 h-4" /> ผังประเภทเงิน
                        </Link>
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            disabled={computed.items.length === 0}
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
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ A4 แนวนอน
                        </button>
                    </div>
                </div>

                {/* แถบตัวกรองช่วงเวลาและตัวช่วยปรับช่อง */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs">
                    <div className="w-52">
                        <label className="text-teal-300 font-bold block mb-1 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" /> รูปแบบงวดรายงาน
                        </label>
                        <select
                            value={periodMode}
                            onChange={e => setPeriodMode(e.target.value as PeriodMode)}
                            className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                        >
                            <option value="ACADEMIC_YEAR">ปีการศึกษา (16 พ.ค. – 15 พ.ค.)</option>
                            <option value="FISCAL_YEAR">ปีงบประมาณ (1 ต.ค. – 30 ก.ย.)</option>
                            <option value="CUSTOM">กำหนดช่วงวันที่เอง</option>
                        </select>
                    </div>

                    {periodMode !== 'CUSTOM' ? (
                        <div className="w-44">
                            <label className="text-gray-300 block mb-1">
                                {periodMode === 'ACADEMIC_YEAR' ? 'ปีการศึกษา (พ.ศ.)' : 'ปีงบประมาณ (พ.ศ.)'}
                            </label>
                            <select
                                value={thaiYear}
                                onChange={e => setThaiYear(Number(e.target.value))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white font-bold"
                            >
                                {yearOptions.map(y => (
                                    <option key={y} value={y}>
                                        {periodMode === 'ACADEMIC_YEAR' ? `ปีการศึกษา ${y}` : `ปีงบประมาณ ${y}`}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : (
                        <>
                            <div className="w-40">
                                <label className="text-gray-300 block mb-1">ตั้งแต่วันที่</label>
                                <input
                                    type="date"
                                    value={customStart}
                                    onChange={e => setCustomStart(e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-2 text-white"
                                />
                            </div>
                            <div className="w-40">
                                <label className="text-gray-300 block mb-1">ถึงวันที่</label>
                                <input
                                    type="date"
                                    value={customEnd}
                                    onChange={e => setCustomEnd(e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-2 text-white"
                                />
                            </div>
                        </>
                    )}

                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={onlyClosedReports}
                            onChange={e => setOnlyClosedReports(e.target.checked)}
                            className="accent-teal-400"
                        />
                        <Filter className="w-3.5 h-3.5 text-amber-300" />
                        <span>เฉพาะวันที่ปิดรายงานแล้ว</span>
                    </label>

                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={showNoteText}
                            onChange={e => setShowNoteText(e.target.checked)}
                            className="accent-teal-400"
                        />
                        <span>แสดงผู้มอบ/ประเภทในหมายเหตุ</span>
                    </label>

                    <button
                        type="button"
                        onClick={() => setEnableColAdjust(p => !p)}
                        className={`px-3 py-2 rounded-lg font-bold border flex items-center gap-1.5 ${enableColAdjust
                                ? 'bg-amber-600 border-amber-300 text-white'
                                : 'bg-[#0B1528] border-amber-500/50 text-amber-200'
                            }`}
                    >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        {enableColAdjust ? 'ปิดโหมดย้ายช่อง' : 'ปรับย้ายช่องรายบรรทัด'}
                    </button>

                    {overrideCount > 0 && (
                        <button
                            type="button"
                            onClick={handleResetOverrides}
                            className="px-3 py-2 bg-red-900/70 hover:bg-red-800 border border-red-500/50 rounded-lg font-bold flex items-center gap-1"
                        >
                            <RotateCcw className="w-3.5 h-3.5" /> รีเซ็ตย้ายช่อง ({overrideCount})
                        </button>
                    )}

                    {data && (
                        <div className="ml-auto text-[11px] text-gray-300">
                            ช่วงข้อมูล: <strong className="text-teal-300">{toThaiShortDate(data.startDate)} – {toThaiShortDate(data.endDate)}</strong> ({computed.items.length} รายการ)
                        </div>
                    )}
                </div>

                {/* KPI สรุปรวมแยกตามกลุ่มรายรับ */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                    <div className="bg-[#002B49] border border-[#98FB98]/70 rounded-xl p-3">
                        <div className="text-[#98FB98]">รายรับเงินรายได้สถานศึกษารวม</div>
                        <div className="text-lg font-mono font-bold text-[#98FB98] mt-0.5">
                            {fmtAmt(computed.grandTotal, true)} ฿
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-3">
                        <div className="text-teal-300">ที่ราชพัสดุ + เบี้ยปรับ (3 ช่อง)</div>
                        <div className="text-base font-mono font-bold text-white mt-0.5">
                            {fmtAmt(
                                computed.totals.state_property +
                                computed.totals.study_leave_fine +
                                computed.totals.procurement_fine,
                                true
                            )} ฿
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-3">
                        <div className="text-amber-300">เงินที่มีผู้มอบให้ (ชัดแจ้ง / ไม่ชัดแจ้ง)</div>
                        <div className="text-sm font-mono font-bold text-amber-200 mt-0.5">
                            {fmtAmt(computed.totals.donation_specific, true)} / {fmtAmt(computed.totals.donation_general, true)}
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-sky-500/50 rounded-xl p-3">
                        <div className="text-sky-300">เงินระดมฯ / เงิน บกศ.</div>
                        <div className="text-base font-mono font-bold text-sky-200 mt-0.5">
                            {fmtAmt(computed.totals.tuition_fundraising, true)} ฿
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-purple-500/50 rounded-xl p-3">
                        <div className="text-purple-300">รายได้อื่นๆ (จำหน่าย/สถานที่/ดอกเบี้ย)</div>
                        <div className="text-base font-mono font-bold text-purple-200 mt-0.5">
                            {fmtAmt(computed.totals.other_revenue, true)} ฿
                        </div>
                    </div>
                </div>
            </div>

            {/* ================= กระดาษทะเบียนคุมรายรับเงินรายได้สถานศึกษา (A4 แนวนอน) ================= */}
            <div className="max-w-[1440px] mx-auto bg-white text-black rounded-xl shadow-2xl overflow-x-auto print:max-w-none print:rounded-none print:shadow-none print:overflow-visible">
                {isLoading ? (
                    <div className="p-12 text-center text-teal-700 font-bold">กำลังประมวลผลทะเบียนคุมรายรับเงินรายได้สถานศึกษา...</div>
                ) : !data ? (
                    <div className="p-12 text-center text-gray-500">ไม่พบข้อมูลโรงเรียน</div>
                ) : (
                    <div className="min-w-[1120px] print:min-w-0 p-5 print:p-[8mm_9mm]" style={fontStyle}>
                        {/* หัวทะเบียนคุมตามหนังสือ ศธ 04012/143 */}
                        <div className="text-center mb-2 leading-snug">
                            <div className="text-[16.5pt] font-bold">
                                ทะเบียนคุมรายรับเงินรายได้สถานศึกษา &nbsp;{data.periodLabel}
                            </div>
                            <div className="text-[12.5pt]">
                                ส่วนราชการ <span className="font-bold">{data.school?.name}</span>
                                {data.school?.educational_service_area ? ` ${data.school.educational_service_area}` : ''}
                                {periodMode === 'CUSTOM' && (
                                    <span> ({toThaiShortDate(data.startDate)} – {toThaiShortDate(data.endDate)})</span>
                                )}
                            </div>
                        </div>

                        {/* ตาราง 13 คอลัมน์ ตามแบบฟอร์ม ศธ 04012/143 */}
                        <table className="w-full border-collapse border border-black text-[11pt] leading-tight">
                            <thead>
                                <tr className="bg-gray-100 text-center font-bold">
                                    <th colSpan={2} className="border border-black py-1 px-1">
                                        {computed.yearHeaderLabel}
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[96px]">
                                        ที่เอกสาร
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-2">
                                        รายการ
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[74px]">
                                        ผลประโยชน์<br />จากที่ราชพัสดุ
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[68px]">
                                        เบี้ยปรับ<br />ลาศึกษา
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[68px]">
                                        เบี้ยปรับ<br />ซื้อ/จ้าง
                                    </th>
                                    <th colSpan={2} className="border border-black py-1 px-1">
                                        เงินที่มีผู้มอบให้
                                    </th>
                                    <th colSpan={2} className="border border-black py-1 px-1">
                                        เงินผลประโยชน์อื่น
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[78px]">
                                        รวม
                                    </th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[115px]">
                                        หมายเหตุ
                                    </th>
                                </tr>
                                <tr className="bg-gray-100 text-center font-bold text-[10.5pt]">
                                    <th className="border border-black py-1 px-1 w-[44px]">เดือน</th>
                                    <th className="border border-black py-1 px-1 w-[38px]">วันที่</th>
                                    <th className="border border-black py-1 px-1 w-[74px]">
                                        ระบุวัตถุประสงค์<br />ชัดแจ้ง
                                    </th>
                                    <th className="border border-black py-1 px-1 w-[68px]">
                                        ระบุไม่ชัด<br />แจ้ง
                                    </th>
                                    <th className="border border-black py-1 px-1 w-[74px]">
                                        เงินระดมฯ<br />เงิน บกศ.
                                    </th>
                                    <th className="border border-black py-1 px-1 w-[74px]">
                                        รายได้อื่นๆ
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {computed.items.length === 0 ? (
                                    <tr>
                                        <td colSpan={13} className="border border-gray-500 py-8 text-center text-gray-500">
                                            ไม่พบรายการรับเงินรายได้สถานศึกษาในช่วงเวลาที่เลือก
                                        </td>
                                    </tr>
                                ) : (
                                    computed.items.map((row, idx) => {
                                        const prevYear = idx > 0 ? computed.items[idx - 1].buddhist_year : row.buddhist_year
                                        const yearChanged = idx > 0 && row.buddhist_year !== prevYear
                                        const isOverridden = Boolean(colOverrides[row.id])

                                        return (
                                            <tr key={row.id} className="hover:bg-gray-50">
                                                <td className="border border-gray-500 px-1 py-1 text-center whitespace-nowrap">
                                                    {THAI_SHORT_MONTHS[row.month_num - 1]}
                                                    {yearChanged ? ` ${String(row.buddhist_year).slice(-2)}` : ''}
                                                </td>
                                                <td className="border border-gray-500 px-1 py-1 text-center whitespace-nowrap">
                                                    {row.day_num}
                                                </td>
                                                <td className="border border-gray-500 px-1.5 py-1 whitespace-nowrap">
                                                    {row.doc_no}
                                                </td>
                                                <td className="border border-gray-500 px-2 py-1">
                                                    {row.description}
                                                </td>
                                                {REVENUE_COLUMNS.map(col => (
                                                    <td key={col.key} className="border border-gray-500 px-1 py-1 text-right whitespace-nowrap">
                                                        {row.activeCol === col.key ? fmtAmt(row.amount) : ''}
                                                    </td>
                                                ))}
                                                <td className="border border-gray-500 px-1 py-1 text-right whitespace-nowrap font-bold">
                                                    {fmtAmt(row.amount, true)}
                                                </td>
                                                <td className="border border-gray-500 px-1 py-1 text-[10pt]">
                                                    {showNoteText && <span>{row.note}</span>}
                                                    {enableColAdjust && (
                                                        <div className="print:hidden mt-1">
                                                            <select
                                                                value={row.activeCol}
                                                                onChange={e =>
                                                                    handleOverrideColumn(
                                                                        row.id,
                                                                        row.auto_column,
                                                                        e.target.value as RevenueColumnKey
                                                                    )
                                                                }
                                                                className={`w-full rounded border px-1 py-0.5 text-[10px] font-sans ${isOverridden
                                                                        ? 'bg-amber-100 border-amber-500 text-amber-900 font-bold'
                                                                        : 'bg-gray-100 border-gray-400 text-gray-800'
                                                                    }`}
                                                            >
                                                                {REVENUE_COLUMNS.map(c => (
                                                                    <option key={c.key} value={c.key}>
                                                                        {c.groupLabel}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        )
                                    })
                                )}

                                {/* แถวรวมทั้งสิ้น */}
                                <tr className="bg-gray-100 font-bold border-t-2 border-black">
                                    <td colSpan={4} className="border border-black px-2 py-1.5 text-right">
                                        รวมรายรับเงินรายได้สถานศึกษาทั้งสิ้น
                                    </td>
                                    {REVENUE_COLUMNS.map(col => (
                                        <td key={col.key} className="border border-black px-1 py-1.5 text-right whitespace-nowrap">
                                            {fmtAmt(computed.totals[col.key], computed.totals[col.key] !== 0)}
                                        </td>
                                    ))}
                                    <td className="border border-black px-1 py-1.5 text-right whitespace-nowrap underline decoration-double">
                                        {fmtAmt(computed.grandTotal, true)}
                                    </td>
                                    <td className="border border-black px-1 py-1.5 text-[10pt] font-normal text-center">
                                        {computed.items.length} รายการ
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ส่วนลงนามท้ายทะเบียนคุม */}
                        <div className="grid grid-cols-3 gap-4 text-center text-[11.5pt] mt-6 break-inside-avoid">
                            <div>
                                <div>ลงชื่อ ............................................. ผู้จัดทำ</div>
                                <div className="mt-0.5">
                                    ({sig?.finance_officer_name?.trim() || '.............................................'})
                                </div>
                                <div>เจ้าหน้าที่การเงินและบัญชี</div>
                            </div>
                            <div>
                                <div>ลงชื่อ ............................................. ผู้ตรวจสอบ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>หัวหน้างานการเงิน/ผู้ตรวจสอบ</div>
                            </div>
                            <div>
                                <div>ลงชื่อ ............................................. ผู้อนุมัติ</div>
                                <div className="mt-0.5">
                                    ({sig?.director_name?.trim() || '.............................................'})
                                </div>
                                <div>ผู้อำนวยการ{data.school?.name || 'โรงเรียน'}</div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 landscape; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}