'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { getLoanPrintData } from '../../actions'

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

interface ReturnRow {
    date: string
    cashAmount: number
    voucherAmount: number
    remark: string
}

export default function LoanBackPreviewPage() {
    const params = useParams()
    const loanId = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [data, setData] = useState<any>(null)
    const [rows, setRows] = useState<ReturnRow[]>([])

    useEffect(() => {
        const load = async () => {
            if (!loanId) return
            const res = await getLoanPrintData(loanId)
            if (res.success && res.data) {
                setData(res.data)
                const { loan, settlement } = res.data
                const loanAmt = Number(loan?.loan_amount || 0)

                if (settlement) {
                    const claimed = Number(settlement.claimed_amount || 0)
                    const diff = Number(settlement.diff_amount || 0)
                    const settleDateText = toThaiDate(settlement.settle_date, true)
                    const initRows: ReturnRow[] = []

                    // แถวที่ 1: ส่งใช้ด้วยใบสำคัญ (แบบ 8708) ไม่เกินยอดยืม
                    const voucherApplied = Math.min(loanAmt, claimed)
                    if (voucherApplied > 0) {
                        initRows.push({
                            date: settleDateText,
                            cashAmount: 0,
                            voucherAmount: voucherApplied,
                            remark: diff > 0
                                ? `ใบสำคัญแบบ 8708 (เบิกเพิ่ม ${diff.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท)`
                                : 'ใบสำคัญแบบ 8708'
                        })
                    }

                    // แถวที่ 2: กรณีมีเงินเหลือจ่ายคืนเป็นเงินสด
                    if (diff < 0) {
                        initRows.push({
                            date: settleDateText,
                            cashAmount: Math.abs(diff),
                            voucherAmount: 0,
                            remark: 'ใบเสร็จรับเงินเล่มที่ ....... เลขที่ .......'
                        })
                    }

                    setRows(initRows)
                } else {
                    // ยังไม่มี 8708 ให้เตรียมแถวว่าง 1 แถว
                    setRows([{ date: '', cashAmount: 0, voucherAmount: 0, remark: '' }])
                }
            }
            setIsLoading(false)
        }
        load()
    }, [loanId])

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-amber-300 flex justify-center items-center font-bold">กำลังโหลดแบบ 8500 ด้านหลัง...</div>
    if (!data?.loan) return <div className="min-h-screen bg-[#0B1528] text-white flex justify-center items-center">ไม่พบข้อมูลสัญญาการยืมเงิน</div>

    const { school, loan, employees = [], departments = [] } = data
    const schoolName = school?.name || 'โรงเรียน'
    const loanAmount = Number(loan.loan_amount || 0)

    const findFinanceOfficer = () => {
        const matchedDepts = departments.filter((d: any) =>
            ['เจ้าหน้าที่การเงิน', 'การเงิน'].some(k => `${d.subdepartment_role_name || ''} ${d.subdepartment_name || ''} ${d.department_name || ''}`.includes(k))
        )
        const subIds = matchedDepts.map((d: any) => String(d.subdepartment_id || d.id || '')).filter(Boolean)
        const emp = employees.find((e: any) =>
            (e.subdepartment_id && subIds.includes(String(e.subdepartment_id))) ||
            ['เจ้าหน้าที่การเงิน', 'การเงิน'].some(k => `${e.role_name || ''} ${e.position_title || ''}`.includes(k))
        )
        return emp ? `${emp.prefix || ''}${emp.first_name} ${emp.last_name}`.trim() : '........................................'
    }
    const financeOfficerName = findFinanceOfficer()

    const addRow = () => setRows(p => [...p, { date: '', cashAmount: 0, voucherAmount: 0, remark: '' }])
    const removeRow = (idx: number) => setRows(p => p.filter((_, i) => i !== idx))
    const updateRow = (idx: number, field: keyof ReturnRow, val: any) => {
        setRows(p => p.map((r, i) => i === idx ? { ...r, [field]: val } : r))
    }

    // คำนวณยอดคงค้างสะสมแต่ละแถว
    let runningBalance = loanAmount
    const computedRows = rows.map(r => {
        runningBalance = Math.max(0, runningBalance - Number(r.cashAmount || 0) - Number(r.voucherAmount || 0))
        return { ...r, balanceAfter: runningBalance }
    })

    const totalCash = rows.reduce((s, r) => s + Number(r.cashAmount || 0), 0)
    const totalVoucher = rows.reduce((s, r) => s + Number(r.voucherAmount || 0), 0)

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        paddingTop: '18mm',
        paddingBottom: '18mm',
        paddingLeft: '20mm',
        paddingRight: '18mm',
        fontSize: '14.5pt',
        lineHeight: 1.2
    }

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <div className="max-w-[210mm] mx-auto mb-6 bg-[#002B49] border border-amber-500/60 rounded-xl p-4 text-white shadow-xl print:hidden space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                        <Link href="/smartschool/loans" className="text-[11px] text-teal-300 hover:underline flex items-center gap-1 mb-0.5">
                            <ArrowLeft className="w-3 h-3" /> กลับทะเบียนคุมเงินยืม
                        </Link>
                        <h1 className="font-bold text-base text-amber-300">แบบ 8500 ด้านหลัง — รายการส่งใช้เงินยืม ({loan.loan_no})</h1>
                        <p className="text-xs text-gray-300">ผู้ยืม: {loan.borrower_name} | ยอดยืม {loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={addRow} className="px-3 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg text-xs font-bold flex items-center gap-1">
                            <Plus className="w-4 h-4" /> เพิ่มแถวส่งใช้
                        </button>
                        <button type="button" onClick={() => setUseThaiNumFont(p => !p)} className={`px-3 py-2 rounded-lg text-xs font-bold border ${useThaiNumFont ? 'bg-amber-600 text-white border-amber-300' : 'bg-[#0B1528] text-teal-300 border-teal-500/50'}`}>
                            ฟอนต์: {useThaiNumFont ? 'TH SarabunIT๙ (เลขไทย)' : 'TH SarabunPSK (เลขอารบิก)'}
                        </button>
                        <button onClick={() => window.print()} className="px-5 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow">
                            <Printer className="w-4 h-4" /> พิมพ์ / บันทึก PDF
                        </button>
                    </div>
                </div>
                <p className="text-[11px] text-amber-200">* สามารถคลิกพิมพ์แก้ วันที่, จำนวนเงิน, หรือเลขที่ใบเสร็จรับเงิน ในตารางด้านล่างได้โดยตรงก่อนสั่งพิมพ์</p>
            </div>

            {/* หน้า A4: แบบ 8500 ด้านหลัง */}
            <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={pageStyle}>
                <div className="flex justify-between items-center mb-1 text-[13.5pt]">
                    <div>สัญญาการยืมเงินเลขที่ <span className="font-bold">{loan.loan_no}</span></div>
                    <div className="font-bold">แบบ 8500 (ด้านหลัง)</div>
                </div>

                <div className="text-center font-bold text-[18pt] mb-1">รายการส่งใช้เงินยืม</div>
                <div className="text-center text-[14pt] mb-4">
                    ชื่อผู้ยืม <span className="font-bold">{loan.borrower_name}</span> &nbsp;&nbsp;
                    จำนวนเงินยืม <span className="font-bold">{loanAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span> บาท &nbsp;&nbsp;
                    ครบกำหนดส่งใช้ {toThaiDate(loan.due_date, true)}
                </div>

                <table className="w-full border-collapse border border-black text-[13.5pt] mb-6">
                    <thead>
                        <tr className="text-center font-bold">
                            <th rowSpan={2} className="border border-black py-1 w-10">ครั้งที่</th>
                            <th rowSpan={2} className="border border-black py-1 w-24">วัน เดือน ปี</th>
                            <th colSpan={2} className="border border-black py-1">ส่งใช้ด้วย</th>
                            <th rowSpan={2} className="border border-black py-1 w-24">คงค้าง<br />(บาท)</th>
                            <th rowSpan={2} className="border border-black py-1 w-28">ลายมือชื่อ<br />ผู้รับ</th>
                            <th rowSpan={2} className="border border-black py-1">หมายเหตุ<br />(เลขที่ใบเสร็จ/ใบสำคัญ)</th>
                        </tr>
                        <tr className="text-center font-bold">
                            <th className="border border-black py-1 w-24">เงินสด (บาท)</th>
                            <th className="border border-black py-1 w-24">ใบสำคัญ (บาท)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {computedRows.map((r, idx) => (
                            <tr key={idx}>
                                <td className="border border-black py-1.5 text-center align-top">
                                    {idx + 1}
                                    {rows.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => removeRow(idx)}
                                            className="block mx-auto mt-1 text-red-500 print:hidden"
                                            title="ลบแถว"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </td>
                                <td className="border border-black py-1 px-1 align-top">
                                    <input
                                        type="text"
                                        value={r.date}
                                        onChange={e => updateRow(idx, 'date', e.target.value)}
                                        className="w-full text-center bg-amber-50/60 print:bg-transparent focus:outline-none"
                                    />
                                </td>
                                <td className="border border-black py-1 px-1 align-top">
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={r.cashAmount || ''}
                                        onChange={e => updateRow(idx, 'cashAmount', Number(e.target.value) || 0)}
                                        placeholder="-"
                                        className="w-full text-right bg-amber-50/60 print:bg-transparent focus:outline-none"
                                    />
                                </td>
                                <td className="border border-black py-1 px-1 align-top">
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={r.voucherAmount || ''}
                                        onChange={e => updateRow(idx, 'voucherAmount', Number(e.target.value) || 0)}
                                        placeholder="-"
                                        className="w-full text-right bg-amber-50/60 print:bg-transparent focus:outline-none"
                                    />
                                </td>
                                <td className="border border-black py-1.5 px-1.5 text-right align-top font-bold">
                                    {r.balanceAfter.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                </td>
                                <td className="border border-black py-1.5 px-1"></td>
                                <td className="border border-black py-1 px-1 align-top">
                                    <input
                                        type="text"
                                        value={r.remark}
                                        onChange={e => updateRow(idx, 'remark', e.target.value)}
                                        className="w-full bg-amber-50/60 print:bg-transparent focus:outline-none"
                                    />
                                </td>
                            </tr>
                        ))}

                        {/* แถวว่างเสริมให้ตารางดูเป็นทางการ */}
                        {Array.from({ length: Math.max(0, 6 - computedRows.length) }).map((_, i) => (
                            <tr key={`empty-${i}`} className="h-9">
                                <td className="border border-black"></td>
                                <td className="border border-black"></td>
                                <td className="border border-black"></td>
                                <td className="border border-black"></td>
                                <td className="border border-black"></td>
                                <td className="border border-black"></td>
                                <td className="border border-black"></td>
                            </tr>
                        ))}

                        <tr className="font-bold">
                            <td colSpan={2} className="border border-black py-1.5 px-2 text-right">รวมส่งใช้ทั้งสิ้น</td>
                            <td className="border border-black py-1.5 px-1.5 text-right">{totalCash.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            <td className="border border-black py-1.5 px-1.5 text-right">{totalVoucher.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            <td className="border border-black py-1.5 px-1.5 text-right">{runningBalance.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            <td colSpan={2} className="border border-black py-1.5 px-2 text-center">
                                {runningBalance === 0 ? 'ส่งใช้ครบถ้วนแล้ว' : `คงค้าง ${runningBalance.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`}
                            </td>
                        </tr>
                    </tbody>
                </table>

                <div className="text-[13pt] mb-10 space-y-1">
                    <div className="font-bold">หมายเหตุ:</div>
                    <div>1. ยื่นต่อผู้อำนวยการ{schoolName} (ผ่านเจ้าหน้าที่การเงิน)</div>
                    <div>2. ระบุจำนวนเงินที่ส่งใช้เป็นเงินสดหรือใบสำคัญ พร้อมเลขที่ใบเสร็จรับเงิน (ถ้ามี)</div>
                    <div>3. เมื่อส่งใช้ครบถ้วนแล้ว ให้เจ้าหน้าที่การเงินลงลายมือชื่อรับรองและล้างบัญชีลูกหนี้เงินยืม</div>
                </div>

                <div className="flex justify-end pr-2">
                    <div className="text-center" style={{ width: '9.5cm' }}>
                        <div className="whitespace-nowrap">ลงชื่อ ............................................. ผู้รับเงิน/ใบสำคัญ</div>
                        <div>({financeOfficerName})</div>
                        <div>ตำแหน่ง เจ้าหน้าที่การเงิน</div>
                        <div>วันที่ ........ / ................ / ............</div>
                    </div>
                </div>
            </div>

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}