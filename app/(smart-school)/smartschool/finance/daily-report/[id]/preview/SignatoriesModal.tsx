'use client'

import { useState, useEffect } from 'react'
import { X, Users, Save, CheckCircle2, RotateCcw } from 'lucide-react'
import type { ReportSignatories } from '../../actions'

export const EMPTY_SIGNATORIES: ReportSignatories = {
    finance_officer_name: '',
    director_name: '',
    committee: [
        { name: '', role: 'กรรมการ' },
        { name: '', role: 'กรรมการ' },
        { name: '', role: 'กรรมการ' }
    ]
}

export function normalizeSignatories(raw?: any): ReportSignatories {
    const c = Array.isArray(raw?.committee) ? raw.committee : []
    return {
        finance_officer_name: raw?.finance_officer_name || '',
        director_name: raw?.director_name || '',
        committee: [
            { name: c[0]?.name || '', role: c[0]?.role || 'กรรมการ' },
            { name: c[1]?.name || '', role: c[1]?.role || 'กรรมการ' },
            { name: c[2]?.name || '', role: c[2]?.role || 'กรรมการ' }
        ]
    }
}

export default function SignatoriesModal({
    isOpen,
    onClose,
    initialValue,
    schoolDefault,
    employees = [],
    onSave
}: {
    isOpen: boolean
    onClose: () => void
    initialValue?: ReportSignatories | null
    schoolDefault?: ReportSignatories | null
    employees?: Array<{ emp_code?: string; prefix?: string; first_name?: string; last_name?: string }>
    onSave: (val: ReportSignatories, saveAsDefault: boolean) => Promise<void>
}) {
    const [form, setForm] = useState<ReportSignatories>(EMPTY_SIGNATORIES)
    const [isSaving, setIsSaving] = useState(false)

    useEffect(() => {
        if (isOpen) {
            setForm(normalizeSignatories(initialValue || schoolDefault))
        }
    }, [isOpen, initialValue, schoolDefault])

    if (!isOpen) return null

    const employeeNames = employees
        .map(e => `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim())
        .filter(Boolean)

    const updateCommittee = (idx: 0 | 1 | 2, field: 'name' | 'role', value: string) => {
        setForm(prev => {
            const nextCommittee = [...prev.committee] as ReportSignatories['committee']
            nextCommittee[idx] = { ...nextCommittee[idx], [field]: value }
            return { ...prev, committee: nextCommittee }
        })
    }

    const handleSubmit = async (saveAsDefault: boolean) => {
        setIsSaving(true)
        try {
            await onSave(form, saveAsDefault)
            onClose()
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
            onClick={onClose}
        >
            <div
                className="bg-[#002B49] border border-teal-500/60 rounded-2xl w-full max-w-2xl shadow-2xl text-white overflow-hidden"
                onClick={e => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-5 py-4 bg-[#0B1528] border-b border-teal-500/40 flex justify-between items-center">
                    <div>
                        <h2 className="text-base font-bold text-[#98FB98] flex items-center gap-2">
                            <Users className="w-5 h-5 text-teal-300" />
                            ตั้งค่าผู้ลงนามและคณะกรรมการเก็บรักษาเงิน (3 คน)
                        </h2>
                        <p className="text-xs text-gray-400 mt-0.5">
                            เลือกจากรายชื่อบุคลากรหรือพิมพ์แก้ไขเองได้ (หากเว้นว่างจะพิมพ์เป็นจุดไข่ปลา)
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg bg-[#002B49] hover:bg-red-900/70 text-gray-300 hover:text-white"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                    <datalist id="signatory-employee-list">
                        {employeeNames.map((name, idx) => (
                            <option key={idx} value={name} />
                        ))}
                    </datalist>

                    {/* ชุดที่ 1: ผู้จัดทำรายงานและผู้อำนวยการ */}
                    <div className="bg-[#0B1528] border border-gray-700 rounded-xl p-3.5 space-y-2.5">
                        <div className="font-bold text-teal-300">1. เจ้าหน้าที่การเงิน และ ผู้อำนวยการโรงเรียน</div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">เจ้าหน้าที่การเงิน/ผู้จัดทำรายงาน</label>
                                <input
                                    type="text"
                                    list="signatory-employee-list"
                                    value={form.finance_officer_name}
                                    onChange={e => setForm(p => ({ ...p, finance_officer_name: e.target.value }))}
                                    placeholder="เช่น นางสาวสมใจ รักงาน"
                                    className="w-full bg-[#002B49] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ผู้อำนวยการโรงเรียน</label>
                                <input
                                    type="text"
                                    list="signatory-employee-list"
                                    value={form.director_name}
                                    onChange={e => setForm(p => ({ ...p, director_name: e.target.value }))}
                                    placeholder="เช่น นายสมชาย พัฒนาการ"
                                    className="w-full bg-[#002B49] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                        </div>
                    </div>

                    {/* ชุดที่ 2: คณะกรรมการเก็บรักษาเงิน 3 คน */}
                    <div className="bg-[#0B1528] border border-amber-500/50 rounded-xl p-3.5 space-y-3">
                        <div className="flex justify-between items-center">
                            <div className="font-bold text-amber-300">2. คณะกรรมการเก็บรักษาเงิน (3 คน)</div>
                            {schoolDefault && (
                                <button
                                    type="button"
                                    onClick={() => setForm(normalizeSignatories(schoolDefault))}
                                    className="text-[11px] text-teal-300 hover:underline flex items-center gap-1"
                                >
                                    <RotateCcw className="w-3 h-3" /> โหลดค่าเริ่มต้นของโรงเรียน
                                </button>
                            )}
                        </div>

                        {([0, 1, 2] as const).map(idx => (
                            <div key={idx} className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                                <div className="flex-1 min-w-0">
                                    <label className="text-gray-300 block mb-1">กรรมการคนที่ {idx + 1} (ชื่อ-สกุล)</label>
                                    <input
                                        type="text"
                                        list="signatory-employee-list"
                                        value={form.committee[idx].name}
                                        onChange={e => updateCommittee(idx, 'name', e.target.value)}
                                        placeholder={`เลือกหรือพิมพ์ชื่อกรรมการคนที่ ${idx + 1}...`}
                                        className="w-full bg-[#002B49] border border-amber-500/40 rounded-lg px-3 py-2 text-white"
                                    />
                                </div>
                                <div className="w-full sm:w-44 shrink-0">
                                    <label className="text-gray-400 block mb-1">ตำแหน่งในคณะกรรมการ</label>
                                    <input
                                        type="text"
                                        value={form.committee[idx].role}
                                        onChange={e => updateCommittee(idx, 'role', e.target.value)}
                                        placeholder="กรรมการ"
                                        className="w-full bg-[#002B49] border border-gray-600 rounded-lg px-3 py-2 text-amber-200"
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Footer: เลือกบันทึกเฉพาะวันนี้ หรือตั้งเป็นค่าเริ่มต้นด้วย */}
                {/* Footer: เลือกบันทึกเฉพาะวันนี้ หรือตั้งเป็นค่าเริ่มต้นด้วย */}
                <div className="px-5 py-3.5 bg-[#0B1528] border-t border-gray-700 flex flex-wrap justify-between items-center gap-2 text-xs">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold text-white"
                    >
                        ยกเลิก
                    </button>
                    <div className="flex flex-wrap gap-2">
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleSubmit(false)}
                            className="px-4 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold text-white flex items-center gap-1.5 disabled:opacity-60"
                            title="เหมาะสำหรับวันที่กรรมการลา/ไปราชการ และต้องการสลับกรรมการสำรองเฉพาะวันนี้"
                        >
                            <Save className="w-4 h-4" /> ใช้เฉพาะรายงานวันนี้
                        </button>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleSubmit(true)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold text-white flex items-center gap-1.5 shadow disabled:opacity-60"
                        >
                            <CheckCircle2 className="w-4 h-4" /> บันทึกเป็นค่าเริ่มต้น + ใช้กับวันนี้
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}