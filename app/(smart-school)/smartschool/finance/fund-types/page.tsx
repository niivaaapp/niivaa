'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Layers, Plus, Save, Trash2, BookOpen, Landmark,
    ClipboardCheck, Sparkles, Check, ArrowLeft, Search
} from 'lucide-react'
import { FUND_CATALOG, REPORT_GROUP_META, ReportGroupCode } from './fundCatalog'
import {
    getFundTypesSetup, createSchoolFundType, updateSchoolFundType,
    importStandardFundTypes, deleteSchoolFundType
} from './actions'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'

interface FundTypeRow {
    id: string
    school_id: string
    fund_name: string
    short_name: string
    report_group: ReportGroupCode
    default_bank_account_id: string
    ledger_key: string
    ledger_title: string
    sort_order: number
    is_active: boolean
    _dirty?: boolean
}

const LEDGER_PRESETS = [
    { key: '__SELF__', label: 'แยกเล่มทะเบียนคุมเฉพาะรายการนี้' },
    { key: 'DONATION_MAIN', label: 'รวมเล่ม: ทะเบียนคุมเงินบริจาค (ชัดแจ้ง + ไม่ชัดแจ้ง)', title: 'เงินบริจาค' },
    { key: 'REV_GENERAL', label: 'รวมเล่ม: ทะเบียนคุมเงินรายได้สถานศึกษาทั่วไป', title: 'เงินรายได้สถานศึกษาทั่วไป' }
]

export default function SchoolFundTypesPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [school, setSchool] = useState<any>(null)
    const [rows, setRows] = useState<FundTypeRow[]>([])
    const [bankAccounts, setBankAccounts] = useState<any[]>([])
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [activeGroup, setActiveGroup] = useState<string>('ALL')
    const [searchText, setSearchText] = useState('')
    const [savingId, setSavingId] = useState<string | null>(null)
    const [isBulkSaving, setIsBulkSaving] = useState(false)
    const [showCatalogModal, setShowCatalogModal] = useState(false)
    const [selectedCatalogNames, setSelectedCatalogNames] = useState<string[]>([])

    const [newForm, setNewForm] = useState({
        fund_name: '',
        short_name: '',
        report_group: 'REV_TUITION' as ReportGroupCode,
        default_bank_account_id: '',
        ledger_key: '',
        ledger_title: '',
        sort_order: 100
    })

    const loadData = async () => {
        setIsLoading(true)
        const res = await getFundTypesSetup()
        if (res.success && res.data) {
            setSchool(res.data.school)
            setBankAccounts(res.data.bankAccounts || [])
            setRows(
                (res.data.fundTypes || []).map((r: any) => ({
                    id: r.id,
                    school_id: r.school_id,
                    fund_name: r.fund_name || '',
                    short_name: r.short_name || '',
                    report_group: (r.report_group || 'OTHER_DEPOSIT') as ReportGroupCode,
                    default_bank_account_id: r.default_bank_account_id || '',
                    ledger_key: r.ledger_key || r.fund_name || '',
                    ledger_title: r.ledger_title || r.fund_name || '',
                    sort_order: Number(r.sort_order ?? 100),
                    is_active: r.is_active !== false,
                    _dirty: false
                }))
            )
        }
        setIsLoading(false)
    }

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (raw) setLocalBankMap(JSON.parse(raw))
        } catch {
            // ignore
        }
        loadData()
    }, [])

    const getBankLabel = (b: any) => {
        const secret = localBankMap[b.account_code]
        const name = secret?.real_account_name || b.alias_name
        return `[${b.account_code}] ${name}`
    }

    const filteredRows = useMemo(() => {
        const q = searchText.trim().toLowerCase()
        return rows.filter(r => {
            if (activeGroup !== 'ALL' && r.report_group !== activeGroup) return false
            if (!q) return true
            return [r.fund_name, r.short_name, r.ledger_key, r.ledger_title]
                .some(v => String(v || '').toLowerCase().includes(q))
        })
    }, [rows, activeGroup, searchText])

    const dirtyRows = useMemo(() => rows.filter(r => r._dirty), [rows])

    const existingNameSet = useMemo(() => new Set(rows.map(r => r.fund_name.trim())), [rows])

    const missingCatalogItems = useMemo(
        () => FUND_CATALOG.filter(c => !existingNameSet.has(c.default_name.trim())),
        [existingNameSet]
    )

    const patchRow = (id: string, patch: Partial<FundTypeRow>) => {
        setRows(prev => prev.map(r => (r.id === id ? { ...r, ...patch, _dirty: true } : r)))
    }

    const handleSaveRow = async (row: FundTypeRow) => {
        setSavingId(row.id)
        try {
            const res = await updateSchoolFundType(row.id, {
                fund_name: row.fund_name,
                short_name: row.short_name || null,
                report_group: row.report_group,
                default_bank_account_id: row.default_bank_account_id || null,
                ledger_key: row.ledger_key || row.fund_name,
                ledger_title: row.ledger_title || row.fund_name,
                sort_order: row.sort_order,
                is_active: row.is_active
            })
            if (res.success) {
                setRows(prev => prev.map(r => (r.id === row.id ? { ...r, _dirty: false } : r)))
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
                await updateSchoolFundType(row.id, {
                    fund_name: row.fund_name,
                    short_name: row.short_name || null,
                    report_group: row.report_group,
                    default_bank_account_id: row.default_bank_account_id || null,
                    ledger_key: row.ledger_key || row.fund_name,
                    ledger_title: row.ledger_title || row.fund_name,
                    sort_order: row.sort_order,
                    is_active: row.is_active
                })
            }
            await loadData()
            alert(`บันทึกการตั้งค่าทั้งหมด ${dirtyRows.length} รายการเรียบร้อยแล้ว`)
        } finally {
            setIsBulkSaving(false)
        }
    }

    const handleCreateNew = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!school?.id || !newForm.fund_name.trim()) return
        const res = await createSchoolFundType({
            school_id: school.id,
            fund_name: newForm.fund_name,
            short_name: newForm.short_name,
            report_group: newForm.report_group,
            default_bank_account_id: newForm.default_bank_account_id || null,
            ledger_key: newForm.ledger_key || newForm.fund_name,
            ledger_title: newForm.ledger_title || newForm.fund_name,
            sort_order: newForm.sort_order
        })
        if (res.success) {
            setNewForm({
                fund_name: '',
                short_name: '',
                report_group: newForm.report_group,
                default_bank_account_id: '',
                ledger_key: '',
                ledger_title: '',
                sort_order: newForm.sort_order + 10
            })
            await loadData()
        } else {
            alert('เพิ่มประเภทเงินไม่สำเร็จ: ' + res.error)
        }
    }

    const handleDelete = async (row: FundTypeRow) => {
        if (!confirm(`ยืนยันลบประเภทเงิน "${row.fund_name}" ใช่หรือไม่?`)) return
        const res = await deleteSchoolFundType(row.id)
        if (res.success) await loadData()
        else alert('ลบไม่สำเร็จ: ' + res.error)
    }

    const handleImportSelected = async () => {
        if (!school?.id || selectedCatalogNames.length === 0) return
        const chosen = FUND_CATALOG.map((c, idx) => ({
            fund_name: c.default_name,
            report_group: c.report_group,
            sort_order: (idx + 1) * 10
        })).filter(c => selectedCatalogNames.includes(c.fund_name))

        const res = await importStandardFundTypes(school.id, chosen)
        if (res.success) {
            alert(`นำเข้าประเภทเงินมาตรฐานเพิ่มแล้ว ${res.insertedCount} รายการ`)
            setSelectedCatalogNames([])
            setShowCatalogModal(false)
            await loadData()
        } else {
            alert('นำเข้าไม่สำเร็จ: ' + res.error)
        }
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดผังประเภทเงินของโรงเรียน...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-[1440px] mx-auto space-y-5">
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Layers className="w-5 h-5" /> ตั้งค่าผังประเภทเงิน บัญชีเงินฝาก และเล่มทะเบียนคุม
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            กำหนดชื่อย่อสำหรับพิมพ์หมายเหตุ A4, ผูกบัญชีธนาคารหลักของแต่ละประเภทเงิน และจัดกลุ่มเล่มทะเบียนคุมเงินนอกงบประมาณ
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedCatalogNames(missingCatalogItems.map(c => c.default_name))
                                setShowCatalogModal(true)
                            }}
                            className="px-3 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Sparkles className="w-4 h-4" /> นำเข้ามาตรฐาน ศธ. 2554 ({missingCatalogItems.length})
                        </button>
                        <Link href="/smartschool/finance/accounts" className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Landmark className="w-4 h-4" /> บัญชีธนาคาร
                        </Link>
                        <Link href="/smartschool/finance/ledgers" className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" /> ทะเบียนคุมเงินนอกฯ
                        </Link>
                        <Link href="/smartschool/finance/daily-report/opening" className="px-3 py-2 bg-blue-700 hover:bg-blue-600 rounded-lg font-bold flex items-center gap-1.5">
                            <ClipboardCheck className="w-4 h-4" /> ตั้งยอดยกมา
                        </Link>
                    </div>
                </div>

                {/* ฟอร์มเพิ่มประเภทเงินใหม่เฉพาะของโรงเรียน */}
                <form onSubmit={handleCreateNew} className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 text-xs space-y-3 shadow-lg">
                    <div className="font-bold text-teal-300 flex items-center gap-1.5">
                        <Plus className="w-4 h-4" /> เพิ่มประเภทเงินใหม่ (เช่น กองทุนพัฒนาการศึกษา / ห้องเรียนพิเศษ / เงินอุดหนุน อปท.)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                        <div className="md:col-span-3">
                            <label className="text-gray-300 block mb-1">ชื่อประเภทเงิน *</label>
                            <input
                                type="text"
                                value={newForm.fund_name}
                                onChange={e => setNewForm(p => ({ ...p, fund_name: e.target.value }))}
                                placeholder="เช่น เงินกองทุนพัฒนาการศึกษา"
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-1.5 text-white"
                                required
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">ชื่อย่อ (พิมพ์หมายเหตุ A4)</label>
                            <input
                                type="text"
                                value={newForm.short_name}
                                onChange={e => setNewForm(p => ({ ...p, short_name: e.target.value }))}
                                placeholder="เช่น กองทุนพัฒนาฯ"
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">หมวดหมู่ในรายงาน</label>
                            <select
                                value={newForm.report_group}
                                onChange={e => setNewForm(p => ({ ...p, report_group: e.target.value as ReportGroupCode }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                            >
                                {REPORT_GROUP_META.map(m => (
                                    <option key={m.code} value={m.code}>{m.label}</option>
                                ))}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-amber-300 block mb-1">บัญชีเงินฝากหลักที่นำฝาก</label>
                            <select
                                value={newForm.default_bank_account_id}
                                onChange={e => setNewForm(p => ({ ...p, default_bank_account_id: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-amber-500/50 rounded px-2 py-1.5 text-amber-200"
                            >
                                <option value="">-- ไม่ระบุ / เลือกตอนคีย์ --</option>
                                {bankAccounts.map(b => (
                                    <option key={b.id} value={b.id}>{getBankLabel(b)}</option>
                                ))}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-emerald-300 block mb-1">ชื่อเล่มทะเบียนคุม</label>
                            <input
                                type="text"
                                value={newForm.ledger_title}
                                onChange={e => setNewForm(p => ({ ...p, ledger_title: e.target.value, ledger_key: e.target.value }))}
                                placeholder="เว้นว่าง = แยกเล่มตามชื่อ"
                                className="w-full bg-[#0B1528] border border-emerald-500/40 rounded px-2.5 py-1.5 text-emerald-200"
                            />
                        </div>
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

                {/* แถบกรองหมวดหมู่ + ปุ่มบันทึกทั้งหมด */}
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => setActiveGroup('ALL')}
                            className={`px-3 py-1.5 rounded-lg font-bold border ${
                                activeGroup === 'ALL'
                                    ? 'bg-teal-700 border-teal-300 text-white'
                                    : 'bg-[#002B49] border-gray-700 text-gray-300 hover:border-teal-500'
                            }`}
                        >
                            ทั้งหมด ({rows.length})
                        </button>
                        {REPORT_GROUP_META.map(m => {
                            const cnt = rows.filter(r => r.report_group === m.code).length
                            return (
                                <button
                                    key={m.code}
                                    type="button"
                                    onClick={() => setActiveGroup(m.code)}
                                    className={`px-3 py-1.5 rounded-lg font-bold border ${
                                        activeGroup === m.code
                                            ? 'bg-teal-700 border-teal-300 text-white'
                                            : 'bg-[#002B49] border-gray-700 text-gray-300 hover:border-teal-500'
                                    }`}
                                >
                                    {m.label} ({cnt})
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
                                placeholder="ค้นหาประเภทเงิน / เล่มทะเบียน..."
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

                {/* ตารางผังประเภทเงิน */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-[#0B1528] text-gray-300 border-b border-gray-700">
                                <tr>
                                    <th className="py-2.5 px-2 w-16 text-center">ลำดับ</th>
                                    <th className="py-2.5 px-2 min-w-[210px]">ชื่อประเภทเงิน / หมวดรายงาน</th>
                                    <th className="py-2.5 px-2 w-44">ชื่อย่อ (พิมพ์หมายเหตุ A4)</th>
                                    <th className="py-2.5 px-2 w-56 text-amber-300">บัญชีเงินฝากธนาคารหลัก</th>
                                    <th className="py-2.5 px-2 min-w-[240px] text-emerald-300">เล่มทะเบียนคุมเงินนอกงบประมาณ</th>
                                    <th className="py-2.5 px-2 w-16 text-center">ใช้งาน</th>
                                    <th className="py-2.5 px-2 w-24 text-center">จัดการ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700/70">
                                {filteredRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-gray-400">
                                            ยังไม่มีรายการประเภทเงินในหมวดนี้ — กดปุ่ม &quot;นำเข้ามาตรฐาน ศธ. 2554&quot; ด้านบนเพื่อเริ่มต้นได้ทันที
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRows.map(row => {
                                        const presetVal =
                                            row.ledger_key === 'DONATION_MAIN'
                                                ? 'DONATION_MAIN'
                                                : row.ledger_key === 'REV_GENERAL'
                                                    ? 'REV_GENERAL'
                                                    : '__SELF__'

                                        return (
                                            <tr key={row.id} className={`${row._dirty ? 'bg-teal-950/40' : 'hover:bg-[#0B1528]/40'} ${!row.is_active ? 'opacity-55' : ''}`}>
                                                <td className="py-2 px-2 text-center">
                                                    <input
                                                        type="number"
                                                        value={row.sort_order}
                                                        onChange={e => patchRow(row.id, { sort_order: Number(e.target.value) || 0 })}
                                                        className="w-14 bg-[#0B1528] border border-gray-600 rounded px-1.5 py-1 text-center font-mono text-gray-200"
                                                    />
                                                </td>
                                                <td className="py-2 px-2 space-y-1">
                                                    <input
                                                        type="text"
                                                        value={row.fund_name}
                                                        onChange={e => patchRow(row.id, { fund_name: e.target.value })}
                                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 font-bold text-white"
                                                    />
                                                    <select
                                                        value={row.report_group}
                                                        onChange={e => patchRow(row.id, { report_group: e.target.value as ReportGroupCode })}
                                                        className="w-full bg-[#001E33] border border-gray-700 rounded px-2 py-0.5 text-[11px] text-teal-300"
                                                    >
                                                        {REPORT_GROUP_META.map(m => (
                                                            <option key={m.code} value={m.code}>{m.label}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="py-2 px-2">
                                                    <input
                                                        type="text"
                                                        value={row.short_name}
                                                        onChange={e => patchRow(row.id, { short_name: e.target.value })}
                                                        placeholder="เว้นว่าง = ใช้ชื่อเต็ม"
                                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-white"
                                                    />
                                                </td>
                                                <td className="py-2 px-2">
                                                    <select
                                                        value={row.default_bank_account_id}
                                                        onChange={e => patchRow(row.id, { default_bank_account_id: e.target.value })}
                                                        className="w-full bg-[#0B1528] border border-amber-500/40 rounded px-2 py-1 text-amber-200"
                                                    >
                                                        <option value="">-- ไม่ผูกบัญชีหลัก --</option>
                                                        {bankAccounts.map(b => (
                                                            <option key={b.id} value={b.id}>{getBankLabel(b)}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="py-2 px-2 space-y-1">
                                                    <select
                                                        value={presetVal}
                                                        onChange={e => {
                                                            const val = e.target.value
                                                            const found = LEDGER_PRESETS.find(p => p.key === val)
                                                            if (val === '__SELF__') {
                                                                patchRow(row.id, { ledger_key: row.fund_name, ledger_title: row.fund_name })
                                                            } else if (found) {
                                                                patchRow(row.id, { ledger_key: found.key, ledger_title: found.title || row.fund_name })
                                                            }
                                                        }}
                                                        className="w-full bg-[#001E33] border border-emerald-500/40 rounded px-2 py-0.5 text-[11px] text-emerald-300"
                                                    >
                                                        {LEDGER_PRESETS.map(p => (
                                                            <option key={p.key} value={p.key}>{p.label}</option>
                                                        ))}
                                                    </select>
                                                    <div className="flex gap-1">
                                                        <input
                                                            type="text"
                                                            value={row.ledger_title}
                                                            onChange={e =>
                                                                patchRow(row.id, {
                                                                    ledger_title: e.target.value,
                                                                    ledger_key: presetVal === '__SELF__' ? (row.ledger_key || e.target.value) : row.ledger_key
                                                                })
                                                            }
                                                            placeholder="หัวข้อแถบเหลืองในทะเบียนคุม..."
                                                            className="flex-1 bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-[11px] text-white"
                                                        />
                                                    </div>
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
                                                            {row._dirty ? <Save className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDelete(row)}
                                                            className="p-1 text-red-400 hover:text-red-300"
                                                            title="ลบประเภทเงิน"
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
                        </table>
                    </div>
                </div>
            </div>

            {/* Modal เลือกนำเข้าชุดมาตรฐาน ศธ. 2554 */}
            {showCatalogModal && (
                <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onClick={() => setShowCatalogModal(false)}>
                    <div
                        className="bg-[#002B49] border border-amber-500/60 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-3.5 bg-[#0B1528] border-b border-gray-700 flex justify-between items-center">
                            <div className="font-bold text-amber-300 flex items-center gap-2">
                                <Sparkles className="w-4 h-4" /> เลือกนำเข้าประเภทเงินมาตรฐาน (รวมประกาศ ศธ. 2554)
                            </div>
                            <button
                                type="button"
                                onClick={() =>
                                    setSelectedCatalogNames(
                                        selectedCatalogNames.length === missingCatalogItems.length
                                            ? []
                                            : missingCatalogItems.map(c => c.default_name)
                                    )
                                }
                                className="text-xs text-teal-300 hover:underline"
                            >
                                {selectedCatalogNames.length === missingCatalogItems.length ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}
                            </button>
                        </div>

                        <div className="p-4 overflow-y-auto space-y-3 text-xs">
                            {missingCatalogItems.length === 0 ? (
                                <div className="py-8 text-center text-emerald-300 font-bold">
                                    นำเข้ารายการมาตรฐานครบทั้งหมดแล้ว
                                </div>
                            ) : (
                                REPORT_GROUP_META.map(meta => {
                                    const items = missingCatalogItems.filter(c => c.report_group === meta.code)
                                    if (items.length === 0) return null
                                    return (
                                        <div key={meta.code} className="bg-[#0B1528] border border-gray-700 rounded-xl p-3 space-y-2">
                                            <div className="font-bold text-teal-300">{meta.label}</div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                                {items.map(item => {
                                                    const checked = selectedCatalogNames.includes(item.default_name)
                                                    return (
                                                        <label
                                                            key={item.default_name}
                                                            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-[#002B49] cursor-pointer"
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={e => {
                                                                    if (e.target.checked) {
                                                                        setSelectedCatalogNames(p => [...p, item.default_name])
                                                                    } else {
                                                                        setSelectedCatalogNames(p => p.filter(n => n !== item.default_name))
                                                                    }
                                                                }}
                                                                className="accent-teal-400"
                                                            />
                                                            <span className="text-gray-200">{item.default_name}</span>
                                                        </label>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    )
                                })
                            )}
                        </div>

                        <div className="px-5 py-3 bg-[#0B1528] border-t border-gray-700 flex justify-end gap-2 text-xs">
                            <button
                                type="button"
                                onClick={() => setShowCatalogModal(false)}
                                className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                disabled={selectedCatalogNames.length === 0}
                                onClick={handleImportSelected}
                                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold disabled:opacity-50"
                            >
                                นำเข้าที่เลือก ({selectedCatalogNames.length} รายการ)
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}