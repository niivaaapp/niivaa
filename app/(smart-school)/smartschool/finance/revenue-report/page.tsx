'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    FileBarChart2, Printer, ArrowLeft, Calendar, Download, Filter, UserCheck, Save,
    CheckCircle2, AlertTriangle, RotateCcw, X, Search, FileSpreadsheet
} from 'lucide-react'
import {
    getSchoolRevenueDisbursementReport,
    type RevenueLineKey,
    type ExpenseLineKey,
    type RevenueReportTxItem
} from './actions'
import { saveSchoolDirectorDefault, type DirectorCandidate } from '../signatoryActions'

const LOCAL_OVERRIDE_KEY = 'niivaa_revenue_report_line_override_v1'

const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const RECEIPT_LINE_OPTIONS: Array<{ key: RevenueLineKey; label: string }> = [
    { key: 'rev_state_property', label: '1. ผลประโยชน์จากที่ราชพัสดุ' },
    { key: 'rev_study_leave_fine', label: '2. เบี้ยปรับจากการผิดสัญญาลาศึกษา' },
    { key: 'rev_procurement_fine', label: '3. เบี้ยปรับผิดสัญญาซื้อทรัพย์สิน/จ้างทำของ' },
    { key: 'rev_donation_specific', label: '4.1 เงินที่มีผู้มอบให้ (ระบุวัตถุประสงค์ชัดแจ้ง)' },
    { key: 'rev_donation_general', label: '4.2 เงินที่มีผู้มอบให้ (ระบุวัตถุประสงค์ไม่ชัดแจ้ง)' },
    { key: 'rev_tuition', label: '5. เงินบำรุงการศึกษา' },
    { key: 'rev_interest', label: '6.1 ดอกเบี้ยเงินฝาก' },
    { key: 'rev_facility_fee', label: '6.2 ค่าบำรุงสถานที่' },
    { key: 'rev_asset_sale', label: '6.3 ค่าจำหน่ายพัสดุ/วัสดุ' },
    { key: 'rev_other', label: '6.4 ผลประโยชน์อื่น ๆ' }
]

const EXPENSE_LINE_OPTIONS: Array<{ key: ExpenseLineKey; label: string }> = [
    { key: 'exp_personnel_temp', label: '1. งบบุคลากร รายการค่าจ้างชั่วคราว' },
    { key: 'exp_op_remuneration', label: '2.1 งบดำเนินงาน — ค่าตอบแทน' },
    { key: 'exp_op_services', label: '2.2 งบดำเนินงาน — ค่าใช้สอย' },
    { key: 'exp_op_materials', label: '2.3 งบดำเนินงาน — ค่าวัสดุ' },
    { key: 'exp_op_utilities', label: '2.4 งบดำเนินงาน — ค่าสาธารณูปโภค' },
    { key: 'exp_cap_equipment', label: '3.1 งบลงทุน — ค่าครุภัณฑ์' },
    { key: 'exp_cap_land_building', label: '3.2 งบลงทุน — ค่าที่ดินและสิ่งก่อสร้าง' },
    { key: 'exp_subsidy', label: '4. งบเงินอุดหนุน' },
    { key: 'exp_other', label: '5. อื่น ๆ' }
]

const getCurrentThaiFiscalYear = () => {
    const now = new Date()
    return (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear()) + 543
}

const toTodayYMD = () => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const toThaiFormalDate = (dateStr?: string | null) => {
    if (!dateStr) return 'วันที่ .......... เดือน ........................ พ.ศ. ..........'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `วันที่ ${Number(m[3])} เดือน ${THAI_MONTHS[Number(m[2]) - 1]} พ.ศ. ${Number(m[1]) + 543}`
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `${Number(m[3])} ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
}

const fmtAmt = (val?: number | null, blankIfZero = false) => {
    const n = Number(val || 0)
    if (blankIfZero && Math.abs(n) < 0.005) return ''
    return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function toThaiBahtText(amount: number): string {
    const txtNum = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า']
    const txtPos = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน']
    const convertDigits = (nStr: string): string => {
        if (!nStr || Number(nStr) === 0) return ''
        let out = ''
        const len = nStr.length
        for (let i = 0; i < len; i++) {
            const d = Number(nStr[i])
            const pos = (len - i - 1) % 6
            if (d !== 0) {
                if (pos === 1 && d === 1) out += 'สิบ'
                else if (pos === 1 && d === 2) out += 'ยี่สิบ'
                else if (pos === 0 && d === 1 && out.length > 0) out += 'เอ็ด'
                else out += txtNum[d] + txtPos[pos]
            }
            if (pos === 0 && len - i - 1 >= 6) out += 'ล้าน'
        }
        return out
    }
    const isNeg = Number(amount || 0) < -0.005
    const fixed = Math.abs(Number(amount || 0)).toFixed(2)
    const [intPart, decPart] = fixed.split('.')
    const bahtText = Number(intPart) === 0 ? 'ศูนย์บาท' : `${convertDigits(intPart)}บาท`
    const satangText = Number(decPart) === 0 ? 'ถ้วน' : `${convertDigits(decPart)}สตางค์`
    return (isNeg ? 'ลบ' : '') + bahtText + satangText
}

export default function SchoolRevenueDisbursementReportPage() {
    const defaultFY = useMemo(() => getCurrentThaiFiscalYear(), [])
    const fyOptions = useMemo(() => [defaultFY - 2, defaultFY - 1, defaultFY, defaultFY + 1], [defaultFY])

    const [fiscalYear, setFiscalYear] = useState<number>(defaultFY)
    const [asOfDate, setAsOfDate] = useState<string>(() => toTodayYMD())
    const [onlyClosedReports, setOnlyClosedReports] = useState(false)

    // ตัวเลือกเสริมมาตรฐาน ศธ./กรมบัญชีกลาง
    const [showGroupSubtotals, setShowGroupSubtotals] = useState(false)
    const [showClosingSplitBox, setShowClosingSplitBox] = useState(true)
    const [showExtraSignatories, setShowExtraSignatories] = useState(false)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    // เพิ่ม State ถัดจาก useThaiNumFont
    const [directorName, setDirectorName] = useState('')
    const [directorTitleMode, setDirectorTitleMode] = useState<'INSTITUTION' | 'SCHOOL' | 'ACTING' | 'CUSTOM'>('INSTITUTION')
    const [customDirectorTitle, setCustomDirectorTitle] = useState('')
    const [isSavingDirector, setIsSavingDirector] = useState(false)

    // ปรับย้ายหมวดรายบรรทัด (เก็บเฉพาะเครื่อง) + Modal เจาะดูรายการที่มา
    const [lineOverrides, setLineOverrides] = useState<Record<string, RevenueLineKey | ExpenseLineKey>>({})
    const [drillModal, setDrillModal] = useState<{ title: string; side: 'RECEIPT' | 'PAYMENT'; lineKey: string } | null>(null)

    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_OVERRIDE_KEY)
            if (raw) setLineOverrides(JSON.parse(raw))
        } catch {
            // ignore
        }
    }, [])

    useEffect(() => {
        const load = async () => {
            setIsLoading(true)
            const res = await getSchoolRevenueDisbursementReport({
                fiscalYear,
                asOfDate,
                onlyClosedReports
            })
            if (res.success && res.data) {
                setData(res.data)
                const defaultName = res.data.signatoryContext?.defaultDirectorName || ''
                setDirectorName(prev => prev || defaultName)
            }
            setIsLoading(false)
        }
        load()
    }, [fiscalYear, asOfDate, onlyClosedReports])

    const applyQuarterDate = (q: 'Q1' | 'Q2' | 'Q3' | 'Q4') => {
        const adEnd = fiscalYear - 543
        const adStart = adEnd - 1
        if (q === 'Q1') setAsOfDate(`${adStart}-12-31`)
        else if (q === 'Q2') setAsOfDate(`${adEnd}-03-31`)
        else if (q === 'Q3') setAsOfDate(`${adEnd}-06-30`)
        else setAsOfDate(`${adEnd}-09-30`)
    }

    const handleChangeFiscalYear = (nextFy: number) => {
        setFiscalYear(nextFy)
        const adEnd = nextFy - 543
        const adStart = adEnd - 1
        const fyStart = `${adStart}-10-01`
        const fyEnd = `${adEnd}-09-30`
        if (asOfDate < fyStart || asOfDate > fyEnd) {
            const today = toTodayYMD()
            setAsOfDate(today >= fyStart && today <= fyEnd ? today : fyEnd)
        }
    }

    const handleOverrideLine = (txId: string, autoKey: RevenueLineKey | ExpenseLineKey, nextKey: RevenueLineKey | ExpenseLineKey) => {
        const next = { ...lineOverrides }
        if (nextKey === autoKey) delete next[txId]
        else next[txId] = nextKey
        setLineOverrides(next)
        try {
            localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(next))
        } catch {
            // ignore
        }
    }

    const handleResetOverrides = () => {
        if (!confirm('ล้างการย้ายหมวดด้วยตนเองทั้งหมดกลับไปใช้การจัดหมวดอัตโนมัติใช่หรือไม่?')) return
        setLineOverrides({})
        try {
            localStorage.removeItem(LOCAL_OVERRIDE_KEY)
        } catch {
            // ignore
        }
    }

    // รวมยอดทุกบรรทัดทั้งฝั่งรายรับและฝั่งรายจ่าย
    const summary = useMemo(() => {
        const revSums: Record<RevenueLineKey, number> = {
            rev_state_property: 0,
            rev_study_leave_fine: 0,
            rev_procurement_fine: 0,
            rev_donation_specific: 0,
            rev_donation_general: 0,
            rev_tuition: 0,
            rev_interest: 0,
            rev_facility_fee: 0,
            rev_asset_sale: 0,
            rev_other: 0
        }
        const expSums: Record<ExpenseLineKey, number> = {
            exp_personnel_temp: 0,
            exp_op_remuneration: 0,
            exp_op_services: 0,
            exp_op_materials: 0,
            exp_op_utilities: 0,
            exp_cap_equipment: 0,
            exp_cap_land_building: 0,
            exp_subsidy: 0,
            exp_other: 0
        }

        const otherExpMap = new Map<string, number>()
        const resolvedTxs: Array<RevenueReportTxItem & { active_key: RevenueLineKey | ExpenseLineKey }> = []

        const txs: RevenueReportTxItem[] = data?.transactions || []
        txs.forEach(tx => {
            const activeKey = lineOverrides[tx.id] || tx.auto_line_key
            resolvedTxs.push({ ...tx, active_key: activeKey })

            if (tx.side === 'RECEIPT') {
                const k = activeKey as RevenueLineKey
                if (revSums[k] !== undefined) {
                    revSums[k] = Number((revSums[k] + tx.amount).toFixed(2))
                }
            } else {
                const k = activeKey as ExpenseLineKey
                if (expSums[k] !== undefined) {
                    expSums[k] = Number((expSums[k] + tx.amount).toFixed(2))
                }
                if (k === 'exp_other') {
                    const label = (tx.other_group_label || tx.sub_item || tx.purpose || 'รายจ่ายอื่น ๆ').trim()
                    otherExpMap.set(label, Number(((otherExpMap.get(label) || 0) + tx.amount).toFixed(2)))
                }
            }
        })

        const totalReceipt = Number(Object.values(revSums).reduce((s, v) => s + v, 0).toFixed(2))
        const totalExpense = Number(Object.values(expSums).reduce((s, v) => s + v, 0).toFixed(2))
        const opGroupTotal = Number(
            (expSums.exp_op_remuneration + expSums.exp_op_services + expSums.exp_op_materials + expSums.exp_op_utilities).toFixed(2)
        )
        const capGroupTotal = Number((expSums.exp_cap_equipment + expSums.exp_cap_land_building).toFixed(2))
        const donationTotal = Number((revSums.rev_donation_specific + revSums.rev_donation_general).toFixed(2))
        const otherRevTotal = Number((revSums.rev_interest + revSums.rev_facility_fee + revSums.rev_asset_sale + revSums.rev_other).toFixed(2))

        const openingBalance = Number(data?.openingBalance || 0)
        const closingBalance = Number((openingBalance + totalReceipt - totalExpense).toFixed(2))

        const otherExpSubRows = Array.from(otherExpMap.entries())
            .map(([label, amount]) => ({ label, amount }))
            .sort((a, b) => b.amount - a.amount)

        return {
            revSums,
            expSums,
            totalReceipt,
            totalExpense,
            opGroupTotal,
            capGroupTotal,
            donationTotal,
            otherRevTotal,
            openingBalance,
            closingBalance,
            otherExpSubRows,
            resolvedTxs
        }
    }, [data, lineOverrides])

    const drillItems = useMemo(() => {
        if (!drillModal) return []
        return summary.resolvedTxs.filter(
            tx => tx.side === drillModal.side && tx.active_key === drillModal.lineKey
        )
    }, [drillModal, summary.resolvedTxs])

    const handleExportCsv = () => {
        if (!data) return
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
        const s = summary
        const rows: Array<[string, string]> = [
            ['รายการ', 'จำนวนเงิน'],
            ['ยอดยกมาจากปีงบประมาณที่ผ่านมา', s.openingBalance.toFixed(2)],
            ['รายรับ', ''],
            ['1. ผลประโยชน์จากที่ราชพัสดุ', s.revSums.rev_state_property.toFixed(2)],
            ['2. เบี้ยปรับจากการผิดสัญญาลาศึกษา', s.revSums.rev_study_leave_fine.toFixed(2)],
            ['3. เบี้ยปรับที่เกิดจากการผิดสัญญาการซื้อทรัพย์สิน หรือจ้างทำของด้วยเงินงบประมาณ', s.revSums.rev_procurement_fine.toFixed(2)],
            ['4. เงินที่มีผู้มอบให้โดย', ''],
            ['  4.1 ระบุวัตถุประสงค์ชัดแจ้ง', s.revSums.rev_donation_specific.toFixed(2)],
            ['  4.2 ระบุวัตถุประสงค์ไม่ชัดแจ้ง', s.revSums.rev_donation_general.toFixed(2)],
            ['5. เงินบำรุงการศึกษา', s.revSums.rev_tuition.toFixed(2)],
            ['6. ผลประโยชน์อื่น ๆ', ''],
            ['  6.1 ดอกเบี้ยเงินฝาก', s.revSums.rev_interest.toFixed(2)],
            ['  6.2 ค่าบำรุงสถานที่', s.revSums.rev_facility_fee.toFixed(2)]
        ]
        if (s.revSums.rev_asset_sale > 0) rows.push(['  6.3 ค่าจำหน่ายพัสดุ/วัสดุ', s.revSums.rev_asset_sale.toFixed(2)])
        if (s.revSums.rev_other > 0) rows.push(['  6.4 ผลประโยชน์อื่น ๆ', s.revSums.rev_other.toFixed(2)])

        rows.push(
            ['รวมรายรับ', s.totalReceipt.toFixed(2)],
            ['รายจ่าย', ''],
            ['1. งบบุคลากร รายการค่าจ้างชั่วคราว', s.expSums.exp_personnel_temp.toFixed(2)],
            ['2. งบดำเนินงาน', showGroupSubtotals ? s.opGroupTotal.toFixed(2) : ''],
            ['  2.1 ค่าตอบแทน', s.expSums.exp_op_remuneration.toFixed(2)],
            ['  2.2 ค่าใช้สอย', s.expSums.exp_op_services.toFixed(2)],
            ['  2.3 ค่าวัสดุ', s.expSums.exp_op_materials.toFixed(2)],
            ['  2.4 ค่าสาธารณูปโภค', s.expSums.exp_op_utilities.toFixed(2)],
            ['3. งบลงทุน', showGroupSubtotals ? s.capGroupTotal.toFixed(2) : ''],
            ['  3.1 ค่าครุภัณฑ์', s.expSums.exp_cap_equipment.toFixed(2)],
            ['  3.2 ค่าที่ดินและสิ่งก่อสร้าง', s.expSums.exp_cap_land_building.toFixed(2)],
            ['4. งบเงินอุดหนุน', s.expSums.exp_subsidy.toFixed(2)],
            ['5. อื่น ๆ', s.otherExpSubRows.length === 0 ? s.expSums.exp_other.toFixed(2) : '']
        )
        s.otherExpSubRows.forEach((sub, idx) => {
            rows.push([`  5.${idx + 1} ${sub.label}`, sub.amount.toFixed(2)])
        })
        rows.push(
            ['รวมรายจ่าย', s.totalExpense.toFixed(2)],
            [`ยอดยกไป (${toThaiBahtText(s.closingBalance)})`, s.closingBalance.toFixed(2)]
        )

        const csv = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n')
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `รายงานรับจ่ายเงินรายได้สถานศึกษา-${fiscalYear}-${asOfDate}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    const school = data?.school || null
    const sig = school?.finance_signatories || null
    const directorCandidates: DirectorCandidate[] = data?.signatoryContext?.candidates || []

    const resolvedDirectorTitle = useMemo(() => {
        const rawSchoolName = String(school?.name || '').trim()
        const schoolFullTitle = rawSchoolName
            ? (rawSchoolName.startsWith('โรงเรียน') ? `ผู้อำนวยการ${rawSchoolName}` : `ผู้อำนวยการโรงเรียน${rawSchoolName}`)
            : 'ผู้อำนวยการโรงเรียน'

        if (directorTitleMode === 'SCHOOL') return schoolFullTitle
        if (directorTitleMode === 'ACTING') return 'รักษาราชการแทนผู้อำนวยการสถานศึกษา'
        if (directorTitleMode === 'CUSTOM') return customDirectorTitle.trim() || 'ผู้อำนวยการสถานศึกษา'
        return 'ผู้อำนวยการสถานศึกษา'
    }, [directorTitleMode, customDirectorTitle, school?.name])

    const handleSaveDefaultDirector = async () => {
        if (!school?.id || !directorName.trim()) return
        setIsSavingDirector(true)
        try {
            const res = await saveSchoolDirectorDefault(school.id, directorName)
            if (res.success) alert('บันทึกรายชื่อผู้อำนวยการเป็นค่าเริ่มต้นของทุกรายงานแล้ว')
            else alert('บันทึกไม่สำเร็จ: ' + res.error)
        } finally {
            setIsSavingDirector(false)
        }
    }
    const dailyClosing = data?.dailyReportClosing || null
    const reconcileDiff = dailyClosing?.reportDate
        ? Number((summary.closingBalance - Number(dailyClosing.total || 0)).toFixed(2))
        : null
    const isReconciled = reconcileDiff === null || Math.abs(reconcileDiff) < 0.01
    const overrideCount = Object.keys(lineOverrides).length

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        padding: '12mm 15mm',
        fontSize: '13.5pt',
        lineHeight: 1.25
    }

    const ClickableAmountCell = ({
        amount,
        side,
        lineKey,
        title,
        blankIfZero = true
    }: {
        amount: number
        side: 'RECEIPT' | 'PAYMENT'
        lineKey: string
        title: string
        blankIfZero?: boolean
    }) => {
        const count = summary.resolvedTxs.filter(t => t.side === side && t.active_key === lineKey).length
        return (
            <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                {count > 0 ? (
                    <button
                        type="button"
                        onClick={() => setDrillModal({ title, side, lineKey })}
                        className="hover:underline hover:text-blue-700 print:text-black print:no-underline cursor-pointer"
                        title={`คลิกเพื่อดูรายการที่มา (${count} รายการ) หรือย้ายหมวด`}
                    >
                        {fmtAmt(amount, blankIfZero)}
                    </button>
                ) : (
                    <span>{fmtAmt(amount, blankIfZero)}</span>
                )}
            </td>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= TOOLBAR & KPI (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[210mm] mx-auto space-y-4 mb-5 print:hidden">
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-lg font-bold text-[#98FB98] flex items-center gap-2">
                            <FileBarChart2 className="w-5 h-5" /> รายงานการรับ - จ่ายเงินรายได้สถานศึกษา
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            สรุปยอดยกมา–รายรับ–รายจ่าย–ยอดยกไปตามแบบมาตรฐาน (คลิกที่ตัวเลขในตารางเพื่อดูรายการย่อยหรือปรับหมวดได้)
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <Link href="/smartschool/finance/revenue-ledger" className="px-3 py-2 bg-teal-800 hover:bg-teal-700 rounded-lg font-bold flex items-center gap-1.5">
                            <FileSpreadsheet className="w-4 h-4" /> ทะเบียนรายรับฯ
                        </Link>
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            disabled={!data}
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50"
                        >
                            <Download className="w-4 h-4" /> ส่งออก Excel
                        </button>
                        <button
                            type="button"
                            onClick={() => setUseThaiNumFont(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border ${useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'
                                }`}
                        >
                            {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                        </button>
                        <button
                            type="button"
                            disabled={!data}
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ A4
                        </button>
                    </div>
                </div>

                {/* แถบเลือกปีงบประมาณ + ปุ่มลัดไตรมาส + ตัวเลือกการพิมพ์ */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="w-40">
                            <label className="text-teal-300 font-bold block mb-1 flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" /> ปีงบประมาณ
                            </label>
                            <select
                                value={fiscalYear}
                                onChange={e => handleChangeFiscalYear(Number(e.target.value))}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                            >
                                {fyOptions.map(fy => (
                                    <option key={fy} value={fy}>ปีงบประมาณ {fy}</option>
                                ))}
                            </select>
                        </div>

                        <div className="w-44">
                            <label className="text-gray-300 block mb-1">รายงาน ณ วันที่</label>
                            <input
                                type="date"
                                value={asOfDate}
                                onChange={e => setAsOfDate(e.target.value)}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                            />
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                            <button type="button" onClick={() => applyQuarterDate('Q1')} className="px-2.5 py-2 bg-[#0B1528] hover:bg-teal-800 border border-gray-600 rounded-lg font-bold">
                                ไตรมาส 1 (31 ธ.ค.)
                            </button>
                            <button type="button" onClick={() => applyQuarterDate('Q2')} className="px-2.5 py-2 bg-[#0B1528] hover:bg-teal-800 border border-gray-600 rounded-lg font-bold">
                                ไตรมาส 2 (31 มี.ค.)
                            </button>
                            <button type="button" onClick={() => applyQuarterDate('Q3')} className="px-2.5 py-2 bg-[#0B1528] hover:bg-teal-800 border border-gray-600 rounded-lg font-bold">
                                ไตรมาส 3 (30 มิ.ย.)
                            </button>
                            <button type="button" onClick={() => applyQuarterDate('Q4')} className="px-2.5 py-2 bg-[#0B1528] hover:bg-teal-800 border border-gray-600 rounded-lg font-bold">
                                สิ้นปีงบฯ (30 ก.ย.)
                            </button>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700/80">
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={onlyClosedReports} onChange={e => setOnlyClosedReports(e.target.checked)} className="accent-teal-400" />
                            <Filter className="w-3.5 h-3.5 text-amber-300" />
                            <span>เฉพาะวันที่ปิดรายงานประจำวันแล้ว</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showGroupSubtotals} onChange={e => setShowGroupSubtotals(e.target.checked)} className="accent-teal-400" />
                            <span>แสดงยอดรวมย่อยรายหมวด</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showClosingSplitBox} onChange={e => setShowClosingSplitBox(e.target.checked)} className="accent-teal-400" />
                            <span>แสดงรายละเอียดยอดยกไป (สด/ฝาก/ยืม)</span>
                        </label>
                        <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 cursor-pointer select-none">
                            <input type="checkbox" checked={showExtraSignatories} onChange={e => setShowExtraSignatories(e.target.checked)} className="accent-teal-400" />
                            <span>แสดงผู้จัดทำ/ผู้ตรวจสอบ</span>
                        </label>
                        <div className="flex flex-wrap items-end gap-2 pt-2 border-t border-gray-700/80">
                            <div className="flex-1 min-w-[220px]">
                                <label className="text-amber-300 font-bold block mb-1 flex items-center gap-1">
                                    <UserCheck className="w-3.5 h-3.5" /> รายชื่อผู้อำนวยการท้ายรายงาน (เลือกจากบุคลากรหรือพิมพ์เอง)
                                </label>
                                <input
                                    type="text"
                                    list="director-candidate-list"
                                    value={directorName}
                                    onChange={e => setDirectorName(e.target.value)}
                                    placeholder="เลือกหรือพิมพ์ชื่อ-สกุล ผู้อำนวยการ..."
                                    className="w-full bg-[#0B1528] border border-amber-500/50 rounded-lg px-2.5 py-1.5 text-white"
                                />
                                <datalist id="director-candidate-list">
                                    {directorCandidates.map(c => (
                                        <option key={c.id} value={c.fullName}>
                                            {c.position ? `${c.fullName} (${c.position})` : c.fullName}
                                        </option>
                                    ))}
                                </datalist>
                            </div>

                            <div className="w-56">
                                <label className="text-gray-300 block mb-1">คำระบุตำแหน่งท้ายรายงาน</label>
                                <select
                                    value={directorTitleMode}
                                    onChange={e => setDirectorTitleMode(e.target.value as any)}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white"
                                >
                                    <option value="INSTITUTION">ผู้อำนวยการสถานศึกษา</option>
                                    <option value="SCHOOL">
                                        {school?.name
                                            ? (school.name.startsWith('โรงเรียน') ? `ผู้อำนวยการ${school.name}` : `ผู้อำนวยการโรงเรียน${school.name}`)
                                            : 'ผู้อำนวยการโรงเรียน'}
                                    </option>
                                    <option value="ACTING">รักษาราชการแทนผู้อำนวยการสถานศึกษา</option>
                                    <option value="CUSTOM">กำหนดตำแหน่งเอง...</option>
                                </select>
                            </div>

                            {directorTitleMode === 'CUSTOM' && (
                                <div className="w-52">
                                    <label className="text-gray-300 block mb-1">ระบุตำแหน่ง</label>
                                    <input
                                        type="text"
                                        value={customDirectorTitle}
                                        onChange={e => setCustomDirectorTitle(e.target.value)}
                                        placeholder="เช่น รักษาการในตำแหน่ง..."
                                        className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-2.5 py-1.5 text-white"
                                    />
                                </div>
                            )}

                            <button
                                type="button"
                                disabled={isSavingDirector || !directorName.trim()}
                                onClick={handleSaveDefaultDirector}
                                className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1 disabled:opacity-50"
                                title="บันทึกชื่อผู้อำนวยการนี้เป็นค่าเริ่มต้นให้ทุกรายงานการเงิน"
                            >
                                <Save className="w-3.5 h-3.5" /> ตั้งเป็นค่าเริ่มต้น
                            </button>
                        </div>
                        {overrideCount > 0 && (
                            <button
                                type="button"
                                onClick={handleResetOverrides}
                                className="px-2.5 py-1.5 bg-red-900/70 hover:bg-red-800 border border-red-500/50 rounded-lg font-bold flex items-center gap-1"
                            >
                                <RotateCcw className="w-3.5 h-3.5" /> รีเซ็ตย้ายหมวด ({overrideCount})
                            </button>
                        )}
                    </div>
                </div>

                {/* แถบสรุป KPI และสถานะกระทบยอดกับรายงานประจำวัน */}
                {data && (
                    <div
                        className={`rounded-xl px-4 py-3 border flex flex-wrap justify-between items-center gap-2 text-xs ${isReconciled
                            ? 'bg-emerald-950/60 border-emerald-500/60 text-emerald-200'
                            : 'bg-amber-950/60 border-amber-500/60 text-amber-200'
                            }`}
                    >
                        <div className="flex items-center gap-2 font-bold">
                            {isReconciled ? (
                                <>
                                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                    ยอดยกไปตรงกับรายงานเงินคงเหลือประจำวัน
                                    {dailyClosing?.reportDate ? ` (ณ ${toThaiShortDate(dailyClosing.reportDate)})` : ''}
                                </>
                            ) : (
                                <>
                                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                                    ยอดยกไปต่างจากรายงานประจำวัน ({toThaiShortDate(dailyClosing?.reportDate)}) อยู่ {fmtAmt(reconcileDiff)} บาท
                                    — อาจมีรายการหลังวันปิดรายงานล่าสุด
                                </>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-3 font-mono">
                            <span>ยกมา: <strong className="text-white">{fmtAmt(summary.openingBalance)}</strong></span>
                            <span className="text-emerald-300">รับ: +{fmtAmt(summary.totalReceipt)}</span>
                            <span className="text-amber-300">จ่าย: -{fmtAmt(summary.totalExpense)}</span>
                            <span className="text-[#98FB98]">ยกไป: <strong>{fmtAmt(summary.closingBalance)} ฿</strong></span>
                        </div>
                    </div>
                )}
            </div>

            {/* ================= หน้ากระดาษ A4 แนวตั้ง ================= */}
            <div className="bg-white text-black w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={pageStyle}>
                {isLoading ? (
                    <div className="py-20 text-center text-teal-700 font-bold text-base font-sans">
                        กำลังประมวลผลรายงานการรับ - จ่ายเงินรายได้สถานศึกษา...
                    </div>
                ) : !data ? (
                    <div className="py-20 text-center text-gray-500 font-sans text-sm">ไม่พบข้อมูลโรงเรียน</div>
                ) : (
                    <>
                        {/* หัวรายงาน 3 บรรทัดตามแบบฟอร์ม */}
                        <div className="text-center space-y-0.5 mb-3">
                            <div className="font-bold text-[16.5pt]">
                                รายงานการรับ - จ่ายเงินรายได้สถานศึกษาประจำปีงบประมาณ {data.fiscalYear}
                            </div>
                            <div className="text-[14pt]">
                                <span className="font-bold">{school?.name}</span>
                                {' '}สังกัด{' '}
                                <span className="font-bold">
                                    {school?.educational_service_area || 'สำนักงานเขตพื้นที่การศึกษา................................'}
                                </span>
                            </div>
                            <div className="text-[14pt]">{toThaiFormalDate(data.asOfDate)}</div>
                        </div>

                        {/* ตาราง 2 คอลัมน์ตรงตามแบบฟอร์ม */}
                        <table className="w-full border-collapse border border-black text-[13pt] leading-snug">
                            <thead>
                                <tr className="bg-gray-100 text-center font-bold">
                                    <th className="border border-black py-1.5 px-2">รายการ</th>
                                    <th className="border border-black py-1.5 px-2 w-[24%]">จำนวนเงิน</th>
                                </tr>
                            </thead>

                            <tbody>
                                {/* ยอดยกมา */}
                                <tr className="font-bold">
                                    <td className="border border-black py-1 px-2 text-center">
                                        {data.isMidYearOpening
                                            ? `ยอดยกมา (ณ วันที่ ${toThaiShortDate(data.openingDate)})`
                                            : 'ยอดยกมาจากปีงบประมาณที่ผ่านมา'}
                                    </td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                                        {fmtAmt(summary.openingBalance)}
                                    </td>
                                </tr>

                                {/* ================= ส่วนรายรับ ================= */}
                                <tr className="font-bold bg-gray-50/70">
                                    <td className="border border-black py-1 px-2">รายรับ</td>
                                    <td className="border border-black py-1 px-2"></td>
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">1. ผลประโยชน์จากที่ราชพัสดุ</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_state_property} side="RECEIPT" lineKey="rev_state_property" title="1. ผลประโยชน์จากที่ราชพัสดุ" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">2. เบี้ยปรับจากการผิดสัญญาลาศึกษา</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_study_leave_fine} side="RECEIPT" lineKey="rev_study_leave_fine" title="2. เบี้ยปรับจากการผิดสัญญาลาศึกษา" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">
                                        3. เบี้ยปรับที่เกิดจากการผิดสัญญาการซื้อทรัพย์สิน หรือจ้างทำของด้วยเงินงบประมาณ
                                    </td>
                                    <ClickableAmountCell amount={summary.revSums.rev_procurement_fine} side="RECEIPT" lineKey="rev_procurement_fine" title="3. เบี้ยปรับผิดสัญญาซื้อทรัพย์สินหรือจ้างทำของ" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">4. เงินที่มีผู้มอบให้โดย</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap text-gray-700">
                                        {showGroupSubtotals && summary.donationTotal > 0 ? fmtAmt(summary.donationTotal) : ''}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">4.1 ระบุวัตถุประสงค์ชัดแจ้ง</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_donation_specific} side="RECEIPT" lineKey="rev_donation_specific" title="4.1 เงินที่มีผู้มอบให้ (ระบุวัตถุประสงค์ชัดแจ้ง)" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">4.2 ระบุวัตถุประสงค์ไม่ชัดแจ้ง</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_donation_general} side="RECEIPT" lineKey="rev_donation_general" title="4.2 เงินที่มีผู้มอบให้ (ระบุวัตถุประสงค์ไม่ชัดแจ้ง)" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">5. เงินบำรุงการศึกษา</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_tuition} side="RECEIPT" lineKey="rev_tuition" title="5. เงินบำรุงการศึกษา" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">6. ผลประโยชน์อื่น ๆ</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap text-gray-700">
                                        {showGroupSubtotals && summary.otherRevTotal > 0 ? fmtAmt(summary.otherRevTotal) : ''}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">6.1 ดอกเบี้ยเงินฝาก</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_interest} side="RECEIPT" lineKey="rev_interest" title="6.1 ดอกเบี้ยเงินฝาก" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">6.2 ค่าบำรุงสถานที่</td>
                                    <ClickableAmountCell amount={summary.revSums.rev_facility_fee} side="RECEIPT" lineKey="rev_facility_fee" title="6.2 ค่าบำรุงสถานที่" />
                                </tr>
                                {summary.revSums.rev_asset_sale > 0 && (
                                    <tr>
                                        <td className="border border-black py-1 pl-12 pr-2">6.3 ค่าจำหน่ายพัสดุ/วัสดุ</td>
                                        <ClickableAmountCell amount={summary.revSums.rev_asset_sale} side="RECEIPT" lineKey="rev_asset_sale" title="6.3 ค่าจำหน่ายพัสดุ/วัสดุ" />
                                    </tr>
                                )}
                                {summary.revSums.rev_other > 0 && (
                                    <tr>
                                        <td className="border border-black py-1 pl-12 pr-2">
                                            {summary.revSums.rev_asset_sale > 0 ? '6.4' : '6.3'} ผลประโยชน์อื่น ๆ
                                        </td>
                                        <ClickableAmountCell amount={summary.revSums.rev_other} side="RECEIPT" lineKey="rev_other" title="ผลประโยชน์อื่น ๆ" />
                                    </tr>
                                )}

                                {/* รวมรายรับ */}
                                <tr className="font-bold bg-gray-100/80">
                                    <td className="border border-black py-1 px-2">รวมรายรับ</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                                        {fmtAmt(summary.totalReceipt)}
                                    </td>
                                </tr>

                                {/* ================= ส่วนรายจ่าย ================= */}
                                <tr className="font-bold bg-gray-50/70">
                                    <td className="border border-black py-1 px-2">รายจ่าย</td>
                                    <td className="border border-black py-1 px-2"></td>
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">1. งบบุคลากร รายการค่าจ้างชั่วคราว</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_personnel_temp} side="PAYMENT" lineKey="exp_personnel_temp" title="1. งบบุคลากร รายการค่าจ้างชั่วคราว" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">2. งบดำเนินงาน</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap text-gray-700">
                                        {showGroupSubtotals && summary.opGroupTotal > 0 ? fmtAmt(summary.opGroupTotal) : ''}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">2.1 ค่าตอบแทน</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_op_remuneration} side="PAYMENT" lineKey="exp_op_remuneration" title="2.1 ค่าตอบแทน" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">2.2 ค่าใช้สอย</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_op_services} side="PAYMENT" lineKey="exp_op_services" title="2.2 ค่าใช้สอย" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">2.3 ค่าวัสดุ</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_op_materials} side="PAYMENT" lineKey="exp_op_materials" title="2.3 ค่าวัสดุ" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">2.4 ค่าสาธารณูปโภค</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_op_utilities} side="PAYMENT" lineKey="exp_op_utilities" title="2.4 ค่าสาธารณูปโภค" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">3. งบลงทุน</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap text-gray-700">
                                        {showGroupSubtotals && summary.capGroupTotal > 0 ? fmtAmt(summary.capGroupTotal) : ''}
                                    </td>
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">3.1 ค่าครุภัณฑ์</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_cap_equipment} side="PAYMENT" lineKey="exp_cap_equipment" title="3.1 ค่าครุภัณฑ์" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-12 pr-2">3.2 ค่าที่ดินและสิ่งก่อสร้าง</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_cap_land_building} side="PAYMENT" lineKey="exp_cap_land_building" title="3.2 ค่าที่ดินและสิ่งก่อสร้าง" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">4. งบเงินอุดหนุน</td>
                                    <ClickableAmountCell amount={summary.expSums.exp_subsidy} side="PAYMENT" lineKey="exp_subsidy" title="4. งบเงินอุดหนุน" />
                                </tr>
                                <tr>
                                    <td className="border border-black py-1 pl-6 pr-2">5. อื่น ๆ</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap text-gray-700">
                                        {showGroupSubtotals && summary.expSums.exp_other > 0 ? fmtAmt(summary.expSums.exp_other) : ''}
                                    </td>
                                </tr>
                                {summary.otherExpSubRows.map((sub, idx) => (
                                    <tr key={`other-exp-${idx}`}>
                                        <td className="border border-black py-1 pl-12 pr-2">
                                            5.{idx + 1} {sub.label}
                                        </td>
                                        <ClickableAmountCell
                                            amount={sub.amount}
                                            side="PAYMENT"
                                            lineKey="exp_other"
                                            title="5. รายจ่ายอื่น ๆ"
                                        />
                                    </tr>
                                ))}

                                {/* รวมรายจ่าย */}
                                <tr className="font-bold bg-gray-100/80">
                                    <td className="border border-black py-1 px-2">รวมรายจ่าย</td>
                                    <td className="border border-black py-1 px-2 text-right whitespace-nowrap">
                                        {fmtAmt(summary.totalExpense)}
                                    </td>
                                </tr>

                                {/* ยอดยกไป + ตัวอักษรภาษาไทย */}
                                <tr className="font-bold bg-gray-100 text-[13.5pt]">
                                    <td className="border border-black py-1.5 px-2 text-right">
                                        ยอดยกไป ({toThaiBahtText(summary.closingBalance)})
                                    </td>
                                    <td className="border border-black py-1.5 px-2 text-right whitespace-nowrap underline decoration-double">
                                        {fmtAmt(summary.closingBalance)}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* กล่องประกอบยอดยกไป (เงินสด / เงินฝากธนาคาร / ลูกหนี้เงินยืม) */}
                        {showClosingSplitBox && dailyClosing?.reportDate && (
                            <div className="mt-3 border border-black px-3 py-2 text-[11.5pt] leading-tight break-inside-avoid">
                                <div className="font-bold mb-1">
                                    รายละเอียดยอดเงินรายได้สถานศึกษาคงเหลือ ณ วันที่ {toThaiShortDate(dailyClosing.reportDate)}:
                                </div>
                                <div className="grid grid-cols-3 gap-3">
                                    <div>• เงินสดในมือ: <span className="font-bold">{fmtAmt(dailyClosing.cash)}</span> บาท</div>
                                    <div>• เงินฝากธนาคาร: <span className="font-bold">{fmtAmt(dailyClosing.bank)}</span> บาท</div>
                                    <div>• ลูกหนี้เงินยืม: <span className="font-bold">{fmtAmt(dailyClosing.loan)}</span> บาท</div>
                                </div>
                            </div>
                        )}

                        {/* ส่วนลงนามท้ายรายงาน */}
                        <div className="mt-8 text-[13.5pt] break-inside-avoid">
                            {showExtraSignatories ? (
                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div className="space-y-1">
                                        <div>ลงชื่อ........................................</div>
                                        <div>({data.signatoryContext?.defaultFinanceOfficerName || sig?.finance_officer_name?.trim() || '........................................'})</div>
                                        <div>เจ้าหน้าที่การเงินและบัญชี</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div>ลงชื่อ........................................</div>
                                        <div>(........................................)</div>
                                        <div>หัวหน้างานการเงิน/ผู้ตรวจสอบ</div>
                                    </div>
                                    <div className="space-y-1">
                                        <div>ลงชื่อ........................................</div>
                                        <div>({directorName.trim() || '........................................'})</div>
                                        <div>{resolvedDirectorTitle}</div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex justify-end pr-6">
                                    <div className="text-center space-y-1 min-w-[260px]">
                                        <div>ลงชื่อ................................................................</div>
                                        <div>({directorName.trim() || '................................................................'})</div>
                                        <div>{resolvedDirectorTitle}</div>
                                    </div>
                                </div>
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* ================= Modal เจาะดูรายการที่มา & ย้ายหมวดเฉพาะรายการ ================= */}
            {drillModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 print:hidden"
                    onClick={() => setDrillModal(null)}
                >
                    <div
                        className="bg-[#002B49] border border-teal-500/60 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl text-white"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="px-5 py-3.5 bg-[#0B1528] border-b border-gray-700 flex justify-between items-center">
                            <div>
                                <div className="font-bold text-[#98FB98] flex items-center gap-2 text-sm">
                                    <Search className="w-4 h-4 text-teal-300" />
                                    รายการประกอบ: {drillModal.title}
                                </div>
                                <div className="text-xs text-gray-400">
                                    ทั้งหมด {drillItems.length} รายการ • สามารถเปลี่ยนหมวดเฉพาะรายการได้จากช่องด้านขวา
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDrillModal(null)}
                                className="p-1.5 rounded-lg bg-[#002B49] hover:bg-red-900/70 text-gray-300"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="p-4 overflow-y-auto text-xs">
                            {drillItems.length === 0 ? (
                                <div className="py-8 text-center text-gray-400">ไม่มีรายการในหมวดนี้แล้ว</div>
                            ) : (
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-[#0B1528] text-gray-300 border-b border-gray-700">
                                        <tr>
                                            <th className="py-2 px-2 w-24">วันที่</th>
                                            <th className="py-2 px-2 w-28">ที่เอกสาร</th>
                                            <th className="py-2 px-2">รายการ / ประเภทเงิน</th>
                                            <th className="py-2 px-2 w-28 text-right">จำนวนเงิน</th>
                                            <th className="py-2 px-2 w-56">จัดเข้าหมวด</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-800">
                                        {drillItems.map(tx => {
                                            const options = tx.side === 'RECEIPT' ? RECEIPT_LINE_OPTIONS : EXPENSE_LINE_OPTIONS
                                            return (
                                                <tr key={tx.id} className="hover:bg-[#0B1528]/50">
                                                    <td className="py-2 px-2 whitespace-nowrap text-gray-300">
                                                        {toThaiShortDate(tx.trans_date)}
                                                    </td>
                                                    <td className="py-2 px-2 whitespace-nowrap text-amber-300">
                                                        {tx.doc_no || '-'}
                                                    </td>
                                                    <td className="py-2 px-2">
                                                        <div className="font-bold text-white">{tx.sub_item || tx.purpose || '-'}</div>
                                                        <div className="text-[11px] text-teal-300">
                                                            {tx.fund_type}{tx.related_person ? ` • ${tx.related_person}` : ''}
                                                        </div>
                                                    </td>
                                                    <td className="py-2 px-2 text-right font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                        {fmtAmt(tx.amount)}
                                                    </td>
                                                    <td className="py-2 px-2">
                                                        <select
                                                            value={tx.active_key}
                                                            onChange={e =>
                                                                handleOverrideLine(
                                                                    tx.id,
                                                                    tx.auto_line_key,
                                                                    e.target.value as RevenueLineKey | ExpenseLineKey
                                                                )
                                                            }
                                                            className="w-full bg-[#0B1528] border border-amber-500/50 rounded px-2 py-1 text-[11px] text-amber-200"
                                                        >
                                                            {options.map(opt => (
                                                                <option key={opt.key} value={opt.key}>
                                                                    {opt.label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        <div className="px-5 py-3 bg-[#0B1528] border-t border-gray-700 flex justify-between items-center text-xs">
                            <span className="font-mono text-gray-300">
                                รวมยอดในหมวดนี้:{' '}
                                <strong className="text-[#98FB98]">
                                    {fmtAmt(drillItems.reduce((s, x) => s + x.amount, 0))} บาท
                                </strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => setDrillModal(null)}
                                className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold"
                            >
                                ปิดหน้าต่าง
                            </button>
                        </div>
                    </div>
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