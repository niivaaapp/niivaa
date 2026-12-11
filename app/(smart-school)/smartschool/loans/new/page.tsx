'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Save, Wallet } from 'lucide-react'
import { getNewLoanSetup, createGeneralLoan } from '../actions'

const addDays = (dateStr: string, days: number) => {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return ''
    d.setDate(d.getDate() + days)
    return d.toISOString().split('T')[0]
}

export default function NewGeneralLoanPage() {
    const router = useRouter()
    const today = new Date().toISOString().split('T')[0]

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [master, setMaster] = useState<any>(null)

    const [form, setForm] = useState({
        activity_id: '',
        loan_no: '',
        loan_date: today,
        due_date: addDays(today, 30), // โครงการ/กิจกรรม ครบกำหนดส่งใช้ 30 วัน
        borrower_emp_code: '',
        borrower_name: '',
        borrower_position: '',
        fund_type: 'เงินอุดหนุนรายหัว',
        loan_amount: 0,
        purpose: ''
    })

    useEffect(() => {
        const load = async () => {
            const res = await getNewLoanSetup()
            if (res.success && res.data) {
                setMaster(res.data)
                setForm(p => ({ ...p, loan_no: res.data.autoLoanInfo.loan_no }))
            }
            setIsLoading(false)
        }
        load()
    }, [])

    const fundTypeOptions = useMemo(() => {
        const set = new Set<string>(['เงินอุดหนุนรายหัว', 'เงินรายได้สถานศึกษา', 'เงินกิจกรรมพัฒนาผู้เรียน'])
        ;(master?.activities || []).forEach((a: any) => {
            if (a.fund_type && !a.fund_type.includes('เงินปัจจัยพื้นฐาน')) set.add(a.fund_type.trim())
        })
        return Array.from(set)
    }, [master?.activities])

    const selectedActivity = useMemo(
        () => (master?.activities || []).find((a: any) => a.id === form.activity_id) || null,
        [master?.activities, form.activity_id]
    )

    const handleActivityChange = (actId: string) => {
        const act = (master?.activities || []).find((a: any) => a.id === actId)
        setForm(p => ({
            ...p,
            activity_id: actId,
            fund_type: act?.fund_type || p.fund_type,
            purpose: act ? `ดำเนินงานตามกิจกรรม ${act.activity_name}` : p.purpose
        }))
    }

    const handleBorrowerChange = (empCode: string) => {
        const emp = (master?.employees || []).find((e: any) => e.emp_code === empCode)
        setForm(p => ({
            ...p,
            borrower_emp_code: empCode,
            borrower_name: emp ? `${emp.prefix || ''}${emp.first_name} ${emp.last_name}`.trim() : '',
            borrower_position: emp ? (emp.position_title || emp.academic_standing || 'ครู') : ''
        }))
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!master?.school?.id) return
        if (!form.borrower_name || form.loan_amount <= 0 || !form.purpose.trim()) {
            alert('กรุณากรอกผู้ยืมเงิน วัตถุประสงค์ และจำนวนเงินให้ครบถ้วน')
            return
        }
        setIsSaving(true)
        try {
            const res = await createGeneralLoan({
                schoolId: master.school.id,
                activity_id: form.activity_id || null,
                loan_no: form.loan_no,
                fiscal_year: master.autoLoanInfo.fiscal_year,
                running_no: master.autoLoanInfo.running_no,
                loan_date: form.loan_date,
                due_date: form.due_date,
                borrower_emp_code: form.borrower_emp_code,
                borrower_name: form.borrower_name,
                borrower_position: form.borrower_position,
                fund_type: form.fund_type,
                loan_amount: form.loan_amount,
                purpose: form.purpose
            })
            if (res.success) {
                router.push('/smartschool/loans')
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-amber-300 flex items-center justify-center font-bold">กำลังโหลดข้อมูล...</div>

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-5">
                <div className="bg-[#002B49] border border-amber-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/loans" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับทะเบียนคุมเงินยืม
                        </Link>
                        <h1 className="text-lg font-bold text-amber-300 flex items-center gap-2">
                            <Wallet className="w-5 h-5" /> สร้างสัญญาการยืมเงินทั่วไป (โครงการ / กิจกรรม — 30 วัน)
                        </h1>
                    </div>
                    <button type="submit" disabled={isSaving} className="px-5 py-2.5 bg-amber-600 hover:bg-amber-500 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow">
                        <Save className="w-4 h-4" /> บันทึกสัญญาการยืมเงิน
                    </button>
                </div>

                <section className="bg-[#002B49] border border-teal-500/40 rounded-xl p-5 space-y-4 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label className="text-amber-300 block mb-1">เลขที่สัญญาการยืมเงิน</label>
                            <input type="text" value={form.loan_no} onChange={e => setForm(p => ({ ...p, loan_no: e.target.value }))} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-3 py-2 text-amber-300 font-bold" required />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่ยื่นสัญญา</label>
                            <input
                                type="date"
                                value={form.loan_date}
                                onChange={e => setForm(p => ({ ...p, loan_date: e.target.value, due_date: addDays(e.target.value, 30) }))}
                                className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-3 py-1.5"
                                required
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ครบกำหนดส่งใช้ (30 วัน)</label>
                            <input type="date" value={form.due_date} onChange={e => setForm(p => ({ ...p, due_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-3 py-1.5" required />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label className="text-teal-300 block mb-1">เชื่อมโยงกิจกรรมในแผนปฏิบัติการ</label>
                            <select value={form.activity_id} onChange={e => handleActivityChange(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-3 py-2 text-white">
                                <option value="">-- เลือกกิจกรรม (เพื่อคุมและตัดงบประมาณ) --</option>
                                {(master?.activities || []).map((a: any) => (
                                    <option key={a.id} value={a.id}>[{a.activity_code}] {a.activity_name}</option>
                                ))}
                            </select>
                            {selectedActivity && (
                                <div className="mt-1 text-[11px] text-emerald-300">
                                    งบกิจกรรม: {Number(selectedActivity.budget || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿ | ใช้แล้ว: {Number(selectedActivity.used_budget || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                                </div>
                            )}
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">แหล่งเงินที่ขอยืม</label>
                            <select value={form.fund_type} onChange={e => setForm(p => ({ ...p, fund_type: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white">
                                {fundTypeOptions.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label className="text-gray-300 block mb-1">ผู้ยืมเงิน *</label>
                            <select value={form.borrower_emp_code} onChange={e => handleBorrowerChange(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white" required>
                                <option value="">-- เลือกผู้ยืมเงิน --</option>
                                {(master?.employees || []).map((e: any) => (
                                    <option key={e.emp_code} value={e.emp_code}>
                                        {`${e.prefix || ''}${e.first_name} ${e.last_name}`.trim()}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ตำแหน่ง</label>
                            <input type="text" value={form.borrower_position} onChange={e => setForm(p => ({ ...p, borrower_position: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white" />
                        </div>
                        <div>
                            <label className="text-amber-300 block mb-1">จำนวนเงินที่ขอยืม (บาท) *</label>
                            <input type="number" min={0} step="0.01" value={form.loan_amount || ''} onChange={e => setForm(p => ({ ...p, loan_amount: Math.max(0, Number(e.target.value)) }))} className="w-full bg-[#0B1528] border border-amber-400 rounded px-3 py-2 text-right font-mono font-bold text-amber-300 text-sm" required />
                        </div>
                    </div>

                    <div>
                        <label className="text-gray-300 block mb-1">วัตถุประสงค์การยืมเงิน *</label>
                        <textarea rows={3} value={form.purpose} onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))} placeholder="ระบุรายละเอียดค่าใช้จ่ายโครงการ/กิจกรรมที่ขอยืม..." className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white" required />
                    </div>
                </section>
            </form>
        </div>
    )
}