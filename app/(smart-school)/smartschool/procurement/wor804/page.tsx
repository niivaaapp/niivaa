'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { ArrowLeft, Search, Zap, ArrowUpRight, PlusCircle, Wallet, FileText } from 'lucide-react'
import ProcurementGuideDrawer from '@/components/smartschool/ProcurementGuideDrawer'

interface Wor804RequestRow {
    id: string
    request_no: string | null
    activity_id: string | null
    status: string | null
    payment_method: string | null
    buyer_name: string | null
    requested_budget: number | null
    created_at: string
    activity_code: string
    activity_name: string
    budget_allocated: number
}

export default function ProcurementWor804HubPage() {
    const [items, setItems] = useState<Wor804RequestRow[]>([])
    const [searchQuery, setSearchQuery] = useState('')
    const [isLoading, setIsLoading] = useState(true)

    const supabase = useMemo(
        () =>
            createBrowserClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
            ),
        []
    )

    useEffect(() => {
        async function loadWor804Requests() {
            setIsLoading(true)
            const { data: reqs } = await supabase
                .schema('core')
                .from('activity_requests')
                .select('*')
                .eq('procurement_method', 'WOR804')
                .order('created_at', { ascending: false })

            const reqList = reqs || []
            const activityIds = Array.from(new Set(reqList.map((r: any) => r.activity_id).filter(Boolean)))

            const activityMap = new Map<string, any>()
            if (activityIds.length > 0) {
                const { data: acts } = await supabase
                    .schema('core')
                    .from('activities')
                    .select('id, activity_code, activity_name, budget_allocated')
                    .in('id', activityIds)
                ;(acts || []).forEach((a: any) => activityMap.set(a.id, a))
            }

            setItems(
                reqList.map((r: any) => {
                    const act = activityMap.get(r.activity_id)
                    return {
                        id: r.id,
                        request_no: r.request_no || null,
                        activity_id: r.activity_id || null,
                        status: r.status || 'PENDING',
                        payment_method: r.payment_method || 'BORROW',
                        buyer_name: r.buyer_name || null,
                        requested_budget: r.requested_budget ?? null,
                        created_at: r.created_at,
                        activity_code: act?.activity_code || '',
                        activity_name: act?.activity_name || 'ไม่พบชื่อกิจกรรม',
                        budget_allocated: Number(act?.budget_allocated) || 0
                    }
                })
            )
            setIsLoading(false)
        }
        loadWor804Requests()
    }, [supabase])

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return items
        return items.filter(i =>
            `${i.activity_code} ${i.activity_name} ${i.request_no || ''} ${i.buyer_name || ''}`
                .toLowerCase()
                .includes(q)
        )
    }, [items, searchQuery])

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-8 font-sans">
            <div className="max-w-6xl mx-auto space-y-6">
                <header className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-5">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[#002B49] border border-emerald-400/50 text-[#98FB98]">
                            <Zap className="w-6 h-6" />
                        </div>
                        <div>
                            <h1 className="text-xl md:text-2xl font-bold text-white">
                                จัดซื้อวงเงินไม่เกิน 50,000 บาท (ตาม ว 804 และ ว 257)
                            </h1>
                            <p className="text-xs text-teal-300 mt-0.5">
                                แสดงเฉพาะคำขอที่ระบุจัดซื้อตาม ว 804 — จัดทำรายงานขอซื้อ, สัญญายืมเงิน และสรุปผลการจัดซื้อ
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <ProcurementGuideDrawer triggerLabel="คู่มือ ว 804 & ยืมเงิน ว 257" defaultOpenSection="wor804-rules" />
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-800/80 hover:bg-gray-700 border border-gray-600 text-xs font-bold text-gray-200"
                        >
                            <ArrowLeft className="w-4 h-4" /> กลับหน้าหลัก SmartSchool
                        </Link>
                    </div>
                </header>

                <div className="bg-[#002B49]/80 border border-teal-500/40 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
                    <div className="relative w-full sm:max-w-md">
                        <Search className="w-4 h-4 text-teal-300 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="ค้นหาชื่อกิจกรรม, รหัสกิจกรรม, ผู้รับผิดชอบซื้อ..."
                            className="w-full bg-[#0B1528] border border-teal-500/40 focus:border-[#98FB98] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none"
                        />
                    </div>
                    <div className="text-xs text-teal-200">
                        รายการจัดซื้อตาม ว 804: <span className="font-bold text-[#98FB98]">{filtered.length}</span> รายการ
                    </div>
                </div>

                {isLoading ? (
                    <div className="bg-[#002B49]/50 border border-teal-500/20 rounded-xl p-10 text-center text-sm text-teal-200">
                        กำลังโหลดรายการจัดซื้อตาม ว 804...
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="bg-[#002B49]/60 border border-teal-500/30 rounded-xl p-10 text-center space-y-3">
                        <FileText className="w-8 h-8 text-teal-400/70 mx-auto" />
                        <div className="font-bold text-white">ยังไม่มีคำขอที่ระบุรูปแบบจัดซื้อตาม ว 804</div>
                        <p className="text-xs text-gray-300">
                            สร้างบันทึกข้อความขออนุญาตดำเนินโครงการและเลือกแท็ก &quot;จัดซื้อเร่งด่วนตาม ว 804 (≤ 50,000 บ.)&quot;
                        </p>
                        <Link
                            href="/smartschool/planning/requests/new"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#008080] hover:bg-teal-600 text-xs font-bold text-white"
                        >
                            <PlusCircle className="w-4 h-4" /> สร้างบันทึกขออนุญาตใหม่
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3">
                        {filtered.map(item => {
                            const amount = item.requested_budget ?? item.budget_allocated
                            return (
                                <div
                                    key={item.id}
                                    className="bg-[#002B49]/75 hover:bg-[#002B49] border border-teal-500/40 hover:border-[#98FB98]/70 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                            {item.activity_code && (
                                                <span className="px-2 py-0.5 rounded bg-sky-900/80 border border-sky-500/40 text-sky-200 font-bold">
                                                    {item.activity_code}
                                                </span>
                                            )}
                                            <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500/40 text-[#98FB98] font-bold">
                                                ว 804
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-[#0B1528] border border-amber-500/40 text-amber-200 font-bold inline-flex items-center gap-1">
                                                <Wallet className="w-3 h-3" />
                                                {item.payment_method === 'BORROW' ? 'ยืมเงิน ว 257' : 'สำรองเงินสดจ่าย'}
                                            </span>
                                        </div>
                                        <div className="font-bold text-white text-sm md:text-base truncate">
                                            {item.activity_name}
                                        </div>
                                        <div className="text-xs text-gray-300">
                                            วงเงิน:{' '}
                                            <span className="font-mono font-bold text-[#98FB98]">
                                                {amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                            </span>
                                            {item.buyer_name && ` • ผู้รับผิดชอบ: ${item.buyer_name}`}
                                        </div>
                                    </div>

                                    <Link
                                        href={`/smartschool/planning/requests/${item.id}/procurement/wor804`}
                                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-xs font-bold text-white shadow shrink-0"
                                    >
                                        <span>จัดทำรายงานขอซื้อ & สัญญายืมเงิน ว 804</span>
                                        <ArrowUpRight className="w-4 h-4" />
                                    </Link>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}