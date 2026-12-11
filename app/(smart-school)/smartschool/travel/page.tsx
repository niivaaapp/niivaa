'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Plus, Search, Printer,FileCheck2, Edit3, Trash2, Calendar,
    Users, Wallet, AlertTriangle, CheckCircle2, Clock, Car, Bus
} from 'lucide-react'
import { getTravelList, updateTravelStatus, deleteTravelRequest } from './actions'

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

const STATUS_OPTIONS = [
    { value: 'DRAFT', label: 'รออนุมัติ', color: 'bg-slate-700 text-slate-200 border-slate-500' },
    { value: 'APPROVED', label: 'อนุมัติแล้ว', color: 'bg-teal-900/70 text-[#98FB98] border-teal-500' },
    { value: 'DISBURSED', label: 'จ่ายเงินยืมแล้ว', color: 'bg-amber-900/60 text-amber-300 border-amber-500' },
    { value: 'SETTLED', label: 'ส่งใช้/เบิกจ่ายเสร็จสิ้น', color: 'bg-emerald-900/70 text-emerald-300 border-emerald-400' }
]

export default function TravelRegistryPage() {
    const [items, setItems] = useState<any[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [search, setSearch] = useState('')
    const [filterTab, setFilterTab] = useState<'ALL' | 'DRAFT' | 'APPROVED' | 'LOAN' | 'DUE_SOON'>('ALL')

    useEffect(() => {
        loadData()
    }, [])

    const handleStatusChange = async (id: string, newStatus: string) => {
        const res = await updateTravelStatus(id, newStatus)
        if (res.success) {
            setItems(prev => prev.map(it => it.id === id ? { ...it, status: newStatus } : it))
        } else {
            alert('อัปเดตสถานะไม่สำเร็จ: ' + res.error)
        }
    }

    const handleDelete = async (id: string, title: string) => {
        if (!confirm(`ยืนยันการลบคำขอไปราชการ\n"${title}"\n(รวมถึงสัญญาเงินยืมที่ผูกอยู่) ใช่หรือไม่?`)) return
        const res = await deleteTravelRequest(id)
        if (res.success) {
            setItems(prev => prev.filter(it => it.id !== id))
        } else {
            alert('ลบข้อมูลไม่สำเร็จ: ' + res.error)
        }
    }

    const stats = useMemo(() => {
        const totalCount = items.length
        const totalBudget = items.reduce((s, it) => s + Number(it.grand_total || 0), 0)
        const loanItems = items.filter(it => it.loan && it.status !== 'SETTLED')
        const totalLoan = loanItems.reduce((s, it) => s + Number(it.loan?.loan_amount || 0), 0)
        const dueSoonCount = loanItems.filter(it => {
            const days = getDaysRemaining(it.loan?.due_date)
            return days !== null && days <= 5
        }).length
        return { totalCount, totalBudget, loanCount: loanItems.length, totalLoan, dueSoonCount }
    }, [items])

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase()
        return items.filter(it => {
            if (filterTab === 'DRAFT' && (it.status || 'DRAFT') !== 'DRAFT') return false
            if (filterTab === 'APPROVED' && it.status !== 'APPROVED') return false
            if (filterTab === 'LOAN' && !it.loan) return false
            if (filterTab === 'DUE_SOON') {
                if (!it.loan || it.status === 'SETTLED') return false
                const days = getDaysRemaining(it.loan.due_date)
                if (days === null || days > 5) return false
            }
            if (!q) return true
            const hay = `${it.doc_no || ''} ${it.training_title || ''} ${it.venue || ''} ${it.requester_name || ''} ${it.loan?.loan_no || ''}`.toLowerCase()
            return hay.includes(q)
        })
    }, [items, search, filterTab])
    const [errorMsg, setErrorMsg] = useState('')

    const loadData = async () => {
        setIsLoading(true)
        setErrorMsg('')
        const res = await getTravelList()
        if (res.success && res.data) {
            setItems(res.data)
        } else {
            setErrorMsg(res.error || 'ไม่สามารถโหลดข้อมูลได้')
        }
        setIsLoading(false)
    }
    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* HEADER */}
                <div className="flex flex-wrap justify-between items-center gap-4 bg-[#002B49] border border-[#008080]/60 rounded-xl p-5 shadow-xl">
                    <div>
                        <h1 className="text-xl font-bold text-[#98FB98]">ทะเบียนคำขออนุมัติเดินทางไปราชการ &amp; สัญญาเงินยืม</h1>
                        <p className="text-xs text-gray-300 mt-0.5">ติดตามสถานะคำขออนุมัติ พิมพ์ชุดเอกสาร A4 และแจ้งเตือนกำหนดส่งใช้เงินยืม (15 วัน)</p>
                    </div>
                    <Link
                        href="/smartschool/travel/new"
                        className="px-4 py-2.5 bg-[#008080] hover:bg-[#006666] text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-lg transition"
                    >
                        <Plus className="w-4 h-4" /> สร้างคำขอไปราชการใหม่
                    </Link>
                </div>

                {/* KPI CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4">
                        <div className="text-xs text-gray-300 flex items-center gap-1.5"><Calendar className="w-4 h-4 text-teal-400" /> คำขอไปราชการทั้งหมด</div>
                        <div className="text-2xl font-bold text-white mt-1">{stats.totalCount} <span className="text-xs font-normal text-gray-400">รายการ</span></div>
                    </div>
                    <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4">
                        <div className="text-xs text-gray-300 flex items-center gap-1.5"><Wallet className="w-4 h-4 text-[#98FB98]" /> ยอดประมาณการรวม</div>
                        <div className="text-2xl font-bold text-[#98FB98] font-mono mt-1">{stats.totalBudget.toLocaleString('th-TH', { minimumFractionDigits: 2 })} <span className="text-xs font-sans text-gray-400">฿</span></div>
                    </div>
                    <div className="bg-[#002B49] border border-amber-500/40 rounded-xl p-4">
                        <div className="text-xs text-gray-300 flex items-center gap-1.5"><Clock className="w-4 h-4 text-amber-400" /> สัญญาเงินยืมค้างส่งใช้</div>
                        <div className="text-2xl font-bold text-amber-300 font-mono mt-1">{stats.totalLoan.toLocaleString('th-TH', { minimumFractionDigits: 2 })} <span className="text-xs font-sans text-gray-400">฿ ({stats.loanCount} สัญญา)</span></div>
                    </div>
                    <div className={`rounded-xl p-4 border ${stats.dueSoonCount > 0 ? 'bg-red-950/50 border-red-500/70' : 'bg-[#002B49] border-gray-700'}`}>
                        <div className="text-xs text-gray-300 flex items-center gap-1.5">
                            {stats.dueSoonCount > 0 ? <AlertTriangle className="w-4 h-4 text-red-400" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                            เงินยืมใกล้ครบ/เกินกำหนด (≤ 5 วัน)
                        </div>
                        <div className={`text-2xl font-bold mt-1 ${stats.dueSoonCount > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                            {stats.dueSoonCount} <span className="text-xs font-normal text-gray-400">สัญญา</span>
                        </div>
                    </div>
                </div>

                {/* FILTER & SEARCH */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 flex flex-wrap justify-between items-center gap-3">
                    <div className="flex flex-wrap gap-2 text-xs">
                        {[
                            { key: 'ALL', label: `ทั้งหมด (${items.length})` },
                            { key: 'DRAFT', label: 'รออนุมัติ' },
                            { key: 'APPROVED', label: 'อนุมัติแล้ว' },
                            { key: 'LOAN', label: 'มีสัญญายืมเงิน' },
                            { key: 'DUE_SOON', label: `ใกล้ครบกำหนดคืน (${stats.dueSoonCount})` }
                        ].map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setFilterTab(tab.key as any)}
                                className={`px-3 py-1.5 rounded-lg font-bold border transition ${filterTab === tab.key
                                    ? 'bg-[#008080] border-[#98FB98] text-white'
                                    : 'bg-[#0B1528] border-gray-600 text-gray-300 hover:border-teal-500'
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
                            placeholder="ค้นหาเลขที่, เรื่อง, ผู้ขอ, เลข บย..."
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white focus:border-teal-400 focus:outline-none"
                        />
                    </div>
                </div>
                {errorMsg && (
                    <div className="bg-red-950/70 border border-red-500 text-red-200 px-4 py-3 rounded-xl text-xs">
                        ข้อผิดพลาดในการโหลดข้อมูล: {errorMsg}
                    </div>
                )}
                {/* DATA TABLE */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    {isLoading ? (
                        <div className="p-10 text-center text-teal-300 text-sm">กำลังโหลดทะเบียนคำขอเดินทางไปราชการ...</div>
                    ) : filteredItems.length === 0 ? (
                        <div className="p-10 text-center text-gray-400 text-sm">ไม่พบรายการคำขอเดินทางไปราชการ</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left">
                                <thead className="bg-[#0B1528] text-teal-300 border-b border-gray-700">
                                    <tr>
                                        <th className="py-3 px-3 w-36">เลขที่ / วันที่</th>
                                        <th className="py-3 px-3">เรื่อง / สถานที่ / วันเดินทาง</th>
                                        <th className="py-3 px-3 w-40">คณะเดินทาง / รถ</th>
                                        <th className="py-3 px-3 w-44 text-right">ยอดเงิน / สัญญายืม</th>
                                        <th className="py-3 px-3 w-40 text-center">สถานะ</th>
                                        <th className="py-3 px-3 w-36 text-center">จัดการ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700/70">
                                    {filteredItems.map(it => {
                                        const travelersCount = Array.isArray(it.travelers) ? it.travelers.length : 0
                                        const privCount = Array.isArray(it.private_vehicles) ? it.private_vehicles.length : 0
                                        const govCount = it.use_gov_vehicle && Array.isArray(it.gov_vehicles) ? it.gov_vehicles.length : 0
                                        const daysLeft = it.loan && it.status !== 'SETTLED' ? getDaysRemaining(it.loan.due_date) : null
                                        const currentStatus = it.status || 'DRAFT'
                                        const statusStyle = STATUS_OPTIONS.find(s => s.value === currentStatus)?.color || STATUS_OPTIONS[0].color

                                        return (
                                            <tr key={it.id} className="hover:bg-[#0B1528]/50 transition">
                                                <td className="py-3 px-3 align-top">
                                                    <div className="font-bold text-white">{it.doc_no || '-'}</div>
                                                    <div className="text-[11px] text-gray-400">{toThaiShortDate(it.doc_date)}</div>
                                                    <div className="text-[11px] text-teal-300 mt-1">{it.requester_name}</div>
                                                </td>

                                                <td className="py-3 px-3 align-top">
                                                    <div className="font-bold text-white text-sm leading-snug">{it.training_title}</div>
                                                    <div className="text-gray-300 mt-0.5">ณ {it.venue || '-'} {it.province ? `จ.${it.province}` : ''}</div>
                                                    <div className="text-[11px] text-amber-200 mt-0.5">
                                                        เดินทาง: {toThaiShortDate(it.event_start_date)} – {toThaiShortDate(it.event_end_date)} ({it.per_diem_days || 0} วัน)
                                                    </div>
                                                </td>

                                                <td className="py-3 px-3 align-top space-y-1">
                                                    <div className="flex items-center gap-1 text-white font-bold">
                                                        <Users className="w-3.5 h-3.5 text-teal-400" /> {travelersCount} คน
                                                    </div>
                                                    {privCount > 0 && (
                                                        <div className="flex items-center gap-1 text-[11px] text-amber-300">
                                                            <Car className="w-3.5 h-3.5" /> รถส่วนตัว {privCount} คัน
                                                        </div>
                                                    )}
                                                    {govCount > 0 && (
                                                        <div className="flex items-center gap-1 text-[11px] text-blue-300">
                                                            <Bus className="w-3.5 h-3.5" /> รถส่วนกลาง {govCount} คัน
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="py-3 px-3 align-top text-right">
                                                    <div className="font-mono font-bold text-[#98FB98] text-sm">
                                                        {Number(it.grand_total || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                                    </div>
                                                    <div className="text-[11px] text-gray-400">{it.fund_type}</div>
                                                    {it.loan && (
                                                        <div className="mt-1 inline-block text-right">
                                                            <span className="px-2 py-0.5 rounded bg-amber-900/60 border border-amber-500/60 text-amber-200 font-bold text-[11px]">
                                                                {it.loan.loan_no}
                                                            </span>
                                                            {daysLeft !== null && (
                                                                <div className={`text-[10px] mt-0.5 font-bold ${daysLeft < 0 ? 'text-red-400' : daysLeft <= 5 ? 'text-amber-400' : 'text-gray-400'}`}>
                                                                    {daysLeft < 0
                                                                        ? `เกินกำหนด ${Math.abs(daysLeft)} วัน`
                                                                        : `ครบกำหนดคืนอีก ${daysLeft} วัน (${toThaiShortDate(it.loan.due_date)})`}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>

                                                <td className="py-3 px-3 align-top text-center">
                                                    <select
                                                        value={currentStatus}
                                                        onChange={e => handleStatusChange(it.id, e.target.value)}
                                                        className={`w-full rounded-lg px-2 py-1 text-[11px] font-bold border cursor-pointer focus:outline-none ${statusStyle}`}
                                                    >
                                                        {STATUS_OPTIONS.map(opt => (
                                                            <option key={opt.value} value={opt.value} className="bg-[#0B1528] text-white">
                                                                {opt.label}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </td>

                                                <td className="py-3 px-3 align-top">
                                                    <div className="flex items-center justify-center gap-1.5">
                                                       <Link
    href={`/smartschool/travel/${it.id}/settle`}
    className="p-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white"
    title="เบิกจ่ายจริง / ส่งใช้เงินยืม (แบบ 8708 & บก.111)"
>
    <FileCheck2 className="w-4 h-4" />
</Link>
                                                        <Link
                                                            href={`/smartschool/travel/${it.id}/preview`}
                                                            className="p-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-white"
                                                            title="พิมพ์ชุดเอกสาร A4"
                                                        >
                                                            <Printer className="w-4 h-4" />
                                                        </Link>
                                                        <Link
                                                            href={`/smartschool/travel/new?id=${it.id}`}
                                                            className="p-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg text-white"
                                                            title="แก้ไขข้อมูล"
                                                        >
                                                            <Edit3 className="w-4 h-4" />
                                                        </Link>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(it.id, it.training_title)}
                                                            className="p-1.5 bg-red-700/80 hover:bg-red-600 rounded-lg text-white"
                                                            title="ลบรายการ"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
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