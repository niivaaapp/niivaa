'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
    ArrowLeft, Plus, Trash2, Store, ListChecks, Save,
    AlertTriangle, CheckCircle2, X, FileText, User, FolderKanban
} from 'lucide-react'
import { getWor119SetupData, saveWor119Receipts } from './actions'

interface ReceiptItem {
    item_name: string
    qty: number
    unit: string
    unit_price: number
    total_price: number
}

interface Wor119Receipt {
    expense_category: 'BUY' | 'HIRE'
    title_label: string
    vendor_id: string
    vendor_name: string
    vendor_address: string
    receipt_book_no: string
    receipt_no: string
    receipt_date: string
    items: ReceiptItem[]
    total_amount: number
}
const OTHER_EXPENSE_TEMPLATES = [
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมาบริการ เครื่องเสียง', unit: 'งาน', price: 3500 },
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมาทำป้ายไวนิล / ฉากเวที', unit: 'ป้าย', price: 1200 },
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมาจัดสถานที่ / ตกแต่งเวที', unit: 'งาน', price: 2000 },
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมาตัดหญ้า / ตัดแต่งกิ่งไม้', unit: 'งาน', price: 1500 },
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมากำจัดสิ่งปฏิกูล / ทำความสะอาด', unit: 'งาน', price: 1000 },
    { cat: 'CONTRACT', name: 'ค่าเช่าเครื่องแต่งกาย / อุปกรณ์การแสดง', unit: 'ชุด', price: 300 },
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมาแต่งหน้า / แต่งตัวกิจกรรมการแสดง', unit: 'คน', price: 500 },
    { cat: 'CONTRACT', name: 'ค่าจ้างเหมาบริการทั่วไป', unit: 'งาน', price: 0 },
    { cat: 'FOOD', name: 'ค่าอาหารว่างและเครื่องดื่ม', unit: 'ชุด', price: 35 },
    { cat: 'FOOD', name: 'ค่าอาหาร', unit: 'มื้อ', price: 80 },
    { cat: 'TRANSPORT', name: 'ค่ารถรับจ้าง / เหมารถเดินทาง', unit: 'คัน', price: 1500 },
    { cat: 'ACCOMMODATION', name: 'ค่าเช่าที่พักลักษณะจ่ายจริง', unit: 'คืน', price: 0 },
    { cat: 'FEE', name: 'ค่าตอบแทนวิทยากร', unit: 'ชม.', price: 600 },
    { cat: 'FEE', name: 'ค่าสมนาคุณกรรมการ', unit: 'คน', price: 0 },
]
export default function Wor119SetupPage() {
    const params = useParams()
    const router = useRouter()
    const requestId = params.id as string
    const today = new Date().toISOString().split('T')[0]

    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [master, setMaster] = useState<any>(null)
    const [receipts, setReceipts] = useState<Wor119Receipt[]>([])

    const [procHeader, setProcHeader] = useState({
        report_no: '',
        report_date: today,
        delivery_due_date: today,
        reason: '',
        officer_emp_code: '',
        head_officer_emp_code: ''
    })

    // Modal เลือกรายการพัสดุ (สำรอง)
    const [pickerReceiptIdx, setPickerReceiptIdx] = useState<number | null>(null)
    const [checkedMaterialIds, setCheckedMaterialIds] = useState<string[]>([])
    const [catalogSearch, setCatalogSearch] = useState('')
    // Modal เลือกลักษณะรายจ่ายอื่น / งานจ้าง
    const [otherExpenseReceiptIdx, setOtherExpenseReceiptIdx] = useState<number | null>(null)

    const handleSelectOtherExpense = (tmpl: typeof OTHER_EXPENSE_TEMPLATES[0]) => {
        if (otherExpenseReceiptIdx === null) return
        const current = receipts[otherExpenseReceiptIdx].items
        recalcItems(otherExpenseReceiptIdx, [
            ...current,
            {
                item_name: tmpl.name,
                qty: 1,
                unit: tmpl.unit,
                unit_price: tmpl.price,
                total_price: tmpl.price
            }
        ])
        setOtherExpenseReceiptIdx(null)
    }

    // Pop-up แจ้งเตือนวงเงินเกิน 10,000 บาท
    const [showLimitAlert, setShowLimitAlert] = useState(false)

    const mapRequestMaterials = (items: any): ReceiptItem[] => {
        if (!Array.isArray(items)) return []
        return items.map((m: any) => {
            const qtyA = Number(m.qty_a || m.qty || 1)
            const qtyB = Number(m.qty_b || 0)
            const effectiveQty = qtyB > 0 ? qtyA * qtyB : qtyA
            const unitPrice = Number(m.unit_price || 0)
            const total = Number(m.total_price ?? (effectiveQty * unitPrice))
            const detailSuffix = qtyB > 0 ? ` (${qtyA} ${m.unit_a || ''} × ${qtyB} ${m.unit_b || ''})` : ''
            return {
                item_name: `${m.item_name || ''}${detailSuffix}`.trim(),
                qty: effectiveQty,
                unit: qtyB > 0 ? (m.unit_b || m.unit_a || 'ชุด') : (m.unit_a || m.unit || 'งาน'),
                unit_price: unitPrice,
                total_price: Number(total.toFixed(2))
            }
        })
    }

    useEffect(() => {
        const load = async () => {
            if (!requestId) return
            try {
                const res = await getWor119SetupData(requestId)
                if (res.success && res.data) {
                    setMaster(res.data)
                    const reqItems = mapRequestMaterials(res.data.materials || [])

                    if (res.data.receipts && res.data.receipts.length > 0) {
                        setReceipts(res.data.receipts.map((r: any) => ({
                            expense_category: r.expense_category || 'BUY',
                            title_label: r.title_label || 'ค่าวัสดุ',
                            vendor_id: r.vendor_id || '',
                            vendor_name: r.vendor_name || '',
                            vendor_address: r.vendor_address || '',
                            receipt_book_no: r.receipt_book_no || '',
                            receipt_no: r.receipt_no || '',
                            receipt_date: r.receipt_date || today,
                            items: Array.isArray(r.items) ? r.items : [],
                            total_amount: Number(r.total_amount) || 0
                        })))
                    } else {
                        const initialReceipts: Wor119Receipt[] = []
                        const genItems = res.data.generalProcureItems || []

                        // 1. กลุ่มรายการพัสดุ (MATERIAL) — รวมไว้การ์ดแรก
                        if (reqItems.length > 0) {
                            const matTotal = reqItems.reduce((s, it) => s + it.total_price, 0)
                            initialReceipts.push({
                                expense_category: 'BUY',
                                title_label: 'ค่าวัสดุ',
                                vendor_id: '',
                                vendor_name: '',
                                vendor_address: '',
                                receipt_book_no: '',
                                receipt_no: '',
                                receipt_date: today,
                                items: reqItems,
                                total_amount: Number(matTotal.toFixed(2))
                            })
                        }

                        // 2. กลุ่มค่าอาหาร / ค่าอาหารว่างและเครื่องดื่ม (FOOD) — รวมไว้ในการ์ดผู้ขายรายเดียวกัน
                        const foodRaw = genItems.filter((it: any) =>
                            (it.expense_category || '').toUpperCase() === 'FOOD' ||
                            /อาหาร/.test(it.item_name || '')
                        )
                        if (foodRaw.length > 0) {
                            const foodMapped = mapRequestMaterials(foodRaw)
                            const foodTotal = foodMapped.reduce((s, it) => s + it.total_price, 0)
                            initialReceipts.push({
                                expense_category: 'BUY',
                                title_label: 'ค่าอาหารว่างและเครื่องดื่ม/ค่าอาหาร',
                                vendor_id: '',
                                vendor_name: '',
                                vendor_address: '',
                                receipt_book_no: '',
                                receipt_no: '',
                                receipt_date: today,
                                items: foodMapped,
                                total_amount: Number(foodTotal.toFixed(2))
                            })
                        }

                        // 3. กลุ่มงานจ้างเหมาบริการทั่วไป (CONTRACT) — แยกการ์ดให้แต่ละรายการจ้างเพื่อระบุผู้รับจ้างแต่ละราย
                        const contractRaw = genItems.filter((it: any) =>
                            !foodRaw.includes(it)
                        )
                        contractRaw.forEach((cItem: any) => {
                            const mappedOne = mapRequestMaterials([cItem])
                            const cTotal = mappedOne.reduce((s, it) => s + it.total_price, 0)
                            initialReceipts.push({
                                expense_category: 'HIRE',
                                title_label: cItem.item_name || 'ค่าจ้างเหมาบริการ',
                                vendor_id: '',
                                vendor_name: '',
                                vendor_address: '',
                                receipt_book_no: '',
                                receipt_no: '',
                                receipt_date: today,
                                items: mappedOne,
                                total_amount: Number(cTotal.toFixed(2))
                            })
                        })

                        // กรณีไม่มีรายการใดเลย สร้างการ์ดว่าง 1 ใบ
                        if (initialReceipts.length === 0) {
                            initialReceipts.push({
                                expense_category: 'BUY',
                                title_label: 'ค่าวัสดุ',
                                vendor_id: '',
                                vendor_name: '',
                                vendor_address: '',
                                receipt_book_no: '',
                                receipt_no: '',
                                receipt_date: today,
                                items: [],
                                total_amount: 0
                            })
                        }

                        setReceipts(initialReceipts)
                    }

                    const p = res.data.procurement
                    const r = res.data.req
                    const act = res.data.activity
                    const depts = res.data.departments || []

                    // หาผู้รับผิดชอบกิจกรรม (Default ของช่องเจ้าหน้าที่พัสดุ/ผู้ได้รับมอบหมาย)
                    const defaultOwnerCode = act?.emp_code || r?.requester_emp_code || ''

                    // หาหัวหน้าเจ้าหน้าที่จาก departments.subdepartment_role_name = 'หัวหน้าเจ้าหน้าที่'
                    const headDept = depts.find((d: any) => (d.subdepartment_role_name || '').trim() === 'หัวหน้าเจ้าหน้าที่')
                    const defaultHeadCode = headDept?.emp_code || headDept?.head_emp_code || ''

                    const defaultReason =
                        p?.reason ||
                        r?.objectives ||
                        r?.objective ||
                        r?.reason ||
                        r?.purpose ||
                        `เพื่อใช้ในกิจกรรม${act?.activity_name || ''}`

                    setProcHeader({
                        report_no: p?.report_no || res.data.autoDocInfo?.full_doc_no || '',
                        report_date: p?.report_date || today,
                        delivery_due_date: p?.delivery_due_date || r?.start_date || r?.activity_start_date || today,
                        reason: defaultReason,
                        officer_emp_code: p?.officer_emp_code || defaultOwnerCode,
                        head_officer_emp_code: p?.head_officer_emp_code || defaultHeadCode
                    })
                }
            } catch (err) {
                console.error('Load Wor119 error:', err)
            } finally {
                setIsLoading(false)
            }
        }
        load()
    }, [requestId])

    const grandTotal = receipts.reduce((sum, r) => sum + Number(r.total_amount || 0), 0)

    useEffect(() => {
        if (grandTotal > 10000) setShowLimitAlert(true)
    }, [grandTotal])

    // เพิ่มร้านค้าที่ 2, 3, ... หักรายการที่ถูกใช้ในร้านก่อนหน้าออกอัตโนมัติ
    const addReceipt = () => {
        const allReqItems = mapRequestMaterials([
            ...(master?.materials || []),
            ...(master?.generalProcureItems || [])
        ])
        const usedNames = new Set(
            receipts.flatMap(r => r.items.map(it => it.item_name.trim().toLowerCase()))
        )
        const remainingItems = allReqItems.filter(
            it => !usedNames.has(it.item_name.trim().toLowerCase())
        )
        const remainingTotal = remainingItems.reduce((s, it) => s + it.total_price, 0)

        setReceipts(prev => [...prev, {
            expense_category: 'BUY',
            title_label: 'ค่าวัสดุ',
            vendor_id: '',
            vendor_name: '',
            vendor_address: '',
            receipt_book_no: '',
            receipt_no: '',
            receipt_date: today,
            items: remainingItems,
            total_amount: Number(remainingTotal.toFixed(2))
        }])
    }

    const removeReceipt = (idx: number) => {
        if (receipts.length === 1) return alert('ต้องมีอย่างน้อย 1 ร้านค้า/ใบเสร็จ')
        setReceipts(prev => prev.filter((_, i) => i !== idx))
    }

    const updateReceiptField = (idx: number, field: keyof Wor119Receipt, value: any) => {
        setReceipts(prev => prev.map((r, i) => {
            if (i !== idx) return r
            const updated = { ...r, [field]: value }
            if (field === 'expense_category') {
                updated.title_label = value === 'HIRE' ? 'ค่าจ้าง' : 'ค่าวัสดุ'
            }
            if (field === 'vendor_id' && value) {
                const v = (master?.vendors || []).find((x: any) => String(x.id) === String(value))
                if (v) {
                    updated.vendor_name = v.vendor_name || ''
                    updated.vendor_address = v.address || ''
                }
            }
            return updated
        }))
    }

    const recalcItems = (idx: number, newItems: ReceiptItem[]) => {
        const total = newItems.reduce((s, it) => s + Number(it.total_price || 0), 0)
        setReceipts(prev => prev.map((r, i) => i === idx ? { ...r, items: newItems, total_amount: Number(total.toFixed(2)) } : r))
    }

    const addBlankItem = (recIdx: number) => {
        const current = receipts[recIdx].items
        recalcItems(recIdx, [...current, { item_name: '', qty: 1, unit: 'ชิ้น', unit_price: 0, total_price: 0 }])
    }

    const updateItem = (recIdx: number, itemIdx: number, field: keyof ReceiptItem, value: any) => {
        const updated = receipts[recIdx].items.map((it, i) => {
            if (i !== itemIdx) return it
            const next = { ...it, [field]: value }
            if (field === 'qty' || field === 'unit_price') {
                next.total_price = Number((Number(next.qty || 0) * Number(next.unit_price || 0)).toFixed(2))
            }
            return next
        })
        recalcItems(recIdx, updated)
    }

    const removeItem = (recIdx: number, itemIdx: number) => {
        recalcItems(recIdx, receipts[recIdx].items.filter((_, i) => i !== itemIdx))
    }

    const handleImportMaterials = () => {
        if (pickerReceiptIdx === null) return
        const sourceList = (master?.catalogMaterials && master.catalogMaterials.length > 0)
            ? master.catalogMaterials
            : (master?.materials || [])

        const selected = sourceList.filter((m: any) => checkedMaterialIds.includes(m.id))
        const mapped: ReceiptItem[] = selected.map((m: any) => {
            const qty = Number(m.qty_a || 1)
            const unitPrice = Number(m.unit_price || m.default_price || m.standard_price || m.price || 0)
            return {
                item_name: m.item_name || m.material_name || m.name || '',
                qty,
                unit: m.unit_a || m.unit_name || m.unit || m.default_unit || 'หน่วย',
                unit_price: unitPrice,
                total_price: Number((qty * unitPrice).toFixed(2))
            }
        })
        recalcItems(pickerReceiptIdx, [...receipts[pickerReceiptIdx].items, ...mapped])
        setPickerReceiptIdx(null)
        setCheckedMaterialIds([])
        setCatalogSearch('')
    }

    const handleSave = async () => {
        if (grandTotal > 10000) {
            setShowLimitAlert(true)
            return
        }
        if (receipts.some(r => !r.vendor_name.trim())) {
            return alert('กรุณาระบุชื่อร้านค้า/ผู้รับจ้างให้ครบทุกข้อ')
        }
        setIsSaving(true)
        try {
            const res = await saveWor119Receipts({
                schoolId: master.req.school_id,
                requestId,
                procurementId: master.procurement?.id || null,
                activityName: master.activity?.activity_name || '',
                autoDocInfo: master.autoDocInfo,
                procHeader,
                receipts
            })
            if (res.success) {
                alert('บันทึกข้อมูล ว 119 เรียบร้อย!')
                router.push(`/smartschool/planning/requests/${requestId}/procurement/wor119/preview`)
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">กำลังโหลดข้อมูล ว 119...</div>
    if (!master?.req) return <div className="min-h-screen bg-[#0B1528] text-white flex justify-center items-center">ไม่พบข้อมูลบันทึกข้อความขออนุญาต</div>

    // === จัดเตรียมรายชื่อบุคลากรตามบทบาท ===
    const allEmployees = master?.employees || []
    const allDepts = master?.departments || []
    const getEmpLabel = (e: any) => `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim()

    // 1. ผู้รับผิดชอบกิจกรรม
    const ownerCode = master?.activity?.emp_code || master?.req?.requester_emp_code || ''
    const activityOwner = allEmployees.find((e: any) => e.emp_code === ownerCode)

    // 2. เจ้าหน้าที่พัสดุ จาก departments.subdepartment_role_name = 'เจ้าหน้าที่พัสดุ'
    const supplyOfficerCodes = allDepts
        .filter((d: any) => (d.subdepartment_role_name || '').includes('เจ้าหน้าที่พัสดุ'))
        .map((d: any) => d.emp_code || d.head_emp_code)
        .filter(Boolean)
    const supplyOfficers = allEmployees.filter((e: any) => supplyOfficerCodes.includes(e.emp_code))

    // รวมตัวเลือก: ผู้รับผิดชอบกิจกรรม + เจ้าหน้าที่พัสดุ (ไม่ซ้ำกัน)
    const officerOptionsMap = new Map<string, { code: string; label: string }>()
    if (activityOwner) {
        officerOptionsMap.set(activityOwner.emp_code, {
            code: activityOwner.emp_code,
            label: `${getEmpLabel(activityOwner)} (ผู้รับผิดชอบกิจกรรม)`
        })
    }
    supplyOfficers.forEach((e: any) => {
        if (!officerOptionsMap.has(e.emp_code)) {
            officerOptionsMap.set(e.emp_code, {
                code: e.emp_code,
                label: `${getEmpLabel(e)} (เจ้าหน้าที่พัสดุ)`
            })
        }
    })
    // กรณีไม่พบใน departments ให้แสดงบุคลากรทั้งหมดเป็นตัวเลือกสำรอง
    const officerOptions = officerOptionsMap.size > 0
        ? Array.from(officerOptionsMap.values())
        : allEmployees.map((e: any) => ({ code: e.emp_code, label: getEmpLabel(e) }))

    // 3. หัวหน้าเจ้าหน้าที่ จาก departments.subdepartment_role_name = 'หัวหน้าเจ้าหน้าที่'
    const headOfficerCodes = allDepts
        .filter((d: any) => (d.subdepartment_role_name || '').trim() === 'หัวหน้าเจ้าหน้าที่')
        .map((d: any) => d.emp_code || d.head_emp_code)
        .filter(Boolean)
    const headOfficers = allEmployees.filter((e: any) => headOfficerCodes.includes(e.emp_code))
    const headOfficerOptions = headOfficers.length > 0 ? headOfficers : allEmployees

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 font-sans pb-24">
            {/* HEADER */}
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>
            <header className="max-w-5xl mx-auto mb-6 bg-[#002B49] p-4 rounded-xl shadow-lg border-b-4 border-[#008080] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1.5">
                    <h1 className="text-lg font-bold text-white flex items-center gap-2">
                        <FileText className="w-5 h-5 text-[#98FB98]" /> จัดทำรายงานขอความเห็นชอบ & ใบเสร็จ (ว 119 — ไม่เกิน 10,000 บาท)
                    </h1>

                    {/* แถบข้อมูลเชื่อมโยง: รหัสโครงการ / ชื่อกิจกรรม / ผู้รับผิดชอบกิจกรรม */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-teal-200">
                        <span className="flex items-center gap-1">
                            <FolderKanban className="w-3.5 h-3.5 text-[#98FB98]" />
                            รหัสโครงการ: <strong className="text-white font-mono">{master.project?.project_code || '-'}</strong>
                        </span>
                        <span>
                            กิจกรรม: <strong className="text-white">{master.activity?.activity_code ? `[${master.activity.activity_code}] ` : ''}{master.activity?.activity_name || '-'}</strong>
                        </span>
                        <span className="flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-[#98FB98]" />
                            ผู้รับผิดชอบกิจกรรม: <strong className="text-white">{activityOwner ? getEmpLabel(activityOwner) : '-'}</strong>
                        </span>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center gap-2">
                        <div className={`px-3 py-1 rounded-lg border font-mono text-xs font-bold ${grandTotal > 10000 ? 'bg-red-950 border-red-500 text-red-300' : 'bg-teal-950 border-[#98FB98]/60 text-[#98FB98]'}`}>
                            ยอดรวมทั้งสิ้น: {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} / 10,000.00 บาท
                        </div>
                        <Link href={`/smartschool/planning/requests/${requestId}`} className="px-3 py-1 bg-gray-800 hover:bg-gray-700 rounded-lg text-xs border border-gray-600 flex items-center gap-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าคำขอ
                        </Link>
                    </div>
                </div>

                {/* โลโก้ NiiVaa SmartSchool มุมบนขวา แบบกล่องโปร่งแสง */}
                <div className="self-end md:self-center bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl px-3 py-2 shadow-md shrink-0">
                    <img
                        src="/niivaa_SmartSchool.png"
                        alt="NiiVaa SmartSchool"
                        className="h-10 w-auto object-contain"
                    />
                </div>
            </header>

            <main className="max-w-5xl mx-auto space-y-6">
                {/* กล่องตั้งค่าหัวรายงานขอความเห็นชอบ (ว 119) */}
                <section className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 shadow-xl space-y-3">
                    <h2 className="text-sm font-bold text-[#98FB98] border-b border-gray-700 pb-2">
                        ข้อมูลหัวรายงานขอความเห็นชอบ (ว 119) — ไม่ต้องแต่งตั้งคณะกรรมการ
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div>
                            <label className="text-gray-300 block mb-1">เลขที่บันทึกข้อความ (งานพัสดุ อัตโนมัติ)</label>
                            <input
                                type="text"
                                value={procHeader.report_no}
                                onChange={e => setProcHeader(p => ({ ...p, report_no: e.target.value }))}
                                placeholder="เช่น พด. 001/2570"
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-[#98FB98] font-bold"
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">วันที่รายงานขอความเห็นชอบ</label>
                            <input type="date" value={procHeader.report_date} onChange={e => setProcHeader(p => ({ ...p, report_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">กำหนดเวลาที่ต้องการใช้พัสดุ</label>
                            <input type="date" value={procHeader.delivery_due_date} onChange={e => setProcHeader(p => ({ ...p, delivery_due_date: e.target.value }))} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                        </div>
                        <div className="md:col-span-3">
                            <label className="text-gray-300 block mb-1">เหตุผลและความจำเป็น (วัตถุประสงค์จากบันทึกขออนุญาต)</label>
                            <input type="text" value={procHeader.reason} onChange={e => setProcHeader(p => ({ ...p, reason: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">เจ้าหน้าที่พัสดุ หรือผู้ที่ได้รับมอบหมาย</label>
                            <select
                                value={procHeader.officer_emp_code}
                                onChange={e => setProcHeader(p => ({ ...p, officer_emp_code: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white"
                            >
                                <option value="">-- เลือกเจ้าหน้าที่พัสดุ หรือผู้ที่ได้รับมอบหมาย --</option>
                                {officerOptions.map((opt: { code: string; label: string }) => (
                                    <option key={opt.code} value={opt.code}>{opt.label}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">หัวหน้าเจ้าหน้าที่</label>
                            <select
                                value={procHeader.head_officer_emp_code}
                                onChange={e => setProcHeader(p => ({ ...p, head_officer_emp_code: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            >
                                <option value="">-- เลือกหัวหน้าเจ้าหน้าที่ --</option>
                                {headOfficerOptions.map((e: any) => (
                                    <option key={e.emp_code} value={e.emp_code}>{getEmpLabel(e)}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </section>

                {/* รายการร้านค้า/ใบเสร็จ */}
                {receipts.map((rec, rIdx) => (
                    <section key={rIdx} className="bg-[#002B49] border border-[#008080]/50 rounded-xl overflow-hidden shadow-xl">
                        <div className="bg-[#008080] px-4 py-2.5 flex justify-between items-center">
                            <span className="font-bold text-sm flex items-center gap-2">
                                <Store className="w-4 h-4" /> ข้อที่ {rIdx + 1}: {rec.title_label} {rec.vendor_name ? `— ${rec.vendor_name}` : ''}
                            </span>
                            <div className="flex items-center gap-3">
                                <span className="text-xs font-mono bg-[#0B1528] px-2.5 py-1 rounded text-[#98FB98]">
                                    รวม {rec.total_amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </span>
                                <button onClick={() => removeReceipt(rIdx)} className="text-red-200 hover:text-white"><Trash2 className="w-4 h-4" /></button>
                            </div>
                        </div>

                        <div className="p-4 space-y-4">
                            {/* ข้อมูลร้านค้า & ใบเสร็จ */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                                <div>
                                    <label className="text-gray-300 block mb-1">ประเภท</label>
                                    <select value={rec.expense_category} onChange={e => updateReceiptField(rIdx, 'expense_category', e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white">
                                        <option value="BUY">ค่าวัสดุ (ซื้อ)</option>
                                        <option value="HIRE">ค่าจ้าง (จ้างทำ/จ้างเหมา)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">คำนำหน้ารายการ (ในรายงาน)</label>
                                    <input type="text" value={rec.title_label} onChange={e => updateReceiptField(rIdx, 'title_label', e.target.value)} placeholder="เช่น ค่าวัสดุ, ค่าจ้างทำป้าย" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">เลือกร้านค้าจากทะเบียน ({(master?.vendors || []).length} ร้าน)</label>
                                    <select value={rec.vendor_id} onChange={e => updateReceiptField(rIdx, 'vendor_id', e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white">
                                        <option value="">-- เลือกจากทะเบียนร้านค้า --</option>
                                        {(master?.vendors || []).map((v: any) => (
                                            <option key={v.id} value={v.id}>{v.vendor_name}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">ชื่อผู้ขาย / ผู้รับจ้าง *</label>
                                    <input type="text" value={rec.vendor_name} onChange={e => updateReceiptField(rIdx, 'vendor_name', e.target.value)} placeholder="เช่น ร้านอักษรภัณฑ์" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">ที่อยู่ร้านค้า (เช่น อ.รัตนบุรี จ.สุรินทร์)</label>
                                    <input type="text" value={rec.vendor_address} onChange={e => updateReceiptField(rIdx, 'vendor_address', e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                                </div>

                                <div>
                                    <label className="text-gray-300 block mb-1">ใบเสร็จ/ใบส่งของ เล่มที่</label>
                                    <input type="text" value={rec.receipt_book_no} onChange={e => updateReceiptField(rIdx, 'receipt_book_no', e.target.value)} placeholder="เช่น 01" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">เลขที่</label>
                                    <input type="text" value={rec.receipt_no} onChange={e => updateReceiptField(rIdx, 'receipt_no', e.target.value)} placeholder="เช่น 0045" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white" />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">ลงวันที่ใบเสร็จ</label>
                                    <input type="date" value={rec.receipt_date} onChange={e => updateReceiptField(rIdx, 'receipt_date', e.target.value)} className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5" />
                                </div>
                            </div>

                            {/* ตารางรายการพัสดุ/งานจ้างของร้านนี้ */}
                            <div className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2">
                                <div className="flex flex-wrap justify-between items-center gap-2">
                                    <span className="text-xs font-bold text-teal-300">
                                        รายการพัสดุ / งานจ้างในใบเสร็จนี้ ({rec.items.length} รายการ) — กดกากบาทเพื่อลบรายการที่ไม่ได้ซื้อจากร้านนี้
                                    </span>
                                    <div className="flex gap-2">
                                        {(rec.expense_category === 'HIRE' || /อาหาร|จ้าง|เช่า/.test(rec.title_label || '')) ? (
                                            <button
                                                type="button"
                                                onClick={() => setOtherExpenseReceiptIdx(rIdx)}
                                                className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs rounded flex items-center gap-1 shadow"
                                            >
                                                <ListChecks className="w-3.5 h-3.5" /> เลือกลักษณะรายจ่ายอื่น/งานจ้าง
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => { setPickerReceiptIdx(rIdx); setCheckedMaterialIds([]) }}
                                                className="px-3 py-1 bg-teal-800 hover:bg-teal-700 text-white text-xs rounded flex items-center gap-1"
                                            >
                                                <ListChecks className="w-3.5 h-3.5" /> เลือกจากคลัง (สำรอง)
                                            </button>
                                        )}
                                        <button type="button" onClick={() => addBlankItem(rIdx)} className="px-3 py-1 bg-gray-700 hover:bg-gray-600 text-white text-xs rounded flex items-center gap-1">
                                            <Plus className="w-3.5 h-3.5" /> เพิ่มแถวเอง
                                        </button>
                                    </div>
                                </div>

                                {rec.items.length > 0 && (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="text-gray-400 border-b border-gray-700 text-left">
                                                    <th className="py-1.5 w-8 text-center">#</th>
                                                    <th className="py-1.5">รายการ</th>
                                                    <th className="py-1.5 w-20 text-center">จำนวน</th>
                                                    <th className="py-1.5 w-24 text-center">หน่วย</th>
                                                    <th className="py-1.5 w-28 text-right">ราคา/หน่วย</th>
                                                    <th className="py-1.5 w-28 text-right">รวม (บาท)</th>
                                                    <th className="py-1.5 w-8"></th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-800">
                                                {rec.items.map((it, iIdx) => (
                                                    <tr key={iIdx}>
                                                        <td className="py-1 text-center text-gray-400">{iIdx + 1}</td>
                                                        <td className="py-1 pr-1"><input type="text" value={it.item_name} onChange={e => updateItem(rIdx, iIdx, 'item_name', e.target.value)} className="w-full bg-[#002B49] border border-gray-700 rounded px-2 py-1 text-white" /></td>
                                                        <td className="py-1 px-1"><input type="number" value={it.qty} onChange={e => updateItem(rIdx, iIdx, 'qty', Number(e.target.value))} className="w-full bg-[#002B49] border border-gray-700 rounded px-2 py-1 text-center text-white" /></td>
                                                        <td className="py-1 px-1"><input type="text" value={it.unit} onChange={e => updateItem(rIdx, iIdx, 'unit', e.target.value)} className="w-full bg-[#002B49] border border-gray-700 rounded px-2 py-1 text-center text-white" /></td>
                                                        <td className="py-1 px-1"><input type="number" step="0.01" value={it.unit_price} onChange={e => updateItem(rIdx, iIdx, 'unit_price', Number(e.target.value))} className="w-full bg-[#002B49] border border-gray-700 rounded px-2 py-1 text-right text-white font-mono" /></td>
                                                        <td className="py-1 px-1 text-right font-mono text-[#98FB98]">{Number(it.total_price).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                                        <td className="py-1 text-center"><button onClick={() => removeItem(rIdx, iIdx)} className="text-red-400 hover:text-red-300" title="ลบรายการนี้ออก"><X className="w-3.5 h-3.5" /></button></td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                ))}

                {/* ปุ่มเพิ่มร้านค้า + ปุ่มบันทึก */}
                <div className="flex flex-col md:flex-row justify-between items-center gap-4 pt-2">
                    <button type="button" onClick={addReceipt} className="w-full md:w-auto px-5 py-2.5 bg-[#002B49] hover:bg-teal-900 border border-[#98FB98]/60 text-[#98FB98] font-bold rounded-lg text-sm flex items-center justify-center gap-2">
                        <Plus className="w-4 h-4" /> เพิ่มร้านค้า / ใบเสร็จอีก 1 ราย (ดึงรายการที่เหลือให้อัตโนมัติ)
                    </button>

                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={isSaving || grandTotal > 10000}
                        className="w-full md:w-auto px-8 py-3 bg-[#008080] hover:bg-[#006666] disabled:opacity-40 text-white font-bold rounded-lg shadow-lg border border-[#98FB98] flex items-center justify-center gap-2"
                    >
                        {isSaving ? <Save className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                        {isSaving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล ว 119 และไปหน้าพิมพ์ A4'}
                    </button>
                </div>
            </main>

            {/* === MODAL เลือกรายการพัสดุ (สำรอง) === */}
            {pickerReceiptIdx !== null && (() => {
                const sourceList = (master?.catalogMaterials && master.catalogMaterials.length > 0)
                    ? master.catalogMaterials
                    : (master?.materials || [])
                const filteredList = sourceList.filter((m: any) =>
                    (m.item_name || m.material_name || m.name || '').toLowerCase().includes(catalogSearch.trim().toLowerCase())
                )

                return (
                    <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
                        <div className="bg-[#002B49] border border-[#008080] rounded-xl w-full max-w-2xl p-5 space-y-3 shadow-2xl max-h-[85vh] flex flex-col">
                            <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                                <h3 className="font-bold text-[#98FB98]">
                                    เลือกพัสดุเพิ่มเติมใส่ในข้อที่ {pickerReceiptIdx + 1} ({filteredList.length} รายการ)
                                </h3>
                                <button onClick={() => { setPickerReceiptIdx(null); setCatalogSearch('') }} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
                            </div>

                            <input
                                type="text"
                                value={catalogSearch}
                                onChange={e => setCatalogSearch(e.target.value)}
                                placeholder="พิมพ์ชื่อพัสดุเพื่อค้นหา เช่น กระดาษ, ปากกา, หมึก..."
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#98FB98]"
                            />

                            <div className="overflow-y-auto min-h-0 max-h-[52vh] flex-1 space-y-1.5 text-xs pr-1">
                                {filteredList.map((m: any) => {
                                    const name = m.item_name || m.material_name || m.name || '-'
                                    const unit = m.unit_a || m.unit_name || m.unit || m.default_unit || 'หน่วย'
                                    const price = Number(m.unit_price || m.default_price || m.standard_price || m.price || 0)
                                    return (
                                        <label key={m.id} className="flex items-center justify-between bg-[#0B1528] p-2.5 rounded border border-gray-700 cursor-pointer hover:border-teal-500">
                                            <div className="flex items-center gap-2.5">
                                                <input
                                                    type="checkbox"
                                                    checked={checkedMaterialIds.includes(m.id)}
                                                    onChange={e => setCheckedMaterialIds(prev => e.target.checked ? [...prev, m.id] : prev.filter(id => id !== m.id))}
                                                    className="w-4 h-4 accent-teal-500"
                                                />
                                                <span className="text-white font-bold">{name}</span>
                                                <span className="text-gray-400">({unit})</span>
                                            </div>
                                            <span className="font-mono text-[#98FB98]">{price.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</span>
                                        </label>
                                    )
                                })}
                                {filteredList.length === 0 && (
                                    <div className="text-center text-gray-400 py-8">ไม่พบรายการพัสดุที่ค้นหา</div>
                                )}
                            </div>

                            <div className="flex justify-end gap-2 pt-2 border-t border-gray-700">
                                <button onClick={() => { setPickerReceiptIdx(null); setCatalogSearch('') }} className="px-4 py-2 bg-gray-700 rounded text-xs">ยกเลิก</button>
                                <button onClick={handleImportMaterials} className="px-5 py-2 bg-[#008080] hover:bg-[#006666] rounded text-xs font-bold text-white">นำเข้าที่เลือก ({checkedMaterialIds.length})</button>
                            </div>
                        </div>
                    </div>
                )
            })()}
            {/* === MODAL เลือกลักษณะรายจ่ายอื่น / งานจ้าง === */}
            {otherExpenseReceiptIdx !== null && (
                <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50">
                    <div className="bg-[#002B49] border border-amber-500 rounded-xl w-full max-w-2xl p-5 space-y-3 shadow-2xl max-h-[85vh] flex flex-col">
                        <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                            <h3 className="font-bold text-amber-300">
                                เลือกลักษณะรายจ่ายอื่น / งานจ้าง ใส่ในข้อที่ {otherExpenseReceiptIdx + 1}
                            </h3>
                            <button onClick={() => setOtherExpenseReceiptIdx(null)} className="text-gray-400 hover:text-white">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="overflow-y-auto min-h-0 max-h-[60vh] grid grid-cols-1 md:grid-cols-2 gap-2 text-xs pr-1">
                            {OTHER_EXPENSE_TEMPLATES.map((tmpl, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => handleSelectOtherExpense(tmpl)}
                                    className="text-left bg-[#0B1528] hover:bg-amber-900/40 border border-gray-700 hover:border-amber-400 rounded-lg p-3 transition-colors flex flex-col justify-between gap-1"
                                >
                                    <div className="font-bold text-white">{tmpl.name}</div>
                                    <div className="flex justify-between items-center text-[11px] text-gray-400">
                                        <span>หน่วย: {tmpl.unit}</span>
                                        <span className="font-mono text-amber-300">
                                            {tmpl.price > 0 ? `${tmpl.price.toLocaleString('th-TH')} ฿/${tmpl.unit}` : 'ระบุราคาเอง'}
                                        </span>
                                    </div>
                                </button>
                            ))}
                        </div>

                        <div className="flex justify-end pt-2 border-t border-gray-700">
                            <button onClick={() => setOtherExpenseReceiptIdx(null)} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded text-xs text-white">
                                ปิดหน้าต่าง
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* === POP-UP แจ้งเตือนวงเงินเกิน 10,000 บาท === */}
            {showLimitAlert && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
                    <div className="bg-[#002B49] border-2 border-red-500 rounded-xl max-w-md w-full p-6 text-center space-y-4 shadow-2xl">
                        <AlertTriangle className="w-14 h-14 text-red-400 mx-auto" />
                        <h3 className="text-lg font-bold text-red-300">วงเงินรวมเกิน 10,000 บาท!</h3>
                        <p className="text-sm text-gray-200">
                            ยอดรวมปัจจุบันคือ <span className="font-bold text-red-300 font-mono">{grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท</span> ซึ่งเกินเกณฑ์การจัดซื้อจัดจ้างตามหนังสือเวียน <span className="font-bold text-amber-300">ว 119 (ไม่เกิน 10,000 บาท)</span> กรุณาปรับลดรายการหรือใช้วิธีจัดซื้อจัดจ้างปกติแทน
                        </p>
                        <button onClick={() => setShowLimitAlert(false)} className="px-6 py-2 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg text-sm">
                            รับทราบและกลับไปแก้ไข
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}