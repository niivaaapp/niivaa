'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import { ArrowLeft, Search, FileText, ArrowUpRight, ShoppingBag, PlusCircle } from 'lucide-react'

interface RequestRow {
    id: string
    request_no: string | null
    activity_id: string | null
    status: string | null
    requested_budget?: number | null
    created_at: string
    activity_code: string
    activity_name: string
    budget_allocated: number
}

export default function ProcurementWor119HubPage() {
    const [items, setItems] = useState<RequestRow[]>([])
    const [searchQuery, setSearchQuery] = useState('')
    const [isLoading, setIsLoading] = useState(true)
    const [errorMsg, setErrorMsg] = useState('')

    const supabase = useMemo(
        () =>
            createBrowserClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
            ),
        []
    )

    useEffect(() => {
        async function loadRequests() {
            setIsLoading(true)
            setErrorMsg('')
            try {
                // ดึงคำขอของโรงเรียน (กรองตามสิทธิ์ RLS ของผู้ที่ล็อกอิน)
                // ใน loadRequests(): ดึงคำขอเฉพาะกลุ่มที่เข้ากระบวนการจัดซื้อจัดจ้าง (หรือดึงทั้งหมดแล้วกรองฝั่งหน้าเว็บ)
                const { data: reqs, error: reqError } = await supabase
                    .schema('core')
                    .from('activity_requests')
                    .select('*')
                    .neq('procurement_method', 'NONE') // ตัดคำขอเบิกจ่ายการเงินอย่างเดียวออกจากคิวพัสดุ
                    .neq('status', 'DRAFT')            // ซ่อนฉบับร่างที่ยังไม่ส่งเรื่อง (เอาออกได้ถ้าต้องการดูร่างด้วย)
                    .order('created_at', { ascending: false })

                if (reqError) throw reqError

                const reqList = reqs || []
                const activityIds = Array.from(
                    new Set(reqList.map((r: any) => r.activity_id).filter(Boolean))
                )

                const activityMap = new Map<string, any>()
                if (activityIds.length > 0) {
                    const { data: acts } = await supabase
                        .schema('core')
                        .from('activities')
                        .select('id, activity_code, activity_name, budget_allocated')
                        .in('id', activityIds)

                        ; (acts || []).forEach((a: any) => activityMap.set(a.id, a))
                }

                const merged: RequestRow[] = reqList.map((r: any) => {
                    const act = activityMap.get(r.activity_id)
                    return {
                        id: r.id,
                        request_no: r.request_no || null,
                        activity_id: r.activity_id || null,
                        status: r.status || 'PENDING',
                        requested_budget: r.requested_budget ?? null,
                        created_at: r.created_at,
                        activity_code: act?.activity_code || '',
                        activity_name: act?.activity_name || 'ไม่พบชื่อกิจกรรม',
                        budget_allocated: Number(act?.budget_allocated) || 0
                    }
                })

                setItems(merged)
            } catch (err: any) {
                setErrorMsg(err.message || 'ไม่สามารถโหลดรายการคำขอได้')
            } finally {
                setIsLoading(false)
            }
        }

        loadRequests()
    }, [supabase])

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        if (!q) return items
        return items.filter(item =>
            `${item.activity_code} ${item.activity_name} ${item.request_no || ''} ${item.id}`
                .toLowerCase()
                .includes(q)
        )
    }, [items, searchQuery])

    const formatAmount = (val: number) =>
        val.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-8 font-sans">
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>
            <div className="max-w-6xl mx-auto space-y-6">
                {/* Header */}
                <header className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-5">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[#002B49] border border-teal-500/40 text-[#98FB98]">
                            <ShoppingBag className="w-6 h-6" />
                        </div>
                        <div>
                            <h1 className="text-xl md:text-2xl font-bold text-white">
                                จัดซื้อจัดจ้าง & รายงานขอความเห็นชอบ (ว 119)
                            </h1>
                            <p className="text-xs text-teal-300 mt-0.5">
                                เลือกคำขออนุมัติกิจกรรมที่ต้องการ เพื่อเข้าตั้งค่ารายงานขอความเห็นชอบและใบเสร็จรับเงิน ว 119
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/smartschool/planning/tracking"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-xs font-bold text-teal-200"
                        >
                            ไปหน้าติดตามแผนงาน
                        </Link>
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gray-800/80 hover:bg-gray-700 border border-gray-600 text-xs font-bold text-gray-200"
                        >
                            <ArrowLeft className="w-4 h-4" /> กลับหน้าหลัก SmartSchool
                        </Link>
                    </div>
                </header>

                {/* Search Bar */}
                <div className="bg-[#002B49]/80 border border-teal-500/40 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
                    <div className="relative w-full sm:max-w-md">
                        <Search className="w-4 h-4 text-teal-300 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="ค้นหาชื่อกิจกรรม, รหัสกิจกรรม, เลขที่คำขอ..."
                            className="w-full bg-[#0B1528] border border-teal-500/40 focus:border-[#98FB98] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none"
                        />
                    </div>
                    <div className="text-xs text-teal-200 shrink-0">
                        พบรายการทั้งหมด <span className="font-bold text-[#98FB98]">{filteredItems.length}</span> รายการ
                    </div>
                </div>

                {/* Error Notice */}
                {errorMsg && (
                    <div className="bg-red-950/70 border border-red-500/50 rounded-xl p-4 text-sm text-red-200">
                        {errorMsg}
                    </div>
                )}

                {/* Request List */}
                {isLoading ? (
                    <div className="bg-[#002B49]/50 border border-teal-500/20 rounded-xl p-10 text-center text-sm text-teal-200">
                        กำลังโหลดรายการคำขอของสถานศึกษา...
                    </div>
                ) : filteredItems.length === 0 ? (
                    <div className="bg-[#002B49]/60 border border-teal-500/30 rounded-xl p-10 text-center space-y-3">
                        <FileText className="w-8 h-8 text-teal-400/70 mx-auto" />
                        <div className="font-bold text-white">ยังไม่มีรายการคำขออนุมัติกิจกรรม</div>
                        <p className="text-xs text-gray-300">
                            ต้องสร้างคำขออนุมัติโครงการ/กิจกรรมก่อน จึงจะนำมาจัดทำรายงานขอความเห็นชอบและใบเสร็จ ว 119 ได้
                        </p>
                        <Link
                            href="/smartschool/planning/requests/new"
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#008080] hover:bg-teal-600 text-xs font-bold text-white"
                        >
                            <PlusCircle className="w-4 h-4" /> ขออนุญาตโครงการใหม่
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3">
                        {filteredItems.map(item => {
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
                                            {item.request_no && (
                                                <span className="px-2 py-0.5 rounded bg-teal-900/80 border border-teal-500/40 text-teal-200 font-bold">
                                                    คำขอเลขที่ {item.request_no}
                                                </span>
                                            )}
                                            <span className="px-2 py-0.5 rounded bg-[#0B1528] border border-gray-600 text-amber-200 font-bold">
                                                สถานะ: {item.status}
                                            </span>
                                        </div>
                                        <div className="font-bold text-white text-sm md:text-base truncate">
                                            {item.activity_name}
                                        </div>
                                        <div className="text-xs text-gray-300">
                                            วงเงินคำขอ:{' '}
                                            <span className="font-mono font-bold text-[#98FB98]">
                                                {formatAmount(amount)} บาท
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                                        <Link
                                            href={`/smartschool/planning/requests/${item.id}/procurement/wor119`}
                                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-xs font-bold text-white shadow"
                                        >
                                            <span>ตั้งค่ารายงาน & ใบเสร็จ ว 119</span>
                                            <ArrowUpRight className="w-4 h-4" />
                                        </Link>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}