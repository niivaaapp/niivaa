'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, ArrowLeft, CheckSquare, Square, Receipt, AlertTriangle } from 'lucide-react'
import { issueVoucherAndCashBook } from '../../../../../../finance/doc-actions'
import { getWor119SetupData } from '../actions'

// ฟังก์ชันแปลงวันที่ไทย (รองรับ YYYY-MM-DD โดยตรง ป้องกันวันเลื่อนจาก Timezone)
const toThaiDate = (dateStr?: string | null, short = false) => {
    if (!dateStr) return '........................'
    const monthsFull = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
    const monthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) {
        const day = Number(m[3])
        const moIdx = Number(m[2]) - 1
        const year = Number(m[1]) + 543
        const month = short ? monthsShort[moIdx] : monthsFull[moIdx]
        return short ? `${day}/${month}/${year}` : `${day} ${month} ${year}`
    }
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '........................'
    const day = d.getDate()
    const month = short ? monthsShort[d.getMonth()] : monthsFull[d.getMonth()]
    const year = d.getFullYear() + 543
    return short ? `${day}/${month}/${year}` : `${day} ${month} ${year}`
}

// ฟังก์ชันแปลงตัวเลขเป็นคำอ่านบาทถ้วน (รองรับทุกหลักรวมหลักสิบล้านขึ้นไป)
const ThaiBahtText = (num: number): string => {
    if (!Number.isFinite(num) || num === 0) return 'ศูนย์บาทถ้วน'
    const textNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const textDigit = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

    const convertInt = (nStr: string): string => {
        const clean = nStr.replace(/^0+/, '')
        if (!clean) return ''
        let res = ''
        const len = clean.length
        for (let i = 0; i < len; i++) {
            const n = parseInt(clean[i], 10)
            const rem = len - i - 1
            const pos = rem % 6
            if (n !== 0) {
                if (pos === 0 && n === 1 && res.length > 0 && !(len === 1)) res += 'เอ็ด'
                else if (pos === 1 && n === 2) res += 'ยี่'
                else if (pos === 1 && n === 1) res += ''
                else res += textNum[n]
                res += textDigit[pos]
            }
            if (pos === 0 && rem >= 6) res += 'ล้าน'
        }
        return res
    }

    const [intPart, decPart] = Math.abs(num).toFixed(2).split('.')
    let out = (parseInt(intPart, 10) === 0 ? 'ศูนย์' : convertInt(intPart)) + 'บาท'
    out += parseInt(decPart, 10) === 0 ? 'ถ้วน' : convertInt(decPart) + 'สตางค์'
    return out
}

// ฟังก์ชันระบุหมวดรายจ่ายอัตโนมัติ
const detectExpenseCategory = (rec: any): string => {
    const text = `${rec.title_label || ''} ${(rec.items || []).map((i: any) => i.item_name).join(' ')}`
    if (/ค่าไฟฟ้า|ค่าน้ำประปา|ค่าโทรศัพท์|อินเทอร์เน็ต|ไปรษณีย์|สาธารณูปโภค/.test(text)) {
        return 'ค่าสาธารณูปโภค'
    }
    if (/จ้างครู|จ้างบุคคล|ค่าตอบแทน|วิทยากร|สมนาคุณ|ค่าสอน/.test(text)) {
        return 'ค่าตอบแทน'
    }
    if (rec.expense_category === 'HIRE' || /จ้างเหมา|ค่าจ้าง|ค่าเช่า|อาหารว่าง|ค่าอาหาร|ไวนิล|เครื่องเสียง|จัดสถานที่/.test(text)) {
        return 'ค่าใช้สอย'
    }
    return 'ค่าวัสดุ'
}

export default function Wor119PreviewPage() {
    const params = useParams()
    const requestId = params.id as string

    // === 1. ประกาศ Hooks ทั้งหมดไว้บนสุดก่อนเงื่อนไข return ===
    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [isIssuing, setIsIssuing] = useState(false)
    const [paymentChannel, setPaymentChannel] = useState<'CASH' | 'BANK' | 'LOAN'>('BANK')
    const [borrowerEmpCode, setBorrowerEmpCode] = useState<string>('')
    const [selectedDocs, setSelectedDocs] = useState({
        memo119: true,
        detailTable: true,
        deliveryNote: true,    // ใบส่งมอบงานจ้าง (เฉพาะรายการจ้าง)
        paymentReceipt: false, // ใบสำคัญรับเงิน (ติ๊กเลือกกรณีผู้รับจ้างไม่มีใบเสร็จ)
        receiptAttach: true    // แบบติดใบเสร็จรับเงิน / ใบส่งของ
    })

    const loadData = useCallback(async () => {
        if (!requestId) return
        try {
            const res = await getWor119SetupData(requestId)
            if (res.success && res.data) {
                setData(res.data)
                const defaultOwner =
                    res.data.activity?.emp_code ||
                    res.data.req?.requester_emp_code ||
                    res.data.req?.emp_code ||
                    ''
                setBorrowerEmpCode(prev => prev || defaultOwner)
            }
        } finally {
            setIsLoading(false)
        }
    }, [requestId])

    useEffect(() => {
        loadData()
    }, [loadData])

    // === 2. Early Return หลังประกาศ Hooks ครบแล้ว ===
    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">
                กำลังจัดเตรียมเอกสาร ว 119...
            </div>
        )
    }

    if (!data?.procurement) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white flex flex-col justify-center items-center gap-4">
                <p className="text-amber-300 font-bold">ไม่พบข้อมูลการจัดซื้อจัดจ้าง ว 119</p>
                <Link
                    href={`/smartschool/planning/requests/${requestId}/procurement/wor119`}
                    className="px-4 py-2 bg-[#008080] hover:bg-teal-600 rounded-lg text-sm font-bold"
                >
                    ไปหน้าตั้งค่า ว 119
                </Link>
            </div>
        )
    }

    // === 3. คำนวณตัวแปรและข้อมูลแสดงผล ===
    const { req, activity, school, deptInfo, employees = [], procurement: proc, receipts = [] } = data
    const rawSchoolName = String(school?.name || school?.school_name || 'โรงเรียน').trim()
    const schoolName = rawSchoolName.startsWith('โรงเรียน') ? rawSchoolName : `โรงเรียน${rawSchoolName}`
    const schoolAffiliation = String(school?.affiliation || school?.educational_service_area || data?.affiliation || '').trim()
    const schoolAddress = school?.address || ''
    const deptName = deptInfo?.subdepartment_name || deptInfo?.department_name || 'กลุ่มบริหารงาน'
    const grandTotal = receipts.reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0)
    const hireReceipts = receipts.filter((r: any) => r.expense_category === 'HIRE')
    const isOverWor119Limit = grandTotal > 10000

    const getEmp = (code?: string | null) => {
        if (!code) return '........................................'
        const e = employees.find((x: any) => x.emp_code === code)
        return e ? `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim() : '........................................'
    }
    const findByRole = (keyword: string) => {
        const e = employees.find((x: any) => `${x.position_title || ''} ${x.role_name || ''}`.includes(keyword))
        return e ? `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim() : '........................................'
    }

    const ownerName = getEmp(activity?.emp_code || req?.requester_emp_code || req?.emp_code)
    const officerName = getEmp(proc?.officer_emp_code)
    const headOfficerName = getEmp(proc?.head_officer_emp_code)
    const financeName = findByRole('การเงิน')
    const deputyName = findByRole('รองผู้อำนวยการ')

    const directorEmp =
        employees.find((x: any) => (x.position_title || '').trim() === 'ผู้อำนวยการ' || (x.role_name || '').trim() === 'ผู้อำนวยการโรงเรียน') ||
        employees.find((x: any) => x.emp_code === req?.director_id) ||
        employees.find((x: any) => `${x.position_title || ''} ${x.role_name || ''}`.includes('ผู้อำนวยการ') && !`${x.position_title || ''} ${x.role_name || ''}`.includes('รอง'))
    const directorName = directorEmp
        ? `${directorEmp.prefix || ''}${directorEmp.first_name || ''} ${directorEmp.last_name || ''}`.trim()
        : (school?.director_name || '........................................')

    const isLoanPayment = paymentChannel === 'LOAN'
    const payerName = isLoanPayment ? getEmp(borrowerEmpCode) : financeName
    const payerRoleLabel = isLoanPayment ? 'ผู้ยืมเงิน' : 'ครู/เจ้าหน้าที่การเงิน'

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        paddingTop: '25mm',
        paddingBottom: '20mm',
        paddingLeft: '30mm',
        paddingRight: '20mm',
        fontSize: '15pt',
        lineHeight: 1.15
    }

    const toggleDoc = (key: keyof typeof selectedDocs) => {
        setSelectedDocs(prev => ({ ...prev, [key]: !prev[key] }))
    }

    const selectAllDocs = (checked: boolean) => {
        setSelectedDocs({
            memo119: checked,
            detailTable: checked,
            deliveryNote: checked,
            paymentReceipt: checked ? selectedDocs.paymentReceipt : false,
            receiptAttach: checked
        })
    }

    // ลำดับแผ่นกระดาษที่จะพิมพ์จริงทั้งหมด เพื่อคุม break-after-page ไม่ให้มีหน้าว่างท้ายเล่ม
    const activePageKeys: string[] = []
    if (selectedDocs.memo119) activePageKeys.push('memo119')
    if (selectedDocs.detailTable) activePageKeys.push('detailTable')
    if (selectedDocs.deliveryNote) {
        hireReceipts.forEach((_: any, idx: number) => activePageKeys.push(`deliv-${idx}`))
    }
    if (selectedDocs.paymentReceipt) {
        receipts.forEach((_: any, idx: number) => activePageKeys.push(`payrec-${idx}`))
    }
    if (selectedDocs.receiptAttach) {
        receipts.forEach((_: any, idx: number) => activePageKeys.push(`attach-${idx}`))
    }

    const lastPageKey = activePageKeys[activePageKeys.length - 1] || null
    const getBreakClass = (key: string) =>
        lastPageKey && key !== lastPageKey ? 'print:break-after-page' : ''

    const handlePrint = async () => {
        if (activePageKeys.length === 0) {
            alert('กรุณาติ๊กเลือกเอกสารอย่างน้อย 1 ฉบับก่อนสั่งพิมพ์')
            return
        }
        const prevTitle = document.title
        const safeAct = String(activity?.activity_name || 'ว119').replace(/[\\/:*?"<>|]/g, '').slice(0, 50)
        document.title = `แฟ้มเอกสาร_ว119_${safeAct}`
        try {
            if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
                await (document as any).fonts.ready
            }
        } catch {
            // ignore
        }
        const restore = () => {
            document.title = prevTitle
            window.removeEventListener('afterprint', restore)
        }
        window.addEventListener('afterprint', restore)
        window.print()
        setTimeout(() => { document.title = prevTitle }, 3000)
    }

    const pendingReceipts = receipts.filter((r: any) => !r.voucher_no)
    const allVouchersIssued = receipts.length > 0 && pendingReceipts.length === 0

    const handleIssueAllVouchers = async () => {
        if (receipts.length === 0) return alert('ยังไม่มีรายการใบเสร็จ/ร้านค้าสำหรับออกเลขฎีกา')
        if (pendingReceipts.length === 0) return alert('ออกเลขที่ฎีกาและใบสำคัญครบทุกรายการแล้ว')

        const docType: 'บค' | 'บจ' | 'บย' =
            paymentChannel === 'LOAN' ? 'บย' :
                selectedDocs.paymentReceipt ? 'บค' : 'บจ'

        if (!confirm(`ยืนยันออกเลขที่ฎีกา + ใบสำคัญ (${docType}) และลงสมุดเงินสด จำนวน ${pendingReceipts.length} รายการ?`)) return

        setIsIssuing(true)
        try {
            for (const r of pendingReceipts) {
                const res = await issueVoucherAndCashBook({
                    schoolId: req?.school_id || proc.school_id,
                    sourceType: 'WOR119',
                    docType,
                    paymentChannel,
                    entryDate: r.receipt_date || proc.report_date || new Date().toISOString().split('T')[0],
                    fundType: activity?.fund_type || 'เงินอุดหนุนรายหัว',
                    expenseCategory: detectExpenseCategory(r),
                    payeeName: r.vendor_name || '-',
                    description: `${r.title_label || 'ค่าวัสดุ'} กิจกรรม${activity?.activity_name || ''}`,
                    amount: Number(r.total_amount || 0),
                    requestId,
                    procurementId: proc.id,
                    wor119ReceiptId: r.id
                })
                if (!res.success) throw new Error(res.error)
            }
            alert('ออกเลขที่ฎีกา ใบสำคัญ และบันทึกลงสมุดเงินสดเรียบร้อยแล้ว!')
            await loadData()
        } catch (err: any) {
            alert('เกิดข้อผิดพลาด: ' + err.message)
        } finally {
            setIsIssuing(false)
        }
    }

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <div className="max-w-[210mm] mx-auto mb-6 bg-[#002B49] border border-[#008080] rounded-xl p-4 text-white shadow-xl print:hidden space-y-3">
                  <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>
            <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                        <h1 className="font-bold text-base text-[#98FB98]">แฟ้มเอกสาร ว 119 (วงเงินไม่เกิน 10,000 บาท)</h1>
                        <p className="text-xs text-gray-300">
                            เลขที่ {proc.report_no || '-'} | จำนวน {receipts.length} ร้านค้า/ใบเสร็จ | รวมทั้งสิ้น {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/smartschool/planning/requests/${requestId}/procurement/wor119`} className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg text-xs flex items-center gap-1">
                            <ArrowLeft className="w-4 h-4" /> แก้ไขร้านค้า/ใบเสร็จ
                        </Link>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(prev => !prev)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold border transition ${useThaiNumFont
                                    ? 'bg-amber-600 text-white border-amber-300'
                                    : 'bg-[#0B1528] text-teal-300 border-teal-500/50 hover:bg-gray-800'
                                }`}
                        >
                            {useThaiNumFont ? 'เลขไทย (IT๙)' : 'เลขอารบิก (PSK)'}
                        </button>
                        <button
                            type="button"
                            disabled={activePageKeys.length === 0}
                            onClick={handlePrint}
                            className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 rounded-lg text-xs font-bold flex items-center gap-2 shadow"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ / บันทึก PDF ({activePageKeys.length} หน้า)
                        </button>
                    </div>
                </div>

                {isOverWor119Limit && (
                    <div className="bg-amber-950/80 border border-amber-400/70 rounded-lg px-3 py-2 text-xs text-amber-200 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" />
                        <span>
                            ยอดรวมทั้งสิ้น <strong>{grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</strong> เกินวงเงินเกณฑ์ ว 119 (ไม่เกิน 10,000 บาท) กรุณาตรวจสอบรายการก่อนพิมพ์
                        </span>
                    </div>
                )}

                {/* เลือกฉบับที่ต้องการพิมพ์ */}
                <div className="pt-2 border-t border-gray-700 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#98FB98] font-bold">
                            ติ๊กเลือกฉบับที่จะแสดงและพิมพ์ ({activePageKeys.length} หน้า A4):
                        </span>
                        <div className="flex gap-1.5">
                            <button type="button" onClick={() => selectAllDocs(true)} className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold text-white">
                                เลือกทั้งหมด
                            </button>
                            <button type="button" onClick={() => selectAllDocs(false)} className="px-2.5 py-1 bg-gray-700 hover:bg-gray-600 rounded font-bold text-gray-200">
                                ล้างทั้งหมด
                            </button>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {[
                            { key: 'memo119' as const, label: '1. บันทึกข้อความขอความเห็นชอบ (ว 119)' },
                            { key: 'detailTable' as const, label: '2. รายละเอียดพัสดุแนบท้าย' },
                            { key: 'deliveryNote' as const, label: `3. ใบส่งมอบงานจ้าง (${hireReceipts.length})` },
                            { key: 'paymentReceipt' as const, label: `4. ใบสำคัญรับเงิน (${receipts.length})` },
                            { key: 'receiptAttach' as const, label: `5. แบบติดใบเสร็จรับเงิน (${receipts.length})` }
                        ].map(opt => (
                            <button
                                key={opt.key}
                                type="button"
                                onClick={() => toggleDoc(opt.key)}
                                className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 font-bold ${selectedDocs[opt.key]
                                        ? 'bg-teal-800 border-[#98FB98] text-white'
                                        : 'bg-[#0B1528] border-gray-600 text-gray-400'
                                    }`}
                            >
                                {selectedDocs[opt.key] ? <CheckSquare className="w-3.5 h-3.5 text-[#98FB98]" /> : <Square className="w-3.5 h-3.5" />}
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* แถบออกเลขที่ฎีกา & ใบสำคัญจ่าย (ลงสมุดเงินสดอัตโนมัติ) */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-700 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-gray-300">ช่องทางจ่ายเงิน:</span>
                        <select
                            value={paymentChannel}
                            onChange={e => setPaymentChannel(e.target.value as any)}
                            className="bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-1.5 text-white"
                        >
                            <option value="BANK">โอนเงินธนาคาร ({selectedDocs.paymentReceipt ? 'บค' : 'บจ'})</option>
                            <option value="CASH">เงินสด ({selectedDocs.paymentReceipt ? 'บค' : 'บจ'})</option>
                            <option value="LOAN">จ่ายจากเงินยืม (บย)</option>
                        </select>

                        {isLoanPayment && (
                            <select
                                value={borrowerEmpCode}
                                onChange={e => setBorrowerEmpCode(e.target.value)}
                                className="bg-[#0B1528] border border-amber-400/60 rounded px-2.5 py-1.5 text-amber-200"
                            >
                                <option value="">-- เลือกผู้ยืมเงิน --</option>
                                {employees.map((e: any) => (
                                    <option key={e.emp_code} value={e.emp_code}>
                                        {e.prefix || ''}{e.first_name} {e.last_name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={handleIssueAllVouchers}
                        disabled={isIssuing || receipts.length === 0 || allVouchersIssued}
                        className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded-lg font-bold text-white flex items-center gap-1.5 shadow"
                    >
                        <Receipt className="w-4 h-4" />
                        {receipts.length === 0
                            ? 'ยังไม่มีรายการใบเสร็จ'
                            : allVouchersIssued
                                ? 'ออกเลขฎีกา/ใบสำคัญครบแล้ว'
                                : isIssuing
                                    ? 'กำลังออกเลข...'
                                    : `ออกเลขที่ฎีกา & ใบสำคัญจ่าย (${pendingReceipts.length} รายการ)`}
                    </button>
                </div>
            </div>

            {activePageKeys.length === 0 && (
                <div className="max-w-[210mm] mx-auto bg-[#002B49] border border-amber-500/60 rounded-xl p-8 text-center text-amber-200 text-sm print:hidden">
                    ยังไม่ได้เลือกเอกสารสำหรับแสดงและพิมพ์ — กรุณาติ๊กเลือกฉบับด้านบน
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 1: บันทึกข้อความขอความเห็นชอบ (ว 119) === */}
            {/* ===================================================================== */}
            {selectedDocs.memo119 && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('memo119')}`}
                    style={{ ...pageStyle, fontSize: '14.5pt', lineHeight: 1.12 }}
                >
                    <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div className="space-y-0.5 mb-2">
                        <div>
                            <span className="font-bold text-[18pt] mr-2">ส่วนราชการ</span>
                            {schoolName}{schoolAffiliation ? `  ${schoolAffiliation}` : ''}
                        </div>
                        <div className="flex justify-between">
                            <div><span className="font-bold text-[18pt] mr-2">ที่</span>{proc.report_no || '....................'}</div>
                            <div className="w-[50%]"><span className="font-bold text-[18pt] mr-2">วันที่</span>{toThaiDate(proc.report_date)}</div>
                        </div>
                        <div><span className="font-bold text-[18pt] mr-2">เรื่อง</span>ขอความเห็นชอบการจัดซื้อจัดจ้างพัสดุ และขออนุมัติเบิกงบประมาณ</div>
                        <div><span className="font-bold text-[18pt] mr-2">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="text-justify mb-1" style={{ textIndent: '2.5cm' }}>
                        ตามที่ {deptName} ได้รับอนุญาตให้ดำเนินโครงการ/กิจกรรม{activity?.activity_name || '-'} จึงมีความจำเป็นต้องจัดซื้อจัดจ้างพัสดุ มีรายละเอียดดังต่อไปนี้
                    </div>

                    <div className="pl-6 space-y-0.5 text-justify mb-1.5">
                        <div>1. เหตุผลและความจำเป็น {proc.reason_text || proc.reason || `เพื่อใช้ในกิจกรรม${activity?.activity_name || '-'}`}</div>
                        <div>2. รายละเอียดคุณลักษณะเฉพาะของพัสดุ ดังเอกสารรายการพัสดุที่แนบ</div>
                        <div>3. ราคากลางของพัสดุที่จะจัดซื้อจัดจ้าง {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</div>
                        <div>4. วงเงินที่ขอซื้อ/จ้าง ครั้งนี้ {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท โดยขอใช้เงิน{activity?.fund_type || 'อุดหนุนรายหัว'}</div>
                        <div>5. กำหนดเวลาที่ต้องใช้พัสดุหรือให้งานแล้วเสร็จภายในวันที่ {toThaiDate(proc.delivery_due_date)}</div>
                        <div>6. วิธีที่จะซื้อหรือจ้างโดยวิธีเฉพาะเจาะจง ตามแนวทางปฏิบัติสำหรับกรณีการจัดซื้อจัดจ้างพัสดุที่เกี่ยวกับค่าใช้จ่ายในการบริหารงานที่มีวงเงินการจัดซื้อจัดจ้างครั้งหนึ่งไม่เกิน 10,000 บาท ให้เจ้าหน้าที่หรือผู้ที่ได้รับมอบหมายดำเนินการจัดซื้อจัดจ้างพัสดุไปก่อน แล้วรีบรายงานขอความเห็นชอบ พร้อมด้วยหลักฐานการจัดซื้อจัดจ้างนั้นเสนอต่อหัวหน้าหน่วยงานของรัฐภายใน 5 วันทำการถัดไป</div>
                        <div>7. หลักเกณฑ์การพิจารณาคัดเลือกข้อเสนอ โดยใช้เกณฑ์ราคา</div>
                        <div>8. ในการจัดซื้อจัดจ้างครั้งนี้ เมื่อหัวหน้าหน่วยงานของรัฐให้ความเห็นชอบแล้ว ให้ถือว่ารายงานขอความเห็นชอบดังกล่าวเป็นหลักฐานในการตรวจรับโดยอนุโลม ตามนัยแห่งข้อ 3 หนังสือคณะกรรมการวินิจฉัยปัญหาการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ ด่วนที่สุด ที่ กค (กวจ) 0405.2/ว 119 ลงวันที่ 7 มีนาคม 2561</div>
                    </div>

                    <div className="text-justify mb-1" style={{ textIndent: '2.5cm' }}>
                        ผู้รับผิดชอบโครงการได้ดำเนินการจัดซื้อจัดจ้างพัสดุไปก่อนแล้ว ดังรายละเอียดรายการพัสดุที่แนบ พร้อมนี้ได้แนบหลักฐานการจัดซื้อจัดจ้าง จำนวน {receipts.length} ฉบับ มาด้วยแล้ว ดังนี้
                    </div>

                    <div className="pl-6 space-y-0.5 mb-1.5">
                        {receipts.map((r: any, idx: number) => (
                            <div key={r.id || idx}>
                                <div>
                                    {idx + 1}. {r.title_label || (r.expense_category === 'HIRE' ? 'ค่าจ้าง' : 'ค่าวัสดุ')} {r.items?.length || 0} รายการ {r.expense_category === 'HIRE' ? 'จาก' : 'ซื้อจาก'} {r.vendor_name} {r.vendor_address || ''}
                                </div>
                                <div className="pl-4">
                                    ตามใบเสร็จรับเงินเล่มที่ {r.receipt_book_no || '-'} เลขที่ {r.receipt_no || '-'} ลงวันที่ {toThaiDate(r.receipt_date)} จำนวนเงิน {Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </div>
                            </div>
                        ))}
                        <div className="font-bold pt-0.5">
                            รวมทั้งสิ้นเป็นเงิน {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(grandTotal)}) ขออนุญาตจ่ายค่าพัสดุดังกล่าวจาก {deptName}
                        </div>
                    </div>

                    <div className="mb-2">
                        <div style={{ textIndent: '2.5cm' }}>จึงเรียนมาเพื่อโปรดพิจารณา</div>
                        <div className="pl-12">1. ให้ความเห็นชอบรายงานการขอซื้อขอจ้างพัสดุ และให้ถือว่ารายงานขอความเห็นชอบนี้เป็นหลักฐานในการตรวจรับโดยอนุโลม</div>
                        <div className="pl-12">2. อนุมัติจ่ายเงิน</div>
                    </div>

                    {/* ช่องลงนาม 6 ระดับ */}
                    <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-center pt-1 text-[14pt] break-inside-avoid">
                        <div>
                            <p className="mb-3">ลงชื่อ ....................................... เจ้าหน้าที่/ผู้ได้รับมอบหมาย</p>
                            <p>({ownerName})</p>
                            <p>{toThaiDate(proc.report_date, true)}</p>
                        </div>
                        <div>
                            <p className="font-bold">เห็นควรให้ความเห็นชอบ</p>
                            <p className="mb-3">ลงชื่อ ....................................... เจ้าหน้าที่</p>
                            <p>({officerName})</p>
                            <p>{toThaiDate(proc.report_date, true)}</p>
                        </div>
                        <div>
                            <p className="font-bold">เห็นควรให้ความเห็นชอบ</p>
                            <p className="mb-3">ลงชื่อ ....................................... หัวหน้าเจ้าหน้าที่</p>
                            <p>({headOfficerName})</p>
                            <p>{toThaiDate(proc.report_date, true)}</p>
                        </div>
                        <div>
                            <p className="font-bold">เห็นควรอนุมัติจ่ายเงินตามเสนอ</p>
                            <p className="mb-3">ลงชื่อ ....................................... เจ้าหน้าที่การเงิน</p>
                            <p>({financeName})</p>
                            <p>......../......../........</p>
                        </div>
                        <div>
                            <p className="font-bold">เห็นควรให้ความเห็นชอบ และอนุมัติจ่ายเงิน</p>
                            <p className="mb-3">ลงชื่อ ....................................... รองผู้อำนวยการโรงเรียน</p>
                            <p>({deputyName})</p>
                            <p>......../......../........</p>
                        </div>
                        <div>
                            <p className="font-bold">เห็นชอบ และอนุมัติ</p>
                            <p className="mb-3">ลงชื่อ ....................................... ผู้อำนวยการโรงเรียน</p>
                            <p>({directorName})</p>
                            <p>......../......../........</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 2: รายละเอียดพัสดุที่จัดซื้อจัดจ้าง (แยกตารางตามร้านค้า) === */}
            {/* ===================================================================== */}
            {selectedDocs.detailTable && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('detailTable')}`}
                    style={pageStyle}
                >
                    <div className="font-bold text-center text-[16pt] mb-1">
                        รายละเอียดพัสดุที่จัดซื้อจัดจ้าง โครงการ/กิจกรรม {activity?.activity_name || '-'} จัดซื้อจัดจ้างจาก {receipts.length} ราย ดังนี้
                    </div>
                    <div className="text-center mb-4">
                        แนบบันทึกข้อความขอความเห็นชอบการจัดซื้อจัดจ้าง และขออนุมัติเบิกจ่ายงบประมาณ ลงวันที่ {toThaiDate(proc.report_date)}
                    </div>

                    <div className="space-y-4">
                        {receipts.map((r: any, idx: number) => (
                            <div key={r.id || idx} className="break-inside-avoid">
                                <div className="font-bold">
                                    {idx + 1}. {r.title_label || 'ค่าวัสดุ'} {r.items?.length || 0} รายการ {r.expense_category === 'HIRE' ? 'จาก' : 'ซื้อจาก'} {r.vendor_name} {r.vendor_address || ''}
                                </div>
                                <div className="mb-1">
                                    ตามใบเสร็จรับเงินเล่มที่ {r.receipt_book_no || '-'} เลขที่ {r.receipt_no || '-'} ลงวันที่ {toThaiDate(r.receipt_date)} จำนวนเงิน {Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </div>
                                <table className="w-full border-collapse border border-black text-[14.5pt]">
                                    <thead>
                                        <tr className="text-center font-bold">
                                            <th className="border border-black py-1 w-12">ลำดับที่</th>
                                            <th className="border border-black py-1">รายการ</th>
                                            <th className="border border-black py-1 w-16">จำนวน</th>
                                            <th className="border border-black py-1 w-20">หน่วย</th>
                                            <th className="border border-black py-1 w-24">ราคา</th>
                                            <th className="border border-black py-1 w-28">จำนวนเงิน</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(r.items || []).map((it: any, iIdx: number) => (
                                            <tr key={it.id || iIdx}>
                                                <td className="border border-black py-0.5 text-center">{iIdx + 1}</td>
                                                <td className="border border-black py-0.5 px-2">{it.item_name}</td>
                                                <td className="border border-black py-0.5 text-center">{it.qty}</td>
                                                <td className="border border-black py-0.5 text-center">{it.unit}</td>
                                                <td className="border border-black py-0.5 px-2 text-right">{Number(it.unit_price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                <td className="border border-black py-0.5 px-2 text-right">{Number(it.total_price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        ))}
                                        <tr className="font-bold">
                                            <td colSpan={3} className="border border-black py-1 px-2 text-right">รวมเงิน</td>
                                            <td colSpan={2} className="border border-black py-1 px-2 text-center">{ThaiBahtText(Number(r.total_amount || 0))}</td>
                                            <td className="border border-black py-1 px-2 text-right">{Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        ))}
                    </div>

                    <div className="mt-4 font-bold text-center text-[16pt]">
                        รวม {receipts.length} ราย เป็นเงินทั้งสิ้น {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(grandTotal)})
                    </div>

                    <div className="mt-8 flex justify-end pr-8 break-inside-avoid">
                        <div className="text-center">
                            <p className="mb-4">ลงชื่อ ............................................. ผู้รับผิดชอบโครงการ</p>
                            <p>({ownerName})</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 3: ใบส่งมอบงานจ้าง (เฉพาะรายการประเภท HIRE) === */}
            {/* ===================================================================== */}
            {selectedDocs.deliveryNote && hireReceipts.map((r: any, idx: number) => (
                <div
                    key={r.id ? `deliv-${r.id}` : `deliv-${idx}`}
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass(`deliv-${idx}`)}`}
                    style={pageStyle}
                >
                    <div className="text-center font-bold text-[18pt] mb-4">ใบส่งมอบงานจ้าง</div>

                    <div className="mb-4" style={{ paddingLeft: '50%' }}>
                        <div>เขียนที่ {schoolName}</div>
                        {schoolAddress && <div>{schoolAddress}</div>}
                    </div>

                    <div className="text-center mb-5">วันที่ {toThaiDate(r.receipt_date || proc.report_date)}</div>

                    <div className="space-y-2 mb-5">
                        <div><span className="font-bold mr-4">เรื่อง</span>ส่งมอบงานจ้าง และแจ้งหนี้ขอเบิกเงิน</div>
                        <div><span className="font-bold mr-4">เรียน</span>ผู้ตรวจรับพัสดุ/ประธานกรรมการตรวจรับพัสดุ</div>
                    </div>

                    <div className="text-justify leading-relaxed mb-4" style={{ textIndent: '2.5cm' }}>
                        ตามที่ {schoolName} ได้ว่าจ้างให้ข้าพเจ้า {r.vendor_name} ดำเนินการ{r.title_label || 'จ้างเหมาบริการ'} โครงการ/กิจกรรม{activity?.activity_name || '-'} ตามข้อตกลง/ใบสั่งจ้าง เลขที่ {proc.report_no || '............'} ลงวันที่ {toThaiDate(proc.report_date)} ในวงเงิน {Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(Number(r.total_amount || 0))}) นั้น
                    </div>

                    <div className="text-justify leading-relaxed mb-6" style={{ textIndent: '2.5cm' }}>
                        บัดนี้ ข้าพเจ้าได้ปฏิบัติงานตามรายละเอียดการจ้างแล้วเสร็จเรียบร้อยตามกำหนด จึงขอส่งมอบงานจ้าง และขอเบิกเงินค่าจ้าง จำนวนเงิน {Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(Number(r.total_amount || 0))})
                    </div>

                    <div className="mb-12" style={{ textIndent: '2.5cm' }}>จึงเรียนมาเพื่อทราบและดำเนินการต่อไป</div>

                    <div style={{ paddingLeft: '45%' }} className="text-center space-y-1 break-inside-avoid">
                        <p className="mb-4">...........................................................</p>
                        <p>( {r.vendor_name} )</p>
                        <p>ผู้รับจ้าง</p>
                    </div>
                </div>
            ))}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 4: ใบสำคัญรับเงิน (กรณีผู้รับจ้างไม่มีใบเสร็จรับเงิน) === */}
            {/* ===================================================================== */}
            {selectedDocs.paymentReceipt && receipts.map((r: any, idx: number) => (
                <div
                    key={r.id ? `payrec-${r.id}` : `payrec-${idx}`}
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass(`payrec-${idx}`)}`}
                    style={pageStyle}
                >
                    <div className="text-center font-bold text-[18pt] mb-4">ใบสำคัญรับเงิน</div>

                    <div className="mb-3" style={{ paddingLeft: '50%' }}>
                        <div>ที่ทำการ {schoolName}</div>
                        <div>วันที่ {toThaiDate(r.receipt_date || proc.report_date)}</div>
                    </div>

                    <div className="leading-relaxed mb-4" style={{ textIndent: '1.5cm' }}>
                        ข้าพเจ้า <span className="font-bold">{r.vendor_name}</span> อยู่บ้านเลขที่ {r.vendor_address || '................................................................'} ได้รับเงินจาก <span className="font-bold">{schoolName}</span> ดังรายการต่อไปนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[14.5pt] mb-4">
                        <thead>
                            <tr className="text-center font-bold">
                                <th className="border border-black py-1 w-12">ที่</th>
                                <th className="border border-black py-1">รายการ</th>
                                <th className="border border-black py-1 w-32">จำนวนเงิน (บาท)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(r.items || []).map((it: any, iIdx: number) => (
                                <tr key={it.id || iIdx}>
                                    <td className="border border-black py-1 text-center">{iIdx + 1}</td>
                                    <td className="border border-black py-1 px-2">{it.item_name} ({it.qty} {it.unit})</td>
                                    <td className="border border-black py-1 px-2 text-right">{Number(it.total_price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                </tr>
                            ))}
                            <tr className="font-bold">
                                <td colSpan={2} className="border border-black py-1 px-2 text-right">รวมเงินทั้งสิ้น ({ThaiBahtText(Number(r.total_amount || 0))})</td>
                                <td className="border border-black py-1 px-2 text-right">{Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="grid grid-cols-2 gap-8 mt-14 text-center break-inside-avoid">
                        <div>
                            <p className="mb-4">ลงชื่อ ............................................. ผู้รับเงิน</p>
                            <p>( {r.vendor_name} )</p>
                        </div>
                        <div>
                            <p className="mb-4">ลงชื่อ ............................................. ผู้จ่ายเงิน</p>
                            <p>( {payerName} )</p>
                            {isLoanPayment && <p className="text-[13.5pt]">ผู้ยืมเงิน</p>}
                        </div>
                    </div>
                </div>
            ))}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 5: แบบติดใบเสร็จรับเงิน / ใบส่งของ (แยกตามใบเสร็จ) === */}
            {/* ===================================================================== */}
            {selectedDocs.receiptAttach && receipts.map((r: any, idx: number) => (
                <div
                    key={r.id ? `attach-${r.id}` : `attach-${idx}`}
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 flex flex-col justify-between ${getBreakClass(`attach-${idx}`)}`}
                    style={pageStyle}
                >
                    <div>
                        <div className="flex justify-end">
                            <div className="w-56 space-y-1 text-right">
                                <div>ใบสำคัญที่ <span className="font-bold">{r.payment_doc_no || '........................'}</span></div>
                                <div>ฎีกาที่ <span className="font-bold">{r.voucher_no || '........................'}</span></div>
                            </div>
                        </div>
                        <div className="flex justify-between items-center mt-2 mb-6">
                            <div className="font-bold">หมวดรายจ่าย &nbsp;&nbsp; {detectExpenseCategory(r)}</div>
                            <div>{schoolName}</div>
                        </div>
                        <div className="text-center text-gray-500 mt-10">
                            ..........ติดใบส่งของ, ใบเสร็จรับเงิน..........
                        </div>
                    </div>

                    {/* ส่วนรับรองการจ่ายเงินด้านล่าง */}
                    <div className="pt-6 border-t border-dashed border-gray-400 break-inside-avoid">
                        <div className="font-bold text-center mb-2">
                            ขอรับรองว่าได้จ่ายเงิน {activity?.fund_type || 'อุดหนุนรายหัว'} ตามใบสำคัญนี้
                        </div>
                        <div className="space-y-1 mb-6">
                            <div>
                                เพื่อเป็น{r.title_label || 'ค่าวัสดุ'} {r.items?.length || 0} รายการ {r.expense_category === 'HIRE' ? 'จาก' : 'ซื้อจาก'} {r.vendor_name} {r.vendor_address || ''}
                            </div>
                            <div>
                                ตามใบเสร็จรับเงินเล่มที่ {r.receipt_book_no || '-'} เลขที่ {r.receipt_no || '-'} ลงวันที่ {toThaiDate(r.receipt_date)} จำนวนเงิน {Number(r.total_amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                            </div>
                            <div>({ThaiBahtText(Number(r.total_amount || 0))})</div>
                        </div>

                        <div style={{ paddingLeft: '45%' }} className="text-center space-y-5">
                            <div>
                                <p className="mb-4">ลงชื่อ ........................................... ผู้จ่ายเงิน</p>
                                <p className="font-bold">({payerName})</p>
                                <p className="font-bold">{payerRoleLabel}</p>
                                <p>........../........../..........</p>
                            </div>

                            {isLoanPayment && (
                                <div className="pt-2 border-t border-dotted border-gray-400">
                                    <p className="font-bold mb-3">ตรวจแล้ว</p>
                                    <p className="mb-4">ลงชื่อ ...........................................</p>
                                    <p className="font-bold">({financeName})</p>
                                    <p className="font-bold">ครู/เจ้าหน้าที่การเงิน</p>
                                    <p>........../........../..........</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            ))}

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4; }
                    body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}