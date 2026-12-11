'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
    HardHat, ArrowLeft, Plus, Trash2, Save, Printer, Send, Users, Calculator
} from 'lucide-react'
import { getConstructionPrepData, saveConstructionPrep } from '../actions'

interface CommitteeMember {
    emp_code: string
    full_name: string
    position: string
    role: 'ประธานกรรมการ' | 'กรรมการ' | 'กรรมการและเลขานุการ'
}

interface BoqRow {
    item_name: string
    amount: number
}

function ConstructionPrepFormContent() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const editId = searchParams.get('id')
    const today = new Date().toISOString().split('T')[0]

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [master, setMaster] = useState<any>(null)

    const [form, setForm] = useState({
        activity_id: '',
        project_id: '',
        construction_name: '',
        location: '',
        reason: '',
        budget_estimate: 0,
        propose_doc_no: '',
        propose_date: today,
        median_order_no: '',
        median_order_date: today,
        officer_emp_code: '',
        head_officer_emp_code: '',
        report_doc_no: '',
        report_date: today,
        median_price: 0,
        boq_file_url: ''
    })

    const [committees, setCommittees] = useState<CommitteeMember[]>([
        { emp_code: '', full_name: '', position: '', role: 'ประธานกรรมการ' },
        { emp_code: '', full_name: '', position: '', role: 'กรรมการ' },
        { emp_code: '', full_name: '', position: '', role: 'กรรมการและเลขานุการ' }
    ])

    const [boqRows, setBoqRows] = useState<BoqRow[]>([
        { item_name: 'ค่างานต้นทุน (ตามแบบ ปร.4 / ปร.5)', amount: 0 },
        { item_name: 'ค่า Factor F และค่าใช้จ่ายพิเศษ (ถ้ามี)', amount: 0 }
    ])

    useEffect(() => {
        const load = async () => {
            try {
                const res = await getConstructionPrepData(editId)
                if (res.success && 'data' in res && res.data) {
                    const data = res.data
                    setMaster(data)
                    const ex = data.existingPrep
                    const depts = data.departments || []
                    const allEmps = data.employees || []

                    // หา subdepartment_id ของหัวหน้าเจ้าหน้าที่ และ เจ้าหน้าที่พัสดุ จากตาราง departments
                    const headDepts = depts.filter((d: any) => (d.subdepartment_role_name || '').trim() === 'หัวหน้าเจ้าหน้าที่')
                    const officerDepts = depts.filter((d: any) => (d.subdepartment_role_name || '').trim() === 'เจ้าหน้าที่พัสดุ')

                    const matchByDepts = (emp: any, targetDepts: any[], roleKeyword: string) => {
                        const subIds = targetDepts.map((d: any) => String(d.subdepartment_id || d.id || '')).filter(Boolean)
                        const empCodes = targetDepts.map((d: any) => d.emp_code || d.head_emp_code).filter(Boolean)
                        return (
                            (emp.subdepartment_id && subIds.includes(String(emp.subdepartment_id))) ||
                            empCodes.includes(emp.emp_code) ||
                            (emp.role_name || '').trim() === roleKeyword
                        )
                    }

                    const defaultHeadEmp = allEmps.find((e: any) => matchByDepts(e, headDepts, 'หัวหน้าเจ้าหน้าที่'))
                    const defaultOfficerEmp = allEmps.find((e: any) => matchByDepts(e, officerDepts, 'เจ้าหน้าที่พัสดุ'))

                    if (ex) {
                        setForm({
                            activity_id: ex.activity_id || '',
                            project_id: ex.project_id || '',
                            construction_name: ex.construction_name || '',
                            location: ex.location || '',
                            reason: ex.reason || '',
                            budget_estimate: Number(ex.budget_estimate) || 0,
                            propose_doc_no: ex.propose_doc_no || '',
                            propose_date: ex.propose_date || today,
                            median_order_no: ex.median_order_no || '',
                            median_order_date: ex.median_order_date || today,
                            officer_emp_code: ex.officer_emp_code || '',
                            head_officer_emp_code: ex.head_officer_emp_code || '',
                            report_doc_no: ex.report_doc_no || '',
                            report_date: ex.report_date || today,
                            median_price: Number(ex.median_price) || 0,
                            boq_file_url: ex.boq_file_url || ''
                        })
                        if (Array.isArray(ex.committee_members) && ex.committee_members.length > 0) {
                            setCommittees(ex.committee_members)
                        }
                        if (Array.isArray(ex.boq_summary) && ex.boq_summary.length > 0) {
                            setBoqRows(ex.boq_summary)
                        }
                    } else {
                        const schoolName = data.school?.name || ''
                        const fullDocNo = data.autoDocInfo?.full_doc_no || ''
                        const fullOrderNo = data.autoOrderInfo?.full_order_no || ''
                        const defaultOfficerCode = defaultOfficerEmp?.emp_code || ''
                        const defaultHeadCode = defaultHeadEmp?.emp_code || ''

                        setForm(prev => ({
                            ...prev,
                            location: schoolName,
                            propose_doc_no: fullDocNo,
                            median_order_no: fullOrderNo,
                            officer_emp_code: defaultOfficerCode,
                            head_officer_emp_code: defaultHeadCode
                        }))
                    }
                }
            } finally {
                setIsLoading(false)
            }
        }
        load()
    }, [editId, today])

    const handleActivityChange = (actId: string) => {
        const act = (master?.activities || []).find((a: any) => a.id === actId)
        setForm(prev => ({
            ...prev,
            activity_id: actId,
            project_id: act?.project_id || '',
            construction_name: prev.construction_name || act?.activity_name || '',
            budget_estimate: Number(act?.budget_allocated || prev.budget_estimate || 0),
            reason: prev.reason || (act ? `เพื่อดำเนินการปรับปรุง/ก่อสร้างตามกิจกรรม${act.activity_name}` : '')
        }))
    }

    const updateCommittee = (idx: number, empCode: string) => {
        const emp = (master?.employees || []).find((e: any) => e.emp_code === empCode)
        setCommittees(prev =>
            prev.map((c, i) =>
                i !== idx
                    ? c
                    : {
                        ...c,
                        emp_code: empCode,
                        full_name: emp ? `${emp.prefix || ''}${emp.first_name} ${emp.last_name}`.trim() : '',
                        position: emp?.position_title || emp?.academic_standing || 'ครู'
                    }
            )
        )
    }

    const updateBoqRow = (idx: number, field: keyof BoqRow, value: any) => {
        const next = boqRows.map((r, i) => (i === idx ? { ...r, [field]: value } : r))
        setBoqRows(next)
        const sum = next.reduce((s, r) => s + Number(r.amount || 0), 0)
        setForm(prev => ({ ...prev, median_price: Number(sum.toFixed(2)) }))
    }

    const handleSave = async (nextAction: 'PREVIEW' | 'PLANNING') => {
        if (!form.construction_name.trim()) return alert('กรุณาระบุชื่องานก่อสร้าง / ปรับปรุงซ่อมแซม')

        const officerEmp = (master?.employees || []).find((e: any) => e.emp_code === form.officer_emp_code)
        const officerFullName = officerEmp
            ? `${officerEmp.prefix || ''}${officerEmp.first_name} ${officerEmp.last_name}`.trim()
            : 'เจ้าหน้าที่พัสดุ'

        setIsSaving(true)
        try {
            const res = await saveConstructionPrep({
                id: editId,
                schoolId: master.school.id,
                ...form,
                officer_full_name: officerFullName,
                committee_members: committees.filter(c => c.emp_code),
                boq_summary: boqRows.filter(r => r.item_name.trim()),
                autoDocInfo: master.autoDocInfo,
                autoOrderInfo: master.autoOrderInfo
            })
            if (!res.success || !('id' in res) || !res.id) {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                return alert('บันทึกไม่สำเร็จ: ' + errMsg)
            }

            if (nextAction === 'PREVIEW') {
                router.push(`/smartschool/procurement/construction/${res.id}/preview`)
            } else {
                router.push(`/smartschool/planning/requests/new?constructionPrepId=${res.id}`)
            }
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">
                กำลังโหลดข้อมูลเตรียมงานก่อสร้าง...
            </div>
        )
    }

    const allDepts = master?.departments || []
    const allEmployees = master?.employees || []
    const getEmpLabel = (e: any) => `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim()

    // ฟังก์ชันกรองบุคลากรตาม subdepartment_role_name (เชื่อมผ่าน subdepartment_id, emp_code หรือ role_name)
    const filterBySubDeptRole = (roleTitle: string) => {
        const matchedDepts = allDepts.filter((d: any) => (d.subdepartment_role_name || '').trim() === roleTitle)
        const subIds = matchedDepts.map((d: any) => String(d.subdepartment_id || d.id || '')).filter(Boolean)
        const empCodes = matchedDepts.map((d: any) => d.emp_code || d.head_emp_code).filter(Boolean)

        return allEmployees.filter(
            (e: any) =>
                (e.subdepartment_id && subIds.includes(String(e.subdepartment_id))) ||
                empCodes.includes(e.emp_code) ||
                (e.role_name || '').trim() === roleTitle
        )
    }

    const supplyOfficerOptions = filterBySubDeptRole('เจ้าหน้าที่พัสดุ')
    const headOfficerOptions = filterBySubDeptRole('หัวหน้าเจ้าหน้าที่')

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 font-sans pb-24">
            {/* HEADER */}
            <header className="max-w-5xl mx-auto mb-6 bg-[#002B49] p-4 rounded-xl shadow-lg border-b-4 border-amber-500 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-lg font-bold text-white flex items-center gap-2">
                        <HardHat className="w-5 h-5 text-amber-400" /> เตรียมงานจ้างก่อสร้าง / ปรับปรุงซ่อมแซม (กำหนดราคากลางและ TOR)
                    </h1>
                    <p className="text-xs text-teal-300 mt-0.5">
                        บันทึกเสนอแต่งตั้ง กก.ราคากลาง → คำสั่งแต่งตั้ง → รายงานผลราคากลาง (ปร.4–ปร.6) → ส่งต่อเข้างานแผนงาน
                    </p>
                    <div className="mt-2">
                        <Link
                            href="/smartschool"
                            className="inline-flex items-center gap-1 px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs border border-gray-600"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก
                        </Link>
                    </div>
                </div>
                <div className="self-end md:self-center bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl px-3 py-2 shadow-md shrink-0">
                    <img src="/niivaa_SmartSchool.png" alt="NiiVaa SmartSchool" className="h-10 w-auto object-contain" />
                </div>
            </header>

            <main className="max-w-5xl mx-auto space-y-6">
                {/* ส่วนที่ 1: ข้อมูลงานก่อสร้าง */}
                <section className="bg-[#002B49] border border-[#008080]/50 rounded-xl p-5 shadow-xl space-y-4">
                    <h2 className="text-sm font-bold text-[#98FB98] border-b border-gray-700 pb-2">
                        1. ข้อมูลงานก่อสร้าง / ปรับปรุงซ่อมแซม
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">เชื่อมโยงกิจกรรมจากแผนปฏิบัติการ (ถ้ามี)</label>
                            <select
                                value={form.activity_id}
                                onChange={e => handleActivityChange(e.target.value)}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-3 py-2 text-white"
                            >
                                <option value="">-- เลือกกิจกรรมจากแผนปฏิบัติการ --</option>
                                {(master?.activities || []).map((a: any) => (
                                    <option key={a.id} value={a.id}>
                                        [{a.activity_code}] {a.activity_name} (งบ {Number(a.budget_allocated || 0).toLocaleString('th-TH')} บาท)
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">ชื่องานก่อสร้าง / ปรับปรุงซ่อมแซม *</label>
                            <input
                                type="text"
                                value={form.construction_name}
                                onChange={e => setForm(p => ({ ...p, construction_name: e.target.value }))}
                                placeholder="เช่น ปรับปรุงซ่อมแซมห้องน้ำนักเรียนอาคาร 2"
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white font-bold"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">สถานที่ดำเนินการ</label>
                            <input
                                type="text"
                                value={form.location}
                                onChange={e => setForm(p => ({ ...p, location: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วงเงินงบประมาณเบื้องต้น (บาท)</label>
                            <input
                                type="number"
                                value={form.budget_estimate}
                                onChange={e => setForm(p => ({ ...p, budget_estimate: Number(e.target.value) }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-[#98FB98] font-mono font-bold"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">เหตุผลและความจำเป็น</label>
                            <textarea
                                rows={2}
                                value={form.reason}
                                onChange={e => setForm(p => ({ ...p, reason: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-3 py-2 text-white"
                            />
                        </div>
                    </div>
                </section>

                {/* ส่วนที่ 2: บันทึกเสนอ & คำสั่งแต่งตั้งคณะกรรมการกำหนดราคากลางและ TOR */}
                <section className="bg-[#002B49] border border-amber-500/50 rounded-xl p-5 shadow-xl space-y-4">
                    <h2 className="text-sm font-bold text-amber-300 border-b border-gray-700 pb-2 flex items-center gap-2">
                        <Users className="w-4 h-4" /> 2. บันทึกเสนอ &amp; คำสั่งแต่งตั้งคณะกรรมการกำหนดราคากลางและ TOR
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                        <div>
                            <label className="text-gray-300 block mb-1">ที่บันทึกเสนอ (งานพัสดุ)</label>
                            <input
                                type="text"
                                value={form.propose_doc_no}
                                onChange={e => setForm(p => ({ ...p, propose_doc_no: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-[#98FB98] font-bold"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่บันทึกเสนอ</label>
                            <input
                                type="date"
                                value={form.propose_date}
                                onChange={e => setForm(p => ({ ...p, propose_date: e.target.value }))}
                                className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">เลขที่คำสั่งแต่งตั้ง กก.ราคากลาง (อัตโนมัติ)</label>
                            <input
                                type="text"
                                value={form.median_order_no}
                                onChange={e => setForm(p => ({ ...p, median_order_no: e.target.value }))}
                                placeholder="เช่น 001/2570"
                                className="w-full bg-[#0B1528] border border-amber-400/60 rounded px-2.5 py-2 text-amber-300 font-bold"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">สั่ง ณ วันที่</label>
                            <input
                                type="date"
                                value={form.median_order_date}
                                onChange={e => setForm(p => ({ ...p, median_order_date: e.target.value }))}
                                className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5"
                            />
                        </div>
                    </div>

                    {/* รายชื่อคณะกรรมการกำหนดราคากลาง */}
                    <div className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2 text-xs">
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-amber-300">รายชื่อคณะกรรมการกำหนดราคากลางและกำหนด TOR</span>
                            <button
                                type="button"
                                onClick={() => setCommittees(prev => [...prev, { emp_code: '', full_name: '', position: '', role: 'กรรมการ' }])}
                                className="px-2.5 py-1 bg-amber-700 hover:bg-amber-600 text-white rounded flex items-center gap-1"
                            >
                                <Plus className="w-3.5 h-3.5" /> เพิ่มกรรมการ
                            </button>
                        </div>
                        {committees.map((c, idx) => (
                            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                                <div className="md:col-span-6">
                                    <select
                                        value={c.emp_code}
                                        onChange={e => updateCommittee(idx, e.target.value)}
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    >
                                        <option value="">-- เลือกบุคลากร ({c.role}) --</option>
                                        {allEmployees.map((e: any) => (
                                            <option key={e.emp_code} value={e.emp_code}>
                                                {getEmpLabel(e)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="md:col-span-5">
                                    <select
                                        value={c.role}
                                        onChange={e =>
                                            setCommittees(prev =>
                                                prev.map((x, i) => (i === idx ? { ...x, role: e.target.value as CommitteeMember['role'] } : x))
                                            )
                                        }
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-amber-200"
                                    >
                                        <option value="ประธานกรรมการ">ประธานกรรมการ</option>
                                        <option value="กรรมการ">กรรมการ</option>
                                        <option value="กรรมการและเลขานุการ">กรรมการและเลขานุการ</option>
                                    </select>
                                </div>
                                <div className="md:col-span-1 text-right">
                                    {committees.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => setCommittees(prev => prev.filter((_, i) => i !== idx))}
                                            className="text-red-400 hover:text-red-300"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* เจ้าหน้าที่พัสดุ & หัวหน้าเจ้าหน้าที่ (กรองตาม subdepartment_role_name) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div>
                            <label className="text-gray-300 block mb-1">เจ้าหน้าที่พัสดุ (ผู้เสนอเรื่อง/คำสั่ง)</label>
                            <select
                                value={form.officer_emp_code}
                                onChange={e => setForm(p => ({ ...p, officer_emp_code: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white"
                            >
                                <option value="">-- เลือกเจ้าหน้าที่พัสดุ ({supplyOfficerOptions.length} คน) --</option>
                                {supplyOfficerOptions.map((e: any) => (
                                    <option key={e.emp_code} value={e.emp_code}>
                                        {getEmpLabel(e)}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">หัวหน้าเจ้าหน้าที่ (อัตโนมัติ)</label>
                            <select
                                value={form.head_officer_emp_code}
                                onChange={e => setForm(p => ({ ...p, head_officer_emp_code: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            >
                                <option value="">-- เลือกหัวหน้าเจ้าหน้าที่ --</option>
                                {headOfficerOptions.map((e: any) => (
                                    <option key={e.emp_code} value={e.emp_code}>
                                        {getEmpLabel(e)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </section>

                {/* ส่วนที่ 3: รายงานผลการกำหนดราคากลาง (แนบ ปร.4, ปร.5, ปร.6) */}
                <section className="bg-[#002B49] border border-teal-500/50 rounded-xl p-5 shadow-xl space-y-4">
                    <h2 className="text-sm font-bold text-[#98FB98] border-b border-gray-700 pb-2 flex items-center gap-2">
                        <Calculator className="w-4 h-4" /> 3. รายงานผลการกำหนดราคากลาง (สรุปจากแบบ ปร.4, ปร.5, ปร.6)
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่รายงานผลราคากลาง</label>
                            <input
                                type="date"
                                value={form.report_date}
                                onChange={e => setForm(p => ({ ...p, report_date: e.target.value }))}
                                className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ราคากลางสุทธิ (บาท)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={form.median_price}
                                onChange={e => setForm(p => ({ ...p, median_price: Number(e.target.value) }))}
                                className="w-full bg-[#0B1528] border border-[#98FB98]/60 rounded px-3 py-2 text-[#98FB98] font-mono font-bold text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ลิงก์ไฟล์แนบ ปร.4 / ปร.5 / ปร.6 (ถ้ามี)</label>
                            <input
                                type="text"
                                value={form.boq_file_url}
                                onChange={e => setForm(p => ({ ...p, boq_file_url: e.target.value }))}
                                placeholder="วางลิงก์ Google Drive / PDF"
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            />
                        </div>
                    </div>

                    <p className="text-[11px] text-amber-200/90 bg-amber-950/40 border border-amber-500/30 rounded px-3 py-1.5">
                        คำแนะนำ: ช่องค่า Factor F ให้กรอกเป็น <strong>ยอดเงินส่วนต่างค่าอำนวยการ/กำไร/VAT (ราคากลางสุทธิ − ค่างานต้นทุน)</strong> จากตาราง ปร.5 เพื่อให้ระบบรวมเป็นยอดราคากลางสุทธิอัตโนมัติ
                    </p>

                    {/* ตารางสรุปหมวดงาน ปร.5 / ปร.6 */}
                    <div className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2 text-xs">
                        <div className="flex justify-between items-center">
                            <span className="font-bold text-teal-300">สรุปหมวดงานประมาณการ (คำนวณราคากลางสุทธิอัตโนมัติ)</span>
                            <button
                                type="button"
                                onClick={() => setBoqRows(prev => [...prev, { item_name: '', amount: 0 }])}
                                className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 text-white rounded flex items-center gap-1"
                            >
                                <Plus className="w-3.5 h-3.5" /> เพิ่มหมวดงาน
                            </button>
                        </div>
                        {boqRows.map((row, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                <div className="col-span-8">
                                    <input
                                        type="text"
                                        value={row.item_name}
                                        onChange={e => updateBoqRow(idx, 'item_name', e.target.value)}
                                        placeholder="ชื่อหมวดงาน เช่น งานโครงสร้าง, งานสถาปัตยกรรม..."
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    />
                                </div>
                                <div className="col-span-3">
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={row.amount}
                                        onChange={e => updateBoqRow(idx, 'amount', Number(e.target.value))}
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-right text-[#98FB98] font-mono"
                                    />
                                </div>
                                <div className="col-span-1 text-right">
                                    <button
                                        type="button"
                                        onClick={() => setBoqRows(prev => prev.filter((_, i) => i !== idx))}
                                        className="text-red-400 hover:text-red-300"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {/* ปุ่มบันทึก & ส่งต่อ */}
                <div className="flex flex-col md:flex-row justify-end gap-3 pt-2">
                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSave('PREVIEW')}
                        className="px-6 py-3 bg-[#008080] hover:bg-[#006666] disabled:opacity-40 text-white font-bold rounded-lg shadow-lg border border-[#98FB98] flex items-center justify-center gap-2"
                    >
                        {isSaving ? <Save className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                        บันทึกและพิมพ์เอกสาร A4 (3 ฉบับ)
                    </button>

                    <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSave('PLANNING')}
                        className="px-6 py-3 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold rounded-lg shadow-lg flex items-center justify-center gap-2"
                    >
                        <Send className="w-4 h-4" /> บันทึกและส่งต่อขออนุมัติ (งานแผนงาน)
                    </button>
                </div>
            </main>
        </div>
    )
}

export default function ConstructionPrepFormPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">
                    กำลังโหลดข้อมูลเตรียมงานก่อสร้าง...
                </div>
            }
        >
            <ConstructionPrepFormContent />
        </Suspense>
    )
}