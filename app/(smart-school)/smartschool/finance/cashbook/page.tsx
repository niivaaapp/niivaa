'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    BookOpen, Printer, ArrowLeft, ShieldCheck,
    ArrowDownCircle, ArrowUpCircle, Calendar, Filter
} from 'lucide-react'
import { getCashbookData, verifyDailyReportFromCashbook } from './actions'

const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    return `${d.getDate()} ${THAI_SHORT_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
}

const toThaiMonthYear = (ym: string) => {
    const [y, m] = ym.split('-').map(Number)
    if (!y || !m) return ym
    return `${THAI_MONTHS[m - 1]} พ.ศ. ${y + 543}`
}

const fmtAmt = (val: number, showZero = false) => {
    const n = Number(val || 0)
    if (n === 0 && !showZero) return ''
    return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function classifyCol(fundType?: string | null): 'budget' | 'stateRevenue' | 'nonBudget' {
    const name = (fundType || '').trim()
    if (name === 'เงินรายได้แผ่นดิน') return 'stateRevenue'
    if (name === 'เงินงบประมาณ' || (name.includes('งบประมาณ') && !name.includes('นอกงบประมาณ'))) return 'budget'
    return 'nonBudget'
}

interface DailyCashbookBlock {
    date: string
    monthShort: string
    dayNum: number
    thaiYear: number
    isFirstBlock: boolean
    opening: { total: number; budget: number; stateRevenue: number; nonBudget: number }
    receipts: any[]
    payments: any[]
    totalRow: { total: number; budget: number; stateRevenue: number; nonBudget: number }
    closing: { total: number; budget: number; stateRevenue: number; nonBudget: number }
}

export default function CashbookPage() {
    const now = new Date()
    const defaultYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

    const [yearMonth, setYearMonth] = useState(defaultYM)
    const [onlyClosedReports, setOnlyClosedReports] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    const loadData = async (ym: string, onlyClosed: boolean) => {
        setIsLoading(true)
        const res = await getCashbookData(ym, onlyClosed)
        if (res.success && res.data) setData(res.data)
        setIsLoading(false)
    }

    useEffect(() => {
        loadData(yearMonth, onlyClosedReports)
    }, [yearMonth, onlyClosedReports])

    const allReceipts = useMemo(
        () => (data?.transactions || []).filter((t: any) => t.trans_category === 'RECEIPT'),
        [data?.transactions]
    )
    const allPayments = useMemo(
        () => (data?.transactions || []).filter((t: any) => t.trans_category === 'PAYMENT' || t.trans_category === 'LOAN_SETTLE_VOUCHER'),
        [data?.transactions]
    )

    const openingBalance = Number(data?.openingBalance || 0)
    const totalReceipt = useMemo(() => allReceipts.reduce((s: number, t: any) => s + Number(t.amount || 0), 0), [allReceipts])
    const totalPayment = useMemo(() => allPayments.reduce((s: number, t: any) => s + Number(t.amount || 0), 0), [allPayments])
    const closingBalance = openingBalance + totalReceipt - totalPayment

    // จัดกลุ่มรายการเป็นบล็อกปิดบัญชีรายวันตามแบบสมุดเงินสด
    const dailyBlocks: DailyCashbookBlock[] = useMemo(() => {
        if (!data) return []
        const txList: any[] = data.transactions || []
        const openBd = data.openingBreakdown || { total: 0, budget: 0, stateRevenue: 0, nonBudget: 0 }

        let cur = { ...openBd }
        const dateSet = Array.from(new Set(txList.map(t => t.trans_date))).sort()

        // กรณีเดือนนี้ยังไม่มีรายการ ให้แสดงบล็อกยอดยกมา-ยกไป 1 บล็อก
        if (dateSet.length === 0) {
            const d = new Date(data.startDate)
            return [{
                date: data.startDate,
                monthShort: THAI_SHORT_MONTHS[d.getMonth()],
                dayNum: d.getDate(),
                thaiYear: d.getFullYear() + 543,
                isFirstBlock: true,
                opening: { ...cur },
                receipts: [],
                payments: [],
                totalRow: { ...cur },
                closing: { ...cur }
            }]
        }

        return dateSet.map((dateStr, idx) => {
            const d = new Date(dateStr)
            const dayTx = txList.filter(t => t.trans_date === dateStr)
            const dayReceipts = dayTx.filter(t => t.trans_category === 'RECEIPT')
            const dayPayments = dayTx.filter(t => t.trans_category === 'PAYMENT' || t.trans_category === 'LOAN_SETTLE_VOUCHER')

            const opening = { ...cur }

            let recTotal = 0, recBudget = 0, recState = 0, recNon = 0
            dayReceipts.forEach(t => {
                const amt = Number(t.amount || 0)
                const col = classifyCol(t.fund_type)
                recTotal += amt
                if (col === 'budget') recBudget += amt
                else if (col === 'stateRevenue') recState += amt
                else recNon += amt
            })

            let payTotal = 0, payBudget = 0, payState = 0, payNon = 0
            dayPayments.forEach(t => {
                const amt = Number(t.amount || 0)
                const col = classifyCol(t.fund_type)
                payTotal += amt
                if (col === 'budget') payBudget += amt
                else if (col === 'stateRevenue') payState += amt
                else payNon += amt
            })

            const totalRow = {
                total: Number((opening.total + recTotal).toFixed(2)),
                budget: Number((opening.budget + recBudget).toFixed(2)),
                stateRevenue: Number((opening.stateRevenue + recState).toFixed(2)),
                nonBudget: Number((opening.nonBudget + recNon).toFixed(2))
            }

            const closing = {
                total: Number((totalRow.total - payTotal).toFixed(2)),
                budget: Number((totalRow.budget - payBudget).toFixed(2)),
                stateRevenue: Number((totalRow.stateRevenue - payState).toFixed(2)),
                nonBudget: Number((totalRow.nonBudget - payNon).toFixed(2))
            }

            cur = { ...closing }

            return {
                date: dateStr,
                monthShort: THAI_SHORT_MONTHS[d.getMonth()],
                dayNum: d.getDate(),
                thaiYear: d.getFullYear() + 543,
                isFirstBlock: idx === 0,
                opening,
                receipts: dayReceipts,
                payments: dayPayments,
                totalRow,
                closing
            }
        })
    }, [data])

    const handleToggleVerify = async (reportId: string, current: boolean) => {
        const res = await verifyDailyReportFromCashbook(reportId, !current)
        if (res.success) await loadData(yearMonth, onlyClosedReports)
    }

    const headerThaiYear = useMemo(() => {
        const [y] = yearMonth.split('-').map(Number)
        return (y || new Date().getFullYear()) + 543
    }, [yearMonth])

    const fontStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif"
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แถบเครื่องมือ & สรุปภาพรวม (ซ่อนตอนพิมพ์) ================= */}
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>

            <div className="max-w-[1440px] mx-auto space-y-4 mb-5 print:hidden">
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <BookOpen className="w-5 h-5" /> สมุดเงินสดอัตโนมัติ (แบบ 16 คอลัมน์ ปิดยอดรายวัน)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            แยกเดบิต–เครดิต และจำแนกเงินงบประมาณ / เงินรายได้แผ่นดิน / เงินนอกงบประมาณ (ตัดรายการเปลี่ยนสภาพเงินออกอัตโนมัติ)
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <div className="flex items-center gap-1.5 bg-[#0B1528] border border-teal-500/50 rounded-lg px-2.5 py-1.5">
                            <Calendar className="w-4 h-4 text-teal-300" />
                            <input
                                type="month"
                                value={yearMonth}
                                onChange={e => setYearMonth(e.target.value)}
                                className="bg-transparent text-white font-bold focus:outline-none"
                            />
                        </div>

                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={onlyClosedReports}
                                onChange={e => setOnlyClosedReports(e.target.checked)}
                                className="accent-teal-400"
                            />
                            <Filter className="w-3.5 h-3.5 text-amber-300" />
                            <span>เฉพาะวันที่ปิดรายงานประจำวันแล้ว</span>
                        </label>

                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'}`}
                        >
                            {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                        </button>

                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์สมุดเงินสด (A4 แนวนอน)
                        </button>
                    </div>
                </div>

                {/* SUMMARY CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="bg-[#002B49] border border-gray-700 rounded-xl p-3.5">
                        <div className="text-gray-400">ยอดยกมาต้นเดือน {data?.openingDate ? `(ณ ${toThaiShortDate(data.openingDate)})` : ''}</div>
                        <div className="text-lg font-mono font-bold text-white mt-0.5">
                            {openingBalance.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-emerald-500/50 rounded-xl p-3.5">
                        <div className="text-emerald-300 flex items-center gap-1"><ArrowDownCircle className="w-4 h-4" /> รวมรับจริงเดือนนี้ ({allReceipts.length} รายการ)</div>
                        <div className="text-lg font-mono font-bold text-emerald-300 mt-0.5">
                            +{totalReceipt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-3.5">
                        <div className="text-amber-300 flex items-center gap-1"><ArrowUpCircle className="w-4 h-4" /> รวมจ่ายจริงเดือนนี้ ({allPayments.length} รายการ)</div>
                        <div className="text-lg font-mono font-bold text-amber-300 mt-0.5">
                            -{totalPayment.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-teal-400/70 rounded-xl p-3.5">
                        <div className="text-teal-300">ยอดคงเหลือยกไปสิ้นเดือน</div>
                        <div className="text-lg font-mono font-bold text-[#98FB98] mt-0.5">
                            {closingBalance.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                        </div>
                    </div>
                </div>

                {/* สถานะตรวจรับบัญชีประจำวัน */}
                {(data?.monthReports || []).length > 0 && (
                    <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-3.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-teal-300 flex items-center gap-1.5 mr-2">
                            <ShieldCheck className="w-4 h-4" /> ยืนยันตรวจรับบัญชีรายวัน:
                        </span>
                        {(data.monthReports || []).filter((r: any) => !r.is_opening_balance).map((r: any) => (
                            <button
                                key={r.id}
                                type="button"
                                onClick={() => handleToggleVerify(r.id, r.is_verified)}
                                className={`px-2.5 py-1 rounded-lg border font-bold flex items-center gap-1 transition ${r.is_verified
                                        ? 'bg-emerald-900/70 border-emerald-400 text-emerald-200'
                                        : 'bg-[#0B1528] border-gray-600 text-gray-300 hover:border-emerald-400'
                                    }`}
                            >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                {toThaiShortDate(r.report_date)} — {r.is_verified ? 'ยืนยันแล้ว' : 'รอตรวจรับ'}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* ================= กระดาษสมุดเงินสด 16 คอลัมน์ (แสดงทั้งบนจอ & พิมพ์ A4 แนวนอน) ================= */}
            <div className="max-w-[1440px] mx-auto bg-white text-black rounded-xl shadow-2xl overflow-x-auto print:max-w-none print:rounded-none print:shadow-none print:overflow-visible">
                {isLoading ? (
                    <div className="p-12 text-center text-teal-700 font-bold">กำลังจัดทำสมุดเงินสด...</div>
                ) : (
                    <div className="min-w-[1100px] print:min-w-0 p-4 print:p-[6mm_8mm]" style={fontStyle}>
                        {/* หัวสมุดเงินสด */}
                        <div className="flex justify-between items-baseline mb-1.5 px-1">
                            <div className="text-[16pt] font-bold">สมุดเงินสด</div>
                            <div className="text-[13pt]">
                                ส่วนราชการ <span className="font-bold">{data?.school?.name}</span> &nbsp;&nbsp;ประจำเดือน <span className="font-bold">{toThaiMonthYear(yearMonth)}</span>
                            </div>
                        </div>

                        {/* ตารางหลัก 16 คอลัมน์ */}
                        <table className="w-full border-collapse border border-black text-[10.5pt] leading-tight">
                            {/* หัวตาราง 2 ชั้น */}
                            <thead>
                                <tr className="bg-gray-100 text-center font-bold">
                                    {/* ฝั่งรับ (8 คอลัมน์) */}
                                    <th colSpan={2} className="border border-black py-0.5 px-1">พ.ศ. {headerThaiYear}</th>
                                    <th className="border border-black py-0.5 px-1">ที่</th>
                                    <th className="border border-black py-0.5 px-1"></th>
                                    <th className="border border-black py-0.5 px-1">เดบิต</th>
                                    <th colSpan={3} className="border border-black py-0.5 px-1">เครดิต</th>
                                    {/* ฝั่งจ่าย (8 คอลัมน์) */}
                                    <th colSpan={2} className="border border-black border-l-2 py-0.5 px-1">พ.ศ. {headerThaiYear}</th>
                                    <th className="border border-black py-0.5 px-1">ที่</th>
                                    <th className="border border-black py-0.5 px-1"></th>
                                    <th className="border border-black py-0.5 px-1">เครดิต</th>
                                    <th colSpan={3} className="border border-black py-0.5 px-1">เดบิต</th>
                                </tr>
                                <tr className="bg-gray-100 text-center font-bold text-[10pt]">
                                    {/* ฝั่งรับ */}
                                    <th className="border border-black py-1 px-0.5 w-[32px]">เดือน</th>
                                    <th className="border border-black py-1 px-0.5 w-[28px]">วันที่</th>
                                    <th className="border border-black py-1 px-1 w-[82px]">เอกสาร</th>
                                    <th className="border border-black py-1 px-1">รายการรับ</th>
                                    <th className="border border-black py-1 px-1 w-[68px]">เงินสด</th>
                                    <th className="border border-black py-1 px-0.5 w-[64px]">เงิน<br />งบประมาณ</th>
                                    <th className="border border-black py-1 px-0.5 w-[64px]">เงินรายได้<br />แผ่นดิน</th>
                                    <th className="border border-black py-1 px-0.5 w-[68px]">เงินนอก<br />งบประมาณ</th>
                                    {/* ฝั่งจ่าย */}
                                    <th className="border border-black border-l-2 py-1 px-0.5 w-[32px]">เดือน</th>
                                    <th className="border border-black py-1 px-0.5 w-[28px]">วันที่</th>
                                    <th className="border border-black py-1 px-1 w-[76px]">เอกสาร</th>
                                    <th className="border border-black py-1 px-1">รายการจ่าย</th>
                                    <th className="border border-black py-1 px-1 w-[68px]">เงินสด</th>
                                    <th className="border border-black py-1 px-0.5 w-[64px]">เงิน<br />งบประมาณ</th>
                                    <th className="border border-black py-1 px-0.5 w-[64px]">เงินรายได้<br />แผ่นดิน</th>
                                    <th className="border border-black py-1 px-0.5 w-[68px]">เงินนอก<br />งบประมาณ</th>
                                </tr>
                            </thead>

                            {/* บล็อกปิดบัญชีรายวัน */}
                            {dailyBlocks.map((block, bIdx) => {
                                // จำนวนแถวเนื้อหาระหว่างบรรทัดยอดยกมาถึงยอดยกไป (อย่างน้อย 2 แถวเพื่อความโปร่ง)
                                const bodyRows = Math.max(block.receipts.length + 1, block.payments.length + 2, 3)

                                return (
                                    <tbody key={block.date || bIdx} className="break-inside-avoid">
                                        {Array.from({ length: bodyRows }).map((_, rIdx) => {
                                            // --- ฝั่งซ้าย (ด้านรับ) ---
                                            const isRecOpening = rIdx === 0
                                            const recTx = rIdx > 0 ? block.receipts[rIdx - 1] : null
                                            const recCol = recTx ? classifyCol(recTx.fund_type) : null
                                            const recAmt = recTx ? Number(recTx.amount || 0) : 0

                                            // --- ฝั่งขวา (ด้านจ่าย) ---
                                            const isPayHeaderRow = rIdx === 0
                                            const isPayClosingRow = rIdx === bodyRows - 1
                                            const payTx = rIdx > 0 && !isPayClosingRow ? block.payments[rIdx - 1] : null
                                            const payCol = payTx ? classifyCol(payTx.fund_type) : null
                                            const payAmt = payTx ? Number(payTx.amount || 0) : 0

                                            return (
                                                <tr key={rIdx} className="hover:bg-gray-50">
                                                    {/* ฝั่งรับ 8 ช่อง */}
                                                    <td className="border border-gray-400 px-0.5 py-0.5 text-center">{isRecOpening ? block.monthShort : ''}</td>
                                                    <td className="border border-gray-400 px-0.5 py-0.5 text-center">{isRecOpening ? block.dayNum : ''}</td>
                                                    <td className={`border border-gray-400 px-1 py-0.5 truncate max-w-[82px] ${isRecOpening ? 'font-bold' : ''}`}>
                                                        {isRecOpening ? (block.isFirstBlock ? 'เปิดบัญชี' : '') : (recTx?.doc_no || '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5">
                                                        {isRecOpening ? (
                                                            'ยอดยกมา'
                                                        ) : recTx ? (
                                                            <span className="line-clamp-1">
                                                                {recTx.sub_item}{recTx.fund_type && !recTx.sub_item?.includes(recTx.fund_type) ? ` (${recTx.fund_type})` : ''}
                                                            </span>
                                                        ) : ''}
                                                    </td>
                                                    <td className={`border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap ${isRecOpening ? 'font-bold' : ''}`}>
                                                        {isRecOpening ? fmtAmt(block.opening.total, true) : (recTx ? fmtAmt(recAmt) : '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isRecOpening ? fmtAmt(block.opening.budget, true) : (recCol === 'budget' ? fmtAmt(recAmt) : '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isRecOpening ? fmtAmt(block.opening.stateRevenue, true) : (recCol === 'stateRevenue' ? fmtAmt(recAmt) : '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isRecOpening ? fmtAmt(block.opening.nonBudget, true) : (recCol === 'nonBudget' ? fmtAmt(recAmt) : '')}
                                                    </td>

                                                    {/* ฝั่งจ่าย 8 ช่อง */}
                                                    <td className="border border-gray-400 border-l-2 border-l-black px-0.5 py-0.5 text-center">{isPayHeaderRow ? block.monthShort : ''}</td>
                                                    <td className="border border-gray-400 px-0.5 py-0.5 text-center">{isPayHeaderRow ? block.dayNum : ''}</td>
                                                    <td className="border border-gray-400 px-1 py-0.5 truncate max-w-[76px]">
                                                        {payTx ? (payTx.doc_no || '-') : ''}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5">
                                                        {isPayClosingRow ? (
                                                            <span>ยอดยกไป</span>
                                                        ) : payTx ? (
                                                            <span className="line-clamp-1">
                                                                {payTx.sub_item}{payTx.related_person ? ` ${payTx.related_person}` : ''}
                                                            </span>
                                                        ) : ''}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isPayClosingRow ? fmtAmt(block.closing.total, true) : (payTx ? fmtAmt(payAmt) : '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isPayClosingRow ? fmtAmt(block.closing.budget, true) : (payCol === 'budget' ? fmtAmt(payAmt) : '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isPayClosingRow ? fmtAmt(block.closing.stateRevenue, true) : (payCol === 'stateRevenue' ? fmtAmt(payAmt) : '')}
                                                    </td>
                                                    <td className="border border-gray-400 px-1 py-0.5 text-right whitespace-nowrap">
                                                        {isPayClosingRow ? fmtAmt(block.closing.nonBudget, true) : (payCol === 'nonBudget' ? fmtAmt(payAmt) : '')}
                                                    </td>
                                                </tr>
                                            )
                                        })}

                                        {/* แถวรวมปิดยอดรายวัน (พื้นหลังสีชมพูตามแบบ) */}
                                        <tr className="bg-pink-100 font-bold border-t border-b-2 border-black">
                                            <td colSpan={4} className="border border-black px-2 py-0.5 text-right">รวม</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.total, true)}</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.budget, true)}</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.stateRevenue, true)}</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.nonBudget, true)}</td>

                                            <td colSpan={4} className="border border-black border-l-2 px-2 py-0.5 text-right">รวม</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.total, true)}</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.budget, true)}</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.stateRevenue, true)}</td>
                                            <td className="border border-black px-1 py-0.5 text-right whitespace-nowrap">{fmtAmt(block.totalRow.nonBudget, true)}</td>
                                        </tr>

                                        {/* แถวลงนาม 3 ตำแหน่งเรียงในแนวแถวเดียวกัน */}
                                        <tr className="border-b-2 border-black bg-white">
                                            <td colSpan={16} className="px-3 py-2">
                                                <div className="grid grid-cols-3 gap-4 text-center text-[10.5pt]">
                                                    <div>ลงชื่อ ............................................. ผู้ลงบัญชี (เจ้าหน้าที่บัญชี)</div>
                                                    <div>ลงชื่อ ............................................. ผู้ตรวจสอบ</div>
                                                    <div>ลงชื่อ ............................................. ผู้อำนวยการโรงเรียน</div>
                                                </div>
                                            </td>
                                        </tr>
                                    </tbody>
                                )
                            })}
                        </table>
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