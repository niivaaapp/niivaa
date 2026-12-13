'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
    ArrowLeft, GraduationCap, Users, UserCheck, BookOpen,
    Upload, Printer, BarChart3, ShieldCheck, ArrowUpRight
} from 'lucide-react'
import { getAcademicOverviewData } from './actions'

const AREA_COLORS = [
    'from-teal-500 to-emerald-400',
    'from-sky-500 to-cyan-400',
    'from-amber-500 to-yellow-400',
    'from-emerald-500 to-lime-400',
    'from-orange-500 to-amber-400',
    'from-cyan-500 to-teal-300',
    'from-blue-500 to-sky-400',
    'from-teal-400 to-cyan-300',
    'from-amber-400 to-orange-300',
    'from-slate-500 to-gray-400'
]

export default function AcademicOverviewPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    useEffect(() => {
        async function load() {
            setIsLoading(true)
            const res = await getAcademicOverviewData()
            if (res.success && res.data) {
                setData(res.data)
            }
            setIsLoading(false)
        }
        load()
    }, [])

    if (isLoading && !data) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดข้อมูลภาพรวมงานบริหารวิชาการ...
            </div>
        )
    }

    const staff = data?.staffSummary || {
        totalEmployees: 0,
        directorCount: 0,
        deputyDirectorCount: 0,
        directorNames: [],
        deputyNames: [],
        learningAreas: []
    }

    const stu = data?.studentSummary || {
        totalStudents: 0,
        totalMale: 0,
        totalFemale: 0,
        totalRooms: 0,
        gradeStats: []
    }

    const maxAreaCount = Math.max(1, ...(staff.learningAreas || []).map((a: any) => Number(a.count) || 0))
    const maxGradeTotal = Math.max(1, ...(stu.gradeStats || []).map((g: any) => Number(g.total) || 0))

    return (
        <div className="p-5 md:p-8 max-w-[1480px] mx-auto text-white space-y-6">
            {/* HEADER */}
            <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-teal-500/30 pb-5">
                <div>
                    <Link
                        href="/smartschool"
                        className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:underline mb-1"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" /> กลับแดชบอร์ดรวมระบบ
                    </Link>
                    <h1 className="text-2xl md:text-3xl font-black text-[#98FB98] flex items-center gap-2.5">
                        <GraduationCap className="w-7 h-7" /> งานบริหารวิชาการ
                    </h1>
                    <p className="text-xs md:text-sm text-gray-300 mt-1">
                        {data?.school?.name} {data?.school?.serviceArea ? `• ${data.school.serviceArea}` : ''} — ปีการศึกษา {data?.school?.academicYear}
                    </p>
                </div>

                {/* ปุ่มดำเนินการหลัก */}
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <Link
                        href="/smartschool/academic/students?tab=IMPORT"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111A2E] hover:bg-gray-800 border border-teal-500/50 font-bold text-[#98FB98] shadow transition"
                    >
                        <Upload className="w-4 h-4" /> นำเข้ารายชื่อนักเรียน (Excel)
                    </Link>
                    <Link
                        href="/smartschool/academic/students?tab=PRINT"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 font-bold text-white shadow-lg transition"
                    >
                        <Printer className="w-4 h-4" /> รายงานรายชื่อ & พิมพ์ใบรายชื่อ A4
                    </Link>
                </div>
            </header>

            {/* ================= 1. ภาพรวมบุคลากรและฝ่ายบริหาร ================= */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="relative overflow-hidden bg-[#111A2E] border border-teal-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-teal-400 to-emerald-400" />
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-teal-300 font-bold">บุคลากรทั้งหมดในสถานศึกษา</span>
                        <Users className="w-5 h-5 text-teal-400" />
                    </div>
                    <div className="text-3xl font-black text-white font-mono">
                        {staff.totalEmployees} <span className="text-xs font-normal text-gray-400">คน</span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-2">
                        เชื่อมโยงฐานข้อมูลบุคลากร (HR) อัตโนมัติ
                    </div>
                </div>

                <div className="relative overflow-hidden bg-[#111A2E] border border-amber-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 to-yellow-400" />
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-amber-300 font-bold">ฝ่ายบริหาร (ผอ. / รอง ผอ.)</span>
                        <ShieldCheck className="w-5 h-5 text-amber-400" />
                    </div>
                    <div className="flex items-baseline gap-3">
                        <span className="text-3xl font-black text-amber-300 font-mono">{staff.directorCount}</span>
                        <span className="text-xs text-gray-300">ผอ.</span>
                        <span className="text-gray-600">/</span>
                        <span className="text-3xl font-black text-white font-mono">{staff.deputyDirectorCount}</span>
                        <span className="text-xs text-gray-300">รอง ผอ.</span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-2 truncate">
                        {staff.directorNames[0] ? `ผอ.${staff.directorNames[0]}` : 'บริหารจัดการสถานศึกษา'}
                    </div>
                </div>

                <div className="relative overflow-hidden bg-[#111A2E] border border-sky-500/40 rounded-2xl p-5 shadow-xl">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-sky-500 to-cyan-400" />
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-sky-300 font-bold">จำนวนนักเรียนภาพรวม</span>
                        <UserCheck className="w-5 h-5 text-sky-400" />
                    </div>
                    <div className="text-3xl font-black text-cyan-300 font-mono">
                        {stu.totalStudents.toLocaleString('th-TH')} <span className="text-xs font-normal text-gray-400">คน</span>
                    </div>
                    <div className="text-[11px] text-gray-300 mt-2 flex items-center gap-3">
                        <span>ชาย <strong className="text-sky-300">{stu.totalMale.toLocaleString()}</strong> คน</span>
                        <span>หญิง <strong className="text-amber-300">{stu.totalFemale.toLocaleString()}</strong> คน</span>
                        <span>({stu.totalRooms} ห้อง)</span>
                    </div>
                </div>

                <Link
                    href="/smartschool/academic/media"
                    className="group relative overflow-hidden bg-[#111A2E] hover:bg-[#002B49] border border-emerald-500/40 hover:border-[#98FB98] rounded-2xl p-5 shadow-xl transition"
                >
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-500 to-lime-400" />
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-[#98FB98] font-bold">ทะเบียนสื่อการเรียนการสอน</span>
                        <BookOpen className="w-5 h-5 text-[#98FB98]" />
                    </div>
                    <div className="text-3xl font-black text-white font-mono">
                        {data?.mediaCount || 0} <span className="text-xs font-normal text-gray-400">รายการสื่อ</span>
                    </div>
                    <div className="text-[11px] text-teal-300 mt-2 flex items-center justify-between">
                        <span>คลิกเปิดทะเบียนสื่อ & QR ประเมิน</span>
                        <ArrowUpRight className="w-4 h-4" />
                    </div>
                </Link>
            </section>

            {/* ================= 2. กราฟสถิติบุคลากรตามกลุ่มสาระฯ & นักเรียนรายชั้น ================= */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* กราฟบุคลากรจำแนกตามกลุ่มสาระการเรียนรู้ (7 คอลัมน์) */}
                <div className="lg:col-span-7 bg-[#111A2E] border border-gray-800 rounded-2xl p-6 shadow-xl space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                            <div className="p-2 rounded-xl bg-teal-500/15 text-teal-300">
                                <BarChart3 className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-base font-bold text-white">
                                    สถิติบุคลากรจำแนกตามกลุ่มสาระการเรียนรู้
                                </h2>
                                <p className="text-xs text-gray-400">
                                    ครอบคลุม 8 กลุ่มสาระการเรียนรู้ กิจกรรมพัฒนาผู้เรียน และสายสนับสนุน
                                </p>
                            </div>
                        </div>
                        <Link href="/smartschool/hr" className="text-xs text-teal-300 hover:underline font-bold">
                            จัดการบุคลากร →
                        </Link>
                    </div>

                    <div className="space-y-3">
                        {(staff.learningAreas || []).map((area: any, idx: number) => {
                            const barPct = area.count > 0 ? Math.max(6, (area.count / maxAreaCount) * 100) : 0
                            const grad = AREA_COLORS[idx % AREA_COLORS.length]
                            return (
                                <div key={area.key} className="space-y-1">
                                    <div className="flex justify-between text-xs">
                                        <span className="text-gray-200 font-medium">{area.label}</span>
                                        <span className="font-mono font-bold text-[#98FB98]">{area.count} คน</span>
                                    </div>
                                    <div className="w-full h-2.5 bg-gray-800 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full bg-gradient-to-r ${grad} transition-all duration-500`}
                                            style={{ width: `${barPct}%` }}
                                        />
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* ภาพรวมจำนวนนักเรียนแยกตามระดับชั้น และปุ่มจัดการ (5 คอลัมน์) */}
                <div className="lg:col-span-5 bg-[#111A2E] border border-gray-800 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-bold text-white">จำนวนนักเรียนภาพรวมรายระดับชั้น</h2>
                                <p className="text-xs text-gray-400">จำแนกตามระดับชั้น ห้องเรียน และเพศ (ชาย / หญิง)</p>
                            </div>
                            <Link
                                href="/smartschool/academic/students"
                                className="px-3 py-1.5 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-xs font-bold text-[#98FB98]"
                            >
                                เปิดรายงานรายชื่อ
                            </Link>
                        </div>

                        {(stu.gradeStats || []).length === 0 ? (
                            <div className="bg-[#0B1325] border border-dashed border-teal-500/40 rounded-xl p-8 text-center space-y-3">
                                <Users className="w-8 h-8 text-teal-400/70 mx-auto" />
                                <div className="text-sm font-bold text-white">ยังไม่มีข้อมูลรายชื่อนักเรียนรายคน</div>
                                <p className="text-xs text-gray-400">
                                    นำเข้าจากไฟล์ Excel เพื่อแสดงสถิติแยกห้องและพิมพ์ใบรายชื่อ A4 ได้ทันที
                                </p>
                                <Link
                                    href="/smartschool/academic/students?tab=IMPORT"
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white"
                                >
                                    <Upload className="w-4 h-4" /> นำเข้ารายชื่อนักเรียนตอนนี้
                                </Link>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {stu.gradeStats.map((g: any) => {
                                    const widthPct = Math.max(8, (g.total / maxGradeTotal) * 100)
                                    const malePct = g.total > 0 ? (g.male / g.total) * 100 : 50
                                    return (
                                        <div key={g.gradeLevel} className="bg-[#0B1325] border border-gray-800 rounded-xl p-3 space-y-1.5">
                                            <div className="flex items-center justify-between text-xs">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-white text-sm">{g.gradeLevel}</span>
                                                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-950 border border-teal-500/40 text-teal-200">
                                                        {g.roomCount} ห้อง
                                                    </span>
                                                </div>
                                                <div className="font-mono text-xs">
                                                    <span className="text-sky-300">ช.{g.male}</span> •{' '}
                                                    <span className="text-amber-300">ญ.{g.female}</span> •{' '}
                                                    <strong className="text-[#98FB98]">รวม {g.total} คน</strong>
                                                </div>
                                            </div>
                                            <div className="w-full h-2.5 bg-gray-800 rounded-full overflow-hidden flex" style={{ width: `${widthPct}%` }}>
                                                <div className="bg-sky-400 h-full" style={{ width: `${malePct}%` }} />
                                                <div className="bg-amber-400 h-full" style={{ width: `${100 - malePct}%` }} />
                                            </div>
                                        </div>
                                    )
                                })}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-gray-800 text-xs">
                        <Link
                            href="/smartschool/academic/students?tab=IMPORT"
                            className="py-2.5 px-3 rounded-xl bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-center font-bold text-teal-200 flex items-center justify-center gap-1.5"
                        >
                            <Upload className="w-4 h-4" /> นำเข้า Excel
                        </Link>
                        <Link
                            href="/smartschool/academic/students?tab=PRINT"
                            className="py-2.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-center font-bold text-white flex items-center justify-center gap-1.5"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ใบรายชื่อ A4
                        </Link>
                    </div>
                </div>
            </section>
        </div>
    )
}