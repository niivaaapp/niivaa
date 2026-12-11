'use client'


import OutstandingLoansModal, { OutstandingLoanItem } from './OutstandingLoansModal'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
    CalendarCheck2, Printer, ShieldCheck, CheckCircle2, Landmark, ClipboardList, Building2, Briefcase,
    Clock, ArrowLeft, PlusCircle, FileSpreadsheet, RefreshCw, FileWarning, FileBarChart2, GraduationCap
} from 'lucide-react'
import {
    getDailyReportDashboard,
    generateDailyReportForDate,
    getActiveOutstandingLoans,
    toggleVerifyDailyReport
} from './actions'

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    const m = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear() + 543}`
}

export default function DailyBalanceReportPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isGenerating, setIsGenerating] = useState<string | null>(null)
    const [reports, setReports] = useState<any[]>([])
    const [pendingDates, setPendingDates] = useState<any[]>([])

    const [isLoanModalOpen, setIsLoanModalOpen] = useState(false)
    const [activeLoans, setActiveLoans] = useState<OutstandingLoanItem[]>([])

    const openLoanSummaryModal = async () => {
        const res = await getActiveOutstandingLoans()
        if (res.success && res.data) setActiveLoans(res.data)
        setIsLoanModalOpen(true)
    }
    const loadData = async () => {
        setIsLoading(true)
        const res = await getDailyReportDashboard()
        if (res.success && res.data) {
            setReports(res.data.reports)
            setPendingDates(res.data.pendingDates)
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadData()
    }, [])

    const handleGenerate = async (dateStr: string) => {
        setIsGenerating(dateStr)
        try {
            const res = await generateDailyReportForDate(dateStr)
            if (res.success) {
                await loadData()
            } else {
                alert('สร้างรายงานไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsGenerating(null)
        }
    }

    const handleToggleVerify = async (reportId: string, current: boolean) => {
        const res = await toggleVerifyDailyReport(reportId, !current)
        if (res.success) {
            setReports(prev => prev.map(r => r.id === reportId ? { ...r, is_verified: !current } : r))
        }
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300 hover:text-[#98FB98] hover:underline transition-colors mb-1 print:hidden"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>กลับหน้าหลัก SmartSchool</span>
                        </Link>
                        <Link href="/smartschool/finance/transactions" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าบันทึกรายการทางการเงิน (Data Entry)
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <CalendarCheck2 className="w-5 h-5" /> รายงานเงินคงเหลือประจำวัน (1 วัน 1 รายงาน)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            สร้างรายงานเฉพาะวันที่มีความเคลื่อนไหว พร้อมส่งต่อยอดไปยังสมุดเงินสดและสวมเลขบัญชีจริงจากเครื่องตอนพิมพ์ PDF
                        </p>

                        <Link
                            href="/smartschool/finance/monthly-balance"
                            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <ClipboardList className="w-4 h-4" /> รายงานประเภทเงินคงเหลือ (รายเดือน)
                        </Link>
                        <Link
                            href="/smartschool/finance/revenue-report"
                            className="px-3 py-2 bg-cyan-700 hover:bg-cyan-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <FileBarChart2 className="w-4 h-4" /> รายงานรับ–จ่ายเงินรายได้ฯ
                        </Link>
                        <Link
                            href="/smartschool/finance/treasury-remittance"
                            className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Building2 className="w-4 h-4" /> นำส่งเงินรายได้แผ่นดิน
                        </Link>
                        <Link
                            href="/smartschool/finance/payment-memos"
                            className="px-3 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <FileSpreadsheet className="w-4 h-4" /> บันทึกขออนุมัติจ่ายทั่วไป
                        </Link>
                        <Link
                            href="/smartschool/finance/service-contracts"
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Briefcase className="w-4 h-4" /> จ้างเหมาบริการรายปี
                        </Link>
                        <Link
                            href="/smartschool/finance/subsidy-return"
                            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <GraduationCap className="w-4 h-4" /> ส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน
                        </Link>
                    </div>
                    <div className="flex gap-2 text-xs">
                        <Link href="/smartschool/finance/accounts" className="px-3 py-2 bg-amber-700/80 hover:bg-amber-600 rounded-lg font-bold">
                            ตั้งค่าบัญชี / กุญแจเครื่อง
                        </Link>
                        <Link href="/smartschool/finance/daily-report/opening" className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold">
                            ตั้งยอดยกมาเริ่มต้น
                        </Link>
                    </div>
                </div>

                {/* วันที่รอสร้างรายงาน (Pending Dates) */}
                <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-5 space-y-3 shadow-xl">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                            <Clock className="w-4 h-4" /> วันที่ที่มีรายการเคลื่อนไหว แต่ยังไม่ได้สร้างรายงานเงินคงเหลือประจำวัน ({pendingDates.length} วัน)
                        </h2>
                    </div>

                    {pendingDates.length === 0 ? (
                        <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/40 rounded-lg p-3 flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4" /> สร้างรายงานเงินคงเหลือประจำวันครบทุกวันที่มีความเคลื่อนไหวแล้ว
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-2.5">
                            {pendingDates.map(p => (
                                <button
                                    key={p.date}
                                    type="button"
                                    disabled={isGenerating !== null}
                                    onClick={() => handleGenerate(p.date)}
                                    className="px-4 py-2.5 bg-[#0B1528] hover:bg-amber-900/50 border border-amber-400/70 rounded-xl text-xs flex items-center gap-2.5 transition shadow"
                                >
                                    <PlusCircle className="w-4 h-4 text-amber-300" />
                                    <div className="text-left">
                                        <div className="font-bold text-white">สร้างรายงานวันที่ {toThaiShortDate(p.date)}</div>
                                        <div className="text-[11px] text-amber-200">{p.count} รายการเคลื่อนไหว</div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* ตารางรายงานที่สร้างแล้ว */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    <div className="px-5 py-3 bg-[#0B1528] border-b border-gray-700 text-xs font-bold text-teal-300 flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4" /> ประวัติรายงานเงินคงเหลือประจำวัน ({reports.length} ฉบับ)
                    </div>

                    {isLoading ? (
                        <div className="p-10 text-center text-teal-300 text-sm">กำลังโหลดข้อมูล...</div>
                    ) : reports.length === 0 ? (
                        <div className="p-10 text-center text-gray-400 text-sm">ยังไม่มีรายงานเงินคงเหลือประจำวัน กดปุ่มด้านบนเพื่อสร้างรายงานวันแรกครับ</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-[#0B1528]/70 text-gray-300 border-b border-gray-700">
                                    <tr>
                                        <th className="py-3 px-3 w-32">วันที่รายงาน</th>
                                        <th className="py-3 px-3 text-right">เงินสดในมือ (฿)</th>
                                        <th className="py-3 px-3 text-right">เงินฝากธนาคารรวม (฿)</th>
                                        <th className="py-3 px-3 text-right">ลูกหนี้เงินยืมคงค้าง (฿)</th>
                                        <th className="py-3 px-3 text-right">รวมเงินคงเหลือทั้งสิ้น (฿)</th>
                                        <th className="py-3 px-3 w-40 text-center">สถานะบัญชี</th>
                                        <th className="py-3 px-3 w-40 text-center">พิมพ์รายงาน A4</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700/70">
                                    {reports.map(r => {
                                        const cash = Number(r.cash_closing || 0)
                                        const bankTotal = (r.bank_balances || []).reduce((s: number, b: any) => s + Number(b.closing || 0), 0)
                                        const loanTotal = (r.outstanding_loans || []).reduce((s: number, l: any) => s + Number(l.amount || 0), 0)
                                        const grandTotal = cash + bankTotal + loanTotal

                                        return (
                                            <tr key={r.id} className="hover:bg-[#0B1528]/40">
                                                <td className="py-3 px-3 font-bold text-amber-300">{toThaiShortDate(r.report_date)}</td>
                                                <td className="py-3 px-3 text-right font-mono">{cash.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                <td className="py-3 px-3 text-right font-mono text-teal-300">{bankTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                <td className="py-3 px-3 text-right font-mono text-amber-200">{loanTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                <td className="py-3 px-3 text-right font-mono font-bold text-[#98FB98]">
                                                    {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-3 px-3 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleVerify(r.id, r.is_verified)}
                                                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 ${r.is_verified
                                                            ? 'bg-emerald-900/70 text-emerald-300 border-emerald-400'
                                                            : 'bg-slate-800 text-gray-300 border-gray-600 hover:border-emerald-400'
                                                            }`}
                                                    >
                                                        <ShieldCheck className="w-3.5 h-3.5" />
                                                        {r.is_verified ? 'ตรวจรับบัญชีแล้ว' : 'รอตรวจรับบัญชี'}
                                                    </button>
                                                </td>
                                                <td className="py-3 px-3 text-center">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        {!r.is_opening_balance && (
                                                            <button
                                                                type="button"
                                                                disabled={isGenerating !== null}
                                                                onClick={() => handleGenerate(r.report_date)}
                                                                title="คำนวณยอดรายงานวันนี้อีกครั้ง"
                                                                className="px-2.5 py-1.5 bg-amber-700 hover:bg-amber-600 rounded-lg text-white font-bold inline-flex items-center gap-1"
                                                            >
                                                                <RefreshCw className={`w-3.5 h-3.5 ${isGenerating === r.report_date ? 'animate-spin' : ''}`} />
                                                                คำนวณใหม่
                                                            </button>
                                                        )}
                                                        <Link
                                                            href={`/smartschool/finance/daily-report/${r.id}/preview`}
                                                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white font-bold inline-flex items-center gap-1"
                                                        >
                                                            <Printer className="w-3.5 h-3.5" /> พิมพ์ A4
                                                        </Link>
                                                        {/* ปุ่มบน Header */}
                                                        <button
                                                            type="button"
                                                            onClick={openLoanSummaryModal}
                                                            className="px-3 py-2 bg-amber-700 hover:bg-amber-600 rounded-lg font-bold flex items-center gap-1.5 text-white"
                                                        >
                                                            <FileWarning className="w-4 h-4" /> สัญญายืมค้างส่งใช้
                                                        </button>
                                                        <Link href="/smartschool/finance/ledgers"></Link>
                                                        <Link href="/smartschool/finance/bank-ledgers" className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold flex items-center gap-1.5">
                                                            <Landmark className="w-4 h-4" /> ทะเบียนคุมเงินฝากธนาคาร
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
            {/* วางก่อนปิด </div> สุดท้ายของหน้า */}
            <OutstandingLoansModal
                isOpen={isLoanModalOpen}
                onClose={() => setIsLoanModalOpen(false)}
                loans={activeLoans}
                title="สรุปสัญญาการยืมเงินที่ยังค้างส่งใช้คืน (สถานะปัจจุบัน)"
            />
        </div>
    )
}