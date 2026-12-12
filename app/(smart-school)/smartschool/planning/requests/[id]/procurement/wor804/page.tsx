'use client'

import { useState, useEffect, useMemo } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { createBrowserClient } from '@supabase/ssr'
import {
    ArrowLeft, Save, Printer, Plus, Trash2, CheckCircle2, AlertCircle,
    FileText, Wallet, ClipboardCheck
} from 'lucide-react'
import ProcurementGuideDrawer from '@/components/smartschool/ProcurementGuideDrawer'

interface SpecItem {
    name: string
    spec: string
    qty: number
    unit: string
    unit_price: number
}

// แปลงตัวเลขเป็นคำอ่านบาทไทย
function numberToThaiText(num: number): string {
    if (!num || num === 0) return 'ศูนย์บาทถ้วน'
    const digits = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const positions = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    const fixed = num.toFixed(2)
    const [intPart, decPart] = fixed.split('.')

    const convertGroup = (str: string) => {
        let res = ''
        const len = str.length
        for (let i = 0; i < len; i++) {
            const d = Number(str[i])
            const pos = len - i - 1
            if (d === 0) continue
            if (pos === 1 && d === 1) res += 'สิบ'
            else if (pos === 1 && d === 2) res += 'ยี่สิบ'
            else if (pos === 0 && d === 1 && len > 1) res += 'เอ็ด'
            else res += digits[d] + positions[pos]
        }
        return res
    }

    let bahtText = ''
    if (intPart.length > 6) {
        const millions = intPart.slice(0, -6)
        const rest = intPart.slice(-6)
        bahtText = convertGroup(millions) + 'ล้าน' + convertGroup(rest) + 'บาท'
    } else {
        bahtText = convertGroup(intPart) + 'บาท'
    }

    if (decPart === '00') return bahtText + 'ถ้วน'
    return bahtText + convertGroup(decPart) + 'สตางค์'
}

// แปลง YYYY-MM-DD เป็นวันที่ไทย เช่น 12 ธันวาคม 2569
function formatThaiDate(dateStr?: string | null): string {
    if (!dateStr) return '........................................'
    const months = [
        'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
        'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
    ]
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear() + 543}`
}

// บวกจำนวนวัน (ใช้คำนวณ 15 วันส่งใช้เงินยืมตาม ว 257)
function addCalendarDays(dateStr: string, days: number): string {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return ''
    d.setDate(d.getDate() + days)
    return d.toISOString().split('T')[0]
}

// บวกวันทำการ (ข้ามเสาร์-อาทิตย์ สำหรับ 5 วันทำการสรุปผลตาม ว 804)
function addBusinessDays(dateStr: string, days: number): string {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return ''
    let added = 0
    while (added < days) {
        d.setDate(d.getDate() + 1)
        const day = d.getDay()
        if (day !== 0 && day !== 6) added++
    }
    return d.toISOString().split('T')[0]
}

export default function Wor804DocumentPage() {
    const params = useParams()
    const requestId = String(params?.id || '')

    const supabase = useMemo(
        () =>
            createBrowserClient(
                process.env.NEXT_PUBLIC_SUPABASE_URL!,
                process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
            ),
        []
    )

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
    const [activeDocTab, setActiveDocTab] = useState<'ALL' | 'REQUEST' | 'BORROW' | 'SUMMARY'>('ALL')

    // ข้อมูลโรงเรียนและบุคลากร
    const [school, setSchool] = useState<any>(null)
    const [employees, setEmployees] = useState<any[]>([])
    const [activityInfo, setActivityInfo] = useState<any>(null)

    // ฟอร์มข้อมูล ว 804 + ว 257
    const todayIso = new Date().toISOString().split('T')[0]
    const [form, setForm] = useState({
        doc_no: '',
        doc_date: todayIso,
        subject: 'รายงานขอซื้อตามแนวทางปฏิบัติสำหรับการจัดซื้อวงเงินไม่เกิน 50,000 บาท (ว 804)',
        reason_detail: '',
        buyer_emp_code: '',
        buyer_name: '',
        buyer_position: '',
        payment_method: 'BORROW' as 'BORROW' | 'ADVANCE',
        borrow_contract_no: '',
        borrow_date: todayIso,
        borrow_due_date: addCalendarDays(todayIso, 15),
        borrow_fund_source: 'เงินอุดหนุนรายหัว / เงินรายได้สถานศึกษา',
        guarantor_name: '',
        guarantor_position: '',
        vendor_name: '',
        vendor_tax_id: '',
        vendor_address: '',
        receipt_type: 'RECEIPT' as 'RECEIPT' | 'TAX_INVOICE',
        receipt_no: '',
        purchase_date: todayIso,
        summary_doc_no: '',
        summary_doc_date: addBusinessDays(todayIso, 3)
    })

    const [items, setItems] = useState<SpecItem[]>([
        { name: '', spec: '', qty: 1, unit: 'ชุด', unit_price: 0 }
    ])

    useEffect(() => {
        async function loadAll() {
            if (!requestId) return
            setIsLoading(true)

            const [{ data: reqRow }, { data: empRows }, { data: existing804 }] = await Promise.all([
                supabase.schema('core').from('activity_requests').select('*').eq('id', requestId).maybeSingle(),
                supabase.schema('core').from('employees').select('emp_code, prefix, first_name, last_name, position_title').order('emp_code'),
                supabase.schema('core').from('procurement_wor804').select('*').eq('request_id', requestId).maybeSingle()
            ])

            setEmployees(empRows || [])

            if (reqRow?.school_id) {
                const { data: settings } = await supabase
                    .schema('core')
                    .from('school_settings')
                    .select('*')
                    .eq('school_id', reqRow.school_id)
                    .maybeSingle()
                setSchool(settings || null)

                if (reqRow.activity_id) {
                    const { data: act } = await supabase
                        .schema('core')
                        .from('activities')
                        .select('*')
                        .eq('id', reqRow.activity_id)
                        .maybeSingle()
                    setActivityInfo(act || null)
                }
            }

            if (existing804) {
                setForm(prev => ({
                    ...prev,
                    doc_no: existing804.doc_no || '',
                    doc_date: existing804.doc_date || prev.doc_date,
                    subject: existing804.subject || prev.subject,
                    reason_detail: existing804.reason_detail || '',
                    buyer_emp_code: existing804.buyer_emp_code || '',
                    buyer_name: existing804.buyer_name || '',
                    buyer_position: existing804.buyer_position || '',
                    payment_method: (existing804.payment_method as 'BORROW' | 'ADVANCE') || 'BORROW',
                    borrow_contract_no: existing804.borrow_contract_no || '',
                    borrow_date: existing804.borrow_date || prev.borrow_date,
                    borrow_due_date: existing804.borrow_due_date || prev.borrow_due_date,
                    borrow_fund_source: existing804.borrow_fund_source || prev.borrow_fund_source,
                    guarantor_name: existing804.guarantor_name || '',
                    guarantor_position: existing804.guarantor_position || '',
                    vendor_name: existing804.vendor_name || '',
                    vendor_tax_id: existing804.vendor_tax_id || '',
                    vendor_address: existing804.vendor_address || '',
                    receipt_type: (existing804.receipt_type as 'RECEIPT' | 'TAX_INVOICE') || 'RECEIPT',
                    receipt_no: existing804.receipt_no || '',
                    purchase_date: existing804.purchase_date || prev.purchase_date,
                    summary_doc_no: existing804.summary_doc_no || '',
                    summary_doc_date: existing804.summary_doc_date || prev.summary_doc_date
                }))
                if (Array.isArray(existing804.items_json) && existing804.items_json.length > 0) {
                    setItems(existing804.items_json)
                }
            } else if (reqRow) {
                // ดึงรายการวัสดุตั้งต้นจากคำขอ (ถ้ามี)
                const rawMaterials = Array.isArray(reqRow.materials) ? reqRow.materials : []
                if (rawMaterials.length > 0) {
                    setItems(
                        rawMaterials.map((m: any) => ({
                            name: m.name || m.item_name || '',
                            spec: m.spec || m.description || '',
                            qty: Number(m.qty || m.quantity) || 1,
                            unit: m.unit || 'รายการ',
                            unit_price: Number(m.unit_price || m.price) || 0
                        }))
                    )
                }
                setForm(prev => ({
                    ...prev,
                    doc_no: school?.official_doc_prefix || '',
                    buyer_emp_code: reqRow.buyer_emp_code || '',
                    buyer_name: reqRow.buyer_name || '',
                    buyer_position: reqRow.buyer_position || '',
                    payment_method: reqRow.payment_method === 'ADVANCE' ? 'ADVANCE' : 'BORROW'
                }))
            }

            setIsLoading(false)
        }
        loadAll()
    }, [requestId, supabase])

    const totalAmount = useMemo(
        () => items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unit_price) || 0), 0),
        [items]
    )

    const isExceed50k = totalAmount > 50000

    const handleSelectBuyer = (empCode: string) => {
        const found = employees.find(e => e.emp_code === empCode)
        if (!found) {
            setForm(p => ({ ...p, buyer_emp_code: '', buyer_name: '', buyer_position: '' }))
            return
        }
        setForm(p => ({
            ...p,
            buyer_emp_code: empCode,
            buyer_name: `${found.prefix || ''}${found.first_name || ''} ${found.last_name || ''}`.trim(),
            buyer_position: found.position_title || 'ครู'
        }))
    }

    const handleSave = async () => {
        if (isExceed50k) {
            setSaveMsg({ type: 'error', text: 'วงเงินรวมเกิน 50,000 บาท ไม่สามารถใช้แนวทาง ว 804 ได้' })
            return
        }
        setIsSaving(true)
        setSaveMsg(null)
        try {
            const { data: reqRow } = await supabase
                .schema('core')
                .from('activity_requests')
                .select('school_id')
                .eq('id', requestId)
                .single()

            if (!reqRow?.school_id) throw new Error('ไม่พบข้อมูลสถานศึกษาของคำขอนี้')

            const payload = {
                school_id: reqRow.school_id,
                request_id: requestId,
                doc_no: form.doc_no || null,
                doc_date: form.doc_date || null,
                subject: form.subject,
                reason_detail: form.reason_detail || null,
                buyer_emp_code: form.buyer_emp_code || null,
                buyer_name: form.buyer_name || null,
                buyer_position: form.buyer_position || null,
                items_json: items,
                total_amount: totalAmount,
                payment_method: form.payment_method,
                borrow_contract_no: form.borrow_contract_no || null,
                borrow_date: form.borrow_date || null,
                borrow_due_date: form.borrow_due_date || null,
                borrow_fund_source: form.borrow_fund_source || null,
                guarantor_name: form.guarantor_name || null,
                guarantor_position: form.guarantor_position || null,
                vendor_name: form.vendor_name || null,
                vendor_tax_id: form.vendor_tax_id || null,
                vendor_address: form.vendor_address || null,
                receipt_type: form.receipt_type,
                receipt_no: form.receipt_no || null,
                purchase_date: form.purchase_date || null,
                summary_doc_no: form.summary_doc_no || null,
                summary_doc_date: form.summary_doc_date || null,
                updated_at: new Date().toISOString()
            }

            const { error } = await supabase
                .schema('core')
                .from('procurement_wor804')
                .upsert(payload, { onConflict: 'request_id' })

            if (error) throw error

            // อัปเดตข้อมูลผู้รับผิดชอบและการจ่ายเงินกลับไปที่ activity_requests ด้วย
            await supabase
                .schema('core')
                .from('activity_requests')
                .update({
                    procurement_method: 'WOR804',
                    payment_method: form.payment_method,
                    buyer_emp_code: form.buyer_emp_code || null,
                    buyer_name: form.buyer_name || null,
                    buyer_position: form.buyer_position || null
                })
                .eq('id', requestId)

            setSaveMsg({ type: 'success', text: 'บันทึกข้อมูลรายงานขอซื้อ ว 804 และสัญญายืมเงินเรียบร้อยแล้ว' })
        } catch (err: any) {
            setSaveMsg({ type: 'error', text: err.message || 'บันทึกไม่สำเร็จ' })
        } finally {
            setIsSaving(false)
        }
    }

    const schoolName = school?.school_name || 'สถานศึกษา'
    const serviceArea = school?.educational_service_area || ''
    const directorName = school?.director_name || '........................................'
    const activityTitle = activityInfo?.activity_name || 'ดำเนินกิจกรรมตามแผนปฏิบัติการประจำปี'
    const max5BusinessDue = addBusinessDays(form.purchase_date, 5)

    if (isLoading) {
        return <div className="p-8 text-white">กำลังโหลดข้อมูลจัดซื้อตาม ว 804...</div>
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 font-sans print:bg-white print:p-0">
            {/* Top Bar (ซ่อนตอนพิมพ์) */}
            <div className="max-w-7xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-teal-500/30 pb-4 print:hidden">
                <div className="flex items-center gap-3">
                    <Link
                        href="/smartschool/procurement/wor804"
                        className="p-2.5 rounded-xl bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-teal-200"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </Link>
                    <div>
                        <h1 className="text-lg md:text-xl font-bold text-[#98FB98]">
                            จัดซื้อไม่เกิน 50,000 บาท (ว 804) & สัญญายืมเงิน (ว 257)
                        </h1>
                        <p className="text-xs text-gray-300">
                            กิจกรรม: {activityInfo?.activity_code ? `[${activityInfo.activity_code}] ` : ''}{activityTitle}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <ProcurementGuideDrawer triggerLabel="คู่มือ ว 804 & ว 257" defaultOpenSection="wor804-steps" />
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving || isExceed50k}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 disabled:opacity-50 text-xs font-bold text-white shadow"
                    >
                        <Save className="w-4 h-4" />
                        {isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                    </button>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white shadow"
                    >
                        <Printer className="w-4 h-4" /> พิมพ์เอกสาร / PDF
                    </button>
                </div>
            </div>

            {saveMsg && (
                <div
                    className={`max-w-7xl mx-auto mb-4 p-3 rounded-xl border text-xs flex items-center gap-2 print:hidden ${
                        saveMsg.type === 'success'
                            ? 'bg-emerald-950/70 border-emerald-400/50 text-[#98FB98]'
                            : 'bg-red-950/70 border-red-500/50 text-red-200'
                    }`}
                >
                    {saveMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                    <span>{saveMsg.text}</span>
                </div>
            )}

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start print:block">
                {/* ================= ฝั่งซ้าย: ตั้งค่าข้อมูล 3 ส่วน (ซ่อนตอนพิมพ์) ================= */}
                <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto lg:pr-1.5 pb-6 print:hidden text-xs">
                    {/* ส่วนที่ 1: รายงานขอซื้อตาม ว 804 */}
                    <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                        <div className="font-bold text-sm text-[#98FB98] flex items-center gap-2">
                            <FileText className="w-4 h-4" /> 1. ข้อมูลรายงานขอซื้อตาม ว 804
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-gray-300 mb-1">เลขที่บันทึกข้อความ</label>
                                <input
                                    type="text"
                                    value={form.doc_no}
                                    onChange={e => setForm({ ...form, doc_no: e.target.value })}
                                    placeholder={school?.official_doc_prefix || 'เช่น ศธ 04296.01/'}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-gray-300 mb-1">วันที่รายงานขอซื้อ</label>
                                <input
                                    type="date"
                                    value={form.doc_date}
                                    onChange={e => setForm({ ...form, doc_date: e.target.value })}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-gray-300 mb-1">
                                ผู้รับผิดชอบดำเนินการจัดซื้อและตรวจรับ (เจ้าหน้าที่พัสดุ / เจ้าของกิจกรรม)
                            </label>
                            <select
                                value={form.buyer_emp_code}
                                onChange={e => handleSelectBuyer(e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            >
                                <option value="">-- เลือกบุคลากรผู้รับผิดชอบ --</option>
                                {employees.map(emp => (
                                    <option key={emp.emp_code} value={emp.emp_code}>
                                        {emp.prefix}{emp.first_name} {emp.last_name} ({emp.position_title || 'ครู'})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-gray-300 mb-1">เหตุผลและความจำเป็นในการจัดซื้อ</label>
                            <input
                                type="text"
                                value={form.reason_detail}
                                onChange={e => setForm({ ...form, reason_detail: e.target.value })}
                                placeholder={`เช่น เพื่อใช้ในการดำเนิน${activityTitle}`}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            />
                        </div>

                        {/* รายการพัสดุและสเปก */}
                        <div className="space-y-2 pt-2 border-t border-teal-500/20">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-teal-200">รายการพัสดุและรายละเอียดคุณลักษณะเฉพาะ</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setItems([...items, { name: '', spec: '', qty: 1, unit: 'ชุด', unit_price: 0 }])
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-800 hover:bg-teal-700 text-[#98FB98] font-bold"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
                                </button>
                            </div>

                            {items.map((it, idx) => (
                                <div key={idx} className="p-2.5 rounded-lg bg-[#0B1528] border border-gray-700 space-y-2">
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={it.name}
                                            onChange={e => {
                                                const copy = [...items]
                                                copy[idx].name = e.target.value
                                                setItems(copy)
                                            }}
                                            placeholder={`ชื่อพัสดุรายการที่ ${idx + 1}`}
                                            className="flex-1 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                        />
                                        {items.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => setItems(items.filter((_, i) => i !== idx))}
                                                className="text-red-400 hover:text-red-300 p-1"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                    <input
                                        type="text"
                                        value={it.spec}
                                        onChange={e => {
                                            const copy = [...items]
                                            copy[idx].spec = e.target.value
                                            setItems(copy)
                                        }}
                                        placeholder="รายละเอียดคุณลักษณะเฉพาะ (สเปก) เช่น ขนาด, ความจุ, มาตรฐาน..."
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-gray-200"
                                    />
                                    <div className="grid grid-cols-3 gap-2">
                                        <input
                                            type="number"
                                            value={it.qty}
                                            onChange={e => {
                                                const copy = [...items]
                                                copy[idx].qty = Number(e.target.value)
                                                setItems(copy)
                                            }}
                                            placeholder="จำนวน"
                                            className="bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                        />
                                        <input
                                            type="text"
                                            value={it.unit}
                                            onChange={e => {
                                                const copy = [...items]
                                                copy[idx].unit = e.target.value
                                                setItems(copy)
                                            }}
                                            placeholder="หน่วยนับ"
                                            className="bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                        />
                                        <input
                                            type="number"
                                            value={it.unit_price}
                                            onChange={e => {
                                                const copy = [...items]
                                                copy[idx].unit_price = Number(e.target.value)
                                                setItems(copy)
                                            }}
                                            placeholder="ราคา/หน่วย"
                                            className="bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                        />
                                    </div>
                                </div>
                            ))}

                            <div className="flex justify-between items-center pt-1 font-bold">
                                <span className="text-gray-300">วงเงินงบประมาณ / ราคากลาง (ว 804):</span>
                                <span className={isExceed50k ? 'text-red-400' : 'text-[#98FB98]'}>
                                    {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </span>
                            </div>
                            {isExceed50k && (
                                <div className="text-[11px] text-red-300 bg-red-950/60 border border-red-500/40 rounded p-2">
                                    วงเงินเกิน 50,000 บาท ผิดเงื่อนไข ว 804 กรุณาปรับลดวงเงินหรือใช้ระบบจัดซื้อปกติ
                                </div>
                            )}
                        </div>
                    </div>

                    {/* ส่วนที่ 2: การยืมเงิน (ว 257) หรือ สำรองเงินสด */}
                    <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                        <div className="font-bold text-sm text-[#98FB98] flex items-center gap-2">
                            <Wallet className="w-4 h-4" /> 2. การจ่ายเงิน / สัญญายืมเงิน (ตาม ว 257)
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setForm({ ...form, payment_method: 'BORROW' })}
                                className={`p-2.5 rounded-lg border font-bold text-center transition ${
                                    form.payment_method === 'BORROW'
                                        ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                        : 'bg-[#0B1528] border-gray-700 text-gray-300'
                                }`}
                            >
                                ยืมเงินทดรองราชการ (ว 257)
                            </button>
                            <button
                                type="button"
                                onClick={() => setForm({ ...form, payment_method: 'ADVANCE' })}
                                className={`p-2.5 rounded-lg border font-bold text-center transition ${
                                    form.payment_method === 'ADVANCE'
                                        ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                        : 'bg-[#0B1528] border-gray-700 text-gray-300'
                                }`}
                            >
                                ใช้เงินสดสำรองจ่ายไปก่อน
                            </button>
                        </div>

                        {form.payment_method === 'BORROW' && (
                            <div className="space-y-2.5 pt-2 border-t border-teal-500/20">
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block text-gray-300 mb-1">เลขที่สัญญายืมเงิน</label>
                                        <input
                                            type="text"
                                            value={form.borrow_contract_no}
                                            onChange={e => setForm({ ...form, borrow_contract_no: e.target.value })}
                                            placeholder="เช่น ยม.01/2569"
                                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-gray-300 mb-1">วันที่รับเงินยืม</label>
                                        <input
                                            type="date"
                                            value={form.borrow_date}
                                            onChange={e =>
                                                setForm({
                                                    ...form,
                                                    borrow_date: e.target.value,
                                                    borrow_due_date: addCalendarDays(e.target.value, 15)
                                                })
                                            }
                                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="block text-amber-200 mb-1">ครบกำหนดส่งใช้คืน (15 วัน)</label>
                                        <input
                                            type="date"
                                            value={form.borrow_due_date}
                                            onChange={e => setForm({ ...form, borrow_due_date: e.target.value })}
                                            className="w-full bg-[#0B1528] border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-amber-200"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-gray-300 mb-1">แหล่งเงินที่ยืม</label>
                                        <input
                                            type="text"
                                            value={form.borrow_fund_source}
                                            onChange={e => setForm({ ...form, borrow_fund_source: e.target.value })}
                                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ส่วนที่ 3: รายงานสรุปผลการจัดซื้อ (ภายใน 5 วันทำการ) */}
                    <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                        <div className="font-bold text-sm text-[#98FB98] flex items-center gap-2">
                            <ClipboardCheck className="w-4 h-4" /> 3. รายงานสรุปผลการจัดซื้อ (ภายใน 5 วันทำการ)
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-gray-300 mb-1">วันที่ดำเนินการซื้อ/ตรวจรับ</label>
                                <input
                                    type="date"
                                    value={form.purchase_date}
                                    onChange={e =>
                                        setForm({
                                            ...form,
                                            purchase_date: e.target.value,
                                            summary_doc_date: addBusinessDays(e.target.value, 1)
                                        })
                                    }
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-gray-300 mb-1">วันที่รายงานสรุปผล</label>
                                <input
                                    type="date"
                                    value={form.summary_doc_date}
                                    onChange={e => setForm({ ...form, summary_doc_date: e.target.value })}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                        </div>

                        {max5BusinessDue && (
                            <div className="text-[11px] text-teal-200 bg-[#0B1528] border border-teal-500/30 rounded px-2.5 py-1.5">
                                กำหนดรายงานสรุปผลภายใน 5 วันทำการ: ไม่เกินวันที่{' '}
                                <strong className="text-[#98FB98]">{formatThaiDate(max5BusinessDue)}</strong>
                            </div>
                        )}

                        <div>
                            <label className="block text-gray-300 mb-1">ชื่อผู้ประกอบการ / ร้านค้าที่จัดซื้อ</label>
                            <input
                                type="text"
                                value={form.vendor_name}
                                onChange={e => setForm({ ...form, vendor_name: e.target.value })}
                                placeholder="ระบุชื่อร้านค้าหรือบริษัทผู้ขายที่มีอาชีพขายโดยตรง"
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block text-gray-300 mb-1">หลักฐานการชำระเงิน (ว 804)</label>
                                <select
                                    value={form.receipt_type}
                                    onChange={e =>
                                        setForm({ ...form, receipt_type: e.target.value as 'RECEIPT' | 'TAX_INVOICE' })
                                    }
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                >
                                    <option value="RECEIPT">ใบรับ / ใบเสร็จรับเงิน (ร้านไม่จด VAT)</option>
                                    <option value="TAX_INVOICE">ใบกำกับภาษีแบบเต็มรูป (ร้านจด VAT)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-gray-300 mb-1">เลขที่ใบเสร็จ / ใบกำกับภาษี</label>
                                <input
                                    type="text"
                                    value={form.receipt_no}
                                    onChange={e => setForm({ ...form, receipt_no: e.target.value })}
                                    placeholder="เช่น เล่มที่ 01 เลขที่ 0045"
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* ================= ฝั่งขวา: พรีวิวเอกสาร A4 ราชการมาตรฐาน (ไม่มีเส้นกรอบ) ================= */}
                <div className="lg:col-span-7 space-y-5 print:w-full">
                    {/* แถบเลือกดูรายฉบับ (ซ่อนตอนพิมพ์) */}
                    <div className="flex flex-wrap gap-2 bg-[#002B49] border border-teal-500/40 rounded-xl p-2 text-xs print:hidden">
                        {[
                            { id: 'ALL', label: 'แสดงครบทุกฉบับ' },
                            { id: 'REQUEST', label: '1. รายงานขอซื้อ (ว 804)' },
                            ...(form.payment_method === 'BORROW'
                                ? [{ id: 'BORROW', label: '2. สัญญายืมเงิน (ว 257)' }]
                                : []),
                            { id: 'SUMMARY', label: '3. รายงานสรุปผล (ภายใน 5 วันทำการ)' }
                        ].map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveDocTab(tab.id as any)}
                                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                                    activeDocTab === tab.id
                                        ? 'bg-[#008080] text-white'
                                        : 'text-teal-200 hover:bg-[#0B1528]'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* ---------------------------------------------------------------------- */}
                    {/* เอกสารฉบับที่ 1: บันทึกข้อความ รายงานขอซื้อ ตาม ว 804 (ไม่มีเส้นกรอบ) */}
                    {/* ---------------------------------------------------------------------- */}
                    {(activeDocTab === 'ALL' || activeDocTab === 'REQUEST') && (
                        <article
                            className="bg-white text-black shadow-xl mx-auto p-[2cm] w-full max-w-[210mm] min-h-[297mm] print:shadow-none print:break-after-page"
                            style={{ fontFamily: "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif", fontSize: '16pt', lineHeight: 1.35 }}
                        >
                            {/* หัวบันทึกข้อความราชการมาตรฐาน (ไม่มีกรอบ) */}
                            <div className="relative flex items-end justify-center mb-2">
                                <img src="/krut.png" alt="ครุฑ" className="w-[1.5cm] h-[1.5cm] object-contain absolute left-0 top-0" />
                                <h2 className="text-[22pt] font-bold pt-4">บันทึกข้อความ</h2>
                            </div>

                            <div className="space-y-1 mb-3">
                                <div>
                                    <span className="font-bold">ส่วนราชการ</span>{' '}
                                    <span>{schoolName} {serviceArea}</span>
                                </div>
                                <div className="grid grid-cols-2">
                                    <div>
                                        <span className="font-bold">ที่</span>{' '}
                                        <span>{form.doc_no || '........................................'}</span>
                                    </div>
                                    <div>
                                        <span className="font-bold">วันที่</span>{' '}
                                        <span>{formatThaiDate(form.doc_date)}</span>
                                    </div>
                                </div>
                                <div>
                                    <span className="font-bold">เรื่อง</span>{' '}
                                    <span>{form.subject}</span>
                                </div>
                            </div>

                            <hr className="border-black mb-3" />

                            <div className="mb-3">
                                <span className="font-bold">เรียน</span>{' '}
                                <span>ผู้อำนวยการ{schoolName}</span>
                            </div>

                            <p className="indent-[2.5cm] text-justify mb-2">
                                ด้วย {schoolName} มีความประสงค์จะดำเนินการจัดซื้อพัสดุจำนวน {items.length} รายการ
                                เป็นเงินทั้งสิ้น {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                ({numberToThaiText(totalAmount)}) เพื่อใช้{form.reason_detail || `ในการดำเนิน${activityTitle}`}
                                ซึ่งเป็นการจัดซื้อครั้งหนึ่งที่มีวงเงินไม่เกิน ๕๐,๐๐๐ บาท ตามหนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ
                                ด่วนที่สุด ที่ กค (กวจ) ๐๔๐๕.๒/ว ๘๐๔ ลงวันที่ ๑๒ พฤศจิกายน ๒๕๖๘ เรื่อง แนวทางปฏิบัติสำหรับการจัดซื้อวงเงินไม่เกิน ๕๐,๐๐๐ บาท นั้น
                            </p>

                            <p className="indent-[2.5cm] text-justify mb-2">
                                จึงขอรายงานขอซื้อเสนอหัวหน้าหน่วยงานของรัฐเพื่อขอความเห็นชอบ ดังรายละเอียดต่อไปนี้
                            </p>

                            <div className="pl-[1.5cm] space-y-1.5 mb-3">
                                <div>
                                    <span className="font-bold">๑. รายละเอียดคุณลักษณะเฉพาะของพัสดุ</span> ตามตารางรายละเอียดแนบท้ายนี้
                                </div>
                                <div>
                                    <span className="font-bold">๒. วงเงินงบประมาณหรือวงเงินที่ประมาณว่าจะซื้อ</span>{' '}
                                    จาก{form.borrow_fund_source} เป็นเงิน{' '}
                                    {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({numberToThaiText(totalAmount)})
                                </div>
                                <div>
                                    <span className="font-bold">๓. ราคากลางของพัสดุที่จะซื้อ</span>{' '}
                                    วงเงิน {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                    (โดยให้ถือว่าวงเงินตามข้อ ๒ เป็นราคากลาง ตามหนังสือ ว ๘๐๔ ข้อ ๒.๑ (๓))
                                </div>
                                <div>
                                    <span className="font-bold">๔. ผู้รับผิดชอบดำเนินการจัดซื้อและตรวจรับพัสดุ</span>{' '}
                                    มอบหมายให้ {form.buyer_name || '........................................'}{' '}
                                    ตำแหน่ง {form.buyer_position || '........................................'}{' '}
                                    เป็นผู้มีหน้าที่รับผิดชอบดำเนินการจัดซื้อกับผู้ประกอบการที่มีอาชีพขายพัสดุนั้นโดยตรง
                                    และเป็นผู้ตรวจรับพัสดุในครั้งนี้ โดยดำเนินการชำระเงินด้วยวิธี
                                    {form.payment_method === 'BORROW'
                                        ? 'การยืมเงินทดรองราชการ (ตามหนังสือกระทรวงการคลัง ที่ กค ๐๔๐๒.๒/ว ๒๕๗)'
                                        : 'การใช้เงินสดสำรองจ่ายไปก่อน'}
                                </div>
                            </div>

                            {/* ตารางรายละเอียดพัสดุและคุณลักษณะเฉพาะ */}
                            <table className="w-full border-collapse border border-black text-[14pt] mb-4">
                                <thead>
                                    <tr className="bg-gray-100 text-center font-bold">
                                        <th className="border border-black p-1.5 w-12">ลำดับ</th>
                                        <th className="border border-black p-1.5">รายการพัสดุ และรายละเอียดคุณลักษณะเฉพาะ</th>
                                        <th className="border border-black p-1.5 w-20">จำนวน</th>
                                        <th className="border border-black p-1.5 w-24">ราคา/หน่วย</th>
                                        <th className="border border-black p-1.5 w-28">รวมเงิน (บาท)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((it, idx) => {
                                        const rowSum = (Number(it.qty) || 0) * (Number(it.unit_price) || 0)
                                        return (
                                            <tr key={idx}>
                                                <td className="border border-black p-1.5 text-center align-top">{idx + 1}</td>
                                                <td className="border border-black p-1.5 align-top">
                                                    <div className="font-bold">{it.name || '-'}</div>
                                                    {it.spec && <div className="text-[13pt] text-gray-800">- {it.spec}</div>}
                                                </td>
                                                <td className="border border-black p-1.5 text-center align-top">
                                                    {it.qty} {it.unit}
                                                </td>
                                                <td className="border border-black p-1.5 text-right align-top">
                                                    {Number(it.unit_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="border border-black p-1.5 text-right align-top">
                                                    {rowSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                            </tr>
                                        )
                                    })}
                                    <tr className="font-bold">
                                        <td colSpan={4} className="border border-black p-1.5 text-center">
                                            รวมเป็นเงินทั้งสิ้น ({numberToThaiText(totalAmount)})
                                        </td>
                                        <td className="border border-black p-1.5 text-right">
                                            {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>

                            <p className="indent-[2.5cm] text-justify mb-6">
                                จึงเรียนมาเพื่อโปรดพิจารณาให้ความเห็นชอบรายงานขอซื้อ อนุมัติวงเงินงบประมาณ
                                และมอบหมายผู้รับผิดชอบดำเนินการจัดซื้อและตรวจรับพัสดุตามเสนอต่อไป
                            </p>

                            {/* บล็อกลงนาม 2 ฝั่งตามรูปแบบราชการ */}
                            <div className="grid grid-cols-2 gap-6 mt-6">
                                <div className="text-center space-y-6">
                                    <div>
                                        <div>(ลงชื่อ)...................................................เจ้าหน้าที่</div>
                                        <div>(...................................................)</div>
                                        <div>ตำแหน่ง เจ้าหน้าที่พัสดุ</div>
                                    </div>
                                    <div>
                                        <div>(ลงชื่อ)...................................................หัวหน้าเจ้าหน้าที่</div>
                                        <div>(...................................................)</div>
                                        <div>ตำแหน่ง หัวหน้าเจ้าหน้าที่พัสดุ</div>
                                    </div>
                                </div>

                                <div className="text-center space-y-2 pt-2">
                                    <div className="font-bold">ความเห็นชอบและอนุมัติ</div>
                                    <div>- เห็นชอบรายงานขอซื้อและอนุมัติวงเงินตามเสนอ</div>
                                    <div>- มอบหมาย {form.buyer_name || 'ผู้รับผิดชอบ'} จัดซื้อและตรวจรับ</div>
                                    <div className="pt-6">(ลงชื่อ)...................................................</div>
                                    <div>({directorName})</div>
                                    <div>ผู้อำนวยการ{schoolName}</div>
                                    <div>วันที่........../..................../..........</div>
                                </div>
                            </div>
                        </article>
                    )}

                    {/* ---------------------------------------------------------------------- */}
                    {/* เอกสารฉบับที่ 2: สัญญายืมเงิน (ตาม ว 257 ประกอบรายงานขอซื้อ ว 804)      */}
                    {/* ---------------------------------------------------------------------- */}
                    {form.payment_method === 'BORROW' && (activeDocTab === 'ALL' || activeDocTab === 'BORROW') && (
                        <article
                            className="bg-white text-black shadow-xl mx-auto p-[2cm] w-full max-w-[210mm] min-h-[297mm] print:shadow-none print:break-after-page"
                            style={{ fontFamily: "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif", fontSize: '16pt', lineHeight: 1.35 }}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <div className="text-[14pt]">แบบ ๘๕๐๐ (ประกอบ ว ๘๐๔ / ว ๒๕๗)</div>
                                <div className="text-right">
                                    <div>เลขที่สัญญา <span className="font-bold">{form.borrow_contract_no || '....................'}</span></div>
                                    <div>วันครบกำหนดส่งใช้ <span className="font-bold">{formatThaiDate(form.borrow_due_date)}</span></div>
                                </div>
                            </div>

                            <h2 className="text-[20pt] font-bold text-center mb-3">สัญญายืมเงิน</h2>

                            <div className="space-y-1.5 mb-3">
                                <div className="grid grid-cols-2">
                                    <div>ยื่นต่อ ผู้อำนวยการ{schoolName}</div>
                                    <div>เขียนที่ {schoolName}</div>
                                </div>
                                <div className="text-right">วันที่ {formatThaiDate(form.borrow_date)}</div>
                            </div>

                            <p className="indent-[2cm] text-justify mb-2">
                                ข้าพเจ้า <span className="font-bold">{form.buyer_name || '........................................'}</span>{' '}
                                ตำแหน่ง <span className="font-bold">{form.buyer_position || '........................................'}</span>{' '}
                                สังกัด {schoolName} มีความประสงค์ขอยืมเงินจาก <span className="font-bold">{form.borrow_fund_source}</span>{' '}
                                เพื่อเป็นค่าใช้จ่ายในการจัดซื้อพัสดุตามแนวทางปฏิบัติสำหรับการจัดซื้อวงเงินไม่เกิน ๕๐,๐๐๐ บาท (หนังสือ ว ๘๐๔ และหนังสือกระทรวงการคลัง ที่ กค ๐๔๐๒.๒/ว ๒๕๗ ลงวันที่ ๒๐ พฤศจิกายน ๒๕๖๘)
                                ตามรายงานขอซื้อเลขที่ {form.doc_no || '................'} ลงวันที่ {formatThaiDate(form.doc_date)} (แนบท้ายสัญญานี้)
                                เป็นจำนวนเงินทั้งสิ้น <span className="font-bold">{totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>{' '}
                                ({numberToThaiText(totalAmount)})
                            </p>

                            <p className="indent-[2cm] text-justify mb-4">
                                ข้าพเจ้าสัญญาว่าจะปฏิบัติตามระเบียบของทางราชการทุกประการ และจะนำใบสำคัญคู่จ่ายที่ถูกต้องตามประมวลรัษฎากรพร้อมเงินเหลือจ่าย (ถ้ามี)
                                ส่งใช้คืนภายใน <span className="font-bold">๑๕ วันนับแต่วันที่ได้รับเงิน</span> (ภายในวันที่ {formatThaiDate(form.borrow_due_date)})
                                ถ้าข้าพเจ้าไม่ส่งตามกำหนด ข้าพเจ้ายินยอมให้หักเงินเดือน ค่าจ้าง เบี้ยหวัด บำเหน็จ บำนาญ หรือเงินอื่นใดที่ข้าพเจ้าพึงได้รับจากทางราชการชดใช้จำนวนเงินที่ยืมไปจนครบถ้วนได้ทันที
                            </p>

                            <div className="grid grid-cols-2 gap-6 mb-5">
                                <div className="text-center pt-4">
                                    <div>(ลงชื่อ)...................................................ผู้ยืม</div>
                                    <div>({form.buyer_name || '........................................'})</div>
                                    <div>วันที่ {formatThaiDate(form.borrow_date)}</div>
                                </div>
                                <div className="text-center">
                                    <div className="font-bold">คำอนุมัติ</div>
                                    <div>อนุมัติให้ยืมตามเงื่อนไขข้างต้นได้</div>
                                    <div>เป็นเงิน {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
                                    <div className="pt-3">(ลงชื่อ)...................................................ผู้อนุมัติ</div>
                                    <div>({directorName})</div>
                                    <div>ผู้อำนวยการ{schoolName}</div>
                                </div>
                            </div>

                            <hr className="border-black my-4" />

                            <div className="space-y-2">
                                <div className="font-bold text-center">ใบรับเงินยืม</div>
                                <p className="indent-[2cm]">
                                    ได้รับเงินยืมจำนวน <span className="font-bold">{totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>{' '}
                                    ({numberToThaiText(totalAmount)}) ไปเป็นการถูกต้องแล้ว
                                </p>
                                <div className="grid grid-cols-2 gap-6 pt-4 text-center">
                                    <div>
                                        <div>(ลงชื่อ)...................................................ผู้รับเงิน</div>
                                        <div>({form.buyer_name || '........................................'})</div>
                                        <div>วันที่ {formatThaiDate(form.borrow_date)}</div>
                                    </div>
                                    <div>
                                        <div>(ลงชื่อ)...................................................ผู้จ่ายเงิน</div>
                                        <div>(...................................................)</div>
                                        <div>เจ้าหน้าที่การเงิน</div>
                                    </div>
                                </div>
                            </div>
                        </article>
                    )}

                    {/* ---------------------------------------------------------------------- */}
                    {/* เอกสารฉบับที่ 3: บันทึกข้อความ รายงานสรุปผลการจัดซื้อ ตาม ว 804         */}
                    {/* ---------------------------------------------------------------------- */}
                    {(activeDocTab === 'ALL' || activeDocTab === 'SUMMARY') && (
                        <article
                            className="bg-white text-black shadow-xl mx-auto p-[2cm] w-full max-w-[210mm] min-h-[297mm] print:shadow-none"
                            style={{ fontFamily: "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif", fontSize: '16pt', lineHeight: 1.35 }}
                        >
                            <div className="relative flex items-end justify-center mb-2">
                                <img src="/krut.png" alt="ครุฑ" className="w-[1.5cm] h-[1.5cm] object-contain absolute left-0 top-0" />
                                <h2 className="text-[22pt] font-bold pt-4">บันทึกข้อความ</h2>
                            </div>

                            <div className="space-y-1 mb-3">
                                <div>
                                    <span className="font-bold">ส่วนราชการ</span>{' '}
                                    <span>{schoolName} {serviceArea}</span>
                                </div>
                                <div className="grid grid-cols-2">
                                    <div>
                                        <span className="font-bold">ที่</span>{' '}
                                        <span>{form.summary_doc_no || '........................................'}</span>
                                    </div>
                                    <div>
                                        <span className="font-bold">วันที่</span>{' '}
                                        <span>{formatThaiDate(form.summary_doc_date)}</span>
                                    </div>
                                </div>
                                <div>
                                    <span className="font-bold">เรื่อง</span>{' '}
                                    <span>รายงานสรุปผลการจัดซื้อตามแนวทางปฏิบัติสำหรับการจัดซื้อวงเงินไม่เกิน ๕๐,๐๐๐ บาท (ว ๘๐๔)</span>
                                </div>
                            </div>

                            <hr className="border-black mb-3" />

                            <div className="mb-3">
                                <span className="font-bold">เรียน</span>{' '}
                                <span>ผู้อำนวยการ{schoolName} (ผ่านหัวหน้าเจ้าหน้าที่พัสดุ)</span>
                            </div>

                            <p className="indent-[2.5cm] text-justify mb-2">
                                ตามที่ {schoolName} ได้เห็นชอบรายงานขอซื้อและมอบหมายให้ข้าพเจ้า{' '}
                                <span className="font-bold">{form.buyer_name || '........................................'}</span>{' '}
                                ตำแหน่ง {form.buyer_position || '........................................'} เป็นผู้รับผิดชอบดำเนินการจัดซื้อพัสดุจำนวน {items.length} รายการ
                                ในวงเงิน {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({numberToThaiText(totalAmount)})
                                ตามหนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) ๐๔๐๕.๒/ว ๘๐๔ ลงวันที่ ๑๒ พฤศจิกายน ๒๕๖๘ นั้น
                            </p>

                            <p className="indent-[2.5cm] text-justify mb-3">
                                บัดนี้ ข้าพเจ้าได้ดำเนินการจัดซื้อและตรวจรับพัสดุดังกล่าวเรียบร้อยแล้ว เมื่อวันที่ {formatThaiDate(form.purchase_date)}{' '}
                                จากผู้ประกอบการที่มีอาชีพขายพัสดุนั้นโดยตรง คือ{' '}
                                <span className="font-bold">{form.vendor_name || '........................................'}</span>{' '}
                                หลักฐานการชำระเงินคือ{' '}
                                <span className="font-bold">
                                    {form.receipt_type === 'TAX_INVOICE' ? 'ใบกำกับภาษีแบบเต็มรูป' : 'ใบรับ / ใบเสร็จรับเงิน'}
                                </span>{' '}
                                เลขที่ <span className="font-bold">{form.receipt_no || '....................'}</span>{' '}
                                จึงขอรายงานสรุปผลการจัดซื้อภายใน ๕ วันทำการนับถัดจากวันที่ได้ดำเนินการจัดซื้อ ดังนี้
                            </p>

                            <table className="w-full border-collapse border border-black text-[14pt] mb-3">
                                <thead>
                                    <tr className="bg-gray-100 text-center font-bold">
                                        <th className="border border-black p-1.5 w-12">ลำดับ</th>
                                        <th className="border border-black p-1.5">รายการพัสดุที่จัดซื้อ</th>
                                        <th className="border border-black p-1.5 w-20">จำนวน</th>
                                        <th className="border border-black p-1.5 w-24">ราคาต่อหน่วย</th>
                                        <th className="border border-black p-1.5 w-28">ราคาที่ตกลงซื้อ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {items.map((it, idx) => {
                                        const rowSum = (Number(it.qty) || 0) * (Number(it.unit_price) || 0)
                                        return (
                                            <tr key={idx}>
                                                <td className="border border-black p-1.5 text-center">{idx + 1}</td>
                                                <td className="border border-black p-1.5">{it.name || '-'}</td>
                                                <td className="border border-black p-1.5 text-center">{it.qty} {it.unit}</td>
                                                <td className="border border-black p-1.5 text-right">
                                                    {Number(it.unit_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="border border-black p-1.5 text-right">
                                                    {rowSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                            </tr>
                                        )
                                    })}
                                    <tr className="font-bold">
                                        <td colSpan={4} className="border border-black p-1.5 text-center">
                                            รวมเป็นเงินทั้งสิ้น ({numberToThaiText(totalAmount)})
                                        </td>
                                        <td className="border border-black p-1.5 text-right">
                                            {totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>

                            <p className="indent-[2.5cm] text-justify mb-6">
                                เกณฑ์การพิจารณาตัดสินโดยใช้เกณฑ์ราคา ข้าพเจ้าพิจารณาแล้วเห็นว่าเป็นราคาที่เหมาะสม สมควรจัดซื้อจากผู้ประกอบการรายดังกล่าว
                                และได้ตรวจรับพัสดุโดยลงลายมือชื่อกำกับข้อความ &quot;ได้รับมอบพัสดุไว้ครบถ้วนถูกต้องแล้ว&quot; ในหลักฐานการชำระเงินเรียบร้อยแล้ว
                                จึงเรียนมาเพื่อโปรดทราบและพิจารณาเห็นชอบสรุปผลการจัดซื้อ เพื่อส่งหลักฐาน
                                {form.payment_method === 'BORROW' ? 'ส่งใช้คืนเงินยืม' : 'เบิกจ่ายเงินสำรองจ่าย'}ต่อฝ่ายการเงินต่อไป
                            </p>

                            <div className="grid grid-cols-2 gap-6 mt-6">
                                <div className="text-center space-y-6">
                                    <div>
                                        <div>(ลงชื่อ)...................................................ผู้รับผิดชอบจัดซื้อ/ตรวจรับ</div>
                                        <div>({form.buyer_name || '........................................'})</div>
                                        <div>ตำแหน่ง {form.buyer_position || '........................................'}</div>
                                    </div>
                                    <div>
                                        <div>(ลงชื่อ)...................................................หัวหน้าเจ้าหน้าที่</div>
                                        <div>(...................................................)</div>
                                        <div>ตำแหน่ง หัวหน้าเจ้าหน้าที่พัสดุ</div>
                                    </div>
                                </div>

                                <div className="text-center space-y-2 pt-2">
                                    <div className="font-bold">ทราบ / เห็นชอบ</div>
                                    <div>- เห็นชอบรายงานสรุปผลการจัดซื้อ</div>
                                    <div>- มอบงานการเงินดำเนินการเบิกจ่าย / ล้างเงินยืม</div>
                                    <div className="pt-6">(ลงชื่อ)...................................................</div>
                                    <div>({directorName})</div>
                                    <div>ผู้อำนวยการ{schoolName}</div>
                                    <div>วันที่........../..................../..........</div>
                                </div>
                            </div>
                        </article>
                    )}
                </div>
            </div>
        </div>
    )
}