'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, Settings2, CheckSquare, Square,ArrowLeft } from 'lucide-react'
import { getTravelSetupData } from '../../actions'

const toThaiDate = (dateStr?: string | null, short = false) => {
    if (!dateStr) return '........................'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '........................'
    const monthsFull = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
    const monthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    return short
        ? `${d.getDate()} ${monthsShort[d.getMonth()]} ${d.getFullYear() + 543}`
        : `${d.getDate()} ${monthsFull[d.getMonth()]} พ.ศ. ${d.getFullYear() + 543}`
}

const toThaiMonthYear = (dateStr?: string | null) => {
    if (!dateStr) return '........ / ........ / ........'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '........ / ........ / ........'
    const monthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    return `........ / ${monthsShort[d.getMonth()]} / ${d.getFullYear() + 543}`
}

const toThaiTime = (dtStr?: string | null) => {
    if (!dtStr) return '....:....'
    const d = new Date(dtStr)
    return isNaN(d.getTime()) ? '....:....' : `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')} น.`
}

const ThaiBahtText = (num: number): string => {
    if (!num || isNaN(num)) return 'ศูนย์บาทถ้วน'
    const textNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const textDigit = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    const convertInt = (nStr: string) => {
        let res = ''
        const len = nStr.length
        for (let i = 0; i < len; i++) {
            const n = parseInt(nStr[i])
            const pos = len - i - 1
            if (n !== 0) {
                if (pos === 0 && n === 1 && len > 1) res += 'เอ็ด'
                else if (pos === 1 && n === 2) res += 'ยี่'
                else if (pos === 1 && n === 1) res += ''
                else res += textNum[n]
                res += textDigit[pos % 6]
                if (pos >= 6 && pos % 6 === 0) res += 'ล้าน'
            }
        }
        return res
    }
    const [intPart, decPart] = num.toFixed(2).split('.')
    let out = (parseInt(intPart) === 0 ? 'ศูนย์' : convertInt(intPart)) + 'บาท'
    out += parseInt(decPart) === 0 ? 'ถ้วน' : convertInt(decPart) + 'สตางค์'
    return out
}

export default function TravelPreviewPage() {
    const params = useParams()
    const travelId = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [data, setData] = useState<any>(null)
    const [selectedDocs, setSelectedDocs] = useState({ memo: true, loan: true, mapCert: true, govCar: true })

    const [dateMode, setDateMode] = useState<'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO'>('SEMI_AUTO')
    const [sigDates, setSigDates] = useState<Record<string, string>>({})

    const applyDateMode = (mode: 'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO', docDate?: string | null, loanDate?: string | null) => {
        setDateMode(mode)
        const baseDoc = docDate || data?.existingTravel?.doc_date
        const baseLoan = loanDate || data?.existingLoan?.loan_date || baseDoc
        const val =
            mode === 'BLANK'
                ? '........../........../..........'
                : mode === 'SEMI_AUTO'
                    ? toThaiMonthYear(baseDoc)
                    : toThaiDate(baseDoc, true)

        setSigDates({
            memo_head: val,
            memo_deputy: val,
            memo_plan: val,
            memo_budget_head: val,
            memo_budget_deputy: val,
            memo_director: val,
            loan_borrower: mode === 'BLANK' ? '........../........../..........' : toThaiDate(baseLoan),
            loan_finance: val,
            loan_director: val,
            loan_receiver: val,
            gov_transport_head: val,
            gov_deputy_general: val,
            gov_director: val
        })
    }

    useEffect(() => {
        if (data?.existingTravel) {
            applyDateMode('SEMI_AUTO', data.existingTravel.doc_date, data.existingLoan?.loan_date)
        }
    }, [data])

    const renderEditableDate = (key: string, width = '4.2cm', prefix = '') => (
        <span className="inline-flex items-center justify-center">
            {prefix && <span className="mr-1 whitespace-nowrap">{prefix}</span>}
            <input
                type="text"
                value={sigDates[key] ?? '........../........../..........'}
                onChange={e => setSigDates(prev => ({ ...prev, [key]: e.target.value }))}
                style={{ width }}
                className="text-center bg-amber-50/80 hover:bg-amber-100 focus:bg-amber-100 border-b border-dashed border-amber-400 focus:outline-none print:bg-transparent print:border-none"
                title="คลิกเพื่อแก้ไขวันที่ได้อย่างอิสระ"
            />
        </span>
    )

    useEffect(() => {
        const load = async () => {
            if (!travelId) return
            try {
                const res = await getTravelSetupData(travelId)
                if (res.success && res.data) setData(res.data)
            } finally {
                setIsLoading(false)
            }
        }
        load()
    }, [travelId])

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังจัดเตรียมเอกสาร A4...</div>
    if (!data?.existingTravel) return <div className="min-h-screen bg-[#0B1528] text-white flex justify-center items-center">ไม่พบข้อมูลคำขอเดินทางไปราชการ</div>

    const { school, schoolSettings, employees = [], departments = [], existingTravel: tr, existingLoan: loan } = data
    const schoolName = school?.name || 'โรงเรียน'
    const affiliation = schoolSettings?.educational_service_area || ''
    const travelers = Array.isArray(tr.travelers) ? tr.travelers : []
    const privateVehicles = Array.isArray(tr.private_vehicles) ? tr.private_vehicles : []
    const govVehicles = Array.isArray(tr.gov_vehicles) ? tr.gov_vehicles : []
    const hasPrivateVehicle = privateVehicles.length > 0
    const hasGovVehicle = Boolean(tr.use_gov_vehicle) && govVehicles.length > 0
    const totalVehicleCount = privateVehicles.length + (hasGovVehicle ? govVehicles.length : 0)
    const isOvernight = Boolean(tr.is_overnight)

    const findEmp = (code?: string | null) => employees.find((x: any) => x.emp_code === code)
    const empFullName = (e: any) => e ? `${e.prefix || ''}${e.first_name} ${e.last_name}`.trim() : '........................................'

    const requesterEmp = findEmp(tr.requester_emp_code)
    const requesterName = empFullName(requesterEmp)
    const requesterPos = requesterEmp?.position_title || requesterEmp?.academic_standing || 'ครู'
    const requesterRole = (tr.requester_role || requesterEmp?.role_name || '').trim()

    const directorEmp = employees.find((x: any) => (x.role_name || '').trim() === 'ผู้อำนวยการโรงเรียน' || (x.position_title || '').trim() === 'ผู้อำนวยการ')
    const directorName = empFullName(directorEmp)

    const findEmpByKeywords = (keywords: string[]) => {
        const matchedDepts = departments.filter((d: any) => {
            const text = `${d.subdepartment_role_name || ''} ${d.subdepartment_name || ''} ${d.department_name || ''}`
            return keywords.some(k => text.includes(k))
        })
        const subIds = matchedDepts.map((d: any) => String(d.subdepartment_id || d.id || '')).filter(Boolean)
        const empCodes = matchedDepts.map((d: any) => d.emp_code || d.head_emp_code).filter(Boolean)

        return employees.find((e: any) =>
            (e.subdepartment_id && subIds.includes(String(e.subdepartment_id))) ||
            empCodes.includes(e.emp_code) ||
            keywords.some(k => `${e.role_name || ''} ${e.position_title || ''}`.includes(k))
        )
    }

    const financeEmp = findEmpByKeywords(['เจ้าหน้าที่การเงิน', 'การเงิน'])
    const financeOfficerName = empFullName(financeEmp)

    const vehicleHeadEmp = findEmpByKeywords(['หัวหน้างานยานพาหนะ', 'งานยานพาหนะ'])
    const buildingHeadEmp = !vehicleHeadEmp ? findEmpByKeywords(['หัวหน้างานอาคารสถานที่', 'อาคารสถานที่']) : null
    const transportHeadName = empFullName(vehicleHeadEmp || buildingHeadEmp)
    const transportHeadTitle = vehicleHeadEmp
        ? 'หัวหน้างานยานพาหนะ'
        : buildingHeadEmp
            ? 'หัวหน้างานอาคารสถานที่'
            : 'หัวหน้างานยานพาหนะ / อาคารสถานที่'

    const deputyGeneralEmp = findEmpByKeywords(['รองผู้อำนวยการกลุ่มบริหารทั่วไป', 'รองผู้อำนวยการฝ่ายบริหารทั่วไป', 'กลุ่มบริหารทั่วไป'])
    const deputyGeneralName = empFullName(deputyGeneralEmp)

    const planningHeadEmp = findEmpByKeywords(['หัวหน้างานแผนงาน', 'งานแผนงาน'])
    const planningHeadName = empFullName(planningHeadEmp)

    const budgetGroupHeadEmp = findEmpByKeywords(['หัวหน้ากลุ่มบริหารงบประมาณ', 'หัวหน้าฝ่ายบริหารงบประมาณ'])
    const budgetGroupHeadName = empFullName(budgetGroupHeadEmp)

    const deputyBudgetEmp = findEmpByKeywords(['รองผู้อำนวยการกลุ่มบริหารงบประมาณ', 'รองผู้อำนวยการฝ่ายบริหารงบประมาณ', 'กลุ่มบริหารงบประมาณ'])
    const deputyBudgetName = empFullName(deputyBudgetEmp)

    const expenseLines: { label: string; amount: number }[] = []
    if (Number(tr.total_reg_fee) > 0) {
        expenseLines.push({
            label: `ค่าลงทะเบียนเข้าร่วมประชุม/อบรม จำนวน ${travelers.length} คน${Number(tr.reg_fee_per_person) > 0 ? ` อัตราคนละ ${Number(tr.reg_fee_per_person).toLocaleString('th-TH')} บาท` : ''}`,
            amount: Number(tr.total_reg_fee)
        })
    }
    if (Number(tr.total_per_diem) > 0) {
        expenseLines.push({
            label: `ค่าเบี้ยเลี้ยงเดินทางของครูและบุคลากร จำนวน ${travelers.length} คน (${tr.per_diem_days} วัน)`,
            amount: Number(tr.total_per_diem)
        })
    }
    if (isOvernight && Number(tr.total_accom) > 0) {
        expenseLines.push({
            label: `ค่าเช่าที่พัก จำนวน ${tr.nights} คืน`,
            amount: Number(tr.total_accom)
        })
    }
    const privateCompTotal = privateVehicles.reduce((s: number, v: any) => s + Number(v.compensation || 0), 0)
    if (privateCompTotal > 0) {
        expenseLines.push({
            label: `เงินชดเชยในการใช้พาหนะส่วนตัวในการเดินทางไปราชการ ระยะทางไป-กลับ ${Number(tr.distance_km || 0).toLocaleString('th-TH')} ก.ม. จำนวน ${privateVehicles.length} คัน`,
            amount: privateCompTotal
        })
    }
    const govFuelTotal = hasGovVehicle ? govVehicles.reduce((s: number, g: any) => s + Number(g.fuel_estimate || 0), 0) : 0
    if (govFuelTotal > 0) {
        expenseLines.push({
            label: `ค่าน้ำมันเชื้อเพลิงรถยนต์ส่วนกลาง จำนวน ${govVehicles.length} คัน`,
            amount: govFuelTotal
        })
    }
    const otherTransport = Math.max(0, Number(tr.total_transport || 0) - privateCompTotal - govFuelTotal)
    if (otherTransport > 0) {
        expenseLines.push({
            label: `ค่าพาหนะเดินทาง (รถโดยสาร / รถรับจ้าง / รถไฟ / เครื่องบิน)`,
            amount: otherTransport
        })
    }

    const memoSubject = hasPrivateVehicle
        ? 'ขออนุมัติไปราชการ และขออนุญาตใช้พาหนะส่วนตัวในการเดินทางไปราชการ'
        : 'ขออนุมัติไปราชการ และขออนุมัติค่าใช้จ่าย'

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        paddingTop: '22mm',
        paddingBottom: '18mm',
        paddingLeft: '28mm',
        paddingRight: '20mm',
        fontSize: '14.5pt',
        lineHeight: 1.15
    }

    const oneWayKm = Number(tr.distance_km || 0) / 2
    const grandTotal = Number(tr.grand_total || 0)
    const loanAmount = Number(loan?.loan_amount || grandTotal)

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>
            <div className="max-w-[210mm] mx-auto mb-6 bg-[#002B49] border border-teal-500/60 rounded-xl p-4 text-white shadow-xl print:hidden space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                        <h1 className="font-bold text-base text-[#98FB98]">ชุดเอกสารขออนุมัติเดินทางไปราชการ</h1>
                        <p className="text-xs text-gray-300">{tr.training_title}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/smartschool/travel/new?id=${travelId}`} className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs flex items-center gap-1">
                            <Settings2 className="w-4 h-4" /> แก้ไขข้อมูล
                        </Link>
                        <button type="button" onClick={() => setUseThaiNumFont(p => !p)} className={`px-3 py-2 rounded-lg text-xs font-bold border ${useThaiNumFont ? 'bg-amber-600 text-white border-amber-300' : 'bg-[#0B1528] text-teal-300 border-teal-500/50'}`}>
                            ฟอนต์: {useThaiNumFont ? 'TH SarabunIT๙ (เลขไทย)' : 'TH SarabunPSK (เลขอารบิก)'}
                        </button>
                        <button onClick={() => window.print()} className="px-5 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow">
                            <Printer className="w-4 h-4" /> พิมพ์ / บันทึก PDF
                        </button>
                    </div>
                </div>

                {/* เลือกชุดเอกสาร */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-700 text-xs">
                    <button onClick={() => setSelectedDocs(p => ({ ...p, memo: !p.memo }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.memo ? 'bg-[#008080] border-[#98FB98] text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                        {selectedDocs.memo ? <CheckSquare className="w-3.5 h-3.5 text-[#98FB98]" /> : <Square className="w-3.5 h-3.5" />}
                        1. บันทึกขออนุมัติไปราชการ {travelers.length >= 3 ? '(+บัญชีรายชื่อ)' : ''}
                    </button>
                    {loan && (
                        <button onClick={() => setSelectedDocs(p => ({ ...p, loan: !p.loan }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.loan ? 'bg-amber-600 border-amber-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                            {selectedDocs.loan ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            2. สัญญาเงินยืม ({loan.loan_no})
                        </button>
                    )}
                    {(tr.map_image_data || Number(tr.distance_km) > 0) && (
                        <button onClick={() => setSelectedDocs(p => ({ ...p, mapCert: !p.mapCert }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.mapCert ? 'bg-emerald-700 border-emerald-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                            {selectedDocs.mapCert ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            3. แผนที่รับรองระยะทาง
                        </button>
                    )}
                    {hasGovVehicle && (
                        <button onClick={() => setSelectedDocs(p => ({ ...p, govCar: !p.govCar }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.govCar ? 'bg-blue-700 border-blue-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                            {selectedDocs.govCar ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            4. ขออนุญาตใช้รถส่วนกลาง
                        </button>
                    )}
                </div>

                {/* แถบจัดการวันที่ลงนาม (กึ่งอัตโนมัติ / อัตโนมัติ / อิสระ) */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700 text-xs">
                    <span className="text-teal-300 font-bold">จัดการวันที่ลงนาม:</span>
                    <button type="button" onClick={() => applyDateMode('SEMI_AUTO')} className={`px-3 py-1 rounded-lg border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        กึ่งอัตโนมัติ (........ / เดือน / ปี)
                    </button>
                    <button type="button" onClick={() => applyDateMode('FULL_AUTO')} className={`px-3 py-1 rounded-lg border font-bold ${dateMode === 'FULL_AUTO' ? 'bg-teal-600 border-teal-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        เติมวันที่เต็มอัตโนมัติ
                    </button>
                    <button type="button" onClick={() => applyDateMode('BLANK')} className={`px-3 py-1 rounded-lg border font-bold ${dateMode === 'BLANK' ? 'bg-teal-600 border-teal-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        เว้นจุดประทั้งหมด
                    </button>
                    <span className="text-amber-300 text-[11px] ml-auto">* คลิกที่วันที่บนหน้า A4 เพื่อพิมพ์แก้ไขอิสระได้ทุกจุด</span>
                </div>
            </div>

            {/* ===================================================================== */}
            {/* === ฉบับที่ 1: บันทึกข้อความขออนุมัติไปราชการ === */}
            {/* ===================================================================== */}
            {selectedDocs.memo && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                    <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div className="space-y-0.5 mb-2">
                        <div><span className="font-bold text-[18pt] mr-3">ส่วนราชการ</span>{schoolName} &nbsp;{affiliation}</div>
                        <div className="flex justify-between">
                            <div><span className="font-bold text-[18pt] mr-3">ที่</span>{tr.doc_no || '........................'}</div>
                            <div className="w-[50%]"><span className="font-bold text-[18pt] mr-3">วันที่</span>{toThaiDate(tr.doc_date)}</div>
                        </div>
                        <div><span className="font-bold text-[18pt] mr-3">เรื่อง</span>{memoSubject}</div>
                        <div><span className="font-bold text-[18pt] mr-3">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="text-justify mb-2" style={{ textIndent: '2.5cm' }}>
                        ตามหนังสือ/คำสั่ง {tr.ref_agency || 'หน่วยงานต้นสังกัด'} ที่ {tr.ref_doc_no || '................'} ลงวันที่ {toThaiDate(tr.ref_doc_date)} เรื่อง <span className="font-bold">{tr.training_title}</span> จัดขึ้นระหว่างวันที่ {toThaiDate(tr.event_start_date)} ถึงวันที่ {toThaiDate(tr.event_end_date)} ณ {tr.venue || '-'} {tr.province ? `จังหวัด${tr.province}` : ''} นั้น <span className="font-bold">ในการนี้ จึงขออนุมัติและขออนุญาต ดังนี้</span>
                    </div>

                    <div className="pl-6 space-y-1.5 mb-2 text-justify">
                        <div>
                            {travelers.length >= 3 ? (
                                <>
                                    <span className="font-bold">1. ข้าพเจ้า {requesterName}</span> ตำแหน่ง {requesterPos}{requesterRole ? ` ปฏิบัติหน้าที่ ${requesterRole}` : ''} <span className="font-bold">และคณะ รวม {travelers.length} คน</span> ดังรายชื่อบัญชีรายละเอียดแนบท้าย ขออนุมัติเดินทางไปราชการ
                                </>
                            ) : travelers.length === 2 ? (
                                <>
                                    <span className="font-bold">1. ข้าพเจ้า {travelers[0].full_name}</span> ตำแหน่ง {travelers[0].position || 'ครู'}{requesterRole ? ` ปฏิบัติหน้าที่ ${requesterRole}` : ''} พร้อมด้วย <span className="font-bold">{travelers[1].full_name}</span> ตำแหน่ง {travelers[1].position || 'ครู'} (รวม 2 คน) ขออนุมัติเดินทางไปราชการ
                                </>
                            ) : (
                                <>
                                    <span className="font-bold">1. ข้าพเจ้า {travelers[0]?.full_name || requesterName}</span> ตำแหน่ง {travelers[0]?.position || requesterPos}{requesterRole ? ` ปฏิบัติหน้าที่ ${requesterRole}` : ''} ขออนุมัติเดินทางไปราชการ
                                </>
                            )}{' '}
                            ตามรายละเอียดข้างต้น ระหว่างวันที่ {toThaiDate(tr.depart_datetime)} เวลา {toThaiTime(tr.depart_datetime)} ถึงวันที่ {toThaiDate(tr.return_datetime)} เวลา {toThaiTime(tr.return_datetime)} รวมระยะเวลา {tr.per_diem_days} วัน ({tr.total_hours} ชั่วโมง{isOvernight ? ` / พักค้างคืน ${tr.nights} คืน` : ''})
                            {tr.is_advance_travel && <> โดยขออนุมัติเดินทางล่วงหน้าเนื่องจาก {tr.advance_travel_reason}</>}
                            {tr.has_leave_before_after && <> (มีการขอลา: {tr.leave_details})</>}
                        </div>

                        {totalVehicleCount > 0 && (
                            <div>
                                <span className="font-bold">2. ขออนุญาตใช้พาหนะในการเดินทางไปราชการ</span> เนื่องจาก {privateVehicles[0]?.reason || 'ความสะดวก รวดเร็ว และประหยัดค่าใช้จ่ายของทางราชการ'} รวมรถที่ขออนุญาตใช้จำนวน <span className="font-bold">{totalVehicleCount} คัน</span> ดังนี้
                                <div className="pl-5 space-y-0.5 mt-0.5">
                                    {hasPrivateVehicle && (
                                        <>
                                            <div className="underline">พาหนะส่วนตัวในการเดินทางไปราชการ</div>
                                            {privateVehicles.map((v: any, i: number) => (
                                                <div key={i}>
                                                    - {v.vehicle_subtype === 'PRIVATE_MOTO' ? 'รถจักรยานยนต์' : 'รถยนต์'}ยี่ห้อ <span className="font-bold">{v.brand || '-'}</span> หมายเลขทะเบียน <span className="font-bold">{v.plate || '-'}</span> ผู้ครอบครอง <span className="font-bold">{v.owner_name || '-'}</span>
                                                </div>
                                            ))}
                                        </>
                                    )}
                                    {hasGovVehicle && (
                                        <>
                                            <div className="underline mt-0.5">รถยนต์ส่วนกลาง (รถราชการ)</div>
                                            {govVehicles.map((g: any, i: number) => (
                                                <div key={i}>
                                                    - รถยนต์ส่วนกลาง {g.vehicle_name || ''} หมายเลขทะเบียน <span className="font-bold">{g.plate || '-'}</span> ขออนุมัติให้ <span className="font-bold">{g.driver_name || '........................'}</span> เป็นพนักงานขับรถ
                                                </div>
                                            ))}
                                        </>
                                    )}
                                </div>
                            </div>
                        )}

                        <div>
                            <span className="font-bold">{totalVehicleCount > 0 ? '3' : '2'}. ขออนุมัติเบิกค่าใช้จ่ายในการเดินทางไปราชการ</span> จากเงิน <span className="font-bold">{tr.fund_type}</span> สำหรับผู้เดินทาง {travelers.length} คน รายละเอียดดังนี้
                            {expenseLines.length > 0 && (
                                <div className="pl-5 mt-1 space-y-0.5">
                                    {expenseLines.map((line, i) => (
                                        <div key={i} className="flex justify-between gap-2">
                                            <span>{i + 1}. {line.label}</span>
                                            <span className="whitespace-nowrap font-bold">เป็นเงิน {line.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>
                                        </div>
                                    ))}
                                    <div className="font-bold pt-1 border-t border-black flex justify-between">
                                        <span>รวมเป็นเงินทั้งสิ้น ({ThaiBahtText(grandTotal)})</span>
                                        <span>{grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="mb-1" style={{ textIndent: '2.5cm' }}>จึงเรียนมาเพื่อโปรดพิจารณา</div>
                    <div className="mb-3 space-y-0.5" style={{ paddingLeft: '2.5cm' }}>
                        <div>1. อนุมัติการเดินทางไปราชการ</div>
                        {totalVehicleCount > 0 && <div>2. อนุญาตการใช้พาหนะในการเดินทางไปราชการ</div>}
                        <div>{totalVehicleCount > 0 ? '3' : '2'}. อนุมัติค่าใช้จ่ายในการเดินทางไปราชการ {loan ? `(พร้อมสัญญาการยืมเงินเลขที่ ${loan.loan_no})` : ''}</div>
                    </div>

                    <div className="text-center mb-4" style={{ paddingLeft: '45%' }}>
                        <p className="mb-3">ลงชื่อ .............................................</p>
                        <p>({requesterName})</p>
                        <p>{requesterPos}{requesterRole ? ` / ${requesterRole}` : ''}</p>
                    </div>

                    {/* ส่วนลงความเห็นตามสายงาน (3 แถว x 2 คอลัมน์ + แก้ไขวันที่ได้ทุกจุด) */}
                    <div className="border-t border-black pt-2 text-[13.5pt] space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="text-center">
                                <p className="text-left pl-4">เห็นควรอนุญาต/อนุมัติ</p>
                                <p className="mt-5">ลงชื่อ .................................... หัวหน้างาน</p>
                                <p>{renderEditableDate('memo_head')}</p>
                            </div>
                            <div className="text-center">
                                <p className="text-left pl-4">เห็นควรอนุญาต/อนุมัติ</p>
                                <p className="mt-5">ลงชื่อ .................................... รองผู้อำนวยการ</p>
                                <p>{renderEditableDate('memo_deputy')}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 border-t border-gray-400 pt-2">
                            <div className="text-center">
                                <p className="text-left pl-4 font-bold">เรียน ผู้อำนวยการ</p>
                                <p className="text-left pl-4 font-bold">เห็นควรอนุญาต/อนุมัติ</p>
                                <p className="mt-5">ลงชื่อ .............................................</p>
                                <p>({planningHeadName})</p>
                                <p>หัวหน้างานแผนงาน</p>
                                <p>{renderEditableDate('memo_plan')}</p>
                            </div>
                            <div className="text-center">
                                <p className="text-left pl-4">&nbsp;</p>
                                <p className="text-left pl-4">เห็นควรอนุญาต/อนุมัติ</p>
                                <p className="mt-5">ลงชื่อ .............................................</p>
                                <p>({budgetGroupHeadName})</p>
                                <p>หัวหน้ากลุ่มบริหารงบประมาณ</p>
                                <p>{renderEditableDate('memo_budget_head')}</p>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4 border-t border-gray-400 pt-2">
                            <div className="text-center">
                                <p className="text-left pl-4">เห็นควรอนุญาต/อนุมัติ</p>
                                <p className="mt-5">ลงชื่อ .............................................</p>
                                <p>({deputyBudgetName})</p>
                                <p>รองผู้อำนวยการกลุ่มบริหารงบประมาณ</p>
                                <p>{renderEditableDate('memo_budget_deputy')}</p>
                            </div>
                            <div className="text-center">
                                <p className="font-bold">อนุญาต / อนุมัติ</p>
                                <p className="mt-5">ลงชื่อ .............................................</p>
                                <p>({directorName})</p>
                                <p>ผู้อำนวยการ{schoolName}</p>
                                <p>{renderEditableDate('memo_director')}</p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* === ฉบับที่ 1.1: บัญชีรายละเอียดรายชื่อผู้เดินทางไปราชการ (แนบท้ายเมื่อ >= 3 คน) === */}
            {selectedDocs.memo && travelers.length >= 3 && (() => {
                const showAccom = isOvernight && Number(tr.total_accom || 0) > 0
                const showReg = Number(tr.total_reg_fee || 0) > 0
                const sumPerDiem = travelers.reduce((s: number, t: any) => s + Number(t.per_diem_amount || 0), 0)
                const sumTransport = travelers.reduce((s: number, t: any) => s + Number(t.transport_amount || 0), 0)
                const sumAccom = travelers.reduce((s: number, t: any) => s + (isOvernight ? Number(t.accom_amount || 0) : 0), 0)
                const sumReg = travelers.reduce((s: number, t: any) => s + Number(t.reg_fee || 0), 0)
                const sumAll = sumPerDiem + sumTransport + sumAccom + sumReg

                return (
                    <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                        <div className="text-center font-bold text-[17pt] mb-1">บัญชีรายละเอียดรายชื่อผู้เดินทางไปราชการ</div>
                        <div className="text-center text-[15pt] mb-1">เรื่อง {tr.training_title}</div>
                        <div className="text-center text-[14.5pt] mb-4">
                            ณ {tr.venue || '-'} {tr.province ? `จังหวัด${tr.province}` : ''} &nbsp;ระหว่างวันที่ {toThaiDate(tr.event_start_date)} ถึงวันที่ {toThaiDate(tr.event_end_date)}
                        </div>

                        <table className="w-full border-collapse border border-black text-[13.5pt] mb-6">
                            <thead>
                                <tr className="text-center font-bold">
                                    <th className="border border-black py-1 w-10">ลำดับ</th>
                                    <th className="border border-black py-1">รายชื่อ</th>
                                    <th className="border border-black py-1">ตำแหน่ง</th>
                                    <th className="border border-black py-1 w-20">ค่าเบี้ยเลี้ยง</th>
                                    <th className="border border-black py-1 w-20">ค่าพาหนะ</th>
                                    {showAccom && <th className="border border-black py-1 w-20">ค่าเช่าที่พัก</th>}
                                    {showReg && <th className="border border-black py-1 w-20">ค่าลงทะเบียน</th>}
                                    <th className="border border-black py-1 w-24">รวมเป็นเงิน</th>
                                </tr>
                            </thead>
                            <tbody>
                                {travelers.map((t: any, i: number) => {
                                    const accomVal = isOvernight ? Number(t.accom_amount || 0) : 0
                                    const rowSum = Number(t.per_diem_amount || 0) + Number(t.transport_amount || 0) + accomVal + Number(t.reg_fee || 0)
                                    return (
                                        <tr key={i}>
                                            <td className="border border-black py-0.5 text-center">{i + 1}</td>
                                            <td className="border border-black py-0.5 px-1.5">{t.full_name}</td>
                                            <td className="border border-black py-0.5 px-1.5">{t.position || 'ครู'}</td>
                                            <td className="border border-black py-0.5 px-1 text-right">{Number(t.per_diem_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                            <td className="border border-black py-0.5 px-1 text-right">{Number(t.transport_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                            {showAccom && <td className="border border-black py-0.5 px-1 text-right">{accomVal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>}
                                            {showReg && <td className="border border-black py-0.5 px-1 text-right">{Number(t.reg_fee || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>}
                                            <td className="border border-black py-0.5 px-1 text-right font-bold">{rowSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    )
                                })}
                                <tr className="font-bold">
                                    <td colSpan={3} className="border border-black py-1 px-2 text-right">รวมเป็นเงินทั้งสิ้น ({ThaiBahtText(sumAll)})</td>
                                    <td className="border border-black py-1 px-1 text-right">{sumPerDiem.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    <td className="border border-black py-1 px-1 text-right">{sumTransport.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    {showAccom && <td className="border border-black py-1 px-1 text-right">{sumAccom.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>}
                                    {showReg && <td className="border border-black py-1 px-1 text-right">{sumReg.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>}
                                    <td className="border border-black py-1 px-1 text-right">{sumAll.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                </tr>
                            </tbody>
                        </table>

                        <div className="mt-8 flex justify-end pr-6">
                            <div className="flex items-start">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '4.6cm' }}>
                                    <div>..............................................</div>
                                    <div className="whitespace-nowrap">({requesterName})</div>
                                    <div className="whitespace-nowrap">{requesterPos}</div>
                                </div>
                                <span className="ml-1 whitespace-nowrap">ผู้ขออนุมัติ</span>
                            </div>
                        </div>
                    </div>
                )
            })()}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 2: สัญญาการยืมเงิน (แบบ 8500) === */}
            {/* ===================================================================== */}
            {loan && selectedDocs.loan && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={{ ...pageStyle, fontSize: '14.5pt' }}>
                    <div className="text-right text-[14pt] font-bold mb-1">แบบ 8500</div>

                    <div className="flex justify-between items-start mb-2">
                        <div className="w-1/4" />
                        <div className="w-2/4 text-center font-bold text-[19pt]">สัญญาการยืมเงิน</div>
                        <div className="w-1/4 text-right text-[14pt] space-y-0.5">
                            <div>เลขที่ <span className="font-bold underline">{loan.loan_no}</span></div>
                            <div>วันครบกำหนดส่งใช้คืน <span className="font-bold">{toThaiDate(loan.due_date, true)}</span></div>
                        </div>
                    </div>

                    <div className="font-bold mb-1">ยื่นต่อ &nbsp;&nbsp; เจ้าหน้าที่การเงิน</div>
                    <div className="text-justify mb-2" style={{ textIndent: '1.8cm' }}>
                        ข้าพเจ้า <span className="font-bold">{loan.borrower_name}</span> ตำแหน่ง {loan.borrower_position || 'ครู'} {schoolName} มีความประสงค์ขอยืมเงินจาก {schoolName} เพื่อเป็นค่าใช้จ่ายในการเดินทางไปราชการ กิจกรรม{tr.training_title} ระหว่างวันที่ {toThaiDate(tr.event_start_date)} ถึงวันที่ {toThaiDate(tr.event_end_date)} มีรายละเอียดดังนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[14pt] mb-3">
                        <tbody>
                            {expenseLines.map((line, i) => (
                                <tr key={i}>
                                    <td className="border border-black border-r-0 py-1 px-2">{i + 1}. {line.label}</td>
                                    <td className="border border-black border-l-0 py-1 px-2 w-20 text-right whitespace-nowrap">เป็นเงิน</td>
                                    <td className="border border-black py-1 px-2 w-28 text-right">{line.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                </tr>
                            ))}
                            <tr className="font-bold">
                                <td colSpan={2} className="border border-black py-1 px-2 text-right">
                                    รวม เป็นเงินทั้งสิ้น ({ThaiBahtText(loanAmount)})
                                </td>
                                <td className="border border-black py-1 px-2 text-right">
                                    {loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="text-justify mb-4" style={{ textIndent: '1.8cm' }}>
                        ข้าพเจ้าสัญญาว่าจะปฏิบัติตามระเบียบของทางราชการทุกประการ และจะนำใบสำคัญคู่จ่ายที่ถูกต้อง พร้อมทั้งเงินเหลือจ่าย(ถ้ามี) ส่งใช้คืนภายในกำหนดไว้ในระเบียบการเบิกจ่ายเงินจากคลัง คือภายใน 15 วัน นับแต่วันกลับมาถึง ถ้าข้าพเจ้าไม่ส่งตามกำหนด ข้าพเจ้ายินยอมให้หักเงินเดือน ค่าจ้าง เบี้ยหวัด บำเหน็จ บำนาญ หรือเงินอื่นใดที่ข้าพเจ้าจะพึงได้รับจากทางราชการ ชดใช้จำนวนเงินที่ยืมไปจนครบถ้วนได้ทันที
                    </div>

                    <div className="mt-8 mb-5 flex justify-center items-start gap-6">
                        <div className="flex items-start">
                            <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                            <div className="flex flex-col items-center text-center" style={{ width: '4.8cm' }}>
                                <div>................................................</div>
                                <div className="whitespace-nowrap">({loan.borrower_name})</div>
                            </div>
                            <span className="ml-1 whitespace-nowrap">ผู้ยืม</span>
                        </div>
                        {renderEditableDate('loan_borrower', '4.8cm', 'วันที่')}
                    </div>

                    <div className="border-t border-black pt-2 mb-5">
                        <div className="font-bold mb-1">เสนอ &nbsp;&nbsp; ผู้อำนวยการ{schoolName}</div>
                        <div className="text-justify mb-2" style={{ textIndent: '1.8cm' }}>
                            ได้ตรวจสอบแล้ว เห็นสมควรอนุมัติให้ยืม{(loan.fund_type || tr.fund_type || '').startsWith('เงิน') ? (loan.fund_type || tr.fund_type) : `เงิน${loan.fund_type || tr.fund_type}`} ตามใบยืมฉบับนี้ได้ จำนวน <span className="font-bold">{loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ({ThaiBahtText(loanAmount)})
                        </div>
                        <div className="mt-8 flex justify-center items-start gap-6">
                            <div className="flex items-start">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '4.8cm' }}>
                                    <div>................................................</div>
                                    <div className="whitespace-nowrap">({financeOfficerName})</div>
                                </div>
                                <span className="ml-1 whitespace-nowrap">เจ้าหน้าที่การเงิน</span>
                            </div>
                            {renderEditableDate('loan_finance', '4.2cm', 'วันที่')}
                        </div>
                    </div>

                    <div className="border-t border-black pt-2 mb-5">
                        <div className="text-center font-bold text-[16pt] mb-1">คำอนุมัติ</div>
                        <div className="text-justify mb-2" style={{ textIndent: '1.8cm' }}>
                            อนุมัติให้ยืมตามรายละเอียดและเงื่อนไขข้างต้นได้ เป็นเงิน <span className="font-bold">{loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ({ThaiBahtText(loanAmount)})
                        </div>
                        <div className="mt-8 flex justify-center items-start gap-6">
                            <div className="flex items-start">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อผู้อนุมัติ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '4.8cm' }}>
                                    <div>................................................</div>
                                    <div className="whitespace-nowrap">({directorName})</div>
                                    <div className="whitespace-nowrap">ผู้อำนวยการ{schoolName}</div>
                                </div>
                            </div>
                            {renderEditableDate('loan_director', '4.2cm', 'วันที่')}
                        </div>
                    </div>

                    <div className="border-t border-black pt-2">
                        <div className="text-center font-bold text-[16pt] mb-1">ใบรับเงิน</div>
                        <div className="text-justify mb-2" style={{ textIndent: '1.8cm' }}>
                            ได้รับเงินยืมจำนวน <span className="font-bold">{loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ({ThaiBahtText(loanAmount)}) ไปเป็นการถูกต้องแล้ว
                        </div>
                        <div className="mt-8 flex justify-center items-start gap-6">
                            <div className="flex items-start">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '4.8cm' }}>
                                    <div>................................................</div>
                                    <div className="whitespace-nowrap">({loan.borrower_name})</div>
                                </div>
                                <span className="ml-1 whitespace-nowrap">ผู้รับเงิน</span>
                            </div>
                            {renderEditableDate('loan_receiver', '4.2cm', 'วันที่')}
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 3: แผนที่แสดงเส้นทางและคำรับรองระยะทาง === */}
            {/* ===================================================================== */}
            {(tr.map_image_data || Number(tr.distance_km) > 0) && selectedDocs.mapCert && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                    <div className="text-center font-bold text-[18pt] mb-1">แผนที่แสดงเส้นทางและคำรับรองระยะทางในการเดินทางไปราชการ</div>
                    <div className="text-center text-[14.5pt] mb-4">ประกอบบันทึกขออนุมัติเดินทางไปราชการ เรื่อง {tr.training_title}</div>

                    {tr.map_image_data && (
                        <div className="border border-black p-2 mb-4 flex justify-center items-center bg-white">
                            <img src={tr.map_image_data} alt="แผนที่แสดงเส้นทาง" style={{ maxHeight: '10cm', maxWidth: '100%', objectFit: 'contain' }} />
                        </div>
                    )}

                    <div className="border border-black p-4 space-y-2 mb-6 text-[15pt]">
                        <div><span className="font-bold">ออกเดินทาง จาก:</span> {tr.origin_location || schoolName}</div>
                        <div><span className="font-bold">สถานที่ปฏิบัติราชการ:</span> {tr.venue || '-'} {tr.province ? `จังหวัด${tr.province}` : ''}</div>
                        <div><span className="font-bold">เส้นทางโดยสังเขป:</span> {tr.route_summary || 'เดินทางตามเส้นทางหลักจากต้นทางไปยังสถานที่ปฏิบัติราชการ'}</div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-400 font-bold text-center">
                            <div>ระยะทางเที่ยวไป: {oneWayKm.toLocaleString('th-TH')} กม.</div>
                            <div>ระยะทางเที่ยวกลับ: {oneWayKm.toLocaleString('th-TH')} กม.</div>
                            <div className="underline">รวมไป-กลับ: {Number(tr.distance_km || 0).toLocaleString('th-TH')} กม.</div>
                        </div>
                    </div>

                    <div className="indent-[2cm] text-justify mb-10">
                        ข้าพเจ้าขอรับรองว่าเส้นทางและระยะทางในการเดินทางไปราชการดังกล่าวข้างต้นเป็นความจริงทุกประการ เพื่อใช้เป็นหลักฐานประกอบการขออนุญาตใช้พาหนะและการเบิกจ่ายค่าใช้จ่ายในการเดินทางไปราชการ
                    </div>

                    <div className="text-center" style={{ paddingLeft: '42%' }}>
                        <p className="mb-5">ลงชื่อ ............................................. ผู้ขออนุญาต / ผู้รับรอง</p>
                        <p>({requesterName})</p>
                        <p>วันที่ {toThaiDate(tr.doc_date, true)}</p>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 4: บันทึกข้อความขออนุญาตใช้รถยนต์ส่วนกลาง (รถราชการ) === */}
            {/* ===================================================================== */}
            {hasGovVehicle && selectedDocs.govCar && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0" style={pageStyle}>
                    <div className="relative flex items-end mb-4" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div className="space-y-1.5 mb-4">
                        <div><span className="font-bold text-[18pt] mr-3">ส่วนราชการ</span>{schoolName} &nbsp;{affiliation}</div>
                        <div className="flex justify-between">
                            <div><span className="font-bold text-[18pt] mr-3">ที่</span>{tr.doc_no || '........................'}</div>
                            <div className="w-[50%]"><span className="font-bold text-[18pt] mr-3">วันที่</span>{toThaiDate(tr.doc_date)}</div>
                        </div>
                        <div><span className="font-bold text-[18pt] mr-3">เรื่อง</span>ขออนุญาตใช้รถยนต์ส่วนกลาง (รถราชการ) เพื่อเดินทางไปปฏิบัติราชการ</div>
                        <div><span className="font-bold text-[18pt] mr-3">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="text-justify mb-4" style={{ textIndent: '2.5cm' }}>
                        ข้าพเจ้า {requesterName} พร้อมคณะรวม {travelers.length} คน มีความประสงค์ขออนุญาตใช้รถยนต์ส่วนกลางของโรงเรียน เพื่อเดินทางไปปฏิบัติราชการ เรื่อง <span className="font-bold">{tr.training_title}</span> ณ {tr.venue || '-'} {tr.province ? `จังหวัด${tr.province}` : ''} ตั้งแต่วันที่ {toThaiDate(tr.depart_datetime)} เวลา {toThaiTime(tr.depart_datetime)} ถึงวันที่ {toThaiDate(tr.return_datetime)} เวลา {toThaiTime(tr.return_datetime)} ระยะทางไป-กลับประมาณ {Number(tr.distance_km || 0).toLocaleString('th-TH')} กิโลเมตร โดยมีรายการรถที่ขออนุญาตใช้ดังนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[14pt] mb-4">
                        <thead>
                            <tr className="text-center font-bold">
                                <th className="border border-black py-1 w-10">ที่</th>
                                <th className="border border-black py-1">ชื่อรถ / ทะเบียน</th>
                                <th className="border border-black py-1 w-40">พนักงานขับรถ</th>
                                <th className="border border-black py-1 w-28">ค่าน้ำมัน</th>
                                <th className="border border-black py-1 w-32">การเบิกจ่าย</th>
                            </tr>
                        </thead>
                        <tbody>
                            {govVehicles.map((g: any, i: number) => (
                                <tr key={i}>
                                    <td className="border border-black py-1 text-center">{i + 1}</td>
                                    <td className="border border-black py-1 px-2">{g.vehicle_name || 'รถส่วนกลาง'} ({g.plate || '-'})</td>
                                    <td className="border border-black py-1 px-2">{g.driver_name || '-'}</td>
                                    <td className="border border-black py-1 px-2 text-right">{Number(g.fuel_estimate || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    <td className="border border-black py-1 text-center">{g.fuel_pay_mode === 'BILL' ? 'บิลน้ำมันหน่วยงาน' : 'ยืมเงินสด'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="mt-10 mb-6 flex justify-end pr-6">
                        <div className="flex items-start">
                            <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                            <div className="flex flex-col items-center text-center" style={{ width: '4.6cm' }}>
                                <div>..............................................</div>
                                <div className="whitespace-nowrap">({requesterName})</div>
                            </div>
                            <span className="ml-1 whitespace-nowrap">ผู้ขออนุญาต</span>
                        </div>
                    </div>

                    <div className="border-t border-black pt-3 space-y-6 text-[14pt]">
                        <div className="grid grid-cols-2 gap-6">
                            <div className="space-y-1">
                                <div className="font-bold">ความเห็น{transportHeadTitle}</div>
                                <div>( &nbsp; ) คิวรถว่าง และมีสภาพพร้อมใช้งาน เห็นควรอนุญาต</div>
                                <div>( &nbsp; ) ไม่พร้อมใช้งาน เนื่องจาก .................................</div>
                                <div className="mt-10 flex justify-center">
                                    <div className="flex items-start">
                                        <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                        <div className="flex flex-col items-center text-center" style={{ width: '4.6cm' }}>
                                            <div>..............................................</div>
                                            <div className="whitespace-nowrap">({transportHeadName})</div>
                                            <div className="whitespace-nowrap">{transportHeadTitle}</div>
                                            <div>{renderEditableDate('gov_transport_head')}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1">
                                <div className="font-bold">ความเห็นรองผู้อำนวยการกลุ่มบริหารทั่วไป</div>
                                <div>( &nbsp; ) เห็นควรอนุญาต</div>
                                <div>( &nbsp; ) อื่นๆ ........................................................</div>
                                <div className="mt-10 flex justify-center">
                                    <div className="flex items-start">
                                        <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                        <div className="flex flex-col items-center text-center" style={{ width: '4.6cm' }}>
                                            <div>..............................................</div>
                                            <div className="whitespace-nowrap">({deputyGeneralName})</div>
                                            <div className="whitespace-nowrap">รองผู้อำนวยการกลุ่มบริหารทั่วไป</div>
                                            <div>{renderEditableDate('gov_deputy_general')}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col items-center text-center pt-4">
                            <p className="font-bold mb-1">คำสั่งผู้อำนวยการโรงเรียน</p>
                            <p>( &nbsp; ) อนุมัติ &nbsp;&nbsp;&nbsp;&nbsp; ( &nbsp; ) ไม่อนุมัติ</p>
                            <div className="mt-10 flex items-start">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '5cm' }}>
                                    <div>..................................................</div>
                                    <div className="whitespace-nowrap">({directorName})</div>
                                    <div className="whitespace-nowrap">ผู้อำนวยการ{schoolName}</div>
                                    <div>{renderEditableDate('gov_director')}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}