'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { ArrowLeft, Calculator, Users } from 'lucide-react'
import { EducationScopeCode } from '../revenue/studentConfig'
import { getPlanningRevenueSetup } from '../revenue/actions'
import StudentCountsPanel from '@/components/smartschool/StudentCountsPanel'

export default function PlanningStudentCountsPage() {
    const defaultFy = useMemo(() => {
        const d = new Date()
        return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
    }, [])

    const [fiscalYear, setFiscalYear] = useState<number>(defaultFy)
    const [isLoading, setIsLoading] = useState(true)
    const [schoolName, setSchoolName] = useState('')
    const [scope, setScope] = useState<EducationScopeCode>('OBEC_SECONDARY')
    const [gradeCounts, setGradeCounts] = useState<Record<string, number>>({})
    const [note, setNote] = useState('')

    useEffect(() => {
        async function load() {
            setIsLoading(true)
            const res = await getPlanningRevenueSetup(fiscalYear)
            if (res.success && res.data) {
                setSchoolName(res.data.school?.name || '')
                setScope(res.data.studentConfig.education_scope)
                setGradeCounts(res.data.studentConfig.grade_counts || {})
                setNote(res.data.studentConfig.note || '')
            }
            setIsLoading(false)
        }
        load()
    }, [fiscalYear])

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-6xl mx-auto space-y-5">
                <header className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link
                            href="/smartschool/planning/tracking"
                            className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้างานแผนงาน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Users className="w-5 h-5" /> ตั้งค่าจำนวนนักเรียนแต่ละระดับชั้น ({schoolName})
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            รองรับประถมศึกษา (รวมอนุบาล), ขยายโอกาส, มัธยมศึกษา, อาชีวศึกษา และ สกร. เพื่อส่งยอดไปคำนวณประมาณการรายรับประจำปี
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <div className="flex items-center gap-1.5 bg-[#0B1528] border border-teal-500/50 rounded-lg px-2.5 py-1.5">
                            <span className="text-teal-300 font-bold">ปีงบประมาณ:</span>
                            <select
                                value={fiscalYear}
                                onChange={e => setFiscalYear(Number(e.target.value))}
                                className="bg-transparent text-[#98FB98] font-black outline-none"
                            >
                                {[defaultFy - 1, defaultFy, defaultFy + 1].map(y => (
                                    <option key={y} value={y} className="bg-[#0B1528]">
                                        {y}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <Link
                            href="/smartschool/planning/revenue"
                            className="px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 rounded-lg font-bold text-white flex items-center gap-1.5 shadow"
                        >
                            <Calculator className="w-4 h-4" /> ไปหน้าประมาณการรายรับประจำปี
                        </Link>
                    </div>
                </header>

                {isLoading ? (
                    <div className="bg-[#002B49] border border-teal-500/30 rounded-xl p-10 text-center text-teal-300 font-bold">
                        กำลังโหลดข้อมูลนักเรียน...
                    </div>
                ) : (
                    <StudentCountsPanel
                        fiscalYear={fiscalYear}
                        initialScope={scope}
                        initialGradeCounts={gradeCounts}
                        initialNote={note}
                    />
                )}
            </div>
        </div>
    )
}