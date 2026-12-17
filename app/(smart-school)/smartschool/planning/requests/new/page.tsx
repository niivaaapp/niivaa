'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
    ArrowLeft, Search, Plus, Trash2, CheckCircle2, Building, MapPin,
    FileText, GitMerge, X, ShoppingCart, ListChecks, PackageOpen,
    Mic, Eye, EyeOff, Filter, ArrowUpDown, Sparkles, RefreshCcw, Users,
    Tag, Zap, Wallet, UserCheck, AlertTriangle, Landmark
} from 'lucide-react'
import Link from 'next/link'
import { getRequestMasterData, saveActivityRequest } from './actions'
import ProcurementGuideDrawer from '@/components/smartschool/ProcurementGuideDrawer'

// Type สำหรับพัสดุ
interface MaterialItem {
    id: string
    item_code: string
    item_name: string
    brand: string
    qty: number | ''
    unit: string
    unit_price: number | ''
    total: number
}

// Type สำหรับค่าใช้จ่ายอื่น
interface GeneralExpenseItem {
    id: string
    expense_category: string
    item_name: string
    qty_a: number | ''
    unit_a: string
    qty_b: number | ''
    unit_b: string
    unit_price: number | ''
    total: number
}

// Type สำหรับกลุ่มเป้าหมายอื่น ๆ / บุคคลภายนอก
interface ExternalTargetRow {
    id: string
    label: string
    count: string
}

type ProcurementMethodType = 'NONE' | 'NORMAL' | 'WOR119' | 'WOR804'
type PaymentMethodType = 'DIRECT' | 'BORROW' | 'ADVANCE'

const FINANCE_TAG_OPTIONS: { code: string; label: string; desc: string }[] = [
    {
        code: 'FIN_TRAVEL',
        label: 'เดินทางไปราชการ (เบี้ยเลี้ยง/ที่พัก/พาหนะ)',
        desc: 'เบิกจ่ายตามระเบียบค่าใช้จ่ายในการเดินทางไปราชการ'
    },
    {
        code: 'FIN_TRAINING',
        label: 'ฝึกอบรม / จัดประชุม (อาหาร/วิทยากร)',
        desc: 'เบิกจ่ายตามระเบียบค่าใช้จ่ายในการฝึกอบรมและจัดงาน (ว 395)'
    },
    {
        code: 'FIN_HONORARIUM',
        label: 'ค่าตอบแทน / สมนาคุณกรรมการ',
        desc: 'เบิกจ่ายตามระเบียบการเงิน (ใบสำคัญรับเงิน)'
    },
    {
        code: 'FIN_ADVANCE_BORROW',
        label: 'ขอทำสัญญายืมเงินทดรองราชการ',
        desc: 'ส่งต่อฝ่ายการเงินออกสัญญายืมเงินก่อนดำเนินกิจกรรม'
    }
]

const EXPENSE_TEMPLATES: {
    cat: string
    name: string
    unit_a: string
    unit_b: string
    price: number | ''
}[] = [
        { cat: 'FOOD', name: 'ค่าอาหารว่างและเครื่องดื่ม', unit_a: 'คน', unit_b: 'มื้อ', price: 35 },
        { cat: 'FOOD', name: 'ค่าอาหาร', unit_a: 'คน', unit_b: 'มื้อ', price: 80 },
        { cat: 'ALLOWANCE', name: 'ค่าเบี้ยเลี้ยงสำหรับครู บุคลากร', unit_a: 'คน', unit_b: 'วัน', price: 240 },
        { cat: 'ACCOMMODATION', name: 'ค่าเช่าที่พักลักษณะจ่ายจริง', unit_a: 'คน', unit_b: 'คืน', price: '' },
        { cat: 'ACCOMMODATION', name: 'ค่าเช่าที่พักลักษณะเหมาจ่าย', unit_a: 'คน', unit_b: 'คืน', price: '' },
        { cat: 'TRANSPORT', name: 'เงินชดเชยการใช้พาหนะรถยนต์ส่วนตัวในการเดินทางไปราชการ', unit_a: 'กม.', unit_b: 'เที่ยว', price: 4 },
        { cat: 'TRANSPORT', name: 'เงินชดเชยการใช้พาหนะรถจักรยานยนต์ส่วนตัวในการเดินทางไปราชการ', unit_a: 'กม.', unit_b: 'เที่ยว', price: 2 },
        { cat: 'TRANSPORT', name: 'ค่าโดยสารรถประจำทาง', unit_a: 'คน', unit_b: 'เที่ยว', price: '' },
        { cat: 'TRANSPORT', name: 'ค่ารถรับจ้าง', unit_a: 'คน', unit_b: 'เที่ยว', price: '' },
        { cat: 'FEE', name: 'ค่าตอบแทนวิทยากร', unit_a: 'คน', unit_b: 'ชม.', price: 600 },
        { cat: 'FEE', name: 'ค่าสมนาคุณกรรมการ', unit_a: 'คน', unit_b: '', price: '' },
        { cat: 'CONTRACT', name: 'ค่าจ้างเหมาบริการ', unit_a: 'งาน', unit_b: '', price: '' }
    ]

const EXTERNAL_TARGET_PRESETS = [
    'ผู้ปกครองนักเรียน',
    'บุคลากรจากต่างหน่วยงาน',
    'คณะกรรมการสถานศึกษา',
    'วิทยากรภายนอก',
    'ผู้นำชุมชน / ท้องถิ่น',
    'ตัวแทนศิษย์เก่า / ผู้ทรงคุณวุฒิ'
]

const DictationInput = ({
    value,
    onChange,
    placeholder,
    isMaterial,
    expId,
    baseMaterials = [],
    onMaterialChange
}: {
    value: string
    onChange: (val: string) => void
    placeholder: string
    isMaterial?: boolean
    expId?: string
    baseMaterials?: any[]
    onMaterialChange?: (id: string, field: keyof MaterialItem, val: string | number) => void
}) => {
    const [isListening, setIsListening] = useState(false)
    const [showSuggestions, setShowSuggestions] = useState(false)
    const wrapperRef = useRef<HTMLDivElement>(null)

    const startListening = () => {
        if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
            alert('เบราว์เซอร์ของคุณไม่รองรับการพิมพ์ด้วยเสียง')
            return
        }
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        const recognition = new SpeechRecognition()
        recognition.lang = 'th-TH'
        recognition.onstart = () => setIsListening(true)
        recognition.onresult = (event: any) =>
            onChange(value ? `${value} ${event.results[0][0].transcript}` : event.results[0][0].transcript)
        recognition.onerror = () => setIsListening(false)
        recognition.onend = () => setIsListening(false)
        recognition.start()
    }

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
                setShowSuggestions(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    const filtered = isMaterial
        ? baseMaterials.filter((m: any) => (m.item_name || '').toLowerCase().includes((value || '').toLowerCase()))
        : []

    return (
        <div className="relative w-full flex items-center group" ref={wrapperRef}>
            <input
                type="text"
                value={value}
                onChange={e => {
                    onChange(e.target.value)
                    if (isMaterial) setShowSuggestions(true)
                }}
                onFocus={() => {
                    if (isMaterial) setShowSuggestions(true)
                }}
                placeholder={placeholder}
                className={`w-full font-bold px-3 py-1.5 rounded-l outline-none transition-colors border ${isMaterial
                        ? 'bg-[#001f3f] text-[#98FB98] border-[#008080] focus:border-[#98FB98]'
                        : 'bg-[#E8F8F5] text-[#002B49] border-transparent focus:border-amber-500'
                    }`}
            />
            <button
                type="button"
                onClick={startListening}
                title="กดเพื่อพูด"
                className={`px-3 py-1.5 border-y border-r rounded-r flex items-center justify-center transition-colors ${isListening
                        ? 'bg-red-500 border-red-500 text-white animate-pulse'
                        : isMaterial
                            ? 'bg-[#001f3f] border-[#008080] text-teal-400 hover:bg-teal-900'
                            : 'bg-[#E8F8F5] border-transparent text-gray-500 hover:text-amber-600'
                    }`}
            >
                <Mic className="w-4 h-4" />
            </button>
            {isMaterial && showSuggestions && (
                <div className="absolute top-full left-0 w-[400px] mt-1 bg-[#0B1528] border border-teal-500/50 rounded-lg shadow-2xl z-50 max-h-60 overflow-y-auto">
                    <div className="text-[10px] text-teal-400 font-bold px-3 py-2 bg-teal-900/30 flex items-center gap-1 border-b border-teal-500/30">
                        <PackageOpen size={12} /> เลือกพัสดุ (หรือพิมพ์อิสระ/กดไมค์)
                    </div>
                    {filtered.length > 0 ? (
                        filtered.map((m: any) => (
                            <div
                                key={m.id}
                                onClick={() => {
                                    onChange(m.item_name)
                                    if (onMaterialChange && expId) {
                                        onMaterialChange(expId, 'item_code', m.item_code || 'NON-CATALOG')
                                        onMaterialChange(expId, 'brand', m.brand || '')
                                        onMaterialChange(expId, 'unit', m.unit_name || 'ชิ้น')
                                        onMaterialChange(expId, 'unit_price', m.default_price || 0)
                                    }
                                    setShowSuggestions(false)
                                }}
                                className="px-3 py-2 hover:bg-teal-900/50 cursor-pointer text-sm text-white flex justify-between items-center transition-colors"
                            >
                                <div>
                                    <div className="font-bold flex items-center gap-2">
                                        {m.item_name}
                                        <span className="text-[10px] font-mono bg-[#002B49] border border-teal-500 text-teal-400 px-1 rounded">
                                            {m.item_code || 'NON-CATALOG'}
                                        </span>
                                    </div>
                                    {m.brand && (
                                        <div className="text-[10px] text-gray-400">
                                            ยี่ห้อ: {m.brand} | หมวด: {m.category || '-'}
                                        </div>
                                    )}
                                </div>
                                <span className="text-xs text-teal-400 bg-teal-900/40 px-2 py-0.5 rounded border border-teal-500/30">
                                    {m.default_price} บ./{m.unit_name}
                                </span>
                            </div>
                        ))
                    ) : (
                        <div className="px-3 py-3 text-sm text-gray-400 italic">
                            พิมพ์ชื่อใหม่ หรือกดไอคอนไมค์เพื่อพูดได้เลย (ระบบจะบันทึกเป็น NON-CATALOG)
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}

export default function NewActivityRequestForm() {
    const router = useRouter()
    const [isLoading, setIsLoading] = useState(true)
    const [masterData, setMasterData] = useState<any>(null)
    const [requestMode, setRequestMode] = useState<1 | 2 | 3>(1)
    const [isSavingDraft, setIsSavingDraft] = useState(false)
    const [currentUserCode] = useState('T009')
    const [showBrandColumn, setShowBrandColumn] = useState(true)

    const [formData, setFormData] = useState({
        activity_id: '',
        request_iteration: 1,
        request_date: new Date().toISOString().split('T')[0],
        start_date: '',
        end_date: '',
        location: '',
        target_executives: '',
        target_teachers: '',
        target_students: '',
        target_student_level: '',
        target_others: '',
        target_others_count: '',
        mode3Reason: ''
    })

    // สถานะแท็กจำแนกประเภทการจัดซื้อและการเบิกจ่าย (ค่าเริ่มต้น NONE และแสดงครบ 4 ตัวเลือกทันที)
    const [procurementMethod, setProcurementMethod] = useState<ProcurementMethodType>('NONE')
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('DIRECT')
    const [buyerEmpCode, setBuyerEmpCode] = useState('')
    const [manualFinanceTags, setManualFinanceTags] = useState<string[]>([])

    const [externalTargets, setExternalTargets] = useState<ExternalTargetRow[]>([
        { id: 'EXT-1', label: '', count: '' }
    ])

    const syncExternalTargetsToFormData = (rows: ExternalTargetRow[]) => {
        setExternalTargets(rows)
        const activeRows = rows.filter(r => r.label.trim() !== '' || Number(r.count) > 0)

        if (activeRows.length === 0) {
            setFormData(prev => ({ ...prev, target_others: '', target_others_count: '' }))
            return
        }

        const totalOthers = activeRows.reduce((sum, r) => sum + (Number(r.count) || 0), 0)
        const formattedLabel =
            activeRows.length === 1
                ? activeRows[0].label.trim() || 'บุคคลภายนอก'
                : activeRows
                    .map(r => {
                        const name = r.label.trim() || 'บุคคลภายนอก'
                        const cnt = Number(r.count) || 0
                        return cnt > 0 ? `${name} (${cnt} คน)` : name
                    })
                    .join(', ')

        setFormData(prev => ({
            ...prev,
            target_others: formattedLabel,
            target_others_count: totalOthers > 0 ? String(totalOthers) : ''
        }))
    }

    const handleExternalTargetChange = (id: string, field: 'label' | 'count', value: string) => {
        const next = externalTargets.map(r => (r.id === id ? { ...r, [field]: value } : r))
        syncExternalTargetsToFormData(next)
    }

    const handleAddExternalTarget = () => {
        const next = [
            ...externalTargets,
            { id: `EXT-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, label: '', count: '' }
        ]
        syncExternalTargetsToFormData(next)
    }

    const handleRemoveExternalTarget = (id: string) => {
        if (externalTargets.length <= 1) {
            syncExternalTargetsToFormData([{ id: 'EXT-1', label: '', count: '' }])
            return
        }
        syncExternalTargetsToFormData(externalTargets.filter(r => r.id !== id))
    }

    const handleQuickPickExternalPreset = (presetLabel: string) => {
        if (externalTargets.some(r => r.label.trim() === presetLabel)) return
        const emptyIdx = externalTargets.findIndex(r => r.label.trim() === '' && !r.count)
        if (emptyIdx !== -1) {
            const next = externalTargets.map((r, idx) => (idx === emptyIdx ? { ...r, label: presetLabel } : r))
            syncExternalTargetsToFormData(next)
        } else {
            const next = [...externalTargets, { id: `EXT-${Date.now()}`, label: presetLabel, count: '' }]
            syncExternalTargetsToFormData(next)
        }
    }

    const totalParticipants =
        (Number(formData.target_executives) || 0) +
        (Number(formData.target_teachers) || 0) +
        (Number(formData.target_students) || 0) +
        (Number(formData.target_others_count) || 0)

    const [materialExpenses, setMaterialExpenses] = useState<MaterialItem[]>([])
    const [generalExpenses, setGeneralExpenses] = useState<GeneralExpenseItem[]>([])
    const [budgetSources, setBudgetSources] = useState([
        { id: Date.now(), fromActivityId: '', fundType: '', max: 0, amount: 0 }
    ])

    const [isMaterialCartOpen, setIsMaterialCartOpen] = useState(false)
    const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false)
    const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([])

    const [materialSearchQuery, setMaterialSearchQuery] = useState('')
    const [materialCategoryFilter, setMaterialCategoryFilter] = useState('')
    const [materialSortBy, setMaterialSortBy] = useState<'name_asc' | 'name_desc' | 'price_asc' | 'price_desc'>('name_asc')
    const [isSearchListening, setIsSearchListening] = useState(false)

    const [isAutoPickModalOpen, setIsAutoPickModalOpen] = useState(false)
    const [autoPickTargetAmount, setAutoPickTargetAmount] = useState<number | ''>(5000)
    const [autoPickApproxItems, setAutoPickApproxItems] = useState<number | ''>(5)
    const [autoPickCategories, setAutoPickCategories] = useState<string[]>([])
    const [autoPickedResults, setAutoPickedResults] = useState<any[]>([])

    const [mockMaterials] = useState([
        { id: 'M1', item_code: '01-0001', item_name: 'กระดาษ A4 80 แกรม', category: 'วัสดุสำนักงาน', brand: 'Double A', unit_name: 'รีม', default_price: 120 },
        { id: 'M2', item_code: '01-0002', item_name: 'แฟ้มสันกว้าง', category: 'วัสดุสำนักงาน', brand: 'ตราช้าง', unit_name: 'แฟ้ม', default_price: 65 },
        { id: 'M3', item_code: '03-0001', item_name: 'หมึกพิมพ์ HP 85A', category: 'วัสดุคอมพิวเตอร์', brand: 'HP', unit_name: 'กล่อง', default_price: 2150 },
        { id: 'M4', item_code: '04-0001', item_name: 'ไม้กวาดดอกหญ้า', category: 'วัสดุงานบ้านงานครัว', brand: '', unit_name: 'อัน', default_price: 45 },
        { id: 'M5', item_code: '01-0003', item_name: 'ปากกาน้ำเงิน (50ด้าม)', category: 'วัสดุสำนักงาน', brand: 'Lancer', unit_name: 'กระบอก', default_price: 250 },
        { id: 'M6', item_code: '01-0004', item_name: 'คลิปหนีบกระดาษ', category: 'วัสดุสำนักงาน', brand: '', unit_name: 'กล่อง', default_price: 15 },
        { id: 'M7', item_code: '03-0002', item_name: 'แฟลชไดร์ฟ 32GB', category: 'วัสดุคอมพิวเตอร์', brand: 'SanDisk', unit_name: 'อัน', default_price: 150 }
    ])

    useEffect(() => {
        const loadData = async () => {
            try {
                const res = await getRequestMasterData()
                if (res.success && 'data' in res) {
                    setMasterData(res.data)
                }
            } finally {
                setIsLoading(false)
            }
        }
        loadData()
    }, [])

    const handleFormChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }))

    const handleActivitySelect = (e: React.ChangeEvent<HTMLSelectElement>) =>
        setFormData(prev => ({ ...prev, activity_id: e.target.value, request_iteration: 1 }))

    // ==========================================
    // ระบบสุ่มจัดพัสดุอัตโนมัติ (AI Auto-Picker)
    // ==========================================
    const baseMaterials: any[] = masterData?.materials?.length > 0 ? masterData.materials : mockMaterials
    const uniqueCategories = Array.from(
        new Set(baseMaterials.map((m: any) => m.category).filter(Boolean))
    ) as string[]

    const generateAutoPick = () => {
        if (!autoPickTargetAmount || Number(autoPickTargetAmount) <= 0) {
            return alert('กรุณาระบุวงเงินให้ถูกต้อง')
        }
        let pool = baseMaterials.filter((m: any) => Number(m.default_price) > 0)
        if (autoPickCategories.length > 0) {
            pool = pool.filter((m: any) => autoPickCategories.includes(m.category))
        }
        if (pool.length === 0) return alert('ไม่พบพัสดุในหมวดหมู่ที่ระบุ')

        const shuffled = [...pool].sort(() => 0.5 - Math.random())
        const selectedTypes = shuffled.slice(0, Math.min(Number(autoPickApproxItems) || 5, pool.length))

        let budgetLeft = Number(autoPickTargetAmount)
        const results = selectedTypes.map(m => ({ ...m, generatedQty: 0 }))

        let iterations = 0
        while (budgetLeft > 0 && iterations < 10000) {
            const affordable = results.filter(m => Number(m.default_price) > 0 && Number(m.default_price) <= budgetLeft)
            if (affordable.length === 0) break
            const randItem = affordable[Math.floor(Math.random() * affordable.length)]
            const itemIndex = results.findIndex(m => m.id === randItem.id)
            results[itemIndex].generatedQty += 1
            budgetLeft -= Number(randItem.default_price)
            iterations++
        }
        setAutoPickedResults(results.filter(m => m.generatedQty > 0))
    }

    const confirmAutoPick = () => {
        const newMaterials: MaterialItem[] = autoPickedResults.map(mat => ({
            id: `MAT-${Date.now()}-${mat.id}`,
            item_code: mat.item_code || 'NON-CATALOG',
            item_name: mat.item_name,
            brand: mat.brand || '',
            qty: mat.generatedQty,
            unit: mat.unit_name || 'ชิ้น',
            unit_price: mat.default_price || 0,
            total: mat.generatedQty * (Number(mat.default_price) || 0)
        }))
        setMaterialExpenses(prev => [...prev, ...newMaterials])
        setIsAutoPickModalOpen(false)
        setIsMaterialCartOpen(false)
    }

    // ==========================================
    // จัดการตารางพัสดุ (Material)
    // ==========================================
    const handleMaterialChange = (id: string, field: keyof MaterialItem, value: string | number) => {
        setMaterialExpenses(prev =>
            prev.map(item => {
                if (item.id !== id) return item
                const updated: MaterialItem = { ...item, [field]: value }
                if (field === 'item_name') updated.item_code = 'NON-CATALOG'
                if (field === 'qty' || field === 'unit_price') {
                    updated.total = (Number(updated.qty) || 0) * (Number(updated.unit_price) || 0)
                }
                return updated
            })
        )
    }

    const handleAddMaterialRows = () => {
        const input = window.prompt('ระบุจำนวนแถวรายการพัสดุที่ต้องการเพิ่ม:', '1')
        if (!input) return
        const count = parseInt(input, 10)
        if (isNaN(count) || count <= 0) return alert('กรุณาระบุจำนวนเป็นตัวเลขที่มากกว่า 0')
        if (count > 50) return alert('เพิ่มได้สูงสุดครั้งละ 50 แถว')

        const newRows: MaterialItem[] = Array.from({ length: count }, (_, i) => ({
            id: `manual-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            item_code: 'NON-CATALOG',
            item_name: '',
            brand: '',
            qty: 1,
            unit: 'ชิ้น',
            unit_price: 0,
            total: 0
        }))

        setMaterialExpenses(prev => [...prev, ...newRows])
    }

    const removeMaterial = (id: string) => setMaterialExpenses(prev => prev.filter(e => e.id !== id))
    const materialTotal = materialExpenses.reduce((sum, item) => sum + item.total, 0)

    const filteredModalMaterials = baseMaterials
        .filter((m: any) => {
            const matchesSearch =
                (m.item_name || '').toLowerCase().includes(materialSearchQuery.toLowerCase()) ||
                (m.item_code || '').toLowerCase().includes(materialSearchQuery.toLowerCase())
            const matchesCategory = materialCategoryFilter === '' || m.category === materialCategoryFilter
            return matchesSearch && matchesCategory
        })
        .sort((a: any, b: any) => {
            if (materialSortBy === 'name_asc') return (a.item_name || '').localeCompare(b.item_name || '')
            if (materialSortBy === 'name_desc') return (b.item_name || '').localeCompare(a.item_name || '')
            if (materialSortBy === 'price_asc') return (a.default_price || 0) - (b.default_price || 0)
            if (materialSortBy === 'price_desc') return (b.default_price || 0) - (a.default_price || 0)
            return 0
        })

    const confirmMaterialSelection = () => {
        const newMaterials = selectedMaterialIds.reduce<MaterialItem[]>((acc, matId) => {
            const mat = baseMaterials.find((m: any) => m.id === matId)
            if (!mat) return acc
            acc.push({
                id: `MAT-${Date.now()}-${matId}`,
                item_code: String(mat.item_code || 'NON-CATALOG'),
                item_name: String(mat.item_name || ''),
                brand: String(mat.brand || ''),
                qty: 1,
                unit: String(mat.unit_name || 'ชิ้น'),
                unit_price: Number(mat.default_price) || 0,
                total: Number(mat.default_price) || 0
            })
            return acc
        }, [])

        setMaterialExpenses(prev => [...prev, ...newMaterials])
        setSelectedMaterialIds([])
        setIsMaterialCartOpen(false)
        setMaterialSearchQuery('')
    }

    const toggleMaterialSelection = (id: string) =>
        setSelectedMaterialIds(prev => (prev.includes(id) ? prev.filter(mId => mId !== id) : [...prev, id]))

    // ==========================================
    // ตาราง General & โอนงบ
    // ==========================================
    const addExpenseFromTemplate = (tmpl: typeof EXPENSE_TEMPLATES[0]) => {
        setGeneralExpenses(prev => [
            ...prev,
            {
                id: `GEN-${Date.now()}`,
                expense_category: tmpl.cat,
                item_name: tmpl.name,
                qty_a: 1,
                unit_a: tmpl.unit_a,
                qty_b: tmpl.unit_b ? 1 : '',
                unit_b: tmpl.unit_b,
                unit_price: tmpl.price,
                total: Number(tmpl.price) || 0
            }
        ])
        setIsExpenseModalOpen(false)
    }

    const handleGeneralChange = (id: string, field: keyof GeneralExpenseItem, value: string) => {
        setGeneralExpenses(prev =>
            prev.map(item => {
                if (item.id !== id) return item
                const updated: GeneralExpenseItem = { ...item, [field]: value }
                if (field === 'qty_a' || field === 'qty_b' || field === 'unit_price') {
                    updated.total =
                        (Number(updated.qty_a) || 0) *
                        (updated.unit_b ? Number(updated.qty_b) || 1 : 1) *
                        (Number(updated.unit_price) || 0)
                }
                return updated
            })
        )
    }

    const removeGeneral = (id: string) => setGeneralExpenses(prev => prev.filter(e => e.id !== id))
    const generalTotal = generalExpenses.reduce((sum, item) => sum + item.total, 0)

    // ยอดรวมสุดท้าย
    const grandTotal = materialTotal + generalTotal

    // ==========================================
    // ระบบวิเคราะห์แท็กจำแนกประเภทการจัดซื้อ & ค่าใช้จ่ายมิใช่พัสดุ
    // ==========================================
    const contractExpenses = useMemo(
        () => generalExpenses.filter(e => e.expense_category === 'CONTRACT'),
        [generalExpenses]
    )
    const nonProcurementExpenses = useMemo(
        () => generalExpenses.filter(e => e.expense_category !== 'CONTRACT'),
        [generalExpenses]
    )

    const hasContractItem = contractExpenses.length > 0
    const hasProcurementPart = materialExpenses.length > 0 || hasContractItem
    const hasNonProcurementPart = nonProcurementExpenses.length > 0

    // คำนวณยอดเฉพาะส่วนจัดซื้อพัสดุ (รวมพัสดุในตาราง 4 + ค่าจ้างเหมาบริการในตาราง 5)
    const procurementAmount =
        materialTotal + contractExpenses.reduce((sum, e) => sum + (Number(e.total) || 0), 0)
    const nonProcurementAmount = nonProcurementExpenses.reduce((sum, e) => sum + (Number(e.total) || 0), 0)

    // เงื่อนไขวงเงิน: ว 119 ไม่เกิน 10,000 บาท (ซื้อ/จ้าง) | ว 804 ไม่เกิน 50,000 บาท (ซื้ออย่างเดียว)
    // (หากสถานศึกษากำหนดเกณฑ์ย่อยภายในเป็น 1,000 บาท สามารถแก้เลข 10000 เป็น 1000 ได้ทันที)
    const canUseWor119 = procurementAmount <= 10000
    const canUseWor804 = !hasContractItem && procurementAmount <= 50000

    // สลับแท็กอัตโนมัติเมื่อมีการเพิ่ม/ลบรายการในตาราง 4 และ 5
    useEffect(() => {
        if (hasProcurementPart && procurementMethod === 'NONE') {
            if (canUseWor119) setProcurementMethod('WOR119')
            else if (canUseWor804) setProcurementMethod('WOR804')
            else setProcurementMethod('NORMAL')
        } else if (!hasProcurementPart && hasNonProcurementPart && procurementMethod !== 'NONE') {
            setProcurementMethod('NONE')
        }
    }, [hasProcurementPart, hasNonProcurementPart, procurementMethod, canUseWor119, canUseWor804])

    // สรุปรูปแบบพัสดุที่ใช้งานจริง (ปรับลด/เปลี่ยนให้อัตโนมัติหากยอดเงินหรือประเภทรายการเกินเกณฑ์)
    const effectiveProcurementMethod: ProcurementMethodType = useMemo(() => {
        if (procurementMethod === 'WOR119' && !canUseWor119) {
            return canUseWor804 ? 'WOR804' : 'NORMAL'
        }
        if (procurementMethod === 'WOR804' && !canUseWor804) {
            return canUseWor119 ? 'WOR119' : 'NORMAL'
        }
        if (hasProcurementPart && procurementMethod === 'NONE') {
            if (canUseWor119) return 'WOR119'
            if (canUseWor804) return 'WOR804'
            return 'NORMAL'
        }
        return procurementMethod
    }, [hasProcurementPart, procurementMethod, canUseWor119, canUseWor804])

    // แท็กด้านการเงินที่ตรวจพบอัตโนมัติจากรายการในตารางที่ 5
   // แท็กการเงินที่ถูกล็อกตามรายการจริงในตารางที่ 5
    const systemLockedFinanceTags = useMemo(() => {
        const tags = new Set<string>()
        nonProcurementExpenses.forEach(exp => {
            if (['ALLOWANCE', 'ACCOMMODATION', 'TRANSPORT'].includes(exp.expense_category)) {
                tags.add('FIN_TRAVEL')
            } else if (exp.expense_category === 'FOOD') {
                tags.add('FIN_TRAINING')
            } else if (exp.expense_category === 'FEE') {
                if (exp.item_name.includes('วิทยากร')) tags.add('FIN_TRAINING')
                else tags.add('FIN_HONORARIUM')
            }
        })
        return tags
    }, [nonProcurementExpenses])

    // แท็กด้านการเงินที่ตรวจพบอัตโนมัติจากรายการในตารางที่ 5 + การติ๊กเลือกเอง + การยืมเงิน
    const autoDetectedFinanceTags = useMemo(() => {
        const tags = new Set<string>(manualFinanceTags)
        systemLockedFinanceTags.forEach(t => tags.add(t))
        if (paymentMethod === 'BORROW') {
            tags.add('FIN_ADVANCE_BORROW')
        }
        return Array.from(tags)
    }, [manualFinanceTags, systemLockedFinanceTags, paymentMethod])

    const toggleFinanceTag = (code: string) => {
        setManualFinanceTags(prev =>
            prev.includes(code) ? prev.filter(t => t !== code) : [...prev, code]
        )
    }

    const expenseNature: 'PROCUREMENT_ONLY' | 'NON_PROCUREMENT_ONLY' | 'MIXED' = useMemo(() => {
        if (hasProcurementPart && hasNonProcurementPart) return 'MIXED'
        if (!hasProcurementPart && hasNonProcurementPart) return 'NON_PROCUREMENT_ONLY'
        return 'PROCUREMENT_ONLY'
    }, [hasProcurementPart, hasNonProcurementPart])

    const generatePreviewText = (exp: GeneralExpenseItem, idx: number) => {
        let t = `${idx + 1}. ${exp.item_name} `
        if (exp.expense_category === 'TRANSPORT' && exp.unit_a === 'กม.') {
            t +=
                `ระยะทาง ไป-กลับ ${exp.qty_a || 0} ${exp.unit_a}ต่อเที่ยว ` +
                (exp.unit_b ? `จำนวน ${exp.qty_b || 0} ${exp.unit_b} ` : '') +
                `อัตรา ${exp.unit_price || 0} บาท/${exp.unit_a} `
        } else {
            if (exp.unit_a) t += `จำนวน ${exp.qty_a || 0} ${exp.unit_a} `
            if (exp.unit_b) {
                t +=
                    (exp.unit_a === 'คน' && (exp.unit_b === 'วัน' || exp.unit_b === 'คืน')
                        ? 'คนละ '
                        : 'จำนวน ') + `${exp.qty_b || 0} ${exp.unit_b} `
            }
            t +=
                `อัตรา ${exp.unit_price || 0} บาท` +
                (exp.unit_b && exp.unit_a
                    ? `/${exp.unit_b}/${exp.unit_a} `
                    : exp.unit_b
                        ? `/${exp.unit_b} `
                        : exp.unit_a && exp.unit_a !== 'งาน'
                            ? `/${exp.unit_a} `
                            : ' ')
        }
        t += `เป็นเงิน ${exp.total.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท`
        return t
    }

    const handleAddBudgetSource = () =>
        setBudgetSources(prev => [...prev, { id: Date.now(), fromActivityId: '', fundType: '', max: 0, amount: 0 }])

    const handleRemoveBudgetSource = (id: number) =>
        setBudgetSources(prev => prev.filter(s => s.id !== id))

    const handleSourceChange = (id: number, field: string, value: string | number) => {
        setBudgetSources(prev =>
            prev.map(s => {
                if (s.id !== id) return s
                const updated = { ...s, [field]: value }
                if (field === 'fromActivityId') {
                    const act = masterData?.activities?.find((a: any) => a.id === value)
                    updated.fundType = act?.fund_type || ''
                    updated.max = act ? Number(act.budget_allocated) : 0
                    updated.amount = 0
                }
                if (field === 'amount') {
                    updated.amount = Number(value) > s.max ? s.max : Number(value)
                }
                return updated
            })
        )
    }

    const totalTransferredBudget = budgetSources.reduce((sum, src) => sum + Number(src.amount || 0), 0)

    const selectedActivity = masterData?.activities?.find((a: any) => a.id === formData.activity_id)
    const parentProject = selectedActivity
        ? masterData?.projects?.find((p: any) => p.id === selectedActivity.project_id)
        : null
    const projOwner = parentProject
        ? masterData?.employees?.find((e: any) => e.emp_code === parentProject.emp_code)
        : null
    const activityOwner = selectedActivity
        ? masterData?.employees?.find((e: any) => e.emp_code === selectedActivity.emp_code)
        : null
    const reqFullName = activityOwner
        ? `${activityOwner.prefix}${activityOwner.first_name} ${activityOwner.last_name}`
        : 'รอเลือกกิจกรรม...'
    const reqRole = activityOwner?.role_name || '-'
    const actDeptInfo = selectedActivity
        ? masterData?.departments?.find((d: any) => d.subdepartment_id === selectedActivity.subdepartment_id)
        : null
    const step1Name = actDeptInfo?.subdepartment_name ? `หัวหน้า${actDeptInfo.subdepartment_name}` : 'หัวหน้างานย่อยต้นเรื่อง'
    const step2Name = actDeptInfo?.department_name ? `หัวหน้า${actDeptInfo.department_name}` : 'หัวหน้ากลุ่มบริหาร'
    const step3Name = actDeptInfo?.department_name ? `รองผู้อำนวยการ${actDeptInfo.department_name}` : 'รองผู้อำนวยการกลุ่มบริหาร'

    // ==========================================
    // ฟังก์ชันบันทึกข้อมูล (Save)
    // ==========================================
    const handleSave = async (saveStatus: 'DRAFT' | 'PENDING') => {
        if (!formData.activity_id) {
            alert('กรุณาเลือกกิจกรรมที่ต้องการดำเนินการก่อนบันทึก')
            return
        }
        if (grandTotal <= 0) {
            if (!confirm('เอกสารนี้ไม่มียอดการใช้จ่ายงบประมาณ ต้องการบันทึกต่อหรือไม่?')) return
        }

        const selectedBuyer = masterData?.employees?.find((e: any) => e.emp_code === buyerEmpCode)
        const buyerName = selectedBuyer
            ? `${selectedBuyer.prefix || ''}${selectedBuyer.first_name || ''} ${selectedBuyer.last_name || ''}`.trim()
            : null
        const buyerPosition = selectedBuyer?.position_title || selectedBuyer?.role_name || null

        setIsSavingDraft(true)
        try {
            const payload = {
                formData: {
                    ...formData,
                    expense_nature: expenseNature,
                    procurement_method: effectiveProcurementMethod,
                    payment_method: paymentMethod,
                    buyer_emp_code: buyerEmpCode || null,
                    buyer_name: buyerName,
                    buyer_position: buyerPosition,
                    finance_tags: autoDetectedFinanceTags
                },
                materialExpenses,
                generalExpenses,
                budgetSources,
                requestMode,
                status: saveStatus,
                grandTotal,
                projectId: selectedActivity?.project_id,
                empCode: currentUserCode
            }

            const res = await saveActivityRequest(payload)

            if (res.success && 'id' in res && res.id) {
                alert(`บันทึกข้อมูลสำเร็จ! (ID: ${res.id})`)
                router.push(`/smartschool/planning/requests/${res.id}`)
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('เกิดข้อผิดพลาดในการบันทึก: ' + errMsg)
            }
        } catch (error) {
            console.error(error)
            alert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์')
        } finally {
            setIsSavingDraft(false)
        }
    }

    const startSearchListening = () => {
        if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
            alert('เบราว์เซอร์ของคุณไม่รองรับการพิมพ์ด้วยเสียง (แนะนำ Google Chrome)')
            return
        }
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        const recognition = new SpeechRecognition()
        recognition.lang = 'th-TH'
        recognition.continuous = false
        recognition.interimResults = false

        recognition.onstart = () => setIsSearchListening(true)
        recognition.onresult = (event: any) => {
            const transcript = event.results[0][0].transcript
            setMaterialSearchQuery(prev => (prev ? `${prev} ${transcript}` : transcript))
        }
        recognition.onerror = () => setIsSearchListening(false)
        recognition.onend = () => setIsSearchListening(false)
        recognition.start()
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-400 flex justify-center items-center font-bold">
                กำลังเชื่อมต่อฐานข้อมูล...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 font-sans pb-20">
            <Link
                href="/smartschool"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300 hover:text-[#98FB98] hover:underline transition-colors mb-1 print:hidden"
            >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับหน้าหลัก SmartSchool</span>
            </Link>
            <header className="max-w-7xl mx-auto mb-6 flex flex-wrap justify-between items-center gap-3 bg-[#002B49] p-4 rounded-xl shadow-lg border-b-4 border-[#008080]">
                <div>
                    <h1 className="text-xl font-bold text-white flex items-center gap-2">
                        <FileText className="w-6 h-6 text-[#98FB98]" /> สร้างบันทึกข้อความขออนุญาตดำเนินโครงการ
                    </h1>
                    <p className="text-sm text-teal-300 mt-1">
                        ผู้เบิก (อ้างอิงตามกิจกรรม): <span className="text-white font-bold">{reqFullName}</span> ({reqRole})
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <ProcurementGuideDrawer />
                    <Link
                        href="/smartschool/planning"
                        className="px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg text-sm border border-gray-600 transition-colors"
                    >
                        ย้อนกลับ
                    </Link>
                </div>
            </header>

            <main className="max-w-7xl mx-auto space-y-6">
                {/* 1. รูปแบบ */}
                <div className="bg-[#002B49] border border-[#008080]/50 rounded-xl p-6 shadow-xl">
                    <h2 className="text-sm font-bold text-teal-400 mb-4 tracking-wide">1. รูปแบบการขออนุมัติ</h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <button
                            type="button"
                            onClick={() => setRequestMode(1)}
                            className={`p-4 rounded-xl border text-left transition-all ${requestMode === 1
                                    ? 'bg-[#008080]/30 border-[#008080] shadow-[0_0_15px_rgba(0,128,128,0.2)]'
                                    : 'bg-[#0B1528] border-gray-700 hover:border-gray-500'
                                }`}
                        >
                            <h3 className={`font-bold ${requestMode === 1 ? 'text-teal-300' : 'text-gray-300'}`}>
                                แบบ 1: ขอใช้เงินในแผน
                            </h3>
                            <p className="text-xs text-gray-400 mt-1">ใช้งบปกติที่ได้รับจัดสรร</p>
                        </button>
                        <button
                            type="button"
                            onClick={() => setRequestMode(2)}
                            className={`p-4 rounded-xl border text-left transition-all ${requestMode === 2
                                    ? 'bg-amber-900/30 border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.2)]'
                                    : 'bg-[#0B1528] border-gray-700 hover:border-gray-500'
                                }`}
                        >
                            <h3 className={`font-bold ${requestMode === 2 ? 'text-amber-400' : 'text-gray-300'}`}>
                                แบบ 2: ขอเพิ่มวงเงิน
                            </h3>
                            <p className="text-xs text-gray-400 mt-1">กิจกรรมเดิม ขอตัดงบอื่นมาสมทบ</p>
                        </button>
                        <button
                            type="button"
                            onClick={() => setRequestMode(3)}
                            className={`p-4 rounded-xl border text-left transition-all ${requestMode === 3
                                    ? 'bg-blue-900/30 border-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.2)]'
                                    : 'bg-[#0B1528] border-gray-700 hover:border-gray-500'
                                }`}
                        >
                            <h3 className={`font-bold ${requestMode === 3 ? 'text-blue-400' : 'text-gray-300'}`}>
                                แบบ 3: โครงการใหม่
                            </h3>
                            <p className="text-xs text-gray-400 mt-1">ตั้งใหม่ นอกแผนประจำปี</p>
                        </button>
                    </div>
                </div>

                {/* 2. ข้อมูลโครงการ */}
                <div className="bg-[#002B49] border border-[#008080]/50 rounded-xl overflow-hidden shadow-xl">
                    <div className="bg-[#008080] px-6 py-3 font-bold text-white flex items-center gap-2">
                        <Search className="w-5 h-5" /> 2. เลือกกิจกรรมที่ต้องการดำเนินการ
                    </div>
                    <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
                        <div className="col-span-12 md:col-span-6 bg-[#0B1528] p-4 rounded-lg border border-gray-700">
                            <label className="text-sm text-gray-400 block mb-1">เรียน (ส่งถึง)</label>
                            <div className="text-lg font-bold text-white">
                                ผู้อำนวยการ{masterData?.schoolName || 'โรงเรียน...'}
                            </div>
                        </div>
                        <div className="col-span-12 md:col-span-3">
                            <label className="text-sm text-gray-400 block mb-1">เลขที่คำขอ</label>
                            <input
                                type="text"
                                readOnly
                                value="ออกอัตโนมัติ"
                                className="w-full bg-[#0B1528] border border-gray-700 rounded p-2.5 text-gray-500 text-sm text-center"
                            />
                        </div>
                        <div className="col-span-12 md:col-span-3">
                            <label className="text-sm text-gray-400 block mb-1">ลงวันที่</label>
                            <input
                                type="date"
                                name="request_date"
                                value={formData.request_date}
                                onChange={handleFormChange}
                                className="w-full bg-[#E8F8F5] border border-[#008080] text-[#002B49] rounded p-2.5 outline-none font-bold"
                            />
                        </div>

                        <div className="col-span-12">
                            <label className="text-sm text-teal-400 font-bold block mb-1">
                                พิมพ์ค้นหา หรือ เลือกกิจกรรมอ้างอิง
                            </label>
                            <select
                                name="activity_id"
                                value={formData.activity_id}
                                onChange={handleActivitySelect}
                                className="w-full bg-[#E8F8F5] border-2 border-[#008080] text-[#002B49] rounded-lg p-3 outline-none font-bold text-lg shadow-inner"
                            >
                                <option value="">-- กรุณาเลือกกิจกรรม --</option>
                                {(masterData?.activities || []).map((a: any) => (
                                    <option key={a.id} value={a.id}>
                                        [{a.activity_code}] {a.activity_name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {selectedActivity && (
                            <div className="col-span-12 grid grid-cols-2 md:grid-cols-5 gap-4 bg-[#0B1528] p-5 rounded-lg border border-[#008080]/30">
                                <div className="col-span-2 md:col-span-1">
                                    <span className="text-xs text-gray-400 block">โครงการอ้างอิง</span>
                                    <span className="text-sm text-white">{parentProject?.project_name || '-'}</span>
                                </div>
                                <div className="col-span-2 md:col-span-1">
                                    <span className="text-xs text-gray-400 block">ผู้รับผิดชอบโครงการ</span>
                                    <span className="text-sm font-bold text-amber-400">
                                        {projOwner ? `${projOwner.first_name} ${projOwner.last_name}` : '-'}
                                    </span>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-400 block">ผู้รับผิดชอบกิจกรรม</span>
                                    <span className="text-sm text-[#98FB98] font-bold">{reqFullName}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-400 block">ประเภทเงิน</span>
                                    <span className="text-sm text-white">{selectedActivity.fund_type || 'เงินอุดหนุน'}</span>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-400 block">งบจัดสรร / คงเหลือ</span>
                                    <span className="text-sm font-mono text-white">
                                        {Number(selectedActivity.budget_allocated).toLocaleString()} /{' '}
                                        <span className="text-[#98FB98] font-bold">
                                            {Number(selectedActivity.budget_allocated).toLocaleString()}
                                        </span>
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* โอนงบ (Mode 2 และ 3) */}
                        {(requestMode === 2 || requestMode === 3) && selectedActivity && (
                            <div className="col-span-12 bg-amber-900/10 border border-amber-500/50 p-5 rounded-xl mt-2">
                                <h3 className="text-amber-400 font-bold mb-3 flex items-center gap-2">
                                    <GitMerge className="w-5 h-5" /> ระบุกิจกรรมต้นทาง ที่จะขอตัดแบ่งเงินมาสมทบ
                                </h3>
                                <div className="space-y-3">
                                    {budgetSources.map((source, index) => (
                                        <div
                                            key={source.id}
                                            className="flex flex-col lg:flex-row gap-3 p-4 bg-[#0B1528] border border-amber-500/30 rounded-lg"
                                        >
                                            <div className="flex-1">
                                                <select
                                                    value={source.fromActivityId}
                                                    onChange={e => handleSourceChange(source.id, 'fromActivityId', e.target.value)}
                                                    className="w-full bg-[#E8F8F5] border border-[#008080] text-[#002B49] rounded px-3 py-2 outline-none text-sm"
                                                >
                                                    <option value="">-- เลือกกิจกรรมที่มีงบเหลือ --</option>
                                                    {(masterData?.activities || [])
                                                        .filter((a: any) => a.id !== formData.activity_id)
                                                        .map((a: any) => {
                                                            const owner = masterData?.employees?.find((e: any) => e.emp_code === a.emp_code)
                                                            const ownerName = owner ? `${owner.first_name} ${owner.last_name}` : '-'
                                                            return (
                                                                <option key={a.id} value={a.id}>
                                                                    [{a.activity_code}] {a.activity_name} (จัดสรร{' '}
                                                                    {Number(a.budget_allocated).toLocaleString()} | เหลือ{' '}
                                                                    {Number(a.budget_allocated).toLocaleString()} | {a.fund_type} | โดย {ownerName})
                                                                </option>
                                                            )
                                                        })}
                                                </select>
                                            </div>
                                            <div className="w-full lg:w-40 flex items-end gap-2">
                                                <div className="flex-1">
                                                    <input
                                                        type="number"
                                                        value={source.amount || ''}
                                                        onChange={e => handleSourceChange(source.id, 'amount', e.target.value)}
                                                        className="w-full bg-[#002B49] border border-amber-500 rounded px-3 py-2 text-sm text-white text-right outline-none font-bold"
                                                        placeholder="ยอดเงินโอน"
                                                    />
                                                </div>
                                                {index > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveBudgetSource(source.id)}
                                                        className="p-2 text-gray-500 hover:text-red-400 bg-gray-800 rounded border border-gray-600"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    <div className="flex justify-between items-center mt-2">
                                        <button
                                            type="button"
                                            onClick={handleAddBudgetSource}
                                            className="text-sm text-amber-400 hover:text-amber-300 font-bold px-3 py-1.5 rounded bg-amber-500/10 border border-amber-500/30 flex items-center gap-1"
                                        >
                                            <Plus className="w-4 h-4" /> เพิ่มกิจกรรมต้นทาง
                                        </button>
                                        <div className="text-right text-sm">
                                            รวมโอนเพิ่ม:{' '}
                                            <span className="text-xl font-bold text-amber-400 font-mono ml-2">
                                                {totalTransferredBudget.toLocaleString()}
                                            </span>{' '}
                                            บาท
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                        {requestMode === 3 && (
                            <div className="col-span-12 bg-blue-900/20 border border-blue-500/30 p-5 rounded-lg mt-2">
                                <label className="text-sm text-blue-300 font-bold block mb-2">
                                    เหตุผลความจำเป็น (เนื่องจาก...)
                                </label>
                                <textarea
                                    name="mode3Reason"
                                    value={formData.mode3Reason}
                                    onChange={handleFormChange}
                                    rows={2}
                                    placeholder="ระบุเหตุผลที่ต้องจัดกิจกรรมใหม่นอกแผน..."
                                    className="w-full bg-[#0B1528] border border-blue-500/50 focus:border-blue-400 text-white rounded p-3 outline-none resize-none"
                                />
                            </div>
                        )}
                    </div>
                </div>

                {/* 3. เป้าหมายและสถานที่ */}
                <div className="bg-[#002B49] border border-[#008080]/50 rounded-xl overflow-hidden shadow-xl">
                    <div className="bg-[#008080] px-6 py-3 font-bold text-white flex items-center gap-2">
                        <MapPin className="w-5 h-5" /> 3. กำหนดการและกลุ่มเป้าหมาย
                    </div>
                    <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-5">
                        <div className="md:col-span-1">
                            <label className="text-xs text-gray-400 block mb-1">วันที่เริ่ม</label>
                            <input
                                type="date"
                                name="start_date"
                                value={formData.start_date}
                                onChange={handleFormChange}
                                className="w-full bg-[#E8F8F5] border border-[#008080] text-[#002B49] font-bold rounded p-2.5 outline-none"
                            />
                        </div>
                        <div className="md:col-span-1">
                            <label className="text-xs text-gray-400 block mb-1">ถึงวันที่</label>
                            <input
                                type="date"
                                name="end_date"
                                value={formData.end_date}
                                onChange={handleFormChange}
                                className="w-full bg-[#E8F8F5] border border-[#008080] text-[#002B49] font-bold rounded p-2.5 outline-none"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-xs text-gray-400 block mb-1">สถานที่จัดกิจกรรม</label>
                            <input
                                type="text"
                                name="location"
                                value={formData.location}
                                onChange={handleFormChange}
                                placeholder="ห้องประชุม..."
                                className="w-full bg-[#E8F8F5] border border-[#008080] text-[#002B49] font-bold rounded p-2.5 outline-none"
                            />
                        </div>

                        <div className="md:col-span-4 mt-2 border-t border-gray-700 pt-4 flex flex-wrap justify-between items-center gap-2">
                            <p className="text-sm text-teal-300 font-bold flex items-center gap-1.5">
                                <Users className="w-4 h-4" /> จำนวนผู้เข้าร่วมกิจกรรม
                            </p>
                            <span className="text-xs bg-[#0B1528] border border-teal-500/50 text-[#98FB98] px-3 py-1 rounded-full font-bold">
                                รวมผู้เข้าร่วมทั้งสิ้น:{' '}
                                <span className="font-mono text-sm">{totalParticipants.toLocaleString('th-TH')}</span> คน
                            </span>
                        </div>

                        <div>
                            <label className="text-xs text-gray-400 block mb-1">ผู้บริหาร (คน)</label>
                            <input
                                type="number"
                                min={0}
                                name="target_executives"
                                value={formData.target_executives}
                                onChange={handleFormChange}
                                placeholder="0"
                                className="w-full bg-[#0B1528] border border-gray-600 focus:border-[#98FB98] text-white rounded p-2 text-center outline-none"
                            />
                        </div>
                        <div>
                            <label className="text-xs text-gray-400 block mb-1">ครู/บุคลากร (คน)</label>
                            <input
                                type="number"
                                min={0}
                                name="target_teachers"
                                value={formData.target_teachers}
                                onChange={handleFormChange}
                                placeholder="0"
                                className="w-full bg-[#0B1528] border border-gray-600 focus:border-[#98FB98] text-white rounded p-2 text-center outline-none"
                            />
                        </div>
                        <div className="flex gap-2 w-full md:col-span-2">
                            <div className="w-1/2">
                                <label className="text-xs text-gray-400 block mb-1">นักเรียน (ระดับชั้น)</label>
                                <input
                                    type="text"
                                    name="target_student_level"
                                    value={formData.target_student_level}
                                    onChange={handleFormChange}
                                    placeholder="เช่น ม.ปลาย / ทุกระดับชั้น"
                                    className="w-full bg-[#0B1528] border border-gray-600 focus:border-[#98FB98] text-white rounded p-2 outline-none"
                                />
                            </div>
                            <div className="w-1/2">
                                <label className="text-xs text-gray-400 block mb-1">จำนวน (คน)</label>
                                <input
                                    type="number"
                                    min={0}
                                    name="target_students"
                                    value={formData.target_students}
                                    onChange={handleFormChange}
                                    placeholder="0"
                                    className="w-full bg-[#0B1528] border border-gray-600 focus:border-[#98FB98] text-white rounded p-2 text-center outline-none"
                                />
                            </div>
                        </div>

                        {/* ส่วนกลุ่มเป้าหมายอื่น ๆ / บุคคลภายนอก */}
                        <div className="md:col-span-4 bg-[#0B1528] border border-teal-500/40 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div>
                                    <p className="text-xs font-bold text-amber-300">
                                        กลุ่มเป้าหมายอื่น ๆ / บุคคลภายนอก (ถ้ามี)
                                    </p>
                                    <p className="text-[11px] text-gray-400">
                                        กดเลือกจากปุ่มด่วน หรือพิมพ์ระบุเองได้หลายกลุ่ม (เช่น ประชุมผู้ปกครอง, สัมมนา, ศึกษาดูงาน)
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddExternalTarget}
                                    className="px-3 py-1.5 bg-[#002B49] hover:bg-teal-900 border border-teal-500/60 text-teal-300 rounded-lg text-xs font-bold flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มกลุ่มภายนอก
                                </button>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                {EXTERNAL_TARGET_PRESETS.map(preset => {
                                    const active = externalTargets.some(r => r.label.trim() === preset)
                                    return (
                                        <button
                                            key={preset}
                                            type="button"
                                            onClick={() => handleQuickPickExternalPreset(preset)}
                                            className={`px-2.5 py-1 rounded-full text-xs border transition-colors ${active
                                                    ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                                                    : 'bg-[#002B49] border-gray-600 text-gray-300 hover:border-teal-400 hover:text-white'
                                                }`}
                                        >
                                            + {preset}
                                        </button>
                                    )
                                })}
                            </div>

                            <div className="space-y-2">
                                {externalTargets.map((row, idx) => (
                                    <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                                        <div className="col-span-8 md:col-span-9">
                                            <input
                                                type="text"
                                                value={row.label}
                                                onChange={e => handleExternalTargetChange(row.id, 'label', e.target.value)}
                                                placeholder={`ระบุกลุ่มเป้าหมายที่ ${idx + 1} เช่น ผู้ปกครองนักเรียน, บุคลากรจากต่างหน่วยงาน...`}
                                                className="w-full bg-[#002B49] border border-gray-600 focus:border-amber-400 text-white rounded px-3 py-2 text-sm outline-none"
                                            />
                                        </div>
                                        <div className="col-span-3 md:col-span-2">
                                            <input
                                                type="number"
                                                min={0}
                                                value={row.count}
                                                onChange={e => handleExternalTargetChange(row.id, 'count', e.target.value)}
                                                placeholder="จำนวน (คน)"
                                                className="w-full bg-[#002B49] border border-gray-600 focus:border-amber-400 text-amber-300 font-bold rounded px-2 py-2 text-sm text-center outline-none"
                                            />
                                        </div>
                                        <div className="col-span-1 flex justify-center">
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveExternalTarget(row.id)}
                                                className="p-2 text-gray-500 hover:text-red-400 transition-colors"
                                                title="ลบ/ล้างแถวนี้"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {formData.target_others && (
                                <div className="text-[11px] flex flex-wrap justify-between items-center gap-2 pt-1 border-t border-gray-800">
                                    <span className="text-teal-300">
                                        ข้อความที่จะบันทึก: <strong className="text-white">{formData.target_others}</strong>
                                        {formData.target_others_count
                                            ? ` (รวม ${Number(formData.target_others_count).toLocaleString('th-TH')} คน)`
                                            : ''}
                                    </span>
                                    {formData.target_others.length > 100 && (
                                        <span className="text-red-400 font-bold">
                                            ยาวเกิน 100 ตัวอักษร ({formData.target_others.length}/100) กรุณาย่อชื่อให้สั้นลง
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 4. ตารางพัสดุ */}
                <div className="bg-[#002B49] border border-[#008080]/50 rounded-xl overflow-hidden shadow-xl">
                    <div className="bg-teal-800 px-6 py-3 font-bold text-white flex justify-between items-center border-b border-teal-500">
                        <div className="flex items-center gap-2">
                            <PackageOpen className="w-5 h-5" /> 4. รายการพัสดุ (จัดซื้อ/จัดจ้างตามระเบียบพัสดุ)
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowBrandColumn(!showBrandColumn)}
                            className="flex items-center gap-1 text-xs bg-teal-900/50 hover:bg-teal-700 px-3 py-1.5 rounded border border-teal-400/50 transition-colors"
                        >
                            {showBrandColumn ? <EyeOff size={14} /> : <Eye size={14} />}{' '}
                            {showBrandColumn ? 'ซ่อนคอลัมน์ยี่ห้อ' : 'แสดงคอลัมน์ยี่ห้อ'}
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="bg-[#001f3f] text-[#98FB98] border-b-2 border-[#008080]">
                                <tr>
                                    <th className="px-3 py-3 text-center w-10">ที่</th>
                                    <th className="px-2 py-3 text-center w-24">รหัสพัสดุ</th>
                                    <th className="px-2 py-3 w-[35%]">รายการพัสดุ (ค้นหา/พิมพ์ด้วยเสียงได้)</th>
                                    {showBrandColumn && <th className="px-2 py-3 text-center w-[15%]">ยี่ห้อ/Brand</th>}
                                    <th className="px-2 py-3 text-center w-20">ปริมาณ</th>
                                    <th className="px-2 py-3 text-center w-20">หน่วยนับ</th>
                                    <th className="px-2 py-3 text-right w-24">ราคา/หน่วย</th>
                                    <th className="px-3 py-3 text-right w-28">รวมเงิน</th>
                                    <th className="px-2 py-3 w-10"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700 bg-[#0B1528]">
                                {materialExpenses.map((exp, index) => (
                                    <tr key={exp.id}>
                                        <td className="px-3 py-2 text-center text-gray-500">{index + 1}</td>
                                        <td className="px-2 py-2 text-center">
                                            <span
                                                className={`text-[11px] font-mono px-2 py-1 rounded ${exp.item_code === 'NON-CATALOG'
                                                        ? 'bg-amber-900/50 text-amber-400 border border-amber-600/50'
                                                        : 'bg-[#002B49] text-teal-400 border border-[#008080]'
                                                    }`}
                                            >
                                                {exp.item_code}
                                            </span>
                                        </td>
                                        <td className="px-2 py-2">
                                            <DictationInput
                                                value={exp.item_name}
                                                onChange={val => handleMaterialChange(exp.id, 'item_name', val)}
                                                placeholder="ชื่อพัสดุ..."
                                                isMaterial={true}
                                                expId={exp.id}
                                                baseMaterials={baseMaterials}
                                                onMaterialChange={handleMaterialChange}
                                            />
                                        </td>
                                        {showBrandColumn && (
                                            <td className="px-2 py-2">
                                                <input
                                                    type="text"
                                                    value={exp.brand || ''}
                                                    onChange={e => handleMaterialChange(exp.id, 'brand', e.target.value)}
                                                    placeholder="ยี่ห้อ..."
                                                    className="w-full bg-gray-800 text-white px-2 py-1.5 rounded outline-none border border-transparent focus:border-teal-500"
                                                />
                                            </td>
                                        )}
                                        <td className="px-2 py-2">
                                            <input
                                                type="number"
                                                value={exp.qty}
                                                onChange={e => handleMaterialChange(exp.id, 'qty', e.target.value)}
                                                className="w-full bg-gray-800 text-white px-2 py-1.5 rounded text-center outline-none"
                                            />
                                        </td>
                                        <td className="px-2 py-2">
                                            <input
                                                type="text"
                                                value={exp.unit}
                                                onChange={e => handleMaterialChange(exp.id, 'unit', e.target.value)}
                                                className="w-full bg-gray-800 text-gray-300 px-2 py-1.5 rounded text-center outline-none"
                                            />
                                        </td>
                                        <td className="px-2 py-2">
                                            <input
                                                type="number"
                                                value={exp.unit_price}
                                                onChange={e => handleMaterialChange(exp.id, 'unit_price', e.target.value)}
                                                className="w-full bg-gray-800 text-white px-2 py-1.5 rounded text-right outline-none font-bold"
                                            />
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-[#98FB98] font-bold bg-[#001f3f]/50">
                                            {exp.total.toLocaleString('th-TH')}
                                        </td>
                                        <td className="px-2 py-2 text-center">
                                            <button
                                                type="button"
                                                onClick={() => removeMaterial(exp.id)}
                                                className="text-gray-500 hover:text-red-400"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="p-4 bg-[#0B1528] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setIsMaterialCartOpen(true)}
                                className="px-4 py-2 bg-gradient-to-r from-teal-900 to-teal-700 hover:from-teal-800 hover:to-teal-600 border border-teal-400 text-white font-bold text-sm rounded-lg shadow flex items-center gap-2"
                            >
                                <ShoppingCart className="w-5 h-5" /> ค้นหา/เลือกพัสดุเข้าตะกร้า
                            </button>

                            <button
                                type="button"
                                onClick={handleAddMaterialRows}
                                className="px-4 py-2 bg-[#002B49] hover:bg-teal-900 border border-[#98FB98]/70 text-[#98FB98] font-bold text-sm rounded-lg shadow flex items-center gap-1.5"
                            >
                                <Plus className="w-4 h-4" /> เพิ่มแถวรายการ
                            </button>
                        </div>

                        <div className="text-lg font-bold text-teal-400">
                            รวมค่าพัสดุ: {materialTotal.toLocaleString('th-TH')} บาท
                        </div>
                    </div>
                </div>

                {/* 5. ตารางค่าใช้จ่ายอื่นๆ */}
                <div className="bg-[#002B49] border border-[#008080]/50 rounded-xl overflow-hidden shadow-xl">
                    <div className="bg-amber-900/80 px-6 py-3 font-bold text-white flex justify-between items-center border-b border-amber-600">
                        <div className="flex items-center gap-2">
                            <Building className="w-5 h-5" /> 5. รายการค่าใช้จ่ายอื่นๆ (เบี้ยเลี้ยง / ที่พัก / พาหนะ / วิทยากร / จ้างเหมา)
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm whitespace-nowrap">
                            <thead className="bg-[#001f3f] text-amber-400 border-b-2 border-amber-600">
                                <tr>
                                    <th className="px-3 py-3 text-center w-10">ที่</th>
                                    <th className="px-2 py-3 w-[30%]">รายการ (พิมพ์ด้วยเสียงได้)</th>
                                    <th className="px-2 py-3 text-center">ปริมาณ(1)</th>
                                    <th className="px-2 py-3 text-center">หน่วย</th>
                                    <th className="px-2 py-3 text-center">ปริมาณ(2)</th>
                                    <th className="px-2 py-3 text-center">หน่วย</th>
                                    <th className="px-2 py-3 text-right">อัตรา(บาท)</th>
                                    <th className="px-3 py-3 text-right">รวมเงิน</th>
                                    <th className="px-2 py-3 w-10"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700 bg-[#0B1528]">
                                {generalExpenses.map((exp, index) => (
                                    <tr key={exp.id}>
                                        <td className="px-3 py-2 text-center text-gray-500">{index + 1}</td>
                                        <td className="px-2 py-2">
                                            <div className="space-y-1">
                                                <DictationInput
                                                    value={exp.item_name}
                                                    onChange={val => handleGeneralChange(exp.id, 'item_name', val)}
                                                    placeholder="รายละเอียด..."
                                                />
                                                <span
                                                    className={`inline-block text-[10px] px-2 py-0.5 rounded font-bold ${exp.expense_category === 'CONTRACT'
                                                            ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/40'
                                                            : 'bg-amber-950 text-amber-300 border border-amber-500/40'
                                                        }`}
                                                >
                                                    {exp.expense_category === 'CONTRACT'
                                                        ? 'ระเบียบพัสดุ (งานจ้างเหมา)'
                                                        : 'ระเบียบการเงิน (มิใช่พัสดุ)'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-2 py-2">
                                            <input
                                                type="number"
                                                value={exp.qty_a}
                                                onChange={e => handleGeneralChange(exp.id, 'qty_a', e.target.value)}
                                                className="w-full bg-gray-800 text-white px-2 py-1.5 rounded text-center outline-none"
                                            />
                                        </td>
                                        <td className="px-2 py-2">
                                            <input
                                                type="text"
                                                value={exp.unit_a}
                                                onChange={e => handleGeneralChange(exp.id, 'unit_a', e.target.value)}
                                                className="w-16 bg-gray-800 text-gray-300 px-2 py-1.5 rounded text-center outline-none"
                                            />
                                        </td>
                                        <td className="px-2 py-2">
                                            {exp.unit_b !== '' && (
                                                <input
                                                    type="number"
                                                    value={exp.qty_b}
                                                    onChange={e => handleGeneralChange(exp.id, 'qty_b', e.target.value)}
                                                    className="w-full bg-gray-800 text-white px-2 py-1.5 rounded text-center outline-none"
                                                />
                                            )}
                                        </td>
                                        <td className="px-2 py-2">
                                            {exp.unit_b !== '' && (
                                                <input
                                                    type="text"
                                                    value={exp.unit_b}
                                                    onChange={e => handleGeneralChange(exp.id, 'unit_b', e.target.value)}
                                                    className="w-16 bg-gray-800 text-gray-300 px-2 py-1.5 rounded text-center outline-none"
                                                />
                                            )}
                                        </td>
                                        <td className="px-2 py-2">
                                            <input
                                                type="number"
                                                value={exp.unit_price}
                                                onChange={e => handleGeneralChange(exp.id, 'unit_price', e.target.value)}
                                                className="w-full bg-gray-800 text-white px-2 py-1.5 rounded text-right outline-none font-bold"
                                            />
                                        </td>
                                        <td className="px-3 py-2 text-right font-mono text-amber-400 font-bold bg-[#001f3f]/50">
                                            {exp.total.toLocaleString('th-TH')}
                                        </td>
                                        <td className="px-2 py-2 text-center">
                                            <button
                                                type="button"
                                                onClick={() => removeGeneral(exp.id)}
                                                className="text-gray-500 hover:text-red-400"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="p-4 bg-[#0B1528] flex items-center justify-between border-b border-[#008080]/30">
                        <button
                            type="button"
                            onClick={() => setIsExpenseModalOpen(true)}
                            className="px-4 py-2 bg-amber-900/50 hover:bg-amber-800 border border-amber-600 text-amber-300 font-bold text-sm rounded-lg shadow flex items-center gap-2"
                        >
                            <ListChecks className="w-5 h-5" /> เพิ่มค่าใช้จ่าย (เลือกจากระเบียบ)
                        </button>
                        <div className="text-lg font-bold text-amber-400">
                            รวมค่าใช้จ่ายอื่น: {generalTotal.toLocaleString('th-TH')} บาท
                        </div>
                    </div>

                    {generalExpenses.length > 0 && (
                        <div className="p-6 bg-white text-black border-t-4 border-amber-500">
                            <p className="text-sm font-bold text-amber-700 mb-3 border-b pb-1">
                                ข้อความที่จะแทรกในเนื้อหาบันทึกข้อความ
                            </p>
                            <div className="font-serif text-[16px] leading-relaxed pl-4 space-y-1">
                                {generalExpenses.map((exp, idx) => (
                                    <div key={exp.id}>{generatePreviewText(exp, idx)}</div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* ======================================================================== */}
                {/* 6. จำแนกประเภทและแท็กการดำเนินการ (พัสดุ vs ค่าใช้จ่ายมิใช่ระเบียบพัสดุ)  */}
                {/* ======================================================================== */}
                <div className="bg-[#002B49] border border-teal-400/60 rounded-xl overflow-hidden shadow-xl">
                    <div className="bg-gradient-to-r from-[#002B49] to-[#008080] px-6 py-3.5 font-bold text-white flex flex-wrap justify-between items-center gap-2 border-b border-teal-500/40">
                        <div className="flex items-center gap-2">
                            <Tag className="w-5 h-5 text-[#98FB98]" />
                            <span>6. จำแนกประเภทการจัดซื้อจัดจ้าง & แท็กการเบิกจ่าย (คัดกรองเข้าสู่ระบบอัตโนมัติ)</span>
                        </div>
                        <ProcurementGuideDrawer triggerLabel="คู่มือเลือกวิธีจัดซื้อ & เบิกจ่าย" />
                    </div>

                    <div className="p-6 space-y-6">
                        {/* แถบสรุปสถานะการจำแนกอัตโนมัติ */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#0B1528] p-4 rounded-xl border border-teal-500/30 text-xs">
                            <div>
                                <span className="text-gray-400 block">ลักษณะคำขอนี้:</span>
                                <span className="font-bold text-sm text-[#98FB98]">
                                    {expenseNature === 'MIXED'
                                        ? 'แบบผสม (มีทั้งพัสดุ + ระเบียบการเงิน)'
                                        : expenseNature === 'NON_PROCUREMENT_ONLY'
                                            ? 'มิใช่ระเบียบพัสดุ (เบิกจ่ายตามระเบียบการเงิน)'
                                            : 'จัดซื้อจัดจ้างตามระเบียบพัสดุ'}
                                </span>
                            </div>
                            <div>
                                <span className="text-gray-400 block">วงเงินส่วนพัสดุ (ซื้อ/จ้าง):</span>
                                <span className="font-mono font-bold text-sm text-cyan-300">
                                    {procurementAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </span>
                            </div>
                            <div>
                                <span className="text-gray-400 block">วงเงินส่วนมิใช่พัสดุ (การเงิน):</span>
                                <span className="font-mono font-bold text-sm text-amber-300">
                                    {nonProcurementAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท
                                </span>
                            </div>
                        </div>

                        {/* ส่วน ก: เลือกรูปแบบการจัดซื้อจัดจ้างพัสดุ (แสดงครบทั้ง 4 ตัวเลือกตลอดเวลา) */}
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-sm font-bold text-[#98FB98] flex items-center gap-2">
                                    <ShoppingCart className="w-4 h-4" />
                                    ก. เลือกรูปแบบการจัดหาพัสดุ (ใช้คัดกรองหน้าจัดซื้อ ว 119 / ว 804 / ปกติ)
                                </div>
                                {!hasProcurementPart && (
                                    <span className="text-[11px] text-teal-300">
                                        * สามารถเลือกไว้ล่วงหน้า หรือเพิ่มรายการพัสดุในข้อ 4 เพื่อให้ระบบเลือกให้อัตโนมัติ
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                                {[
                                    {
                                        value: 'NONE' as ProcurementMethodType,
                                        title: 'ไม่เข้ากระบวนการพัสดุ',
                                        tag: 'เบิกจ่ายการเงินอย่างเดียว',
                                        desc: 'ใช้เมื่อเบิกเฉพาะค่าเบี้ยเลี้ยง ที่พัก พาหนะ อาหาร หรือค่าวิทยากร',
                                        icon: Landmark
                                    },
                                    {
                                        value: 'NORMAL' as ProcurementMethodType,
                                        title: 'จัดซื้อจัดจ้างระเบียบปกติ',
                                        tag: 'ซื้อ / จ้าง / ก่อสร้าง',
                                        desc: 'ใช้กับงานจัดซื้อจัดจ้างทั่วไป งานจ้างเหมาบริการ หรือวงเงินเกินเกณฑ์พิเศษ',
                                        icon: FileText
                                    },
                                    {
                                        value: 'WOR119' as ProcurementMethodType,
                                        title: 'จัดซื้อจัดจ้างตาม ว 119',
                                        tag: 'ซื้อ / จ้าง ≤ 10,000 บ.',
                                        desc: 'แนวปฏิบัติจัดซื้อจัดจ้างสำหรับสถานศึกษา ลดขั้นตอนเอกสารตาม ว 119',
                                        icon: ShoppingCart
                                    },
                                    {
                                        value: 'WOR804' as ProcurementMethodType,
                                        title: 'จัดซื้อเร่งด่วนตาม ว 804',
                                        tag: 'ซื้ออย่างเดียว ≤ 50,000 บ.',
                                        desc: 'ซื้อพัสดุไม่เกิน 50,000 บ. ยกเว้น PO/e-GP รองรับยืมเงิน ว 257',
                                        icon: Zap
                                    }
                                ].map(opt => {
                                    const selected = effectiveProcurementMethod === opt.value
                                    const disabled =
                                        (opt.value === 'WOR119' && !canUseWor119) ||
                                        (opt.value === 'WOR804' && !canUseWor804) ||
                                        (opt.value === 'NONE' && hasProcurementPart)
                                    const IconComp = opt.icon

                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            disabled={disabled}
                                            onClick={() => {
                                                setProcurementMethod(opt.value)
                                                if (opt.value === 'WOR804' && paymentMethod === 'DIRECT') {
                                                    setPaymentMethod('BORROW')
                                                }
                                            }}
                                            className={`text-left p-3.5 rounded-xl border transition space-y-2 ${disabled
                                                    ? 'opacity-40 cursor-not-allowed bg-[#0B1528]/60 border-gray-800'
                                                    : selected
                                                        ? 'bg-teal-950/90 border-[#98FB98] shadow-[0_0_16px_rgba(152,251,152,0.16)]'
                                                        : 'bg-[#0B1528] border-gray-700 hover:border-teal-500/60'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[10px] px-2 py-0.5 rounded bg-[#002B49] border border-teal-500/40 text-teal-200 font-bold">
                                                    {opt.tag}
                                                </span>
                                                <IconComp className={`w-4 h-4 shrink-0 ${selected ? 'text-[#98FB98]' : 'text-teal-400'}`} />
                                            </div>
                                            <div className={`text-sm font-bold ${selected ? 'text-[#98FB98]' : 'text-white'}`}>
                                                {opt.title}
                                            </div>
                                            <p className="text-[11px] text-gray-300 leading-relaxed">{opt.desc}</p>
                                        </button>
                                    )
                                })}
                            </div>

                            {!canUseWor804 && (
                                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 flex items-start gap-2.5 text-xs text-amber-200">
                                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                                    <div>
                                        <strong>ปิดตัวเลือก ว 804 อัตโนมัติ:</strong>{' '}
                                        {hasContractItem
                                            ? 'คำขอนี้มีรายการ "ค่าจ้างเหมาบริการ" ซึ่ง ว 804 ใช้ได้เฉพาะการจัดซื้อเท่านั้น (ให้เลือก ปกติ หรือ ว 119)'
                                            : `วงเงินส่วนจัดซื้อพัสดุ (${procurementAmount.toLocaleString('th-TH')} บาท) เกิน 50,000 บาท`}
                                    </div>
                                </div>
                            )}

                            {effectiveProcurementMethod === 'WOR804' && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-teal-500/25">
                                    <div>
                                        <label className="flex items-center gap-1.5 text-xs font-bold text-teal-200 mb-1.5">
                                            <UserCheck className="w-3.5 h-3.5 text-[#98FB98]" />
                                            ผู้รับผิดชอบจัดซื้อและตรวจรับ (ตาม ว 804)
                                        </label>
                                        <select
                                            value={buyerEmpCode}
                                            onChange={e => setBuyerEmpCode(e.target.value)}
                                            className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#98FB98]"
                                        >
                                            <option value="">-- เจ้าหน้าที่พัสดุ หรือ เจ้าของกิจกรรม (ระบุภายหลังได้) --</option>
                                            {(masterData?.employees || []).map((emp: any) => (
                                                <option key={emp.emp_code} value={emp.emp_code}>
                                                    {emp.prefix}{emp.first_name} {emp.last_name}{' '}
                                                    {emp.position_title ? `(${emp.position_title})` : ''}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div>
                                        <label className="flex items-center gap-1.5 text-xs font-bold text-teal-200 mb-1.5">
                                            <Wallet className="w-3.5 h-3.5 text-[#98FB98]" />
                                            วิธีการชำระเงินค่าสินค้า
                                        </label>
                                        <select
                                            value={paymentMethod}
                                            onChange={e => setPaymentMethod(e.target.value as PaymentMethodType)}
                                            className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#98FB98]"
                                        >
                                            <option value="BORROW">ยืมเงินทดรองราชการ (ตามหนังสือ ว 257 — ส่งใช้คืนใน 15 วัน)</option>
                                            <option value="ADVANCE">ใช้เงินสดสำรองจ่ายไปก่อน (เบิกคืนหลังตรวจรับ)</option>
                                        </select>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* ส่วน ข: แท็กค่าใช้จ่ายมิใช่ระเบียบพัสดุ (ระเบียบการเงิน / เดินทาง / ฝึกอบรม / ยืมเงิน) */}
                        <div className="space-y-3 pt-3 border-t border-teal-500/25">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
                                    <Landmark className="w-4 h-4" />
                                    ข. แท็กค่าใช้จ่ายตามระเบียบการเงิน (มิใช่ระเบียบพัสดุ)
                                </div>
                                <span className="text-[11px] text-gray-400">
                                    ระบบติ๊กให้อัตโนมัติตามรายการที่เพิ่ม และสามารถติ๊กเลือกเพิ่มเติมได้
                                </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {FINANCE_TAG_OPTIONS.map(tagOpt => {
                                    const isAutoLocked = systemLockedFinanceTags.has(tagOpt.code)
                                    const isChecked = autoDetectedFinanceTags.includes(tagOpt.code)
                                    return (
                                        <label
                                            key={tagOpt.code}
                                            className={`p-3 rounded-xl border flex items-start gap-3 transition ${isAutoLocked ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'} ${isChecked
                                                    ? 'bg-amber-950/50 border-amber-400/70'
                                                    : 'bg-[#0B1528] border-gray-700 hover:border-amber-500/40'
                                                }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={isChecked}
                                                disabled={isAutoLocked}
                                                onChange={() => {
                                                    if (tagOpt.code === 'FIN_ADVANCE_BORROW') {
                                                        setPaymentMethod(!isChecked ? 'BORROW' : 'DIRECT')
                                                        setManualFinanceTags(prev => prev.filter(t => t !== 'FIN_ADVANCE_BORROW'))
                                                        return
                                                    }
                                                    toggleFinanceTag(tagOpt.code)
                                                }}
                                                className="accent-amber-400 w-4 h-4 mt-0.5 shrink-0 disabled:opacity-70"
                                            />
                                            <div>
                                                <div className={`text-xs font-bold ${isChecked ? 'text-amber-300' : 'text-white'}`}>
                                                    {tagOpt.label}
                                                </div>
                                                <div className="text-[11px] text-gray-400 mt-0.5">{tagOpt.desc}</div>
                                            </div>
                                        </label>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                {/* ยอดรวมสุทธิ และ Routing */}
                <div className="bg-[#001f3f] border border-[#98FB98]/50 rounded-xl p-6 shadow-xl text-center">
                    <h3 className="text-lg text-teal-100 mb-2">รวมวงเงินที่ขออนุมัติทั้งสิ้น (พัสดุ + ค่าใช้จ่ายอื่น)</h3>
                    <div className="text-4xl font-black text-[#98FB98] font-mono">
                        {grandTotal.toLocaleString('th-TH')} <span className="text-xl">บาท</span>
                    </div>
                </div>

                <div className="bg-[#0B1528] border border-gray-700 rounded-xl p-6">
                    <h3 className="text-[#98FB98] font-bold mb-4">เส้นทางการเสนอเรื่อง (Approval Routing)</h3>
                    {!selectedActivity ? (
                        <div className="text-gray-500 text-sm italic">รอการเลือกกิจกรรมอ้างอิง...</div>
                    ) : (
                        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
                            <div className="px-3 py-2 bg-gray-800 rounded border border-gray-600 font-medium">{step1Name}</div>
                            <ArrowLeft className="w-4 h-4 rotate-180 text-[#008080]" />
                            <div className="px-3 py-2 bg-gray-800 rounded border border-gray-600 font-medium">{step2Name}</div>
                            <ArrowLeft className="w-4 h-4 rotate-180 text-[#008080]" />
                            <div className="px-3 py-2 bg-gray-800 rounded border border-gray-600 font-medium">{step3Name}</div>
                            <div className="w-full h-px bg-gray-700 my-2"></div>
                            <div className="px-3 py-2 bg-amber-900/30 rounded border border-amber-500 text-amber-400 font-bold">
                                งานแผนงาน (ลงรับเรื่อง)
                            </div>
                            <ArrowLeft className="w-4 h-4 rotate-180 text-[#008080]" />
                            <div className="px-3 py-2 bg-[#008080] rounded border border-[#98FB98] text-white font-bold shadow-lg">
                                ผู้อำนวยการโรงเรียน (อนุมัติ)
                            </div>
                        </div>
                    )}
                </div>

                {/* ปุ่มบันทึกด้านล่างสุด */}
                <div className="flex justify-end gap-4 pt-4 pb-10">
                    <button
                        type="button"
                        onClick={() => handleSave('DRAFT')}
                        disabled={isSavingDraft}
                        className="px-6 py-3 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800 transition-colors border border-gray-700 disabled:opacity-50"
                    >
                        {isSavingDraft ? 'กำลังบันทึก...' : 'บันทึกร่าง'}
                    </button>

                    <button
                        type="button"
                        onClick={() => handleSave('PENDING')}
                        disabled={isSavingDraft}
                        className="flex items-center gap-2 bg-[#008080] hover:bg-[#006666] text-white px-8 py-3 rounded-lg font-bold shadow-lg border border-[#98FB98] disabled:opacity-50"
                    >
                        <CheckCircle2 className="w-5 h-5" />{' '}
                        {isSavingDraft ? 'กำลังประมวลผล...' : 'สร้างบันทึกและส่งอนุมัติ'}
                    </button>
                </div>
            </main>

            {/* MODAL 1: ตะกร้าพัสดุ */}
            {isMaterialCartOpen && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#002B49] border border-[#008080] rounded-xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                        <div className="p-5 bg-gradient-to-r from-teal-800 to-[#008080] flex justify-between items-center text-white border-b border-teal-500">
                            <h2 className="font-bold text-xl flex items-center gap-2">
                                <ShoppingCart /> คลังพัสดุส่วนกลาง
                            </h2>
                            <div className="flex gap-2 items-center">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsAutoPickModalOpen(true)
                                        setIsMaterialCartOpen(false)
                                    }}
                                    className="px-3 py-1 bg-amber-500 hover:bg-amber-400 text-amber-900 font-bold text-sm rounded flex items-center gap-1 shadow"
                                >
                                    <Sparkles className="w-4 h-4" /> สุ่มพัสดุอัตโนมัติ (AI Auto-Picker)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsMaterialCartOpen(false)}
                                    className="hover:text-red-200 ml-2"
                                >
                                    <X className="w-6 h-6" />
                                </button>
                            </div>
                        </div>

                        <div className="p-4 bg-[#0B1528] border-b border-[#008080]/30 flex flex-col md:flex-row gap-4">
                            <div className="flex-1 flex items-center">
                                <input
                                    type="text"
                                    placeholder="พิมพ์หรือค้นหาด้วยเสียง..."
                                    value={materialSearchQuery}
                                    onChange={e => setMaterialSearchQuery(e.target.value)}
                                    className="w-full bg-[#001f3f] text-[#98FB98] border border-[#008080] font-bold px-3 py-2 rounded-l outline-none focus:border-[#98FB98]"
                                />
                                <button
                                    type="button"
                                    onClick={startSearchListening}
                                    className={`px-4 py-2 border-y border-r rounded-r flex justify-center transition-colors ${isSearchListening
                                            ? 'bg-red-500 border-red-500 text-white animate-pulse'
                                            : 'bg-[#001f3f] border-[#008080] text-teal-400 hover:bg-teal-900'
                                        }`}
                                >
                                    <Mic className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="md:w-1/4 relative flex items-center">
                                <Filter className="w-5 h-5 text-teal-400 absolute left-3" />
                                <select
                                    value={materialCategoryFilter}
                                    onChange={e => setMaterialCategoryFilter(e.target.value)}
                                    className="w-full bg-[#001f3f] text-teal-300 border border-[#008080] rounded px-3 py-2 pl-10 outline-none font-bold"
                                >
                                    <option value="">-- กรองทุกประเภท --</option>
                                    {uniqueCategories.map((cat: string) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="md:w-1/4 relative flex items-center">
                                <ArrowUpDown className="w-5 h-5 text-amber-400 absolute left-3" />
                                <select
                                    value={materialSortBy}
                                    onChange={e =>
                                        setMaterialSortBy(
                                            e.target.value as 'name_asc' | 'name_desc' | 'price_asc' | 'price_desc'
                                        )
                                    }
                                    className="w-full bg-[#001f3f] text-amber-300 border border-amber-600/50 rounded px-3 py-2 pl-10 outline-none font-bold"
                                >
                                    <option value="name_asc">ชื่อ (ก-ฮ)</option>
                                    <option value="name_desc">ชื่อ (ฮ-ก)</option>
                                    <option value="price_asc">ราคา (ถูก-แพง)</option>
                                    <option value="price_desc">ราคา (แพง-ถูก)</option>
                                </select>
                            </div>
                        </div>

                        <div className="p-4 overflow-y-auto flex-1 bg-[#0B1528]">
                            <table className="w-full text-left text-sm text-gray-300">
                                <thead className="bg-[#001f3f] text-teal-400">
                                    <tr>
                                        <th className="p-3 w-10 text-center">
                                            <ShoppingCart className="w-4 h-4 mx-auto" />
                                        </th>
                                        <th className="p-3">รหัสพัสดุ</th>
                                        <th className="p-3">ชื่อพัสดุ</th>
                                        <th className="p-3 text-center">ประเภท</th>
                                        <th className="p-3 text-center">ยี่ห้อ</th>
                                        <th className="p-3 text-center">หน่วยนับ</th>
                                        <th className="p-3 text-right">ราคาประเมิน</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700">
                                    {filteredModalMaterials.length > 0 ? (
                                        filteredModalMaterials.map((mat: any) => (
                                            <tr key={mat.id} className="hover:bg-gray-800/50 transition-colors">
                                                <td className="p-3 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={selectedMaterialIds.includes(mat.id)}
                                                        onChange={() => toggleMaterialSelection(mat.id)}
                                                        className="w-5 h-5 accent-teal-500 cursor-pointer"
                                                    />
                                                </td>
                                                <td className="p-3 font-mono text-teal-400">{mat.item_code}</td>
                                                <td className="p-3 font-medium text-white">{mat.item_name}</td>
                                                <td className="p-3 text-center text-gray-400 text-xs">{mat.category || '-'}</td>
                                                <td className="p-3 text-center text-gray-400">{mat.brand || '-'}</td>
                                                <td className="p-3 text-center">{mat.unit_name}</td>
                                                <td className="p-3 text-right font-mono text-teal-300">
                                                    {Number(mat.default_price).toLocaleString()} บาท
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="text-center p-8 text-gray-500 italic">
                                                ไม่พบรายการพัสดุที่ตรงกับการค้นหา
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="p-4 bg-[#001f3f] border-t border-[#008080] flex justify-between items-center">
                            <span className="text-teal-400 font-bold">เลือกแล้ว {selectedMaterialIds.length} รายการ</span>
                            <button
                                type="button"
                                onClick={confirmMaterialSelection}
                                disabled={selectedMaterialIds.length === 0}
                                className="px-6 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold rounded-lg shadow flex items-center gap-2"
                            >
                                <CheckCircle2 className="w-5 h-5" /> นำเข้าสู่ตารางพัสดุ
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL ผู้ช่วยจัดพัสดุอัตโนมัติ (Auto-Picker) */}
            {isAutoPickModalOpen && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#0B1528] border border-amber-500 rounded-xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                        <div className="p-5 bg-gradient-to-r from-amber-700 to-amber-500 flex justify-between items-center text-white border-b border-amber-400">
                            <h2 className="font-bold text-xl flex items-center gap-2">
                                <Sparkles /> ผู้ช่วยสุ่มจัดพัสดุอัตโนมัติ
                            </h2>
                            <button
                                type="button"
                                onClick={() => setIsAutoPickModalOpen(false)}
                                className="hover:text-red-900"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        <div className="p-5 bg-gray-900 flex flex-col gap-4 border-b border-gray-700">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="text-amber-400 font-bold text-sm block mb-1">
                                        วงเงินที่ต้องการจัด (บาท):
                                    </label>
                                    <input
                                        type="number"
                                        value={autoPickTargetAmount}
                                        onChange={e =>
                                            setAutoPickTargetAmount(e.target.value === '' ? '' : Number(e.target.value))
                                        }
                                        className="w-full bg-[#001f3f] border border-amber-500 text-white font-bold rounded px-4 py-2 outline-none focus:border-amber-300"
                                    />
                                </div>
                                <div>
                                    <label className="text-amber-400 font-bold text-sm block mb-1">
                                        ต้องการประมาณกี่รายการ:
                                    </label>
                                    <input
                                        type="number"
                                        value={autoPickApproxItems}
                                        onChange={e =>
                                            setAutoPickApproxItems(e.target.value === '' ? '' : Number(e.target.value))
                                        }
                                        className="w-full bg-[#001f3f] border border-amber-500 text-white font-bold rounded px-4 py-2 outline-none focus:border-amber-300"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-amber-400 font-bold text-sm block mb-2">
                                    เลือกหมวดหมู่ที่ต้องการ (ไม่เลือก = สุ่มทุกหมวด):
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    {uniqueCategories.map(cat => (
                                        <label
                                            key={cat}
                                            className={`flex items-center gap-2 px-3 py-1.5 rounded cursor-pointer border transition-all ${autoPickCategories.includes(cat)
                                                    ? 'bg-amber-900/50 border-amber-500 text-amber-300'
                                                    : 'bg-gray-800 border-gray-600 text-gray-400'
                                                }`}
                                        >
                                            <input
                                                type="checkbox"
                                                className="hidden"
                                                checked={autoPickCategories.includes(cat)}
                                                onChange={() => {
                                                    setAutoPickCategories(prev =>
                                                        prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
                                                    )
                                                }}
                                            />
                                            {cat}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={generateAutoPick}
                                className="mt-2 w-full py-3 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-white font-bold rounded-lg shadow flex items-center justify-center gap-2 transition-colors text-lg"
                            >
                                <RefreshCcw className="w-5 h-5" />{' '}
                                {autoPickedResults.length > 0 ? 'สุ่มจัดรายการใหม่ (Recalculate)' : 'เริ่มจัดพัสดุอัตโนมัติ'}
                            </button>
                        </div>

                        <div className="p-4 overflow-y-auto flex-1 bg-[#0B1528]">
                            <table className="w-full text-left text-sm text-gray-300">
                                <thead className="bg-[#001f3f] text-amber-400">
                                    <tr>
                                        <th className="p-3 w-10 text-center">ที่</th>
                                        <th className="p-3">รหัสพัสดุ</th>
                                        <th className="p-3">ชื่อพัสดุ</th>
                                        <th className="p-3 text-center">ประเภท</th>
                                        <th className="p-3 text-center">จำนวนชิ้นที่จัดให้</th>
                                        <th className="p-3 text-right">ราคาประเมิน</th>
                                        <th className="p-3 text-right">รวมเงิน</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700">
                                    {autoPickedResults.length > 0 ? (
                                        autoPickedResults.map((mat: any, idx: number) => (
                                            <tr key={mat.id} className="hover:bg-gray-800/50">
                                                <td className="p-3 text-center">{idx + 1}</td>
                                                <td className="p-3 font-mono text-amber-400">{mat.item_code}</td>
                                                <td className="p-3 font-medium text-white">{mat.item_name}</td>
                                                <td className="p-3 text-center text-gray-400 text-xs">{mat.category || '-'}</td>
                                                <td className="p-3 text-center font-bold text-white bg-amber-900/30">
                                                    {mat.generatedQty} {mat.unit_name}
                                                </td>
                                                <td className="p-3 text-right font-mono">
                                                    {Number(mat.default_price).toLocaleString()}
                                                </td>
                                                <td className="p-3 text-right font-mono font-bold text-amber-300">
                                                    {(mat.generatedQty * mat.default_price).toLocaleString()}
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="text-center p-8 text-gray-500 italic">
                                                กดปุ่ม &quot;เริ่มจัดพัสดุอัตโนมัติ&quot; ด้านบนเพื่อดูผลลัพธ์
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="p-4 bg-[#001f3f] border-t border-amber-600 flex justify-between items-center">
                            <span className="text-amber-400 font-bold">
                                รวมยอดจัดได้:{' '}
                                <span className="text-2xl text-white ml-2">
                                    {autoPickedResults
                                        .reduce((sum, item) => sum + item.generatedQty * item.default_price, 0)
                                        .toLocaleString()}
                                </span>{' '}
                                บาท
                            </span>
                            <button
                                type="button"
                                onClick={confirmAutoPick}
                                disabled={autoPickedResults.length === 0}
                                className="px-6 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-amber-900 font-bold rounded-lg shadow flex items-center gap-2"
                            >
                                <CheckCircle2 className="w-5 h-5" /> ยืนยันนำรายการเข้าตาราง
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 2: ค่าใช้จ่ายอื่น */}
            {isExpenseModalOpen && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-[#0B1528] border border-gray-600 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]">
                        <div className="p-4 bg-gray-800 flex justify-between items-center text-white border-b border-gray-700">
                            <h2 className="font-bold text-lg flex items-center gap-2">
                                <ListChecks className="text-amber-400" /> แม่แบบค่าใช้จ่าย (ระเบียบการเงิน / จ้างเหมา)
                            </h2>
                            <button
                                type="button"
                                onClick={() => setIsExpenseModalOpen(false)}
                                className="hover:text-red-400"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>
                        <div className="p-4 overflow-y-auto space-y-2">
                            {EXPENSE_TEMPLATES.map((tmpl, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => addExpenseFromTemplate(tmpl)}
                                    className="w-full flex items-center justify-between p-3 bg-gray-900/50 hover:bg-gray-700 border border-gray-700 hover:border-gray-500 rounded-lg text-left transition-colors"
                                >
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <span className="text-white font-bold text-sm">{tmpl.name}</span>
                                            <span
                                                className={`text-[10px] px-2 py-0.5 rounded font-bold ${tmpl.cat === 'CONTRACT'
                                                        ? 'bg-cyan-950 text-cyan-300 border border-cyan-500/40'
                                                        : 'bg-amber-950 text-amber-300 border border-amber-500/40'
                                                    }`}
                                            >
                                                {tmpl.cat === 'CONTRACT' ? 'ระเบียบพัสดุ' : 'ระเบียบการเงิน'}
                                            </span>
                                        </div>
                                        <div className="text-xs text-gray-400 mt-1">
                                            โครงสร้างอัตรา: {tmpl.unit_a} {tmpl.unit_b && `/ ${tmpl.unit_b}`}{' '}
                                            {tmpl.price && (
                                                <span className="text-amber-400 ml-2">แนะนำ: {tmpl.price} บ.</span>
                                            )}
                                        </div>
                                    </div>
                                    <Plus className="w-5 h-5 text-gray-500" />
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}