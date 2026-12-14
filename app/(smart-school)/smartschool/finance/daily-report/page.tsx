'use client'

import OutstandingLoansModal, { OutstandingLoanItem } from './OutstandingLoansModal'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
    CalendarCheck2, Printer, ShieldCheck, CheckCircle2, Landmark, ClipboardList, Building2, Briefcase,
    Clock, ArrowLeft, PlusCircle, FileSpreadsheet, RefreshCw, FileWarning, FileBarChart2, GraduationCap,
    BookOpen, Wallet
} from 'lucide-react'
import {
    getDailyReportDashboard,
    generateDailyReportForDate,
    getActiveOutstandingLoans,
    toggleVerifyDailyReport
} from './actions'

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (match) {
        const y = Number(match[1])
        const mo = Number(match[2]) - 1
        const d = Number(match[3])
        if (mo >= 0 && mo < 12) return `${d} ${m[mo]} ${y + 543}`
    }
    const dt = new Date(dateStr)
    if (isNaN(dt.getTime())) return '-'
    return `${dt.getDate()} ${m[dt.getMonth()]} ${dt.getFullYear() + 543}`
}

const fmtMoney = (val: unknown) =>
    Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function DailyBalanceReportPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isGenerating, setIsGenerating] = useState<string | null>(null)
    const [isLoadingLoans, setIsLoadingLoans] = useState(false)
    const [school, setSchool] = useState<{ id: string; name: string } | null>(null)
    const [reports, setReports] = useState<any[]>([])
    const [pendingDates, setPendingDates] = useState<any[]>([])

    const [isLoanModalOpen, setIsLoanModalOpen] = useState(false)
    const [activeLoans, setActiveLoans] = useState<OutstandingLoanItem[]>([])

    const openLoanSummaryModal = async () => {
        if (isLoadingLoans) return
        setIsLoadingLoans(true)
        try {
            const res = await getActiveOutstandingLoans()
            if (res.success && res.data) {
                setActiveLoans(res.data)
            }
            setIsLoanModalOpen(true)
        } finally {
            setIsLoadingLoans(false)
        }
    }

    const loadData = async () => {
        setIsLoading(true)
        const res = await getDailyReportDashboard()
        if (res.success && res.data) {
            setSchool(res.data.school || null)
            setReports(res.data.reports || [])
            setPendingDates(res.data.pendingDates || [])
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
            setReports(prev => prev.map(r => (r.id === reportId ? { ...r, is_verified: !current } : r)))
        }
    }

    // สรุปยอดคงเหลือจากรายงานวันล่าสุด
    const latestReport = reports[0] || null
    const latestCash = Number(latestReport?.cash_closing || 0)
    const latestBank = (latestReport?.bank_balances || []).reduce((s: number, b: any) => s + Number(b.closing || 0), 0)
    const latestLoan = (latestReport?.outstanding_loans || []).reduce((s: number, l: any) => s + Number(l.amount || 0), 0)
    const latestGrandTotal = latestCash + latestBank + latestLoan

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* ================= HEADER ================= */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 space-y-4 shadow-xl">
                    <div className="flex flex-wrap justify-between items-start gap-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-teal-300 mb-1 print:hidden">
                                <Link
                                    href="/smartschool"
                                    className="inline-flex items-center gap-1 hover:text-[#98FB98] hover:underline transition-colors"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    <span>กลับหน้าหลัก SmartSchool</span>
                                </Link>
                                <span className="text-gray-600">|</span>
                                <Link
                                    href="/smartschool/finance/transactions"
                                    className="inline-flex items-center gap-1 hover:text-[#98FB98] hover:underline transition-colors"
                                >
                                    <ArrowLeft className="w-3.5 h-3.5" />
                                    <span>กลับหน้าบันทึกรายการทางการเงิน (Data Entry)</span>
                                </Link>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                                    <CalendarCheck2 className="w-5 h-5" /> รายงานเงินคงเหลือประจำวัน (1 วัน 1 รายงาน)
                                </h1>
                                {school?.name && (
                                    <span className="px-2.5 py-0.5 rounded-full bg-teal-950/90 border border-teal-500/40 text-xs font-bold text-teal-200">
                                        {school.name}
                                    </span>
                                )}
                            </div>

                            <p className="text-xs text-gray-300">
                                สร้างรายงานเฉพาะวันที่มีความเคลื่อนไหว พร้อมส่งต่อยอดไปยังสมุดเงินสดและสวมเลขบัญชีจริงจากเครื่องตอนพิมพ์ PDF
                            </p>
                        </div>

                        {/* ปุ่มตั้งค่าและสรุปสถานะเร่งด่วน (ขวาบน) */}
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <button
                                type="button"
                                onClick={openLoanSummaryModal}
                                disabled={isLoadingLoans}
                                className="px-3 py-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-60 rounded-lg font-bold inline-flex items-center gap-1.5 text-white shadow transition"
                            >
                                <FileWarning className="w-4 h-4" />
                                <span>{isLoadingLoans ? 'กำลังโหลด...' : 'สัญญายืมค้างส่งใช้'}</span>
                            </button>
                            <Link
                                href="/smartschool/finance/accounts"
                                className="px-3 py-2 bg-amber-700/80 hover:bg-amber-600 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                            >
                                ตั้งค่าบัญชี / กุญแจเครื่อง
                            </Link>
                            <Link
                                href="/smartschool/finance/daily-report/opening"
                                className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                            >
                                ตั้งยอดยกมาเริ่มต้น
                            </Link>
                        </div>
                    </div>

                    {/* แถบทางลัดโมดูลงานการเงินและทะเบียนคุม */}
                    <div className="pt-3 border-t border-teal-500/25 flex flex-wrap items-center gap-2 text-xs">
                        <Link
                            href="/smartschool/finance/payment-memos"
                            className="px-3 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <FileSpreadsheet className="w-4 h-4" /> บันทึกขออนุมัติจ่ายทั่วไป
                        </Link>
                        <Link
                            href="/smartschool/finance/ledgers"
                            className="px-3 py-2 bg-cyan-800 hover:bg-cyan-700 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <BookOpen className="w-4 h-4" /> ทะเบียนคุมเงินนอกงบประมาณ
                        </Link>
                        <Link
                            href="/smartschool/finance/bank-ledgers"
                            className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <Landmark className="w-4 h-4" /> ทะเบียนคุมเงินฝากธนาคาร
                        </Link>
                        <Link
                            href="/smartschool/finance/monthly-balance"
                            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-600 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <ClipboardList className="w-4 h-4" /> รายงานประเภทเงินคงเหลือ (รายเดือน)
                        </Link>
                        <Link
                            href="/smartschool/finance/revenue-report"
                            className="px-3 py-2 bg-cyan-700 hover:bg-cyan-600 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <FileBarChart2 className="w-4 h-4" /> รายงานรับ–จ่ายเงินรายได้ฯ
                        </Link>
                        <Link
                            href="/smartschool/finance/treasury-remittance"
                            className="px-3 py-2 bg-sky-800 hover:bg-sky-700 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <Building2 className="w-4 h-4" /> นำส่งเงินรายได้แผ่นดิน
                        </Link>
                        <Link
                            href="/smartschool/finance/service-contracts"
                            className="px-3 py-2 bg-emerald-800 hover:bg-emerald-700 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <Briefcase className="w-4 h-4" /> จ้างเหมาบริการรายปี
                        </Link>
                        <Link
                            href="/smartschool/finance/subsidy-return"
                            className="px-3 py-2 bg-indigo-800 hover:bg-indigo-700 rounded-lg font-bold inline-flex items-center gap-1.5 transition"
                        >
                            <GraduationCap className="w-4 h-4" /> ส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน
                        </Link>
                    </div>
                </div>

                {/* ================= สรุปยอดคงเหลือ ณ วันรายงานล่าสุด ================= */}
                {latestReport && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="bg-[#002B49] border border-gray-700/80 rounded-xl p-4">
                            <div className="text-[11px] text-gray-400 flex items-center justify-between">
                                <span>เงินสดในมือ ({toThaiShortDate(latestReport.report_date)})</span>
                                <Wallet className="w-4 h-4 text-gray-400" />
                            </div>
                            <div className="text-lg font-bold font-mono text-white mt-1">{fmtMoney(latestCash)} ฿</div>
                        </div>
                        <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4">
                            <div className="text-[11px] text-teal-300 flex items-center justify-between">
                                <span>เงินฝากธนาคารรวม</span>
                                <Landmark className="w-4 h-4 text-teal-400" />
                            </div>
                            <div className="text-lg font-bold font-mono text-teal-300 mt-1">{fmtMoney(latestBank)} ฿</div>
                        </div>
                        <div className="bg-[#002B49] border border-amber-500/40 rounded-xl p-4">
                            <div className="text-[11px] text-amber-300 flex items-center justify-between">
                                <span>ลูกหนี้เงินยืมคงค้าง</span>
                                <FileWarning className="w-4 h-4 text-amber-400" />
                            </div>
                            <div className="text-lg font-bold font-mono text-amber-200 mt-1">{fmtMoney(latestLoan)} ฿</div>
                        </div>
                        <div className="bg-[#002B49] border border-emerald-500/50 rounded-xl p-4">
                            <div className="text-[11px] text-[#98FB98] font-bold">รวมเงินคงเหลือทั้งสิ้นล่าสุด</div>
                            <div className="text-lg font-black font-mono text-[#98FB98] mt-1">{fmtMoney(latestGrandTotal)} ฿</div>
                        </div>
                    </div>
                )}

                {/* ================= วันที่รอสร้างรายงาน (Pending Dates) ================= */}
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
                                    className="px-4 py-2.5 bg-[#0B1528] hover:bg-amber-900/50 border border-amber-400/70 rounded-xl text-xs flex items-center gap-2.5 transition shadow disabled:opacity-60"
                                >
                                    <PlusCircle className={`w-4 h-4 text-amber-300 ${isGenerating === p.date ? 'animate-spin' : ''}`} />
                                    <div className="text-left">
                                        <div className="font-bold text-white">
                                            {isGenerating === p.date ? 'กำลังสร้างรายงาน...' : `สร้างรายงานวันที่ ${toThaiShortDate(p.date)}`}
                                        </div>
                                        <div className="text-[11px] text-amber-200">
                                            {p.count} รายการเคลื่อนไหว {p.totalAmount ? `(${fmtMoney(p.totalAmount)} ฿)` : ''}
                                        </div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* ================= ตารางรายงานที่สร้างแล้ว ================= */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    <div className="px-5 py-3 bg-[#0B1528] border-b border-gray-700 text-xs font-bold text-teal-300 flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4" /> ประวัติรายงานเงินคงเหลือประจำวัน ({reports.length} ฉบับ)
                    </div>

                    {isLoading ? (
                        <div className="p-10 text-center text-teal-300 text-sm">กำลังโหลดข้อมูล...</div>
                    ) : reports.length === 0 ? (
                        <div className="p-10 text-center text-gray-400 text-sm">
                            ยังไม่มีรายงานเงินคงเหลือประจำวัน กดปุ่มด้านบนเพื่อสร้างรายงานวันแรกครับ
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-[#0B1528]/70 text-gray-300 border-b border-gray-700">
                                    <tr>
                                        <th className="py-3 px-4 w-44">วันที่รายงาน</th>
                                        <th className="py-3 px-3 text-right">เงินสดในมือ (฿)</th>
                                        <th className="py-3 px-3 text-right">เงินฝากธนาคารรวม (฿)</th>
                                        <th className="py-3 px-3 text-right">ลูกหนี้เงินยืมคงค้าง (฿)</th>
                                        <th className="py-3 px-3 text-right">รวมเงินคงเหลือทั้งสิ้น (฿)</th>
                                        <th className="py-3 px-3 w-40 text-center">สถานะบัญชี</th>
                                        <th className="py-3 px-4 w-52 text-center">จัดการ / พิมพ์รายงาน A4</th>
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
                                                <td className="py-3 px-4 font-bold text-amber-300">
                                                    <div>{toThaiShortDate(r.report_date)}</div>
                                                    {r.is_opening_balance && (
                                                        <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-emerald-300">
                                                            ยอดยกมาเริ่มต้น
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-3 px-3 text-right font-mono">{fmtMoney(cash)}</td>
                                                <td className="py-3 px-3 text-right font-mono text-teal-300">{fmtMoney(bankTotal)}</td>
                                                <td className="py-3 px-3 text-right font-mono text-amber-200">{fmtMoney(loanTotal)}</td>
                                                <td className="py-3 px-3 text-right font-mono font-bold text-[#98FB98]">
                                                    {fmtMoney(grandTotal)}
                                                </td>
                                                <td className="py-3 px-3 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleVerify(r.id, r.is_verified)}
                                                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 transition ${
                                                            r.is_verified
                                                                ? 'bg-emerald-900/70 text-emerald-300 border-emerald-400'
                                                                : 'bg-slate-800 text-gray-300 border-gray-600 hover:border-emerald-400'
                                                        }`}
                                                    >
                                                        <ShieldCheck className="w-3.5 h-3.5" />
                                                        {r.is_verified ? 'ตรวจรับบัญชีแล้ว' : 'รอตรวจรับบัญชี'}
                                                    </button>
                                                </td>
                                                <td className="py-3 px-4 text-center">
                                                    <div className="inline-flex items-center justify-center gap-1.5">
                                                        {!r.is_opening_balance && (
                                                            <button
                                                                type="button"
                                                                disabled={isGenerating !== null}
                                                                onClick={() => handleGenerate(r.report_date)}
                                                                title="คำนวณยอดรายงานวันนี้อีกครั้ง"
                                                                className="px-2.5 py-1.5 bg-amber-700 hover:bg-amber-600 disabled:opacity-60 rounded-lg text-white font-bold inline-flex items-center gap-1 transition"
                                                            >
                                                                <RefreshCw
                                                                    className={`w-3.5 h-3.5 ${isGenerating === r.report_date ? 'animate-spin' : ''}`}
                                                                />
                                                                <span>คำนวณใหม่</span>
                                                            </button>
                                                        )}
                                                        <Link
                                                            href={`/smartschool/finance/daily-report/${r.id}/preview`}
                                                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white font-bold inline-flex items-center gap-1 transition"
                                                        >
                                                            <Printer className="w-3.5 h-3.5" />
                                                            <span>พิมพ์ A4</span>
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

            <OutstandingLoansModal
                isOpen={isLoanModalOpen}
                onClose={() => setIsLoanModalOpen(false)}
                loans={activeLoans}
                title="สรุปสัญญาการยืมเงินที่ยังค้างส่งใช้คืน (สถานะปัจจุบัน)"
            />
        </div>
    )
}