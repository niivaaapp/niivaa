'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
    ArrowLeft, FileSpreadsheet, ClipboardCheck, PlayCircle,
    PlusCircle, ExternalLink, BookOpen, Users
} from 'lucide-react'
import { getSchoolAssessmentSummary } from '@/utils/smartschool/examBridge'

export default function AcademicAssessmentHubPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    useEffect(() => {
        async function load() {
            setIsLoading(true)
            const res = await getSchoolAssessmentSummary()
            if (res.success && res.data) {
                setData(res.data)
            }
            setIsLoading(false)
        }
        load()
    }, [])

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold">
                กำลังเชื่อมต่อข้อมูลงานวัดและประเมินผล (NiiVaa SmartExam)...
            </div>
        )
    }

    const exams = data?.exams || []
    const sessions = data?.sessions || []
    const gradebooks = data?.gradebooks || []

    return (
        <div className="p-5 md:p-8 max-w-[1480px] mx-auto text-white space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-5">
                <div>
                    <Link
                        href="/smartschool/academic"
                        className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:underline mb-1"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าภาพรวมงานบริหารวิชาการ
                    </Link>
                    <h1 className="text-2xl font-black text-[#98FB98] flex items-center gap-2.5">
                        <ClipboardCheck className="w-6 h-6" /> งานวัดและประเมินผล (เชื่อมต่อ NiiVaa SmartExam)
                    </h1>
                    <p className="text-xs text-gray-300 mt-1">
                        {data?.context?.schoolName} — เชื่อมโยงคลังข้อสอบ การจัดสอบออนไลน์ และสมุดบันทึกผลการเรียน ปพ.5 ของสถานศึกษา
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <Link
                        href="/smartexam/create?from=smartschool"
                        className="px-4 py-2.5 rounded-xl bg-[#111A2E] hover:bg-gray-800 border border-teal-500/50 font-bold text-[#98FB98] flex items-center gap-1.5 shadow"
                    >
                        <PlusCircle className="w-4 h-4" /> สร้างแบบทดสอบใหม่
                    </Link>
                    <Link
                        href="/smartexam?from=smartschool"
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 font-bold text-white flex items-center gap-1.5 shadow-lg"
                    >
                        <span>เข้าสู่ระบบ NiiVaa SmartExam & ปพ.5</span>
                        <ExternalLink className="w-4 h-4" />
                    </Link>
                </div>
            </header>

            {/* KPI สรุปงานวัดและประเมินผลของโรงเรียน */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#111A2E] border border-teal-500/40 rounded-2xl p-5 shadow">
                    <div className="text-xs text-teal-300 font-bold flex items-center justify-between">
                        <span>คลังข้อสอบของโรงเรียน</span>
                        <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="text-3xl font-black text-white font-mono mt-1">
                        {exams.length} <span className="text-xs font-normal text-gray-400">ชุดข้อสอบ</span>
                    </div>
                </div>

                <div className="bg-[#111A2E] border border-sky-500/40 rounded-2xl p-5 shadow">
                    <div className="text-xs text-sky-300 font-bold flex items-center justify-between">
                        <span>รอบการจัดสอบ (Exam Sessions)</span>
                        <PlayCircle className="w-4 h-4" />
                    </div>
                    <div className="text-3xl font-black text-cyan-300 font-mono mt-1">
                        {sessions.length} <span className="text-xs font-normal text-gray-400">ครั้ง</span>
                    </div>
                </div>

                <div className="bg-[#111A2E] border border-amber-500/40 rounded-2xl p-5 shadow">
                    <div className="text-xs text-amber-300 font-bold flex items-center justify-between">
                        <span>สมุดบันทึกผลการเรียน (ปพ.5)</span>
                        <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="text-3xl font-black text-amber-300 font-mono mt-1">
                        {gradebooks.length} <span className="text-xs font-normal text-gray-400">รายวิชา/ห้อง</span>
                    </div>
                </div>
            </section>

            {/* รายการสมุดบันทึกผลการเรียน ปพ.5 และคลังข้อสอบของโรงเรียน */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-[#111A2E] border border-gray-800 rounded-2xl p-5 space-y-3 shadow-xl">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-[#98FB98]">สมุดบันทึกผลการเรียน (ปพ.5) ในสถานศึกษา</h2>
                        <Link href="/smartexam?from=smartschool" className="text-xs text-teal-300 hover:underline">
                            จัดการ ปพ.5 →
                        </Link>
                    </div>

                    {gradebooks.length === 0 ? (
                        <div className="p-8 text-center text-xs text-gray-400 bg-[#0B1325] rounded-xl border border-gray-800">
                            ยังไม่มีเล่ม ปพ.5 ที่ผูกกับโรงเรียน — เปิด SmartExam แล้วกดดึงรายชื่อนักเรียนจาก SmartSchool ได้ทันที
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {gradebooks.slice(0, 10).map((gb: any) => (
                                <div key={gb.id} className="p-3 rounded-xl bg-[#0B1325] border border-gray-800 flex items-center justify-between text-xs">
                                    <div>
                                        <div className="font-bold text-white">
                                            {gb.subject_code ? `[${gb.subject_code}] ` : ''}
                                            {gb.subject_name || gb.title || 'รายวิชา ปพ.5'}
                                        </div>
                                        <div className="text-gray-400 mt-0.5">
                                            ชั้น {gb.grade_level || '-'}/{gb.room_no || '-'} • ปีการศึกษา {gb.academic_year || '-'}
                                        </div>
                                    </div>
                                    <Link
                                        href={`/smartexam?gradebookId=${gb.id}&from=smartschool`}
                                        className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 font-bold text-white"
                                    >
                                        เปิด ปพ.5
                                    </Link>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="bg-[#111A2E] border border-gray-800 rounded-2xl p-5 space-y-3 shadow-xl">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-cyan-300">ชุดข้อสอบและแบบทดสอบของโรงเรียน</h2>
                        <Link href="/smartexam?from=smartschool" className="text-xs text-teal-300 hover:underline">
                            ดูทั้งหมด →
                        </Link>
                    </div>

                    {exams.length === 0 ? (
                        <div className="p-8 text-center text-xs text-gray-400 bg-[#0B1325] rounded-xl border border-gray-800">
                            ยังไม่มีชุดข้อสอบที่ระบุรหัสโรงเรียน — เมื่อครูสร้างข้อสอบใหม่ใน SmartExam ระบบจะผูกเข้ากับโรงเรียนให้อัตโนมัติ
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {exams.slice(0, 10).map((ex: any) => (
                                <div key={ex.id} className="p-3 rounded-xl bg-[#0B1325] border border-gray-800 flex items-center justify-between text-xs">
                                    <div className="min-w-0 pr-2">
                                        <div className="font-bold text-white truncate">{ex.title}</div>
                                        <div className="text-gray-400 mt-0.5">
                                            {ex.subject_category} • {ex.education_level} • โดย {ex.author_name || 'ครูผู้สอน'}
                                        </div>
                                    </div>
                                    <Link
                                        href={`/smartexam/edit/${ex.id}?from=smartschool`}
                                        className="px-3 py-1.5 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 font-bold text-[#98FB98] shrink-0"
                                    >
                                        เปิดดู/จัดสอบ
                                    </Link>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}