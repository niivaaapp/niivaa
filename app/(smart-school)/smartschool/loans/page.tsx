'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Search, Printer, Wallet, Clock, AlertTriangle,
    CheckCircle2, FileCheck2, ArrowLeft, FileText
} from 'lucide-react'
import { getLoanRegistry, updateLoanStatus } from './actions'

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    const m = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear() + 543}`
}

const getDaysRemaining = (dueDateStr?: string | null) => {
    if (!dueDateStr) return null
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const due = new Date(dueDateStr)
    due.setHours(0, 0, 0, 0)
    return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
}

const LOAN_STATUS_OPTIONS = [
    { value: 'DRAFT', label: 'รออนุมัติยืม', color: 'bg-slate-700 text-slate-200 border-slate-500' },
    { value: 'APPROVED', label: 'อนุมัติแล้ว (รอจ่าย)', color: 'bg-blue-900/70 text-blue-200 border-blue-500' },
    { value: 'DISBURSED', label: 'จ่ายเงินยืมแล้ว (ลูกหนี้)', color: 'bg-amber-900/60 text-amber-300 border-amber-500' },
    { value: 'SETTLED', label: 'ส่งใช้ครบถ้วนแล้ว', color: 'bg-emerald-900/70 text-emerald-300 border-emerald-400' },
    { value: 'CANCELLED', label: 'ยกเลิกสัญญา', color: 'bg-red-950/70 text-red-300 border-red-500' }
]

export default function LoanRegistryPage() {
    const [items, setItems] = useState<any[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [errorMsg, setErrorMsg] = useState('')
    const [search, setSearch] = useState('')
    const [filterTab, setFilterTab] = useState<'ALL' | 'OUTSTANDING' | 'DUE_SOON' | 'SETTLED'>('ALL')

    const loadData = async () => {
        setIsLoading(true)
        setErrorMsg('')
        const res = await getLoanRegistry()
        if (res.success && res.data) {
            setItems(res.data.items)
        } else {
            setErrorMsg(res.error || 'ไม่สามารถโหลดข้อมูลทะเบียนเงินยืมได้')
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadData()
    }, [])

    const handleStatusChange = async (loanId: string, newStatus: string) => {
        const res = await updateLoanStatus(loanId, newStatus)
        if (res.success) {
            setItems(prev => prev.map(it => it.id === loanId ? { ...it, status: newStatus } : it))
        } else {
            alert('อัปเดตสถานะไม่สำเร็จ: ' + res.error)
        }
    }

    const stats = useMemo(() => {
        const active = items.filter(it => it.status !== 'CANCELLED')
        const outstanding = active.filter(it => it.status !== 'SETTLED')
        const settled = active.filter(it => it.status === 'SETTLED')
        const totalOutstandingAmt = outstanding.reduce((s, it) => s + Number(it.loan_amount || 0), 0)
        const dueSoon = outstanding.filter(it => {
            const d = getDaysRemaining(it.due_date)
            return d !== null && d <= 5
        })
        return {
            totalCount: active.length,
            outstandingCount: outstanding.length,
            totalOutstandingAmt,
            dueSoonCount: dueSoon.length,
            settledCount: settled.length
        }
    }, [items])

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase()
        return items.filter(it => {
            const st = it.status || 'DRAFT'
            if (filterTab === 'OUTSTANDING' && (st === 'SETTLED' || st === 'CANCELLED')) return false
            if (filterTab === 'SETTLED' && st !== 'SETTLED') return false
            if (filterTab === 'DUE_SOON') {
                if (st === 'SETTLED' || st === 'CANCELLED') return false
                const d = getDaysRemaining(it.due_date)
                if (d === null || d > 5) return false
            }
            if (!q) return true
            const hay = `${it.loan_no || ''} ${it.borrower_name || ''} ${it.purpose || ''} ${it.fund_type || ''} ${it.travel?.doc_no || ''}`.toLowerCase()
            return hay.includes(q)
        })
    }, [items, search, filterTab])

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* HEADER */}
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>

                <div className="flex flex-wrap justify-between items-center gap-4 bg-[#002B49] border border-amber-500/60 rounded-xl p-5 shadow-xl">
                    <div>
                        <Link href="/smartschool/travel" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> ไปหน้าทะเบียนคำขอเดินทางไปราชการ
                        </Link>
                        <h1 className="text-xl font-bold text-amber-300">ทะเบียนคุมสัญญาการยืมเงิน (แบบ 8500)</h1>
                        <p className="text-xs text-gray-300 mt-0.5">ติดตามลูกหนี้เงินยืมคงค้าง แจ้งเตือนครบกำหนดส่งใช้ และพิมพ์รายการส่งใช้ด้านหลังแบบ 8500</p>
                    </div>
                    <Link href="/smartschool/loans/new">+ สร้างใบยืมทั่วไป (โครงการ/กิจกรรม)</Link>
                    <Link
                        href="/smartschool/travel/new"
                        className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] text-white rounded-lg text-xs font-bold flex items-center gap-2 shadow-lg transition"
                    >
                        <FileText className="w-4 h-4" /> สร้างคำขอไปราชการ + ยืมเงิน
                    </Link>
                </div>

                {/* KPI CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4">
                        <div className="text-xs text-gray-300 flex items-center gap-1.5"><FileText className="w-4 h-4 text-teal-400" /> สัญญาเงินยืมทั้งหมด</div>
                        <div className="text-2xl font-bold text-white mt-1">{stats.totalCount} <span className="text-xs font-normal text-gray-400">สัญญา</span></div>
                    </div>
                    <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-4">
                        <div className="text-xs text-gray-300 flex items-center gap-1.5"><Wallet className="w-4 h-4 text-amber-400" /> ลูกหนี้เงินยืมคงค้าง</div>
                        <div className="text-2xl font-bold text-amber-300 font-mono mt-1">
                            {stats.totalOutstandingAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} <span className="text-xs font-sans text-gray-400">฿ ({stats.outstandingCount} สัญญา)</span>
                        </div>
                    </div>
                    <div className={`rounded-xl p-4 border ${stats.dueSoonCount > 0 ? 'bg-red-950/50 border-red-500/70' : 'bg-[#002B49] border-gray-700'}`}>
                        <div className="text-xs text-gray-300 flex items-center gap-1.5">
                            {stats.dueSoonCount > 0 ? <AlertTriangle className="w-4 h-4 text-red-400" /> : <Clock className="w-4 h-4 text-emerald-400" />}
                            ใกล้ครบ / เกินกำหนดส่งใช้ (≤ 5 วัน)
                        </div>
                        <div className={`text-2xl font-bold mt-1 ${stats.dueSoonCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                            {stats.dueSoonCount} <span className="text-xs font-normal text-gray-400">สัญญา</span>
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-emerald-500/40 rounded-xl p-4">
                        <div className="text-xs text-gray-300 flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-400" /> ส่งใช้ครบถ้วนแล้ว</div>
                        <div className="text-2xl font-bold text-emerald-300 mt-1">{stats.settledCount} <span className="text-xs font-normal text-gray-400">สัญญา</span></div>
                    </div>
                </div>

                {/* FILTER & SEARCH */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 flex flex-wrap justify-between items-center gap-3">
                    <div className="flex flex-wrap gap-2 text-xs">
                        {[
                            { key: 'ALL', label: `ทั้งหมด (${items.length})` },
                            { key: 'OUTSTANDING', label: `ค้างส่งใช้ (${stats.outstandingCount})` },
                            { key: 'DUE_SOON', label: `ใกล้ครบ/เกินกำหนด (${stats.dueSoonCount})` },
                            { key: 'SETTLED', label: `ส่งใช้แล้ว (${stats.settledCount})` }
                        ].map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setFilterTab(tab.key as any)}
                                className={`px-3 py-1.5 rounded-lg font-bold border transition ${filterTab === tab.key
                                        ? 'bg-amber-600 border-amber-300 text-white'
                                        : 'bg-[#0B1528] border-gray-600 text-gray-300 hover:border-amber-500'
                                    }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="relative w-full md:w-72">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder="ค้นหาเลข บย, ผู้ยืม, รายการ, แหล่งเงิน..."
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                        />
                    </div>
                </div>

                {errorMsg && (
                    <div className="bg-red-950/70 border border-red-500 text-red-200 px-4 py-3 rounded-xl text-xs">
                        ข้อผิดพลาด: {errorMsg}
                    </div>
                )}

                {/* TABLE */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    {isLoading ? (
                        <div className="p-10 text-center text-amber-300 text-sm">กำลังโหลดทะเบียนคุมเงินยืม...</div>
                    ) : filteredItems.length === 0 ? (
                        <div className="p-10 text-center text-gray-400 text-sm">ไม่พบรายการสัญญาการยืมเงิน</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-[#0B1528] text-amber-300 border-b border-gray-700">
                                    <tr>
                                        <th className="py-3 px-3 w-32">เลขที่สัญญา / วันที่</th>
                                        <th className="py-3 px-3 w-44">ผู้ยืมเงิน / แหล่งเงิน</th>
                                        <th className="py-3 px-3">วัตถุประสงค์ / เอกสารอ้างอิง</th>
                                        <th className="py-3 px-3 w-40 text-right">ยอดยืม / การส่งใช้</th>
                                        <th className="py-3 px-3 w-44 text-center">สถานะสัญญา</th>
                                        <th className="py-3 px-3 w-36 text-center">จัดการ / พิมพ์</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700/70">
                                    {filteredItems.map(it => {
                                        const st = it.status || 'DRAFT'
                                        const statusStyle = LOAN_STATUS_OPTIONS.find(s => s.value === st)?.color || LOAN_STATUS_OPTIONS[0].color
                                        const daysLeft = st !== 'SETTLED' && st !== 'CANCELLED' ? getDaysRemaining(it.due_date) : null
                                        const settle = it.settlement

                                        return (
                                            <tr key={it.id} className="hover:bg-[#0B1528]/50 transition">
                                                <td className="py-3 px-3 align-top">
                                                    <div className="font-bold text-amber-300 text-sm">{it.loan_no}</div>
                                                    <div className="text-[11px] text-gray-400">ยื่น: {toThaiShortDate(it.loan_date)}</div>
                                                    <div className="text-[11px] text-gray-400">ครบกำหนด: {toThaiShortDate(it.due_date)}</div>
                                                </td>

                                                <td className="py-3 px-3 align-top">
                                                    <div className="font-bold text-white">{it.borrower_name}</div>
                                                    <div className="text-[11px] text-gray-400">{it.borrower_position || '-'}</div>
                                                    <div className="text-[11px] text-teal-300 mt-1">{it.fund_type}</div>
                                                </td>

                                                <td className="py-3 px-3 align-top">
                                                    <div className="text-white leading-snug">{it.purpose}</div>
                                                    {it.travel && (
                                                        <div className="text-[11px] text-teal-300 mt-1">
                                                            อ้างอิงบันทึกไปราชการ: {it.travel.doc_no || '-'}
                                                        </div>
                                                    )}
                                                    {daysLeft !== null && (
                                                        <div className={`text-[11px] font-bold mt-1 ${daysLeft < 0 ? 'text-red-400' : daysLeft <= 5 ? 'text-amber-400' : 'text-gray-400'}`}>
                                                            {daysLeft < 0
                                                                ? `⚠ เกินกำหนดส่งใช้แล้ว ${Math.abs(daysLeft)} วัน`
                                                                : `เหลือเวลาส่งใช้อีก ${daysLeft} วัน`}
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="py-3 px-3 align-top text-right">
                                                    <div className="font-mono font-bold text-amber-300 text-sm">
                                                        {Number(it.loan_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                                    </div>
                                                    {settle ? (
                                                        <div className="text-[11px] mt-1 space-y-0.5">
                                                            <div className="text-emerald-300">
                                                                ใบสำคัญ 8708: {Number(settle.claimed_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                                            </div>
                                                            {Number(settle.diff_amount) < 0 && (
                                                                <div className="text-blue-300">
                                                                    คืนเงินสด: {Math.abs(Number(settle.diff_amount)).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                                                </div>
                                                            )}
                                                            {Number(settle.diff_amount) > 0 && (
                                                                <div className="text-amber-200">
                                                                    เบิกเพิ่ม: {Number(settle.diff_amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                                                </div>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="text-[11px] text-gray-500 mt-1">ยังไม่บันทึกส่งใช้ (8708)</div>
                                                    )}
                                                </td>

                                                <td className="py-3 px-3 align-top text-center">
                                                    <select
                                                        value={st}
                                                        onChange={e => handleStatusChange(it.id, e.target.value)}
                                                        className={`w-full rounded-lg px-2 py-1 text-[11px] font-bold border cursor-pointer focus:outline-none ${statusStyle}`}
                                                    >
                                                        {LOAN_STATUS_OPTIONS.map(opt => (
                                                            <option key={opt.value} value={opt.value} className="bg-[#0B1528] text-white">
                                                                {opt.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </td>

                                                <td className="py-3 px-3 align-top">
                                                    <div className="flex items-center justify-center gap-1.5">
                                                        <Link
                                                            href={`/smartschool/loans/${it.id}/preview`}
                                                            className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white text-[11px] font-bold flex items-center gap-1"
                                                            title="พิมพ์แบบ 8500 ด้านหลัง (รายการส่งใช้เงินยืม)"
                                                        >
                                                            <Printer className="w-3.5 h-3.5" /> 8500 หลัง
                                                        </Link>
                                                        {it.ref_travel_request_id && (
                                                            <Link
                                                                href={`/smartschool/travel/${it.ref_travel_request_id}/settle`}
                                                                className="p-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white"
                                                                title="บันทึก/แก้ไขแบบ 8708 ส่งใช้เงินยืม"
                                                            >
                                                                <FileCheck2 className="w-4 h-4" />
                                                            </Link>
                                                        )}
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
        </div>
    )
}