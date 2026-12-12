'use client'

import { useState, useEffect, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
    ArrowLeft, Save, Printer, Plus, Trash2, Calculator,
    Clock, Receipt, Bus, Wallet, AlertCircle, CheckCircle2
} from 'lucide-react'
import { getSettlementSetup, saveSettlement } from '../../actions'

const toDateTimeLocal = (iso?: string | null) => {
    if (!iso) return ''
    const d = new Date(iso)
    if (isNaN(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const calcDuration = (startStr: string, endStr: string) => {
    if (!startStr || !endStr) return { hours: 0, days: 0, nights: 0 }
    const s = new Date(startStr)
    const e = new Date(endStr)
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return { hours: 0, days: 0, nights: 0 }
    const diffHours = Math.round(((e.getTime() - s.getTime()) / (1000 * 60 * 60)) * 10) / 10
    const fullDays = Math.floor(diffHours / 24)
    const remHours = diffHours % 24
    // เกณฑ์เบี้ยเลี้ยง: เกิน 12 ชม. นับ 1 วัน, เกิน 6 ชม. (ไป-กลับวันเดียว) นับ 0.5 วัน
    let days = fullDays
    if (remHours > 12) days += 1
    else if (remHours >= 6) days += fullDays === 0 ? 0.5 : 1

    const sDate = new Date(s.getFullYear(), s.getMonth(), s.getDate())
    const eDate = new Date(e.getFullYear(), e.getMonth(), e.getDate())
    const nights = Math.max(0, Math.round((eDate.getTime() - sDate.getTime()) / (1000 * 60 * 60 * 24)))
    return { hours: diffHours, days, nights }
}

export default function TravelSettleFormPage() {
    const params = useParams()
    const router = useRouter()
    const travelId = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [master, setMaster] = useState<any>(null)

    const today = new Date().toISOString().split('T')[0]

    const [form, setForm] = useState({
        settle_date: today,
        depart_from: 'OFFICE',
        return_to: 'OFFICE',
        actual_depart_datetime: '',
        actual_return_datetime: '',
        actual_days: 0,
        actual_hours: 0,
        actual_nights: 0,
        receipt_count: 0,
        is_partial_claim: false,
        claimed_amount: 0,
        partial_claim_reason: 'โรงเรียนมีงบประมาณจำกัด',
        status: 'DRAFT'
    })

    const [travelers, setTravelers] = useState<any[]>([])
    const [extraExpenses, setExtraExpenses] = useState<any[]>([])
    const [bk111Items, setBk111Items] = useState<any[]>([])

    useEffect(() => {
        const load = async () => {
            if (!travelId) return
            const res = await getSettlementSetup(travelId)
            if (res.success && res.data) {
                setMaster(res.data)
                const { travel: tr, settlement: st } = res.data

                if (st) {
                    setForm({
                        settle_date: st.settle_date || today,
                        depart_from: st.depart_from || 'OFFICE',
                        return_to: st.return_to || 'OFFICE',
                        actual_depart_datetime: toDateTimeLocal(st.actual_depart_datetime || tr.depart_datetime),
                        actual_return_datetime: toDateTimeLocal(st.actual_return_datetime || tr.return_datetime),
                        actual_days: Number(st.actual_days || 0),
                        actual_hours: Number(st.actual_hours || 0),
                        actual_nights: Number(st.actual_nights || 0),
                        receipt_count: Number(st.receipt_count || 0),
                        is_partial_claim: Boolean(st.is_partial_claim),
                        claimed_amount: Number(st.claimed_amount || 0),
                        partial_claim_reason: st.partial_claim_reason || 'โรงเรียนมีงบประมาณจำกัด',
                        status: st.status || 'DRAFT'
                    })
                    setTravelers(Array.isArray(st.actual_travelers) ? st.actual_travelers : [])
                    setExtraExpenses(Array.isArray(st.extra_expenses) ? st.extra_expenses : [])
                    setBk111Items(Array.isArray(st.bk111_items) ? st.bk111_items : [])
                } else {
                    // ดึงค่าตั้งต้นจากคำขออนุมัติเดิม
                    const dep = toDateTimeLocal(tr.depart_datetime)
                    const ret = toDateTimeLocal(tr.return_datetime)
                    const dur = calcDuration(dep, ret)
                    setForm(p => ({
                        ...p,
                        actual_depart_datetime: dep,
                        actual_return_datetime: ret,
                        actual_days: Number(tr.per_diem_days || dur.days),
                        actual_hours: Number(tr.total_hours || dur.hours),
                        actual_nights: Number(tr.nights || dur.nights)
                    }))
                    const initTravelers = (Array.isArray(tr.travelers) ? tr.travelers : []).map((t: any) => ({
                        emp_code: t.emp_code || '',
                        full_name: t.full_name || '',
                        position: t.position || 'ครู',
                        per_diem: Number(t.per_diem_amount || 0),
                        accom: tr.is_overnight ? Number(t.accom_amount || 0) : 0,
                        transport: Number(t.transport_amount || 0),
                        other: Number(t.reg_fee || 0)
                    }))
                    setTravelers(initTravelers)
                }
            }
            setIsLoading(false)
        }
        load()
    }, [travelId])

    const handleTimeChange = (field: 'actual_depart_datetime' | 'actual_return_datetime', val: string) => {
        const nextDep = field === 'actual_depart_datetime' ? val : form.actual_depart_datetime
        const nextRet = field === 'actual_return_datetime' ? val : form.actual_return_datetime
        const dur = calcDuration(nextDep, nextRet)
        setForm(p => ({
            ...p,
            [field]: val,
            actual_hours: dur.hours,
            actual_days: dur.days,
            actual_nights: dur.nights
        }))
    }

    const updateTraveler = (idx: number, field: string, val: number) => {
        setTravelers(prev => prev.map((t, i) => i === idx ? { ...t, [field]: Math.max(0, val) } : t))
    }

    // รายจ่ายเพิ่มเติม (ทางด่วน / อื่นๆ)
    const addExtraExpense = () => {
        setExtraExpenses(p => [...p, { type: 'TOLL', label: 'ค่าผ่านทางด่วน', amount: 0, has_receipt: true }])
    }

    // รายการ บก.111 (รถโดยสาร/รถรับจ้าง ไม่มีใบเสร็จ)
    const addBk111Item = () => {
        setBk111Items(p => [...p, {
            date: master?.travel?.event_start_date || today,
            route_from: '',
            route_to: '',
            vehicle_type: 'รถโดยสารประจำทาง',
            detail: '',
            amount: 0
        }])
    }

    const bk111Total = useMemo(
        () => bk111Items.reduce((s, it) => s + Number(it.amount || 0), 0),
        [bk111Items]
    )

    const syncBk111ToFirstTraveler = () => {
        if (travelers.length === 0) return
        setTravelers(prev => prev.map((t, i) => i === 0 ? { ...t, transport: bk111Total } : t))
    }

    const totals = useMemo(() => {
        const perDiem = travelers.reduce((s, t) => s + Number(t.per_diem || 0), 0)
        const accom = travelers.reduce((s, t) => s + Number(t.accom || 0), 0)
        const transport = travelers.reduce((s, t) => s + Number(t.transport || 0), 0)
        const travelerOther = travelers.reduce((s, t) => s + Number(t.other || 0), 0)
        const extraSum = extraExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)
        const other = travelerOther + extraSum
        const eligibleGrand = perDiem + accom + transport + other
        const claimed = form.is_partial_claim ? Math.min(eligibleGrand, Math.max(0, Number(form.claimed_amount || 0))) : eligibleGrand
        const loanAmt = Number(master?.loan?.loan_amount || 0)
        const diff = claimed - loanAmt
        return { perDiem, accom, transport, other, extraSum, eligibleGrand, claimed, loanAmt, diff }
    }, [travelers, extraExpenses, form.is_partial_claim, form.claimed_amount, master?.loan])

    const handleSave = async (goPreview = true) => {
        if (!master?.school?.id) return
        setIsSaving(true)
        try {
            const payload = {
                schoolId: master.school.id,
                travelRequestId: travelId,
                loanContractId: master.loan?.id || null,
                settlement: {
                    settle_date: form.settle_date,
                    depart_from: form.depart_from,
                    return_to: form.return_to,
                    actual_depart_datetime: form.actual_depart_datetime ? new Date(form.actual_depart_datetime).toISOString() : null,
                    actual_return_datetime: form.actual_return_datetime ? new Date(form.actual_return_datetime).toISOString() : null,
                    actual_days: form.actual_days,
                    actual_hours: form.actual_hours,
                    actual_nights: form.actual_nights,
                    actual_travelers: travelers,
                    extra_expenses: extraExpenses,
                    bk111_items: bk111Items,
                    receipt_count: Number(form.receipt_count || 0),
                    total_per_diem: totals.perDiem,
                    total_accom: totals.accom,
                    total_transport: totals.transport,
                    total_other: totals.other,
                    eligible_grand_total: totals.eligibleGrand,
                    is_partial_claim: form.is_partial_claim,
                    claimed_amount: totals.claimed,
                    partial_claim_reason: form.is_partial_claim ? form.partial_claim_reason : null,
                    loan_amount: totals.loanAmt,
                    diff_amount: totals.diff,
                    status: form.status
                }
            }
            const res = await saveSettlement(payload)
            if (res.success) {
                if (goPreview) router.push(`/smartschool/travel/${travelId}/settle/preview`)
                else alert('บันทึกข้อมูลใบเบิกค่าใช้จ่ายเรียบร้อยแล้ว')
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">กำลังโหลดข้อมูลเบิกจ่ายจริง (แบบ 8708)...</div>
    if (!master?.travel) return <div className="min-h-screen bg-[#0B1528] text-white flex items-center justify-center">ไม่พบข้อมูลคำขอเดินทางไปราชการ</div>

    const tr = master.travel
    const loan = master.loan

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-6xl mx-auto space-y-5">
                {/* HEADER */}
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/travel" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับทะเบียนคำขอไปราชการ
                        </Link>
                        <h1 className="text-lg font-bold text-[#98FB98]">เบิกค่าใช้จ่ายในการเดินทางไปราชการ (แบบ 8708 &amp; บก.111)</h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            อ้างอิงบันทึกที่ {tr.doc_no || '-'} | {tr.training_title} ({travelers.length === 1 ? 'เดินทาง 1 คน: ใช้ 8708 ส่วนที่ 1' : `เดินทาง ${travelers.length} คน: ใช้ 8708 ส่วนที่ 1 + ส่วนที่ 2`})
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => handleSave(false)} disabled={isSaving} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs font-bold flex items-center gap-1.5">
                            <Save className="w-4 h-4" /> บันทึกร่าง
                        </button>
                        <button onClick={() => handleSave(true)} disabled={isSaving} className="px-5 py-2 bg-[#008080] hover:bg-[#006666] rounded-lg text-xs font-bold flex items-center gap-1.5 shadow">
                            <Printer className="w-4 h-4" /> บันทึกและพิมพ์ชุด 8708 / บก.111
                        </button>
                    </div>
                </div>

                {/* ส่วนที่ 1: วัน-เวลาเดินทางจริง */}
                <section className="bg-[#002B49] border border-teal-500/40 rounded-xl p-5 space-y-4">
                    <h2 className="text-sm font-bold text-[#98FB98] flex items-center gap-2 border-b border-gray-700 pb-2">
                        <Clock className="w-4 h-4" /> 1. ยืนยันวัน-เวลาเดินทางจริง (แบบ 8708 ส่วนที่ 1)
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่เขียนใบเบิก (8708)</label>
                            <input type="date" value={form.settle_date} onChange={e => setForm(p => ({ ...p, settle_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ออกเดินทางจาก</label>
                            <select value={form.depart_from} onChange={e => setForm(p => ({ ...p, depart_from: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white">
                                <option value="OFFICE">สำนักงาน (โรงเรียน)</option>
                                <option value="HOME">บ้านพัก</option>
                                <option value="THAILAND">ประเทศไทย</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">เดินทางกลับถึง</label>
                            <select value={form.return_to} onChange={e => setForm(p => ({ ...p, return_to: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white">
                                <option value="OFFICE">สำนักงาน (โรงเรียน)</option>
                                <option value="HOME">บ้านพัก</option>
                                <option value="THAILAND">ประเทศไทย</option>
                            </select>
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">จำนวนหลักฐาน/ใบเสร็จที่แนบ (ฉบับ)</label>
                            <input type="number" min={0} value={form.receipt_count} onChange={e => setForm(p => ({ ...p, receipt_count: Math.max(0, Number(e.target.value)) }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white font-mono" />
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-teal-300 block mb-1">วัน-เวลาออกเดินทางจริง</label>
                            <input type="datetime-local" value={form.actual_depart_datetime} onChange={e => handleTimeChange('actual_depart_datetime', e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-1.5 text-white" />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-teal-300 block mb-1">วัน-เวลากลับถึงจริง</label>
                            <input type="datetime-local" value={form.actual_return_datetime} onChange={e => handleTimeChange('actual_return_datetime', e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-1.5 text-white" />
                        </div>
                    </div>
                    <div className="text-xs bg-[#0B1528] border border-gray-700 rounded-lg px-4 py-2 flex flex-wrap gap-6 text-amber-200">
                        <span>รวมเวลาเดินทางจริง: <strong className="text-white">{form.actual_days} วัน ({form.actual_hours} ชั่วโมง)</strong></span>
                        <span>พักค้างคืน: <strong className="text-white">{form.actual_nights} คืน</strong></span>
                    </div>
                </section>

                {/* ส่วนที่ 2: ตารางค่าใช้จ่ายจริงรายบุคคล (8708 ส่วนที่ 1 & 2) */}
                <section className="bg-[#002B49] border border-teal-500/40 rounded-xl p-5 space-y-4">
                    <h2 className="text-sm font-bold text-[#98FB98] flex items-center gap-2 border-b border-gray-700 pb-2">
                        <Calculator className="w-4 h-4" /> 2. รายละเอียดค่าใช้จ่ายจริงรายบุคคล ({travelers.length > 1 ? 'ออกแบบ 8708 ส่วนที่ 2 อัตโนมัติ' : 'เดินทาง 1 คน'})
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-[#0B1528] text-teal-300 border-b border-gray-700">
                                <tr>
                                    <th className="py-2 px-2 w-10 text-center">ที่</th>
                                    <th className="py-2 px-2">ชื่อ-สกุล / ตำแหน่ง</th>
                                    <th className="py-2 px-2 w-28 text-right">ค่าเบี้ยเลี้ยง (฿)</th>
                                    <th className="py-2 px-2 w-28 text-right">ค่าเช่าที่พัก (฿)</th>
                                    <th className="py-2 px-2 w-28 text-right">ค่าพาหนะ (฿)</th>
                                    <th className="py-2 px-2 w-28 text-right">ค่าใช้จ่ายอื่น (฿)</th>
                                    <th className="py-2 px-2 w-28 text-right">รวม (฿)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700">
                                {travelers.map((t, i) => {
                                    const rowSum = Number(t.per_diem || 0) + Number(t.accom || 0) + Number(t.transport || 0) + Number(t.other || 0)
                                    return (
                                        <tr key={i}>
                                            <td className="py-2 px-2 text-center text-gray-400">{i + 1}</td>
                                            <td className="py-2 px-2">
                                                <div className="font-bold text-white">{t.full_name}</div>
                                                <div className="text-[11px] text-gray-400">{t.position}</div>
                                            </td>
                                            <td className="py-2 px-1">
                                                <input type="number" min={0} value={t.per_diem} onChange={e => updateTraveler(i, 'per_diem', Number(e.target.value))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-right font-mono text-white" />
                                            </td>
                                            <td className="py-2 px-1">
                                                <input type="number" min={0} value={t.accom} onChange={e => updateTraveler(i, 'accom', Number(e.target.value))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-right font-mono text-white" />
                                            </td>
                                            <td className="py-2 px-1">
                                                <input type="number" min={0} value={t.transport} onChange={e => updateTraveler(i, 'transport', Number(e.target.value))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-right font-mono text-white" />
                                            </td>
                                            <td className="py-2 px-1">
                                                <input type="number" min={0} value={t.other} onChange={e => updateTraveler(i, 'other', Number(e.target.value))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-right font-mono text-white" />
                                            </td>
                                            <td className="py-2 px-2 text-right font-mono font-bold text-[#98FB98]">
                                                {rowSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* รายจ่ายเพิ่มเติม (ค่าทางด่วน / ค่าใช้จ่ายอื่น) */}
                    <div className="pt-3 border-t border-gray-700 space-y-2">
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                <Receipt className="w-4 h-4" /> รายจ่ายเพิ่มเติมส่วนกลาง (เช่น ค่าผ่านทางด่วน, ค่าจอดรถ, ค่าธรรมเนียมอื่น)
                            </span>
                            <button type="button" onClick={addExtraExpense} className="px-3 py-1 bg-amber-700/80 hover:bg-amber-600 rounded text-xs font-bold flex items-center gap-1">
                                <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
                            </button>
                        </div>
                        {extraExpenses.map((ex, idx) => (
                            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-[#0B1528] p-2 rounded-lg text-xs">
                                <select value={ex.type} onChange={e => setExtraExpenses(p => p.map((x, i) => i === idx ? { ...x, type: e.target.value } : x))} className="md:col-span-2 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white">
                                    <option value="TOLL">ค่าทางด่วน</option>
                                    <option value="PARKING">ค่าจอดรถ</option>
                                    <option value="OTHER">ค่าใช้จ่ายอื่น</option>
                                </select>
                                <input type="text" value={ex.label} onChange={e => setExtraExpenses(p => p.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} placeholder="ระบุรายละเอียด..." className="md:col-span-5 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                <input type="number" min={0} value={ex.amount} onChange={e => setExtraExpenses(p => p.map((x, i) => i === idx ? { ...x, amount: Math.max(0, Number(e.target.value)) } : x))} className="md:col-span-2 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-right font-mono text-amber-200" />
                                <label className="md:col-span-2 flex items-center gap-1.5 text-[11px] text-gray-300 cursor-pointer">
                                    <input type="checkbox" checked={ex.has_receipt} onChange={e => setExtraExpenses(p => p.map((x, i) => i === idx ? { ...x, has_receipt: e.target.checked } : x))} />
                                    มีใบเสร็จรับเงิน
                                </label>
                                <button type="button" onClick={() => setExtraExpenses(p => p.filter((_, i) => i !== idx))} className="md:col-span-1 text-red-400 hover:text-red-300 flex justify-center">
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ส่วนที่ 3: รายงานเส้นทางรถโดยสาร & ใบรับรองแทนใบเสร็จรับเงิน (บก.111) */}
                <section className="bg-[#002B49] border border-blue-500/40 rounded-xl p-5 space-y-3">
                    <div className="flex flex-wrap justify-between items-center gap-2 border-b border-gray-700 pb-2">
                        <h2 className="text-sm font-bold text-blue-300 flex items-center gap-2">
                            <Bus className="w-4 h-4" /> 3. รายงานเส้นทางรถโดยสาร / ใบรับรองแทนใบเสร็จรับเงิน (แบบ บก.111)
                        </h2>
                        <div className="flex gap-2">
                            {bk111Items.length > 0 && (
                                <button type="button" onClick={syncBk111ToFirstTraveler} className="px-3 py-1 bg-teal-700 hover:bg-teal-600 rounded text-xs font-bold">
                                    นำยอดรวม ({bk111Total.toLocaleString('th-TH')} ฿) ใส่ค่าพาหนะผู้เบิก
                                </button>
                            )}
                            <button type="button" onClick={addBk111Item} className="px-3 py-1 bg-blue-600 hover:bg-blue-500 rounded text-xs font-bold flex items-center gap-1">
                                <Plus className="w-3.5 h-3.5" /> เพิ่มช่วงเดินทาง (บก.111)
                            </button>
                        </div>
                    </div>

                    {bk111Items.length === 0 ? (
                        <p className="text-xs text-gray-400">หากเดินทางด้วยรถโดยสารประจำทาง / รถรับจ้าง / รถตู้ ที่ไม่มีใบเสร็จรับเงิน ให้กด &quot;เพิ่มช่วงเดินทาง (บก.111)&quot; เพื่อสร้างใบรับรองแทนใบเสร็จรับเงิน</p>
                    ) : (
                        <div className="space-y-2">
                            {bk111Items.map((it, idx) => (
                                <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-[#0B1528] p-2.5 rounded-lg text-xs">
                                    <input type="date" value={it.date} onChange={e => setBk111Items(p => p.map((x, i) => i === idx ? { ...x, date: e.target.value } : x))} className="md:col-span-2 bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2 py-1" />
                                    <input type="text" value={it.route_from} onChange={e => setBk111Items(p => p.map((x, i) => i === idx ? { ...x, route_from: e.target.value } : x))} placeholder="ต้นทาง (เช่น บขส.สุรินทร์)" className="md:col-span-3 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    <input type="text" value={it.route_to} onChange={e => setBk111Items(p => p.map((x, i) => i === idx ? { ...x, route_to: e.target.value } : x))} placeholder="ปลายทาง (เช่น หมอชิต)" className="md:col-span-3 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    <select value={it.vehicle_type} onChange={e => setBk111Items(p => p.map((x, i) => i === idx ? { ...x, vehicle_type: e.target.value } : x))} className="md:col-span-2 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white">
                                        <option value="รถโดยสารประจำทาง">รถโดยสารประจำทาง</option>
                                        <option value="รถตู้โดยสาร">รถตู้โดยสาร</option>
                                        <option value="รถรับจ้าง / แท็กซี่">รถรับจ้าง / แท็กซี่</option>
                                        <option value="รถจักรยานยนต์รับจ้าง">รถจักรยานยนต์รับจ้าง</option>
                                        <option value="รถไฟ">รถไฟ</option>
                                    </select>
                                    <input type="number" min={0} value={it.amount} onChange={e => setBk111Items(p => p.map((x, i) => i === idx ? { ...x, amount: Math.max(0, Number(e.target.value)) } : x))} placeholder="บาท" className="md:col-span-1 bg-[#002B49] border border-blue-500/60 rounded px-2 py-1.5 text-right font-mono text-blue-200" />
                                    <button type="button" onClick={() => setBk111Items(p => p.filter((_, i) => i !== idx))} className="md:col-span-1 text-red-400 hover:text-red-300 flex justify-center">
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                            <div className="text-right text-xs font-bold text-blue-300">
                                รวมยอด บก.111 ทั้งสิ้น: {bk111Total.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                            </div>
                        </div>
                    )}
                </section>

                {/* ส่วนที่ 4: สรุปยอดเบิก (รองรับขอเบิกต่ำกว่าสิทธิ์) & หักลบเงินยืม */}
                <section className="bg-[#002B49] border border-amber-500/60 rounded-xl p-5 space-y-4 shadow-xl">
                    <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2 border-b border-gray-700 pb-2">
                        <Wallet className="w-4 h-4" /> 4. สรุปยอดขอเบิกจ่าย &amp; เปรียบเทียบเงินยืม
                    </h2>

                    {/* สวิตช์ขอเบิกต่ำกว่าสิทธิ์ */}
                    <div className="bg-[#0B1528] border border-amber-500/40 rounded-lg p-4 space-y-3">
                        <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-amber-200">
                            <input
                                type="checkbox"
                                checked={form.is_partial_claim}
                                onChange={e => {
                                    const checked = e.target.checked
                                    setForm(p => ({
                                        ...p,
                                        is_partial_claim: checked,
                                        claimed_amount: checked && p.claimed_amount === 0 ? totals.eligibleGrand : p.claimed_amount
                                    }))
                                }}
                                className="w-4 h-4 accent-amber-500"
                            />
                            <span>ขอเบิกต่ำกว่าสิทธิ์ (กรณีโรงเรียนมีงบประมาณจำกัด — พิมพ์ข้อความ &quot;โดยขอเบิกเพียง ........ บาท&quot; ต่อท้ายในแบบ 8708 ส่วนที่ 1)</span>
                        </label>

                        {form.is_partial_claim && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs pt-2 border-t border-gray-700">
                                <div>
                                    <label className="text-amber-300 block mb-1">ยอดที่ขอเบิกจริง (บาท) *</label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={totals.eligibleGrand}
                                        value={form.claimed_amount}
                                        onChange={e => setForm(p => ({ ...p, claimed_amount: Math.max(0, Number(e.target.value)) }))}
                                        className="w-full bg-[#002B49] border border-amber-400 rounded px-3 py-2 text-right font-mono font-bold text-amber-300 text-sm"
                                    />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">หมายเหตุ / เหตุผล (บันทึกอ้างอิงภายใน)</label>
                                    <input
                                        type="text"
                                        value={form.partial_claim_reason}
                                        onChange={e => setForm(p => ({ ...p, partial_claim_reason: e.target.value }))}
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-3 py-2 text-white"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* กล่องสรุปตัวเลข */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                        <div className="bg-[#0B1528] p-4 rounded-lg border border-gray-700">
                            <div className="text-gray-400">ยอดรวมตามสิทธิ์ทั้งหมด</div>
                            <div className="text-xl font-bold font-mono text-white mt-1">
                                {totals.eligibleGrand.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                            </div>
                            {form.is_partial_claim && (
                                <div className="text-amber-300 font-bold mt-1">
                                    ขอเบิกเพียง: {totals.claimed.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                </div>
                            )}
                        </div>

                        <div className="bg-[#0B1528] p-4 rounded-lg border border-gray-700">
                            <div className="text-gray-400">หัก เงินยืมตามสัญญา {loan ? `(${loan.loan_no})` : '(ไม่ได้ยืมเงิน)'}</div>
                            <div className="text-xl font-bold font-mono text-amber-300 mt-1">
                                {totals.loanAmt.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                            </div>
                        </div>

                        <div className={`p-4 rounded-lg border ${totals.diff > 0 ? 'bg-blue-950/60 border-blue-400' : totals.diff < 0 ? 'bg-emerald-950/60 border-emerald-400' : 'bg-teal-950/60 border-teal-400'}`}>
                            <div className="text-gray-200 flex items-center gap-1.5">
                                {totals.diff === 0 ? <CheckCircle2 className="w-4 h-4 text-teal-400" /> : <AlertCircle className="w-4 h-4 text-amber-300" />}
                                {totals.diff > 0 ? 'สรุป: ขอเบิกเพิ่ม' : totals.diff < 0 ? 'สรุป: คืนเงินเหลือจ่าย' : 'สรุป: ส่งใช้ครบถ้วนพอดี'}
                            </div>
                            <div className="text-xl font-bold font-mono text-[#98FB98] mt-1">
                                {Math.abs(totals.diff).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    )
}