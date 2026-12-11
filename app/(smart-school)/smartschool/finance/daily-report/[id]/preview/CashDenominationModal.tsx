'use client'

import { useState, useEffect } from 'react'
import { X, Wand2, Save, CheckCircle2, AlertTriangle, Banknote } from 'lucide-react'

export interface CashDenominations {
    b1000: number
    b500: number
    b100: number
    b50: number
    b20: number
    c10: number
    c5: number
    other: number
}

export const EMPTY_DENOM: CashDenominations = {
    b1000: 0, b500: 0, b100: 0, b50: 0, b20: 0, c10: 0, c5: 0, other: 0
}

export function formatDenomSummary(d?: CashDenominations | null): string {
    if (!d) return ''
    const parts: string[] = []
    if (d.b1000 > 0) parts.push(`${d.b1000}(1000)`)
    if (d.b500 > 0) parts.push(`${d.b500}(500)`)
    if (d.b100 > 0) parts.push(`${d.b100}(100)`)
    if (d.b50 > 0) parts.push(`${d.b50}(50)`)
    if (d.b20 > 0) parts.push(`${d.b20}(20)`)
    if (d.c10 > 0) parts.push(`${d.c10}(10)`)
    if (d.c5 > 0) parts.push(`${d.c5}(5)`)
    if (d.other > 0) parts.push(`อื่นๆ[${d.other}]`)
    if (parts.length === 0) return ''
    const total =
        d.b1000 * 1000 + d.b500 * 500 + d.b100 * 100 + d.b50 * 50 +
        d.b20 * 20 + d.c10 * 10 + d.c5 * 5 + Number(d.other || 0)
    return `${parts.join('+')}=${total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}`
}

const ROWS: { key: keyof CashDenominations; label: string; mult: number; badge: string }[] = [
    { key: 'b1000', label: 'ธนบัตร 1,000 บาท', mult: 1000, badge: 'bg-amber-900/60 text-amber-200 border-amber-500/40' },
    { key: 'b500', label: 'ธนบัตร 500 บาท', mult: 500, badge: 'bg-purple-900/60 text-purple-200 border-purple-500/40' },
    { key: 'b100', label: 'ธนบัตร 100 บาท', mult: 100, badge: 'bg-red-900/60 text-red-200 border-red-500/40' },
    { key: 'b50', label: 'ธนบัตร 50 บาท', mult: 50, badge: 'bg-blue-900/60 text-blue-200 border-blue-500/40' },
    { key: 'b20', label: 'ธนบัตร 20 บาท', mult: 20, badge: 'bg-emerald-900/60 text-emerald-200 border-emerald-500/40' },
    { key: 'c10', label: 'เหรียญ 10 บาท', mult: 10, badge: 'bg-slate-800 text-slate-200 border-slate-600' },
    { key: 'c5', label: 'เหรียญ 5 บาท', mult: 5, badge: 'bg-slate-800 text-slate-200 border-slate-600' },
]

export default function CashDenominationModal({
    isOpen,
    onClose,
    targetCash,
    initialValue,
    onSave
}: {
    isOpen: boolean
    onClose: () => void
    targetCash: number
    initialValue?: CashDenominations | null
    onSave: (val: CashDenominations) => Promise<void>
}) {
    const [val, setVal] = useState<CashDenominations>(initialValue || EMPTY_DENOM)
    const [isSaving, setIsSaving] = useState(false)

    useEffect(() => {
        if (isOpen) setVal(initialValue || EMPTY_DENOM)
    }, [isOpen, initialValue])

    useEffect(() => {
        if (!isOpen) return
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        window.addEventListener('keydown', handleEsc)
        return () => window.removeEventListener('keydown', handleEsc)
    }, [isOpen, onClose])

    if (!isOpen) return null

    const countedTotal = Number((
        val.b1000 * 1000 + val.b500 * 500 + val.b100 * 100 + val.b50 * 50 +
        val.b20 * 20 + val.c10 * 10 + val.c5 * 5 + Number(val.other || 0)
    ).toFixed(2))

    const diff = Number((targetCash - countedTotal).toFixed(2))
    const isMatched = diff === 0

    const handleAutoFill = () => {
        let rem = Math.max(0, Number(targetCash || 0))
        const b1000 = Math.floor(rem / 1000); rem = Number((rem - b1000 * 1000).toFixed(2))
        const b500 = Math.floor(rem / 500); rem = Number((rem - b500 * 500).toFixed(2))
        const b100 = Math.floor(rem / 100); rem = Number((rem - b100 * 100).toFixed(2))
        const b50 = Math.floor(rem / 50); rem = Number((rem - b50 * 50).toFixed(2))
        const b20 = Math.floor(rem / 20); rem = Number((rem - b20 * 20).toFixed(2))
        const c10 = Math.floor(rem / 10); rem = Number((rem - c10 * 10).toFixed(2))
        const c5 = Math.floor(rem / 5); rem = Number((rem - c5 * 5).toFixed(2))
        setVal({ b1000, b500, b100, b50, b20, c10, c5, other: rem })
    }

    const handleConfirm = async () => {
        setIsSaving(true)
        try {
            await onSave(val)
            onClose()
        } finally {
            setIsSaving(false)
        }
    }

    return (
        <div
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 print:hidden"
        >
            <div
                onClick={e => e.stopPropagation()}
                className="bg-[#0B1528] border border-teal-500/60 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-white"
            >
                {/* Header */}
                <div className="px-4 py-3 bg-[#002B49] border-b border-teal-500/40 flex justify-between items-center shrink-0">
                    <div className="font-bold text-sm text-[#98FB98] flex items-center gap-2">
                        <Banknote className="w-4 h-4" /> ยืนยันการนับธนบัตรและเหรียญจริง
                    </div>
                    <button type="button" onClick={onClose} className="text-gray-400 hover:text-white p-1" title="ปิด (Esc)">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
                    <div className="flex justify-between items-center bg-[#002B49] p-2.5 rounded-lg border border-gray-700 gap-2">
                        <div>
                            <div className="text-gray-400 text-[11px]">ยอดเงินสดในมือตามบัญชี</div>
                            <div className="text-base font-mono font-bold text-[#98FB98]">
                                {targetCash.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={handleAutoFill}
                            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold flex items-center gap-1.5 text-white whitespace-nowrap shrink-0"
                        >
                            <Wand2 className="w-3.5 h-3.5" /> เติมจำนวนอัตโนมัติ
                        </button>
                    </div>

                    {/* หัวตาราง */}
                    <div className="flex items-center gap-2 px-1 text-[11px] font-bold text-gray-400 border-b border-gray-700 pb-1">
                        <div className="flex-1">ชนิดธนบัตร / เหรียญ</div>
                        <div className="w-24 text-center shrink-0">จำนวน</div>
                        <div className="w-28 text-right shrink-0">เป็นเงิน (บาท)</div>
                    </div>

                    {/* รายการธนบัตรและเหรียญ */}
                    <div className="space-y-1.5">
                        {ROWS.map(r => (
                            <div key={r.key} className="flex items-center gap-2">
                                <div className={`flex-1 min-w-0 px-3 py-1.5 rounded border font-bold whitespace-nowrap ${r.badge}`}>
                                    {r.label}
                                </div>
                                <input
                                    type="number"
                                    min={0}
                                    value={val[r.key] || ''}
                                    onChange={e => setVal(p => ({ ...p, [r.key]: Math.max(0, parseInt(e.target.value) || 0) }))}
                                    placeholder="0"
                                    className="w-24 shrink-0 bg-[#002B49] border border-teal-500/50 rounded px-2 py-1.5 text-center font-mono font-bold text-white"
                                />
                                <div className="w-28 shrink-0 text-right font-mono text-gray-200 whitespace-nowrap">
                                    {(val[r.key] * r.mult).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                </div>
                            </div>
                        ))}

                        <div className="flex items-center gap-2">
                            <div className="flex-1 min-w-0 px-3 py-1.5 rounded border bg-slate-800 text-slate-300 border-slate-600 font-bold whitespace-nowrap">
                                เหรียญย่อย/อื่นๆ (บาท)
                            </div>
                            <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={val.other || ''}
                                onChange={e => setVal(p => ({ ...p, other: Math.max(0, Number(e.target.value) || 0) }))}
                                placeholder="0.00"
                                className="w-24 shrink-0 bg-[#002B49] border border-teal-500/50 rounded px-2 py-1.5 text-center font-mono font-bold text-white"
                            />
                            <div className="w-28 shrink-0 text-right font-mono text-gray-200 whitespace-nowrap">
                                {Number(val.other || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="px-4 py-3 bg-[#002B49]/90 border-t border-gray-700 shrink-0 space-y-2.5 text-xs">
                    <div className={`px-3 py-2 rounded-lg border flex justify-between items-center font-bold ${isMatched ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300' : 'bg-red-950/60 border-red-500 text-red-300'}`}>
                        <div className="flex items-center gap-1.5">
                            {isMatched ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                            <span>{isMatched ? 'ยอดนับตรงกับบัญชี' : `ผลต่าง ${diff.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿`}</span>
                        </div>
                        <span className="font-mono whitespace-nowrap">{countedTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</span>
                    </div>

                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={onClose} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold">
                            ยกเลิก
                        </button>
                        <button
                            type="button"
                            disabled={isSaving}
                            onClick={handleConfirm}
                            className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Save className="w-4 h-4" /> บันทึกผลนับเงิน
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}