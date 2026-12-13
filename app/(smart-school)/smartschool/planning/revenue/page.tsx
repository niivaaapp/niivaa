'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Calculator, Plus, Save, Trash2, Sparkles, Check, ArrowLeft,
    Search, Users, FolderKanban, Layers, ChevronDown, ChevronUp, Wallet
} from 'lucide-react'
import {
    computeGroupTotals,
    EDUCATION_SCOPE_CONFIGS,
    EducationScopeCode,
    GRADE_GROUP_LABELS,
    GradeGroupCode,
    REVENUE_CATEGORY_META,
    RevenueCategoryCode,
    STANDARD_REVENUE_PRESETS
} from './studentConfig'
import {
    createRevenueEstimateItem,
    deleteRevenueEstimateItem,
    getPlanningRevenueSetup,
    importRevenueEstimateItems,
    updateRevenueEstimateItem
} from './actions'
import StudentCountsPanel from '@/components/smartschool/StudentCountsPanel'

interface RevenueEstimateRow {
    id: string
    fiscal_year: number
    fund_type_id: string
    revenue_category: RevenueCategoryCode
    item_name: string
    short_name: string
    calc_mode: 'PER_HEAD' | 'FIXED'
    target_grade_group: GradeGroupCode
    student_count_override: number | ''
    rate_per_unit: number
    multiplier: number
    estimated_amount: number
    sort_order: number
    is_active: boolean
    note: string
    _dirty?: boolean
}

export default function PlanningAnnualRevenuePage() {
    const defaultFy = useMemo(() => {
        const d = new Date()
        return (d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543
    }, [])

    const [fiscalYear, setFiscalYear] = useState<number>(defaultFy)
    const [isLoading, setIsLoading] = useState(true)
    const [school, setSchool] = useState<any>(null)
    const [educationScope, setEducationScope] = useState<EducationScopeCode>('OBEC_SECONDARY')
    const [gradeCounts, setGradeCounts] = useState<Record<string, number>>({})
    const [studentNote, setStudentNote] = useState('')
    const [isStudentPanelOpen, setIsStudentPanelOpen] = useState(true)

    const [fundTypes, setFundTypes] = useState<any[]>([])
    const [rows, setRows] = useState<RevenueEstimateRow[]>([])
    const [allocatedToActivities, setAllocatedToActivities] = useState<number>(0)

    const [activeCategory, setActiveCategory] = useState<string>('ALL')
    const [searchText, setSearchText] = useState('')
    const [savingId, setSavingId] = useState<string | null>(null)
    const [isBulkSaving, setIsBulkSaving] = useState(false)
    const [showImportModal, setShowImportModal] = useState(false)
    const [selectedPresetCodes, setSelectedPresetCodes] = useState<string[]>([])
    const [selectedFundTypeIds, setSelectedFundTypeIds] = useState<string[]>([])

    const groupTotals = useMemo(() => computeGroupTotals(gradeCounts), [gradeCounts])

    const [newForm, setNewForm] = useState({
        fund_type_id: '',
        revenue_category: 'GENERAL_SUBSIDY' as RevenueCategoryCode,
        item_name: '',
        short_name: '',
        calc_mode: 'PER_HEAD' as 'PER_HEAD' | 'FIXED',
        target_grade_group: 'ALL' as GradeGroupCode,
        student_count_override: '' as number | '',
        rate_per_unit: 0,
        multiplier: 1,
        estimated_amount: 0,
        sort_order: 100
    })

    const loadData = async (targetFy: number) => {
        setIsLoading(true)
        const res = await getPlanningRevenueSetup(targetFy)
        if (res.success && res.data) {
            setSchool(res.data.school)
            setEducationScope(res.data.studentConfig.education_scope)
            setGradeCounts(res.data.studentConfig.grade_counts || {})
            setStudentNote(res.data.studentConfig.note || '')
            setFundTypes(res.data.fundTypes || [])
            setAllocatedToActivities(Number(res.data.allocatedToActivities) || 0)

            setRows(
                (res.data.estimates || []).map((r: any) => ({
                    id: r.id,
                    fiscal_year: Number(r.fiscal_year) || targetFy,
                    fund_type_id: r.fund_type_id || '',
                    revenue_category: (r.revenue_category || 'GENERAL_SUBSIDY') as RevenueCategoryCode,
                    item_name: r.item_name || '',
                    short_name: r.short_name || '',
                    calc_mode: r.calc_mode === 'FIXED' ? 'FIXED' : 'PER_HEAD',
                    target_grade_group: (r.target_grade_group || 'ALL') as GradeGroupCode,
                    student_count_override:
                        r.student_count_override !== null && r.student_count_override !== undefined
                            ? Number(r.student_count_override)
                            : '',
                    rate_per_unit: Number(r.rate_per_unit) || 0,
                    multiplier: Number(r.multiplier) || 1,
                    estimated_amount: Number(r.estimated_amount) || 0,
                    sort_order: Number(r.sort_order ?? 100),
                    is_active: r.is_active !== false,
                    note: r.note || '',
                    _dirty: false
                }))
            )
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadData(fiscalYear)
    }, [fiscalYear])

    const getEffectiveStudentCount = (
        targetGroup: GradeGroupCode,
        overrideVal: number | ''
    ): number => {
        if (overrideVal !== '' && overrideVal !== null && overrideVal !== undefined) {
            return Math.max(0, Number(overrideVal) || 0)
        }
        return groupTotals[targetGroup] ?? groupTotals.ALL
    }

    const computeRowTotal = (row: {
        calc_mode: 'PER_HEAD' | 'FIXED'
        target_grade_group: GradeGroupCode
        student_count_override: number | ''
        rate_per_unit: number
        multiplier: number
        estimated_amount: number
    }): number => {
        if (row.calc_mode === 'FIXED') return Number(row.estimated_amount) || 0
        const students = getEffectiveStudentCount(row.target_grade_group, row.student_count_override)
        return students * (Number(row.rate_per_unit) || 0) * (Number(row.multiplier) || 1)
    }

    const newFormCalculatedAmount = useMemo(() => computeRowTotal(newForm), [newForm, groupTotals])

    const patchRow = (id: string, patch: Partial<RevenueEstimateRow>) => {
        setRows(prev =>
            prev.map(r => {
                if (r.id !== id) return r
                const next = { ...r, ...patch, _dirty: true }
                if (next.calc_mode === 'PER_HEAD') {
                    next.estimated_amount = computeRowTotal(next)
                }
                return next
            })
        )
    }

    // สรุปยอดรวมงบประมาณรายรับทั้งปี (เฉพาะรายการที่เปิดใช้งาน)
    const budgetSummary = useMemo(() => {
        const activeRows = rows.filter(r => r.is_active)
        const generalSubsidy = activeRows
            .filter(r => r.revenue_category === 'GENERAL_SUBSIDY')
            .reduce((sum, r) => sum + (Number(r.estimated_amount) || 0), 0)
        const schoolRevenue = activeRows
            .filter(r => r.revenue_category === 'SCHOOL_REVENUE')
            .reduce((sum, r) => sum + (Number(r.estimated_amount) || 0), 0)
        const otherBudget = activeRows
            .filter(r => r.revenue_category === 'OTHER_BUDGET')
            .reduce((sum, r) => sum + (Number(r.estimated_amount) || 0), 0)
        const totalRevenue = generalSubsidy + schoolRevenue + otherBudget
        const remainingToAllocate = totalRevenue - allocatedToActivities

        return {
            generalSubsidy,
            schoolRevenue,
            otherBudget,
            totalRevenue,
            remainingToAllocate
        }
    }, [rows, allocatedToActivities])

    const filteredRows = useMemo(() => {
        const q = searchText.trim().toLowerCase()
        return rows.filter(r => {
            if (activeCategory !== 'ALL' && r.revenue_category !== activeCategory) return false
            if (!q) return true
            return [r.item_name, r.short_name, r.note].some(v => String(v || '').toLowerCase().includes(q))
        })
    }, [rows, activeCategory, searchText])

    const dirtyRows = useMemo(() => rows.filter(r => r._dirty), [rows])

    // กรองรายการมาตรฐานให้ตรงกับช่วงชั้นที่สถานศึกษาเปิดสอน
    const availablePresetsForScope = useMemo(() => {
        const activeGroups = new Set<string>(
            EDUCATION_SCOPE_CONFIGS[educationScope]?.groups || []
        )
        const existingNames = new Set(rows.map(r => r.item_name.trim()))
        return STANDARD_REVENUE_PRESETS.filter(p => {
            if (existingNames.has(p.item_name.trim())) return false
            if (p.target_grade_group === 'ALL') return true
            return activeGroups.has(p.target_grade_group)
        })
    }, [educationScope, rows])

    const availableFundTypesToImport = useMemo(() => {
        const existingNames = new Set(rows.map(r => r.item_name.trim()))
        return fundTypes.filter(ft => !existingNames.has(String(ft.fund_name || '').trim()))
    }, [fundTypes, rows])

    const handleCreateNew = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!newForm.item_name.trim()) return

        const finalAmount =
            newForm.calc_mode === 'FIXED'
                ? Number(newForm.estimated_amount) || 0
                : newFormCalculatedAmount

        const res = await createRevenueEstimateItem({
            fiscal_year: fiscalYear,
            fund_type_id: newForm.fund_type_id || null,
            revenue_category: newForm.revenue_category,
            item_name: newForm.item_name,
            short_name: newForm.short_name,
            calc_mode: newForm.calc_mode,
            target_grade_group: newForm.target_grade_group,
            student_count_override:
                newForm.student_count_override === '' ? null : Number(newForm.student_count_override),
            rate_per_unit: Number(newForm.rate_per_unit) || 0,
            multiplier: Number(newForm.multiplier) || 1,
            estimated_amount: finalAmount,
            sort_order: newForm.sort_order
        })

        if (res.success) {
            setNewForm(prev => ({
                ...prev,
                fund_type_id: '',
                item_name: '',
                short_name: '',
                student_count_override: '',
                rate_per_unit: 0,
                estimated_amount: 0,
                sort_order: prev.sort_order + 10
            }))
            await loadData(fiscalYear)
        } else {
            alert('เพิ่มรายการประมาณการรายรับไม่สำเร็จ: ' + res.error)
        }
    }

    const handleSaveRow = async (row: RevenueEstimateRow) => {
        setSavingId(row.id)
        try {
            const finalAmount = computeRowTotal(row)
            const res = await updateRevenueEstimateItem(row.id, {
                fund_type_id: row.fund_type_id || null,
                revenue_category: row.revenue_category,
                item_name: row.item_name,
                short_name: row.short_name || null,
                calc_mode: row.calc_mode,
                target_grade_group: row.target_grade_group,
                student_count_override:
                    row.student_count_override === '' ? null : Number(row.student_count_override),
                rate_per_unit: row.rate_per_unit,
                multiplier: row.multiplier,
                estimated_amount: finalAmount,
                sort_order: row.sort_order,
                is_active: row.is_active,
                note: row.note || null
            })
            if (res.success) {
                setRows(prev =>
                    prev.map(r => (r.id === row.id ? { ...r, estimated_amount: finalAmount, _dirty: false } : r))
                )
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setSavingId(null)
        }
    }

    const handleSaveAllDirty = async () => {
        if (dirtyRows.length === 0) return
        setIsBulkSaving(true)
        try {
            for (const row of dirtyRows) {
                const finalAmount = computeRowTotal(row)
                await updateRevenueEstimateItem(row.id, {
                    fund_type_id: row.fund_type_id || null,
                    revenue_category: row.revenue_category,
                    item_name: row.item_name,
                    short_name: row.short_name || null,
                    calc_mode: row.calc_mode,
                    target_grade_group: row.target_grade_group,
                    student_count_override:
                        row.student_count_override === '' ? null : Number(row.student_count_override),
                    rate_per_unit: row.rate_per_unit,
                    multiplier: row.multiplier,
                    estimated_amount: finalAmount,
                    sort_order: row.sort_order,
                    is_active: row.is_active,
                    note: row.note || null
                })
            }
            await loadData(fiscalYear)
            alert(`บันทึกประมาณการรายรับที่แก้ไขทั้งหมด ${dirtyRows.length} รายการเรียบร้อยแล้ว`)
        } finally {
            setIsBulkSaving(false)
        }
    }

    const handleDelete = async (row: RevenueEstimateRow) => {
        if (!confirm(`ยืนยันลบรายการประมาณการรายรับ "${row.item_name}" ใช่หรือไม่?`)) return
        const res = await deleteRevenueEstimateItem(row.id)
        if (res.success) await loadData(fiscalYear)
        else alert('ลบไม่สำเร็จ: ' + res.error)
    }

    const handleImportSelected = async () => {
        const itemsToInsert: any[] = []
        let orderCursor = (rows.length + 1) * 10

        // 1) รายการจากชุดมาตรฐานรายหัว / เงินรายได้
        for (const preset of availablePresetsForScope) {
            if (!selectedPresetCodes.includes(preset.code)) continue
            const students = groupTotals[preset.target_grade_group] ?? groupTotals.ALL
            const estAmount =
                preset.calc_mode === 'PER_HEAD'
                    ? students * preset.default_rate * preset.multiplier
                    : preset.default_rate

            itemsToInsert.push({
                revenue_category: preset.revenue_category,
                item_name: preset.item_name,
                short_name: preset.short_name,
                calc_mode: preset.calc_mode,
                target_grade_group: preset.target_grade_group,
                rate_per_unit: preset.default_rate,
                multiplier: preset.multiplier,
                estimated_amount: estAmount,
                sort_order: orderCursor,
                note: preset.note
            })
            orderCursor += 10
        }

        // 2) รายการที่เลือกดึงมาจากผังประเภทเงินของโรงเรียน (school_fund_types)
        for (const ft of availableFundTypesToImport) {
            if (!selectedFundTypeIds.includes(ft.id)) continue
            const cat: RevenueCategoryCode =
                ft.report_group === 'SUBSIDY'
                    ? 'GENERAL_SUBSIDY'
                    : String(ft.report_group || '').startsWith('REV_')
                      ? 'SCHOOL_REVENUE'
                      : 'OTHER_BUDGET'

            itemsToInsert.push({
                fund_type_id: ft.id,
                revenue_category: cat,
                item_name: ft.fund_name,
                short_name: ft.short_name || ft.fund_name,
                calc_mode: cat === 'GENERAL_SUBSIDY' ? 'PER_HEAD' : 'FIXED',
                target_grade_group: 'ALL',
                rate_per_unit: 0,
                multiplier: 1,
                estimated_amount: 0,
                sort_order: orderCursor,
                note: 'ดึงจากผังประเภทเงินของสถานศึกษา'
            })
            orderCursor += 10
        }

        if (itemsToInsert.length === 0) return

        const res = await importRevenueEstimateItems(fiscalYear, itemsToInsert)
        if (res.success) {
            alert(`นำเข้ารายการประมาณการรายรับแล้ว ${res.insertedCount} รายการ`)
            setSelectedPresetCodes([])
            setSelectedFundTypeIds([])
            setShowImportModal(false)
            await loadData(fiscalYear)
        } else {
            alert('นำเข้าไม่สำเร็จ: ' + res.error)
        }
    }

    const fmtMoney = (n: number) =>
        n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดข้อมูลประมาณการรายรับประจำปีงบประมาณ {fiscalYear}...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-[1480px] mx-auto space-y-5">
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link
                            href="/smartschool/planning/tracking"
                            className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้างานแผนงาน / ติดตามแผนปฏิบัติการ
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Calculator className="w-5 h-5" /> ประมาณการรายรับเงินทุกประเภทประจำปีงบประมาณ {fiscalYear}
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            {school?.name} — คำนวณรายรับเงินอุดหนุนทั่วไปและเงินรายได้สถานศึกษาตามจำนวนนักเรียนแต่ละระดับชั้น เพื่อวางกรอบงบประมาณจัดสรรโครงการ/กิจกรรม
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        {/* ตัวเลือกปีงบประมาณ */}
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

                        <button
                            type="button"
                            onClick={() => {
                                setSelectedPresetCodes(availablePresetsForScope.map(p => p.code))
                                setSelectedFundTypeIds([])
                                setShowImportModal(true)
                            }}
                            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold flex items-center gap-1.5 shadow"
                        >
                            <Sparkles className="w-4 h-4" /> เลือกรายการรายรับมาตรฐาน / ผังประเภทเงิน
                        </button>

                        <Link
                            href="/smartschool/finance/fund-types"
                            className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Layers className="w-4 h-4" /> ตั้งค่าผังประเภทเงิน
                        </Link>

                        <Link
                            href="/smartschool/planning/tracking"
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <FolderKanban className="w-4 h-4" /> จัดสรรโครงการ/กิจกรรม
                        </Link>
                    </div>
                </div>

                {/* การ์ดสรุปภาพรวมงบประมาณประจำปี (เห็นภาพรวมก่อนนำไปจัดสรรโครงการ/กิจกรรม) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 shadow">
                        <div className="text-xs text-teal-300 font-bold">1. ประมาณการเงินอุดหนุนทั่วไป</div>
                        <div className="text-xl font-black text-white font-mono mt-1">
                            {fmtMoney(budgetSummary.generalSubsidy)} <span className="text-xs font-normal text-gray-300">บาท</span>
                        </div>
                        <div className="text-[11px] text-gray-400 mt-1">คำนวณจากนักเรียนรวม {groupTotals.ALL.toLocaleString('th-TH')} คน</div>
                    </div>

                    <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-4 shadow">
                        <div className="text-xs text-amber-300 font-bold">2. ประมาณการเงินรายได้สถานศึกษา</div>
                        <div className="text-xl font-black text-amber-200 font-mono mt-1">
                            {fmtMoney(budgetSummary.schoolRevenue)} <span className="text-xs font-normal text-gray-300">บาท</span>
                        </div>
                        <div className="text-[11px] text-gray-400 mt-1">ค่าบำรุงการศึกษา / ประกาศ ศธ. 2554</div>
                    </div>

                    <div className="bg-[#002B49] border border-[#98FB98]/60 rounded-xl p-4 shadow">
                        <div className="text-xs text-[#98FB98] font-bold flex items-center gap-1">
                            <Wallet className="w-3.5 h-3.5" /> รวมประมาณการรายรับทั้งปี {fiscalYear}
                        </div>
                        <div className="text-2xl font-black text-[#98FB98] font-mono mt-1">
                            {fmtMoney(budgetSummary.totalRevenue)} <span className="text-xs font-normal text-white">บาท</span>
                        </div>
                        <div className="text-[11px] text-gray-300 mt-1">
                            รวมเงินอื่น {fmtMoney(budgetSummary.otherBudget)} บาท
                        </div>
                    </div>

                    <div className="bg-[#002B49] border border-sky-500/50 rounded-xl p-4 shadow">
                        <div className="text-xs text-sky-300 font-bold">จัดสรรลงโครงการ/กิจกรรมแล้ว vs คงเหลือ</div>
                        <div className="text-sm font-mono font-bold text-white mt-1">
                            จัดสรรแล้ว: <span className="text-sky-300">{fmtMoney(allocatedToActivities)}</span> บ.
                        </div>
                        <div className="text-sm font-mono font-bold mt-0.5">
                            คงเหลือจัดสรรได้:{' '}
                            <span className={budgetSummary.remainingToAllocate >= 0 ? 'text-[#98FB98]' : 'text-red-400'}>
                                {fmtMoney(budgetSummary.remainingToAllocate)}
                            </span>{' '}
                            บ.
                        </div>
                    </div>
                </div>

                {/* ส่วนตั้งค่าจำนวนนักเรียนแต่ละระดับชั้น (พับเก็บ/ขยายได้) */}
                <div>
                    <button
                        type="button"
                        onClick={() => setIsStudentPanelOpen(p => !p)}
                        className="w-full bg-[#002B49] hover:bg-[#00365c] border border-teal-500/40 rounded-xl px-4 py-2.5 text-xs font-bold text-teal-200 flex items-center justify-between transition"
                    >
                        <span className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-[#98FB98]" />
                            ฐานข้อมูลจำนวนนักเรียนแต่ละระดับชั้น ({EDUCATION_SCOPE_CONFIGS[educationScope]?.label} — รวม {groupTotals.ALL.toLocaleString('th-TH')} คน)
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#98FB98]">
                            {isStudentPanelOpen ? (
                                <>
                                    ซ่อนตารางกรอกจำนวนนักเรียน <ChevronUp className="w-4 h-4" />
                                </>
                            ) : (
                                <>
                                    เปิดแก้ไขจำนวนนักเรียนรายชั้น <ChevronDown className="w-4 h-4" />
                                </>
                            )}
                        </span>
                    </button>

                    {isStudentPanelOpen && (
                        <div className="mt-2">
                            <StudentCountsPanel
                                fiscalYear={fiscalYear}
                                initialScope={educationScope}
                                initialGradeCounts={gradeCounts}
                                initialNote={studentNote}
                                onSaved={(_totals, nextCounts) => {
                                    setGradeCounts(nextCounts)
                                    loadData(fiscalYear)
                                }}
                            />
                        </div>
                    )}
                </div>

                {/* ฟอร์มเพิ่มรายการประมาณการรายรับใหม่ */}
                <form
                    onSubmit={handleCreateNew}
                    className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 text-xs space-y-3 shadow-lg"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-teal-300 flex items-center gap-1.5">
                            <Plus className="w-4 h-4" /> เพิ่มรายการประมาณการรายรับประจำปีงบประมาณ {fiscalYear}
                        </div>
                        <span className="text-[11px] text-[#98FB98] font-mono font-bold">
                            ยอดคำนวณเบื้องต้น: {fmtMoney(newFormCalculatedAmount)} บาท
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">หมวดงบประมาณรายรับ</label>
                            <select
                                value={newForm.revenue_category}
                                onChange={e =>
                                    setNewForm(p => ({ ...p, revenue_category: e.target.value as RevenueCategoryCode }))
                                }
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                            >
                                {REVENUE_CATEGORY_META.map(m => (
                                    <option key={m.code} value={m.code}>
                                        {m.shortLabel}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-3">
                            <label className="text-gray-300 block mb-1">ชื่อรายการรายรับ * (หรือเลือกจากผังประเภทเงิน)</label>
                            <input
                                type="text"
                                list="school-fund-types-datalist"
                                value={newForm.item_name}
                                onChange={e => {
                                    const val = e.target.value
                                    const matchedFt = fundTypes.find(f => f.fund_name === val)
                                    setNewForm(p => ({
                                        ...p,
                                        item_name: val,
                                        fund_type_id: matchedFt?.id || '',
                                        short_name: matchedFt?.short_name || p.short_name
                                    }))
                                }}
                                placeholder="เช่น เงินอุดหนุนค่าจัดการเรียนการสอน..."
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-1.5 text-white"
                                required
                            />
                            <datalist id="school-fund-types-datalist">
                                {fundTypes.map(ft => (
                                    <option key={ft.id} value={ft.fund_name} />
                                ))}
                            </datalist>
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">วิธีคำนวณ</label>
                            <select
                                value={newForm.calc_mode}
                                onChange={e =>
                                    setNewForm(p => ({ ...p, calc_mode: e.target.value as 'PER_HEAD' | 'FIXED' }))
                                }
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-amber-200 font-bold"
                            >
                                <option value="PER_HEAD">คูณจำนวนนักเรียน (รายหัว)</option>
                                <option value="FIXED">กำหนดยอดรวมทั้งปี (เหมาจ่าย)</option>
                            </select>
                        </div>

                        {newForm.calc_mode === 'PER_HEAD' ? (
                            <>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">ช่วงชั้นที่นำมาคำนวณ</label>
                                    <select
                                        value={newForm.target_grade_group}
                                        onChange={e =>
                                            setNewForm(p => ({ ...p, target_grade_group: e.target.value as GradeGroupCode }))
                                        }
                                        className="w-full bg-[#0B1528] border border-teal-500/40 rounded px-2 py-1.5 text-teal-200"
                                    >
                                        {Object.entries(GRADE_GROUP_LABELS).map(([code, label]) => (
                                            <option key={code} value={code}>
                                                {label} ({(groupTotals[code as GradeGroupCode] ?? 0).toLocaleString()} คน)
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="md:col-span-1">
                                    <label className="text-gray-300 block mb-1">อัตรา (บาท)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={newForm.rate_per_unit || ''}
                                        onChange={e =>
                                            setNewForm(p => ({ ...p, rate_per_unit: Number(e.target.value) || 0 }))
                                        }
                                        placeholder="0"
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono text-white"
                                    />
                                </div>

                                <div className="md:col-span-1">
                                    <label className="text-gray-300 block mb-1">ตัวคูณ/ปี</label>
                                    <input
                                        type="number"
                                        step="1"
                                        min={1}
                                        value={newForm.multiplier}
                                        onChange={e =>
                                            setNewForm(p => ({ ...p, multiplier: Number(e.target.value) || 1 }))
                                        }
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-center font-mono text-white"
                                    />
                                </div>
                            </>
                        ) : (
                            <div className="md:col-span-4">
                                <label className="text-gray-300 block mb-1">ยอดประมาณการรายรับทั้งปี (บาท)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={newForm.estimated_amount || ''}
                                    onChange={e =>
                                        setNewForm(p => ({ ...p, estimated_amount: Number(e.target.value) || 0 }))
                                    }
                                    placeholder="0.00"
                                    className="w-full bg-[#0B1528] border border-emerald-500/50 rounded px-2.5 py-1.5 text-right font-mono font-bold text-[#98FB98]"
                                />
                            </div>
                        )}

                        <div className="md:col-span-1 flex items-end">
                            <button
                                type="submit"
                                className="w-full py-1.5 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold text-white flex items-center justify-center gap-1"
                            >
                                <Plus className="w-4 h-4" /> เพิ่ม
                            </button>
                        </div>
                    </div>
                </form>

                {/* แถบกรองหมวดหมู่ + ค้นหา + ปุ่มบันทึกทั้งหมด */}
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => setActiveCategory('ALL')}
                            className={`px-3 py-1.5 rounded-lg font-bold border ${
                                activeCategory === 'ALL'
                                    ? 'bg-teal-700 border-teal-300 text-white'
                                    : 'bg-[#002B49] border-gray-700 text-gray-300 hover:border-teal-500'
                            }`}
                        >
                            ทั้งหมด ({rows.length})
                        </button>
                        {REVENUE_CATEGORY_META.map(m => {
                            const cnt = rows.filter(r => r.revenue_category === m.code).length
                            return (
                                <button
                                    key={m.code}
                                    type="button"
                                    onClick={() => setActiveCategory(m.code)}
                                    className={`px-3 py-1.5 rounded-lg font-bold border ${
                                        activeCategory === m.code
                                            ? 'bg-teal-700 border-teal-300 text-white'
                                            : 'bg-[#002B49] border-gray-700 text-gray-300 hover:border-teal-500'
                                    }`}
                                >
                                    {m.shortLabel} ({cnt})
                                </button>
                            )
                        })}
                    </div>

                    <div className="flex items-center gap-2">
                        <div className="relative">
                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchText}
                                onChange={e => setSearchText(e.target.value)}
                                placeholder="ค้นหารายการรายรับ..."
                                className="bg-[#002B49] border border-gray-600 rounded-lg pl-8 pr-3 py-1.5 text-white w-56"
                            />
                        </div>
                        {dirtyRows.length > 0 && (
                            <button
                                type="button"
                                disabled={isBulkSaving}
                                onClick={handleSaveAllDirty}
                                className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold text-white flex items-center gap-1.5 shadow animate-pulse"
                            >
                                <Save className="w-4 h-4" />
                                {isBulkSaving ? 'กำลังบันทึก...' : `บันทึกที่แก้ไขทั้งหมด (${dirtyRows.length})`}
                            </button>
                        )}
                    </div>
                </div>

                {/* ตารางประมาณการรายรับประจำปีงบประมาณ */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-[#0B1528] text-gray-300 border-b border-gray-700">
                                <tr>
                                    <th className="py-2.5 px-2 w-14 text-center">ลำดับ</th>
                                    <th className="py-2.5 px-2 min-w-[240px]">รายการประมาณการรายรับ / หมวดงบประมาณ</th>
                                    <th className="py-2.5 px-2 w-48">ฐานจำนวนนักเรียนที่ใช้คำนวณ</th>
                                    <th className="py-2.5 px-2 w-24 text-center text-cyan-300">จำนวน (คน)</th>
                                    <th className="py-2.5 px-2 w-28 text-right text-amber-300">อัตรา/คน (บาท)</th>
                                    <th className="py-2.5 px-2 w-20 text-center">ตัวคูณ</th>
                                    <th className="py-2.5 px-2 w-36 text-right text-[#98FB98]">ประมาณการรวม (บาท)</th>
                                    <th className="py-2.5 px-2 w-14 text-center">รวมยอด</th>
                                    <th className="py-2.5 px-2 w-24 text-center">จัดการ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700/70">
                                {filteredRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={9} className="py-10 text-center text-gray-400">
                                            ยังไม่มีรายการประมาณการรายรับในปีงบประมาณ {fiscalYear} — กดปุ่ม &quot;เลือกรายการรายรับมาตรฐาน / ผังประเภทเงิน&quot; ด้านบนเพื่อเริ่มต้นคำนวณอัตโนมัติ
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRows.map(row => {
                                        const effectiveStudents = getEffectiveStudentCount(
                                            row.target_grade_group,
                                            row.student_count_override
                                        )
                                        const rowTotal = computeRowTotal(row)

                                        return (
                                            <tr
                                                key={row.id}
                                                className={`${row._dirty ? 'bg-teal-950/40' : 'hover:bg-[#0B1528]/40'} ${
                                                    !row.is_active ? 'opacity-50' : ''
                                                }`}
                                            >
                                                <td className="py-2 px-2 text-center">
                                                    <input
                                                        type="number"
                                                        value={row.sort_order}
                                                        onChange={e =>
                                                            patchRow(row.id, { sort_order: Number(e.target.value) || 0 })
                                                        }
                                                        className="w-12 bg-[#0B1528] border border-gray-600 rounded px-1 py-1 text-center font-mono text-gray-200"
                                                    />
                                                </td>

                                                <td className="py-2 px-2 space-y-1">
                                                    <input
                                                        type="text"
                                                        value={row.item_name}
                                                        onChange={e => patchRow(row.id, { item_name: e.target.value })}
                                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 font-bold text-white"
                                                    />
                                                    <div className="flex gap-1.5">
                                                        <select
                                                            value={row.revenue_category}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    revenue_category: e.target.value as RevenueCategoryCode
                                                                })
                                                            }
                                                            className="bg-[#001E33] border border-gray-700 rounded px-2 py-0.5 text-[11px] text-teal-300"
                                                        >
                                                            {REVENUE_CATEGORY_META.map(m => (
                                                                <option key={m.code} value={m.code}>
                                                                    {m.shortLabel}
                                                                </option>
                                                            ))}
                                                        </select>
                                                        <select
                                                            value={row.calc_mode}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    calc_mode: e.target.value as 'PER_HEAD' | 'FIXED'
                                                                })
                                                            }
                                                            className="bg-[#001E33] border border-gray-700 rounded px-2 py-0.5 text-[11px] text-amber-300"
                                                        >
                                                            <option value="PER_HEAD">คูณรายหัว</option>
                                                            <option value="FIXED">ยอดเหมาจ่ายทั้งปี</option>
                                                        </select>
                                                    </div>
                                                </td>

                                                <td className="py-2 px-2">
                                                    {row.calc_mode === 'PER_HEAD' ? (
                                                        <select
                                                            value={row.target_grade_group}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    target_grade_group: e.target.value as GradeGroupCode
                                                                })
                                                            }
                                                            className="w-full bg-[#0B1528] border border-teal-500/40 rounded px-2 py-1 text-teal-200"
                                                        >
                                                            {Object.entries(GRADE_GROUP_LABELS).map(([code, label]) => (
                                                                <option key={code} value={code}>
                                                                    {label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    ) : (
                                                        <span className="text-gray-400 italic">กำหนดยอดรวมทั้งปีโดยตรง</span>
                                                    )}
                                                </td>

                                                <td className="py-2 px-2 text-center">
                                                    {row.calc_mode === 'PER_HEAD' ? (
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            value={
                                                                row.student_count_override === ''
                                                                    ? effectiveStudents
                                                                    : row.student_count_override
                                                            }
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    student_count_override:
                                                                        e.target.value === '' ? '' : Number(e.target.value)
                                                                })
                                                            }
                                                            title="ดึงจากฐานข้อมูลจำนวนนักเรียนอัตโนมัติ (พิมพ์แก้เฉพาะรายการนี้ได้ เช่น ห้องเรียนพิเศษ)"
                                                            className="w-20 bg-[#0B1528] border border-cyan-500/40 rounded px-1.5 py-1 text-center font-mono font-bold text-cyan-200"
                                                        />
                                                    ) : (
                                                        <span className="text-gray-500">-</span>
                                                    )}
                                                </td>

                                                <td className="py-2 px-2 text-right">
                                                    {row.calc_mode === 'PER_HEAD' ? (
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={row.rate_per_unit}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    rate_per_unit: Number(e.target.value) || 0
                                                                })
                                                            }
                                                            className="w-24 bg-[#0B1528] border border-amber-500/40 rounded px-2 py-1 text-right font-mono text-amber-200"
                                                        />
                                                    ) : (
                                                        <span className="text-gray-500">-</span>
                                                    )}
                                                </td>

                                                <td className="py-2 px-2 text-center">
                                                    {row.calc_mode === 'PER_HEAD' ? (
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            value={row.multiplier}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    multiplier: Number(e.target.value) || 1
                                                                })
                                                            }
                                                            className="w-14 bg-[#0B1528] border border-gray-600 rounded px-1 py-1 text-center font-mono text-white"
                                                        />
                                                    ) : (
                                                        <span className="text-gray-500">-</span>
                                                    )}
                                                </td>

                                                <td className="py-2 px-2 text-right">
                                                    {row.calc_mode === 'FIXED' ? (
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={row.estimated_amount}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    estimated_amount: Number(e.target.value) || 0
                                                                })
                                                            }
                                                            className="w-32 bg-[#0B1528] border border-emerald-500/50 rounded px-2 py-1 text-right font-mono font-bold text-[#98FB98]"
                                                        />
                                                    ) : (
                                                        <span className="font-mono font-bold text-[#98FB98]">
                                                            {fmtMoney(rowTotal)}
                                                        </span>
                                                    )}
                                                </td>

                                                <td className="py-2 px-2 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={row.is_active}
                                                        onChange={e => patchRow(row.id, { is_active: e.target.checked })}
                                                        className="w-4 h-4 accent-emerald-400 cursor-pointer"
                                                    />
                                                </td>

                                                <td className="py-2 px-2 text-center">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            disabled={!row._dirty || savingId === row.id}
                                                            onClick={() => handleSaveRow(row)}
                                                            className={`px-2 py-1 rounded font-bold inline-flex items-center gap-1 ${
                                                                row._dirty
                                                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                                                    : 'bg-gray-800 text-gray-500 cursor-default'
                                                            }`}
                                                            title="บันทึกแถวนี้"
                                                        >
                                                            {row._dirty ? (
                                                                <Save className="w-3.5 h-3.5" />
                                                            ) : (
                                                                <Check className="w-3.5 h-3.5" />
                                                            )}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(row)}
                                                            className="p-1 text-red-400 hover:text-red-300"
                                                            title="ลบรายการ"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })
                                )}
                            </tbody>
                            {filteredRows.length > 0 && (
                                <tfoot className="bg-[#0B1528] border-t-2 border-teal-500/50 font-bold">
                                    <tr>
                                        <td colSpan={6} className="py-3 px-3 text-right text-teal-200">
                                            รวมประมาณการรายรับตามตัวกรองที่แสดง:
                                        </td>
                                        <td className="py-3 px-2 text-right font-mono text-sm text-[#98FB98]">
                                            {fmtMoney(
                                                filteredRows
                                                    .filter(r => r.is_active)
                                                    .reduce((s, r) => s + computeRowTotal(r), 0)
                                            )}
                                        </td>
                                        <td colSpan={2}></td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                </div>
            </div>

            {/* Modal เลือกนำเข้ารายการรายรับมาตรฐาน / ผังประเภทเงิน */}
            {showImportModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
                    onClick={() => setShowImportModal(false)}
                >
                    <div
                        className="bg-[#002B49] border border-amber-500/60 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-3.5 bg-[#0B1528] border-b border-gray-700 flex justify-between items-center">
                            <div className="font-bold text-amber-300 flex items-center gap-2">
                                <Sparkles className="w-4 h-4" /> เลือกรายการประมาณการรายรับประจำปี (คำนวณตามจำนวนนักเรียนให้อัตโนมัติ)
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    setSelectedPresetCodes(
                                        selectedPresetCodes.length === availablePresetsForScope.length
                                            ? []
                                            : availablePresetsForScope.map(p => p.code)
                                    )
                                }
                                className="text-xs text-teal-300 hover:underline"
                            >
                                {selectedPresetCodes.length === availablePresetsForScope.length
                                    ? 'ยกเลิกเลือกรายการมาตรฐานทั้งหมด'
                                    : 'เลือกรายการมาตรฐานทั้งหมด'}
                            </button>
                        </div>

                        <div className="p-4 overflow-y-auto space-y-4 text-xs">
                            {/* ชุดที่ 1: รายการมาตรฐานรายหัวและเงินรายได้ตามระดับชั้น */}
                            {REVENUE_CATEGORY_META.map(meta => {
                                const items = availablePresetsForScope.filter(p => p.revenue_category === meta.code)
                                if (items.length === 0) return null
                                return (
                                    <div key={meta.code} className="bg-[#0B1528] border border-gray-700 rounded-xl p-3 space-y-2">
                                        <div className="font-bold text-teal-300">{meta.label}</div>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                            {items.map(item => {
                                                const checked = selectedPresetCodes.includes(item.code)
                                                const stCount = groupTotals[item.target_grade_group] ?? groupTotals.ALL
                                                const previewAmt =
                                                    item.calc_mode === 'PER_HEAD'
                                                        ? stCount * item.default_rate * item.multiplier
                                                        : item.default_rate
                                                return (
                                                    <label
                                                        key={item.code}
                                                        className="flex items-start justify-between gap-2 p-2 rounded-lg bg-[#002B49]/50 hover:bg-[#002B49] border border-gray-800 cursor-pointer"
                                                    >
                                                        <div className="flex items-start gap-2">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={e => {
                                                                    if (e.target.checked) {
                                                                        setSelectedPresetCodes(p => [...p, item.code])
                                                                    } else {
                                                                        setSelectedPresetCodes(p =>
                                                                            p.filter(c => c !== item.code)
                                                                        )
                                                                    }
                                                                }}
                                                                className="accent-teal-400 mt-0.5"
                                                            />
                                                            <div>
                                                                <div className="font-bold text-white">{item.item_name}</div>
                                                                <div className="text-[10px] text-gray-400">
                                                                    {item.calc_mode === 'PER_HEAD'
                                                                        ? `${stCount.toLocaleString()} คน × ${item.default_rate.toLocaleString()} บ. × ${item.multiplier}`
                                                                        : item.note}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <span className="font-mono font-bold text-[#98FB98] shrink-0">
                                                            {fmtMoney(previewAmt)}
                                                        </span>
                                                    </label>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )
                            })}

                            {/* ชุดที่ 2: ดึงจากผังประเภทเงินที่โรงเรียนตั้งค่าไว้ในระบบการเงิน */}
                            {availableFundTypesToImport.length > 0 && (
                                <div className="bg-[#0B1528] border border-emerald-500/40 rounded-xl p-3 space-y-2">
                                    <div className="font-bold text-emerald-300">
                                        รายการจากผังประเภทเงินของสถานศึกษา (school_fund_types)
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                                        {availableFundTypesToImport.map(ft => {
                                            const checked = selectedFundTypeIds.includes(ft.id)
                                            return (
                                                <label
                                                    key={ft.id}
                                                    className="flex items-center gap-2 px-2.5 py-1.5 rounded hover:bg-[#002B49] cursor-pointer"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={e => {
                                                            if (e.target.checked) {
                                                                setSelectedFundTypeIds(p => [...p, ft.id])
                                                            } else {
                                                                setSelectedFundTypeIds(p => p.filter(id => id !== ft.id))
                                                            }
                                                        }}
                                                        className="accent-emerald-400"
                                                    />
                                                    <span className="text-gray-200">{ft.fund_name}</span>
                                                </label>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="px-5 py-3 bg-[#0B1528] border-t border-gray-700 flex justify-end gap-2 text-xs">
                            <button
                                type="button"
                                onClick={() => setShowImportModal(false)}
                                className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                disabled={selectedPresetCodes.length + selectedFundTypeIds.length === 0}
                                onClick={handleImportSelected}
                                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold disabled:opacity-50"
                            >
                                นำเข้าที่เลือก ({selectedPresetCodes.length + selectedFundTypeIds.length} รายการ)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}