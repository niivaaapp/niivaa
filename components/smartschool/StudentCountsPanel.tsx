'use client'

import { useState, useEffect, useMemo } from 'react'
import { Users, Save, GraduationCap, CheckCircle2 } from 'lucide-react'
import {
    ALL_GRADE_FIELDS,
    computeGroupTotals,
    EDUCATION_SCOPE_CONFIGS,
    EducationScopeCode,
    GRADE_GROUP_LABELS,
    GradeGroupCode
} from '@/app/(smart-school)/smartschool/planning/revenue/studentConfig'
import { saveSchoolStudentCounts } from '@/app/(smart-school)/smartschool/planning/revenue/actions'

interface StudentCountsPanelProps {
    fiscalYear: number
    initialScope: EducationScopeCode
    initialGradeCounts: Record<string, number>
    initialNote?: string
    onSaved?: (groupTotals: Record<GradeGroupCode, number>, gradeCounts: Record<string, number>) => void
}

export default function StudentCountsPanel({
    fiscalYear,
    initialScope,
    initialGradeCounts,
    initialNote = '',
    onSaved
}: StudentCountsPanelProps) {
    const [scope, setScope] = useState<EducationScopeCode>(initialScope)
    const [gradeCounts, setGradeCounts] = useState<Record<string, number>>(initialGradeCounts || {})
    const [note, setNote] = useState(initialNote)
    const [recalcOnSave, setRecalcOnSave] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [savedFeedback, setSavedFeedback] = useState(false)

    useEffect(() => {
        setScope(initialScope)
        setGradeCounts(initialGradeCounts || {})
        setNote(initialNote || '')
    }, [fiscalYear, initialScope, initialGradeCounts, initialNote])

    const activeConfig = EDUCATION_SCOPE_CONFIGS[scope] || EDUCATION_SCOPE_CONFIGS.OBEC_SECONDARY
    const groupTotals = useMemo(() => computeGroupTotals(gradeCounts), [gradeCounts])

    const handleCountChange = (gradeKey: string, val: string) => {
        const num = Math.max(0, parseInt(val, 10) || 0)
        setGradeCounts(prev => ({ ...prev, [gradeKey]: num }))
        setSavedFeedback(false)
    }

    const handleSave = async () => {
        setIsSaving(true)
        setSavedFeedback(false)
        try {
            const res = await saveSchoolStudentCounts({
                fiscal_year: fiscalYear,
                education_scope: scope,
                grade_counts: gradeCounts,
                note,
                recalculateEstimates: recalcOnSave
            })
            if (res.success && res.groupTotals) {
                setSavedFeedback(true)
                onSaved?.(res.groupTotals, gradeCounts)
            } else {
                alert('บันทึกจำนวนนักเรียนไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-5 space-y-4 shadow-xl text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-teal-500/30 pb-3">
                <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-[#0B1528] border border-teal-500/40 text-[#98FB98]">
                        <Users className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-sm font-bold text-[#98FB98]">
                            ตั้งค่าจำนวนนักเรียนแต่ละระดับชั้น (ปีงบประมาณ {fiscalYear})
                        </h2>
                        <p className="text-[11px] text-gray-300">
                            เลือกประเภทระดับการจัดการศึกษาของสถานศึกษา เพื่อกรอกยอดผู้เรียนรายชั้นสำหรับคำนวณเงินอุดหนุนและเงินรายได้
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="bg-[#0B1528] border border-teal-500/50 rounded-xl px-4 py-2 text-right">
                        <span className="text-[10px] text-gray-400 block">รวมนักเรียนทั้งสถานศึกษา</span>
                        <span className="text-lg font-black text-[#98FB98] font-mono">
                            {groupTotals.ALL.toLocaleString('th-TH')} <span className="text-xs font-normal text-white">คน</span>
                        </span>
                    </div>
                </div>
            </div>

            {/* เลือกระดับชั้นที่สถานศึกษาเปิดสอน */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-5">
                    <label className="flex items-center gap-1.5 text-teal-300 font-bold mb-1">
                        <GraduationCap className="w-4 h-4" /> ประเภทระดับการจัดการศึกษาของสถานศึกษา
                    </label>
                    <select
                        value={scope}
                        onChange={e => setScope(e.target.value as EducationScopeCode)}
                        className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                    >
                        {Object.entries(EDUCATION_SCOPE_CONFIGS).map(([code, cfg]) => (
                            <option key={code} value={code}>
                                {cfg.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="md:col-span-7">
                    <label className="text-gray-300 block mb-1">หมายเหตุข้อมูลนักเรียน (เช่น ข้อมูล ณ 10 มิ.ย. / 10 พ.ย.)</label>
                    <input
                        type="text"
                        value={note}
                        onChange={e => setNote(e.target.value)}
                        placeholder="เช่น ข้อมูลนักเรียนตามระบบ DMC ณ วันที่ 10 มิถุนายน"
                        className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                    />
                </div>
            </div>

            {/* แสดงช่องกรอกแยกตามกลุ่มช่วงชั้น */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {activeConfig.groups.map(groupCode => {
                    const fields = ALL_GRADE_FIELDS.filter(f => f.group === groupCode)
                    const subtotal = groupTotals[groupCode] || 0

                    return (
                        <div
                            key={groupCode}
                            className="bg-[#0B1528] border border-gray-700 rounded-xl p-3.5 space-y-2.5"
                        >
                            <div className="flex items-center justify-between gap-2 border-b border-gray-800 pb-2">
                                <span className="font-bold text-teal-300">{GRADE_GROUP_LABELS[groupCode]}</span>
                                <span className="px-2 py-0.5 rounded bg-teal-950 border border-teal-500/40 text-[#98FB98] font-mono font-bold">
                                    รวม {subtotal.toLocaleString('th-TH')} คน
                                </span>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                                {fields.map(f => (
                                    <div key={f.key} className="bg-[#002B49]/70 border border-gray-700/80 rounded-lg p-2">
                                        <label className="block text-[11px] text-gray-300 mb-1 text-center font-bold">
                                            {f.label}
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={gradeCounts[f.key] ?? ''}
                                            onChange={e => handleCountChange(f.key, e.target.value)}
                                            placeholder="0"
                                            className="w-full bg-[#0B1528] border border-teal-500/40 focus:border-[#98FB98] rounded px-2 py-1 text-center font-mono font-bold text-white outline-none"
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* แถบบันทึก */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-teal-500/25">
                <label className="inline-flex items-center gap-2 text-gray-200 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={recalcOnSave}
                        onChange={e => setRecalcOnSave(e.target.checked)}
                        className="accent-emerald-400 w-4 h-4"
                    />
                    <span>คำนวณยอดประมาณการรายรับรายหัวใหม่ทั้งหมดให้อัตโนมัติเมื่อบันทึก</span>
                </label>

                <div className="flex items-center gap-3">
                    {savedFeedback && (
                        <span className="text-[#98FB98] font-bold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> บันทึกยอดนักเรียนเรียบร้อยแล้ว
                        </span>
                    )}
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={handleSave}
                        className="px-5 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 rounded-lg font-bold text-white inline-flex items-center gap-1.5 shadow"
                    >
                        <Save className="w-4 h-4" />
                        {isSaving ? 'กำลังบันทึก...' : 'บันทึกจำนวนนักเรียน'}
                    </button>
                </div>
            </div>
        </div>
    )
}