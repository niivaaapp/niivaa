'use client'

import { useState, useEffect } from 'react'
import { CheckCircle2, FileCheck2, Banknote, ArrowRightLeft, Loader2 } from 'lucide-react'
import {
    getPendingLoanSettlementQueue,
    postLoanSettlementToFinance,
    PendingLoanSettlementItem
} from './actions'

const EXPENSE_CATEGORIES = [
    'ค่าใช้สอย',
    'ค่าตอบแทน',
    'ค่าวัสดุ',
    'ค่าสาธารณูปโภค',
    'ค่าครุภัณฑ์/ที่ดินและสิ่งก่อสร้าง',
    'เงินอุดหนุน/กิจกรรมพัฒนาผู้เรียน'
]

export default function LoanSettlementQueueCard({
    onPosted
}: {
    onPosted?: () => void
}) {
    const [queue, setQueue] = useState<PendingLoanSettlementItem[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [postingId, setPostingId] = useState<string | null>(null)
    const [edits, setEdits] = useState<Record<string, {
        trans_date: string
        voucher_amount: number
        cash_return_amount: number
        voucher_no: string
        receipt_no: string
        expense_category: string
    }>>({})

    const loadQueue = async () => {
        setIsLoading(true)
        const res = await getPendingLoanSettlementQueue()
        if (res.success && res.data) {
            setQueue(res.data)
            const nextEdits: typeof edits = {}
            res.data.forEach(item => {
                nextEdits[item.loan_id] = {
                    trans_date: item.settle_date,
                    voucher_amount: item.voucher_amount,
                    cash_return_amount: item.cash_return_amount,
                    voucher_no: item.loan_no,
                    receipt_no: '',
                    expense_category: 'ค่าใช้สอย'
                }
            })
            setEdits(nextEdits)
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadQueue()
    }, [])

    const handlePost = async (item: PendingLoanSettlementItem) => {
        const f = edits[item.loan_id]
        if (!f) return

        const totalCleared = Number((Number(f.voucher_amount || 0) + Number(f.cash_return_amount || 0)).toFixed(2))
        if (Math.abs(totalCleared - item.loan_amount) > 0.01 && item.extra_pay_amount === 0) {
            const ok = confirm(
                `ยอดใบสำคัญ (${f.voucher_amount.toLocaleString('th-TH')}) + เงินสดคืน (${f.cash_return_amount.toLocaleString('th-TH')}) = ${totalCleared.toLocaleString('th-TH')} บาท ไม่เท่ากับยอดยืม ${item.loan_amount.toLocaleString('th-TH')} บาท ต้องการยืนยันลงบัญชีต่อหรือไม่?`
            )
            if (!ok) return
        }

        setPostingId(item.loan_id)
        try {
            const res = await postLoanSettlementToFinance({
                loan_id: item.loan_id,
                school_id: item.school_id,
                loan_no: item.loan_no,
                borrower_name: item.borrower_name,
                purpose: item.purpose,
                fund_type: item.fund_type,
                trans_date: f.trans_date,
                voucher_amount: Number(f.voucher_amount || 0),
                cash_return_amount: Number(f.cash_return_amount || 0),
                extra_pay_amount: Number(item.extra_pay_amount || 0),
                voucher_no: f.voucher_no,
                receipt_no: f.receipt_no,
                expense_category: f.expense_category,
                evidence_type: item.default_evidence,
                ref_travel_request_id: item.ref_travel_request_id,
                activity_id: item.activity_id,
                travel_settlement_id: item.travel_settlement_id
            })

            if (res.success) {
                alert(`ลงบัญชีส่งใช้คืนเงินยืม ${item.loan_no} เรียบร้อยแล้ว (${res.count} รายการ)`)
                await loadQueue()
                onPosted?.()
            } else {
                alert('ลงบัญชีไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setPostingId(null)
        }
    }

    if (isLoading || queue.length === 0) return null

    return (
        <div className="bg-[#002B49] border border-emerald-500/60 rounded-xl p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between gap-2">
                <div className="font-bold text-sm text-[#98FB98] flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4" />
                    คิวส่งใช้คืนเงินยืมรอลงบัญชี ({queue.length} สัญญา) — กดยืนยันลงบัญชีได้ทันทีไม่ต้องกรอกฟอร์มใหม่
                </div>
            </div>

            <div className="space-y-3">
                {queue.map(item => {
                    const f = edits[item.loan_id]
                    if (!f) return null
                    const rowCount =
                        (Number(f.voucher_amount) > 0 ? 1 : 0) +
                        (Number(f.cash_return_amount) > 0 ? 1 : 0) +
                        (Number(item.extra_pay_amount) > 0 ? 1 : 0)

                    return (
                        <div key={item.loan_id} className="bg-[#0B1528] border border-teal-500/40 rounded-xl p-3.5 text-xs space-y-3">
                            {/* หัวการ์ดสัญญา */}
                            <div className="flex flex-wrap justify-between items-start gap-2 border-b border-gray-700/80 pb-2">
                                <div>
                                    <div className="font-bold text-sm text-white">
                                        {item.loan_no} • {item.borrower_name}
                                    </div>
                                    <div className="text-gray-400 mt-0.5">
                                        {item.purpose} • <span className="text-teal-300 font-bold">{item.fund_type}</span> • วงเงินยืม{' '}
                                        <span className="font-mono text-amber-300 font-bold">
                                            {item.loan_amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <label className="text-gray-400">วันที่ลงบัญชี:</label>
                                    <input
                                        type="date"
                                        value={f.trans_date}
                                        onChange={e =>
                                            setEdits(p => ({ ...p, [item.loan_id]: { ...f, trans_date: e.target.value } }))
                                        }
                                        className="bg-[#002B49] border border-teal-500/50 rounded px-2 py-1 text-white font-bold"
                                    />
                                </div>
                            </div>

                            {/* รายการที่จะถูกสร้างอัตโนมัติ */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {/* กล่อง 1: ใบสำคัญ */}
                                <div className="bg-amber-950/30 border border-amber-500/40 rounded-lg p-2.5 space-y-2">
                                    <div className="flex justify-between items-center font-bold text-amber-300">
                                        <span className="flex items-center gap-1">
                                            <ArrowRightLeft className="w-3.5 h-3.5" /> (จ่าย)ส่งใช้คืนเงินยืม • ลงสมุดเงินสด
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="text-[11px] text-gray-400">ยอดใบสำคัญ (฿)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={f.voucher_amount}
                                                onChange={e =>
                                                    setEdits(p => ({ ...p, [item.loan_id]: { ...f, voucher_amount: Number(e.target.value) || 0 } }))
                                                }
                                                className="w-full mt-0.5 bg-[#002B49] border border-amber-500/50 rounded px-2 py-1 text-right font-mono font-bold text-amber-200"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] text-gray-400">เลขที่เอกสาร / ใบสำคัญ</label>
                                            <input
                                                type="text"
                                                value={f.voucher_no}
                                                onChange={e =>
                                                    setEdits(p => ({ ...p, [item.loan_id]: { ...f, voucher_no: e.target.value } }))
                                                }
                                                placeholder="เช่น บย 1/2570"
                                                className="w-full mt-0.5 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-[11px] text-gray-400">หมวดรายจ่าย</label>
                                        <select
                                            value={f.expense_category}
                                            onChange={e =>
                                                setEdits(p => ({ ...p, [item.loan_id]: { ...f, expense_category: e.target.value } }))
                                            }
                                            className="w-full mt-0.5 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                        >
                                            {EXPENSE_CATEGORIES.map(c => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                {/* กล่อง 2: เงินสดรับคืน */}
                                <div className="bg-emerald-950/30 border border-emerald-500/40 rounded-lg p-2.5 space-y-2">
                                    <div className="flex justify-between items-center font-bold text-emerald-300">
                                        <span className="flex items-center gap-1">
                                            <Banknote className="w-3.5 h-3.5" /> เปลี่ยนสภาพรับคืนเงินยืม • เพิ่มเงินสดในมือ
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="text-[11px] text-gray-400">ยอดเงินสดคืน (฿)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={f.cash_return_amount}
                                                onChange={e =>
                                                    setEdits(p => ({ ...p, [item.loan_id]: { ...f, cash_return_amount: Number(e.target.value) || 0 } }))
                                                }
                                                className="w-full mt-0.5 bg-[#002B49] border border-emerald-500/50 rounded px-2 py-1 text-right font-mono font-bold text-emerald-200"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[11px] text-gray-400">เล่มที่/เลขที่ใบเสร็จรับเงิน</label>
                                            <input
                                                type="text"
                                                value={f.receipt_no}
                                                onChange={e =>
                                                    setEdits(p => ({ ...p, [item.loan_id]: { ...f, receipt_no: e.target.value } }))
                                                }
                                                placeholder="เช่น บร.25ก94284/5"
                                                className="w-full mt-0.5 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                            />
                                        </div>
                                    </div>
                                    {item.extra_pay_amount > 0 && (
                                        <div className="text-[11px] text-sky-300 bg-sky-950/50 border border-sky-500/40 rounded px-2 py-1">
                                            + มีรายการจ่ายเบิกเพิ่มเกินเงินยืมอีก <strong>{item.extra_pay_amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</strong> (ลงสมุดเงินสดด้านจ่าย)
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* ปุ่มยืนยันลงบัญชี */}
                            <div className="flex justify-end">
                                <button
                                    type="button"
                                    disabled={postingId === item.loan_id}
                                    onClick={() => handlePost(item)}
                                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold text-white flex items-center gap-1.5 shadow disabled:opacity-60"
                                >
                                    {postingId === item.loan_id ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <CheckCircle2 className="w-4 h-4" />
                                    )}
                                    ยืนยันลงบัญชีทันที ({rowCount} รายการ)
                                </button>
                            </div>
                        </div>
                    )
                })}
            </div>
        </div>
    )
}