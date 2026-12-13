'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
    ArrowLeft, Upload, PlusCircle, FileText, Users, Calculator,
    ListChecks, Coins, FolderKanban, PieChart, BarChart3,
    TrendingUp, Activity, ArrowUpRight, CheckCircle2, Clock, PlayCircle
} from 'lucide-react'
import { getPlanningDashboardData } from './actions'

const CHART_PALETTE = [
    { hex: '#14B8A6', bar: 'from-teal-500 to-emerald-400', badge: 'bg-teal-500/15 text-teal-300 border-teal-500/40', dot: 'bg-teal-400' },
    { hex: '#38BDF8', bar: 'from-sky-500 to-cyan-400', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/40', dot: 'bg-sky-400' },
    { hex: '#F59E0B', bar: 'from-amber-500 to-yellow-400', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/40', dot: 'bg-amber-400' },
    { hex: '#10B981', bar: 'from-emerald-500 to-lime-400', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40', dot: 'bg-emerald-400' },
    { hex: '#FB923C', bar: 'from-orange-500 to-amber-400', badge: 'bg-orange-500/15 text-orange-300 border-orange-500/40', dot: 'bg-orange-400' },
    { hex: '#22D3EE', bar: 'from-cyan-500 to-teal-300', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40', dot: 'bg-cyan-400' }
]

export default function PlanningOverviewDashboardPage() {
    const [selectedFy, setSelectedFy] = useState<number | undefined>(undefined)
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    useEffect(() => {
        async function load() {
            setIsLoading(true)
            const res = await getPlanningDashboardData(selectedFy)
            if (res.success && res.data) {
                setData(res.data)
                if (!selectedFy) setSelectedFy(res.data.activeFiscalYear)
            }
            setIsLoading(false)
        }
        load()
    }, [selectedFy])

    const fmtMoney = (n: number) =>
        (Number(n) || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

    // คำนวณ SVG Donut Segments สำหรับประเภทเงิน
    const donutSegments = useMemo(() => {
        const list = data?.fundTypeStats || []
        const total = list.reduce((sum: number, item: any) => sum + (Number(item.allocated) || 0), 0)
        if (total <= 0) return []

        const radius = 58
        const circumference = 2 * Math.PI * radius
        let cumulativePercent = 0

        return list.map((item: any, idx: number) => {
            const val = Number(item.allocated) || 0
            const pct = (val / total) * 100
            const strokeDasharray = `${(pct / 100) * circumference} ${circumference}`
            const strokeDashoffset = -((cumulativePercent / 100) * circumference)
            cumulativePercent += pct
            const color = CHART_PALETTE[idx % CHART_PALETTE.length]
            return {
                ...item,
                pct,
                strokeDasharray,
                strokeDashoffset,
                color
            }
        })
    }, [data])

    if (isLoading && !data) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดข้อมูลแผนปฏิบัติการและงบประมาณ...
            </div>
        )
    }

    const summary = data?.summary || {
        estimatedRevenueTotal: 0,
        totalStudents: 0,
        totalAllocated: 0,
        effectiveCommitted: 0,
        remainingBudget: 0,
        projectCount: 0,
        activityCount: 0,
        pendingCount: 0,
        inProgressCount: 0,
        completedCount: 0
    }

    const committedRate =
        summary.totalAllocated > 0
            ? Math.min(100, (summary.effectiveCommitted / summary.totalAllocated) * 100)
            : 0

    const maxDeptBudget = Math.max(
        1,
        ...(data?.departmentStats || []).map((d: any) => Number(d.allocated) || 0)
    )

    const quickNavCards = [
        {
            title: '1. จำนวนนักเรียนรายชั้น',
            desc: 'ตั้งค่ายอดผู้เรียนทุกระดับ',
            href: '/smartschool/planning/students',
            icon: Users,
            accent: 'border-cyan-500/40 hover:border-cyan-400 text-cyan-300 bg-cyan-500/10'
        },
        {
            title: '2. ประมาณการรายรับ',
            desc: 'คำนวณอุดหนุน & เงินรายได้',
            href: '/smartschool/planning/revenue',
            icon: Calculator,
            accent: 'border-amber-500/40 hover:border-amber-400 text-amber-300 bg-amber-500/10'
        },
        {
            title: '3. ติดตามแผนปฏิบัติการ',
            desc: 'ดูโครงการ/กิจกรรมทั้งหมด',
            href: '/smartschool/planning/tracking',
            icon: ListChecks,
            accent: 'border-teal-500/40 hover:border-teal-400 text-[#98FB98] bg-teal-500/10'
        },
        {
            title: '4. เสนอโครงการใหม่',
            desc: 'เพิ่มโครงการเข้าแผนประจำปี',
            href: '/smartschool/planning/projects/new',
            icon: PlusCircle,
            accent: 'border-sky-500/40 hover:border-sky-400 text-sky-300 bg-sky-500/10'
        },
        {
            title: '5. ขออนุญาตดำเนินโครงการ',
            desc: 'สร้างบันทึกขอใช้งบประมาณ',
            href: '/smartschool/planning/requests/new',
            icon: FileText,
            accent: 'border-emerald-500/40 hover:border-emerald-400 text-emerald-300 bg-emerald-500/10'
        }
    ]

    return (
        <div className="p-5 md:p-8 max-w-[1480px] mx-auto w-full text-white space-y-6">
            {/* ================= HEADER (พร้อมโลโก้แนวนอนขนาดใหญ่ด้านบนขวา) ================= */}
            <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 border-b border-teal-500/30 pb-6">
                <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1.5 text-xs text-gray-300 hover:text-white bg-[#111A2E] hover:bg-gray-800 px-3 py-1.5 rounded-lg border border-gray-700 transition"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก
                        </Link>

                        {/* ตัวเลือกปีงบประมาณ */}
                        <div className="inline-flex items-center gap-1.5 bg-[#111A2E] border border-teal-500/40 rounded-lg px-3 py-1.5 text-xs">
                            <span className="text-teal-300 font-semibold">ปีงบประมาณ:</span>
                            <select
                                value={data?.activeFiscalYear || ''}
                                onChange={e => setSelectedFy(Number(e.target.value))}
                                className="bg-transparent text-[#98FB98] font-black outline-none cursor-pointer"
                            >
                                {(data?.availableFiscalYears || [2569]).map((fy: number) => (
                                    <option key={fy} value={fy} className="bg-[#0B1325]">
                                        {fy}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
                            งานแผนงานและงบประมาณ
                        </h1>
                        <p className="text-xs md:text-sm text-teal-300 mt-1">
                            {data?.schoolName} {data?.serviceArea ? `• ${data.serviceArea}` : ''} — ระบบบริหารงบประมาณและแผนปฏิบัติการประจำปี
                        </p>
                    </div>
                </div>

                {/* โลโก้แนวนอนบนขวา + ปุ่มดำเนินการหลัก */}
                <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-3 w-full lg:w-auto justify-between">
                    <div className="relative w-56 h-14 md:w-64 md:h-16 shrink-0">
                        <Image
                            src="/niivaa_SmartSchool.png"
                            alt="NiiVaa SmartSchool"
                            fill
                            className="object-contain drop-shadow-[0_0_14px_rgba(20,184,166,0.45)]"
                            unoptimized
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <Link
                            href="/smartschool/planning/projects/import"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111A2E] hover:bg-gray-800 border border-teal-500/40 text-xs font-bold text-teal-200 transition shadow"
                        >
                            <Upload className="w-4 h-4 text-teal-400" /> นำเข้าแผน Excel
                        </Link>
                        <Link
                            href="/smartschool/planning/projects/new"
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-xs font-bold text-white transition shadow-lg"
                        >
                            <PlusCircle className="w-4 h-4" /> เสนอโครงการใหม่
                        </Link>
                    </div>
                </div>
            </header>

            {/* ================= แถบทางลัด 5 งานหลักในฝ่ายแผนงาน ================= */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {quickNavCards.map(card => {
                    const Icon = card.icon
                    return (
                        <Link
                            key={card.href}
                            href={card.href}
                            className={`group bg-[#111A2E] border rounded-xl p-3.5 flex items-center justify-between gap-3 transition-all hover:-translate-y-0.5 shadow ${card.accent}`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="p-2 rounded-lg bg-[#0B1325] border border-white/10 shrink-0">
                                    <Icon className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                    <div className="text-xs font-bold text-white group-hover:text-[#98FB98] truncate">
                                        {card.title}
                                    </div>
                                    <div className="text-[11px] text-gray-400 truncate">{card.desc}</div>
                                </div>
                            </div>
                            <ArrowUpRight className="w-4 h-4 shrink-0 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
                        </Link>
                    )
                })}
            </section>

            {/* ================= การ์ด KPI ตัวเลขสำคัญ 4 สี ================= */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* KPI 1: งบประมาณจัดสรรตามแผนทั้งหมด */}
                <div className="relative overflow-hidden bg-[#111A2E] border border-teal-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-teal-400 to-emerald-400" />
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300">
                            <Coins className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-teal-950 border border-teal-500/40 text-[#98FB98]">
                            ปีงบประมาณ {data?.activeFiscalYear}
                        </span>
                    </div>
                    <div className="text-xs text-gray-400 font-medium">งบประมาณจัดสรรตามแผนทั้งหมด</div>
                    <div className="text-2xl md:text-3xl font-black text-white font-mono mt-1 tracking-tight">
                        {fmtMoney(summary.totalAllocated)} <span className="text-xs font-normal text-gray-400">บาท</span>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-800 flex items-center justify-between text-[11px]">
                        <span className="text-gray-400">เฉลี่ยต่อโครงการ</span>
                        <span className="font-mono font-bold text-teal-300">
                            {summary.projectCount > 0
                                ? fmtMoney(summary.totalAllocated / summary.projectCount)
                                : '0.00'}{' '}
                            บ.
                        </span>
                    </div>
                </div>

                {/* KPI 2: ยอดขอใช้งบ / เบิกจ่ายแล้ว vs คงเหลือ */}
                <div className="relative overflow-hidden bg-[#111A2E] border border-amber-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 to-yellow-400" />
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                            <TrendingUp className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-amber-950/80 border border-amber-500/40 text-amber-300">
                            ใช้ไป {committedRate.toFixed(1)}%
                        </span>
                    </div>
                    <div className="text-xs text-gray-400 font-medium">งบขออนุมัติใช้ / ผูกพันแล้ว</div>
                    <div className="text-2xl md:text-3xl font-black text-amber-300 font-mono mt-1 tracking-tight">
                        {fmtMoney(summary.effectiveCommitted)} <span className="text-xs font-normal text-gray-400">บาท</span>
                    </div>
                    <div className="mt-3 space-y-1.5">
                        <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 rounded-full transition-all duration-500"
                                style={{ width: `${committedRate}%` }}
                            />
                        </div>
                        <div className="flex justify-between text-[11px]">
                            <span className="text-gray-400">คงเหลือจัดสรรใช้ได้</span>
                            <span className="font-mono font-bold text-[#98FB98]">
                                {fmtMoney(summary.remainingBudget)} บ.
                            </span>
                        </div>
                    </div>
                </div>

                {/* KPI 3: โครงการและกิจกรรมในแผน */}
                <div className="relative overflow-hidden bg-[#111A2E] border border-sky-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-sky-500 to-cyan-400" />
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300">
                            <FolderKanban className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-950 border border-sky-500/40 text-sky-300">
                            แผนปฏิบัติการ
                        </span>
                    </div>
                    <div className="text-xs text-gray-400 font-medium">โครงการหลัก / กิจกรรมดำเนินการ</div>
                    <div className="flex items-baseline gap-3 mt-1">
                        <span className="text-3xl font-black text-white font-mono">{summary.projectCount}</span>
                        <span className="text-xs text-gray-400">โครงการ</span>
                        <span className="text-gray-600">/</span>
                        <span className="text-3xl font-black text-cyan-300 font-mono">{summary.activityCount}</span>
                        <span className="text-xs text-gray-400">กิจกรรม</span>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-800 flex items-center justify-between text-[11px]">
                        <span className="text-gray-400">เฉลี่ยกิจกรรมต่อโครงการ</span>
                        <span className="font-mono font-bold text-cyan-300">
                            {summary.projectCount > 0
                                ? (summary.activityCount / summary.projectCount).toFixed(1)
                                : '0'}{' '}
                            กิจกรรม
                        </span>
                    </div>
                </div>

                {/* KPI 4: ประมาณการรายรับ & ฐานจำนวนนักเรียน */}
                <div className="relative overflow-hidden bg-[#111A2E] border border-emerald-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-lime-400" />
                    <div className="flex items-center justify-between mb-3">
                        <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                            <Users className="w-5 h-5" />
                        </div>
                        <Link
                            href="/smartschool/planning/revenue"
                            className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-950 border border-emerald-500/40 text-[#98FB98] hover:bg-emerald-900"
                        >
                            ตั้งค่าประมาณการ →
                        </Link>
                    </div>
                    <div className="text-xs text-gray-400 font-medium">ประมาณการรายรับทั้งปี (ฐานผู้เรียน)</div>
                    <div className="text-2xl md:text-3xl font-black text-[#98FB98] font-mono mt-1 tracking-tight">
                        {fmtMoney(summary.estimatedRevenueTotal)} <span className="text-xs font-normal text-gray-400">บาท</span>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-gray-800 flex items-center justify-between text-[11px]">
                        <span className="text-gray-400">จำนวนนักเรียนในระบบ</span>
                        <Link href="/smartschool/planning/students" className="font-mono font-bold text-emerald-300 hover:underline">
                            {summary.totalStudents > 0
                                ? `${summary.totalStudents.toLocaleString('th-TH')} คน`
                                : 'คลิกตั้งค่าจำนวนนักเรียน'}
                        </Link>
                    </div>
                </div>
            </section>

            {/* ================= กราฟิกวิเคราะห์ 2 คอลัมน์: กราฟกลุ่มบริหาร + กราฟโดนัทประเภทเงิน ================= */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* กราฟที่ 1: โครงสร้างงบประมาณจำแนกตามกลุ่มบริหาร (7 คอลัมน์) */}
                <div className="lg:col-span-7 bg-[#111A2E] border border-gray-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
                    <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-xl bg-teal-500/15 text-teal-300">
                                    <BarChart3 className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold text-white">
                                        โครงสร้างงบประมาณจำแนกตามกลุ่มบริหาร
                                    </h2>
                                    <p className="text-xs text-gray-400">
                                        สัดส่วนโครงการ กิจกรรม และวงเงินจัดสรรเปรียบเทียบแต่ละฝ่าย
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/smartschool/planning/tracking"
                                className="text-xs text-teal-300 hover:text-[#98FB98] font-semibold"
                            >
                                ดูรายละเอียดรายโครงการ →
                            </Link>
                        </div>

                        {(data?.departmentStats || []).length === 0 ? (
                            <div className="py-12 text-center text-sm text-gray-400">
                                ยังไม่มีข้อมูลโครงการในกลุ่มบริหารสำหรับปีงบประมาณนี้
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {(data?.departmentStats || []).map((dept: any, idx: number) => {
                                    const palette = CHART_PALETTE[idx % CHART_PALETTE.length]
                                    const sharePct =
                                        summary.totalAllocated > 0
                                            ? (dept.allocated / summary.totalAllocated) * 100
                                            : 0
                                    const barWidth = Math.max(4, (dept.allocated / maxDeptBudget) * 100)
                                    const usedBarWidth =
                                        dept.allocated > 0
                                            ? Math.min(100, (dept.committed / dept.allocated) * 100)
                                            : 0

                                    return (
                                        <div
                                            key={dept.departmentId}
                                            className="p-3.5 rounded-xl bg-[#0B1325]/90 border border-gray-800 hover:border-teal-500/40 transition space-y-2"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.dot}`} />
                                                    <span className="font-bold text-sm text-white truncate">
                                                        {dept.departmentName}
                                                    </span>
                                                    <span className={`text-[10px] px-2 py-0.5 rounded-full border font-bold ${palette.badge}`}>
                                                        {dept.projectCount} โครงการ • {dept.activityCount} กิจกรรม
                                                    </span>
                                                </div>

                                                <div className="text-right font-mono">
                                                    <span className="text-sm font-black text-white">
                                                        {fmtMoney(dept.allocated)}
                                                    </span>{' '}
                                                    <span className="text-xs text-gray-400">
                                                        บ. ({sharePct.toFixed(1)}%)
                                                    </span>
                                                </div>
                                            </div>

                                            {/* แถบกราฟแท่งเปรียบเทียบวงเงิน */}
                                            <div className="w-full h-3 bg-gray-800/90 rounded-full overflow-hidden p-0.5">
                                                <div
                                                    className={`h-full rounded-full bg-gradient-to-r ${palette.bar} transition-all duration-500`}
                                                    style={{ width: `${barWidth}%` }}
                                                />
                                            </div>

                                            <div className="flex justify-between text-[11px] text-gray-400">
                                                <span>
                                                    ขอใช้งบ/ผูกพันแล้ว:{' '}
                                                    <strong className="text-amber-300 font-mono">
                                                        {fmtMoney(dept.committed)} บ.
                                                    </strong>{' '}
                                                    ({usedBarWidth.toFixed(1)}%)
                                                </span>
                                                <span>
                                                    คงเหลือ:{' '}
                                                    <strong className="text-[#98FB98] font-mono">
                                                        {fmtMoney(Math.max(0, dept.allocated - dept.committed))} บ.
                                                    </strong>
                                                </span>
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* กราฟที่ 2: กราฟโดนัทสัดส่วนงบประมาณแยกตามประเภทเงิน (5 คอลัมน์) */}
                <div className="lg:col-span-5 bg-[#111A2E] border border-gray-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2.5 mb-5">
                            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-300">
                                <PieChart className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-white">
                                    สัดส่วนงบประมาณแยกตามแหล่งเงิน
                                </h2>
                                <p className="text-xs text-gray-400">
                                    จำแนกตามประเภทเงินงบประมาณในแผนปฏิบัติการ
                                </p>
                            </div>
                        </div>

                        {donutSegments.length === 0 ? (
                            <div className="py-12 text-center text-sm text-gray-400">
                                ยังไม่มีข้อมูลประเภทเงินงบประมาณ
                            </div>
                        ) : (
                            <div className="space-y-5">
                                {/* SVG Donut Chart */}
                                <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
                                    <svg viewBox="0 0 144 144" className="w-full h-full -rotate-90">
                                        <circle
                                            cx="72"
                                            cy="72"
                                            r="58"
                                            fill="transparent"
                                            stroke="#1E293B"
                                            strokeWidth="16"
                                        />
                                        {donutSegments.map((seg: any) => (
                                            <circle
                                                key={seg.fundType}
                                                cx="72"
                                                cy="72"
                                                r="58"
                                                fill="transparent"
                                                stroke={seg.color.hex}
                                                strokeWidth="16"
                                                strokeDasharray={seg.strokeDasharray}
                                                strokeDashoffset={seg.strokeDashoffset}
                                                className="transition-all duration-500"
                                            />
                                        ))}
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                                        <span className="text-[10px] text-gray-400">แหล่งเงินทั้งหมด</span>
                                        <span className="text-lg font-black text-white font-mono">
                                            {donutSegments.length} ประเภท
                                        </span>
                                        <span className="text-[10px] text-[#98FB98] font-mono">
                                            100.0%
                                        </span>
                                    </div>
                                </div>

                                {/* คำอธิบายสีแต่ละประเภทเงิน */}
                                <div className="space-y-2">
                                    {donutSegments.map((seg: any) => (
                                        <div
                                            key={seg.fundType}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#0B1325] border border-gray-800 text-xs"
                                        >
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span
                                                    className="w-3 h-3 rounded-sm shrink-0"
                                                    style={{ backgroundColor: seg.color.hex }}
                                                />
                                                <div className="min-w-0">
                                                    <div className="font-bold text-white truncate">{seg.fundType}</div>
                                                    <div className="text-[10px] text-gray-400">{seg.count} กิจกรรม</div>
                                                </div>
                                            </div>
                                            <div className="text-right font-mono shrink-0">
                                                <div className="font-bold text-[#98FB98]">{fmtMoney(seg.allocated)}</div>
                                                <div className="text-[10px] text-amber-300">{seg.pct.toFixed(1)}%</div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* ================= ส่วนล่าง: สถานะการดำเนินงาน + 5 โครงการงบประมาณสูงสุด ================= */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* สถานะกิจกรรมในแผน (5 คอลัมน์) */}
                <div className="lg:col-span-5 bg-[#111A2E] border border-gray-800 rounded-2xl p-6 shadow-xl space-y-4">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300">
                            <Activity className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-white">สถานะการดำเนินงานกิจกรรม</h2>
                            <p className="text-xs text-gray-400">ความคืบหน้าของกิจกรรมทั้งหมด {summary.activityCount} รายการ</p>
                        </div>
                    </div>

                    {/* แถบสถานะรวมแบบ Multi-Segment */}
                    {summary.activityCount > 0 && (
                        <div className="w-full h-4 bg-gray-800 rounded-full overflow-hidden flex">
                            <div
                                className="bg-emerald-500 h-full transition-all"
                                style={{ width: `${(summary.completedCount / summary.activityCount) * 100}%` }}
                                title={`เสร็จสิ้น ${summary.completedCount} กิจกรรม`}
                            />
                            <div
                                className="bg-amber-400 h-full transition-all"
                                style={{ width: `${(summary.inProgressCount / summary.activityCount) * 100}%` }}
                                title={`กำลังดำเนินการ ${summary.inProgressCount} กิจกรรม`}
                            />
                            <div
                                className="bg-sky-500 h-full transition-all"
                                style={{ width: `${(summary.pendingCount / summary.activityCount) * 100}%` }}
                                title={`รอดำเนินการ ${summary.pendingCount} กิจกรรม`}
                            />
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 pt-1">
                        <div className="flex items-center justify-between p-3 rounded-xl bg-[#0B1325] border border-emerald-500/30">
                            <div className="flex items-center gap-2.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                <span className="text-xs font-bold text-gray-200">ดำเนินการเสร็จสิ้นแล้ว</span>
                            </div>
                            <span className="font-mono font-black text-sm text-emerald-300">
                                {summary.completedCount} กิจกรรม
                            </span>
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-xl bg-[#0B1325] border border-amber-500/30">
                            <div className="flex items-center gap-2.5">
                                <PlayCircle className="w-4 h-4 text-amber-400" />
                                <span className="text-xs font-bold text-gray-200">กำลังดำเนินการ / ขอใช้งบแล้ว</span>
                            </div>
                            <span className="font-mono font-black text-sm text-amber-300">
                                {summary.inProgressCount} กิจกรรม
                            </span>
                        </div>

                        <div className="flex items-center justify-between p-3 rounded-xl bg-[#0B1325] border border-sky-500/30">
                            <div className="flex items-center gap-2.5">
                                <Clock className="w-4 h-4 text-sky-400" />
                                <span className="text-xs font-bold text-gray-200">รอดำเนินการ</span>
                            </div>
                            <span className="font-mono font-black text-sm text-sky-300">
                                {summary.pendingCount} กิจกรรม
                            </span>
                        </div>
                    </div>
                </div>

                {/* โครงการที่มีงบประมาณสูงสุด 5 อันดับแรก (7 คอลัมน์) */}
                <div className="lg:col-span-7 bg-[#111A2E] border border-gray-800 rounded-2xl p-6 shadow-xl space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-base font-bold text-white">
                                โครงการหลักที่มีงบประมาณสูงสุด (5 อันดับแรก)
                            </h2>
                            <p className="text-xs text-gray-400">
                                เรียงตามวงเงินจัดสรรในแผนปฏิบัติการประจำปี {data?.activeFiscalYear}
                            </p>
                        </div>
                        <Link
                            href="/smartschool/planning/tracking"
                            className="px-3 py-1.5 rounded-lg bg-[#0B1325] hover:bg-gray-800 border border-teal-500/40 text-xs font-bold text-teal-300"
                        >
                            เปิดตารางติดตามแผนทั้งหมด
                        </Link>
                    </div>

                    {(data?.topProjects || []).length === 0 ? (
                        <div className="py-10 text-center text-sm text-gray-400">
                            ยังไม่มีรายการโครงการในปีงบประมาณนี้
                        </div>
                    ) : (
                        <div className="space-y-2.5">
                            {(data?.topProjects || []).map((proj: any, idx: number) => {
                                const usedPct =
                                    proj.allocated > 0
                                        ? Math.min(100, (proj.committed / proj.allocated) * 100)
                                        : 0
                                return (
                                    <div
                                        key={proj.id}
                                        className="p-3.5 rounded-xl bg-[#0B1325] border border-gray-800 hover:border-teal-500/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                    >
                                        <div className="flex items-start gap-3 min-w-0">
                                            <span className="w-7 h-7 rounded-lg bg-teal-500/15 border border-teal-500/40 text-[#98FB98] font-mono font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                                                #{idx + 1}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-sm font-bold text-white truncate">
                                                    {proj.projectCode ? `[${proj.projectCode}] ` : ''}
                                                    {proj.projectName}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400 mt-0.5">
                                                    {proj.departmentName && (
                                                        <span className="text-teal-300">{proj.departmentName}</span>
                                                    )}
                                                    <span>• {proj.activityCount} กิจกรรม</span>
                                                    <span>• ใช้ไป {usedPct.toFixed(0)}%</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="text-right font-mono shrink-0">
                                            <div className="text-sm font-black text-[#98FB98]">
                                                {fmtMoney(proj.allocated)} บ.
                                            </div>
                                            <div className="text-[11px] text-gray-400">
                                                ใช้แล้ว {fmtMoney(proj.committed)} บ.
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>
            </section>
        </div>
    )
}