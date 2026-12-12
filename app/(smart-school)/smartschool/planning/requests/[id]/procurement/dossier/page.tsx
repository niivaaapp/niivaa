'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, Settings2, CheckSquare, Square, FileText, Calculator, Info, ExternalLink, X, Receipt, RefreshCw, ArrowLeft } from 'lucide-react'
import { getProcurementHeaderAndDocNo, registerProcurementDocNo, type ProcurementAutoDocInfo } from '../doc-no-actions'
import { getProcurementSetupData } from '../actions'
import { getExecutionSetupData } from '../execution/actions'
import { issueVoucherAndCashBook } from '../../../../../finance/doc-actions'
import InventorySyncPanel from '../../../../../inventory/InventorySyncPanel'

const toThaiDate = (dateString?: string | null, shortMonth = false) => {
    if (!dateString) return '......../......../........'
    const monthsShort = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    const monthsFull = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
    const m = String(dateString).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (m) {
        const y = Number(m[1]) + 543
        const mo = Number(m[2]) - 1
        const d = Number(m[3])
        return `${d} ${shortMonth ? monthsShort[mo] : monthsFull[mo]} ${y}`
    }
    const d = new Date(dateString)
    if (isNaN(d.getTime())) return '......../......../........'
    return `${d.getDate()} ${shortMonth ? monthsShort[d.getMonth()] : monthsFull[d.getMonth()]} ${d.getFullYear() + 543}`
}

const ThaiBahtText = (num: number): string => {
    const safeNum = Number.isFinite(num) ? Math.abs(num) : 0
    const thb = safeNum.toFixed(2).split('.')
    const numText = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const digitText = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    let result = '', baht = thb[0], satang = thb[1]

    if (Number(baht) === 0) result = 'ศูนย์'
    else {
        const len = baht.length
        for (let i = 0; i < len; i++) {
            const digit = parseInt(baht.charAt(i)), position = len - i - 1
            if (digit !== 0) {
                if (position === 0 && digit === 1 && len > 1) result += 'เอ็ด'
                else if (position === 1 && digit === 1) result += ''
                else if (position === 1 && digit === 2) result += 'ยี่'
                else result += numText[digit]
                result += digitText[position]
            }
        }
    }
    result += 'บาท'
    if (Number(satang) === 0) result += 'ถ้วน'
    else {
        const len = satang.length
        for (let i = 0; i < len; i++) {
            const digit = parseInt(satang.charAt(i)), position = len - i - 1
            if (digit !== 0) {
                if (position === 0 && digit === 1 && len > 1) result += 'เอ็ด'
                else if (position === 1 && digit === 1) result += ''
                else if (position === 1 && digit === 2) result += 'ยี่'
                else result += numText[digit]
                result += digitText[position]
            }
        }
        result += 'สตางค์'
    }
    return result
}

// แปลงเลขที่ใบตรวจรับให้เป็นรูปแบบ "ร 001/2569" เสมอ
const formatInspectionNo = (rawNo?: string | null) => {
    if (!rawNo) return 'ร ......../........'
    if (rawNo.startsWith('ร ')) return rawNo
    const parts = rawNo.split('/')
    if (parts.length === 2 && !isNaN(Number(parts[0]))) {
        return `ร ${String(Number(parts[0])).padStart(3, '0')}/${parts[1]}`
    }
    return `ร ${rawNo}`
}

// แปลงเลขที่ใบเบิกพัสดุให้เป็นรูปแบบ "บ 001/2569" เสมอ
const formatRequisitionNo = (rawNo?: string | null) => {
    if (!rawNo) return 'บ ......../........'
    if (rawNo.startsWith('บ ')) return rawNo
    const parts = rawNo.split('/')
    if (parts.length === 2 && !isNaN(Number(parts[0]))) {
        return `บ ${String(Number(parts[0])).padStart(3, '0')}/${parts[1]}`
    }
    return `บ ${rawNo}`
}

const getProcurementMethodLabel = (method?: string | null) => {
    switch (method) {
        case 'E_MARKET': return 'วิธีตลาดอิเล็กทรอนิกส์ (e-market)'
        case 'E_BIDDING': return 'วิธีประกวดราคาอิเล็กทรอนิกส์ (e-bidding)'
        case 'SELECTION': return 'วิธีคัดเลือก'
        case 'SPECIFIC':
        default: return 'วิธีเฉพาะเจาะจง'
    }
}

export default function ProcurementDossierPage() {
    const params = useParams()
    const requestId = params.id as string
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [isLoading, setIsLoading] = useState(true)
    const [procData, setProcData] = useState<any>(null)
    const [execData, setExecData] = useState<any>(null)

    const [selectedDocs, setSelectedDocs] = useState({
        quotation: true,
        evalReport: true,
        announce: true,
        po: true,
        inspection: true,
        requisition: true,
        deliveryNote: true,    // 7. ใบส่งมอบงานจ้าง (เฉพาะงานจ้าง)
        paymentReceipt: false, // 8. ใบสำคัญรับเงิน (ติ๊กเลือกกรณีไม่มีใบเสร็จรับเงิน)
        receiptAttach: true    // 9. แบบติดใบส่งของ/ใบเสร็จรับเงิน
    })
    // ติ๊กเลือกหน้าย่อยของใบตรวจรับพัสดุ (หน้า 1 / หน้า 2)
    const [inspectPages, setInspectPages] = useState({ page1: true, page2: true })

    // ลอจิกควบคุมการจ่ายจากเงินยืม
    const [isLoanPayment, setIsLoanPayment] = useState(false)
    const [borrowerEmpCode, setBorrowerEmpCode] = useState<string>('')
    const [isIssuing, setIsIssuing] = useState(false)
    const [payChannel, setPayChannel] = useState<'CASH' | 'BANK'>('BANK')
    // ตั้งค่าสำหรับส่วนเจ้าหน้าที่การเงิน & ผอ. อนุมัติจ่ายเงิน (แก้ไขได้อิสระ)
    const [hasWithholdingTax, setHasWithholdingTax] = useState(true) // ค่าเริ่มต้น: หักภาษี ณ ที่จ่าย 1%
    const [customWhtAmount, setCustomWhtAmount] = useState<number | null>(null)
    const [penaltyAmount, setPenaltyAmount] = useState<number>(0)
    const [financeDate, setFinanceDate] = useState<string>('')
    const [directorPayDate, setDirectorPayDate] = useState<string>('')
    const [taxFormType, setTaxFormType] = useState<'ภ.ง.ด.1' | 'ภ.ง.ด.3' | 'ภ.ง.ด.53'>('ภ.ง.ด.3')
    const [syncFinancialLedger, setSyncFinancialLedger] = useState(true)
    const [issuedTaxDocNo, setIssuedTaxDocNo] = useState<string | null>(null)
    const [showTaxRuleModal, setShowTaxRuleModal] = useState(false)

    const [affiliation, setAffiliation] = useState('')
    const [evalDocInfo, setEvalDocInfo] = useState<ProcurementAutoDocInfo | null>(null)
    const [evalReportDocNo, setEvalReportDocNo] = useState('')
    const [isRegisteringDocNo, setIsRegisteringDocNo] = useState(false)

    useEffect(() => {
        const load = async () => {
            if (!requestId) return
            const [pRes, eRes] = await Promise.all([
                getProcurementSetupData(requestId),
                getExecutionSetupData(requestId)
            ])
            if (pRes.success) setProcData(pRes.data)
            if (eRes.success) {
                setExecData(eRes.data)
                const baseInspDate = eRes.data?.existingExecution?.inspection_date || new Date().toISOString().split('T')[0]
                setFinanceDate(baseInspDate)
                setDirectorPayDate(baseInspDate)
                setBorrowerEmpCode(
                    eRes.data?.existingExecution?.requester_emp_code ||
                    pRes.data?.activity?.emp_code ||
                    ''
                )
                const matchedVendor = (eRes.data?.vendors || []).find(
                    (v: any) => v.id === eRes.data?.existingExecution?.vendor_id
                )
                const vName = String(matchedVendor?.vendor_name || '')
                if (/บริษัท|บจก|หจก|ห้างหุ้นส่วน|จำกัด|สหกรณ์/.test(vName)) {
                    setTaxFormType('ภ.ง.ด.53')
                } else {
                    setTaxFormType('ภ.ง.ด.3')
                }
            }
            const schoolId = pRes.data?.existingProcurement?.school_id || pRes.data?.school?.id
            if (schoolId) {
                const evalDate = eRes.data?.existingExecution?.eval_report_date || new Date().toISOString().split('T')[0]
                const actName = pRes.data?.activity?.activity_name || ''
                const poRef = eRes.data?.existingExecution?.po_no || String(pRes.data?.existingProcurement?.id || requestId).slice(0, 6)
                const subjectKey = `รายงานผลการพิจารณาและขออนุมัติสั่ง${pRes.data?.existingProcurement?.procurement_type === 'BUY' ? 'ซื้อ' : 'จ้าง'} ${actName} [${poRef}]`.trim()

                const headerRes = await getProcurementHeaderAndDocNo({
                    schoolId,
                    docDate: evalDate,
                    subjectKey
                })
                if (headerRes.success && headerRes.data) {
                    setAffiliation(headerRes.data.affiliation)
                    setEvalDocInfo(headerRes.data)
                    setEvalReportDocNo(headerRes.data.full_doc_no)
                }
            }
            setIsLoading(false)
        }
        load()
    }, [requestId])

    if (isLoading) {
        return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังจัดเตรียมแฟ้มเอกสาร A4 ครบชุด...</div>
    }

    if (!procData?.existingProcurement || !execData?.existingExecution) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white flex flex-col justify-center items-center gap-4">
                <p className="text-amber-400 font-bold">ยังไม่ได้ตั้งค่าข้อมูลการดำเนินการสั่งซื้อ/สั่งจ้าง</p>
                <Link href={`/smartschool/planning/requests/${requestId}/procurement/execution`} className="px-5 py-2 bg-[#008080] rounded-lg font-bold">
                    ไปหน้าตั้งค่าข้อมูล 6 เอกสาร
                </Link>
            </div>
        )
    }

    const { activity, school, deptInfo, employees, materials, existingProcurement: proc, existingCommittees: committees } = procData
    const { existingExecution: exec, vendors } = execData

    const vendor = (vendors || []).find((v: any) => v.id === exec.vendor_id)
    const schoolName = school?.name || 'โรงเรียน...'
    const originDeptName = [deptInfo?.subdepartment_name, deptInfo?.department_name].filter(Boolean).join(' ') || 'งานต้นเรื่อง'

    const isBuy = proc.procurement_type === 'BUY'
    const isConstruction = proc.procurement_type === 'CONSTRUCTION'
    const methodLabel = getProcurementMethodLabel(proc.procurement_method)
    const actionWord = isBuy ? 'ซื้อ' : 'จ้าง'
    const docTypePO = isBuy ? 'ใบสั่งซื้อ' : 'ใบสั่งจ้าง'
    const docTypeInspect = isBuy ? 'ใบตรวจรับพัสดุ' : 'ใบตรวจรับงานจ้าง'
    const inspectClause = isConstruction ? 'ข้อ 176(4)' : 'ข้อ 175(4)'

    const getEmp = (empCode?: string | null) => {
        const emp = (employees || []).find((e: any) => e.emp_code === empCode)
        if (!emp) return { fullName: '........................................', position: 'ครู' }
        return {
            fullName: `${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
            position: emp.position_title || emp.academic_standing || 'ครู'
        }
    }

    const directorEmp = (employees || []).find((e: any) => (e.role_name || '') === 'ผู้อำนวยการโรงเรียน')
    const directorName = directorEmp ? `${directorEmp.prefix || ''}${directorEmp.first_name} ${directorEmp.last_name}` : '........................................'

    const financeEmp = (employees || []).find((e: any) => (e.role_name || '').includes('การเงิน'))
    const financeName = financeEmp ? `${financeEmp.prefix || ''}${financeEmp.first_name} ${financeEmp.last_name}` : '........................................'

    const officer = getEmp(proc.officer_emp_code)
    const headOfficer = getEmp(proc.head_officer_emp_code)
    const requester = getEmp(exec.requester_emp_code)
    const isHire = proc.procurement_type === 'HIRE'
    const schoolAddress = school?.address || ''
    const vendorName = vendor?.vendor_name || '........................................'
    const vendorAddress = vendor?.address || '................................................................'

    // ลอจิกผู้จ่ายเงิน: ปกติ = เจ้าหน้าที่การเงิน | กรณีจ่ายจากเงินยืม = ผู้ยืมเงิน
    const borrower = getEmp(borrowerEmpCode)
    const payerName = isLoanPayment ? borrower.fullName : financeName
    const payerRoleLabel = isLoanPayment ? 'ผู้ยืมเงิน' : 'ครู/เจ้าหน้าที่การเงิน'

    // ระบุหมวดรายจ่ายอัตโนมัติสำหรับใบติดใบส่งของ/ใบเสร็จรับเงิน
    const allItemNames = (materials || []).map((m: any) => m.item_name).join(' ')
    const autoExpenseCategory =
        /ค่าไฟฟ้า|ค่าน้ำประปา|ค่าโทรศัพท์|อินเทอร์เน็ต|ไปรษณีย์|สาธารณูปโภค/.test(allItemNames) ? 'ค่าสาธารณูปโภค' :
            /จ้างครู|จ้างบุคคล|ค่าตอบแทน|วิทยากร|สมนาคุณ/.test(allItemNames) ? 'ค่าตอบแทน' :
                (isHire || isConstruction) ? 'ค่าใช้สอย' : 'ค่าวัสดุ'

    const purchaseList = (committees || []).filter((c: any) => c.committee_group === 'PURCHASE_COMMITTEE')
    const inspectList = (committees || []).filter((c: any) => c.committee_group === 'INSPECTION')

    // คำนวณยอดการเงิน (สำหรับหน้า 2 ใบตรวจรับ)
    const netAmount = Number(exec.net_amount || proc.total_budget || 0)
    const vatAmount = Number(exec.vat_amount || 0)
    const beforeVat = exec.vat_mode === 'INCLUDE_7' ? Number((netAmount - vatAmount).toFixed(2)) : Number(exec.quoted_total || netAmount)
    const autoWht = hasWithholdingTax ? Number((beforeVat * 0.01).toFixed(2)) : 0
    const whtAmount = hasWithholdingTax ? (customWhtAmount !== null ? customWhtAmount : autoWht) : 0
    const finalPayAmount = Math.max(0, Number((netAmount - whtAmount - penaltyAmount).toFixed(2)))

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

    const selectAllVisibleDocs = (checked: boolean) => {
        setSelectedDocs({
            quotation: checked,
            evalReport: checked,
            announce: checked,
            po: checked,
            inspection: checked,
            requisition: checked,
            deliveryNote: checked,
            paymentReceipt: checked ? selectedDocs.paymentReceipt : false,
            receiptAttach: checked
        })
        if (checked) setInspectPages({ page1: true, page2: true })
    }

    const selectInspectAndPayPreset = () => {
        setSelectedDocs({
            quotation: false,
            evalReport: false,
            announce: false,
            po: false,
            inspection: true,
            requisition: isBuy,
            deliveryNote: !isBuy,
            paymentReceipt: selectedDocs.paymentReceipt,
            receiptAttach: true
        })
        setInspectPages({ page1: true, page2: true })
    }

    const docOptions: { key: keyof typeof selectedDocs; label: string; show: boolean }[] = [
        { key: 'quotation', label: '1. ใบเสนอราคา', show: true },
        { key: 'evalReport', label: '2. รายงานผลการพิจารณา', show: true },
        { key: 'announce', label: '3. ประกาศผู้ชนะฯ', show: true },
        { key: 'po', label: `4. ${docTypePO} (PO)`, show: true },
        { key: 'inspection', label: `5. ${docTypeInspect} (2 หน้า)`, show: true },
        { key: 'requisition', label: '6. ใบเบิกพัสดุ', show: isBuy },
        { key: 'deliveryNote', label: '7. ใบส่งมอบงานจ้าง', show: !isBuy },
        { key: 'paymentReceipt', label: '8. ใบสำคัญรับเงิน (ไม่มีใบเสร็จ)', show: true },
        { key: 'receiptAttach', label: '9. ใบติดใบส่งของ/ใบเสร็จ', show: true }
    ]

    // ลำดับหน้าที่เปิดพิมพ์จริง เพื่อคุม break-after-page ให้ครบทุกแผ่นยกเว้นแผ่นสุดท้าย (กันหน้าว่าง)
    const activePageKeys: string[] = []
    if (selectedDocs.quotation) activePageKeys.push('quotation')
    if (selectedDocs.evalReport) activePageKeys.push('evalReport')
    if (selectedDocs.announce) activePageKeys.push('announce')
    if (selectedDocs.po) activePageKeys.push('po')
    if (selectedDocs.inspection && inspectPages.page1) activePageKeys.push('inspection_1')
    if (selectedDocs.inspection && inspectPages.page2) activePageKeys.push('inspection_2')
    if (isBuy && selectedDocs.requisition) activePageKeys.push('requisition')
    if (!isBuy && selectedDocs.deliveryNote) activePageKeys.push('deliveryNote')
    if (selectedDocs.paymentReceipt) activePageKeys.push('paymentReceipt')
    if (selectedDocs.receiptAttach) activePageKeys.push('receiptAttach')

    const lastActivePageKey = activePageKeys[activePageKeys.length - 1] || null
    const getBreakClass = (pageKey: string) =>
        lastActivePageKey && pageKey !== lastActivePageKey ? 'print:break-after-page' : ''

    const handlePrintDossier = async () => {
        if (activePageKeys.length === 0) {
            alert('กรุณาติ๊กเลือกเอกสารย่อยอย่างน้อย 1 รายการก่อนสั่งพิมพ์')
            return
        }
        const prevTitle = document.title
        const safeAct = String(activity?.activity_name || 'พัสดุ').replace(/[\\/:*?"<>|]/g, '').slice(0, 50)
        document.title = `แฟ้มเอกสารพัสดุ_${safeAct}`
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

    const handleIssueDossierVoucher = async () => {
        if (proc.voucher_no) return alert(`ออกเลขแล้ว: ฎีกาที่ ${proc.voucher_no} / ใบสำคัญที่ ${proc.payment_doc_no}`)

        const docType: 'บค' | 'บจ' | 'บย' =
            isLoanPayment ? 'บย' :
                selectedDocs.paymentReceipt ? 'บค' : 'บจ'
        const channel: 'CASH' | 'BANK' | 'LOAN' = isLoanPayment ? 'LOAN' : payChannel

        const whtConfirmLine = hasWithholdingTax && whtAmount > 0
            ? `\n- หักภาษี ณ ที่จ่าย (${taxFormType}): ${whtAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท (เข้าทะเบียนภาษีอัตโนมัติ)`
            : '\n- ไม่มีการหักภาษี ณ ที่จ่าย'

        if (!confirm(`ยืนยันออกเลขที่ฎีกา + ใบสำคัญ (${docType}) เป็นเงิน ${netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท?${whtConfirmLine}`)) return

        setIsIssuing(true)
        try {
            const res = await issueVoucherAndCashBook({
                schoolId: proc.school_id,
                sourceType: isLoanPayment ? 'LOAN' : 'PROCUREMENT_NORMAL',
                docType,
                paymentChannel: channel,
                entryDate: directorPayDate || exec.inspection_date || new Date().toISOString().split('T')[0],
                fundType: activity?.fund_type || 'เงินอุดหนุนรายหัว',
                expenseCategory: autoExpenseCategory,
                payeeName: vendorName,
                description: `ค่า${isBuy ? 'วัสดุ' : 'จ้างเหมา'} กิจกรรม${activity?.activity_name || ''}`,
                amount: netAmount,
                requestId,
                procurementId: proc.id,
                whtAmount: hasWithholdingTax ? whtAmount : 0,
                baseAmount: beforeVat,
                taxFormType,
                payeeTaxId: vendor?.tax_id || '',
                payeeAddress: vendor?.address || '',
                penaltyAmount,
                syncFinancialLedger
            })
            if (!res.success) throw new Error(res.error)

            setProcData((prev: any) => ({
                ...prev,
                existingProcurement: {
                    ...prev.existingProcurement,
                    voucher_no: res.voucherNo,
                    payment_doc_no: res.paymentDocNo
                }
            }))
            if (res.taxDocNo) setIssuedTaxDocNo(res.taxDocNo)

            alert(
                `ออกเลขสำเร็จ!\nฎีกาที่: ${res.voucherNo}\nใบสำคัญที่: ${res.paymentDocNo}` +
                (res.taxDocNo ? `\nทะเบียนภาษี ณ ที่จ่าย: ${res.taxDocNo} (พร้อมนำส่งสรรพากรแล้ว)` : '')
            )
        } catch (err: any) {
            alert('เกิดข้อผิดพลาด: ' + err.message)
        } finally {
            setIsIssuing(false)
        }
    }

    const evalDocSubjectKey = `รายงานผลการพิจารณาและขออนุมัติสั่ง${actionWord} ${activity?.activity_name || ''} [${exec.po_no || String(proc.id || requestId).slice(0, 6)}]`.trim()

    const handleRefreshEvalDocNo = async () => {
        const res = await getProcurementHeaderAndDocNo({
            schoolId: proc.school_id,
            docDate: exec.eval_report_date || new Date().toISOString().split('T')[0],
            subjectKey: evalDocSubjectKey
        })
        if (res.success && res.data) {
            setAffiliation(res.data.affiliation)
            setEvalDocInfo(res.data)
            setEvalReportDocNo(res.data.full_doc_no)
        }
    }

    const handleRegisterEvalDocNo = async () => {
        if (!evalDocInfo) return
        if (evalDocInfo.is_registered) return alert(`ลงทะเบียนเลขที่ ${evalReportDocNo} ในทะเบียนหนังสือแล้ว`)
        if (!confirm(`ยืนยันออกเลขที่บันทึกข้อความ "${evalReportDocNo}" (${evalDocInfo.subdepartment_name}) ลงทะเบียนหนังสือ?`)) return

        setIsRegisteringDocNo(true)
        try {
            const res = await registerProcurementDocNo({
                schoolId: proc.school_id,
                departmentId: evalDocInfo.department_id,
                docPrefix: evalDocInfo.doc_prefix,
                docDate: exec.eval_report_date || new Date().toISOString().split('T')[0],
                customFullDocNo: evalReportDocNo,
                subject: evalDocSubjectKey
            })
            if (!res.success) throw new Error(res.error)
            setEvalReportDocNo(res.fullDocNo || evalReportDocNo)
            setEvalDocInfo(prev => (prev ? { ...prev, full_doc_no: res.fullDocNo || evalReportDocNo, is_registered: true } : prev))
            alert(`บันทึกเลขที่บันทึกข้อความสำเร็จ: ${res.fullDocNo}`)
        } catch (err: any) {
            alert('บันทึกเลขที่หนังสือไม่สำเร็จ: ' + err.message)
        } finally {
            setIsRegisteringDocNo(false)
        }
    }

    return (
        <div className="min-h-screen bg-[#0B1528] p-4 md:p-6 flex flex-col items-center font-sans pb-20">

            {/* === TOOLBAR ควบคุมการเลือกเอกสาร การเงิน และการพิมพ์ (ซ่อนเมื่อพิมพ์) === */}
            <div className="w-full max-w-[210mm] mb-6 bg-[#002B49] p-4 rounded-xl border border-[#008080]/50 shadow-xl print:hidden space-y-3">
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2 bg-[#0B1528] px-2.5 py-1.5 rounded-lg border border-teal-500/50">
                            <div className="w-7 h-7 rounded bg-gradient-to-br from-teal-400 to-[#008080] flex items-center justify-center font-black text-[#0B1528] text-sm">N</div>
                            <span className="text-xs font-bold text-[#98FB98]">NiiVaa SmartSchool</span>
                        </div>
                        <span className="text-white font-bold text-sm">แฟ้มเอกสารดำเนินการพัสดุ (A4)</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={`/smartschool/planning/requests/${requestId}/procurement/execution`} className="px-3 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs border border-gray-600 flex items-center gap-1">
                            <Settings2 className="w-4 h-4" /> แก้ไขข้อมูล
                        </Link>
                        <Link href={`/smartschool/planning/requests/${requestId}/procurement/preview`} className="px-3 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs border border-gray-600 flex items-center gap-1">
                            <FileText className="w-4 h-4" /> รายงาน/คำสั่ง (ชุดที่ 1)
                        </Link>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(prev => !prev)}
                            className={`px-3 py-2 rounded-lg text-xs font-bold border transition ${useThaiNumFont
                                ? 'bg-amber-600 text-white border-amber-300'
                                : 'bg-[#0B1528] text-teal-300 border-teal-500/50 hover:bg-gray-800'
                                }`}
                        >
                            ฟอนต์: {useThaiNumFont ? 'TH SarabunIT๙ (เลขไทย)' : 'TH SarabunPSK (เลขอารบิก)'}
                        </button>
                        <button
                            type="button"
                            disabled={activePageKeys.length === 0}
                            onClick={handlePrintDossier}
                            className="px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-lg"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ / บันทึก PDF ({activePageKeys.length} หน้า)
                        </button>
                    </div>
                </div>

                {/* แถบติ๊กเลือกเอกสารย่อย + ปุ่มเลือกด่วน */}
                <div className="pt-2 border-t border-gray-700 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-[#98FB98] font-bold">
                            ติ๊กเลือกเอกสารย่อยที่จะแสดงและพิมพ์ ({activePageKeys.length} หน้า A4):
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                            <button type="button" onClick={() => selectAllVisibleDocs(true)} className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 text-white rounded font-bold">
                                เลือกทั้งหมด
                            </button>
                            <button type="button" onClick={selectInspectAndPayPreset} className="px-2.5 py-1 bg-amber-700 hover:bg-amber-600 text-white rounded font-bold">
                                เฉพาะตรวจรับ-เบิก-ใบสำคัญ
                            </button>
                            <button type="button" onClick={() => selectAllVisibleDocs(false)} className="px-2.5 py-1 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded font-bold">
                                ล้างทั้งหมด
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center">
                        {docOptions.filter(d => d.show).map(doc => (
                            <div key={doc.key} className="flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => toggleDoc(doc.key)}
                                    className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1.5 border ${selectedDocs[doc.key] ? 'bg-[#008080] text-white border-[#98FB98]/60' : 'bg-[#0B1528] text-gray-400 border-gray-700'}`}
                                >
                                    {selectedDocs[doc.key] ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                    {doc.label}
                                </button>
                                {doc.key === 'inspection' && selectedDocs.inspection && (
                                    <div className="flex items-center gap-1 bg-[#0B1528] border border-teal-500/40 rounded px-1.5 py-1 text-[11px]">
                                        <button
                                            type="button"
                                            onClick={() => setInspectPages(p => ({ ...p, page1: !p.page1 }))}
                                            className={`px-1.5 py-0.5 rounded font-bold ${inspectPages.page1 ? 'bg-teal-600 text-white' : 'text-gray-400'}`}
                                        >
                                            หน้า 1
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setInspectPages(p => ({ ...p, page2: !p.page2 }))}
                                            className={`px-1.5 py-0.5 rounded font-bold ${inspectPages.page2 ? 'bg-teal-600 text-white' : 'text-gray-400'}`}
                                        >
                                            หน้า 2
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* แถบจัดการเลขที่บันทึกข้อความ (งานพัสดุ กลุ่มบริหารงบประมาณ) */}
                {selectedDocs.evalReport && (
                    <div className="bg-[#0B1528] p-3 rounded-lg border border-sky-500/40 text-xs text-gray-200 flex flex-wrap items-center gap-2.5">
                        <span className="font-bold text-sky-300">
                            เลขที่บันทึกข้อความ ({evalDocInfo?.subdepartment_name || 'งานพัสดุ'}):
                        </span>
                        <input
                            type="text"
                            value={evalReportDocNo}
                            onChange={e => setEvalReportDocNo(e.target.value)}
                            placeholder="เช่น งปม.03 001/2570"
                            className="w-48 bg-[#002B49] border border-sky-500/60 rounded px-2.5 py-1.5 text-white font-bold"
                        />
                        <button
                            type="button"
                            onClick={handleRefreshEvalDocNo}
                            className="px-2 py-1.5 bg-[#002B49] hover:bg-teal-800 border border-gray-600 rounded text-teal-300"
                            title="ดึงเลขรันถัดไปล่าสุด"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={isRegisteringDocNo || Boolean(evalDocInfo?.is_registered)}
                            onClick={handleRegisterEvalDocNo}
                            className={`px-3 py-1.5 rounded-lg font-bold text-white ${evalDocInfo?.is_registered
                                ? 'bg-emerald-900/70 border border-emerald-500/50 text-emerald-300 cursor-default'
                                : 'bg-sky-600 hover:bg-sky-500'
                                }`}
                        >
                            {evalDocInfo?.is_registered
                                ? '✓ ลงทะเบียนเลขหนังสือแล้ว'
                                : isRegisteringDocNo
                                    ? 'กำลังบันทึก...'
                                    : 'บันทึกเลขลงทะเบียนหนังสือ'}
                        </button>
                        {affiliation && (
                            <span className="ml-auto text-[11px] text-teal-300">
                                ส่วนราชการ: <strong className="text-white">{schoolName} {affiliation}</strong>
                            </span>
                        )}
                    </div>
                )}

                {/* แผงปรับแก้สำหรับเจ้าหน้าที่การเงิน & วันที่อนุมัติจ่ายเงิน (ใบตรวจรับ หน้า 2) */}
                {selectedDocs.inspection && inspectPages.page2 && (
                    <div className="bg-[#0B1528] p-3 rounded-lg border border-teal-500/40 text-xs text-gray-200 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-bold text-[#98FB98] flex items-center gap-1.5">
                                <Calculator className="w-4 h-4" /> ตั้งค่าส่วนเจ้าหน้าที่การเงิน &amp; ผอ. อนุมัติจ่ายเงิน (ใบตรวจรับ หน้า 2)
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowTaxRuleModal(true)}
                                className="px-2.5 py-1 bg-amber-900/50 hover:bg-amber-800/70 border border-amber-400/60 text-amber-200 rounded-lg text-[11px] font-bold flex items-center gap-1 transition"
                            >
                                <Info className="w-3.5 h-3.5" /> คำชี้แจงหักภาษีฯ กรณีเงินยืม/สำรองจ่าย (กค 0811/16442)
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5 items-end">
                            <label className="flex items-center gap-2 cursor-pointer bg-[#002B49] px-2.5 py-2 rounded border border-gray-700">
                                <input
                                    type="checkbox"
                                    checked={hasWithholdingTax}
                                    onChange={e => { setHasWithholdingTax(e.target.checked); setCustomWhtAmount(null) }}
                                    className="w-4 h-4 accent-teal-500"
                                />
                                <span>หักภาษี ณ ที่จ่าย (1%)</span>
                            </label>
                            <div>
                                <span className="text-[11px] text-gray-400 block mb-0.5">แบบภาษี (เข้าทะเบียน)</span>
                                <select
                                    disabled={!hasWithholdingTax}
                                    value={taxFormType}
                                    onChange={e => setTaxFormType(e.target.value as any)}
                                    className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-teal-200 font-bold disabled:opacity-40"
                                >
                                    <option value="ภ.ง.ด.3">ภ.ง.ด.3 (บุคคล/ร้านค้า)</option>
                                    <option value="ภ.ง.ด.53">ภ.ง.ด.53 (บริษัท/หจก.)</option>
                                    <option value="ภ.ง.ด.1">ภ.ง.ด.1 (ค่าจ้าง/วิทยากร)</option>
                                </select>
                            </div>
                            <div>
                                <span className="text-[11px] text-gray-400 block mb-0.5">ยอดภาษีหัก ณ ที่จ่าย (บาท)</span>
                                <input
                                    type="number" step="0.01" disabled={!hasWithholdingTax}
                                    value={hasWithholdingTax ? whtAmount : 0}
                                    onChange={e => setCustomWhtAmount(Number(e.target.value))}
                                    className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white font-mono disabled:opacity-40"
                                />
                            </div>
                            <div>
                                <span className="text-[11px] text-gray-400 block mb-0.5">ค่าปรับ (บาท)</span>
                                <input
                                    type="number" step="0.01" min={0}
                                    value={penaltyAmount}
                                    onChange={e => setPenaltyAmount(Math.max(0, Number(e.target.value)))}
                                    className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white font-mono"
                                />
                            </div>
                            <div>
                                <span className="text-[11px] text-amber-300 block mb-0.5">วันที่อนุมัติจ่ายเงิน (ผอ.)</span>
                                <input
                                    type="date"
                                    value={directorPayDate}
                                    onChange={e => { setDirectorPayDate(e.target.value); setFinanceDate(e.target.value) }}
                                    className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2 py-1"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* แผงตั้งค่าการจ่ายเงิน (จ่ายปกติ vs จ่ายจากเงินยืม) */}
                {(selectedDocs.paymentReceipt || selectedDocs.receiptAttach) && (
                    <div className="bg-[#0B1528] p-3 rounded-lg border border-amber-500/40 text-xs text-gray-200 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-300">
                                <input
                                    type="checkbox"
                                    checked={isLoanPayment}
                                    onChange={e => setIsLoanPayment(e.target.checked)}
                                    className="w-4 h-4 accent-amber-500"
                                />
                                <span>เป็นการจ่ายจากเงินยืม (ผู้จ่ายเงิน = ผู้ยืมเงิน และเพิ่มช่อง &quot;ตรวจแล้ว&quot; จนท.การเงิน)</span>
                            </label>

                            <button
                                type="button"
                                onClick={() => setShowTaxRuleModal(true)}
                                className="px-2 py-1 bg-[#002B49] hover:bg-amber-900/50 border border-amber-400/50 text-amber-300 rounded text-[11px] flex items-center gap-1"
                                title="อ่านคำชี้แจงกรมสรรพากร กค 0811/16442"
                            >
                                <Info className="w-3.5 h-3.5" /> แนวปฏิบัติหักภาษีฯ เงินยืม
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-gray-800">
                            {isLoanPayment ? (
                                <div className="flex items-center gap-2">
                                    <span className="text-gray-400">ชื่อผู้ยืมเงิน:</span>
                                    <select
                                        value={borrowerEmpCode}
                                        onChange={e => setBorrowerEmpCode(e.target.value)}
                                        className="bg-[#002B49] border border-amber-400/60 rounded px-2.5 py-1.5 text-white"
                                    >
                                        <option value="">-- เลือกผู้ยืมเงิน --</option>
                                        {(employees || []).map((e: any) => (
                                            <option key={e.emp_code} value={e.emp_code}>
                                                {e.prefix || ''}{e.first_name} {e.last_name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            ) : (
                                <select
                                    value={payChannel}
                                    onChange={e => setPayChannel(e.target.value as any)}
                                    className="bg-[#002B49] border border-teal-500/60 rounded px-2.5 py-1.5 text-white"
                                >
                                    <option value="BANK">โอนเงินธนาคาร</option>
                                    <option value="CASH">เงินสด</option>
                                </select>
                            )}

                            <label className="flex items-center gap-1.5 cursor-pointer text-teal-200">
                                <input
                                    type="checkbox"
                                    checked={syncFinancialLedger}
                                    onChange={e => setSyncFinancialLedger(e.target.checked)}
                                    className="accent-teal-400"
                                />
                                <span>ลงสมุดบัญชีรับ-จ่าย &amp; อัปเดตรายงานประจำวันอัตโนมัติ</span>
                            </label>

                            <div className="ml-auto flex flex-wrap items-center gap-2">
                                {issuedTaxDocNo && (
                                    <Link
                                        href="/smartschool/finance/withholding-tax"
                                        className="px-3 py-1.5 bg-amber-700 hover:bg-amber-600 rounded-lg font-bold text-white flex items-center gap-1"
                                    >
                                        ทะเบียนภาษี ({issuedTaxDocNo}) → นำส่ง
                                    </Link>
                                )}
                                <button
                                    type="button"
                                    onClick={handleIssueDossierVoucher}
                                    disabled={isIssuing || Boolean(proc.voucher_no)}
                                    className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded-lg font-bold text-white flex items-center gap-1.5 shadow"
                                >
                                    <Receipt className="w-4 h-4" />
                                    {proc.voucher_no
                                        ? `ออกเลขแล้ว (${proc.payment_doc_no} | ฎีกา ${proc.voucher_no})`
                                        : isIssuing ? 'กำลังออกเลข...' : 'ออกเลขที่ฎีกา & ใบสำคัญจ่าย'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* === แผงจำแนกประเภทพัสดุและซิงก์เข้าบัญชีวัสดุ/ทะเบียนทรัพย์สิน (ซ่อนเมื่อพิมพ์) === */}
            {proc?.id && (
                <InventorySyncPanel
                    requestId={requestId}
                    procurementId={proc.id}
                    materials={materials || []}
                    employees={employees || []}
                    hasInspection={Boolean(exec?.inspection_no || exec?.inspection_date)}
                    requisitionNo={exec?.requisition_no}
                    defaultRequesterEmpCode={exec?.requester_emp_code}
                />
            )}

            {activePageKeys.length === 0 && (
                <div className="w-full max-w-[210mm] bg-[#002B49] border border-amber-500/60 rounded-xl p-8 text-center text-amber-200 text-sm print:hidden">
                    ยังไม่ได้เลือกเอกสารย่อยสำหรับแสดงและพิมพ์ — กดเลือกเอกสารจากแถบด้านบนได้เลยครับ
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 1. ใบเสนอราคา === */}
            {/* ===================================================================== */}
            {selectedDocs.quotation && (
                <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('quotation')}`} style={pageStyle}>
                    <div className="text-center font-bold text-[20pt] mb-1">ใบเสนอราคา</div>
                    <div className="mb-3" style={{ paddingLeft: '50%' }}>
                        <div>เขียนที่ {vendor?.vendor_name || '........................................'}</div>
                        <div>วันที่ {toThaiDate(exec.quotation_date)}</div>
                    </div>

                    <div className="mb-2">เรียน ผู้อำนวยการ{schoolName}</div>
                    <div className="indent-[2.5cm] text-justify mb-3">
                        ข้าพเจ้า {vendor?.vendor_name || '........................................'} อยู่บ้านเลขที่/ที่อยู่ {vendor?.address || '-'} เลขประจำตัวผู้เสียภาษี {vendor?.tax_id || '-'} โทรศัพท์ {vendor?.phone || '-'} ขอเสนอราคา{actionWord}พัสดุสำหรับกิจกรรม{activity?.activity_name || '-'} ดังรายการต่อไปนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[14pt] mb-3">
                        <thead>
                            <tr className="text-center">
                                <th className="border border-black p-1 w-[8%]">ลำดับ</th>
                                <th className="border border-black p-1">รายการ</th>
                                <th className="border border-black p-1 w-[10%]">จำนวน</th>
                                <th className="border border-black p-1 w-[10%]">หน่วย</th>
                                <th className="border border-black p-1 w-[15%]">ราคาต่อหน่วย</th>
                                <th className="border border-black p-1 w-[17%]">จำนวนเงิน (บาท)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {materials.map((m: any, idx: number) => (
                                <tr key={m.id}>
                                    <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                                    <td className="border border-black px-1.5 py-0.5">{m.item_name}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.qty_a}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.unit_a}</td>
                                    <td className="border border-black px-1.5 py-0.5 text-right">{Number(m.unit_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    <td className="border border-black px-1.5 py-0.5 text-right">{Number(m.total_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                </tr>
                            ))}
                            {exec.vat_mode !== 'NONE' && (
                                <>
                                    <tr>
                                        <td colSpan={5} className="border border-black px-2 py-0.5 text-right">ราคาก่อนภาษีมูลค่าเพิ่ม</td>
                                        <td className="border border-black px-1.5 py-0.5 text-right">{beforeVat.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    </tr>
                                    <tr>
                                        <td colSpan={5} className="border border-black px-2 py-0.5 text-right">ภาษีมูลค่าเพิ่ม 7%</td>
                                        <td className="border border-black px-1.5 py-0.5 text-right">{vatAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    </tr>
                                </>
                            )}
                            <tr className="font-bold">
                                <td colSpan={5} className="border border-black px-2 py-1 text-right">รวมเป็นเงินทั้งสิ้น ({ThaiBahtText(netAmount)})</td>
                                <td className="border border-black px-1.5 py-1 text-right">{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="indent-[2.5cm] mb-8">
                        ราคานี้เป็นราคาที่ยืนราคาอยู่ได้ไม่น้อยกว่า {exec.credit_days || 30} วัน นับแต่วันเสนอราคา และพร้อมส่งมอบภายในกำหนด
                    </div>

                    <div style={{ paddingLeft: '50%' }}>
                        <div className="inline-block text-center">
                            <p className="mb-5">ลงชื่อ ............................................. ผู้เสนอราคา</p>
                            <p>({vendor?.vendor_name || '........................................'})</p>
                            <p>วันที่ {toThaiDate(exec.quotation_date, true)}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 2. รายงานผลการพิจารณาและขออนุมัติสั่งซื้อ/สั่งจ้าง === */}
            {/* ===================================================================== */}
            {selectedDocs.evalReport && (
                <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('evalReport')}`} style={{ ...pageStyle, fontSize: '15pt', lineHeight: 1.12 }}>
                    <div className="relative flex items-end mb-3" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div
                        className="mb-3"
                        style={{ display: 'flex', flexDirection: 'column', gap: '5px', lineHeight: 1.3 }}
                    >
                        <div>
                            <span className="font-bold text-[19pt] mr-3">ส่วนราชการ</span>
                            {schoolName}{affiliation ? `  ${affiliation}` : ''}
                        </div>
                        <div className="flex justify-between">
                            <div>
                                <span className="font-bold text-[19pt] mr-3">ที่</span>
                                {evalReportDocNo.trim() || proc.report_no || 'งปม. ............'}
                            </div>
                            <div className="w-[50%]">
                                <span className="font-bold text-[19pt] mr-3">วันที่</span>
                                {toThaiDate(exec.eval_report_date)}
                            </div>
                        </div>
                        <div><span className="font-bold text-[19pt] mr-3">เรื่อง</span>รายงานผลการพิจารณาและขออนุมัติสั่ง{actionWord}</div>
                        <div><span className="font-bold text-[19pt] mr-3">เรียน</span>ผู้อำนวยการ{schoolName}</div>
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-2">
                        ตามที่ {schoolName} ได้เห็นชอบรายงานขอซื้อขอจ้าง ที่ {proc.report_no} ลงวันที่ {toThaiDate(proc.report_date)} และแต่งตั้งคณะกรรมการซื้อหรือจ้างโดย{methodLabel} ตามคำสั่ง ที่ {proc.order_no} ลงวันที่ {toThaiDate(proc.order_date)} เพื่อดำเนินการ{actionWord}พัสดุสำหรับกิจกรรม{activity?.activity_name || '-'} วงเงินงบประมาณ {Number(proc.total_budget || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท นั้น
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-2">
                        บัดนี้ คณะกรรมการฯ ได้ดำเนินการเจรจาตกลงราคากับ {vendor?.vendor_name || '........................................'} แล้ว ปรากฏว่าผู้เสนอราคาดังกล่าวมีคุณสมบัติถูกต้องครบถ้วน และเสนอราคาเป็นเงินทั้งสิ้น {netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(netAmount)}) ซึ่งไม่เกินวงเงินงบประมาณและราคากลางที่กำหนดไว้ จึงเห็นควรรับราคาและอนุมัติสั่ง{actionWord}จากผู้เสนอราคาดังกล่าว
                    </div>

                    <div className="indent-[2.5cm] mb-3">จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ</div>

                    {/* ลายเซ็นคณะกรรมการซื้อหรือจ้าง (ขยับไปทางขวาให้เริ่มแนวเดียวกับกึ่งกลางหน้า) */}
                    <div className="space-y-2.5 mb-5" style={{ paddingLeft: '6.5cm' }}>
                        {purchaseList.map((c: any, idx: number) => {
                            const emp = getEmp(c.emp_code)
                            return (
                                <div key={c.id} className="flex items-start">
                                    <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                    <div className="flex flex-col items-center text-center" style={{ width: '4cm' }}>
                                        <div>........................................</div>
                                        <div className="whitespace-nowrap">({emp.fullName})</div>
                                    </div>
                                    <span className="ml-2 whitespace-nowrap">{idx === 0 ? 'ประธานกรรมการ' : 'กรรมการ'}</span>
                                </div>
                            )
                        })}
                    </div>

                    {/* ความเห็นหัวหน้าเจ้าหน้าที่ + ผอ. อนุมัติ */}
                    <div className="grid grid-cols-2 gap-4 pt-3 border-t border-gray-400">
                        <div className="flex flex-col items-center text-center">
                            <div className="font-bold mb-3">โปรดทราบและพิจารณาอนุมัติ</div>
                            <p className="mb-4">ลงชื่อ .............................................</p>
                            <p>({headOfficer.fullName})</p>
                            <p>หัวหน้าเจ้าหน้าที่</p>
                            <p>{toThaiDate(exec.eval_report_date, true)}</p>
                        </div>
                        <div className="flex flex-col items-center text-center">
                            <div className="font-bold mb-3">( &nbsp; ) เห็นชอบ / อนุมัติ</div>
                            <p className="mb-4">ลงชื่อ .............................................</p>
                            <p>({directorName})</p>
                            <p>ผู้อำนวยการ{schoolName}</p>
                            <p>{toThaiDate(exec.eval_report_date, true)}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 3. ประกาศผู้ชนะการเสนอราคา (ครุฑ 3 ซม.) === */}
            {/* ===================================================================== */}
            {selectedDocs.announce && (
                <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('announce')}`} style={pageStyle}>
                    <div className="flex flex-col items-center mb-5">
                        <img src="/krut.png" alt="ตราครุฑ" style={{ height: '3cm', width: 'auto', display: 'block', margin: '0 auto 8px auto', objectFit: 'contain' }} />
                        <div className="font-bold text-[16.5pt]">ประกาศ{schoolName}</div>
                        <div className="font-bold text-center">เรื่อง ประกาศผู้ชนะการเสนอราคา {actionWord}พัสดุสำหรับกิจกรรม{activity?.activity_name || '-'} โดย{methodLabel}</div>
                        <div style={{ width: '6cm', borderBottom: '1px solid black', marginTop: '8px' }}></div>
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-4">
                        ตามที่ {schoolName} ได้มีโครงการ{actionWord}พัสดุสำหรับกิจกรรม{activity?.activity_name || '-'} โดย{methodLabel} นั้น
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-8">
                        {actionWord}พัสดุสำหรับกิจกรรม{activity?.activity_name || '-'} จำนวน {materials.length || 1} รายการ ผู้ได้รับการคัดเลือก ได้แก่ <span className="font-bold">{vendor?.vendor_name || '........................................'}</span> โดยเสนอราคา เป็นเงินทั้งสิ้น <span className="font-bold">{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ({ThaiBahtText(netAmount)}) {exec.vat_mode !== 'NONE' ? 'รวมภาษีมูลค่าเพิ่มและภาษีอื่น ค่าขนส่ง ค่าจดทะเบียน และค่าใช้จ่ายอื่นๆ ทั้งปวง' : 'ซึ่งเป็นราคาที่รวมค่าใช้จ่ายอื่นๆ ทั้งปวงแล้ว'}
                    </div>

                    <div className="mb-8" style={{ paddingLeft: '5cm' }}>
                        ประกาศ ณ วันที่ {toThaiDate(exec.announce_date)}
                    </div>

                    <div style={{ paddingLeft: '50%', marginTop: '4mm' }}>
                        <div className="inline-block text-center">
                            <p className="mb-5">ลงชื่อ .............................................</p>
                            <p>({directorName})</p>
                            <p>ผู้อำนวยการ{schoolName}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 4. ใบสั่งซื้อ / ใบสั่งจ้าง (PO) === */}
            {/* ===================================================================== */}
            {selectedDocs.po && (
                <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('po')}`} style={pageStyle}>
                    <div className="text-center font-bold text-[20pt] mb-2">{docTypePO}</div>
                    <div className="flex justify-between mb-3">
                        <div>
                            <div><span className="font-bold">ผู้ขาย/ผู้รับจ้าง:</span> {vendor?.vendor_name || '-'}</div>
                            <div><span className="font-bold">ที่อยู่:</span> {vendor?.address || '-'}</div>
                            <div><span className="font-bold">เลขประจำตัวผู้เสียภาษี:</span> {vendor?.tax_id || '-'}</div>
                        </div>
                        <div className="text-right">
                            <div><span className="font-bold">เลขที่:</span> {exec.po_no || '......../........'}</div>
                            <div><span className="font-bold">วันที่:</span> {toThaiDate(exec.po_date)}</div>
                            <div><span className="font-bold">ส่วนราชการ:</span> {schoolName}</div>
                        </div>
                    </div>

                    <div className="indent-[2.5cm] text-justify mb-2">
                        ตามที่ {vendor?.vendor_name || '-'} ได้เสนอราคาไว้ต่อ {schoolName} ซึ่งได้รับราคาและตกลง{actionWord} ตามรายการดังต่อไปนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[13.5pt] mb-3">
                        <thead>
                            <tr className="text-center">
                                <th className="border border-black p-1 w-[8%]">ลำดับ</th>
                                <th className="border border-black p-1">รายการ</th>
                                <th className="border border-black p-1 w-[10%]">จำนวน</th>
                                <th className="border border-black p-1 w-[10%]">หน่วย</th>
                                <th className="border border-black p-1 w-[15%]">ราคาต่อหน่วย</th>
                                <th className="border border-black p-1 w-[17%]">จำนวนเงิน (บาท)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {materials.map((m: any, idx: number) => (
                                <tr key={m.id}>
                                    <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                                    <td className="border border-black px-1.5 py-0.5">{m.item_name}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.qty_a}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.unit_a}</td>
                                    <td className="border border-black px-1.5 py-0.5 text-right">{Number(m.unit_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                    <td className="border border-black px-1.5 py-0.5 text-right">{Number(m.total_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                </tr>
                            ))}
                            <tr className="font-bold">
                                <td colSpan={5} className="border border-black px-2 py-1 text-right">รวมเป็นเงินทั้งสิ้น ({ThaiBahtText(netAmount)})</td>
                                <td className="border border-black px-1.5 py-1 text-right">{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="text-[14pt] space-y-0.5 mb-8">
                        <div className="font-bold">เงื่อนไขการ{actionWord}:</div>
                        <div>1. กำหนดส่งมอบภายในวันที่ {toThaiDate(proc.delivery_due_date)} ณ {schoolName}</div>
                        <div>2. หากส่งมอบล่าช้ากว่ากำหนด ผู้ขาย/ผู้รับจ้างต้องชำระค่าปรับเป็นรายวันตามระเบียบกระทรวงการคลังฯ</div>
                        {exec.warranty_days > 0 && <div>3. รับประกันความชำรุดบกพร่องเป็นเวลา {exec.warranty_days} วัน นับถัดจากวันที่ตรวจรับ</div>}
                    </div>

                    <div className="grid grid-cols-2 gap-4 text-center text-[14.5pt]">
                        <div>
                            <p className="mb-5">ลงชื่อ ............................................. ผู้สั่ง{actionWord}</p>
                            <p>({directorName})</p>
                            <p>ผู้อำนวยการ{schoolName}</p>
                            <p>วันที่ {toThaiDate(exec.po_date, true)}</p>
                        </div>
                        <div>
                            <p className="mb-5">ลงชื่อ ............................................. ผู้รับใบสั่ง{actionWord}</p>
                            <p>({vendor?.vendor_name || '........................................'})</p>
                            <p>ผู้ขาย / ผู้รับจ้าง</p>
                            <p>วันที่ {toThaiDate(exec.po_date, true)}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 5. ใบตรวจรับพัสดุ (2 หน้า A4 — เลือกแยกหน้า 1 / หน้า 2 ได้) === */}
            {/* ===================================================================== */}
            {selectedDocs.inspection && (() => {
                // ถ้ารายการพัสดุ <= 8 รายการ ถือว่าเหลือพื้นที่พอ ให้ดึงลายเซ็น กก.ตรวจรับ ไว้หน้า 1
                const fitInspectSignOnPage1 = materials.length <= 8

                return (
                    <>
                        {/* ใบตรวจรับ หน้า 1 */}
                        {inspectPages.page1 && (
                            <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('inspection_1')}`} style={{ ...pageStyle, fontSize: '15pt', lineHeight: 1.15 }}>
                                <div className="text-center font-bold text-[20pt] mb-1">{docTypeInspect}</div>
                                <div className="text-right font-bold">{formatInspectionNo(exec.inspection_no)}</div>
                                <div className="text-right">ที่ {schoolName}</div>
                                <div className="text-center mb-3">วันที่ {toThaiDate(exec.inspection_date)}</div>

                                <div className="space-y-0.5 mb-2 text-justify">
                                    <div style={{ textIndent: '1.5cm' }}>
                                        ตามที่{schoolName} ได้สั่ง{actionWord}พัสดุ จาก {vendor?.vendor_name || '-'} เพื่อใช้ในกิจกรรม{activity?.activity_name || '-'} ตาม{docTypePO} เลขที่ {exec.po_no || '-'} ลงวันที่ {toThaiDate(exec.po_date)}
                                    </div>
                                    <div>
                                        ผู้ขาย/ผู้รับจ้าง ได้ส่งของตามใบส่งของ/ใบส่งมอบงาน เลขที่ {exec.delivery_note_no || '................'} ลงวันที่ {toThaiDate(exec.delivery_date)} ให้ไว้แก่{schoolName} เมื่อวันที่ {toThaiDate(exec.delivery_date)} ตามรายการต่อไปนี้
                                    </div>
                                </div>

                                <table className="w-full border-collapse border border-black text-[14pt] mb-3">
                                    <thead>
                                        <tr className="text-center">
                                            <th className="border border-black p-1 w-[8%]">ลำดับที่</th>
                                            <th className="border border-black p-1">รายการพัสดุ</th>
                                            <th className="border border-black p-1 w-[9%]">จำนวน</th>
                                            <th className="border border-black p-1 w-[10%]">หน่วย</th>
                                            <th className="border border-black p-1 w-[15%]">ราคาต่อหน่วย (บาท)</th>
                                            <th className="border border-black p-1 w-[16%]">จำนวนเงิน (บาท)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {materials.map((m: any, idx: number) => (
                                            <tr key={m.id}>
                                                <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                                                <td className="border border-black px-1.5 py-0.5">{m.item_name}</td>
                                                <td className="border border-black px-1 py-0.5 text-center">{m.qty_a}</td>
                                                <td className="border border-black px-1 py-0.5 text-center">{m.unit_a}</td>
                                                <td className="border border-black px-1.5 py-0.5 text-right">{Number(m.unit_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                <td className="border border-black px-1.5 py-0.5 text-right">{Number(m.total_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                            </tr>
                                        ))}
                                        <tr className="font-bold">
                                            <td colSpan={5} className="border border-black px-2 py-1 text-right">รวมเงิน ({ThaiBahtText(netAmount)})</td>
                                            <td className="border border-black px-1.5 py-1 text-right">{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <div className="space-y-1">
                                    <div>พัสดุตามรายการข้างต้นนี้ ได้ตรวจรับพัสดุแล้ว ดังนี้</div>
                                    <div className="pl-8 space-y-0.5">
                                        <div>1. ได้ทำการตรวจรับ ณ {schoolName}</div>
                                        <div>2. ได้ตรวจรับหรือทดลองถูกต้องแล้ว เมื่อวันที่ {toThaiDate(exec.inspection_date)}</div>
                                        <div>
                                            3. ให้ถือว่าพัสดุถูกต้องครบถ้วนเมื่อวันที่ {toThaiDate(exec.inspection_date)}{' '}
                                            <span className="font-bold">
                                                ({penaltyAmount > 0 ? `มีค่าปรับ เป็นเงิน ${penaltyAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท` : 'ไม่มีค่าปรับ'})
                                            </span>
                                        </div>
                                        <div>4. ได้มอบให้แก่เจ้าหน้าที่ ({officer.fullName}) ไว้แล้ว</div>
                                        <div>5. ได้เชิญผู้ชำนาญการหรือผู้ทรงคุณวุฒิมาปรึกษาด้วย คือ -</div>
                                    </div>
                                    <div className="pt-1 text-justify" style={{ textIndent: '1.5cm' }}>
                                        จึงรายงานต่อผู้อำนวยการ{schoolName} เพื่อโปรดทราบผลการตรวจรับตามระเบียบกระทรวงการคลัง ว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 {inspectClause}
                                    </div>
                                </div>

                                {/* กรณีเหลือพื้นที่ว่างพอ: นำลายเซ็นคณะกรรมการตรวจรับ / ผู้ตรวจรับ มาไว้ท้ายหน้า 1 */}
                                {fitInspectSignOnPage1 && (
                                    <div className="mt-6 space-y-4" style={{ paddingLeft: '45%' }}>
                                        {inspectList.map((c: any, idx: number) => {
                                            const emp = getEmp(c.emp_code)
                                            const roleLabel = proc.inspector_type === 'SINGLE'
                                                ? 'ผู้ตรวจรับพัสดุ'
                                                : (idx === 0 ? 'ประธานกรรมการตรวจรับพัสดุ' : 'กรรมการตรวจรับพัสดุ')
                                            return (
                                                <div key={c.id} className="text-center">
                                                    <p>ลงชื่อ ...................................................</p>
                                                    <p>({emp.fullName})</p>
                                                    <p>{roleLabel}</p>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ใบตรวจรับ หน้า 2 */}
                        {inspectPages.page2 && (
                            <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('inspection_2')}`} style={{ ...pageStyle, fontSize: '14.5pt', lineHeight: 1.15 }}>
                                <div className="text-center font-bold border-b border-black pb-2 mb-4">
                                    {docTypeInspect}ตามวันที่ในใบส่งของ/ใบส่งมอบงาน เลขที่ {exec.delivery_note_no || '................'} ลงวันที่ {toThaiDate(exec.delivery_date)} (หน้า 2)
                                </div>

                                {/* ครึ่งบน: ปรับตามเงื่อนไขพื้นที่หน้า 1 */}
                                {fitInspectSignOnPage1 ? (
                                    <div className="grid grid-cols-2 gap-6 border-b border-black pb-5 mb-4 text-center">
                                        <div className="flex flex-col justify-between">
                                            <div className="mb-5">ได้รับพัสดุข้างต้นจาก{proc.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ'}ไว้แล้ว</div>
                                            <div>
                                                <p>ลงชื่อ ...................................................</p>
                                                <p>({officer.fullName})</p>
                                                <p>ครู/เจ้าหน้าที่</p>
                                                <p>{toThaiDate(exec.inspection_date, true)}</p>
                                            </div>
                                        </div>
                                        <div className="flex flex-col justify-between">
                                            <div>
                                                <div className="mb-0.5">เรียน ผู้อำนวยการ{schoolName} ผ่านเจ้าหน้าที่การเงิน</div>
                                                <div className="mb-3">เพื่อโปรดทราบผลการตรวจรับ</div>
                                            </div>
                                            <div>
                                                <p>ลงชื่อ ...................................................</p>
                                                <p>({headOfficer.fullName})</p>
                                                <p>ครู/หัวหน้าเจ้าหน้าที่</p>
                                                <p>{toThaiDate(exec.inspection_date, true)}</p>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-2 border-b border-black pb-4 mb-4">
                                        <div className="pr-4 border-r border-black flex flex-col justify-around space-y-4">
                                            {inspectList.map((c: any, idx: number) => {
                                                const emp = getEmp(c.emp_code)
                                                const roleLabel = proc.inspector_type === 'SINGLE'
                                                    ? 'ผู้ตรวจรับพัสดุ'
                                                    : (idx === 0 ? 'ประธานกรรมการตรวจรับพัสดุ' : 'กรรมการตรวจรับพัสดุ')
                                                return (
                                                    <div key={c.id} className="text-center">
                                                        <p>ลงชื่อ ...................................................</p>
                                                        <p>({emp.fullName})</p>
                                                        <p>{roleLabel}</p>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                        <div className="pl-4 flex flex-col justify-between space-y-4 text-center">
                                            <div>
                                                <div className="mb-3">ได้รับพัสดุข้างต้นจาก{proc.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ'}ไว้แล้ว</div>
                                                <p>ลงชื่อ ...................................................</p>
                                                <p>({officer.fullName})</p>
                                                <p>ครู/เจ้าหน้าที่</p>
                                                <p>{toThaiDate(exec.inspection_date, true)}</p>
                                            </div>
                                            <div className="border-t border-dashed border-gray-400 pt-3">
                                                <div className="text-left mb-1">เรียน ผู้อำนวยการ{schoolName} ผ่านเจ้าหน้าที่การเงิน</div>
                                                <div className="mb-3">เพื่อโปรดทราบผลการตรวจรับ</div>
                                                <p>ลงชื่อ ...................................................</p>
                                                <p>({headOfficer.fullName})</p>
                                                <p>ครู/หัวหน้าเจ้าหน้าที่</p>
                                                <p>{toThaiDate(exec.inspection_date, true)}</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* ครึ่งล่าง: ส่วนเจ้าหน้าที่การเงิน */}
                                <div className="space-y-1.5">
                                    <div className="flex justify-between items-baseline mb-1">
                                        <div className="font-bold">เรียน ผู้อำนวยการ{schoolName}</div>
                                        <div className="font-bold text-[14pt]">
                                            รหัสกิจกรรม {activity?.activity_code || '-'} &nbsp;&nbsp;&nbsp; เลขที่ใบตรวจรับพัสดุ {formatInspectionNo(exec.inspection_no)}
                                        </div>
                                    </div>

                                    <div style={{ paddingLeft: '1.8cm' }} className="space-y-1">
                                        <div>ได้ตรวจสอบหลักฐานถูกต้องแล้ว</div>
                                        <div>
                                            เห็นสมควรอนุมัติให้จ่ายเงินจำนวน <span className="font-bold">{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span> บาท ({activity?.fund_type || 'เงินอุดหนุนรายหัว'})
                                        </div>

                                        <div className="pt-1">
                                            <div className="font-bold mb-1">รายละเอียดดังนี้</div>
                                            <table className="w-[82%] ml-4">
                                                <tbody>
                                                    <tr>
                                                        <td className="w-[55%]">มูลค่าสินค้า/บริการ</td>
                                                        <td className="text-right pr-2">{beforeVat.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                        <td className="w-[12%]">บาท</td>
                                                    </tr>
                                                    <tr>
                                                        <td><span className="font-bold">บวก</span> ภาษีมูลค่าเพิ่ม 7%</td>
                                                        <td className="text-right pr-2">{vatAmount > 0 ? vatAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '-'}</td>
                                                        <td>บาท</td>
                                                    </tr>
                                                    <tr className="border-t border-black">
                                                        <td>จำนวนเงินที่ขอเบิก</td>
                                                        <td className="text-right pr-2 font-bold">{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                        <td>บาท</td>
                                                    </tr>
                                                    <tr>
                                                        <td><span className="font-bold">หัก</span> ภาษีเงินได้หัก ณ ที่จ่าย</td>
                                                        <td className="text-right pr-2">{whtAmount > 0 ? whtAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '-'}</td>
                                                        <td>บาท</td>
                                                    </tr>
                                                    <tr>
                                                        <td>ค่าปรับ</td>
                                                        <td className="text-right pr-2">{penaltyAmount > 0 ? penaltyAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 }) : '-'}</td>
                                                        <td>บาท</td>
                                                    </tr>
                                                    <tr className="border-t border-b-2 border-black font-bold">
                                                        <td>คงเหลือจ่ายจริง</td>
                                                        <td className="text-right pr-2">{finalPayAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                        <td>บาท</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                            <div className="text-center w-[82%] ml-4 mt-1 font-bold">({ThaiBahtText(finalPayAmount)})</div>
                                        </div>
                                    </div>

                                    <div className="pt-4" style={{ paddingLeft: '35%' }}>
                                        <div className="flex items-start">
                                            <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                            <div className="flex flex-col items-center text-center" style={{ width: '4.2cm' }}>
                                                <div>...........................................</div>
                                                <div className="whitespace-nowrap">({financeName})</div>
                                                <div>{toThaiDate(financeDate, true)}</div>
                                            </div>
                                            <span className="ml-1 whitespace-nowrap">ครู/เจ้าหน้าที่การเงิน</span>
                                        </div>
                                    </div>

                                    <div className="pt-4 flex flex-col items-center">
                                        <div className="font-bold mb-2">
                                            <div>( &nbsp; ) 1. ทราบ</div>
                                            <div>( &nbsp; ) 2. อนุมัติจ่ายเงิน</div>
                                        </div>
                                        <div className="flex items-start mt-2">
                                            <span className="mr-1 whitespace-nowrap">ลงชื่อ</span>
                                            <div className="flex flex-col items-center text-center" style={{ width: '4.8cm' }}>
                                                <div>..................................................</div>
                                                <div className="whitespace-nowrap">({directorName})</div>
                                                <div>{toThaiDate(directorPayDate, true)}</div>
                                            </div>
                                            <span className="ml-1 whitespace-nowrap">ผู้อำนวยการ{schoolName}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )
            })()}

            {/* ===================================================================== */}
            {/* === 6. ใบเบิกพัสดุ (เลขที่ บ 001/2569 + ส่วนท้าย 2 คอลัมน์ตามแบบ) === */}
            {/* ===================================================================== */}
            {isBuy && selectedDocs.requisition && (
                <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('requisition')}`} style={{ ...pageStyle, fontSize: '15pt', lineHeight: 1.15 }}>
                    <div className="text-center font-bold text-[20pt] mb-1">ใบเบิกพัสดุ</div>
                    <div className="flex justify-between mb-3">
                        <div>ส่วนราชการ: {schoolName}</div>
                        <div className="font-bold">เลขที่ {formatRequisitionNo(exec.requisition_no)} &nbsp;&nbsp; วันที่ {toThaiDate(exec.requisition_date)}</div>
                    </div>

                    <div className="indent-[2.5cm] mb-3">
                        ข้าพเจ้า {requester.fullName} ตำแหน่ง {requester.position} สังกัด {originDeptName} ขอเบิกพัสดุเพื่อใช้ในกิจกรรม{activity?.activity_name || '-'} ดังรายการต่อไปนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[14pt] mb-6">
                        <thead>
                            <tr className="text-center">
                                <th className="border border-black p-1 w-[8%]">ลำดับ</th>
                                <th className="border border-black p-1">รายการพัสดุ</th>
                                <th className="border border-black p-1 w-[12%]">จำนวนขอเบิก</th>
                                <th className="border border-black p-1 w-[12%]">จำนวนจ่ายจริง</th>
                                <th className="border border-black p-1 w-[10%]">หน่วย</th>
                                <th className="border border-black p-1 w-[18%]">หมายเหตุ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {materials.map((m: any, idx: number) => (
                                <tr key={m.id}>
                                    <td className="border border-black px-1 py-0.5 text-center">{idx + 1}</td>
                                    <td className="border border-black px-1.5 py-0.5">{m.item_name}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.qty_a}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.qty_a}</td>
                                    <td className="border border-black px-1 py-0.5 text-center">{m.unit_a}</td>
                                    <td className="border border-black px-1.5 py-0.5"></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="grid grid-cols-2 border-t border-black pt-4 text-[14.5pt]">
                        <div className="pr-4 border-r border-black space-y-5">
                            <div className="space-y-1">
                                <div className="font-bold">อนุญาตให้เบิกได้</div>
                                <div className="text-center pt-2">
                                    <p>ลงชื่อ ....................................... ผู้สั่งจ่าย</p>
                                    <p>({headOfficer.fullName})</p>
                                    <p>ครู/หัวหน้าเจ้าหน้าที่ / {toThaiDate(exec.requisition_date, true)}</p>
                                </div>
                            </div>

                            <div className="text-center pt-2 space-y-1">
                                <div>ได้ตรวจหักจำนวนแล้ว</div>
                                <p className="pt-2">ลงชื่อ ...................................................</p>
                                <p>({officer.fullName})</p>
                                <p>ครู/เจ้าหน้าที่</p>
                                <p>{toThaiDate(exec.requisition_date, true)}</p>
                            </div>
                        </div>

                        <div className="pl-4 space-y-5 flex flex-col justify-between">
                            <div className="text-center space-y-1">
                                <p>ลงชื่อ ....................................... ผู้เบิก</p>
                                <p>({requester.fullName})</p>
                                <p>{requester.position}</p>
                                <p>ผู้รับผิดชอบโครงการ/กิจกรรม</p>
                            </div>

                            <div className="space-y-2 pt-2">
                                <div>ได้มอบให้ ...........................................................</div>
                                <div className="text-center pt-2 space-y-1">
                                    <div>ได้รับของไปถูกต้องแล้ว</div>
                                    <p className="pt-2">(ลงชื่อ) ....................................... ผู้รับของ</p>
                                    <p>{toThaiDate(exec.requisition_date, true)}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 7. ใบส่งมอบงานจ้าง (แสดงเฉพาะงานจ้าง / งานก่อสร้าง) === */}
            {/* ===================================================================== */}
            {!isBuy && selectedDocs.deliveryNote && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('deliveryNote')}`}
                    style={{ ...pageStyle, fontSize: '15.5pt', lineHeight: 1.2 }}
                >
                    <div className="text-center font-bold text-[18pt] mb-4">ใบส่งมอบงานจ้าง</div>

                    <div className="flex justify-end mb-4">
                        <div className="w-[50%] space-y-0.5">
                            <div>เขียนที่ {schoolName}</div>
                            {schoolAddress && <div>{schoolAddress}</div>}
                        </div>
                    </div>

                    <div className="text-center mb-5">วันที่ {toThaiDate(exec.delivery_date || exec.inspection_date)}</div>

                    <div className="space-y-2 mb-5">
                        <div><span className="font-bold mr-4">เรื่อง</span>ส่งมอบงานจ้าง และแจ้งหนี้ขอเบิกเงิน</div>
                        <div><span className="font-bold mr-4">เรียน</span>ผู้ตรวจรับพัสดุ/ประธานกรรมการตรวจรับพัสดุ</div>
                    </div>

                    <div className="indent-[2.5cm] text-justify leading-relaxed mb-4">
                        ตามที่ {schoolName} ได้ว่าจ้างให้ข้าพเจ้า {vendorName} ดำเนินการจัดจ้างสำหรับกิจกรรม{activity?.activity_name || '-'} ตามใบสั่งจ้าง/สัญญาจ้าง เลขที่ {exec.po_no || '............'} ลงวันที่ {toThaiDate(exec.po_date)} ในวงเงิน {netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(netAmount)}) นั้น
                    </div>

                    <div className="indent-[2.5cm] text-justify leading-relaxed mb-6">
                        บัดนี้ ข้าพเจ้าได้ปฏิบัติงานตามรายละเอียดการจ้างแล้วเสร็จเรียบร้อยตามกำหนด จึงขอส่งมอบงานจ้าง และขอเบิกเงินค่าจ้าง จำนวนเงิน {netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท ({ThaiBahtText(netAmount)})
                    </div>

                    <div className="indent-[2.5cm] mb-12">จึงเรียนมาเพื่อทราบและดำเนินการต่อไป</div>

                    <div style={{ paddingLeft: '45%' }} className="text-center space-y-1">
                        <p className="mb-5">...........................................................</p>
                        <p>( {vendorName} )</p>
                        <p>ผู้รับจ้าง</p>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 8. ใบสำคัญรับเงิน (กรณีผู้ขาย/ผู้รับจ้างไม่มีใบเสร็จรับเงิน) === */}
            {/* ===================================================================== */}
            {selectedDocs.paymentReceipt && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${getBreakClass('paymentReceipt')}`}
                    style={{ ...pageStyle, fontSize: '15pt', lineHeight: 1.15 }}
                >
                    <div className="text-center font-bold text-[18pt] mb-4">ใบสำคัญรับเงิน</div>

                    <div className="flex justify-end mb-2">
                        <div className="w-[45%] space-y-0.5">
                            <div>ที่ทำการ {schoolName}</div>
                            <div>วันที่ {toThaiDate(directorPayDate || exec.inspection_date)}</div>
                        </div>
                    </div>

                    <div className="leading-relaxed mb-4" style={{ textIndent: '1.5cm' }}>
                        ข้าพเจ้า <span className="font-bold">{vendorName}</span> อยู่บ้านเลขที่ {vendorAddress} ได้รับเงินจาก <span className="font-bold">{schoolName}</span> ดังรายการต่อไปนี้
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
                            {(materials || []).map((m: any, iIdx: number) => (
                                <tr key={m.id || iIdx}>
                                    <td className="border border-black py-1 text-center">{iIdx + 1}</td>
                                    <td className="border border-black py-1 px-2">
                                        {m.item_name} ({m.qty_a} {m.unit_a})
                                    </td>
                                    <td className="border border-black py-1 px-2 text-right">
                                        {Number(m.total_price || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                    </td>
                                </tr>
                            ))}
                            <tr className="font-bold">
                                <td colSpan={2} className="border border-black py-1 px-2 text-right">
                                    รวมเงินทั้งสิ้น ({ThaiBahtText(netAmount)})
                                </td>
                                <td className="border border-black py-1 px-2 text-right">
                                    {netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                </td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="grid grid-cols-2 gap-8 mt-14 text-center">
                        <div>
                            <p className="mb-5">ลงชื่อ ............................................. ผู้รับเงิน</p>
                            <p>( {vendorName} )</p>
                        </div>
                        <div>
                            <p className="mb-5">ลงชื่อ ............................................. ผู้จ่ายเงิน</p>
                            <p>( {payerName} )</p>
                            {isLoanPayment && <p className="text-[13.5pt]">ผู้ยืมเงิน</p>}
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === 9. แบบติดใบส่งของ / ใบเสร็จรับเงิน === */}
            {/* ===================================================================== */}
            {selectedDocs.receiptAttach && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 flex flex-col justify-between ${getBreakClass('receiptAttach')}`}
                    style={{ ...pageStyle, fontSize: '15pt', lineHeight: 1.15 }}
                >
                    <div>
                        <div className="flex justify-end">
                            <div className="w-56 space-y-1 text-right">
                                <div>ใบสำคัญที่ <span className="font-bold">{proc.payment_doc_no || '........................'}</span></div>
                                <div>ฎีกาที่ <span className="font-bold">{proc.voucher_no || '........................'}</span></div>
                            </div>
                        </div>
                        <div className="flex justify-between items-center mt-2 mb-6">
                            <div className="font-bold">หมวดรายจ่าย &nbsp;&nbsp; {autoExpenseCategory}</div>
                            <div>{schoolName}</div>
                        </div>
                        <div className="text-center text-gray-500 mt-10">
                            ..........ติดใบส่งของ, ใบเสร็จรับเงิน..........
                        </div>
                    </div>

                    <div className="pt-6 border-t border-dashed border-gray-400">
                        <div className="font-bold text-center mb-2">
                            ขอรับรองว่าได้จ่ายเงิน {activity?.fund_type || 'อุดหนุนรายหัว'} ตามใบสำคัญนี้
                        </div>
                        <div className="space-y-1 mb-6">
                            <div>
                                เพื่อเป็นค่า{isBuy ? 'วัสดุ' : 'จ้างเหมา'} กิจกรรม{activity?.activity_name || '-'} จำนวน {materials?.length || 1} รายการ {isBuy ? 'ซื้อจาก' : 'จ้างจาก'} {vendorName}
                            </div>
                            <div>
                                ตามใบส่งของ/ใบเสร็จรับเงิน เลขที่ {exec.delivery_note_no || '................'} ลงวันที่ {toThaiDate(exec.delivery_date || directorPayDate)} เป็นจำนวนเงินทั้งสิ้น {netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                            </div>
                            <div>({ThaiBahtText(netAmount)})</div>
                        </div>

                        <div style={{ paddingLeft: '45%' }} className="text-center space-y-5">
                            <div>
                                <p className="mb-4">ลงชื่อ ........................................... ผู้จ่ายเงิน</p>
                                <p className="font-bold">({payerName})</p>
                                <p className="font-bold">{payerRoleLabel}</p>
                                <p>{toThaiDate(directorPayDate || exec.inspection_date, true)}</p>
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
            )}

            {/* ================= MODAL คำชี้แจงกรมสรรพากร (กค 0811/16442) ================= */}
            {showTaxRuleModal && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden"
                    onClick={() => setShowTaxRuleModal(false)}
                >
                    <div
                        className="bg-[#002B49] border border-amber-400/70 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden text-white"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-3.5 bg-amber-700/90 flex justify-between items-center border-b border-amber-400/50">
                            <h3 className="font-bold text-sm md:text-base flex items-center gap-2">
                                <Info className="w-5 h-5" /> คำชี้แจงแนวปฏิบัติการหักภาษี ณ ที่จ่าย (กรณีสำรองจ่าย / เงินยืมทดรองราชการ)
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowTaxRuleModal(false)}
                                className="hover:text-amber-200"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 bg-[#0B1528] space-y-4 text-sm leading-relaxed text-gray-200">
                            <blockquote className="border-l-4 border-amber-400 bg-[#002B49]/70 p-4 rounded-r-lg text-justify">
                                &ldquo;การสำรองเงินจ่ายค่าซื้อสินค้าเพื่อใช้ในราชการ ถ้ามิได้เป็นผู้ออกใบสั่งซื้อสินค้าโดยตรงไม่มีหน้าที่ต้องหักภาษี ณ ที่จ่าย จากผู้ขายและนำส่งแต่ประการใด เพราะไม่ถือว่าเป็นผู้จ่าย และการอนุมัติให้ยืมเงินทดรองราชการก็ไม่มีหน้าที่ต้องหักภาษี ณ ที่จ่าย เพราะการจ่ายเงินทดรองราชการ มิใช่การสั่งซื้อหรือสั่งจ้างที่อยู่ในบังคับต้องหักภาษี ณ ที่จ่าย ตามมาตรา 50(4) หรือมาตรา 69 ทวิ แห่งประมวลรัษฎากร{' '}
                                <span className="text-amber-300 font-bold">
                                    เว้นแต่กรณีที่ได้ออกใบสั่งซื้อหรือสั่งจ้างโดยตรง แต่ให้เจ้าหน้าที่ยืมเงินทดรองราชการไปจ่ายให้กับผู้ขายหรือผู้รับจ้างตามใบสั่งซื้อหรือใบสั่งจ้างนั้น หน่วยงานนั้นจะต้องหักภาษีเงินได้ ณ ที่จ่ายในอัตราร้อยละ 1 ตามมาตรา 50(4) หรือมาตรา 69 ทวิ แห่งประมวลรัษฎากร
                                </span>&rdquo;
                            </blockquote>

                            <div className="bg-teal-950/50 border border-teal-500/40 rounded-lg p-3 text-xs text-teal-200 space-y-1">
                                <div className="font-bold text-[#98FB98]">สรุปการใช้งานในระบบนี้:</div>
                                <div>• <strong>ออกใบสั่งซื้อ/ใบสั่งจ้าง (PO) โดยโรงเรียน</strong> (ไม่ว่าจะจ่ายตรง หรือให้เจ้าหน้าที่ยืมเงินไปจ่ายแทน) → <strong>ติ๊กหักภาษี ณ ที่จ่าย 1%</strong> ตามเกณฑ์</div>
                                <div>• <strong>กรณีเจ้าหน้าที่สำรองจ่ายเองโดยโรงเรียนไม่ได้ออกใบสั่งซื้อ/สั่งจ้างโดยตรง</strong> → <strong>ปลดติ๊กหักภาษี ณ ที่จ่าย</strong></div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-700 text-xs text-gray-300">
                                <span>อ้างอิง: กรมสรรพากร หนังสือเลขที่ กค 0811/16442</span>
                                <a
                                    href="https://www.rd.go.th/22906.html"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-800 hover:bg-teal-700 text-white rounded-lg font-bold transition"
                                >
                                    สืบค้นเอกสารต้นฉบับ (rd.go.th) <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                            </div>
                        </div>

                        <div className="px-5 py-3 bg-[#001f3f] border-t border-gray-700 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setShowTaxRuleModal(false)}
                                className="px-5 py-1.5 bg-teal-600 hover:bg-teal-500 rounded-lg text-xs font-bold text-white"
                            >
                                ปิดหน้าต่าง
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4; }
                    body { background: white !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}