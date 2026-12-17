'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import {
    ArrowLeft, Search, FileText, ArrowUpRight, ShoppingBag,
    PlusCircle, Zap, ClipboardList, Eye, RefreshCw,
    AlertCircle, Calendar, UserCheck, Wallet
} from 'lucide-react'

type MethodGroup = 'NORMAL' | 'WOR119' | 'WOR804' | 'NONE'
type TabFilter = 'ALL' | 'NORMAL' | 'WOR119' | 'WOR804'

interface RequestRow {
    id: string
    school_id: string | null
    request_no: string | null
    request_date: string | null
    activity_id: string | null
    status: string
    requested_budget: number | null
    require_procurement: boolean | null
    expense_nature: string | null
    procurement_method: string | null
    payment_method: string | null
    buyer_name: string | null
    created_at: string
    activity_code: string
    activity_name: string
    budget_allocated: number
    methodGroup: MethodGroup
    isLegacyUntagged: boolean
}

const STATUS_META: Record<string, { label: string; className: string }> = {
    DRAFT: {
        label: 'ฉบับร่าง (DRAFT)',
        className: 'bg-slate-800 border-slate-500 text-slate-200'
    },
    PENDING: {
        label: 'รออนุมัติ / รอดำเนินการ',
        className: 'bg-amber-950/80 border-amber-500/60 text-amber-200'
    },
    APPROVED: {
        label: 'อนุมัติแล้ว',
        className: 'bg-emerald-950/80 border-emerald-500/60 text-[#98FB98]'
    },
    IN_PROGRESS: {
        label: 'กำลังดำเนินการ',
        className: 'bg-sky-950/80 border-sky-500/60 text-sky-200'
    },
    COMPLETED: {
        label: 'เสร็จสิ้น',
        className: 'bg-teal-950/80 border-teal-400/60 text-teal-200'
    },
    REJECTED: {
        label: 'ไม่อนุมัติ / ส่งกลับแก้ไข',
        className: 'bg-red-950/80 border-red-500/60 text-red-200'
    },
    CANCELLED: {
        label: 'ยกเลิกแล้ว',
        className: 'bg-slate-900 border-red-500/40 text-red-300'
    },
    CANCELED: {
        label: 'ยกเลิกแล้ว',
        className: 'bg-slate-900 border-red-500/40 text-red-300'
    }
}

const EXPENSE_NATURE_LABELS: Record<string, string> = {
    PROCUREMENT_ONLY: 'พัสดุตามระเบียบ',
    MIXED: 'แบบผสม (พัสดุ + การเงิน)',
    NON_PROCUREMENT_ONLY: 'การเงิน (มิใช่พัสดุ)'
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
    DIRECT: 'เบิกจ่ายตรง',
    BORROW: 'ยืมเงินทดรอง (ว 257)',
    ADVANCE: 'สำรองจ่าย'
}

const THAI_SHORT_MONTHS = [
    'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
    'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
]

function escapeIlikePattern(val: string): string {
    return val.replace(/[\\%_]/g, '\\$&')
}

function parseNullableNumber(val: unknown): number | null {
    if (val === null || val === undefined || val === '') return null
    const n = Number(val)
    return Number.isFinite(n) ? n : null
}

function formatAmount(val: number): string {
    const num = Number(val)
    if (!Number.isFinite(num)) return '0.00'
    return num.toLocaleString('th-TH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })
}

function formatThaiShortDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return String(dateStr)
    const yearBE = Number(m[1]) + 543
    const monthIdx = Number(m[2]) - 1
    const day = Number(m[3])
    if (monthIdx < 0 || monthIdx > 11) return String(dateStr)
    return `${day} ${THAI_SHORT_MONTHS[monthIdx]} ${yearBE}`
}

/**
 * จำแนกกลุ่มคำขอให้ตรงกับค่าที่หน้า planning/requests/new/page.tsx บันทึกจริง:
 * procurement_method: 'NONE' | 'NORMAL' | 'WOR119' | 'WOR804' (หรือ null สำหรับข้อมูลเดิม)
 */
function classifyProcurementGroup(
    methodRaw: string | null | undefined,
    requireProcurement: boolean | null | undefined,
    expenseNatureRaw: string | null | undefined
): { group: MethodGroup; isLegacyUntagged: boolean } {
    const m = String(methodRaw || '').trim().toUpperCase()
    const n = String(expenseNatureRaw || '').trim().toUpperCase()

    if (m === 'WOR804' || m.includes('804')) {
        return { group: 'WOR804', isLegacyUntagged: false }
    }
    if (m === 'WOR119' || m.includes('119')) {
        return { group: 'WOR119', isLegacyUntagged: false }
    }
    if (m === 'NORMAL' || m === 'STANDARD') {
        return { group: 'NORMAL', isLegacyUntagged: false }
    }
    if (m === 'NONE') {
        // กันกรณีข้อมูลขัดแย้ง: ระบุ NONE แต่ require_procurement = true ยังให้แสดงในคิวปกติ
        if (requireProcurement === true) {
            return { group: 'NORMAL', isLegacyUntagged: false }
        }
        return { group: 'NONE', isLegacyUntagged: false }
    }

    // กรณี procurement_method เป็น null/ว่าง (ข้อมูลเดิม)
    if (n === 'NON_PROCUREMENT_ONLY' || requireProcurement === false) {
        return { group: 'NONE', isLegacyUntagged: false }
    }
    if (m === '') {
        return { group: 'WOR119', isLegacyUntagged: true }
    }

    // กรณีมีค่าที่ไม่รู้จัก ให้ส่งเข้ากลุ่ม NORMAL เพื่อไม่ให้คำขอสูญหาย
    return { group: 'NORMAL', isLegacyUntagged: false }
}

export default function ProcurementHubPage() {
    const [allItems, setAllItems] = useState<RequestRow[]>([])
    const [searchQuery, setSearchQuery] = useState('')
    const [activeGroup, setActiveGroup] = useState<TabFilter>('ALL')
    const [statusFilter, setStatusFilter] = useState<string>('ALL')
    const [showDrafts, setShowDrafts] = useState(false)
    const [isLoading, setIsLoading] = useState(true)
    const [errorMsg, setErrorMsg] = useState('')
    const [warningMsg, setWarningMsg] = useState('')
    const requestSeqRef = useRef(0)

    const supabase = useMemo(
        () =>
            createBrowserClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
            ),
        []
    )

    const resolveCurrentSchoolId = useCallback(
        async (userId: string, userEmail?: string | null): Promise<string | null> => {
            try {
                const { data: empByUid } = await supabase
                    .schema('core')
                    .from('employees')
                    .select('school_id')
                    .eq('user_id', userId)
                    .order('account_status', { ascending: true })
                    .limit(1)
                    .maybeSingle()

                if (empByUid?.school_id) return String(empByUid.school_id)

                if (userEmail) {
                    const { data: empByEmail } = await supabase
                        .schema('core')
                        .from('employees')
                        .select('school_id')
                        .ilike('email', escapeIlikePattern(userEmail.trim()))
                        .order('account_status', { ascending: true })
                        .limit(1)
                        .maybeSingle()

                    if (empByEmail?.school_id) return String(empByEmail.school_id)
                }

                const { data: ownedSchool } = await supabase
                    .schema('core')
                    .from('schools')
                    .select('id')
                    .eq('owner_id', userId)
                    .order('created_at', { ascending: false })
                    .limit(1)
                    .maybeSingle()

                return ownedSchool?.id ? String(ownedSchool.id) : null
            } catch {
                // หากสิทธิ์ฝั่ง browser อ่านตารางโรงเรียน/บุคลากรไม่ได้ ให้ RLS บน activity_requests กรองแทน
                return null
            }
        },
        [supabase]
    )

    const loadRequests = useCallback(async () => {
        const seq = ++requestSeqRef.current
        setIsLoading(true)
        setErrorMsg('')
        setWarningMsg('')

        try {
            const { data: authData, error: authErr } = await supabase.auth.getUser()
            if (authErr || !authData?.user) {
                if (seq !== requestSeqRef.current) return
                setAllItems([])
                setErrorMsg('กรุณาเข้าสู่ระบบก่อนเข้าใช้งานศูนย์รวมคิวจัดซื้อจัดจ้าง')
                return
            }

            const schoolId = await resolveCurrentSchoolId(authData.user.id, authData.user.email)

            let reqQuery = supabase
                .schema('core')
                .from('activity_requests')
                .select(
                    'id, school_id, request_no, request_date, activity_id, status, requested_budget, require_procurement, expense_nature, procurement_method, payment_method, buyer_name, created_at'
                )
                .order('created_at', { ascending: false })

            if (schoolId) {
                reqQuery = reqQuery.eq('school_id', schoolId)
            }

            const { data: reqs, error: reqError } = await reqQuery
            if (reqError) throw reqError
            if (seq !== requestSeqRef.current) return

            const reqList = reqs || []
            const activityIds = Array.from(
                new Set(reqList.map((r: any) => r.activity_id).filter(Boolean))
            ) as string[]

            const activityMap = new Map<string, any>()
            if (activityIds.length > 0) {
                let actQuery = supabase
                    .schema('core')
                    .from('activities')
                    .select('id, activity_code, activity_name, budget_allocated')
                    .in('id', activityIds)

                if (schoolId) {
                    actQuery = actQuery.eq('school_id', schoolId)
                }

                const { data: acts, error: actError } = await actQuery
                if (actError) {
                    if (seq === requestSeqRef.current) {
                        setWarningMsg(`ดึงรายละเอียดชื่อกิจกรรมไม่ครบถ้วน: ${actError.message}`)
                    }
                } else {
                    ;(acts || []).forEach((a: any) => activityMap.set(a.id, a))
                }
            }

            if (seq !== requestSeqRef.current) return

            const merged: RequestRow[] = reqList
                .map((r: any): RequestRow => {
                    const act = activityMap.get(r.activity_id)
                    const procMethod = r.procurement_method ?? null
                    const expNature = r.expense_nature ?? null
                    const reqProc =
                        typeof r.require_procurement === 'boolean' ? r.require_procurement : null
                    const { group, isLegacyUntagged } = classifyProcurementGroup(
                        procMethod,
                        reqProc,
                        expNature
                    )

                    return {
                        id: String(r.id),
                        school_id: r.school_id ?? null,
                        request_no: r.request_no || null,
                        request_date: r.request_date || null,
                        activity_id: r.activity_id || null,
                        status: String(r.status || 'PENDING').trim().toUpperCase(),
                        requested_budget: parseNullableNumber(r.requested_budget),
                        require_procurement: reqProc,
                        expense_nature: expNature,
                        procurement_method: procMethod,
                        payment_method: r.payment_method || null,
                        buyer_name: r.buyer_name || null,
                        created_at: r.created_at,
                        activity_code: act?.activity_code || '',
                        activity_name: act?.activity_name || 'ไม่พบชื่อกิจกรรม',
                        budget_allocated: parseNullableNumber(act?.budget_allocated) ?? 0,
                        methodGroup: group,
                        isLegacyUntagged
                    }
                })
                // ตัดเฉพาะคำขอที่มิใช่กระบวนการพัสดุ (NONE) ออกจากคิวจัดซื้อจัดจ้าง
                .filter((item: RequestRow) => item.methodGroup !== 'NONE')

            setAllItems(merged)
        } catch (err: any) {
            if (seq !== requestSeqRef.current) return
            setErrorMsg(err?.message || 'ไม่สามารถโหลดรายการคำขอได้')
        } finally {
            if (seq === requestSeqRef.current) {
                setIsLoading(false)
            }
        }
    }, [supabase, resolveCurrentSchoolId])

    useEffect(() => {
        loadRequests()
    }, [loadRequests])

    // แสดง/ซ่อนฉบับร่าง (DRAFT) ฝั่งหน้าเว็บ เพื่อไม่ให้แถว status = NULL หาย
    const visibleByDraftItems = useMemo(() => {
        if (showDrafts) return allItems
        return allItems.filter(item => item.status !== 'DRAFT')
    }, [allItems, showDrafts])

    const draftCount = useMemo(
        () => allItems.filter(item => item.status === 'DRAFT').length,
        [allItems]
    )

    const availableStatuses = useMemo(() => {
        const set = new Set<string>()
        visibleByDraftItems.forEach(item => set.add(item.status))
        return Array.from(set).sort()
    }, [visibleByDraftItems])

    // หากปิดแสดงฉบับร่างขณะที่เลือกตัวกรอง DRAFT อยู่ ให้รีเซ็ตเป็น ALL
    useEffect(() => {
        if (!showDrafts && statusFilter === 'DRAFT') {
            setStatusFilter('ALL')
        }
    }, [showDrafts, statusFilter])

    const groupCounts = useMemo(
        () => ({
            ALL: visibleByDraftItems.length,
            NORMAL: visibleByDraftItems.filter(i => i.methodGroup === 'NORMAL').length,
            WOR119: visibleByDraftItems.filter(i => i.methodGroup === 'WOR119').length,
            WOR804: visibleByDraftItems.filter(i => i.methodGroup === 'WOR804').length
        }),
        [visibleByDraftItems]
    )

    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase()
        return visibleByDraftItems.filter(item => {
            if (activeGroup !== 'ALL' && item.methodGroup !== activeGroup) return false
            if (statusFilter !== 'ALL' && item.status !== statusFilter) return false
            if (!q) return true

            const groupThaiText =
                item.methodGroup === 'NORMAL'
                    ? 'จัดซื้อจัดจ้างปกติ ปกติ normal'
                    : item.methodGroup === 'WOR804'
                      ? 'ว 804 ว804 wor804 ซื้อเร่งด่วน'
                      : 'ว 119 ว119 wor119'

            const searchable = [
                item.activity_code,
                item.activity_name,
                item.request_no,
                item.procurement_method,
                item.buyer_name,
                item.id,
                groupThaiText
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()

            return searchable.includes(q)
        })
    }, [visibleByDraftItems, searchQuery, activeGroup, statusFilter])

    const totalFilteredAmount = useMemo(
        () =>
            filteredItems.reduce(
                (sum, item) => sum + (item.requested_budget ?? item.budget_allocated),
                0
            ),
        [filteredItems]
    )

    const hasActiveFilters =
        searchQuery.trim() !== '' || activeGroup !== 'ALL' || statusFilter !== 'ALL'

    const resetFilters = () => {
        setSearchQuery('')
        setActiveGroup('ALL')
        setStatusFilter('ALL')
    }

    const getGroupBadge = (item: RequestRow) => {
        if (item.methodGroup === 'NORMAL') {
            const raw = item.procurement_method && !['NORMAL', 'STANDARD'].includes(item.procurement_method.toUpperCase())
                ? ` (${item.procurement_method})`
                : ''
            return {
                label: `จัดซื้อจัดจ้างปกติ${raw}`,
                className: 'bg-cyan-950/90 border-cyan-400/60 text-cyan-200'
            }
        }
        if (item.methodGroup === 'WOR804') {
            return {
                label: 'ซื้อเร่งด่วน ว 804',
                className: 'bg-amber-950/90 border-amber-400/60 text-amber-200'
            }
        }
        return {
            label: item.isLegacyUntagged ? 'ว 119 (ข้อมูลเดิมยังไม่ระบุแท็ก)' : 'ว 119',
            className: 'bg-teal-950/90 border-teal-400/60 text-[#98FB98]'
        }
    }

    const getStatusBadge = (status: string) =>
        STATUS_META[status] || {
            label: status,
            className: 'bg-[#0B1528] border-gray-600 text-amber-200'
        }

    const renderActionButtons = (item: RequestRow) => (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
                href={`/smartschool/planning/requests/${item.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0B1528] hover:bg-gray-800 border border-gray-600 text-xs font-bold text-gray-200 transition"
            >
                <Eye className="w-4 h-4" />
                <span>ดูบันทึกข้อความ</span>
            </Link>

            {item.methodGroup === 'NORMAL' && (
                <Link
                    href={`/smartschool/planning/requests/${item.id}/procurement/normal`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-sky-600 to-cyan-600 hover:brightness-110 text-xs font-bold text-white shadow transition"
                >
                    <ClipboardList className="w-4 h-4" />
                    <span>ตั้งค่ารายงานขอซื้อขอจ้างปกติ</span>
                    <ArrowUpRight className="w-4 h-4" />
                </Link>
            )}

            {item.methodGroup === 'WOR119' && (
                <Link
                    href={`/smartschool/planning/requests/${item.id}/procurement/wor119`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-xs font-bold text-white shadow transition"
                >
                    <span>ตั้งค่ารายงาน &amp; ใบเสร็จ ว 119</span>
                    <ArrowUpRight className="w-4 h-4" />
                </Link>
            )}

            {item.methodGroup === 'WOR804' && (
                <Link
                    href={`/smartschool/planning/requests/${item.id}/procurement/wor804`}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-gradient-to-r from-amber-600 to-amber-500 hover:brightness-110 text-xs font-bold text-slate-950 shadow transition"
                >
                    <Zap className="w-4 h-4" />
                    <span>ตั้งค่ารายงาน &amp; ยืมเงิน ว 804</span>
                    <ArrowUpRight className="w-4 h-4" />
                </Link>
            )}
        </div>
    )

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-8 font-sans">
            <div className="max-w-6xl mx-auto space-y-6">
                {/* Header */}
                <header className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-5">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-[#002B49] border border-teal-500/40 text-[#98FB98]">
                            <ShoppingBag className="w-6 h-6" />
                        </div>
                        <div>
                            <h1 className="text-xl md:text-2xl font-bold text-white">
                                ศูนย์รวมคิวจัดซื้อจัดจ้าง &amp; รายงานขอซื้อขอจ้าง
                            </h1>
                            <p className="text-xs text-teal-300 mt-0.5">
                                แยกคิวคำขออัตโนมัติตามวิธีจัดซื้อจัดจ้าง (ปกติ / ว 119 / ว 804) เพื่อส่งต่อจัดทำเอกสารตามระเบียบ
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={loadRequests}
                            disabled={isLoading}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#002B49] hover:bg-teal-900 disabled:opacity-50 border border-teal-500/40 text-xs font-bold text-teal-200 transition"
                            title="โหลดรายการคำขอล่าสุด"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                            รีเฟรช
                        </button>
                        <Link
                            href="/smartschool/planning/requests/new"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008080] hover:bg-teal-600 border border-[#98FB98]/50 text-xs font-bold text-white transition"
                        >
                            <PlusCircle className="w-4 h-4" />
                            ขออนุญาตโครงการใหม่
                        </Link>
                        <Link
                            href="/smartschool/planning/tracking"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-xs font-bold text-teal-200 transition"
                        >
                            ติดตามแผนงาน
                        </Link>
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gray-800/80 hover:bg-gray-700 border border-gray-600 text-xs font-bold text-gray-200 transition"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            กลับหน้าหลัก SmartSchool
                        </Link>
                    </div>
                </header>

                {/* Tabs แยกประเภทวิธีจัดซื้อจัดจ้าง */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    {[
                        { key: 'ALL' as TabFilter, label: `ทั้งหมด (${groupCounts.ALL})` },
                        { key: 'NORMAL' as TabFilter, label: `จัดซื้อจัดจ้างปกติ (${groupCounts.NORMAL})` },
                        { key: 'WOR119' as TabFilter, label: `ว 119 (${groupCounts.WOR119})` },
                        { key: 'WOR804' as TabFilter, label: `ว 804 (${groupCounts.WOR804})` }
                    ].map(tab => (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveGroup(tab.key)}
                            className={`px-3.5 py-2 rounded-xl border font-bold transition ${
                                activeGroup === tab.key
                                    ? 'bg-[#008080] border-[#98FB98] text-white shadow'
                                    : 'bg-[#002B49]/70 border-teal-500/30 text-teal-200 hover:border-teal-400'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Search, Status Filter & Draft Toggle */}
                <div className="bg-[#002B49]/80 border border-teal-500/40 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
                        <div className="flex flex-col sm:flex-row gap-3 flex-1">
                            <div className="relative flex-1 sm:max-w-md">
                                <Search className="w-4 h-4 text-teal-300 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="ค้นหาชื่อกิจกรรม, รหัสกิจกรรม, เลขที่คำขอ, ผู้จัดซื้อ..."
                                    className="w-full bg-[#0B1528] border border-teal-500/40 focus:border-[#98FB98] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none"
                                />
                            </div>

                            <select
                                value={statusFilter}
                                onChange={e => setStatusFilter(e.target.value)}
                                className="bg-[#0B1528] border border-teal-500/40 focus:border-[#98FB98] rounded-lg px-3 py-2 text-xs font-bold text-amber-200 focus:outline-none"
                            >
                                <option value="ALL">ทุกสถานะ</option>
                                {availableStatuses.map(st => (
                                    <option key={st} value={st}>
                                        {getStatusBadge(st).label}
                                    </option>
                                ))}
                            </select>

                            {draftCount > 0 && (
                                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0B1528] border border-slate-700 text-xs text-slate-200 cursor-pointer select-none shrink-0">
                                    <input
                                        type="checkbox"
                                        checked={showDrafts}
                                        onChange={e => setShowDrafts(e.target.checked)}
                                        className="accent-teal-400 w-3.5 h-3.5"
                                    />
                                    แสดงฉบับร่าง ({draftCount})
                                </label>
                            )}
                        </div>

                        <div className="text-xs text-teal-200 shrink-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span>
                                พบ <strong className="text-[#98FB98]">{filteredItems.length}</strong> รายการ
                            </span>
                            <span className="text-teal-500">•</span>
                            <span>
                                รวมวงเงิน{' '}
                                <strong className="font-mono text-[#98FB98]">
                                    {formatAmount(totalFilteredAmount)}
                                </strong>{' '}
                                บาท
                            </span>
                        </div>
                    </div>
                </div>

                {/* Error & Warning Notices */}
                {errorMsg && (
                    <div className="bg-red-950/70 border border-red-500/50 rounded-xl p-4 text-sm text-red-200 flex items-start gap-2.5">
                        <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                        <span>{errorMsg}</span>
                    </div>
                )}

                {warningMsg && (
                    <div className="bg-amber-950/60 border border-amber-500/50 rounded-xl p-3.5 text-xs text-amber-200 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        <span>{warningMsg}</span>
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
                        <div className="font-bold text-white">
                            {hasActiveFilters
                                ? 'ไม่พบรายการคำขอที่ตรงกับตัวกรองที่เลือก'
                                : 'ยังไม่มีรายการคำขอจัดซื้อจัดจ้างในคิว'}
                        </div>
                        <p className="text-xs text-gray-300">
                            {hasActiveFilters
                                ? 'ลองล้างตัวกรอง หรือเลือกแท็บ "ทั้งหมด" เพื่อตรวจสอบรายการคำขออื่น'
                                : 'สร้างคำขออนุมัติโครงการที่มีรายการพัสดุ/จ้างเหมา (และไม่ใช่วิธี NONE) เพื่อให้ปรากฏในคิวนี้'}
                        </p>
                        <div className="flex flex-wrap justify-center gap-2 pt-1">
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1528] hover:bg-gray-800 border border-teal-400/50 text-xs font-bold text-teal-200"
                                >
                                    ล้างตัวกรองทั้งหมด
                                </button>
                            )}
                            <Link
                                href="/smartschool/planning/requests/new"
                                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#008080] hover:bg-teal-600 text-xs font-bold text-white"
                            >
                                <PlusCircle className="w-4 h-4" /> ขออนุญาตโครงการใหม่
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3">
                        {filteredItems.map(item => {
                            const amount = item.requested_budget ?? item.budget_allocated
                            const groupBadge = getGroupBadge(item)
                            const statusBadge = getStatusBadge(item.status)
                            const natureLabel = item.expense_nature
                                ? EXPENSE_NATURE_LABELS[item.expense_nature.toUpperCase()]
                                : null
                            const paymentLabel = item.payment_method
                                ? PAYMENT_METHOD_LABELS[item.payment_method.toUpperCase()]
                                : null

                            return (
                                <div
                                    key={item.id}
                                    className="bg-[#002B49]/75 hover:bg-[#002B49] border border-teal-500/40 hover:border-[#98FB98]/70 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition"
                                >
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                            <span className={`px-2 py-0.5 rounded border font-bold ${groupBadge.className}`}>
                                                {groupBadge.label}
                                            </span>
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
                                            <span className={`px-2 py-0.5 rounded border font-bold ${statusBadge.className}`}>
                                                {statusBadge.label}
                                            </span>
                                            {natureLabel && (
                                                <span className="px-2 py-0.5 rounded bg-[#0B1528] border border-slate-600 text-slate-200">
                                                    {natureLabel}
                                                </span>
                                            )}
                                        </div>

                                        <div className="font-bold text-white text-sm md:text-base truncate">
                                            {item.activity_name}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-300">
                                            <span>
                                                วงเงินคำขอ:{' '}
                                                <span className="font-mono font-bold text-[#98FB98]">
                                                    {formatAmount(amount)} บาท
                                                </span>
                                            </span>

                                            {item.request_date && (
                                                <span className="inline-flex items-center gap-1 text-teal-200/90">
                                                    <Calendar className="w-3.5 h-3.5" />
                                                    {formatThaiShortDate(item.request_date)}
                                                </span>
                                            )}

                                            {paymentLabel && (
                                                <span className="inline-flex items-center gap-1 text-amber-200/90">
                                                    <Wallet className="w-3.5 h-3.5" />
                                                    {paymentLabel}
                                                </span>
                                            )}

                                            {item.buyer_name && (
                                                <span className="inline-flex items-center gap-1 text-cyan-200/90">
                                                    <UserCheck className="w-3.5 h-3.5" />
                                                    ผู้จัดซื้อ: {item.buyer_name}
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {renderActionButtons(item)}
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </div>
    )
}