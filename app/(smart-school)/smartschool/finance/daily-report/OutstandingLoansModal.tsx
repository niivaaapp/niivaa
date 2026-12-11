'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { X, FileWarning, Clock, CheckCircle2, ExternalLink, AlertTriangle } from 'lucide-react'

export interface OutstandingLoanItem {
    id?: string | null
    loan_no: string
    borrower_name: string
    fund_type: string
    amount: number
    loan_date?: string | null
    due_date?: string | null
    purpose?: string | null
    loan_type?: string | null
}

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const parseLocalYMD = (dateStr?: string | null): Date | null => {
    if (!dateStr) return null
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    const d = new Date(dateStr)
    return isNaN(d.getTime()) ? null : d
}

const toThaiShortDate = (dateStr?: string | null) => {
    const d = parseLocalYMD(dateStr)
    if (!d) return '-'
    return `${d.getDate()} ${THAI_SHORT_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
}

export default function OutstandingLoansModal({
    isOpen,
    onClose,
    loans,
    referenceDate,
    title = 'สรุปสัญญาการยืมเงินคงค้างส่งใช้คืน'
}: {
    isOpen: boolean
    onClose: () => void
    loans: OutstandingLoanItem[]
    referenceDate?: string | null
    title?: string
}) {
    const refDateObj = useMemo(() => {
        const parsed = parseLocalYMD(referenceDate)
        if (parsed) return parsed
        const now = new Date()
        return new Date(now.getFullYear(), now.getMonth(), now.getDate())
    }, [referenceDate])

    const enrichedLoans = useMemo(() => {
        return (loans || []).map(l => {
            const due = parseLocalYMD(l.due_date)
            let diffDays: number | null = null
            if (due) {
                diffDays = Math.round((due.getTime() - refDateObj.getTime()) / (1000 * 60 * 60 * 24))
            }
            return { ...l, diffDays }
        })
    }, [loans, refDateObj])

    const totalAmount = useMemo(
        () => enrichedLoans.reduce((s, l) => s + Number(l.amount || 0), 0),
        [enrichedLoans]
    )

    const overdueCount = useMemo(
        () => enrichedLoans.filter(l => l.diffDays !== null && l.diffDays < 0).length,
        [enrichedLoans]
    )

    const dueSoonCount = useMemo(
        () => enrichedLoans.filter(l => l.diffDays !== null && l.diffDays >= 0 && l.diffDays <= 5).length,
        [enrichedLoans]
    )

    const byFundSummary = useMemo(() => {
        const map = new Map<string, { fund_type: string; count: number; amount: number }>()
        enrichedLoans.forEach(l => {
            const key = l.fund_type || 'ไม่ระบุประเภทเงิน'
            if (!map.has(key)) map.set(key, { fund_type: key, count: 0, amount: 0 })
            const cur = map.get(key)!
            cur.count += 1
            cur.amount += Number(l.amount || 0)
        })
        return Array.from(map.values()).sort((a, b) => b.amount - a.amount)
    }, [enrichedLoans])

    if (!isOpen) return null

    return (
        <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
            onClick={onClose}
        >
            <div
                className="bg-[#002B49] border border-teal-500/60 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl text-white overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 bg-[#0B1528] border-b border-teal-500/40 flex justify-between items-center gap-3">
                    <div>
                        <h2 className="text-base font-bold text-[#98FB98] flex items-center gap-2">
                            <FileWarning className="w-5 h-5 text-amber-300" />
                            {title}
                        </h2>
                        <p className="text-xs text-gray-400 mt-0.5">
                            ณ วันที่ {toThaiShortDate(referenceDate || new Date().toISOString().slice(0, 10))}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg bg-[#002B49] hover:bg-red-900/70 text-gray-300 hover:text-white transition"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 overflow-y-auto space-y-4 text-xs">
                    {/* KPI Summary Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-[#0B1528] border border-teal-500/40 rounded-xl p-3">
                            <div className="text-gray-400">สัญญาคงค้างทั้งหมด</div>
                            <div className="text-xl font-bold text-white mt-0.5">{enrichedLoans.length} ฉบับ</div>
                        </div>
                        <div className="bg-[#0B1528] border border-amber-500/50 rounded-xl p-3">
                            <div className="text-amber-300">ยอดเงินยืมค้างส่งใช้รวม</div>
                            <div className="text-xl font-mono font-bold text-[#98FB98] mt-0.5">
                                {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                            </div>
                        </div>
                        <div className="bg-[#0B1528] border border-red-500/50 rounded-xl p-3">
                            <div className="text-red-300 flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" /> เกินกำหนดส่งใช้
                            </div>
                            <div className="text-xl font-bold text-red-400 mt-0.5">{overdueCount} ฉบับ</div>
                        </div>
                        <div className="bg-[#0B1528] border border-sky-500/40 rounded-xl p-3">
                            <div className="text-sky-300 flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" /> ใกล้ครบกำหนด (≤ 5 วัน)
                            </div>
                            <div className="text-xl font-bold text-sky-300 mt-0.5">{dueSoonCount} ฉบับ</div>
                        </div>
                    </div>

                    {/* สรุปแยกตามประเภทเงิน */}
                    {byFundSummary.length > 0 && (
                        <div className="bg-[#0B1528]/70 border border-gray-700 rounded-xl p-3">
                            <div className="text-[11px] font-bold text-teal-300 mb-2">สรุปยอดค้างแยกตามประเภทเงิน</div>
                            <div className="flex flex-wrap gap-2">
                                {byFundSummary.map(g => (
                                    <div
                                        key={g.fund_type}
                                        className="px-3 py-1.5 rounded-lg bg-[#002B49] border border-teal-500/40 flex items-center gap-2"
                                    >
                                        <span className="text-gray-200 font-bold">{g.fund_type}</span>
                                        <span className="text-gray-400">({g.count} ฉบับ)</span>
                                        <span className="font-mono font-bold text-amber-300">
                                            {g.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* ตารางรายการสัญญาคงค้าง */}
                    {enrichedLoans.length === 0 ? (
                        <div className="bg-[#0B1528] border border-emerald-500/40 rounded-xl py-10 text-center space-y-1.5">
                            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                            <div className="font-bold text-emerald-300 text-sm">ไม่มีสัญญาการยืมเงินค้างส่งใช้คืน</div>
                            <div className="text-gray-400">ลูกหนี้เงินยืมทุกสัญญาได้ดำเนินการส่งใช้ครบถ้วนแล้ว</div>
                        </div>
                    ) : (
                        <div className="bg-[#0B1528] border border-gray-700 rounded-xl overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-[#001E33] text-gray-300 border-b border-gray-700">
                                        <tr>
                                            <th className="py-2.5 px-3 w-10 text-center">#</th>
                                            <th className="py-2.5 px-3 w-28">เลขที่สัญญา</th>
                                            <th className="py-2.5 px-3">ผู้ยืม / วัตถุประสงค์</th>
                                            <th className="py-2.5 px-3 w-36">ประเภทเงิน</th>
                                            <th className="py-2.5 px-3 w-28">วันครบกำหนด</th>
                                            <th className="py-2.5 px-3 w-28 text-right">ยอดคงค้าง (฿)</th>
                                            <th className="py-2.5 px-3 w-20 text-center">แบบ 8500</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-800">
                                        {enrichedLoans.map((l, idx) => {
                                            let badge = <span className="text-gray-400">-</span>
                                            if (l.diffDays !== null) {
                                                if (l.diffDays < 0) {
                                                    badge = (
                                                        <span className="inline-block px-1.5 py-0.5 rounded bg-red-900/70 text-red-200 border border-red-500/60 text-[10px] font-bold">
                                                            เกิน {Math.abs(l.diffDays)} วัน
                                                        </span>
                                                    )
                                                } else if (l.diffDays <= 5) {
                                                    badge = (
                                                        <span className="inline-block px-1.5 py-0.5 rounded bg-amber-900/70 text-amber-200 border border-amber-500/60 text-[10px] font-bold">
                                                            เหลือ {l.diffDays} วัน
                                                        </span>
                                                    )
                                                } else {
                                                    badge = (
                                                        <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-900/60 text-emerald-300 text-[10px]">
                                                            เหลือ {l.diffDays} วัน
                                                        </span>
                                                    )
                                                }
                                            }

                                            return (
                                                <tr key={`${l.loan_no}-${idx}`} className="hover:bg-[#002B49]/50">
                                                    <td className="py-2.5 px-3 text-center text-gray-400">{idx + 1}</td>
                                                    <td className="py-2.5 px-3 font-bold text-amber-300 whitespace-nowrap">
                                                        <div>{l.loan_no}</div>
                                                        {l.loan_date && (
                                                            <div className="text-[10px] font-normal text-gray-400">
                                                                ยืม {toThaiShortDate(l.loan_date)}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-3">
                                                        <div className="font-bold text-white">{l.borrower_name || '-'}</div>
                                                        {l.purpose && (
                                                            <div className="text-[11px] text-gray-400 line-clamp-1">{l.purpose}</div>
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-teal-300 font-bold">{l.fund_type || '-'}</td>
                                                    <td className="py-2.5 px-3 whitespace-nowrap">
                                                        <div className="text-gray-200">{toThaiShortDate(l.due_date)}</div>
                                                        <div className="mt-0.5">{badge}</div>
                                                    </td>
                                                    <td className="py-2.5 px-3 text-right font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                        {Number(l.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                    </td>
                                                    <td className="py-2.5 px-3 text-center">
                                                        {l.id ? (
                                                            <Link
                                                                href={`/smartschool/loans/${l.id}/preview`}
                                                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-700 hover:bg-teal-600 text-white text-[11px] font-bold"
                                                            >
                                                                ดู <ExternalLink className="w-3 h-3" />
                                                            </Link>
                                                        ) : (
                                                            <span className="text-gray-500 text-[10px]">ยอดยกมา</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-3 bg-[#0B1528] border-t border-gray-700 flex justify-between items-center text-xs">
                    <Link
                        href="/smartschool/loans"
                        className="text-teal-300 hover:underline flex items-center gap-1 font-bold"
                    >
                        ไปที่ทะเบียนคุมเงินยืมทั้งหมด <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold text-white"
                    >
                        ปิดหน้าต่าง
                    </button>
                </div>
            </div>
        </div>
    )
}