'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    ArrowLeft, Printer, Save, FileText, Building2, Users,
    Calendar, Store, Loader2, AlertCircle, RotateCcw,
    Layers, FileCheck2, Eye
} from 'lucide-react'
import { getActivityRequestById } from '../../../new/actions'

type ProcurementKind = 'BUY' | 'HIRE'
type VatMode = 'NONE' | 'INCLUDED' | 'EXCLUDED'
type FontNumeralMode = 'TH_NEW' | 'TH_IT9'
type DocTab = 1 | 2 | 3 | 4 | 5 | 6
type PrintScope = 'CURRENT' | 'ALL_6'
type InspectorMode = 'SINGLE' | 'COMMITTEE_3'

interface ProcItemRow {
    id: string
    name: string
    detail: string
    qty: number
    unit: string
    unitPrice: number
    total: number
}

interface NormalProcSettings {
    kind: ProcurementKind
    vatMode: VatMode
    includeAllGeneralExpenses: boolean
    // เลขที่เอกสาร
    reqReportDocNo: string
    resultDocNo: string
    poDocNo: string
    inspectDocNo: string
    announceFiscalYear: string
    // วันที่ (ISO yyyy-mm-dd)
    reqReportDate: string
    quotationDate: string
    resultDate: string
    announceDate: string
    poDate: string
    deliveryDate: string
    inspectDate: string
    // ข้อมูลผู้ขาย / ผู้รับจ้าง
    vendorName: string
    vendorTaxId: string
    vendorAddress: string
    vendorPhone: string
    quotationNo: string
    validityDays: number
    deliveryDays: number
    penaltyRatePercent: number
    // ผู้ลงนาม & คณะกรรมการ
    officerName: string
    officerPosition: string
    headSupplyName: string
    headSupplyPosition: string
    directorName: string
    inspectorMode: InspectorMode
    inspector1Name: string
    inspector1Position: string
    inspector2Name: string
    inspector2Position: string
    inspector3Name: string
    inspector3Position: string
    // รูปแบบเอกสาร
    reasonText: string
    logoUrl: string
    showLogo: boolean
    budgetSourceLabel: string
}

interface LoadedEmployeeCandidate {
    id: string
    empCode: string
    fullName: string
    position: string
    isDeputy: boolean
}

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙']
const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]

const DOC_TABS: { no: DocTab; short: string; title: string }[] = [
    { no: 1, short: '1. รายงานขอซื้อ/จ้าง', title: 'รายงานขอซื้อ/ขอจ้าง' },
    { no: 2, short: '2. ใบเสนอราคา', title: 'ใบเสนอราคา / สรุปข้อมูลผู้ขาย' },
    { no: 3, short: '3. รายงานผลพิจารณา', title: 'รายงานผลการพิจารณาและขออนุมัติสั่งซื้อ/จ้าง' },
    { no: 4, short: '4. ประกาศผู้ชนะ', title: 'ประกาศผู้ชนะการเสนอราคา' },
    { no: 5, short: '5. ใบสั่งซื้อ/จ้าง', title: 'ใบสั่งซื้อ / ใบสั่งจ้าง' },
    { no: 6, short: '6. ใบตรวจรับพัสดุ', title: 'ใบตรวจรับพัสดุ' }
]

function getLocalTodayIso(): string {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function addDaysIso(isoStr: string, delta: number): string {
    if (!isoStr) return getLocalTodayIso()
    const [y, m, d] = isoStr.split('-').map(Number)
    if (!y || !m || !d) return isoStr
    const dt = new Date(Date.UTC(y, m - 1, d + delta))
    return dt.toISOString().split('T')[0]
}

function formatNumeral(val: string | number | null | undefined, mode: FontNumeralMode): string {
    if (val === null || val === undefined) return ''
    const str = String(val)
    if (mode === 'TH_IT9') {
        return str.replace(/[0-9]/g, d => THAI_DIGITS[Number(d)])
    }
    return str.replace(/[๐-๙]/g, d => {
        const idx = THAI_DIGITS.indexOf(d)
        return idx >= 0 ? String(idx) : d
    })
}

function formatThaiFullDate(isoStr: string, mode: FontNumeralMode): string {
    if (!isoStr) return '....................'
    const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return formatNumeral(isoStr, mode)
    const yearBE = Number(m[1]) + 543
    const monthIdx = Number(m[2]) - 1
    const day = Number(m[3])
    if (monthIdx < 0 || monthIdx > 11) return formatNumeral(isoStr, mode)
    return formatNumeral(`${day} ${THAI_MONTHS[monthIdx]} ${yearBE}`, mode)
}

function formatMoney(val: number, mode: FontNumeralMode): string {
    const n = Number(val)
    const safe = Number.isFinite(n) ? n : 0
    return formatNumeral(
        safe.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        mode
    )
}

function numberToThaiBahtText(amount: number): string {
    if (!Number.isFinite(amount) || amount < 0) return '-'
    const fixed = amount.toFixed(2)
    const [intPart, decPart] = fixed.split('.')

    const digits = ['', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const positions = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน']

    const readUnderMillion = (chunk: string): string => {
        const val = Number(chunk)
        if (val === 0) return ''
        let out = ''
        const len = chunk.length
        for (let i = 0; i < len; i++) {
            const n = Number(chunk[i])
            const pos = len - i - 1
            if (n === 0) continue
            if (pos === 0 && n === 1 && val > 1) {
                out += 'เอ็ด'
            } else if (pos === 1 && n === 2) {
                out += 'ยี่'
            } else if (pos === 1 && n === 1) {
                out += ''
            } else {
                out += digits[n]
            }
            out += positions[pos]
        }
        return out
    }

    const readInt = (numStr: string): string => {
        const trimmed = numStr.replace(/^0+/, '') || '0'
        if (trimmed === '0') return 'ศูนย์'
        const chunks: string[] = []
        for (let i = trimmed.length; i > 0; i -= 6) {
            chunks.unshift(trimmed.slice(Math.max(0, i - 6), i))
        }
        return chunks
            .map((chunk, idx) => {
                const words = readUnderMillion(chunk)
                const suffix = idx < chunks.length - 1 ? 'ล้าน' : ''
                return words + suffix
            })
            .join('')
    }

    const bahtText = readInt(intPart)
    if (decPart === '00') return `${bahtText}บาทถ้วน`
    return `${bahtText}บาท${readUnderMillion(decPart)}สตางค์`
}

function getThaiFiscalYearStr(isoStr: string): string {
    const m = String(isoStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) {
        const d = new Date()
        return String((d.getMonth() >= 9 ? d.getFullYear() + 1 : d.getFullYear()) + 543)
    }
    const y = Number(m[1])
    const mo = Number(m[2])
    return String((mo >= 10 ? y + 1 : y) + 543)
}

function findCandidateByKeywords(
    candidates: LoadedEmployeeCandidate[],
    keywords: string[],
    excludeDeputy = false
): LoadedEmployeeCandidate | undefined {
    return candidates.find(c => {
        if (excludeDeputy && c.isDeputy) return false
        return keywords.some(kw => c.position.includes(kw))
    })
}

export default function NormalProcurementPage() {
    const params = useParams<{ id: string }>()
    const requestId = Array.isArray(params?.id) ? params.id[0] : (params?.id || '')
    const storageKey = requestId ? `niivaa_proc_normal_${requestId}` : ''

    const [isLoading, setIsLoading] = useState(true)
    const [errorMsg, setErrorMsg] = useState('')
    const [savedToast, setSavedToast] = useState('')

    const [loadedData, setLoadedData] = useState<any>(null)
    const [activeTab, setActiveTab] = useState<DocTab>(1)
    const [printScope, setPrintScope] = useState<PrintScope>('ALL_6')
    const [fontMode, setFontMode] = useState<FontNumeralMode>('TH_NEW')
    const [settings, setSettings] = useState<NormalProcSettings | null>(null)

    const buildDefaultSettings = useCallback((data: any): NormalProcSettings => {
        const req = data.req || {}
        const act = data.activity || {}
        const school = data.school || {}
        const schoolSettings = data.schoolSettings || {}
        const deptInfo = data.deptInfo || {}
        const candidates: LoadedEmployeeCandidate[] = data.employeeCandidates || []
        const rawExpenses: any[] = data.expenses || []

        const hasContractOnly =
            rawExpenses.length > 0 &&
            rawExpenses.every(e => String(e.expense_category || '').toUpperCase() === 'CONTRACT')
        const kind: ProcurementKind = hasContractOnly ? 'HIRE' : 'BUY'

        const baseDate = req.request_date || getLocalTodayIso()
        const fiscalYear = getThaiFiscalYearStr(baseDate)
        const docPrefix = String(
            schoolSettings.official_doc_prefix || deptInfo.doc_prefix || 'ศธ'
        ).trim()

        const officer =
            findCandidateByKeywords(candidates, ['เจ้าหน้าที่พัสดุ', 'งานพัสดุ', 'พัสดุ'], true) ||
            (data.employee
                ? {
                      fullName: `${data.employee.prefix || ''}${data.employee.first_name || ''} ${data.employee.last_name || ''}`.trim(),
                      position: data.employee.position_title || data.employee.role_name || 'เจ้าหน้าที่'
                  }
                : undefined)

        const headSupply = findCandidateByKeywords(
            candidates,
            ['หัวหน้าเจ้าหน้าที่พัสดุ', 'หัวหน้าเจ้าหน้าที่', 'หัวหน้างานพัสดุ'],
            true
        )

        const requesterName = data.employee
            ? `${data.employee.prefix || ''}${data.employee.first_name || ''} ${data.employee.last_name || ''}`.trim()
            : ''
        const requesterPos = data.employee?.position_title || data.employee?.role_name || 'ครู'

        const docLogo = String(schoolSettings.school_logo_url || schoolSettings.logo_url || school.logo_url || '').trim()
        const startDocDate = addDaysIso(baseDate, 1)
        const deliveryTarget = addDaysIso(startDocDate, 7)

        return {
            kind,
            vatMode: 'NONE',
            includeAllGeneralExpenses: false,
            reqReportDocNo: `${docPrefix} .../25${fiscalYear.slice(-2)}`,
            resultDocNo: `${docPrefix} .../25${fiscalYear.slice(-2)}`,
            poDocNo: `บส.${kind === 'HIRE' ? 'จ' : 'ซ'} 001/${fiscalYear}`,
            inspectDocNo: `ตร. 001/${fiscalYear}`,
            announceFiscalYear: fiscalYear,
            reqReportDate: startDocDate,
            quotationDate: startDocDate,
            resultDate: addDaysIso(startDocDate, 1),
            announceDate: addDaysIso(startDocDate, 1),
            poDate: addDaysIso(startDocDate, 1),
            deliveryDate: deliveryTarget,
            inspectDate: deliveryTarget,
            vendorName: '',
            vendorTaxId: '',
            vendorAddress: '',
            vendorPhone: '',
            quotationNo: '',
            validityDays: 30,
            deliveryDays: 7,
            penaltyRatePercent: kind === 'HIRE' ? 0.1 : 0.2,
            officerName: officer?.fullName || requesterName || '',
            officerPosition: officer?.position || requesterPos || 'เจ้าหน้าที่',
            headSupplyName: headSupply?.fullName || data.signers?.step4Name || '',
            headSupplyPosition: headSupply?.position || 'หัวหน้าเจ้าหน้าที่',
            directorName: data.signers?.step6Name || schoolSettings.director_name || '',
            inspectorMode: 'SINGLE',
            inspector1Name: requesterName || officer?.fullName || '',
            inspector1Position: requesterPos || 'ผู้ตรวจรับพัสดุ',
            inspector2Name: '',
            inspector2Position: 'กรรมการ',
            inspector3Name: '',
            inspector3Position: 'กรรมการ',
            reasonText: act.activity_name
                ? `เพื่อใช้ในการดำเนินกิจกรรม ${act.activity_name}`
                : 'เพื่อใช้ในราชการของสถานศึกษา',
            logoUrl: docLogo,
            showLogo: Boolean(docLogo),
            budgetSourceLabel: act.fund_type || 'เงินอุดหนุนรายหัว / งบประมาณสถานศึกษา'
        }
    }, [])

    useEffect(() => {
        if (!requestId) {
            setErrorMsg('ไม่พบรหัสคำขอ (requestId)')
            setIsLoading(false)
            return
        }

        let cancelled = false
        async function load() {
            setIsLoading(true)
            setErrorMsg('')
            try {
                const res = await getActivityRequestById(requestId)
                if (cancelled) return
                if (!res.success || !('data' in res) || !res.data) {
                    setErrorMsg(('error' in res && res.error) || 'ไม่พบข้อมูลคำขออนุมัติ')
                    return
                }

                setLoadedData(res.data)
                const defaults = buildDefaultSettings(res.data)

                let restored: Partial<NormalProcSettings> | null = null
                if (typeof window !== 'undefined' && storageKey) {
                    try {
                        const raw = localStorage.getItem(storageKey)
                        if (raw) restored = JSON.parse(raw)
                    } catch {
                        restored = null
                    }
                }

                setSettings(restored ? { ...defaults, ...restored } : defaults)
            } catch (err: any) {
                if (!cancelled) {
                    setErrorMsg(err?.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูล')
                }
            } finally {
                if (!cancelled) setIsLoading(false)
            }
        }
        load()
        return () => {
            cancelled = true
        }
    }, [requestId, storageKey, buildDefaultSettings])

    const updateField = <K extends keyof NormalProcSettings>(
        field: K,
        value: NormalProcSettings[K]
    ) => {
        setSettings(prev => (prev ? { ...prev, [field]: value } : prev))
    }

    const handleSaveLocal = () => {
        if (!settings || !storageKey) return
        try {
            localStorage.setItem(storageKey, JSON.stringify(settings))
            setSavedToast('บันทึกการตั้งค่าเอกสาร 6 ฉบับไว้ในเครื่องแล้ว')
            setTimeout(() => setSavedToast(''), 3000)
        } catch {
            alert('ไม่สามารถบันทึกค่าลงในเบราว์เซอร์ได้ (พื้นที่เก็บข้อมูลอาจเต็ม)')
        }
    }

    const handleResetDefaults = () => {
        if (!loadedData) return
        if (!confirm('ต้องการล้างค่าที่ปรับแก้และดึงค่าเริ่มต้นจากคำขอใหม่หรือไม่?')) return
        if (typeof window !== 'undefined' && storageKey) {
            localStorage.removeItem(storageKey)
        }
        setSettings(buildDefaultSettings(loadedData))
    }

    const handlePrint = (scope: PrintScope) => {
        setPrintScope(scope)
        setTimeout(() => {
            window.print()
        }, 180)
    }

    // แปลงรายการพัสดุ/จ้างเหมาจาก request_expense_items
    const items: ProcItemRow[] = useMemo(() => {
        if (!loadedData) return []
        const raw: any[] = loadedData.expenses || []
        const procurementOnly = raw.filter(
            e =>
                String(e.expense_type || '').toUpperCase() === 'MATERIAL' ||
                String(e.expense_category || '').toUpperCase() === 'CONTRACT'
        )
        const sourceRows =
            settings?.includeAllGeneralExpenses || procurementOnly.length === 0
                ? raw
                : procurementOnly

        return sourceRows.map((e, idx) => {
            const qtyA = Number(e.qty_a) || 0
            const hasQtyB = e.qty_b !== null && e.qty_b !== undefined && Number(e.qty_b) > 0
            const qty = hasQtyB ? qtyA * Number(e.qty_b) : qtyA
            const unitPrice = Number(e.unit_price) || 0
            const total = Number(e.total_price) || qty * unitPrice
            const detail = [
                e.brand ? `ยี่ห้อ ${e.brand}` : '',
                hasQtyB && e.unit_b ? `(${qtyA} ${e.unit_a || ''} x ${e.qty_b} ${e.unit_b})` : ''
            ]
                .filter(Boolean)
                .join(' ')

            return {
                id: String(e.id || idx),
                name: String(e.item_name || '-'),
                detail,
                qty: qty || 1,
                unit: String((hasQtyB ? e.unit_b : e.unit_a) || 'รายการ'),
                unitPrice,
                total
            }
        })
    }, [loadedData, settings?.includeAllGeneralExpenses])

    // คำนวณยอดเงิน & ภาษีมูลค่าเพิ่ม 7%
    const pricing = useMemo(() => {
        const rawSum = items.reduce((s, row) => s + (Number(row.total) || 0), 0)
        const fallbackSum = rawSum > 0 ? rawSum : Number(loadedData?.req?.requested_budget) || 0
        const mode = settings?.vatMode || 'NONE'

        if (mode === 'INCLUDED') {
            const base = fallbackSum / 1.07
            const vat = fallbackSum - base
            return { subTotal: base, vatAmount: vat, grandTotal: fallbackSum }
        }
        if (mode === 'EXCLUDED') {
            const vat = fallbackSum * 0.07
            return { subTotal: fallbackSum, vatAmount: vat, grandTotal: fallbackSum + vat }
        }
        return { subTotal: fallbackSum, vatAmount: 0, grandTotal: fallbackSum }
    }, [items, loadedData, settings?.vatMode])

    const fmt = (v: string | number | null | undefined) => formatNumeral(v, fontMode)
    const fmtDate = (iso: string) => formatThaiFullDate(iso, fontMode)
    const fmtMoney = (val: number) => formatMoney(val, fontMode)
    const sarabunFont =
        fontMode === 'TH_IT9'
            ? "'TH Sarabun IT๙', 'TH Sarabun New', sans-serif"
            : "'TH Sarabun New', 'Sarabun', sans-serif"

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center gap-2 font-bold">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>กำลังโหลดข้อมูลคำขอสำหรับจัดทำเอกสาร 6 ฉบับ...</span>
            </div>
        )
    }

    if (errorMsg || !loadedData || !settings) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white p-6 flex items-center justify-center">
                <div className="max-w-lg w-full bg-[#002B49] border border-red-500/50 rounded-2xl p-6 text-center space-y-4">
                    <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
                    <h1 className="text-lg font-bold text-white">ไม่สามารถเปิดหน้าตั้งค่ารายงานขอซื้อขอจ้างปกติได้</h1>
                    <p className="text-sm text-red-200">{errorMsg || 'ไม่พบข้อมูลคำขอ'}</p>
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                        <Link
                            href="/smartschool/procurement"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#008080] hover:bg-teal-600 text-xs font-bold text-white"
                        >
                            <ArrowLeft className="w-4 h-4" /> กลับศูนย์รวมคิวจัดซื้อจัดจ้าง
                        </Link>
                    </div>
                </div>
            </div>
        )
    }

    const req = loadedData.req || {}
    const activity = loadedData.activity || {}
    const school = loadedData.school || {}
    const schoolSettings = loadedData.schoolSettings || {}
    const candidates: LoadedEmployeeCandidate[] = loadedData.employeeCandidates || []

    const schoolName = String(schoolSettings.school_name || school.name || 'โรงเรียน...').trim()
    const districtProvince = [
        schoolSettings.district ? `อำเภอ${String(schoolSettings.district).replace(/^อำเภอ|^อ\./, '')}` : '',
        schoolSettings.province ? `จังหวัด${String(schoolSettings.province).replace(/^จังหวัด|^จ\./, '')}` : ''
    ]
        .filter(Boolean)
        .join(' ')
    const schoolLocationLine = [schoolName, schoolSettings.educational_service_area || districtProvince]
        .filter(Boolean)
        .join(' ')

    const actionWord = settings.kind === 'HIRE' ? 'จ้าง' : 'ซื้อ'
    const orderDocTitle = settings.kind === 'HIRE' ? 'ใบสั่งจ้าง' : 'ใบสั่งซื้อ'
    const vendorRole = settings.kind === 'HIRE' ? 'ผู้รับจ้าง' : 'ผู้ขาย'
    const grandTotalWords = numberToThaiBahtText(pricing.grandTotal)

    const shouldShowDoc = (no: DocTab) => {
        if (printScope === 'ALL_6') return true
        return activeTab === no
    }

    const renderDocHeaderMemo = (docNo: string, docDateIso: string, subject: string) => (
        <div className="mb-3">
            <div className="relative text-center mb-2">
                {settings.showLogo && settings.logoUrl && (
                    <img
                        src={settings.logoUrl}
                        alt="ตราโรงเรียน"
                        onError={e => {
                            e.currentTarget.style.display = 'none'
                        }}
                        className="w-14 h-14 object-contain absolute left-0 top-0"
                    />
                )}
                <div className="text-[22pt] font-bold leading-tight">บันทึกข้อความ</div>
            </div>
            <div className="text-[14pt] space-y-0.5 leading-snug">
                <div>
                    <span className="font-bold">ส่วนราชการ</span>&nbsp;&nbsp;{fmt(schoolLocationLine)}
                </div>
                <div className="grid grid-cols-2 gap-2">
                    <div>
                        <span className="font-bold">ที่</span>&nbsp;&nbsp;{fmt(docNo)}
                    </div>
                    <div>
                        <span className="font-bold">วันที่</span>&nbsp;&nbsp;{fmtDate(docDateIso)}
                    </div>
                </div>
                <div className="border-b border-black pb-1">
                    <span className="font-bold">เรื่อง</span>&nbsp;&nbsp;{fmt(subject)}
                </div>
            </div>
        </div>
    )

    const renderItemsTable = (showVatRows = true) => (
        <table className="w-full border-collapse border border-black text-[12.5pt] my-2">
            <thead>
                <tr className="font-bold bg-gray-100 text-center">
                    <th className="border border-black px-1.5 py-1 w-10">ที่</th>
                    <th className="border border-black px-2 py-1 text-left">รายการ</th>
                    <th className="border border-black px-1.5 py-1 w-16">จำนวน</th>
                    <th className="border border-black px-1.5 py-1 w-16">หน่วย</th>
                    <th className="border border-black px-2 py-1 w-24 text-right">ราคา/หน่วย</th>
                    <th className="border border-black px-2 py-1 w-28 text-right">จำนวนเงิน (บาท)</th>
                </tr>
            </thead>
            <tbody>
                {items.length === 0 ? (
                    <tr>
                        <td colSpan={6} className="border border-black px-2 py-3 text-center text-gray-600">
                            ไม่มีรายการพัสดุ/จ้างเหมา (ใช้วงเงินรวมตามคำขอ {fmtMoney(pricing.grandTotal)} บาท)
                        </td>
                    </tr>
                ) : (
                    items.map((row, idx) => (
                        <tr key={row.id}>
                            <td className="border border-black px-1.5 py-1 text-center align-top">
                                {fmt(idx + 1)}
                            </td>
                            <td className="border border-black px-2 py-1 align-top">
                                <div>{fmt(row.name)}</div>
                                {row.detail && (
                                    <div className="text-[11pt] text-gray-700">{fmt(row.detail)}</div>
                                )}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center align-top">
                                {fmt(row.qty)}
                            </td>
                            <td className="border border-black px-1.5 py-1 text-center align-top">
                                {fmt(row.unit)}
                            </td>
                            <td className="border border-black px-2 py-1 text-right align-top">
                                {fmtMoney(row.unitPrice)}
                            </td>
                            <td className="border border-black px-2 py-1 text-right align-top">
                                {fmtMoney(row.total)}
                            </td>
                        </tr>
                    ))
                )}

                {showVatRows && settings.vatMode !== 'NONE' && (
                    <>
                        <tr>
                            <td colSpan={5} className="border border-black px-2 py-1 text-right font-bold">
                                รวมเป็นเงินก่อนภาษีมูลค่าเพิ่ม
                            </td>
                            <td className="border border-black px-2 py-1 text-right">
                                {fmtMoney(pricing.subTotal)}
                            </td>
                        </tr>
                        <tr>
                            <td colSpan={5} className="border border-black px-2 py-1 text-right font-bold">
                                ภาษีมูลค่าเพิ่ม {fmt('7')}%
                            </td>
                            <td className="border border-black px-2 py-1 text-right">
                                {fmtMoney(pricing.vatAmount)}
                            </td>
                        </tr>
                    </>
                )}

                <tr className="font-bold bg-gray-50">
                    <td colSpan={4} className="border border-black px-2 py-1 text-left">
                        ({grandTotalWords})
                    </td>
                    <td className="border border-black px-2 py-1 text-right">รวมทั้งสิ้น</td>
                    <td className="border border-black px-2 py-1 text-right">
                        {fmtMoney(pricing.grandTotal)}
                    </td>
                </tr>
            </tbody>
        </table>
    )

    const renderInspectorLines = () => {
        if (settings.inspectorMode === 'SINGLE') {
            return (
                <div>
                    {fmt(settings.inspector1Name || '........................................')}&nbsp;&nbsp;
                    ตำแหน่ง {fmt(settings.inspector1Position || '....................')}&nbsp;&nbsp;ผู้ตรวจรับพัสดุ
                </div>
            )
        }
        return (
            <div className="space-y-0.5 pl-4">
                <div>{fmt('1.')} {fmt(settings.inspector1Name || '................................')} ตำแหน่ง {fmt(settings.inspector1Position || '............')} ประธานกรรมการ</div>
                <div>{fmt('2.')} {fmt(settings.inspector2Name || '................................')} ตำแหน่ง {fmt(settings.inspector2Position || '............')} กรรมการ</div>
                <div>{fmt('3.')} {fmt(settings.inspector3Name || '................................')} ตำแหน่ง {fmt(settings.inspector3Position || '............')} กรรมการ</div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white pb-16 print:bg-white print:p-0 print:m-0">
            <style>{`
                @page {
                    size: A4 portrait;
                    margin: 1.2cm 1.4cm;
                }
                @media print {
                    html, body {
                        background: #ffffff !important;
                        color: #000000 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    .no-print {
                        display: none !important;
                    }
                    .proc-doc-sheet {
                        width: 100% !important;
                        max-width: none !important;
                        min-height: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                        border: none !important;
                    }
                    .proc-doc-page-break {
                        break-before: page !important;
                        page-break-before: always !important;
                    }
                    .proc-doc-hide-on-single {
                        display: none !important;
                    }
                    tr {
                        break-inside: avoid !important;
                    }
                }
            `}</style>

            {/* Navbar ด้านบน */}
            <nav className="sticky top-0 z-40 border-b border-teal-500/35 bg-[#071324]/95 backdrop-blur px-4 md:px-6 py-3 no-print">
                <div className="max-w-[1560px] mx-auto flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <Link
                            href="/smartschool/procurement"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-xs font-bold text-teal-200 shrink-0"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> ศูนย์คิวจัดซื้อ
                        </Link>
                        <Link
                            href={`/smartschool/planning/requests/${requestId}`}
                            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1528] hover:bg-gray-800 border border-gray-600 text-xs font-bold text-gray-200 shrink-0"
                        >
                            <Eye className="w-3.5 h-3.5" /> ดูบันทึกขออนุญาต
                        </Link>
                        <div className="min-w-0">
                            <h1 className="text-sm md:text-base font-bold text-[#98FB98] truncate flex items-center gap-1.5">
                                <FileCheck2 className="w-4 h-4 shrink-0" />
                                ตั้งค่ารายงานขอซื้อขอจ้างปกติ (6 เอกสาร)
                            </h1>
                            <div className="text-[11px] text-teal-300 truncate">
                                {req.request_no ? `เลขที่คำขอ ${req.request_no} • ` : ''}
                                {activity.activity_name || '-'} ({fmtMoney(pricing.grandTotal)} บาท)
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-lg bg-[#0B1528] p-0.5 border border-amber-400/40 text-xs">
                            <button
                                type="button"
                                onClick={() => setFontMode('TH_NEW')}
                                className={`px-2.5 py-1 rounded font-bold transition ${
                                    fontMode === 'TH_NEW' ? 'bg-amber-400 text-slate-950' : 'text-gray-300 hover:text-white'
                                }`}
                            >
                                อารบิก (1 2)
                            </button>
                            <button
                                type="button"
                                onClick={() => setFontMode('TH_IT9')}
                                className={`px-2.5 py-1 rounded font-bold transition ${
                                    fontMode === 'TH_IT9' ? 'bg-amber-400 text-slate-950' : 'text-gray-300 hover:text-white'
                                }`}
                            >
                                เลขไทย (๑ ๒)
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleSaveLocal}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#008080] hover:bg-teal-600 border border-[#98FB98]/50 text-xs font-bold text-white transition"
                        >
                            <Save className="w-4 h-4" /> บันทึกค่าที่ตั้ง
                        </button>

                        <button
                            type="button"
                            onClick={() => handlePrint('CURRENT')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-cyan-400/50 text-xs font-bold text-cyan-200 transition"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ฉบับนี้
                        </button>

                        <button
                            type="button"
                            onClick={() => handlePrint('ALL_6')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-105 text-xs font-black text-slate-950 shadow transition"
                        >
                            <Layers className="w-4 h-4" /> พิมพ์รวม 6 เอกสาร PDF
                        </button>
                    </div>
                </div>
            </nav>

            {savedToast && (
                <div className="max-w-[1560px] mx-auto px-4 md:px-6 pt-3 no-print">
                    <div className="bg-emerald-950/90 border border-[#98FB98]/60 text-[#98FB98] text-xs font-bold px-4 py-2 rounded-xl">
                        {savedToast}
                    </div>
                </div>
            )}

            <div className="max-w-[1560px] mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start print:block print:p-0 print:max-w-none">
                {/* แผงตั้งค่าฝั่งซ้าย */}
                <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1 text-xs no-print">
                    {/* 1. ลักษณะงาน & ภาษี */}
                    <div className="bg-[#002B49]/90 border border-teal-500/40 rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                <Building2 className="w-4 h-4" /> 1. ข้อมูลหลัก &amp; ภาษี
                            </h2>
                            <button
                                type="button"
                                onClick={handleResetDefaults}
                                className="inline-flex items-center gap-1 text-[11px] text-gray-300 hover:text-amber-300"
                            >
                                <RotateCcw className="w-3 h-3" /> คืนค่าเริ่มต้น
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => updateField('kind', 'BUY')}
                                className={`py-2 rounded-lg border font-bold ${
                                    settings.kind === 'BUY'
                                        ? 'bg-teal-900 border-[#98FB98] text-[#98FB98]'
                                        : 'bg-[#0B1528] border-gray-700 text-gray-300'
                                }`}
                            >
                                จัดซื้อ (พัสดุ)
                            </button>
                            <button
                                type="button"
                                onClick={() => updateField('kind', 'HIRE')}
                                className={`py-2 rounded-lg border font-bold ${
                                    settings.kind === 'HIRE'
                                        ? 'bg-cyan-900 border-cyan-300 text-cyan-200'
                                        : 'bg-[#0B1528] border-gray-700 text-gray-300'
                                }`}
                            >
                                จัดจ้าง (เหมา/บริการ)
                            </button>
                        </div>

                        <div>
                            <label className="text-gray-300 block mb-1">การคิดภาษีมูลค่าเพิ่ม (VAT 7%)</label>
                            <select
                                value={settings.vatMode}
                                onChange={e => updateField('vatMode', e.target.value as VatMode)}
                                className="w-full bg-[#0B1528] border border-teal-500/40 rounded-lg px-3 py-2 text-white font-bold"
                            >
                                <option value="NONE">ไม่มี VAT (ร้านค้าไม่จดทะเบียนภาษีมูลค่าเพิ่ม)</option>
                                <option value="INCLUDED">ราคารวม VAT 7% แล้ว (ถอดฐานภาษี)</option>
                                <option value="EXCLUDED">ราคายังไม่รวม VAT (บวกเพิ่ม 7%)</option>
                            </select>
                        </div>

                        <label className="flex items-center gap-2 cursor-pointer text-teal-200">
                            <input
                                type="checkbox"
                                checked={settings.includeAllGeneralExpenses}
                                onChange={e => updateField('includeAllGeneralExpenses', e.target.checked)}
                                className="accent-teal-400"
                            />
                            <span>ดึงรายการค่าใช้จ่ายอื่น (ตาราง 5) มารวมด้วย</span>
                        </label>

                        <div>
                            <label className="text-gray-300 block mb-1">เหตุผลความจำเป็นในการขอ{actionWord}</label>
                            <textarea
                                rows={2}
                                value={settings.reasonText}
                                onChange={e => updateField('reasonText', e.target.value)}
                                className="w-full bg-[#0B1528] border border-teal-500/40 rounded-lg px-3 py-2 text-white resize-none"
                            />
                        </div>

                        <div>
                            <label className="text-gray-300 block mb-1">แหล่งเงิน / ประเภทงบประมาณ</label>
                            <input
                                type="text"
                                value={settings.budgetSourceLabel}
                                onChange={e => updateField('budgetSourceLabel', e.target.value)}
                                className="w-full bg-[#0B1528] border border-teal-500/40 rounded-lg px-3 py-1.5 text-white"
                            />
                        </div>
                    </div>

                    {/* 2. เลขที่เอกสารและวันที่ */}
                    <div className="bg-[#002B49]/90 border border-teal-500/40 rounded-2xl p-4 space-y-3">
                        <h2 className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                            <Calendar className="w-4 h-4" /> 2. เลขที่และวันที่เอกสารทั้ง 6 ฉบับ
                        </h2>

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="text-gray-300 block mb-1">ที่ (รายงานขอ{actionWord})</label>
                                <input
                                    type="text"
                                    value={settings.reqReportDocNo}
                                    onChange={e => updateField('reqReportDocNo', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่รายงานขอ{actionWord}</label>
                                <input
                                    type="date"
                                    value={settings.reqReportDate}
                                    onChange={e => updateField('reqReportDate', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1.5 text-white"
                                />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ที่ (รายงานผลฯ)</label>
                                <input
                                    type="text"
                                    value={settings.resultDocNo}
                                    onChange={e => updateField('resultDocNo', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่รายงานผล/ประกาศ</label>
                                <input
                                    type="date"
                                    value={settings.resultDate}
                                    onChange={e => {
                                        updateField('resultDate', e.target.value)
                                        updateField('announceDate', e.target.value)
                                    }}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1.5 text-white"
                                />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">เลขที่{orderDocTitle}</label>
                                <input
                                    type="text"
                                    value={settings.poDocNo}
                                    onChange={e => updateField('poDocNo', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่{orderDocTitle}</label>
                                <input
                                    type="date"
                                    value={settings.poDate}
                                    onChange={e => updateField('poDate', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1.5 text-white"
                                />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">เลขที่ใบตรวจรับ</label>
                                <input
                                    type="text"
                                    value={settings.inspectDocNo}
                                    onChange={e => updateField('inspectDocNo', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่ส่งมอบ / ตรวจรับ</label>
                                <input
                                    type="date"
                                    value={settings.inspectDate}
                                    onChange={e => {
                                        updateField('inspectDate', e.target.value)
                                        updateField('deliveryDate', e.target.value)
                                    }}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1.5 text-white"
                                />
                            </div>
                        </div>
                    </div>

                    {/* 3. ข้อมูลผู้ขาย / ผู้รับจ้าง */}
                    <div className="bg-[#002B49]/90 border border-teal-500/40 rounded-2xl p-4 space-y-2.5">
                        <h2 className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                            <Store className="w-4 h-4" /> 3. ข้อมูล{vendorRole} &amp; ใบเสนอราคา
                        </h2>

                        <input
                            type="text"
                            placeholder={`ชื่อร้านค้า / บริษัท (${vendorRole})`}
                            value={settings.vendorName}
                            onChange={e => updateField('vendorName', e.target.value)}
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-1.5 text-white"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="เลขผู้เสียภาษี 13 หลัก"
                                value={settings.vendorTaxId}
                                onChange={e => updateField('vendorTaxId', e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white font-mono"
                            />
                            <input
                                type="text"
                                placeholder="เบอร์โทรศัพท์"
                                value={settings.vendorPhone}
                                onChange={e => updateField('vendorPhone', e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            />
                        </div>
                        <textarea
                            rows={2}
                            placeholder={`ที่อยู่${vendorRole}`}
                            value={settings.vendorAddress}
                            onChange={e => updateField('vendorAddress', e.target.value)}
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-1.5 text-white resize-none"
                        />
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="text-gray-400 block mb-0.5 text-[11px]">เลขใบเสนอราคา</label>
                                <input
                                    type="text"
                                    value={settings.quotationNo}
                                    onChange={e => updateField('quotationNo', e.target.value)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5 text-[11px]">ส่งมอบ (วัน)</label>
                                <input
                                    type="number"
                                    min={1}
                                    value={settings.deliveryDays}
                                    onChange={e => updateField('deliveryDays', Number(e.target.value) || 1)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1 text-white text-center"
                                />
                            </div>
                            <div>
                                <label className="text-gray-400 block mb-0.5 text-[11px]">ค่าปรับ (%/วัน)</label>
                                <input
                                    type="number"
                                    step={0.05}
                                    min={0}
                                    value={settings.penaltyRatePercent}
                                    onChange={e => updateField('penaltyRatePercent', Number(e.target.value) || 0)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2 py-1 text-white text-center"
                                />
                            </div>
                        </div>
                    </div>

                    {/* 4. ผู้ลงนาม & คณะกรรมการตรวจรับ */}
                    <div className="bg-[#002B49]/90 border border-teal-500/40 rounded-2xl p-4 space-y-2.5">
                        <h2 className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                            <Users className="w-4 h-4" /> 4. ผู้ลงนาม &amp; ผู้ตรวจรับพัสดุ
                        </h2>

                        <datalist id="proc-emp-list">
                            {candidates.map(c => (
                                <option key={c.id} value={c.fullName}>
                                    {c.position}
                                </option>
                            ))}
                        </datalist>

                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                list="proc-emp-list"
                                placeholder="ชื่อเจ้าหน้าที่พัสดุ"
                                value={settings.officerName}
                                onChange={e => updateField('officerName', e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            />
                            <input
                                type="text"
                                list="proc-emp-list"
                                placeholder="หัวหน้าเจ้าหน้าที่"
                                value={settings.headSupplyName}
                                onChange={e => updateField('headSupplyName', e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            />
                        </div>
                        <input
                            type="text"
                            list="proc-emp-list"
                            placeholder="ผู้อำนวยการโรงเรียน"
                            value={settings.directorName}
                            onChange={e => updateField('directorName', e.target.value)}
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                        />

                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => updateField('inspectorMode', 'SINGLE')}
                                className={`py-1.5 rounded-lg border font-bold ${
                                    settings.inspectorMode === 'SINGLE'
                                        ? 'bg-emerald-950 border-[#98FB98] text-[#98FB98]'
                                        : 'bg-[#0B1528] border-gray-700 text-gray-300'
                                }`}
                            >
                                ผู้ตรวจรับ 1 คน
                            </button>
                            <button
                                type="button"
                                onClick={() => updateField('inspectorMode', 'COMMITTEE_3')}
                                className={`py-1.5 rounded-lg border font-bold ${
                                    settings.inspectorMode === 'COMMITTEE_3'
                                        ? 'bg-emerald-950 border-[#98FB98] text-[#98FB98]'
                                        : 'bg-[#0B1528] border-gray-700 text-gray-300'
                                }`}
                            >
                                คณะกรรมการ 3 คน
                            </button>
                        </div>

                        <div className="space-y-1.5">
                            <input
                                type="text"
                                list="proc-emp-list"
                                placeholder={settings.inspectorMode === 'SINGLE' ? 'ชื่อผู้ตรวจรับพัสดุ' : 'ประธานกรรมการ'}
                                value={settings.inspector1Name}
                                onChange={e => updateField('inspector1Name', e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                            />
                            {settings.inspectorMode === 'COMMITTEE_3' && (
                                <>
                                    <input
                                        type="text"
                                        list="proc-emp-list"
                                        placeholder="กรรมการคนที่ 2"
                                        value={settings.inspector2Name}
                                        onChange={e => updateField('inspector2Name', e.target.value)}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                    />
                                    <input
                                        type="text"
                                        list="proc-emp-list"
                                        placeholder="กรรมการคนที่ 3"
                                        value={settings.inspector3Name}
                                        onChange={e => updateField('inspector3Name', e.target.value)}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                    />
                                </>
                            )}
                        </div>
                    </div>
                </aside>

                {/* พื้นที่พรีวิวเอกสาร A4 ฝั่งขวา */}
                <section className="lg:col-span-8 space-y-4 print:w-full print:space-y-0">
                    {/* แถบเลือกดูทีละเอกสาร */}
                    <div className="flex flex-wrap gap-1.5 bg-[#002B49]/80 border border-teal-500/35 p-2 rounded-2xl text-xs no-print">
                        {DOC_TABS.map(tab => (
                            <button
                                key={tab.no}
                                type="button"
                                onClick={() => setActiveTab(tab.no)}
                                className={`px-3 py-2 rounded-xl font-bold border transition inline-flex items-center gap-1.5 ${
                                    activeTab === tab.no
                                        ? 'bg-[#008080] border-[#98FB98] text-white shadow'
                                        : 'bg-[#0B1528] border-transparent text-teal-200 hover:border-teal-500/50'
                                }`}
                            >
                                <FileText className="w-3.5 h-3.5" />
                                {tab.short}
                            </button>
                        ))}
                    </div>

                    <div className="overflow-x-auto space-y-6 print:overflow-visible print:space-y-0">
                        {/* เอกสารที่ 1: รายงานขอซื้อ/ขอจ้าง */}
                        <article
                            className={`proc-doc-sheet bg-white text-black shadow-2xl mx-auto p-[1.5cm] w-full max-w-[210mm] min-h-[297mm] leading-relaxed ${
                                activeTab !== 1 ? 'hidden print:block' : ''
                            } ${!shouldShowDoc(1) ? 'proc-doc-hide-on-single' : ''}`}
                            style={{ fontFamily: sarabunFont, fontSize: '14.5pt' }}
                        >
                            {renderDocHeaderMemo(
                                settings.reqReportDocNo,
                                settings.reqReportDate,
                                `รายงานขอ${actionWord}พัสดุโดยวิธีเฉพาะเจาะจง`
                            )}

                            <div className="space-y-2 text-justify">
                                <div><span className="font-bold">เรียน</span>&nbsp;&nbsp;ผู้อำนวยการ{fmt(schoolName)}</div>
                                <p className="indent-12">
                                    ด้วย {fmt(schoolName)} มีความจำเป็นต้องดำเนินการ{actionWord}พัสดุ {fmt(settings.reasonText)}
                                    {' '}โดยใช้เงินจาก{fmt(settings.budgetSourceLabel)}
                                    {req.request_no ? ` อ้างอิงบันทึกขออนุญาตเลขที่ ${fmt(req.request_no)}` : ''}
                                    {' '}ตามรายการและรายละเอียดดังต่อไปนี้
                                </p>

                                {renderItemsTable(settings.vatMode !== 'NONE')}

                                <div className="space-y-1 indent-8">
                                    <div>
                                        <span className="font-bold">{fmt('1.')} เหตุผลและความจำเป็น:</span> {fmt(settings.reasonText)}
                                    </div>
                                    <div>
                                        <span className="font-bold">{fmt('2.')} วงเงินที่จะ{actionWord}:</span>{' '}
                                        เป็นเงิน {fmtMoney(pricing.grandTotal)} บาท ({grandTotalWords})
                                    </div>
                                    <div>
                                        <span className="font-bold">{fmt('3.')} กำหนดเวลาที่ต้องการใช้พัสดุ:</span>{' '}
                                        ภายใน {fmt(settings.deliveryDays)} วัน นับถัดจากวันลงนามใน{orderDocTitle}
                                    </div>
                                    <div>
                                        <span className="font-bold">{fmt('4.')} วิธีที่จะ{actionWord}และเหตุผล:</span>{' '}
                                        ดำเนินการโดยวิธีเฉพาะเจาะจง ตามพระราชบัญญัติการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. {fmt('2560')}
                                        {' '}และระเบียบกระทรวงการคลังว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. {fmt('2560')}
                                    </div>
                                    <div>
                                        <span className="font-bold">{fmt('5.')} การแต่งตั้งผู้ตรวจรับพัสดุ:</span>{' '}
                                        ขอเสนอแต่งตั้งบุคคลดังต่อไปนี้เป็นผู้ตรวจรับพัสดุ
                                    </div>
                                </div>
                                <div className="pl-12">{renderInspectorLines()}</div>

                                <p className="indent-12 pt-1">
                                    จึงเรียนมาเพื่อโปรดพิจารณาให้ความเห็นชอบรายงานขอ{actionWord} และอนุมัติแต่งตั้งผู้ตรวจรับพัสดุดังกล่าวข้างต้น
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-6 mt-10 text-center text-[13.5pt]">
                                <div className="space-y-1">
                                    <div>ลงชื่อ................................................เจ้าหน้าที่</div>
                                    <div>({fmt(settings.officerName || '................................')})</div>
                                    <div>ตำแหน่ง {fmt(settings.officerPosition)}</div>
                                </div>
                                <div className="space-y-1">
                                    <div>ลงชื่อ................................................หัวหน้าเจ้าหน้าที่</div>
                                    <div>({fmt(settings.headSupplyName || '................................')})</div>
                                    <div>ตำแหน่ง {fmt(settings.headSupplyPosition)}</div>
                                </div>
                            </div>

                            <div className="mt-8 text-center text-[14pt] space-y-1">
                                <div className="font-bold">เห็นชอบ / อนุมัติ</div>
                                <div className="pt-4">ลงชื่อ................................................</div>
                                <div>({fmt(settings.directorName || '................................')})</div>
                                <div>ผู้อำนวยการ{fmt(schoolName)}</div>
                                <div>วันที่ {fmtDate(settings.reqReportDate)}</div>
                            </div>
                        </article>

                        {/* เอกสารที่ 2: ใบเสนอราคา / สรุปข้อมูลผู้ขาย */}
                        <article
                            className={`proc-doc-sheet bg-white text-black shadow-2xl mx-auto p-[1.5cm] w-full max-w-[210mm] min-h-[297mm] leading-relaxed ${
                                activeTab !== 2 ? 'hidden print:block' : ''
                            } ${shouldShowDoc(2) ? (printScope === 'ALL_6' ? 'proc-doc-page-break' : '') : 'proc-doc-hide-on-single'}`}
                            style={{ fontFamily: sarabunFont, fontSize: '14.5pt' }}
                        >
                            <div className="text-center border-b-2 border-black pb-2 mb-4">
                                <div className="text-[20pt] font-bold">ใบเสนอราคา</div>
                                <div className="text-[13pt]">(เอกสารประกอบการจัด{actionWord}โดยวิธีเฉพาะเจาะจง)</div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 text-[13.5pt] mb-4">
                                <div className="space-y-0.5">
                                    <div><span className="font-bold">ชื่อ{vendorRole}:</span> {fmt(settings.vendorName || '........................................')}</div>
                                    <div><span className="font-bold">ที่อยู่:</span> {fmt(settings.vendorAddress || '........................................')}</div>
                                    <div><span className="font-bold">เลขประจำตัวผู้เสียภาษี:</span> {fmt(settings.vendorTaxId || '-')}</div>
                                    <div><span className="font-bold">โทรศัพท์:</span> {fmt(settings.vendorPhone || '-')}</div>
                                </div>
                                <div className="space-y-0.5 text-right">
                                    <div><span className="font-bold">เลขที่ใบเสนอราคา:</span> {fmt(settings.quotationNo || '-')}</div>
                                    <div><span className="font-bold">วันที่:</span> {fmtDate(settings.quotationDate)}</div>
                                    <div><span className="font-bold">กำหนดยืนราคา:</span> {fmt(settings.validityDays)} วัน</div>
                                    <div><span className="font-bold">กำหนดส่งมอบ:</span> {fmt(settings.deliveryDays)} วัน</div>
                                </div>
                            </div>

                            <div className="mb-2">
                                <span className="font-bold">เรียน</span>&nbsp;&nbsp;ผู้อำนวยการ{fmt(schoolName)}
                            </div>
                            <p className="indent-12 mb-2">
                                ข้าพเจ้า {fmt(settings.vendorName || '........................................')} ขอเสนอราคาเพื่อ{actionWord}รายการพัสดุดังต่อไปนี้
                                {' '}ซึ่งเป็นราคาที่กำหนดยืนราคาภายใน {fmt(settings.validityDays)} วัน และพร้อมส่งมอบงานภายใน {fmt(settings.deliveryDays)} วัน
                            </p>

                            {renderItemsTable(settings.vatMode !== 'NONE')}

                            <div className="mt-16 grid grid-cols-2 gap-8 text-center text-[13.5pt]">
                                <div>
                                    <div className="font-bold mb-6">ผู้รับใบเสนอราคา</div>
                                    <div>ลงชื่อ................................................</div>
                                    <div>({fmt(settings.officerName || '................................')})</div>
                                    <div>เจ้าหน้าที่</div>
                                </div>
                                <div>
                                    <div className="font-bold mb-6">ผู้เสนอราคา / {vendorRole}</div>
                                    <div>ลงชื่อ................................................</div>
                                    <div>({fmt(settings.vendorName || '................................')})</div>
                                    <div>วันที่ {fmtDate(settings.quotationDate)}</div>
                                </div>
                            </div>
                        </article>

                        {/* เอกสารที่ 3: รายงานผลการพิจารณาและขออนุมัติสั่งซื้อ/สั่งจ้าง */}
                        <article
                            className={`proc-doc-sheet bg-white text-black shadow-2xl mx-auto p-[1.5cm] w-full max-w-[210mm] min-h-[297mm] leading-relaxed ${
                                activeTab !== 3 ? 'hidden print:block' : ''
                            } ${shouldShowDoc(3) ? (printScope === 'ALL_6' ? 'proc-doc-page-break' : '') : 'proc-doc-hide-on-single'}`}
                            style={{ fontFamily: sarabunFont, fontSize: '14.5pt' }}
                        >
                            {renderDocHeaderMemo(
                                settings.resultDocNo,
                                settings.resultDate,
                                `รายงานผลการพิจารณาและขออนุมัติสั่ง${actionWord}`
                            )}

                            <div className="space-y-2 text-justify">
                                <div><span className="font-bold">เรียน</span>&nbsp;&nbsp;ผู้อำนวยการ{fmt(schoolName)}</div>
                                <p className="indent-12">
                                    ตามที่ {fmt(schoolName)} ได้เห็นชอบให้ดำเนินการ{actionWord}พัสดุ {fmt(settings.reasonText)}
                                    {' '}โดยวิธีเฉพาะเจาะจง วงเงินงบประมาณ {fmtMoney(pricing.grandTotal)} บาท ({grandTotalWords})
                                    {' '}ตามรายงานขอ{actionWord} ที่ {fmt(settings.reqReportDocNo)} ลงวันที่ {fmtDate(settings.reqReportDate)} นั้น
                                </p>
                                <p className="indent-12">
                                    เจ้าหน้าที่ได้เจรจาตกลงราคากับ {fmt(settings.vendorName || '........................................')}
                                    {' '}ซึ่งเป็นผู้ประกอบการที่มีคุณสมบัติครบถ้วน และเสนอราคาเป็นเงินทั้งสิ้น{' '}
                                    <span className="font-bold">{fmtMoney(pricing.grandTotal)} บาท</span> ({grandTotalWords})
                                    {' '}ไม่เกินวงเงินงบประมาณที่ได้รับจัดสรร และเห็นว่าเหมาะสมกับราคาท้องตลาด จึงขอเสนอผลการพิจารณา ดังนี้
                                </p>

                                <table className="w-full border-collapse border border-black text-[13pt] my-3">
                                    <thead>
                                        <tr className="bg-gray-100 font-bold text-center">
                                            <th className="border border-black px-2 py-1 w-12">ลำดับ</th>
                                            <th className="border border-black px-2 py-1 text-left">รายชื่อผู้เสนอราคา</th>
                                            <th className="border border-black px-2 py-1 w-32 text-right">ราคาที่เสนอ (บาท)</th>
                                            <th className="border border-black px-2 py-1 w-32">ผลการพิจารณา</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td className="border border-black px-2 py-1.5 text-center">{fmt(1)}</td>
                                            <td className="border border-black px-2 py-1.5">{fmt(settings.vendorName || '........................................')}</td>
                                            <td className="border border-black px-2 py-1.5 text-right">{fmtMoney(pricing.grandTotal)}</td>
                                            <td className="border border-black px-2 py-1.5 text-center font-bold">ผ่าน / เห็นควรรับราคา</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <p className="indent-12">
                                    จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติสั่ง{actionWord}จาก {fmt(settings.vendorName || '........................................')}
                                    {' '}ในวงเงิน {fmtMoney(pricing.grandTotal)} บาท ({grandTotalWords})
                                </p>
                            </div>

                            <div className="grid grid-cols-2 gap-6 mt-12 text-center text-[13.5pt]">
                                <div className="space-y-1">
                                    <div>ลงชื่อ................................................เจ้าหน้าที่</div>
                                    <div>({fmt(settings.officerName || '................................')})</div>
                                    <div>ตำแหน่ง {fmt(settings.officerPosition)}</div>
                                </div>
                                <div className="space-y-1">
                                    <div>ลงชื่อ................................................หัวหน้าเจ้าหน้าที่</div>
                                    <div>({fmt(settings.headSupplyName || '................................')})</div>
                                    <div>ตำแหน่ง {fmt(settings.headSupplyPosition)}</div>
                                </div>
                            </div>

                            <div className="mt-10 text-center text-[14pt] space-y-1">
                                <div className="font-bold">อนุมัติ</div>
                                <div className="pt-4">ลงชื่อ................................................</div>
                                <div>({fmt(settings.directorName || '................................')})</div>
                                <div>ผู้อำนวยการ{fmt(schoolName)}</div>
                                <div>วันที่ {fmtDate(settings.resultDate)}</div>
                            </div>
                        </article>

                        {/* เอกสารที่ 4: ประกาศผู้ชนะการเสนอราคา */}
                        <article
                            className={`proc-doc-sheet bg-white text-black shadow-2xl mx-auto p-[1.8cm] w-full max-w-[210mm] min-h-[297mm] leading-relaxed ${
                                activeTab !== 4 ? 'hidden print:block' : ''
                            } ${shouldShowDoc(4) ? (printScope === 'ALL_6' ? 'proc-doc-page-break' : '') : 'proc-doc-hide-on-single'}`}
                            style={{ fontFamily: sarabunFont, fontSize: '15pt' }}
                        >
                            <div className="text-center mb-6 space-y-1">
                                {settings.showLogo && settings.logoUrl && (
                                    <img
                                        src={settings.logoUrl}
                                        alt="ตราโรงเรียน"
                                        onError={e => {
                                            e.currentTarget.style.display = 'none'
                                        }}
                                        className="w-16 h-16 object-contain mx-auto mb-2"
                                    />
                                )}
                                <div className="text-[18pt] font-bold">ประกาศ{fmt(schoolName)}</div>
                                <div className="text-[15.5pt] font-bold">
                                    เรื่อง ประกาศผู้ชนะการเสนอราคา {actionWord}พัสดุ {fmt(activity.activity_name || '')}
                                </div>
                                <div className="text-[15.5pt] font-bold">โดยวิธีเฉพาะเจาะจง</div>
                                <div className="border-b-2 border-black w-48 mx-auto pt-2" />
                            </div>

                            <div className="space-y-4 text-justify">
                                <p className="indent-12">
                                    ตามที่ {fmt(schoolName)} ได้มีโครงการ{actionWord}พัสดุ {fmt(settings.reasonText)} โดยวิธีเฉพาะเจาะจง นั้น
                                </p>
                                <p className="indent-12">
                                    การ{actionWord}ดังกล่าว ผู้ได้รับการคัดเลือก ได้แก่{' '}
                                    <span className="font-bold">{fmt(settings.vendorName || '........................................')}</span>
                                    {' '}โดยเสนอราคา เป็นเงินทั้งสิ้น{' '}
                                    <span className="font-bold">{fmtMoney(pricing.grandTotal)} บาท</span> ({grandTotalWords})
                                    {settings.vatMode === 'NONE'
                                        ? ' ซึ่งเป็นราคาที่รวมค่าใช้จ่ายอื่นทั้งปวงไว้ด้วยแล้ว'
                                        : ' รวมภาษีมูลค่าเพิ่มและภาษีอื่น ค่าขนส่ง และค่าใช้จ่ายอื่นทั้งปวง'}
                                </p>
                            </div>

                            <div className="mt-16 pl-[42%] text-center space-y-1">
                                <div className="mb-8">ประกาศ ณ วันที่ {fmtDate(settings.announceDate)}</div>
                                <div>ลงชื่อ................................................</div>
                                <div>({fmt(settings.directorName || '................................')})</div>
                                <div>ผู้อำนวยการ{fmt(schoolName)}</div>
                            </div>
                        </article>

                        {/* เอกสารที่ 5: ใบสั่งซื้อ / ใบสั่งจ้าง */}
                        <article
                            className={`proc-doc-sheet bg-white text-black shadow-2xl mx-auto p-[1.5cm] w-full max-w-[210mm] min-h-[297mm] leading-relaxed ${
                                activeTab !== 5 ? 'hidden print:block' : ''
                            } ${shouldShowDoc(5) ? (printScope === 'ALL_6' ? 'proc-doc-page-break' : '') : 'proc-doc-hide-on-single'}`}
                            style={{ fontFamily: sarabunFont, fontSize: '14pt' }}
                        >
                            <div className="text-center mb-3">
                                <div className="text-[20pt] font-bold">{orderDocTitle}</div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 text-[13pt] border border-black p-2.5 mb-3">
                                <div className="space-y-0.5">
                                    <div><span className="font-bold">ผู้{actionWord}:</span> {fmt(schoolName)}</div>
                                    <div><span className="font-bold">ถึง ({vendorRole}):</span> {fmt(settings.vendorName || '................................')}</div>
                                    <div><span className="font-bold">ที่อยู่:</span> {fmt(settings.vendorAddress || '-')}</div>
                                    <div><span className="font-bold">เลขประจำตัวผู้เสียภาษี:</span> {fmt(settings.vendorTaxId || '-')}</div>
                                </div>
                                <div className="space-y-0.5">
                                    <div><span className="font-bold">เลขที่{orderDocTitle}:</span> {fmt(settings.poDocNo)}</div>
                                    <div><span className="font-bold">วันที่:</span> {fmtDate(settings.poDate)}</div>
                                    <div><span className="font-bold">ส่วนราชการ:</span> {fmt(schoolLocationLine)}</div>
                                    <div><span className="font-bold">โทรศัพท์{vendorRole}:</span> {fmt(settings.vendorPhone || '-')}</div>
                                </div>
                            </div>

                            <p className="indent-8 text-[13pt] mb-2">
                                ตามที่ {fmt(settings.vendorName || '................................')} ได้เสนอราคาไว้ต่อ {fmt(schoolName)}
                                {' '}ซึ่งได้รับราคาและตกลง{actionWord}ตามรายการดังต่อไปนี้
                            </p>

                            {renderItemsTable(settings.vatMode !== 'NONE')}

                            <div className="text-[12.5pt] space-y-1 mt-3">
                                <div><span className="font-bold">เงื่อนไข:</span></div>
                                <div className="pl-6">
                                    {fmt('1.')} กำหนดส่งมอบภายในวันที่ <span className="font-bold">{fmtDate(settings.deliveryDate)}</span>
                                    {' '}({fmt(settings.deliveryDays)} วัน นับถัดจากวันลงนามใน{orderDocTitle}) ณ {fmt(schoolName)}
                                </div>
                                <div className="pl-6">
                                    {fmt('2.')} กรณีส่งมอบล่าช้ากว่ากำหนด คิดค่าปรับเป็นรายวันในอัตราร้อยละ {fmt(settings.penaltyRatePercent)} ต่อวันของราคาพัสดุที่ยังไม่ได้รับมอบ
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-8 mt-14 text-center text-[13pt]">
                                <div className="space-y-1">
                                    <div>ลงชื่อ................................................ผู้สั่ง{actionWord}</div>
                                    <div>({fmt(settings.directorName || '................................')})</div>
                                    <div>ผู้อำนวยการ{fmt(schoolName)}</div>
                                    <div>วันที่ {fmtDate(settings.poDate)}</div>
                                </div>
                                <div className="space-y-1">
                                    <div>ลงชื่อ................................................ผู้รับ{orderDocTitle}</div>
                                    <div>({fmt(settings.vendorName || '................................')})</div>
                                    <div>{vendorRole}</div>
                                    <div>วันที่ {fmtDate(settings.poDate)}</div>
                                </div>
                            </div>
                        </article>

                        {/* เอกสารที่ 6: ใบตรวจรับพัสดุ */}
                        <article
                            className={`proc-doc-sheet bg-white text-black shadow-2xl mx-auto p-[1.5cm] w-full max-w-[210mm] min-h-[297mm] leading-relaxed ${
                                activeTab !== 6 ? 'hidden print:block' : ''
                            } ${shouldShowDoc(6) ? (printScope === 'ALL_6' ? 'proc-doc-page-break' : '') : 'proc-doc-hide-on-single'}`}
                            style={{ fontFamily: sarabunFont, fontSize: '14.5pt' }}
                        >
                            {renderDocHeaderMemo(
                                settings.inspectDocNo,
                                settings.inspectDate,
                                `ใบตรวจรับพัสดุ`
                            )}

                            <div className="space-y-2 text-justify">
                                <div><span className="font-bold">เรียน</span>&nbsp;&nbsp;ผู้อำนวยการ{fmt(schoolName)}</div>
                                <p className="indent-12">
                                    ตาม{orderDocTitle} เลขที่ {fmt(settings.poDocNo)} ลงวันที่ {fmtDate(settings.poDate)}
                                    {' '}ได้ตกลง{actionWord}พัสดุ {fmt(settings.reasonText)} จาก {fmt(settings.vendorName || '................................')}
                                    {' '}เป็นจำนวนเงินทั้งสิ้น {fmtMoney(pricing.grandTotal)} บาท ({grandTotalWords}) กำหนดส่งมอบภายในวันที่ {fmtDate(settings.deliveryDate)} นั้น
                                </p>
                                <p className="indent-12">
                                    บัดนี้ {vendorRole} ได้ส่งมอบพัสดุ/งาน{actionWord}ดังกล่าวครบถ้วนตามรายการข้างล่างนี้แล้ว
                                    {' '}และผู้ตรวจรับพัสดุได้ทำการตรวจรับเมื่อวันที่ {fmtDate(settings.inspectDate)} ปรากฏว่ามีปริมาณและคุณภาพถูกต้องครบถ้วนตามเงื่อนไขทุกประการ
                                    {' '}จึงขอส่งมอบให้เจ้าหน้าที่พัสดุรับไว้ใช้ในราชการและดำเนินการเบิกจ่ายเงินต่อไป
                                </p>

                                {renderItemsTable(settings.vatMode !== 'NONE')}
                            </div>

                            <div className="mt-8 text-center text-[13.5pt] space-y-5">
                                {settings.inspectorMode === 'SINGLE' ? (
                                    <div className="space-y-1">
                                        <div>ลงชื่อ................................................ผู้ตรวจรับพัสดุ</div>
                                        <div>({fmt(settings.inspector1Name || '................................')})</div>
                                        <div>ตำแหน่ง {fmt(settings.inspector1Position)}</div>
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        <div>ลงชื่อ....................................ประธานกรรมการ ({fmt(settings.inspector1Name || '....................')})</div>
                                        <div>ลงชื่อ....................................กรรมการ ({fmt(settings.inspector2Name || '....................')})</div>
                                        <div>ลงชื่อ....................................กรรมการ ({fmt(settings.inspector3Name || '....................')})</div>
                                    </div>
                                )}

                                <div className="grid grid-cols-2 gap-6 pt-4 border-t border-black">
                                    <div className="space-y-1">
                                        <div className="font-bold">ทราบผลการตรวจรับ / เสนอเบิกจ่าย</div>
                                        <div className="pt-4">ลงชื่อ................................................</div>
                                        <div>({fmt(settings.officerName || '................................')})</div>
                                        <div>เจ้าหน้าที่</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="font-bold">ทราบ / อนุมัติเบิกจ่าย</div>
                                        <div className="pt-4">ลงชื่อ................................................</div>
                                        <div>({fmt(settings.directorName || '................................')})</div>
                                        <div>ผู้อำนวยการ{fmt(schoolName)}</div>
                                    </div>
                                </div>
                            </div>
                        </article>
                    </div>
                </section>
            </div>
        </div>
    )
}