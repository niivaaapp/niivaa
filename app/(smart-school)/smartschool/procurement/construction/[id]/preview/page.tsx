'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, Settings2, CheckSquare, Square, Send } from 'lucide-react'
import { getConstructionPrepData } from '../../actions'

const toThaiDate = (dateStr?: string | null, short = false) => {
    if (!dateStr) return '........................'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '........................'
    const monthsFull = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
    const monthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    const day = d.getDate()
    const month = short ? monthsShort[d.getMonth()] : monthsFull[d.getMonth()]
    const year = d.getFullYear() + 543
    return short ? `${day} ${month} ${year}` : `${day} ${month} พ.ศ. ${year}`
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

export default function ConstructionPrepPreviewPage() {
    const params = useParams()
    const prepId = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [data, setData] = useState<any>(null)
    const [selectedDocs, setSelectedDocs] = useState({
        proposeMemo: true,
        orderDoc: true,
        reportMemo: true
    })

    useEffect(() => {
        const load = async () => {
            if (!prepId) return
            try {
                const res = await getConstructionPrepData(prepId)
                if (res.success && res.data) setData(res.data)
            } finally {
                setIsLoading(false)
            }
        }
        load()
    }, [prepId])

    if (isLoading) {
        return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังจัดเตรียมเอกสารกำหนดราคากลาง (A4)...</div>
    }

    if (!data?.existingPrep) {
        return <div className="min-h-screen bg-[#0B1528] text-white flex justify-center items-center">ไม่พบข้อมูลการเตรียมงานก่อสร้าง</div>
    }

    const { school, schoolSettings, employees = [], existingPrep: prep } = data
    const schoolName = school?.name || school?.school_name || 'โรงเรียน'
    const affiliation = schoolSettings?.educational_service_area || school?.affiliation || ''
    const committees = Array.isArray(prep.committee_members) ? prep.committee_members : []
    const boqSummary = Array.isArray(prep.boq_summary) ? prep.boq_summary : []
    const budgetEstimate = Number(prep.budget_estimate || 0)
    const medianPrice = Number(prep.median_price || 0)

    const getEmpName = (code?: string | null) => {
        if (!code) return '........................................'
        const e = employees.find((x: any) => x.emp_code === code)
        return e ? `${e.prefix || ''}${e.first_name} ${e.last_name}`.trim() : '........................................'
    }

    const officerName = getEmpName(prep.officer_emp_code)
    const headOfficerName = getEmpName(prep.head_officer_emp_code)

    const directorEmp =
        employees.find((x: any) => (x.position_title || '').trim() === 'ผู้อำนวยการ') ||
        employees.find((x: any) => (x.role_name || '').trim() === 'ผู้อำนวยการโรงเรียน') ||
        employees.find((x: any) => (x.position_title || x.role_name || '').includes('ผู้อำนวยการ') && !(x.position_title || x.role_name || '').includes('รอง'))
    const directorName = directorEmp
        ? `${directorEmp.prefix || ''}${directorEmp.first_name} ${directorEmp.last_name}`.trim()
        : (school?.director_name || '........................................')

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        paddingTop: '25mm',
        paddingBottom: '20mm',
        paddingLeft: '30mm',
        paddingRight: '20mm',
        fontSize: '15.5pt',
        lineHeight: 1.15
    }

    const toggleDoc = (key: keyof typeof selectedDocs) => {
        setSelectedDocs(prev => ({ ...prev, [key]: !prev[key] }))
    }

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <div className="max-w-[210mm] mx-auto mb-6 bg-[#002B49] border border-amber-500/60 rounded-xl p-4 text-white shadow-xl print:hidden space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                        <h1 className="font-bold text-base text-amber-300">ชุดเอกสารกำหนดราคากลางและ TOR (งานก่อสร้าง)</h1>
                        <p className="text-xs text-gray-300">{prep.construction_name}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/smartschool/procurement/construction/new?id=${prepId}`} className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs flex items-center gap-1">
                            <Settings2 className="w-4 h-4" /> แก้ไขข้อมูล
                        </Link>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(prev => !prev)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold border ${useThaiNumFont ? 'bg-amber-600 text-white border-amber-300' : 'bg-[#0B1528] text-teal-300 border-teal-500/50'}`}
                        >
                            ฟอนต์: {useThaiNumFont ? 'TH SarabunIT๙ (เลขไทย)' : 'TH SarabunPSK (เลขอารบิก)'}
                        </button>
                        <Link href={`/smartschool/planning/requests/new?constructionPrepId=${prepId}`} className="px-3 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg text-xs font-bold flex items-center gap-1">
                            <Send className="w-3.5 h-3.5" /> ส่งงานแผนงาน
                        </Link>
                        <button onClick={() => window.print()} className="px-5 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow">
                            <Printer className="w-4 h-4" /> พิมพ์ / บันทึก PDF
                        </button>
                    </div>
                </div>

                {/* ติ๊กเลือกฉบับที่ต้องการพิมพ์ */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-700 text-xs">
                    {[
                        { key: 'proposeMemo' as const, label: '1. บันทึกเสนอแต่งตั้ง กก.ราคากลางและ TOR' },
                        { key: 'orderDoc' as const, label: '2. คำสั่งแต่งตั้ง กก.ราคากลางและ TOR' },
                        { key: 'reportMemo' as const, label: '3. บันทึกรายงานผลและขออนุมัติราคากลาง' }
                    ].map(opt => (
                        <button
                            key={opt.key}
                            onClick={() => toggleDoc(opt.key)}
                            className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs[opt.key]
                                ? 'bg-[#008080] border-[#98FB98] text-white'
                                : 'bg-[#0B1528] border-gray-600 text-gray-400'
                                }`}
                        >
                            {selectedDocs[opt.key] ? <CheckSquare className="w-3.5 h-3.5 text-[#98FB98]" /> : <Square className="w-3.5 h-3.5" />}
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* ===================================================================== */}
            {/* === ฉบับที่ 1: บันทึกข้อความเสนอแต่งตั้งคณะกรรมการกำหนดราคากลางและ TOR === */}
            {/* ===================================================================== */}
            {selectedDocs.proposeMemo && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                    <div className="relative flex items-end mb-3" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div className="space-y-0.5 mb-3">
                        <div><span className="font-bold text-[19pt] mr-3">ส่วนราชการ</span>{schoolName} &nbsp;{affiliation}</div>
                        <div className="flex justify-between">
                            <div><span className="font-bold text-[19pt] mr-3">ที่</span>{prep.propose_doc_no || '........................'}</div>
                            <div className="w-[50%]"><span className="font-bold text-[19pt] mr-3">วันที่</span>{toThaiDate(prep.propose_date)}</div>
                        </div>
                        <div><span className="font-bold text-[19pt] mr-3">เรื่อง</span>การแต่งตั้งคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR)</div>
                        <div><span className="font-bold text-[19pt] mr-3">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-2">
                        ด้วย{schoolName} มีความประสงค์จะดำเนินการจัดจ้างงาน{prep.construction_name}
                        {budgetEstimate > 0 && (
                            <> วงเงินงบประมาณเบื้องต้น {budgetEstimate.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(budgetEstimate)})</>
                        )} นั้น
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-3">
                        ดังนั้น เพื่อให้การดำเนินการเป็นไปตามนัยแห่งมาตรา 4 พระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 21 และคู่มือแนวทางการประกาศรายละเอียดข้อมูลราคากลาง จึงเห็นสมควรแต่งตั้งคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR) ดังมีรายชื่อต่อไปนี้
                    </div>

                    <table className="w-full mb-4" style={{ marginLeft: '1.5cm', width: 'calc(100% - 1.5cm)' }}>
                        <tbody>
                            {committees.map((c: any, idx: number) => (
                                <tr key={idx}>
                                    <td className="w-[45%] py-0.5">{idx + 1}. {c.full_name}</td>
                                    <td className="w-[25%] py-0.5">ตำแหน่ง {c.position || 'ครู'}</td>
                                    <td className="w-[30%] py-0.5">{c.role}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="indent-[2.5cm] mb-8">
                        จึงเรียนมาเพื่อโปรดพิจารณา หากเห็นชอบโปรดลงนามในคำสั่งแต่งตั้งคณะกรรมการฯ ดังแนบ
                    </div>

                    {/* ช่องลงนาม: เจ้าหน้าที่ -> หัวหน้าเจ้าหน้าที่ -> ผู้อำนวยการ */}
                    <div className="space-y-6 text-center" style={{ paddingLeft: '38%' }}>
                        <div>
                            <p className="mb-4">ลงชื่อ ............................................. เจ้าหน้าที่</p>
                            <p>({officerName})</p>
                        </div>
                        <div>
                            <p className="mb-4">ลงชื่อ ............................................. หัวหน้าเจ้าหน้าที่</p>
                            <p>({headOfficerName})</p>
                        </div>
                        <div className="pt-2">
                            <p className="font-bold mb-4">เห็นชอบและลงนามแล้ว</p>
                            <p className="mb-4">ลงชื่อ .............................................</p>
                            <p>({directorName})</p>
                            <p>ผู้อำนวยการ{schoolName}</p>
                            <p>{toThaiDate(prep.propose_date, true)}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 2: คำสั่งแต่งตั้งคณะกรรมการกำหนดราคากลางและ TOR (ครุฑ 3 ซม.) === */}
            {/* ===================================================================== */}
            {selectedDocs.orderDoc && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                    <div className="flex flex-col items-center mb-5">
                        <img src="/krut.png" alt="ตราครุฑ" style={{ height: '3cm', width: 'auto', display: 'block', margin: '0 auto 10px auto', objectFit: 'contain' }} />
                        <div className="font-bold text-[16.5pt]">คำสั่ง{schoolName}</div>
                        <div className="font-bold">ที่ {prep.median_order_no || '......../........'}</div>
                        <div className="font-bold text-center">
                            เรื่อง แต่งตั้งคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR)
                        </div>
                        <div style={{ width: '6cm', borderBottom: '1px solid black', marginTop: '8px' }}></div>
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-3">
                        ด้วย{schoolName} {affiliation} มีความประสงค์จะดำเนินการจัดจ้างงาน{prep.construction_name} ณ {prep.location || schoolName}
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-4">
                        ฉะนั้น เพื่อให้เป็นไปตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 มาตรา 4 และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 ข้อ 21 จึงขอแต่งตั้งผู้มีรายชื่อต่อไปนี้เป็นคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR) ดังนี้
                    </div>

                    <table className="w-full mb-5" style={{ marginLeft: '1.5cm', width: 'calc(100% - 1.5cm)' }}>
                        <tbody>
                            {committees.map((c: any, idx: number) => (
                                <tr key={idx}>
                                    <td className="w-[45%] py-0.5">{idx + 1}. {c.full_name}</td>
                                    <td className="w-[25%] py-0.5">ตำแหน่ง {c.position || 'ครู'}</td>
                                    <td className="w-[30%] py-0.5">{c.role}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="indent-[2.5cm] text-justify mb-6">
                        โดยให้มีหน้าที่จัดทำแบบรูปรายการงานก่อสร้าง คำนวณและกำหนดราคากลาง (แบบ ปร.4, ปร.5, ปร.6) และร่างขอบเขตของงาน (TOR) พร้อมกำหนดหลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ ให้มีรายละเอียดเป็นไปตามกฎหมาย ระเบียบ และคำสั่งที่เกี่ยวข้อง แล้วรายงานผลต่อผู้อำนวยการโรงเรียนเพื่อพิจารณาอนุมัติต่อไป
                    </div>

                    <div className="indent-[2.5cm] mb-6">ทั้งนี้ ตั้งแต่บัดนี้เป็นต้นไป</div>

                    <div className="mb-10" style={{ paddingLeft: '4.5cm' }}>
                        สั่ง ณ วันที่ {toThaiDate(prep.median_order_date)}
                    </div>

                    <div style={{ paddingLeft: '50%' }}>
                        <div className="inline-block text-center">
                            <p className="mb-5">ลงชื่อ .............................................</p>
                            <p>({directorName})</p>
                            <p>ผู้อำนวยการ{schoolName}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 3: บันทึกข้อความรายงานผลการจัดทำแบบรูปรายการและกำหนดราคากลาง === */}
            {/* ===================================================================== */}
            {selectedDocs.reportMemo && (
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0" style={{ ...pageStyle, fontSize: '14.5pt', lineHeight: 1.12 }}>
                    <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div className="space-y-0.5 mb-2">
                        <div><span className="font-bold text-[18pt] mr-3">ส่วนราชการ</span>{schoolName} {affiliation}</div>
                        <div className="flex justify-between">
                            <div><span className="font-bold text-[18pt] mr-3">ที่</span>{prep.report_doc_no || '........................'}</div>
                            <div className="w-[50%]"><span className="font-bold text-[18pt] mr-3">วันที่</span>{toThaiDate(prep.report_date)}</div>
                        </div>
                        <div><span className="font-bold text-[18pt] mr-3">เรื่อง</span>รายงานผลการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และขออนุมัติราคากลาง</div>
                        <div><span className="font-bold text-[18pt] mr-3">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-2">
                        ตามคำสั่ง{schoolName} ที่ {prep.median_order_no || '......../........'} สั่ง ณ วันที่ {toThaiDate(prep.median_order_date)} เรื่อง แต่งตั้งคณะกรรมการจัดทำแบบรูปรายการงานก่อสร้าง กำหนดราคากลาง และร่างขอบเขตของงาน (TOR) นั้น บัดนี้ คณะกรรมการฯ ได้จัดทำแบบรูปรายการงานก่อสร้าง ร่างขอบเขตของงาน และกำหนดราคากลางงาน{prep.construction_name} เรียบร้อยแล้ว ปรากฏราคากลางเป็นเงินทั้งสิ้น <span className="font-bold">{medianPrice.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ({ThaiBahtText(medianPrice)}) รายละเอียดตามเอกสารที่แนบมาพร้อมนี้ ได้แก่
                    </div>

                    <div className="pl-10 space-y-0.5 mb-2">
                        <div>1. แบบรายงานประมาณราคา (ปร.4)</div>
                        <div>2. แบบสรุปประมาณราคาค่าก่อสร้าง (ปร.5)</div>
                        <div>3. แบบสรุปผลการประมาณราคาค่าก่อสร้าง (ปร.6) และร่างขอบเขตของงาน (TOR)</div>
                    </div>

                    {/* ตารางสรุปหมวดงาน (แสดงเมื่อมีการกรอกสรุปหมวดงานไว้) */}
                    {boqSummary.length > 0 && (
                        <table className="w-[85%] mx-auto border-collapse border border-black text-[13.5pt] mb-2">
                            <thead>
                                <tr className="text-center font-bold">
                                    <th className="border border-black py-0.5 w-12">ที่</th>
                                    <th className="border border-black py-0.5">สรุปรายการประมาณการ</th>
                                    <th className="border border-black py-0.5 w-32">จำนวนเงิน (บาท)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {boqSummary.map((row: any, i: number) => (
                                    <tr key={i}>
                                        <td className="border border-black py-0.5 text-center">{i + 1}</td>
                                        <td className="border border-black py-0.5 px-2">{row.item_name}</td>
                                        <td className="border border-black py-0.5 px-2 text-right">{Number(row.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    </tr>
                                ))}
                                <tr className="font-bold">
                                    <td colSpan={2} className="border border-black py-0.5 px-2 text-right">รวมราคากลางทั้งสิ้น</td>
                                    <td className="border border-black py-0.5 px-2 text-right">{medianPrice.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                </tr>
                            </tbody>
                        </table>
                    )}

                    <div className="indent-[2.5cm] mb-3">จึงเรียนมาเพื่อโปรดทราบและพิจารณาอนุมัติราคากลางต่อไป</div>

                    {/* ลายเซ็นคณะกรรมการกำหนดราคากลาง */}
                    <div className="space-y-2 mb-4" style={{ paddingLeft: '32%' }}>
                        {committees.map((c: any, idx: number) => (
                            <div key={idx} className="flex items-start">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '4.5cm' }}>
                                    <div>..............................................</div>
                                    <div className="whitespace-nowrap">({c.full_name})</div>
                                </div>
                                <span className="ml-2 whitespace-nowrap">{c.role}</span>
                            </div>
                        ))}
                    </div>

                    {/* ส่วนเสนอความเห็นของเจ้าหน้าที่ -> หัวหน้าเจ้าหน้าที่ -> ผู้อำนวยการ */}
                    <div className="border-t border-black pt-3 space-y-2 text-[14pt]">
                        <div>
                            <div className="font-bold">เรียน ผู้อำนวยการ{schoolName}</div>
                            <div className="pl-8">เพื่อโปรดทราบและพิจารณา</div>
                            <div className="pl-20">
                                <div>1. อนุมัติให้ใช้ราคากลางดังกล่าว</div>
                                <div>2. อนุมัติให้ดำเนินการจัดซื้อจัดจ้างต่อไป</div>
                            </div>
                        </div>

                        {/* แถวลงนาม: เจ้าหน้าที่ (ซ้าย) และ หัวหน้าเจ้าหน้าที่ (ขวา) */}
                        <div className="grid grid-cols-2 gap-4 pt-4">
                            {/* เจ้าหน้าที่ */}
                            <div className="flex flex-col items-center">
                                <div className="h-6" /> {/* เว้นระยะให้ระดับเดียวกับ "เห็นควรอนุมัติ" */}
                                <div className="mt-7 flex items-start justify-center">
                                    <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                    <div className="flex flex-col items-center text-center" style={{ width: '4.2cm' }}>
                                        <div>..........................................</div>
                                        <div className="whitespace-nowrap">({officerName})</div>
                                        <div>{toThaiDate(prep.report_date, true)}</div>
                                    </div>
                                    <span className="ml-1 whitespace-nowrap">เจ้าหน้าที่</span>
                                </div>
                            </div>

                            {/* หัวหน้าเจ้าหน้าที่ */}
                            <div className="flex flex-col items-center">
                                <p className="font-bold h-6 -mt-3 -ml-12">เห็นควรอนุมัติ</p>
                                <div className="mt-10 flex items-start justify-center">
                                    <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                    <div className="flex flex-col items-center text-center" style={{ width: '4.2cm' }}>
                                        <div>..........................................</div>
                                        <div className="whitespace-nowrap">({headOfficerName})</div>
                                        <div>{toThaiDate(prep.report_date, true)}</div>
                                    </div>
                                    <span className="ml-1 whitespace-nowrap">หัวหน้าเจ้าหน้าที่</span>
                                </div>
                            </div>
                        </div>

                        {/* แถวลงนาม: ผู้อำนวยการ */}
                        <div className="flex flex-col items-center text-center pt-5">
                            <p className="font-bold">ทราบ / อนุมัติ</p>
                            <div className="mt-8 flex items-start justify-center">
                                <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                <div className="flex flex-col items-center text-center" style={{ width: '5cm' }}>
                                    <div>..................................................</div>
                                    <div className="whitespace-nowrap">({directorName})</div>
                                    <div className="whitespace-nowrap">ผู้อำนวยการ{schoolName}</div>
                                    <div>{toThaiDate(prep.report_date, true)}</div>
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