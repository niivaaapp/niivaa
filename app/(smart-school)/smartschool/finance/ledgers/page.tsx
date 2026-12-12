'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    BookOpen, Printer, ArrowLeft, Layers, Filter,
    ArrowDownCircle, ArrowUpCircle, Wallet, Landmark
} from 'lucide-react'
import { REPORT_GROUP_META } from '../fund-types/fundCatalog'
import { getLedgerBooksSetup, getLedgerStatement, LedgerBookMeta, LedgerRow } from './actions'

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const getCurrentThaiFiscalYear = () => {
    const now = new Date()
    const m = now.getMonth() + 1
    return m >= 10 ? now.getFullYear() + 544 : now.getFullYear() + 543
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    const d = match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
        : new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    return `${d.getDate()} ${THAI_SHORT_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
}

const fmtAmt = (val?: number | null, showZero = false) => {
    if (val === null || val === undefined) return ''
    const n = Number(val)
    if (Math.abs(n) < 0.005 && !showZero) return ''
    return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function NonBudgetLedgersPage() {
    const defaultFY = useMemo(() => getCurrentThaiFiscalYear(), [])
    const fyOptions = useMemo(() => [defaultFY - 2, defaultFY - 1, defaultFY, defaultFY + 1], [defaultFY])

    const [fiscalYear, setFiscalYear] = useState(defaultFY)
    const [onlyClosedReports, setOnlyClosedReports] = useState(false)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [books, setBooks] = useState<LedgerBookMeta[]>([])
    const [selectedBookKey, setSelectedBookKey] = useState<string>('')
    const [statement, setStatement] = useState<any>(null)
    const [isLoadingBooks, setIsLoadingBooks] = useState(true)
    const [isLoadingStmt, setIsLoadingStmt] = useState(false)

    // โหลดรายชื่อเล่มทะเบียนคุมทั้งหมด
    useEffect(() => {
        const init = async () => {
            setIsLoadingBooks(true)
            const res = await getLedgerBooksSetup()
            if (res.success && res.data) {
                const list = res.data.books || []
                setBooks(list)
                if (list.length > 0) {
                    setSelectedBookKey(prev => prev || list[0].ledger_key)
                }
            }
            setIsLoadingBooks(false)
        }
        init()
    }, [])

    const selectedBook = useMemo(
        () => books.find(b => b.ledger_key === selectedBookKey) || null,
        [books, selectedBookKey]
    )

    // โหลดรายการเดินบัญชีเมื่อเปลี่ยนเล่ม / ปีงบประมาณ / ตัวกรอง
    useEffect(() => {
        if (!selectedBook) return
        const loadStmt = async () => {
            setIsLoadingStmt(true)
            const res = await getLedgerStatement({
                fiscalYear,
                ledgerKey: selectedBook.ledger_key,
                ledgerTitle: selectedBook.ledger_title,
                fundNames: selectedBook.fund_names,
                onlyClosedReports
            })
            if (res.success && res.data) setStatement(res.data)
            setIsLoadingStmt(false)
        }
        loadStmt()
    }, [selectedBook, fiscalYear, onlyClosedReports])

    const groupedBooks = useMemo(() => {
        return REPORT_GROUP_META.map(meta => ({
            code: meta.code,
            label: meta.label,
            items: books.filter(b => b.report_group === meta.code)
        })).filter(g => g.items.length > 0)
    }, [books])

    const fontStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif"
    }

    const rows: LedgerRow[] = statement?.rows || []

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แถบเครื่องมือ & KPI (ซ่อนตอนพิมพ์) ================= */}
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
                            <BookOpen className="w-5 h-5" /> ทะเบียนคุมเงินนอกงบประมาณอัตโนมัติ
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ดึงยอดยกมาและรายการรับ–จ่าย–ถอนฝากอัตโนมัติ แยกตามเล่มทะเบียนคุมที่ตั้งค่าไว้ในผังประเภทเงิน
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Link href="/smartschool/finance/fund-types" className="px-3 py-2 bg-teal-800/80 hover:bg-teal-700 rounded-lg font-bold flex items-center gap-1.5">
                            <Layers className="w-4 h-4" /> ตั้งค่าเล่มทะเบียนคุม
                        </Link>
                        <Link href="/smartschool/finance/cashbook" className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" /> สมุดเงินสด
                        </Link>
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
                            <Printer className="w-4 h-4" /> พิมพ์ทะเบียนคุม (A4 แนวนอน)
                        </button>
                    </div>
                </div>

                {/* แถบเลือกเล่มทะเบียนคุม + ปีงบประมาณ */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs">
                    <div className="flex-1 min-w-[280px]">
                        <label className="text-teal-300 font-bold block mb-1">เลือกเล่มทะเบียนคุมเงินนอกงบประมาณ:</label>
                        <select
                            value={selectedBookKey}
                            onChange={e => setSelectedBookKey(e.target.value)}
                            disabled={isLoadingBooks}
                            className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold text-sm"
                        >
                            {groupedBooks.map(g => (
                                <optgroup key={g.code} label={g.label} className="bg-[#0B1528] text-teal-300">
                                    {g.items.map(b => (
                                        <option key={b.ledger_key} value={b.ledger_key} className="bg-[#0B1528] text-white">
                                            {b.ledger_title}{b.fund_names.length > 1 ? ` (รวม ${b.fund_names.length} ประเภทย่อย)` : ''}
                                        </option>
                                    ))}
                                </optgroup>
                            ))}
                        </select>
                        {selectedBook && selectedBook.fund_names.length > 1 && (
                            <div className="text-[11px] text-amber-200 mt-1">
                                รวมประเภทเงินในเล่มนี้: {selectedBook.fund_names.join(' • ')}
                            </div>
                        )}
                    </div>

                    <div className="w-40">
                        <label className="text-gray-300 block mb-1">ปีงบประมาณ</label>
                        <select
                            value={fiscalYear}
                            onChange={e => setFiscalYear(Number(e.target.value))}
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white font-bold"
                        >
                            {fyOptions.map(fy => (
                                <option key={fy} value={fy}>ปีงบประมาณ {fy}</option>
                            ))}
                        </select>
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
                </div>

                {/* KPI CARDS */}
                {statement && (
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-3">
                            <div className="text-gray-400">ยอดยกมา</div>
                            <div className="text-base font-mono font-bold text-white mt-0.5">
                                {fmtAmt(statement.openingTotal, true)} ฿
                            </div>
                        </div>
                        <div className="bg-[#002B49] border border-emerald-500/50 rounded-xl p-3">
                            <div className="text-emerald-300 flex items-center gap-1">
                                <ArrowDownCircle className="w-3.5 h-3.5" /> รับสะสมปีงบฯ นี้
                            </div>
                            <div className="text-base font-mono font-bold text-emerald-300 mt-0.5">
                                +{fmtAmt(statement.totalReceipt, true)} ฿
                            </div>
                        </div>
                        <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-3">
                            <div className="text-amber-300 flex items-center gap-1">
                                <ArrowUpCircle className="w-3.5 h-3.5" /> จ่ายสะสมปีงบฯ นี้
                            </div>
                            <div className="text-base font-mono font-bold text-amber-300 mt-0.5">
                                -{fmtAmt(statement.totalPayment, true)} ฿
                            </div>
                        </div>
                        <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-3">
                            <div className="text-teal-300 flex items-center gap-1">
                                <Wallet className="w-3.5 h-3.5" /> เงินสด / <Landmark className="w-3.5 h-3.5" /> เงินฝาก
                            </div>
                            <div className="text-sm font-mono font-bold text-teal-200 mt-0.5">
                                {fmtAmt(statement.closingCash, true)} / {fmtAmt(statement.closingBank, true)}
                            </div>
                            {statement.closingLoan > 0 && (
                                <div className="text-[11px] text-amber-300">ลูกหนี้ยืมค้าง {fmtAmt(statement.closingLoan, true)} ฿</div>
                            )}
                        </div>
                        <div className="bg-[#002B49] border border-[#98FB98]/70 rounded-xl p-3">
                            <div className="text-[#98FB98]">คงเหลือรวมทั้งสิ้น</div>
                            <div className="text-base font-mono font-bold text-[#98FB98] mt-0.5">
                                {fmtAmt(statement.closingTotal, true)} ฿
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* ================= กระดาษทะเบียนคุมเงินนอกงบประมาณ (A4 แนวนอน) ================= */}
            <div className="max-w-[1440px] mx-auto bg-white text-black rounded-xl shadow-2xl overflow-x-auto print:max-w-none print:rounded-none print:shadow-none print:overflow-visible">
                {isLoadingBooks || isLoadingStmt ? (
                    <div className="p-12 text-center text-teal-700 font-bold">กำลังประมวลผลทะเบียนคุมเงินนอกงบประมาณ...</div>
                ) : !statement ? (
                    <div className="p-12 text-center text-gray-500">ไม่พบข้อมูลประเภทเงินสำหรับสร้างทะเบียนคุม</div>
                ) : (
                    <div className="min-w-[1050px] print:min-w-0 p-5 print:p-[8mm_10mm]" style={fontStyle}>
                        {/* หัวทะเบียนคุม */}
                        <div className="text-center mb-1">
                            <div className="text-[17pt] font-bold">ทะเบียนคุมเงินนอกงบประมาณ</div>
                            <div className="text-[12.5pt]">
                                ส่วนราชการ <span className="font-bold">{statement.school?.name}</span>
                                &nbsp;&nbsp;&nbsp;ประจำปีงบประมาณ พ.ศ. <span className="font-bold">{statement.fiscalYear}</span>
                            </div>
                        </div>

                        {/* ตารางหลัก 10 คอลัมน์ตามแบบฟอร์มราชการ */}
                        <table className="w-full border-collapse border border-black text-[11.5pt] leading-tight">
                            <thead>
                                {/* แถบเหลืองแสดงประเภทเงิน */}
                                <tr>
                                    <th colSpan={10} className="bg-yellow-300 border border-black py-1.5 px-3 text-center text-[13.5pt] font-bold">
                                        ประเภท &nbsp;{statement.ledgerTitle}
                                    </th>
                                </tr>
                                {/* หัวคอลัมน์ชั้นที่ 1 */}
                                <tr className="bg-gray-100 text-center font-bold">
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[88px]">วัน เดือน ปี</th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[112px]">ที่เอกสาร</th>
                                    <th rowSpan={2} className="border border-black py-1 px-2">รายการ</th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[90px]">รับ</th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[90px]">จ่าย</th>
                                    <th colSpan={4} className="border border-black py-1 px-1">เงินคงเหลือ</th>
                                    <th rowSpan={2} className="border border-black py-1 px-1 w-[145px]">หมายเหตุ</th>
                                </tr>
                                {/* หัวคอลัมน์ชั้นที่ 2 */}
                                <tr className="bg-gray-100 text-center font-bold text-[11pt]">
                                    <th className="border border-black py-1 px-1 w-[84px]">เงินสด</th>
                                    <th className="border border-black py-1 px-1 w-[94px]">ถอน/ฝาก</th>
                                    <th className="border border-black py-1 px-1 w-[88px]">เงินฝาก</th>
                                    <th className="border border-black py-1 px-1 w-[92px]">รวม</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows.map(row => (
                                    <tr key={row.id} className={row.is_opening ? 'bg-gray-50/70 font-bold' : 'hover:bg-gray-50'}>
                                        <td className="border border-gray-500 px-1.5 py-1 text-center whitespace-nowrap">
                                            {toThaiShortDate(row.date)}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 whitespace-nowrap">
                                            {row.doc_no}
                                        </td>
                                        <td className="border border-gray-500 px-2 py-1">
                                            {row.description}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap">
                                            {fmtAmt(row.receipt_amt)}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap">
                                            {fmtAmt(row.payment_amt)}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap">
                                            {fmtAmt(row.cash_bal, row.cash_bal !== 0)}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-center whitespace-nowrap text-[10.5pt]">
                                            {row.transfer_text}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap">
                                            {fmtAmt(row.bank_bal, row.bank_bal !== 0)}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap font-bold">
                                            {fmtAmt(row.total_bal, true)}
                                        </td>
                                        <td className="border border-gray-500 px-1.5 py-1 text-[10.5pt]">
                                            {row.note}
                                        </td>
                                    </tr>
                                ))}

                                {/* แถวสรุปรวมท้ายเล่ม */}
                                <tr className="bg-gray-100 font-bold border-t-2 border-black">
                                    <td colSpan={3} className="border border-black px-2 py-1 text-right">
                                        รวมรับ–จ่าย / ยอดคงเหลือยกไป
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.openingTotal + statement.totalReceipt, true)}
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.totalPayment, true)}
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.closingCash, true)}
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-center text-[10pt]">
                                        {statement.closingLoan > 0 ? `ยืม ${fmtAmt(statement.closingLoan, true)}` : ''}
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.closingBank, true)}
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.closingTotal, true)}
                                    </td>
                                    <td className="border border-black px-1.5 py-1"></td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ส่วนลงนาม 3 ตำแหน่งเรียงในแถวเดียวกัน */}
                        <div className="grid grid-cols-3 gap-4 text-center text-[11.5pt] mt-6 break-inside-avoid">
                            <div>
                                <div>ลงชื่อ ............................................. ผู้จัดทำ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>เจ้าหน้าที่การเงินและบัญชี</div>
                            </div>
                            <div>
                                <div>ลงชื่อ ............................................. ผู้ตรวจสอบ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>หัวหน้างานการเงิน/ผู้ตรวจสอบ</div>
                            </div>
                            <div>
                                <div>ลงชื่อ ............................................. ผู้อนุมัติ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>ผู้อำนวยการโรงเรียน</div>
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