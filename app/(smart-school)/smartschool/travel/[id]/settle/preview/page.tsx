'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, Settings2, CheckSquare, Square, ArrowLeft } from 'lucide-react'
import { getSettlementSetup } from '../../../actions'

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

export default function TravelSettlePreviewPage() {
    const params = useParams()
    const travelId = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [data, setData] = useState<any>(null)
    const [selectedDocs, setSelectedDocs] = useState({ part1: true, part2: true, bk111: true })

    const [dateMode, setDateMode] = useState<'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO'>('SEMI_AUTO')
    const [sigDates, setSigDates] = useState<Record<string, string>>({})
    // จัดการช่อง "วันเดือนปีที่รับ" ของแบบ 8708 ส่วนที่ 2
    const [p2DateMode, setP2DateMode] = useState<'AUTO' | 'BLANK'>('AUTO')
    const [p2DateOffset, setP2DateOffset] = useState<number>(0)

    const getShiftedThaiShortDate = (baseDateStr?: string | null, offsetDays = 0) => {
        if (!baseDateStr) return ''
        const d = new Date(baseDateStr)
        if (isNaN(d.getTime())) return ''
        d.setDate(d.getDate() + offsetDays)
        return toThaiDate(d.toISOString(), true)
    }

    const applyDateMode = (mode: 'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO', baseDate?: string | null) => {
        setDateMode(mode)
        const d = baseDate || data?.settlement?.settle_date || new Date().toISOString().split('T')[0]
        const val =
            mode === 'BLANK'
                ? '........../........../..........'
                : mode === 'SEMI_AUTO'
                    ? toThaiMonthYear(d)
                    : toThaiDate(d, true)

        setSigDates({
            p1_requester: val,
            p1_finance: val,
            p1_director: val,
            p2_payer: val,
            bk111_requester: val
        })
    }

    useEffect(() => {
        const load = async () => {
            if (!travelId) return
            try {
                const res = await getSettlementSetup(travelId)
                if (res.success && res.data) {
                    setData(res.data)
                    applyDateMode('SEMI_AUTO', res.data.settlement?.settle_date)
                }
            } finally {
                setIsLoading(false)
            }
        }
        load()
    }, [travelId])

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

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังจัดเตรียมเอกสารแบบ 8708 &amp; บก.111...</div>
    if (!data?.settlement) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white flex flex-col justify-center items-center gap-3">
                <p>ยังไม่มีข้อมูลการเบิกจ่ายจริงสำหรับคำขอนี้</p>
                <Link href={`/smartschool/travel/${travelId}/settle`} className="px-4 py-2 bg-[#008080] rounded-lg text-xs font-bold">
                    ไปหน้ากรอกข้อมูลแบบ 8708
                </Link>
            </div>
        )
    }

    const { school, employees = [], departments = [], travel: tr, loan, settlement: st } = data
    const schoolName = school?.name || 'โรงเรียน'
    const travelers = Array.isArray(st.actual_travelers) ? st.actual_travelers : []
    const extraExpenses = Array.isArray(st.extra_expenses) ? st.extra_expenses : []
    const bk111Items = Array.isArray(st.bk111_items) ? st.bk111_items : []
    const isGroupTravel = travelers.length >= 2

    const findEmp = (code?: string | null) => employees.find((x: any) => x.emp_code === code)
    const empFullName = (e: any) => e ? `${e.prefix || ''}${e.first_name} ${e.last_name}`.trim() : '........................................'

    const requesterEmp = findEmp(tr.requester_emp_code)
    const requesterName = empFullName(requesterEmp)
    const requesterPos = requesterEmp?.position_title || requesterEmp?.academic_standing || 'ครู'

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
    const financeOfficerName = empFullName(findEmpByKeywords(['เจ้าหน้าที่การเงิน', 'การเงิน']))
    // ผู้จ่ายเงินใน 8708 ส่วนที่ 2: ถ้าเป็นเงินยืม = ผู้ยืมเงิน / ถ้าไม่ได้ยืม = เจ้าหน้าที่การเงิน
    const payerName = loan ? (loan.borrower_name || requesterName) : financeOfficerName
    const payerPosition = loan ? (loan.borrower_position || requesterPos) : 'เจ้าหน้าที่การเงิน'
    const p2ReceiveDateText = p2DateMode === 'AUTO' ? getShiftedThaiShortDate(st.settle_date, p2DateOffset) : ''

    const eligibleTotal = Number(st.eligible_grand_total || 0)
    const claimedAmount = st.is_partial_claim ? Number(st.claimed_amount || 0) : eligibleTotal
    const loanAmount = Number(st.loan_amount || 0)
    const diffAmount = Number(st.diff_amount || 0)
    const bk111Total = bk111Items.reduce((s: number, it: any) => s + Number(it.amount || 0), 0)

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        paddingTop: '18mm',
        paddingBottom: '16mm',
        paddingLeft: '22mm',
        paddingRight: '18mm',
        fontSize: '14pt',
        lineHeight: 1.15
    }
    const landscapePageStyle = {
        ...pageStyle,
        paddingTop: '14mm',
        paddingBottom: '14mm',
        paddingLeft: '16mm',
        paddingRight: '16mm',
        fontSize: '14pt'
    }
    const chk = (cond: boolean) => (cond ? '☑' : '☐')

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <div className="max-w-[210mm] mx-auto mb-6 bg-[#002B49] border border-teal-500/60 rounded-xl p-4 text-white shadow-xl print:hidden space-y-3">

                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                        <Link href="/smartschool/travel" className="text-[11px] text-teal-300 hover:underline flex items-center gap-1 mb-0.5">
                            <ArrowLeft className="w-3 h-3" /> กลับทะเบียนคำขอไปราชการ
                        </Link>
                        <h1 className="font-bold text-base text-[#98FB98]">ชุดเอกสารเบิกค่าใช้จ่ายในการเดินทางไปราชการ (แบบ 8708 &amp; บก.111)</h1>
                        <p className="text-xs text-gray-300">{tr.training_title}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/smartschool/travel/${travelId}/settle`} className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs flex items-center gap-1">
                            <Settings2 className="w-4 h-4" /> แก้ไขยอดเบิก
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
                    <button onClick={() => setSelectedDocs(p => ({ ...p, part1: !p.part1 }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.part1 ? 'bg-[#008080] border-[#98FB98] text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                        {selectedDocs.part1 ? <CheckSquare className="w-3.5 h-3.5 text-[#98FB98]" /> : <Square className="w-3.5 h-3.5" />}
                        1. แบบ 8708 ส่วนที่ 1
                    </button>
                    {isGroupTravel && (
                        <button onClick={() => setSelectedDocs(p => ({ ...p, part2: !p.part2 }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.part2 ? 'bg-emerald-700 border-emerald-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                            {selectedDocs.part2 ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            2. แบบ 8708 ส่วนที่ 2 (หลักฐานการจ่าย {travelers.length} คน)
                        </button>
                    )}
                    {bk111Items.length > 0 && (
                        <button onClick={() => setSelectedDocs(p => ({ ...p, bk111: !p.bk111 }))} className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs.bk111 ? 'bg-blue-700 border-blue-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}>
                            {selectedDocs.bk111 ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            3. แบบ บก.111 ({bk111Items.length} รายการ)
                        </button>
                    )}
                </div>

                {/* แถบจัดการวันที่ */}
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
                {/* แถบจัดการวันที่รับเงินใน 8708 ส่วนที่ 2 */}
                {isGroupTravel && selectedDocs.part2 && (
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700 text-xs">
                        <span className="text-emerald-300 font-bold">วันเดือนปีที่รับ (8708 ส่วนที่ 2):</span>
                        <button
                            type="button"
                            onClick={() => setP2DateMode(p => p === 'AUTO' ? 'BLANK' : 'AUTO')}
                            className={`px-3 py-1 rounded-lg border font-bold ${p2DateMode === 'AUTO' ? 'bg-emerald-700 border-emerald-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}
                        >
                            {p2DateMode === 'AUTO' ? 'ระบุวันที่รับเงินอัตโนมัติ' : 'เว้นว่าง (ให้ผู้รับกรอกเอง)'}
                        </button>

                        {p2DateMode === 'AUTO' && (
                            <div className="flex items-center gap-1 bg-[#0B1528] border border-emerald-500/50 rounded-lg px-2 py-0.5">
                                <button
                                    type="button"
                                    onClick={() => setP2DateOffset(d => d - 1)}
                                    className="px-2 py-0.5 bg-gray-700 hover:bg-gray-600 rounded font-bold text-white"
                                    title="ถอยหลัง 1 วัน"
                                >
                                    −
                                </button>
                                <span className="px-2 text-emerald-200 font-bold min-w-[95px] text-center">
                                    {p2ReceiveDateText}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setP2DateOffset(d => d + 1)}
                                    className="px-2 py-0.5 bg-gray-700 hover:bg-gray-600 rounded font-bold text-white"
                                    title="เดินหน้า 1 วัน"
                                >
                                    +
                                </button>
                                {p2DateOffset !== 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setP2DateOffset(0)}
                                        className="ml-1 text-[10px] text-amber-300 hover:underline"
                                    >
                                        รีเซ็ต
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* ===================================================================== */}
            {/* === ฉบับที่ 1: แบบ 8708 ส่วนที่ 1 (ใบเบิกค่าใช้จ่ายในการเดินทางไปราชการ) === */}
            {/* ===================================================================== */}
            {selectedDocs.part1 && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                    <div className="flex justify-between items-start mb-1">
                        <div className="text-[13pt]">{loan ? `สัญญาเงินยืมเลขที่ ${loan.loan_no}` : ''}</div>
                        <div className="text-right font-bold text-[14pt]">แบบ 8708</div>
                    </div>

                    <div className="text-center font-bold text-[18pt] mb-1">ใบเบิกค่าใช้จ่ายในการเดินทางไปราชการ</div>
                    <div className="text-right text-[14pt] mb-2">
                        <div>ที่ทำการ {schoolName}</div>
                        <div>วันที่ {toThaiDate(st.settle_date)}</div>
                    </div>

                    <div className="space-y-0.5 mb-2">
                        <div><span className="font-bold mr-2">เรื่อง</span>ขออนุมัติเบิกค่าใช้จ่ายในการเดินทางไปราชการ</div>
                        <div><span className="font-bold mr-2">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="text-justify mb-1.5" style={{ textIndent: '1.8cm' }}>
                        ตามคำสั่ง/บันทึกที่ <span className="font-bold">{tr.doc_no || '................'}</span> ลงวันที่ {toThaiDate(tr.doc_date)} ได้อนุมัติให้ ข้าพเจ้า <span className="font-bold">{requesterName}</span> ตำแหน่ง {requesterPos} สังกัด {schoolName} {isGroupTravel ? `พร้อมด้วยคณะรวม ${travelers.length} คน` : ''} เดินทางไปปฏิบัติราชการ เรื่อง <span className="font-bold">{tr.training_title}</span> ณ {tr.venue || '-'} {tr.province ? `จังหวัด${tr.province}` : ''}
                    </div>

                    <div className="text-justify mb-1.5" style={{ textIndent: '1.8cm' }}>
                        ข้าพเจ้าได้ออกเดินทางจาก &nbsp;{chk(st.depart_from === 'HOME')} บ้านพัก &nbsp;{chk(st.depart_from === 'OFFICE')} สำนักงาน &nbsp;{chk(st.depart_from === 'THAILAND')} ประเทศไทย &nbsp;ตั้งแต่วันที่ {toThaiDate(st.actual_depart_datetime)} เวลา {toThaiTime(st.actual_depart_datetime)} และกลับถึง &nbsp;{chk(st.return_to === 'HOME')} บ้านพัก &nbsp;{chk(st.return_to === 'OFFICE')} สำนักงาน &nbsp;{chk(st.return_to === 'THAILAND')} ประเทศไทย &nbsp;วันที่ {toThaiDate(st.actual_return_datetime)} เวลา {toThaiTime(st.actual_return_datetime)} รวมเวลาไปราชการครั้งนี้ <span className="font-bold">{st.actual_days} วัน {st.actual_hours} ชั่วโมง</span>
                    </div>

                    <div className="mb-1.5" style={{ textIndent: '1.8cm' }}>
                        ข้าพเจ้าขอเบิกค่าใช้จ่ายในการเดินทางไปราชการสำหรับ &nbsp;{chk(true)} ข้าพเจ้า &nbsp;&nbsp;{chk(isGroupTravel)} คณะเดินทาง ดังนี้
                    </div>

                    {/* ตารางสรุป 4 หมวด */}
                    <table className="w-full border-collapse border border-black text-[13.5pt] mb-2">
                        <thead>
                            <tr className="text-center font-bold">
                                <th className="border border-black py-1 w-10">ที่</th>
                                <th className="border border-black py-1">รายการค่าใช้จ่าย</th>
                                <th className="border border-black py-1 w-32">จำนวนเงิน (บาท)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="border border-black py-0.5 text-center">1</td>
                                <td className="border border-black py-0.5 px-2">ค่าเบี้ยเลี้ยงเดินทาง ({st.actual_days} วัน)</td>
                                <td className="border border-black py-0.5 px-2 text-right">{Number(st.total_per_diem || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                            <tr>
                                <td className="border border-black py-0.5 text-center">2</td>
                                <td className="border border-black py-0.5 px-2">ค่าเช่าที่พัก ({st.actual_nights} คืน)</td>
                                <td className="border border-black py-0.5 px-2 text-right">{Number(st.total_accom || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                            <tr>
                                <td className="border border-black py-0.5 text-center">3</td>
                                <td className="border border-black py-0.5 px-2">ค่าพาหนะเดินทาง</td>
                                <td className="border border-black py-0.5 px-2 text-right">{Number(st.total_transport || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                            <tr>
                                <td className="border border-black py-0.5 text-center">4</td>
                                <td className="border border-black py-0.5 px-2">
                                    ค่าใช้จ่ายอื่น {extraExpenses.length > 0 ? `(${extraExpenses.map((e: any) => e.label).join(', ')})` : ''}
                                </td>
                                <td className="border border-black py-0.5 px-2 text-right">{Number(st.total_other || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                            <tr className="font-bold">
                                <td colSpan={2} className="border border-black py-1 px-2 text-right">
                                    รวมเงินทั้งสิ้นตามสิทธิ์ ({ThaiBahtText(eligibleTotal)})
                                </td>
                                <td className="border border-black py-1 px-2 text-right">
                                    {eligibleTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    {/* กรณีขอเบิกต่ำกว่าสิทธิ์ (งบประมาณโรงเรียนจำกัด) */}
                    {st.is_partial_claim && (
                        <div className="font-bold text-[14.5pt] mb-2 px-2 py-1 border border-black bg-gray-50 text-center">
                            โดยขอเบิกเพียง {claimedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(claimedAmount)})
                        </div>
                    )}

                    <div className="text-justify mb-3" style={{ textIndent: '1.8cm' }}>
                        ข้าพเจ้าขอรับรองว่ารายการที่กล่าวมาข้างต้นเป็นความจริง และหลักฐานการจ่ายที่ส่งมาด้วยจำนวน <span className="font-bold">{st.receipt_count || 0}</span> ฉบับ รวมทั้งจำนวนเงินที่ขอเบิกถูกต้องตามกฎหมายทุกประการ
                    </div>

                    <div className="flex justify-end pr-4 mb-4">
                        <div className="text-center" style={{ width: '6.5cm' }}>
                            <div>ลงชื่อ ............................................. ผู้ขอรับเงิน</div>
                            <div>({requesterName})</div>
                            <div>ตำแหน่ง {requesterPos}</div>
                            <div>{renderEditableDate('p1_requester', '4cm', 'วันที่')}</div>
                        </div>
                    </div>

                    {/* ส่วนตรวจสอบของเจ้าหน้าที่การเงิน + สรุปหักเงินยืม */}
                    <div className="border-t border-black pt-2 mb-3">
                        <div className="text-justify mb-2" style={{ textIndent: '1.5cm' }}>
                            ได้ตรวจสอบหลักฐานการเบิกจ่ายเงินที่แนบถูกต้องแล้ว เห็นควรอนุมัติให้เบิกจ่ายได้เป็นเงิน <span className="font-bold">{claimedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ({ThaiBahtText(claimedAmount)})
                            {loan && (
                                <>
                                    {' '}หักเงินยืมตามสัญญาเลขที่ <span className="font-bold">{loan.loan_no}</span> จำนวน <span className="font-bold">{loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span>{' '}
                                    {diffAmount > 0
                                        ? <>คงเหลือขอเบิกเพิ่ม <span className="font-bold">{diffAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span></>
                                        : diffAmount < 0
                                            ? <>คงเหลือส่งคืนเงินยืม <span className="font-bold">{Math.abs(diffAmount).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span></>
                                            : <span className="font-bold">(ส่งใช้เงินยืมครบถ้วนพอดี)</span>}
                                </>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-4 pt-3">
                            <div className="text-center">
                                <div className="mb-1 font-bold">คำตรวจสอบเจ้าหน้าที่การเงิน</div>
                                <div className="mt-5">ลงชื่อ .............................................</div>
                                <div>({financeOfficerName})</div>
                                <div>เจ้าหน้าที่การเงิน</div>
                                <div>{renderEditableDate('p1_finance', '3.8cm', 'วันที่')}</div>
                            </div>
                            <div className="text-center">
                                <div className="mb-1 font-bold">คำอนุมัติผู้อำนวยการโรงเรียน</div>
                                <div>อนุมัติให้จ่ายได้ จำนวน <span className="font-bold">{claimedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span> บาท</div>
                                <div className="mt-4">ลงชื่อ .............................................</div>
                                <div>({directorName})</div>
                                <div>ผู้อำนวยการ{schoolName}</div>
                                <div>{renderEditableDate('p1_director', '3.8cm', 'วันที่')}</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 2: แบบ 8708 ส่วนที่ 2 (หลักฐานการจ่ายเงิน — เมื่อเดินทาง >= 2 คน) === */}
            {/* ===================================================================== */}
            {isGroupTravel && selectedDocs.part2 && (
                <div
                    className="print-landscape bg-white text-black w-full max-w-[297mm] min-h-[210mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page"
                    style={landscapePageStyle}
                >
                    <div className="text-right font-bold text-[14pt]">แบบ 8708 ส่วนที่ 2</div>
                    <div className="text-center font-bold text-[17pt] mb-1">หลักฐานการจ่ายเงินค่าใช้จ่ายในการเดินทางไปราชการ</div>
                    <div className="text-center text-[14pt] mb-3">
                        ชื่อส่วนราชการ {schoolName} &nbsp;&nbsp;ประกอบใบเบิกค่าใช้จ่ายในการเดินทางของ {requesterName} ลงวันที่ {toThaiDate(st.settle_date)}
                    </div>

                    <table className="w-full table-fixed border-collapse border border-black text-[13pt] mb-4">
                        <thead>
                            <tr className="text-center font-bold">
                                <th className="border border-black py-1.5 w-[5%]">ลำดับ</th>
                                <th className="border border-black py-1.5 w-[19%]">ชื่อ - สกุล</th>
                                <th className="border border-black py-1.5 w-[22%]">ตำแหน่ง</th>
                                <th className="border border-black py-1.5 w-[7%]">เบี้ยเลี้ยง</th>
                                <th className="border border-black py-1.5 w-[6%]">ที่พัก</th>
                                <th className="border border-black py-1.5 w-[7%]">พาหนะ</th>
                                <th className="border border-black py-1.5 w-[6%]">อื่นๆ</th>
                                <th className="border border-black py-1.5 w-[8%]">รวม</th>
                                <th className="border border-black py-1.5 w-[11%]">ลายมือชื่อผู้รับเงิน</th>
                                <th className="border border-black py-1.5 w-[9%]">วันเดือนปีที่รับ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {travelers.map((t: any, i: number) => {
                                const rowSum = Number(t.per_diem || 0) + Number(t.accom || 0) + Number(t.transport || 0) + Number(t.other || 0)
                                return (
                                    <tr key={i}>
                                        <td className="border border-black py-1 text-center">{i + 1}</td>
                                        <td className="border border-black py-1 px-1.5">{t.full_name}</td>
                                        <td className="border border-black py-1 px-1.5">{t.position || 'ครู'}</td>
                                        <td className="border border-black py-1 px-1 text-right">{Number(t.per_diem || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="border border-black py-1 px-1 text-right">{Number(t.accom || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="border border-black py-1 px-1 text-right">{Number(t.transport || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="border border-black py-1 px-1 text-right">{Number(t.other || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="border border-black py-1 px-1 text-right font-bold">{rowSum.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="border border-black py-1"></td>
                                        <td className="border border-black py-1 px-1 text-center whitespace-nowrap">{p2ReceiveDateText}</td>
                                    </tr>
                                )
                            })}
                            <tr className="font-bold">
                                <td colSpan={3} className="border border-black py-1 px-1.5 text-right">รวมเป็นเงิน</td>
                                <td className="border border-black py-1 px-1 text-right">{Number(st.total_per_diem || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                <td className="border border-black py-1 px-1 text-right">{Number(st.total_accom || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                <td className="border border-black py-1 px-1 text-right">{Number(st.total_transport || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                <td className="border border-black py-1 px-1 text-right">{Number(st.total_other || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                <td className="border border-black py-1 px-1 text-right">{eligibleTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                <td colSpan={2} className="border border-black py-1"></td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="text-[13.5pt] mb-2">
                        จำนวนเงินรวมทั้งสิ้น (ตัวอักษร) <span className="font-bold">({ThaiBahtText(claimedAmount)})</span>
                        {st.is_partial_claim && <span className="ml-2 font-bold">[* ขอเบิกเพียง {claimedAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท]</span>}
                    </div>

                    <div className="text-justify mb-8" style={{ textIndent: '1.5cm' }}>
                        ขอรับรองว่าผู้มีรายชื่อข้างต้นได้รับเงินค่าใช้จ่ายในการเดินทางไปราชการตามจำนวนที่ระบุไว้ถูกต้องแล้ว
                    </div>

                    <div className="flex justify-end pr-6">
                        <div className="text-center" style={{ width: '6.5cm' }}>
                            <div>ลงชื่อ ............................................. ผู้จ่ายเงิน</div>
                            <div>({payerName})</div>
                            <div>ตำแหน่ง {payerPosition}</div>
                            <div>{renderEditableDate('p2_payer', '4cm', 'วันที่')}</div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 3: แบบ บก.111 (ใบรับรองแทนใบเสร็จรับเงิน) === */}
            {/* ===================================================================== */}
            {bk111Items.length > 0 && selectedDocs.bk111 && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0" style={pageStyle}>
                    <div className="text-right font-bold text-[14pt] mb-1">แบบ บก.111</div>
                    <div className="text-center font-bold text-[18pt] mb-1">ใบรับรองแทนใบเสร็จรับเงิน</div>
                    <div className="text-center text-[14.5pt] mb-4">ส่วนราชการ {schoolName}</div>

                    <table className="w-full border-collapse border border-black text-[13.5pt] mb-4">
                        <thead>
                            <tr className="text-center font-bold">
                                <th className="border border-black py-1.5 w-28">วัน เดือน ปี</th>
                                <th className="border border-black py-1.5">รายละเอียดรายจ่าย</th>
                                <th className="border border-black py-1.5 w-28">จำนวนเงิน (บาท)</th>
                                <th className="border border-black py-1.5 w-28">หมายเหตุ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {bk111Items.map((it: any, i: number) => (
                                <tr key={i}>
                                    <td className="border border-black py-1 px-1.5 text-center whitespace-nowrap">{toThaiDate(it.date, true)}</td>
                                    <td className="border border-black py-1 px-2">
                                        ค่า{it.vehicle_type || 'รถโดยสาร'} จาก {it.route_from || '-'} ถึง {it.route_to || '-'} {it.detail ? `(${it.detail})` : ''}
                                    </td>
                                    <td className="border border-black py-1 px-2 text-right">{Number(it.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    <td className="border border-black py-1 px-1.5"></td>
                                </tr>
                            ))}
                            <tr className="font-bold">
                                <td colSpan={2} className="border border-black py-1.5 px-2 text-right">รวมเป็นเงินทั้งสิ้น</td>
                                <td className="border border-black py-1.5 px-2 text-right">{bk111Total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                <td className="border border-black py-1.5"></td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="mb-4 text-[14.5pt]">
                        รวมทั้งสิ้น (ตัวอักษร) <span className="font-bold">({ThaiBahtText(bk111Total)})</span>
                    </div>

                    <div className="text-justify mb-10" style={{ textIndent: '1.8cm' }}>
                        ข้าพเจ้า <span className="font-bold">{requesterName}</span> ตำแหน่ง {requesterPos} สังกัด {schoolName} ขอรับรองว่ารายจ่ายข้างต้นนี้ไม่อาจเรียกใบเสร็จรับเงินจากผู้รับได้ และข้าพเจ้าได้จ่ายไปในงานของทางราชการโดยแท้
                    </div>

                    <div className="flex justify-end pr-6">
                        <div className="text-center" style={{ width: '6.5cm' }}>
                            <div>ลงชื่อ ............................................. ผู้เบิก</div>
                            <div>({requesterName})</div>
                            <div>ตำแหน่ง {requesterPos}</div>
                            <div>{renderEditableDate('bk111_requester', '4cm', 'วันที่')}</div>
                        </div>
                    </div>
                </div>
            )}

            <style jsx global>{`
                @page portrait-page {
                    size: A4 portrait;
                    margin: 0;
                }
                @page landscape-page {
                    size: A4 landscape;
                    margin: 0;
                }
                @media print {
                    body {
                        background: white;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .print-portrait {
                        page: portrait-page;
                    }
                    .print-landscape {
                        page: landscape-page;
                    }
                }
            `}</style>
        </div>
    )
}