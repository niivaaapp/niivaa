'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Package, Monitor, ArrowLeft, Plus, Trash2, Save, Printer,
    Search, AlertTriangle, ArrowDownCircle, ArrowUpCircle, Edit3,
    RefreshCw, Layers, Tag, X
} from 'lucide-react'
import {
    getInventoryDashboard,
    saveMaterialItem,
    addMaterialStockMovement,
    deleteMaterialStockLog,
    saveFixedAsset,
    deleteFixedAsset
} from './actions'

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const toTodayYMD = () => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `${Number(m[3])} ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
}

const fmtAmt = (val?: number | null) =>
    Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const fmtQty = (val?: number | null) =>
    Number(val || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 })

const ASSET_STATUS_MAP: Record<string, { label: string; badge: string }> = {
    IN_USE: { label: 'ใช้งานอยู่', badge: 'bg-emerald-900/80 text-emerald-300 border-emerald-500/50' },
    DAMAGED: { label: 'ชำรุด', badge: 'bg-amber-900/80 text-amber-300 border-amber-500/50' },
    PENDING_DISPOSAL: { label: 'รอจำหน่าย', badge: 'bg-orange-900/80 text-orange-300 border-orange-500/50' },
    DISPOSED: { label: 'จำหน่ายแล้ว', badge: 'bg-red-900/80 text-red-300 border-red-500/50' }
}

const MATERIAL_GROUPS = [
    'วัสดุสำนักงาน',
    'วัสดุการศึกษา',
    'วัสดุคอมพิวเตอร์',
    'วัสดุงานบ้านงานครัว',
    'วัสดุก่อสร้าง',
    'วัสดุวิทยาศาสตร์',
    'วัสดุกีฬา',
    'วัสดุอื่น ๆ'
]

export default function InventoryPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [data, setData] = useState<any>(null)

    const [activeTab, setActiveTab] = useState<'MATERIALS' | 'ASSETS'>('MATERIALS')
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    // === State ฝั่งบัญชีวัสดุ ===
    const [matSearch, setMatSearch] = useState('')
    const [onlyLowStock, setOnlyLowStock] = useState(false)
    const [selectedMaterialId, setSelectedMaterialId] = useState<string>('')
    const [showMatCardModal, setShowMatCardModal] = useState(false)
    const [isSavingMat, setIsSavingMat] = useState(false)
    const [matForm, setMatForm] = useState({
        id: '',
        catalog_id: '',
        material_code: '',
        material_name: '',
        unit: 'รีม',
        category_group: 'วัสดุสำนักงาน',
        min_stock: 5
    })

    const [isSavingMove, setIsSavingMove] = useState(false)
    const [moveForm, setMoveForm] = useState({
        movement_date: toTodayYMD(),
        movement_type: 'OUT' as 'IN' | 'OUT',
        doc_no: '',
        counterparty: '',
        qty: 1,
        unit_price: 0,
        note: ''
    })

    // === State ฝั่งทะเบียนทรัพย์สิน ===
    const [assetClassFilter, setAssetClassFilter] = useState<'ALL' | 'ASSET' | 'DURABLE'>('ALL')
    const [assetStatusFilter, setAssetStatusFilter] = useState<string>('ALL')
    const [assetSearch, setAssetSearch] = useState('')
    const [assetPrintMode, setAssetPrintMode] = useState<'REGISTRY' | 'LABELS'>('REGISTRY')
    const [showAssetModal, setShowAssetModal] = useState(false)
    const [isSavingAsset, setIsSavingAsset] = useState(false)
    const [assetForm, setAssetForm] = useState({
        id: '',
        catalog_id: '',
        asset_class: 'ASSET' as 'ASSET' | 'DURABLE',
        asset_type_code: 'ครุภัณฑ์สำนักงาน',
        asset_code: '',
        asset_name: '',
        brand_model: '',
        serial_no: '',
        unit: 'เครื่อง',
        acquired_date: toTodayYMD(),
        unit_price: 0,
        useful_life_years: 5,
        fund_type: 'เงินอุดหนุนรายหัว',
        vendor_name: '',
        doc_ref_no: '',
        location: '',
        custodian_emp_code: '',
        custodian_name: '',
        status: 'IN_USE' as 'IN_USE' | 'DAMAGED' | 'PENDING_DISPOSAL' | 'DISPOSED',
        disposal_date: '',
        disposal_note: ''
    })

    const loadData = async () => {
        const res = await getInventoryDashboard()
        if (res.success && res.data) {
            setData(res.data)
            setError(null)
            if (!selectedMaterialId && res.data.materialItems?.length > 0) {
                setSelectedMaterialId(res.data.materialItems[0].id)
            }
        } else {
            setError(res.error || 'ไม่สามารถโหลดข้อมูลระบบควบคุมพัสดุได้')
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadData()
    }, [])

    const school = data?.school || null
    const materialItems: any[] = data?.materialItems || []
    const stockLogs: any[] = data?.stockLogs || []
    const fixedAssets: any[] = data?.fixedAssets || []
    const employees: any[] = data?.employees || []
    const catalogItems: any[] = data?.catalogItems || []

    // สถิติภาพรวม
    const lowStockCount = useMemo(
        () => materialItems.filter(m => Number(m.current_balance || 0) <= Number(m.min_stock || 0)).length,
        [materialItems]
    )
    const activeAssetCount = useMemo(
        () => fixedAssets.filter(a => a.asset_class === 'ASSET' && a.status !== 'DISPOSED').length,
        [fixedAssets]
    )
    const activeDurableCount = useMemo(
        () => fixedAssets.filter(a => a.asset_class === 'DURABLE' && a.status !== 'DISPOSED').length,
        [fixedAssets]
    )
    const totalAssetValue = useMemo(
        () => fixedAssets.filter(a => a.status !== 'DISPOSED').reduce((s, a) => s + Number(a.unit_price || 0), 0),
        [fixedAssets]
    )

    // กรองรายการบัญชีวัสดุ
    const filteredMaterials = useMemo(() => {
        const q = matSearch.trim().toLowerCase()
        return materialItems.filter(m => {
            if (onlyLowStock && Number(m.current_balance || 0) > Number(m.min_stock || 0)) return false
            if (!q) return true
            return `${m.material_code} ${m.material_name} ${m.category_group}`.toLowerCase().includes(q)
        })
    }, [materialItems, matSearch, onlyLowStock])

    const selectedMaterial = useMemo(
        () => materialItems.find(m => m.id === selectedMaterialId) || null,
        [materialItems, selectedMaterialId]
    )

    // ประวัติรับ-จ่ายของวัสดุที่เลือก (เรียงเก่า -> ใหม่ สำหรับพิมพ์บัญชีวัสดุ)
    const selectedMaterialLogsAsc = useMemo(() => {
        if (!selectedMaterialId) return []
        return stockLogs
            .filter(l => l.material_item_id === selectedMaterialId)
            .slice()
            .sort((a, b) => {
                const d = String(a.movement_date).localeCompare(String(b.movement_date))
                if (d !== 0) return d
                return String(a.created_at).localeCompare(String(b.created_at))
            })
    }, [stockLogs, selectedMaterialId])

    // กรองรายการทรัพย์สิน
    const filteredAssets = useMemo(() => {
        const q = assetSearch.trim().toLowerCase()
        return fixedAssets.filter(a => {
            if (assetClassFilter !== 'ALL' && a.asset_class !== assetClassFilter) return false
            if (assetStatusFilter !== 'ALL' && a.status !== assetStatusFilter) return false
            if (!q) return true
            return `${a.asset_code} ${a.asset_name} ${a.brand_model || ''} ${a.serial_no || ''} ${a.location || ''} ${a.custodian_name || ''}`
                .toLowerCase()
                .includes(q)
        })
    }, [fixedAssets, assetClassFilter, assetStatusFilter, assetSearch])

    const handleOpenNewMatCard = () => {
        setMatForm({
            id: '',
            catalog_id: '',
            material_code: '',
            material_name: '',
            unit: 'รีม',
            category_group: 'วัสดุสำนักงาน',
            min_stock: 5
        })
        setShowMatCardModal(true)
    }

    const handleOpenEditMatCard = (m: any) => {
        setMatForm({
            id: m.id,
            catalog_id: m.catalog_id || '',
            material_code: m.material_code || '',
            material_name: m.material_name || '',
            unit: m.unit || 'ชิ้น',
            category_group: m.category_group || 'วัสดุสำนักงาน',
            min_stock: Number(m.min_stock || 0)
        })
        setShowMatCardModal(true)
    }

    const handleSaveMatCard = async () => {
        if (!school?.id) return
        setIsSavingMat(true)
        try {
            const res = await saveMaterialItem({
                id: matForm.id || undefined,
                schoolId: school.id,
                catalog_id: matForm.catalog_id || null,
                material_code: matForm.material_code || undefined,
                material_name: matForm.material_name,
                unit: matForm.unit,
                category_group: matForm.category_group,
                min_stock: matForm.min_stock
            })
            if (res.success && res.item) {
                setShowMatCardModal(false)
                setSelectedMaterialId(res.item.id)
                await loadData()
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSavingMat(false)
        }
    }

    const handleAddStockMovement = async () => {
        if (!school?.id || !selectedMaterialId) return
        setIsSavingMove(true)
        try {
            const res = await addMaterialStockMovement({
                schoolId: school.id,
                material_item_id: selectedMaterialId,
                movement_date: moveForm.movement_date,
                movement_type: moveForm.movement_type,
                doc_no: moveForm.doc_no,
                counterparty: moveForm.counterparty,
                qty: moveForm.qty,
                unit_price: moveForm.unit_price,
                note: moveForm.note
            })
            if (res.success) {
                setMoveForm(p => ({ ...p, doc_no: '', counterparty: '', qty: 1, note: '' }))
                await loadData()
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSavingMove(false)
        }
    }

    const handleDeleteStockLog = async (logId: string) => {
        if (!confirm('ยืนยันลบรายการรับ-จ่ายวัสดุนี้ และคำนวณยอดคงเหลือใหม่?')) return
        const res = await deleteMaterialStockLog(logId)
        if (res.success) await loadData()
        else alert('ลบไม่สำเร็จ: ' + res.error)
    }

    const handleOpenNewAsset = (defaultClass: 'ASSET' | 'DURABLE' = 'ASSET') => {
        setAssetForm({
            id: '',
            catalog_id: '',
            asset_class: defaultClass,
            asset_type_code: defaultClass === 'ASSET' ? 'ครุภัณฑ์สำนักงาน' : 'วัสดุคงทนถาวร',
            asset_code: '',
            asset_name: '',
            brand_model: '',
            serial_no: '',
            unit: defaultClass === 'ASSET' ? 'เครื่อง' : 'ตัว',
            acquired_date: toTodayYMD(),
            unit_price: 0,
            useful_life_years: defaultClass === 'ASSET' ? 5 : 3,
            fund_type: 'เงินอุดหนุนรายหัว',
            vendor_name: '',
            doc_ref_no: '',
            location: '',
            custodian_emp_code: '',
            custodian_name: '',
            status: 'IN_USE',
            disposal_date: '',
            disposal_note: ''
        })
        setShowAssetModal(true)
    }

    const handleOpenEditAsset = (a: any) => {
        setAssetForm({
            id: a.id,
            catalog_id: a.catalog_id || '',
            asset_class: a.asset_class === 'DURABLE' ? 'DURABLE' : 'ASSET',
            asset_type_code: a.asset_type_code || '',
            asset_code: a.asset_code || '',
            asset_name: a.asset_name || '',
            brand_model: a.brand_model || '',
            serial_no: a.serial_no || '',
            unit: a.unit || 'เครื่อง',
            acquired_date: a.acquired_date || toTodayYMD(),
            unit_price: Number(a.unit_price || 0),
            useful_life_years: Number(a.useful_life_years || 5),
            fund_type: a.fund_type || '',
            vendor_name: a.vendor_name || '',
            doc_ref_no: a.doc_ref_no || '',
            location: a.location || '',
            custodian_emp_code: a.custodian_emp_code || '',
            custodian_name: a.custodian_name || '',
            status: a.status || 'IN_USE',
            disposal_date: a.disposal_date || '',
            disposal_note: a.disposal_note || ''
        })
        setShowAssetModal(true)
    }

    const handleSaveAsset = async () => {
        if (!school?.id) return
        setIsSavingAsset(true)
        try {
            const res = await saveFixedAsset({
                id: assetForm.id || undefined,
                schoolId: school.id,
                catalog_id: assetForm.catalog_id || null,
                asset_class: assetForm.asset_class,
                asset_type_code: assetForm.asset_type_code,
                asset_code: assetForm.asset_code || undefined,
                asset_name: assetForm.asset_name,
                brand_model: assetForm.brand_model,
                serial_no: assetForm.serial_no,
                unit: assetForm.unit,
                acquired_date: assetForm.acquired_date,
                unit_price: assetForm.unit_price,
                useful_life_years: assetForm.useful_life_years,
                fund_type: assetForm.fund_type,
                vendor_name: assetForm.vendor_name,
                doc_ref_no: assetForm.doc_ref_no,
                location: assetForm.location,
                custodian_emp_code: assetForm.custodian_emp_code || undefined,
                custodian_name: assetForm.custodian_name,
                status: assetForm.status,
                disposal_date: assetForm.disposal_date || null,
                disposal_note: assetForm.disposal_note || null
            })
            if (res.success) {
                setShowAssetModal(false)
                await loadData()
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSavingAsset(false)
        }
    }

    const handleDeleteAsset = async (a: any) => {
        if (!confirm(`ยืนยันลบรายการทรัพย์สิน "${a.asset_code} - ${a.asset_name}"?`)) return
        const res = await deleteFixedAsset(a.id)
        if (res.success) await loadData()
        else alert('ลบไม่สำเร็จ: ' + res.error)
    }

    const rawSchoolName = String(school?.name || 'โรงเรียน').trim()
    const schoolDisplayName = rawSchoolName.startsWith('โรงเรียน') ? rawSchoolName : `โรงเรียน${rawSchoolName}`
    const docFont = useThaiNumFont
        ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
        : "'TH SarabunPSK', 'TH Sarabun New', serif"

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบควบคุมพัสดุ (บัญชีวัสดุและทะเบียนทรัพย์สิน)...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= หน้าจอจัดการ (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[1460px] mx-auto space-y-4 print:hidden">
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Layers className="w-5 h-5" /> ระบบควบคุมพัสดุ — {schoolDisplayName}
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            แยกอิสระรายโรงเรียน • บัญชีวัสดุสิ้นเปลือง (รับ–จ่าย–คงเหลือ) และทะเบียนคุมทรัพย์สิน (ครุภัณฑ์ / วัสดุคงทนถาวร)
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                            type="button"
                            onClick={loadData}
                            className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> รีเฟรช
                        </button>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'}`}
                        >
                            {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                        </button>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow"
                        >
                            <Printer className="w-4 h-4" />
                            {activeTab === 'MATERIALS'
                                ? 'พิมพ์บัญชีวัสดุ (A4)'
                                : assetPrintMode === 'LABELS'
                                    ? 'พิมพ์ป้ายรหัสครุภัณฑ์ (A4)'
                                    : 'พิมพ์ทะเบียนคุมทรัพย์สิน (A4)'}
                        </button>
                    </div>
                </div>

                {error && (
                    <div className="bg-red-950/70 border border-red-500 rounded-xl px-4 py-3 text-xs text-red-200 font-bold">
                        เกิดข้อผิดพลาด: {error}
                    </div>
                )}

                {/* KPI CARDS */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4">
                        <div className="text-gray-300">รายการบัญชีวัสดุ (ใช้บ่อย)</div>
                        <div className="text-2xl font-mono font-bold text-[#98FB98] mt-1">{materialItems.length} รายการ</div>
                        <div className="text-[11px] text-amber-300 mt-1">
                            {lowStockCount > 0 ? `แจ้งเตือนใกล้หมด ${lowStockCount} รายการ` : 'สต็อกปกติทุกรายการ'}
                        </div>
                    </div>
                    <div className="bg-[#002B49] border border-sky-500/40 rounded-xl p-4">
                        <div className="text-gray-300">ครุภัณฑ์ (ASSET)</div>
                        <div className="text-2xl font-mono font-bold text-sky-300 mt-1">{activeAssetCount} ชิ้น</div>
                        <div className="text-[11px] text-gray-400 mt-1">ไม่รวมรายการจำหน่ายแล้ว</div>
                    </div>
                    <div className="bg-[#002B49] border border-amber-500/40 rounded-xl p-4">
                        <div className="text-gray-300">วัสดุคงทนถาวร (DURABLE)</div>
                        <div className="text-2xl font-mono font-bold text-amber-300 mt-1">{activeDurableCount} ชิ้น</div>
                        <div className="text-[11px] text-gray-400 mt-1">คุมผู้ครอบครองและสถานที่</div>
                    </div>
                    <div className="bg-[#002B49] border border-emerald-500/40 rounded-xl p-4">
                        <div className="text-gray-300">มูลค่าทรัพย์สินคงอยู่รวม</div>
                        <div className="text-2xl font-mono font-bold text-emerald-300 mt-1">{fmtAmt(totalAssetValue)} ฿</div>
                        <div className="text-[11px] text-gray-400 mt-1">อ้างอิงราคาตามเอกสารตรวจรับ</div>
                    </div>
                </div>

                {/* MAIN TABS */}
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => setActiveTab('MATERIALS')}
                        className={`px-4 py-2.5 rounded-xl font-bold text-xs border flex items-center gap-2 ${
                            activeTab === 'MATERIALS'
                                ? 'bg-[#008080] border-[#98FB98] text-white shadow'
                                : 'bg-[#002B49] border-gray-700 text-gray-300 hover:border-teal-500/50'
                        }`}
                    >
                        <Package className="w-4 h-4" /> 1. บัญชีวัสดุ (รับ–จ่าย–คงเหลือ)
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('ASSETS')}
                        className={`px-4 py-2.5 rounded-xl font-bold text-xs border flex items-center gap-2 ${
                            activeTab === 'ASSETS'
                                ? 'bg-sky-700 border-sky-300 text-white shadow'
                                : 'bg-[#002B49] border-gray-700 text-gray-300 hover:border-sky-500/50'
                        }`}
                    >
                        <Monitor className="w-4 h-4" /> 2. ทะเบียนคุมทรัพย์สิน (ครุภัณฑ์ / วัสดุคงทนถาวร)
                    </button>
                </div>

                {/* ========================================================= */}
                {/* === TAB 1: บัญชีวัสดุ (รับ-จ่าย-คงเหลือ) === */}
                {/* ========================================================= */}
                {activeTab === 'MATERIALS' && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                        {/* ซ้าย (4 คอลัมน์): รายการการ์ดวัสดุ */}
                        <div className="lg:col-span-4 bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex justify-between items-center gap-2">
                                <span className="font-bold text-sm text-[#98FB98]">การ์ดบัญชีวัสดุ ({filteredMaterials.length})</span>
                                <button
                                    type="button"
                                    onClick={handleOpenNewMatCard}
                                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold text-white flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มบัญชีวัสดุ
                                </button>
                            </div>

                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                                    <input
                                        type="text"
                                        value={matSearch}
                                        onChange={e => setMatSearch(e.target.value)}
                                        placeholder="ค้นหาชื่อหรือรหัสวัสดุ..."
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded-lg pl-8 pr-2.5 py-1.5 text-white"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setOnlyLowStock(p => !p)}
                                    className={`px-2.5 py-1.5 rounded-lg border font-bold flex items-center gap-1 ${
                                        onlyLowStock ? 'bg-amber-600 border-amber-300 text-white' : 'bg-[#0B1528] border-gray-600 text-amber-300'
                                    }`}
                                >
                                    <AlertTriangle className="w-3.5 h-3.5" /> ใกล้หมด
                                </button>
                            </div>

                            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
                                {filteredMaterials.length === 0 ? (
                                    <div className="text-center text-gray-400 py-10">
                                        ยังไม่มีรายการบัญชีวัสดุ — กด <strong>&quot;+ เพิ่มบัญชีวัสดุ&quot;</strong> หรือซิงก์จากการตรวจรับพัสดุ
                                    </div>
                                ) : (
                                    filteredMaterials.map(m => {
                                        const isLow = Number(m.current_balance || 0) <= Number(m.min_stock || 0)
                                        const isSelected = m.id === selectedMaterialId
                                        return (
                                            <div
                                                key={m.id}
                                                onClick={() => setSelectedMaterialId(m.id)}
                                                className={`p-3 rounded-lg border cursor-pointer transition ${
                                                    isSelected
                                                        ? 'bg-teal-950/80 border-[#98FB98]'
                                                        : 'bg-[#0B1528] border-gray-700 hover:border-teal-500/60'
                                                }`}
                                            >
                                                <div className="flex justify-between items-start gap-2">
                                                    <div className="min-w-0">
                                                        <div className="font-mono text-[11px] text-teal-300">{m.material_code} • {m.category_group}</div>
                                                        <div className="font-bold text-white truncate">{m.material_name}</div>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <div className={`font-mono font-bold text-sm ${isLow ? 'text-amber-300' : 'text-[#98FB98]'}`}>
                                                            {fmtQty(m.current_balance)} {m.unit}
                                                        </div>
                                                        {isLow && <div className="text-[10px] text-amber-400">ต่ำกว่าเกณฑ์ ({m.min_stock})</div>}
                                                    </div>
                                                </div>
                                            </div>
                                        )
                                    })
                                )}
                            </div>
                        </div>

                        {/* ขวา (8 คอลัมน์): รายละเอียด รับ-จ่าย-คงเหลือ ของวัสดุที่เลือก */}
                        <div className="lg:col-span-8 space-y-4">
                            {!selectedMaterial ? (
                                <div className="bg-[#002B49] border border-gray-700 rounded-xl p-10 text-center text-gray-400">
                                    เลือกรายการวัสดุทางซ้ายเพื่อดูบัญชีรับ–จ่าย–คงเหลือ หรือบันทึกเบิกจ่ายเพิ่มเติม
                                </div>
                            ) : (
                                <>
                                    <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                                        <div className="flex flex-wrap justify-between items-start gap-2">
                                            <div>
                                                <div className="text-[11px] text-teal-300 font-mono">
                                                    รหัส {selectedMaterial.material_code} • หมวด {selectedMaterial.category_group}
                                                </div>
                                                <div className="text-lg font-bold text-white">{selectedMaterial.material_name}</div>
                                                <div className="text-xs text-gray-300">
                                                    หน่วยนับ: <strong>{selectedMaterial.unit}</strong> • เกณฑ์แจ้งเตือนขั้นต่ำ: {selectedMaterial.min_stock} {selectedMaterial.unit}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="text-right">
                                                    <div className="text-[11px] text-gray-400">คงเหลือปัจจุบัน</div>
                                                    <div className="text-2xl font-mono font-bold text-[#98FB98]">
                                                        {fmtQty(selectedMaterial.current_balance)} {selectedMaterial.unit}
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditMatCard(selectedMaterial)}
                                                    className="p-2 bg-[#0B1528] hover:bg-teal-900 border border-gray-600 rounded-lg text-teal-300"
                                                    title="แก้ไขข้อมูลการ์ดวัสดุ"
                                                >
                                                    <Edit3 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* ฟอร์มบันทึกรับเข้า / เบิกจ่ายเพิ่มเติม */}
                                        <div className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2.5">
                                            <div className="font-bold text-teal-300">บันทึกรับเข้า / เบิกจ่ายวัสดุ</div>
                                            <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                                                <div>
                                                    <label className="text-[10px] text-gray-400 block mb-0.5">ประเภทรายการ</label>
                                                    <select
                                                        value={moveForm.movement_type}
                                                        onChange={e => setMoveForm(p => ({ ...p, movement_type: e.target.value as 'IN' | 'OUT' }))}
                                                        className={`w-full rounded px-2 py-1.5 font-bold border ${
                                                            moveForm.movement_type === 'IN'
                                                                ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                                                                : 'bg-amber-950 border-amber-500 text-amber-300'
                                                        }`}
                                                    >
                                                        <option value="OUT">จ่ายออก (เบิกใช้)</option>
                                                        <option value="IN">รับเข้า (ยกมา/ซื้อเพิ่ม)</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="text-[10px] text-gray-400 block mb-0.5">วันที่</label>
                                                    <input type="date" value={moveForm.movement_date} onChange={e => setMoveForm(p => ({ ...p, movement_date: e.target.value }))} className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] text-gray-400 block mb-0.5">เลขที่เอกสาร (ร / บ)</label>
                                                    <input type="text" value={moveForm.doc_no} onChange={e => setMoveForm(p => ({ ...p, doc_no: e.target.value }))} placeholder="เช่น บ 005/2570" className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                                </div>
                                                <div className="md:col-span-2">
                                                    <label className="text-[10px] text-gray-400 block mb-0.5">
                                                        {moveForm.movement_type === 'IN' ? 'รับจาก / แหล่งที่มา' : 'ผู้ขอเบิก / กลุ่มสาระ'}
                                                    </label>
                                                    <input
                                                        type="text"
                                                        list="inv-emp-datalist"
                                                        value={moveForm.counterparty}
                                                        onChange={e => setMoveForm(p => ({ ...p, counterparty: e.target.value }))}
                                                        placeholder={moveForm.movement_type === 'IN' ? 'เช่น ยอดยกมา / ร้านค้า' : 'ระบุชื่อผู้เบิกหรือหน่วยงาน'}
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="text-[10px] text-[#98FB98] font-bold block mb-0.5">จำนวน ({selectedMaterial.unit})</label>
                                                    <input type="number" step="0.5" min={0.5} value={moveForm.qty} onChange={e => setMoveForm(p => ({ ...p, qty: Number(e.target.value) || 0 }))} className="w-full bg-[#002B49] border border-teal-500/60 rounded px-2 py-1.5 text-right font-mono text-[#98FB98] font-bold" />
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <input type="number" step="0.01" min={0} value={moveForm.unit_price} onChange={e => setMoveForm(p => ({ ...p, unit_price: Number(e.target.value) || 0 }))} placeholder="ราคา/หน่วย (ถ้ามี)" className="w-36 bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-right font-mono text-gray-200" />
                                                <input type="text" value={moveForm.note} onChange={e => setMoveForm(p => ({ ...p, note: e.target.value }))} placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)" className="flex-1 bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                                <button
                                                    type="button"
                                                    disabled={isSavingMove}
                                                    onClick={handleAddStockMovement}
                                                    className={`px-4 py-1.5 rounded-lg font-bold flex items-center gap-1.5 text-white ${
                                                        moveForm.movement_type === 'IN' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-amber-600 hover:bg-amber-500'
                                                    }`}
                                                >
                                                    {moveForm.movement_type === 'IN' ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                                                    บันทึก{moveForm.movement_type === 'IN' ? 'รับเข้า' : 'จ่ายออก'}
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* ตารางเคลื่อนไหวบัญชีวัสดุ */}
                                    <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 overflow-x-auto">
                                        <div className="font-bold text-sm text-teal-300 mb-3">ทะเบียนคุมรับ–จ่าย–คงเหลือ ({selectedMaterialLogsAsc.length} รายการ)</div>
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-gray-600 text-gray-300">
                                                    <th className="py-2 px-2">วันที่</th>
                                                    <th className="py-2 px-2">เลขที่เอกสาร</th>
                                                    <th className="py-2 px-2">รับจาก / จ่ายให้</th>
                                                    <th className="py-2 px-2 text-right">ราคา/หน่วย</th>
                                                    <th className="py-2 px-2 text-right text-emerald-300">รับ</th>
                                                    <th className="py-2 px-2 text-right text-amber-300">จ่าย</th>
                                                    <th className="py-2 px-2 text-right text-[#98FB98]">คงเหลือ</th>
                                                    <th className="py-2 px-2 text-center">ลบ</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-800">
                                                {selectedMaterialLogsAsc.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={8} className="py-8 text-center text-gray-400">
                                                            ยังไม่มีประวัติรับ–จ่ายสำหรับรายการนี้
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    selectedMaterialLogsAsc.map(log => (
                                                        <tr key={log.id} className="hover:bg-[#0B1528]/60">
                                                            <td className="py-2 px-2 whitespace-nowrap">{toThaiShortDate(log.movement_date)}</td>
                                                            <td className="py-2 px-2 font-mono text-teal-300 whitespace-nowrap">{log.doc_no || '-'}</td>
                                                            <td className="py-2 px-2">
                                                                <div>{log.counterparty || '-'}</div>
                                                                {log.note && <div className="text-[10px] text-gray-400">{log.note}</div>}
                                                            </td>
                                                            <td className="py-2 px-2 text-right font-mono">{Number(log.unit_price) > 0 ? fmtAmt(log.unit_price) : '-'}</td>
                                                            <td className="py-2 px-2 text-right font-mono text-emerald-300 font-bold">{Number(log.qty_in) > 0 ? fmtQty(log.qty_in) : '-'}</td>
                                                            <td className="py-2 px-2 text-right font-mono text-amber-300 font-bold">{Number(log.qty_out) > 0 ? fmtQty(log.qty_out) : '-'}</td>
                                                            <td className="py-2 px-2 text-right font-mono text-[#98FB98] font-bold">{fmtQty(log.balance_qty)}</td>
                                                            <td className="py-2 px-2 text-center">
                                                                <button type="button" onClick={() => handleDeleteStockLog(log.id)} className="text-red-400 hover:text-red-300 p-1">
                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* ========================================================= */}
                {/* === TAB 2: ทะเบียนคุมทรัพย์สิน (ครุภัณฑ์ / วัสดุคงทนถาวร) === */}
                {/* ========================================================= */}
                {activeTab === 'ASSETS' && (
                    <div className="space-y-4 text-xs">
                        {/* แถบเครื่องมือกรองและเพิ่มรายการ */}
                        <div className="bg-[#002B49] border border-sky-500/40 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                                    <input
                                        type="text"
                                        value={assetSearch}
                                        onChange={e => setAssetSearch(e.target.value)}
                                        placeholder="ค้นหารหัส, ชื่อ, S/N, ห้อง, ผู้รับผิดชอบ..."
                                        className="bg-[#0B1528] border border-gray-600 rounded-lg pl-8 pr-3 py-1.5 text-white w-64"
                                    />
                                </div>
                                <select
                                    value={assetClassFilter}
                                    onChange={e => setAssetClassFilter(e.target.value as any)}
                                    className="bg-[#0B1528] border border-sky-500/50 rounded-lg px-2.5 py-1.5 text-sky-200 font-bold"
                                >
                                    <option value="ALL">ทุกประเภท ({fixedAssets.length})</option>
                                    <option value="ASSET">เฉพาะครุภัณฑ์ (ASSET)</option>
                                    <option value="DURABLE">เฉพาะวัสดุคงทนถาวร (DURABLE)</option>
                                </select>
                                <select
                                    value={assetStatusFilter}
                                    onChange={e => setAssetStatusFilter(e.target.value)}
                                    className="bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                >
                                    <option value="ALL">ทุกสถานะ</option>
                                    <option value="IN_USE">ใช้งานอยู่</option>
                                    <option value="DAMAGED">ชำรุด</option>
                                    <option value="PENDING_DISPOSAL">รอจำหน่าย</option>
                                    <option value="DISPOSED">จำหน่ายแล้ว</option>
                                </select>
                                <div className="flex rounded-lg overflow-hidden border border-gray-600">
                                    <button
                                        type="button"
                                        onClick={() => setAssetPrintMode('REGISTRY')}
                                        className={`px-2.5 py-1.5 font-bold ${assetPrintMode === 'REGISTRY' ? 'bg-sky-700 text-white' : 'bg-[#0B1528] text-gray-400'}`}
                                    >
                                        แบบพิมพ์ทะเบียนคุม
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setAssetPrintMode('LABELS')}
                                        className={`px-2.5 py-1.5 font-bold flex items-center gap-1 ${assetPrintMode === 'LABELS' ? 'bg-amber-600 text-white' : 'bg-[#0B1528] text-gray-400'}`}
                                    >
                                        <Tag className="w-3 h-3" /> ป้ายรหัสติดพัสดุ
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    onClick={() => handleOpenNewAsset('ASSET')}
                                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 rounded-lg font-bold text-white flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มครุภัณฑ์
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleOpenNewAsset('DURABLE')}
                                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold text-white flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มวัสดุคงทนถาวร
                                </button>
                            </div>
                        </div>

                        {/* ตารางทะเบียนคุมทรัพย์สิน */}
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-gray-600 text-gray-300">
                                        <th className="py-2 px-2">รหัสคุม</th>
                                        <th className="py-2 px-2">ประเภท</th>
                                        <th className="py-2 px-2">รายการ / ยี่ห้อ-รุ่น / S/N</th>
                                        <th className="py-2 px-2">ได้มา / อ้างอิง</th>
                                        <th className="py-2 px-2 text-right">ราคา (บาท)</th>
                                        <th className="py-2 px-2">สถานที่ / ผู้รับผิดชอบ</th>
                                        <th className="py-2 px-2 text-center">สถานะ</th>
                                        <th className="py-2 px-2 text-center">จัดการ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-800">
                                    {filteredAssets.length === 0 ? (
                                        <tr>
                                            <td colSpan={8} className="py-10 text-center text-gray-400">
                                                ไม่พบข้อมูลครุภัณฑ์หรือวัสดุคงทนถาวร — กดเพิ่มรายการใหม่ หรือซิงก์จากการตรวจรับพัสดุ
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredAssets.map(a => {
                                            const st = ASSET_STATUS_MAP[a.status] || ASSET_STATUS_MAP.IN_USE
                                            return (
                                                <tr key={a.id} className="hover:bg-[#0B1528]/60">
                                                    <td className="py-2.5 px-2 font-mono font-bold text-sky-300 whitespace-nowrap">{a.asset_code}</td>
                                                    <td className="py-2.5 px-2 whitespace-nowrap">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                                            a.asset_class === 'DURABLE'
                                                                ? 'bg-amber-900/60 text-amber-200 border-amber-500/40'
                                                                : 'bg-sky-900/60 text-sky-200 border-sky-500/40'
                                                        }`}>
                                                            {a.asset_class === 'DURABLE' ? 'วัสดุคงทน' : 'ครุภัณฑ์'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 px-2">
                                                        <div className="font-bold text-white">{a.asset_name}</div>
                                                        <div className="text-[11px] text-gray-400">
                                                            {[a.brand_model, a.serial_no ? `S/N: ${a.serial_no}` : ''].filter(Boolean).join(' • ') || '-'}
                                                        </div>
                                                    </td>
                                                    <td className="py-2.5 px-2 whitespace-nowrap">
                                                        <div>{toThaiShortDate(a.acquired_date)}</div>
                                                        <div className="text-[10px] text-teal-300">{a.doc_ref_no || '-'}</div>
                                                    </td>
                                                    <td className="py-2.5 px-2 text-right font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                        {fmtAmt(a.unit_price)}
                                                    </td>
                                                    <td className="py-2.5 px-2">
                                                        <div>{a.location || '-'}</div>
                                                        <div className="text-[11px] text-gray-400">{a.custodian_name || '-'}</div>
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center whitespace-nowrap">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${st.badge}`}>
                                                            {st.label}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center whitespace-nowrap">
                                                        <div className="flex justify-center gap-1">
                                                            <button type="button" onClick={() => handleOpenEditAsset(a)} className="p-1.5 bg-teal-900/70 hover:bg-teal-800 rounded text-teal-200" title="แก้ไขรายละเอียด">
                                                                <Edit3 className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button type="button" onClick={() => handleDeleteAsset(a)} className="p-1.5 bg-red-900/50 hover:bg-red-800 rounded text-red-300" title="ลบรายการ">
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                <datalist id="inv-emp-datalist">
                    {employees.map((e: any) => {
                        const fullName = `${e.prefix || ''}${e.first_name || ''} ${e.last_name || ''}`.trim()
                        return <option key={e.emp_code} value={fullName} />
                    })}
                </datalist>

                <datalist id="inv-catalog-datalist">
                    {catalogItems.map((c: any) => (
                        <option key={c.id} value={c.item_name}>{c.unit_name ? `${c.item_name} (${c.unit_name})` : c.item_name}</option>
                    ))}
                </datalist>
            </div>

            {/* ================= MODAL: เพิ่ม/แก้ไข การ์ดบัญชีวัสดุ ================= */}
            {showMatCardModal && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 print:hidden">
                    <div className="bg-[#002B49] border border-teal-400 rounded-xl w-full max-w-lg p-5 space-y-4 text-xs">
                        <div className="flex justify-between items-center">
                            <h3 className="text-base font-bold text-[#98FB98]">
                                {matForm.id ? 'แก้ไขการ์ดบัญชีวัสดุ' : 'เพิ่มการ์ดบัญชีวัสดุใหม่ (วัสดุใช้บ่อย)'}
                            </h3>
                            <button type="button" onClick={() => setShowMatCardModal(false)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">รหัสวัสดุ (เว้นว่างให้รันอัตโนมัติ)</label>
                                <input type="text" value={matForm.material_code} onChange={e => setMatForm(p => ({ ...p, material_code: e.target.value }))} placeholder="เช่น ว-0001" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white font-mono" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">หมวดหมู่</label>
                                <select value={matForm.category_group} onChange={e => setMatForm(p => ({ ...p, category_group: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                    {MATERIAL_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            </div>
                            <div className="col-span-2">
                                <label className="text-amber-300 font-bold block mb-1">ชื่อวัสดุ (เลือกจากแค็ตตาล็อกกลางหรือพิมพ์ใหม่) *</label>
                                <input
                                    type="text"
                                    list="inv-catalog-datalist"
                                    value={matForm.material_name}
                                    onChange={e => {
                                        const val = e.target.value
                                        const match = catalogItems.find((c: any) => c.item_name === val)
                                        setMatForm(p => ({
                                            ...p,
                                            material_name: val,
                                            catalog_id: match?.id || '',
                                            unit: match?.unit_name || p.unit
                                        }))
                                    }}
                                    placeholder="เช่น กระดาษถ่ายเอกสาร A4 80 แกรม"
                                    className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">หน่วยนับ *</label>
                                <input type="text" value={matForm.unit} onChange={e => setMatForm(p => ({ ...p, unit: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">แจ้งเตือนสต็อกต่ำกว่า (หน่วย)</label>
                                <input type="number" min={0} value={matForm.min_stock} onChange={e => setMatForm(p => ({ ...p, min_stock: Number(e.target.value) || 0 }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white text-right" />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2 border-t border-gray-700">
                            <button type="button" onClick={() => setShowMatCardModal(false)} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold">ยกเลิก</button>
                            <button type="button" disabled={isSavingMat} onClick={handleSaveMatCard} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5">
                                <Save className="w-4 h-4" /> บันทึกการ์ดวัสดุ
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================= MODAL: เพิ่ม/แก้ไข ครุภัณฑ์ & วัสดุคงทนถาวร ================= */}
            {showAssetModal && (
                <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto print:hidden">
                    <div className="bg-[#002B49] border border-sky-400 rounded-xl w-full max-w-2xl p-5 space-y-4 text-xs my-8">
                        <div className="flex justify-between items-center">
                            <h3 className="text-base font-bold text-sky-300">
                                {assetForm.id ? 'แก้ไขข้อมูลทะเบียนคุมทรัพย์สิน' : 'ลงทะเบียนครุภัณฑ์ / วัสดุคงทนถาวร'}
                            </h3>
                            <button type="button" onClick={() => setShowAssetModal(false)} className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                                <label className="text-amber-300 font-bold block mb-1">ประเภททรัพย์สิน</label>
                                <select value={assetForm.asset_class} onChange={e => setAssetForm(p => ({ ...p, asset_class: e.target.value as 'ASSET' | 'DURABLE' }))} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2 py-1.5 text-amber-200 font-bold">
                                    <option value="ASSET">ครุภัณฑ์ (ASSET)</option>
                                    <option value="DURABLE">วัสดุคงทนถาวร (DURABLE)</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">รหัสครุภัณฑ์/รหัสคุม (เว้นว่าง=ออโต้)</label>
                                <input type="text" value={assetForm.asset_code} onChange={e => setAssetForm(p => ({ ...p, asset_code: e.target.value }))} placeholder="เช่น ค-2570-0001" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">หมวดย่อย</label>
                                <input type="text" value={assetForm.asset_type_code} onChange={e => setAssetForm(p => ({ ...p, asset_type_code: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-amber-300 font-bold block mb-1">ชื่อครุภัณฑ์ / วัสดุคงทนถาวร *</label>
                                <input
                                    type="text"
                                    list="inv-catalog-datalist"
                                    value={assetForm.asset_name}
                                    onChange={e => {
                                        const val = e.target.value
                                        const match = catalogItems.find((c: any) => c.item_name === val)
                                        setAssetForm(p => ({
                                            ...p,
                                            asset_name: val,
                                            catalog_id: match?.id || '',
                                            unit: match?.unit_name || p.unit,
                                            brand_model: match?.brand || p.brand_model,
                                            unit_price: match?.default_price ? Number(match.default_price) : p.unit_price
                                        }))
                                    }}
                                    className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">หน่วยนับ</label>
                                <input type="text" value={assetForm.unit} onChange={e => setAssetForm(p => ({ ...p, unit: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ยี่ห้อ / รุ่น</label>
                                <input type="text" value={assetForm.brand_model} onChange={e => setAssetForm(p => ({ ...p, brand_model: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">หมายเลขเครื่อง (S/N)</label>
                                <input type="text" value={assetForm.serial_no} onChange={e => setAssetForm(p => ({ ...p, serial_no: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่ตรวจรับได้มา</label>
                                <input type="date" value={assetForm.acquired_date} onChange={e => setAssetForm(p => ({ ...p, acquired_date: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>

                            <div>
                                <label className="text-[#98FB98] font-bold block mb-1">ราคาต่อหน่วย (บาท)</label>
                                <input type="number" step="0.01" min={0} value={assetForm.unit_price} onChange={e => setAssetForm(p => ({ ...p, unit_price: Number(e.target.value) || 0 }))} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2 py-1.5 text-right font-mono text-[#98FB98] font-bold" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">อายุใช้งาน (ปี)</label>
                                <input type="number" min={1} value={assetForm.useful_life_years} onChange={e => setAssetForm(p => ({ ...p, useful_life_years: Number(e.target.value) || 5 }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-center text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">แหล่งเงิน</label>
                                <input type="text" value={assetForm.fund_type} onChange={e => setAssetForm(p => ({ ...p, fund_type: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ผู้ขาย / ร้านค้า</label>
                                <input type="text" value={assetForm.vendor_name} onChange={e => setAssetForm(p => ({ ...p, vendor_name: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">เลขที่ใบตรวจรับ / PO</label>
                                <input type="text" value={assetForm.doc_ref_no} onChange={e => setAssetForm(p => ({ ...p, doc_ref_no: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ห้อง / อาคารที่ตั้ง</label>
                                <input type="text" value={assetForm.location} onChange={e => setAssetForm(p => ({ ...p, location: e.target.value }))} placeholder="เช่น ห้องคอมพิวเตอร์ 1" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ผู้รับผิดชอบดูแล</label>
                                <select
                                    value={assetForm.custodian_emp_code}
                                    onChange={e => {
                                        const code = e.target.value
                                        const emp = employees.find((x: any) => x.emp_code === code)
                                        const fullName = emp ? `${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim() : ''
                                        setAssetForm(p => ({ ...p, custodian_emp_code: code, custodian_name: fullName || p.custodian_name }))
                                    }}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                                >
                                    <option value="">-- เลือกบุคลากร --</option>
                                    {employees.map((e: any) => (
                                        <option key={e.emp_code} value={e.emp_code}>{e.prefix}{e.first_name} {e.last_name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ชื่อผู้รับผิดชอบ (แก้ไขได้)</label>
                                <input type="text" value={assetForm.custodian_name} onChange={e => setAssetForm(p => ({ ...p, custodian_name: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">สถานะปัจจุบัน</label>
                                <select value={assetForm.status} onChange={e => setAssetForm(p => ({ ...p, status: e.target.value as any }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-bold">
                                    <option value="IN_USE">ใช้งานอยู่</option>
                                    <option value="DAMAGED">ชำรุด</option>
                                    <option value="PENDING_DISPOSAL">รอจำหน่าย</option>
                                    <option value="DISPOSED">จำหน่ายแล้ว</option>
                                </select>
                            </div>

                            {assetForm.status !== 'IN_USE' && (
                                <>
                                    <div>
                                        <label className="text-red-300 block mb-1">วันที่ชำรุด / จำหน่าย</label>
                                        <input type="date" value={assetForm.disposal_date} onChange={e => setAssetForm(p => ({ ...p, disposal_date: e.target.value }))} className="w-full bg-[#0B1528] border border-red-500/40 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="text-red-300 block mb-1">หมายเหตุการชำรุด / จำหน่าย</label>
                                        <input type="text" value={assetForm.disposal_note} onChange={e => setAssetForm(p => ({ ...p, disposal_note: e.target.value }))} className="w-full bg-[#0B1528] border border-red-500/40 rounded px-2 py-1.5 text-white" />
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-gray-700">
                            <button type="button" onClick={() => setShowAssetModal(false)} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold">ยกเลิก</button>
                            <button type="button" disabled={isSavingAsset} onClick={handleSaveAsset} className="px-4 py-2 bg-sky-600 hover:bg-sky-500 rounded-lg font-bold flex items-center gap-1.5">
                                <Save className="w-4 h-4" /> บันทึกข้อมูลทรัพย์สิน
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ส่วนพิมพ์ A4: แบบบัญชีวัสดุ (เมื่ออยู่ Tab 1) === */}
            {/* ===================================================================== */}
            {activeTab === 'MATERIALS' && selectedMaterial && (
                <div
                    className="hidden print:block bg-white text-black w-full max-w-[210mm] mx-auto"
                    style={{ fontFamily: docFont, padding: '18mm 16mm', fontSize: '14pt', lineHeight: 1.2 }}
                >
                    <div className="text-center font-bold text-[18pt] mb-1">บัญชีวัสดุ</div>
                    <div className="text-center mb-3">{schoolDisplayName}</div>

                    <div className="grid grid-cols-2 gap-x-6 gap-y-1 mb-3 text-[14pt]">
                        <div>ประเภท: <span className="font-bold">{selectedMaterial.category_group}</span></div>
                        <div>รหัสวัสดุ: <span className="font-bold">{selectedMaterial.material_code}</span></div>
                        <div>ชื่อหรือชนิดวัสดุ: <span className="font-bold">{selectedMaterial.material_name}</span></div>
                        <div>หน่วยนับ: <span className="font-bold">{selectedMaterial.unit}</span></div>
                    </div>

                    <table className="w-full border-collapse border border-black text-[13pt]">
                        <thead>
                            <tr className="bg-gray-100 text-center font-bold">
                                <th className="border border-black py-1 px-1 w-[75px]">วัน/เดือน/ปี</th>
                                <th className="border border-black py-1 px-1.5">รับจาก / จ่ายให้</th>
                                <th className="border border-black py-1 px-1.5 w-[90px]">เลขที่เอกสาร</th>
                                <th className="border border-black py-1 px-1.5 w-[75px]">ราคา/หน่วย</th>
                                <th className="border border-black py-1 px-1 w-[55px]">รับ</th>
                                <th className="border border-black py-1 px-1 w-[55px]">จ่าย</th>
                                <th className="border border-black py-1 px-1 w-[60px]">คงเหลือ</th>
                                <th className="border border-black py-1 px-1.5 w-[95px]">หมายเหตุ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {selectedMaterialLogsAsc.map(log => (
                                <tr key={log.id}>
                                    <td className="border border-black py-1 px-1 text-center whitespace-nowrap">{toThaiShortDate(log.movement_date)}</td>
                                    <td className="border border-black py-1 px-1.5">{log.counterparty || '-'}</td>
                                    <td className="border border-black py-1 px-1.5 text-center">{log.doc_no || '-'}</td>
                                    <td className="border border-black py-1 px-1.5 text-right">{Number(log.unit_price) > 0 ? fmtAmt(log.unit_price) : '-'}</td>
                                    <td className="border border-black py-1 px-1 text-center">{Number(log.qty_in) > 0 ? fmtQty(log.qty_in) : '-'}</td>
                                    <td className="border border-black py-1 px-1 text-center">{Number(log.qty_out) > 0 ? fmtQty(log.qty_out) : '-'}</td>
                                    <td className="border border-black py-1 px-1 text-center font-bold">{fmtQty(log.balance_qty)}</td>
                                    <td className="border border-black py-1 px-1.5">{log.note || ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ส่วนพิมพ์ A4: ทะเบียนคุมทรัพย์สิน หรือ ป้ายรหัสครุภัณฑ์ (Tab 2) === */}
            {/* ===================================================================== */}
            {activeTab === 'ASSETS' && (
                <div
                    className="hidden print:block bg-white text-black w-full max-w-[210mm] mx-auto"
                    style={{ fontFamily: docFont, padding: '16mm 14mm', fontSize: '13.5pt', lineHeight: 1.2 }}
                >
                    {assetPrintMode === 'REGISTRY' ? (
                        <>
                            <div className="text-center font-bold text-[18pt] mb-1">
                                {assetClassFilter === 'DURABLE' ? 'ทะเบียนคุมวัสดุคงทนถาวร' : 'ทะเบียนคุมทรัพย์สิน (ครุภัณฑ์ / วัสดุคงทนถาวร)'}
                            </div>
                            <div className="text-center mb-3">{schoolDisplayName} (จำนวน {filteredAssets.length} รายการ)</div>

                            <table className="w-full border-collapse border border-black text-[12pt]">
                                <thead>
                                    <tr className="bg-gray-100 text-center font-bold">
                                        <th className="border border-black py-1 px-1 w-[32px]">ที่</th>
                                        <th className="border border-black py-1 px-1 w-[95px]">รหัสคุม</th>
                                        <th className="border border-black py-1 px-1.5">รายการ / ยี่ห้อ / S/N</th>
                                        <th className="border border-black py-1 px-1 w-[72px]">วันได้มา</th>
                                        <th className="border border-black py-1 px-1 w-[75px]">ราคา (บาท)</th>
                                        <th className="border border-black py-1 px-1.5 w-[110px]">สถานที่ / ผู้รับผิดชอบ</th>
                                        <th className="border border-black py-1 px-1 w-[65px]">สถานะ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredAssets.map((a, idx) => (
                                        <tr key={a.id}>
                                            <td className="border border-black py-1 px-1 text-center">{idx + 1}</td>
                                            <td className="border border-black py-1 px-1 text-center font-bold whitespace-nowrap">{a.asset_code}</td>
                                            <td className="border border-black py-1 px-1.5">
                                                <div>{a.asset_name}</div>
                                                {(a.brand_model || a.serial_no) && (
                                                    <div className="text-[11pt]">
                                                        {[a.brand_model, a.serial_no ? `S/N: ${a.serial_no}` : ''].filter(Boolean).join(' • ')}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="border border-black py-1 px-1 text-center whitespace-nowrap">{toThaiShortDate(a.acquired_date)}</td>
                                            <td className="border border-black py-1 px-1 text-right whitespace-nowrap">{fmtAmt(a.unit_price)}</td>
                                            <td className="border border-black py-1 px-1.5">
                                                <div>{a.location || '-'}</div>
                                                <div className="text-[11pt]">{a.custodian_name || ''}</div>
                                            </td>
                                            <td className="border border-black py-1 px-1 text-center">{(ASSET_STATUS_MAP[a.status] || ASSET_STATUS_MAP.IN_USE).label}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </>
                    ) : (
                        <>
                            <div className="text-center font-bold text-[16pt] mb-3">ป้ายรหัสครุภัณฑ์ / วัสดุคงทนถาวร — {schoolDisplayName}</div>
                            <div className="grid grid-cols-2 gap-3">
                                {filteredAssets.map(a => (
                                    <div key={a.id} className="border-2 border-black p-2.5 break-inside-avoid">
                                        <div className="font-bold text-[13pt] border-b border-black pb-0.5 mb-1 flex justify-between">
                                            <span>{schoolDisplayName}</span>
                                            <span>{a.asset_class === 'DURABLE' ? 'วัสดุคงทน' : 'ครุภัณฑ์'}</span>
                                        </div>
                                        <div className="font-bold text-[15pt]">รหัส: {a.asset_code}</div>
                                        <div>รายการ: {a.asset_name}</div>
                                        <div>ได้มา: {toThaiShortDate(a.acquired_date)} • {fmtAmt(a.unit_price)} บ.</div>
                                        <div>ที่ตั้ง: {a.location || '-'} ({a.custodian_name || '-'})</div>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            )}

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}