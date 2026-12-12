'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    GraduationCap, ArrowLeft, Plus, Trash2, Save, Printer, FileCheck2,
    Send, Users, History, RefreshCw, CheckSquare, Square,
    Eye, EyeOff, FileText, Mail
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import { type DirectorCandidate } from '../signatoryActions'
import {
    getSubsidyReturnSetup,
    getNextSubsidyReturnDocNo,
    getNextExternalSubsidyDocNo,
    saveSubsidyReturnMemo,
    postSubsidyReturnToLedger,
    deleteSubsidyReturnMemo,
    type ReturnRemitChannel,
    type SubsidyReturnLineItem,
    type SubsidyReturnSignatories,
    type ExternalLetterMeta
} from './actions'

const LOCAL_SUBSIDY_SIG_KEY = 'niivaa_subsidy_return_signatories_v1'
const LOCAL_SUBSIDY_LETTER_KEY = 'niivaa_subsidy_return_letter_pref_v1'

const SUBSIDY_PRESETS = [
    {
        subsidy_category: 'เงินอุดหนุนปัจจัยพื้นฐานสำหรับนักเรียนยากจน',
        fundKeywords: ['ปัจจัยพื้นฐาน'],
        fallbackFund: 'เงินอุดหนุนปัจจัยพื้นฐานนักเรียนยากจน',
        defaultLevel: 'ม.ต้น',
        defaultRate: 1500
    },
    {
        subsidy_category: 'เงินอุดหนุนค่าอาหารนักเรียนพักนอน',
        fundKeywords: ['พักนอน'],
        fallbackFund: 'เงินอุดหนุนค่าอาหารนักเรียนพักนอน',
        defaultLevel: 'นักเรียนพักนอน',
        defaultRate: 0
    },
    {
        subsidy_category: 'เงินอุดหนุนค่าอุปกรณ์การเรียน',
        fundKeywords: ['อุปกรณ์การเรียน'],
        fallbackFund: 'เงินอุดหนุนค่าอุปกรณ์การเรียน',
        defaultLevel: 'ม.ต้น / ม.ปลาย',
        defaultRate: 210
    },
    {
        subsidy_category: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน',
        fundKeywords: ['เครื่องแบบ'],
        fallbackFund: 'เงินอุดหนุนค่าเครื่องแบบนักเรียน',
        defaultLevel: 'ม.ต้น / ม.ปลาย',
        defaultRate: 450
    },
    {
        subsidy_category: 'เงินอุดหนุนค่าหนังสือเรียน',
        fundKeywords: ['หนังสือเรียน'],
        fallbackFund: 'เงินอุดหนุนค่าหนังสือเรียน',
        defaultLevel: 'ม.1 - ม.6',
        defaultRate: 0
    }
]

const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const toTodayYMD = () => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const toThaiMemoDate = (dateStr?: string | null) => {
    if (!dateStr) return '........................'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return '........................'
    return `${Number(m[3])} ${THAI_MONTHS[Number(m[2]) - 1]} พ.ศ. ${Number(m[1]) + 543}`
}

const toThaiExternalDate = (dateStr?: string | null) => {
    if (!dateStr) return '........................'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return '........................'
    return `${Number(m[3])} ${THAI_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return dateStr
    return `${Number(m[3])} ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
}

const toThaiMonthYear = (dateStr?: string | null) => {
    if (!dateStr) return '........ / ........ / ........'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return '........ / ........ / ........'
    return `........ / ${THAI_SHORT_MONTHS[Number(m[2]) - 1]} / ${Number(m[1]) + 543}`
}

const fmtAmt = (val?: number | null) =>
    Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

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
    const fixed = Math.abs(Number(amount || 0)).toFixed(2)
    const [intPart, decPart] = fixed.split('.')
    const bahtText = Number(intPart) === 0 ? 'ศูนย์บาท' : `${convertDigits(intPart)}บาท`
    const satangText = Number(decPart) === 0 ? 'ถ้วน' : `${convertDigits(decPart)}สตางค์`
    return bahtText + satangText
}

function getChannelLabel(channel: ReturnRemitChannel): string {
    switch (channel) {
        case 'CASH': return 'เงินสด'
        case 'CHEQUE': return 'เช็คธนาคาร'
        case 'EPAYMENT': return 'ระบบโอนเงินอิเล็กทรอนิกส์ (KTB Corporate / e-Payment)'
        case 'BANK_TRANSFER':
        default: return 'โอนเงินผ่านบัญชีธนาคาร'
    }
}

export default function SubsidyReturnPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [isPosting, setIsPosting] = useState(false)
    const [setupError, setSetupError] = useState<string | null>(null)
    const [setup, setSetup] = useState<any>(null)

    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    const [selectedDocs, setSelectedDocs] = useState({ internalMemo: true, externalLetter: true })

    const [editingId, setEditingId] = useState<string | null>(null)
    const [editingStatus, setEditingStatus] = useState<'DRAFT' | 'POSTED'>('DRAFT')
    const [originSubdepartmentId, setOriginSubdepartmentId] = useState('')
    const [memoNo, setMemoNo] = useState('')
    const [memoDate, setMemoDate] = useState(() => toTodayYMD())
    const [remitDate, setRemitDate] = useState(() => toTodayYMD())
    const [remitChannel, setRemitChannel] = useState<ReturnRemitChannel>('BANK_TRANSFER')
    const [bankAccountId, setBankAccountId] = useState('')
    const [defaultTerm, setDefaultTerm] = useState('ภาคเรียนที่ 2/2569')
    const [items, setItems] = useState<SubsidyReturnLineItem[]>([])

    const [letterMeta, setLetterMeta] = useState<ExternalLetterMeta>({
        external_doc_no: '',
        external_doc_date: toTodayYMD(),
        school_address: '',
        recipient_title: 'ผู้อำนวยการสำนักงานเขตพื้นที่การศึกษา',
        reference_text: '',
        enclosures: [
            'หลักฐานการโอนเงินคืน จำนวน 1 ฉบับ',
            'บัญชีรายละเอียดการส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน จำนวน 1 ชุด'
        ],
        contact_unit: 'กลุ่มบริหารงบประมาณ (งานการเงิน)',
        contact_phone: '',
        contact_email: '',
        remit_ref_no: ''
    })

    const [signatories, setSignatories] = useState<SubsidyReturnSignatories>({
        finance_officer_name: '',
        finance_officer_position: 'ครู/เจ้าหน้าที่การเงิน',
        show_budget_head: true,
        budget_head_name: '',
        budget_head_position: 'หัวหน้ากลุ่มบริหารงบประมาณ',
        budget_head_comment: 'ได้ตรวจสอบยอดนักเรียนและเงินคงเหลือแล้ว เห็นควรอนุมัติ',
        show_deputy: true,
        deputy_name: '',
        deputy_position: 'รองผู้อำนวยการกลุ่มบริหารงบประมาณ',
        deputy_comment: 'เห็นควรอนุมัติ',
        approver_mode: 'DIRECTOR',
        approver_name: '',
        approver_acting_position: 'รองผู้อำนวยการโรงเรียน'
    })

    const [dateMode, setDateMode] = useState<'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO'>('SEMI_AUTO')
    const [sigDates, setSigDates] = useState<Record<string, string>>({})

    const applyDateMode = (mode: 'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO', baseDate?: string | null) => {
        setDateMode(mode)
        const refDate = baseDate || memoDate
        const val =
            mode === 'BLANK'
                ? '........../........../..........'
                : mode === 'SEMI_AUTO'
                    ? toThaiMonthYear(refDate)
                    : toThaiShortDate(refDate)
        setSigDates({ finance: val, budget_head: val, deputy: val, approver: val })
    }

    useEffect(() => {
        applyDateMode(dateMode, memoDate)
    }, [memoDate])

    const renderEditableDate = (key: string, width = '4.2cm') => (
        <input
            type="text"
            value={sigDates[key] ?? '........../........../..........'}
            onChange={e => setSigDates(prev => ({ ...prev, [key]: e.target.value }))}
            style={{ width }}
            className="text-center bg-amber-50/80 hover:bg-amber-100 focus:bg-amber-100 border-b border-dashed border-amber-400 focus:outline-none print:bg-transparent print:border-none"
            title="คลิกเพื่อแก้ไขวันที่ได้อย่างอิสระ"
        />
    )

    const loadSetup = async (preserveDocNo = false) => {
        const res = await getSubsidyReturnSetup()
        if (res.success && 'data' in res && res.data) {
            const data = res.data
            setSetup(data)
            setSetupError(null)

            const sigCtx = data.signatoryContext
            setSignatories(prev => ({
                ...prev,
                finance_officer_name: prev.finance_officer_name || sigCtx?.defaultFinanceOfficerName || '',
                budget_head_name: prev.budget_head_name || sigCtx?.defaultBudgetHeadName || '',
                deputy_name: prev.deputy_name || sigCtx?.defaultDeputyBudgetName || '',
                approver_name: prev.approver_name || sigCtx?.defaultDirectorName || ''
            }))

            if (data.bankAccounts?.length && !bankAccountId) {
                setBankAccountId(data.bankAccounts[0].id)
            }

            const sch = data.school
            const area = String(sch?.educational_service_area || '').trim()
            const officerPhone = String(data.financeOfficerPhone || '').trim()
            const autoExtNo = String(data.autoExternalDocInfo?.full_doc_no || '').trim()

            setLetterMeta(prev => ({
                ...prev,
                external_doc_no:
                    !preserveDocNo && autoExtNo
                        ? autoExtNo
                        : prev.external_doc_no || autoExtNo,
                school_address: prev.school_address || sch?.address || '',
                recipient_title:
                    prev.recipient_title && prev.recipient_title !== 'ผู้อำนวยการสำนักงานเขตพื้นที่การศึกษา'
                        ? prev.recipient_title
                        : area
                            ? `ผู้อำนวยการ${area}`
                            : 'ผู้อำนวยการสำนักงานเขตพื้นที่การศึกษา',
                contact_phone: prev.contact_phone || officerPhone || sch?.phone || '',
                contact_email: prev.contact_email || sch?.email || ''
            }))

            if (!preserveDocNo) {
                const defaultSubdeptId = data.defaultSubdepartmentId || ''
                setOriginSubdepartmentId(prev => prev || defaultSubdeptId)

                const fullDocNo = data.autoDocInfo?.full_doc_no
                if (fullDocNo) {
                    setMemoNo(prev => prev || fullDocNo)
                }
            }
        } else {
            const errMsg = 'error' in res && typeof res.error === 'string'
                ? res.error
                : 'ไม่สามารถโหลดข้อมูลตั้งต้นได้'
            setSetupError(errMsg)
        }
        setIsLoading(false)
    }

    useEffect(() => {
        try {
            const rawBank = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (rawBank) setLocalBankMap(JSON.parse(rawBank))

            const rawSig = localStorage.getItem(LOCAL_SUBSIDY_SIG_KEY)
            if (rawSig) setSignatories(prev => ({ ...prev, ...JSON.parse(rawSig) }))

            const rawLetter = localStorage.getItem(LOCAL_SUBSIDY_LETTER_KEY)
            if (rawLetter) {
                const parsed = JSON.parse(rawLetter)
                setLetterMeta(prev => ({
                    ...prev,
                    school_address: parsed.school_address || prev.school_address,
                    recipient_title: parsed.recipient_title || prev.recipient_title,
                    contact_unit: parsed.contact_unit || prev.contact_unit,
                    contact_phone: parsed.contact_phone || prev.contact_phone,
                    contact_email: parsed.contact_email || prev.contact_email
                }))
            }
        } catch {
            // ignore
        }
        loadSetup()
    }, [])

    const updateSignatories = (patch: Partial<SubsidyReturnSignatories>) => {
        setSignatories(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(LOCAL_SUBSIDY_SIG_KEY, JSON.stringify(next))
            } catch {
                // ignore
            }
            return next
        })
    }

    const updateLetterMeta = (patch: Partial<ExternalLetterMeta>) => {
        setLetterMeta(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(
                    LOCAL_SUBSIDY_LETTER_KEY,
                    JSON.stringify({
                        school_address: next.school_address,
                        recipient_title: next.recipient_title,
                        contact_unit: next.contact_unit,
                        contact_phone: next.contact_phone,
                        contact_email: next.contact_email
                    })
                )
            } catch {
                // ignore
            }
            return next
        })
    }

    const refreshAutoDocNo = async (subId: string, targetDate: string) => {
        if (!setup?.school?.id || !subId) return
        const res = await getNextSubsidyReturnDocNo(setup.school.id, subId, targetDate)
        if (res.success && 'data' in res && res.data?.full_doc_no) {
            setMemoNo(res.data.full_doc_no)
        }
    }

    const refreshAutoExternalDocNo = async (targetDate: string) => {
        if (!setup?.school?.id) return
        const res = await getNextExternalSubsidyDocNo(setup.school.id, targetDate)
        if (res.success && 'data' in res && res.data?.full_doc_no) {
            const extDocNo = res.data.full_doc_no
            setLetterMeta(prev => ({ ...prev, external_doc_no: extDocNo }))
        }
    }

    const handleSubDeptChange = async (subId: string) => {
        setOriginSubdepartmentId(subId)
        if (subId && !editingId) await refreshAutoDocNo(subId, memoDate)
    }

    const handleMemoDateChange = async (nextDate: string) => {
        setMemoDate(nextDate)
        if (!editingId) {
            setRemitDate(nextDate)
            setLetterMeta(prev => ({ ...prev, external_doc_date: nextDate }))
            await refreshAutoExternalDocNo(nextDate)
        }
        if (!editingId && originSubdepartmentId) await refreshAutoDocNo(originSubdepartmentId, nextDate)
    }

    const handleExternalDateChange = async (nextDate: string) => {
        updateLetterMeta({ external_doc_date: nextDate })
        if (!editingId) await refreshAutoExternalDocNo(nextDate)
    }

    const school = setup?.school || null
    const departments: any[] = setup?.departments || []
    const bankAccounts: any[] = setup?.bankAccounts || []
    const allFundTypes: string[] = setup?.allFundTypes || []
    const candidates: DirectorCandidate[] = setup?.signatoryContext?.candidates || []
    const history: any[] = setup?.history || []

    const resolveMatchedFundType = (keywords: string[], fallback: string) => {
        const found = allFundTypes.find(ft => keywords.some(k => ft.includes(k)))
        return found || fallback
    }

    const addPresetItem = (preset?: typeof SUBSIDY_PRESETS[number]) => {
        const matchedFund = preset
            ? resolveMatchedFundType(preset.fundKeywords, preset.fallbackFund)
            : (allFundTypes[0] || 'เงินอุดหนุนรายหัว')

        setItems(prev => [
            ...prev,
            {
                uid: `RET_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                subsidy_category: preset?.subsidy_category || 'เงินอุดหนุนรายหัว (ระบุรายการ)',
                fund_type: matchedFund,
                academic_term: defaultTerm,
                education_level: preset?.defaultLevel || '',
                allocated_students: 0,
                eligible_students: 0,
                excess_students: 0,
                rate_per_student: preset?.defaultRate || 0,
                reason_note: 'รับเงินมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน',
                amount: 0
            }
        ])
    }

    const updateLineItem = (
        uid: string,
        patch: Partial<SubsidyReturnLineItem>,
        manualAmount = false
    ) => {
        setItems(prev =>
            prev.map(item => {
                if (item.uid !== uid) return item
                const merged = { ...item, ...patch }

                // คำนวณส่วนเกินนักเรียนและจำนวนเงินคืนอัตโนมัติ (ยกเว้นกรณีพิมพ์แก้ไขจำนวนเงินเอง)
                if (
                    patch.allocated_students !== undefined ||
                    patch.eligible_students !== undefined ||
                    patch.rate_per_student !== undefined ||
                    patch.excess_students !== undefined
                ) {
                    const excess =
                        patch.excess_students !== undefined
                            ? Math.max(0, Number(patch.excess_students) || 0)
                            : Math.max(0, (Number(merged.allocated_students) || 0) - (Number(merged.eligible_students) || 0))
                    merged.excess_students = excess
                    if (!manualAmount && Number(merged.rate_per_student) > 0) {
                        merged.amount = Number((excess * Number(merged.rate_per_student)).toFixed(2))
                    }
                }
                return merged
            })
        )
    }

    const grandTotal = useMemo(
        () => Number(items.reduce((s, i) => s + Number(i.amount || 0), 0).toFixed(2)),
        [items]
    )

    const totalExcessStudents = useMemo(
        () => items.reduce((s, i) => s + Number(i.excess_students || 0), 0),
        [items]
    )

    const selectedBank = bankAccounts.find(b => b.id === bankAccountId) || null
    const getBankDisplay = (bank: any) => {
        if (!bank) return { name: '-', no: '-', bankTitle: 'ธนาคารกรุงไทย' }
        const secret = localBankMap[bank.account_code]
        const name = showRealBankInfo && secret?.real_account_name ? secret.real_account_name : bank.alias_name
        const no = showRealBankInfo && secret?.real_account_no ? secret.real_account_no : `[${bank.account_code}]`
        const bName = String(bank.bank_name || 'กรุงไทย').trim()
        const bankTitle = bName.startsWith('ธนาคาร') ? bName : `ธนาคาร${bName}`
        return { name, no, bankTitle }
    }

    const handleResetNew = async () => {
        const todayStr = toTodayYMD()
        setEditingId(null)
        setEditingStatus('DRAFT')
        setMemoDate(todayStr)
        setRemitDate(todayStr)
        setItems([])
        setLetterMeta(prev => ({
            ...prev,
            external_doc_date: todayStr,
            reference_text: '',
            remit_ref_no: ''
        }))
        const subId = originSubdepartmentId || setup?.defaultSubdepartmentId || ''
        if (subId) {
            setOriginSubdepartmentId(subId)
            await refreshAutoDocNo(subId, todayStr)
        } else {
            setMemoNo('')
        }
        await refreshAutoExternalDocNo(todayStr)
    }

    const handleLoadHistory = (rec: any) => {
        const md = rec.memo_data || {}
        setEditingId(rec.id)
        setEditingStatus(rec.status === 'POSTED' ? 'POSTED' : 'DRAFT')
        setOriginSubdepartmentId(md.origin_subdepartment_id || setup?.defaultSubdepartmentId || '')
        setMemoNo(rec.memo_no || '')
        setMemoDate(rec.memo_date || toTodayYMD())
        setRemitDate(md.remit_date || rec.memo_date || toTodayYMD())
        setRemitChannel(md.remit_channel || 'BANK_TRANSFER')
        if (md.bank_account_id) setBankAccountId(md.bank_account_id)
        setItems(Array.isArray(md.items) ? md.items : [])
        if (md.letterMeta) setLetterMeta(prev => ({ ...prev, ...md.letterMeta }))
        if (md.signatories) setSignatories(prev => ({ ...prev, ...md.signatories }))
    }

    const handleSave = async () => {
        if (!school?.id) return
        setIsSaving(true)
        try {
            const res = await saveSubsidyReturnMemo({
                id: editingId || undefined,
                schoolId: school.id,
                origin_subdepartment_id: originSubdepartmentId || undefined,
                memo_no: memoNo,
                memo_date: memoDate,
                remit_date: remitDate,
                remit_channel: remitChannel,
                bank_account_id: remitChannel !== 'CASH' ? bankAccountId : undefined,
                items,
                letterMeta,
                signatories
            })
            if (res.success && 'record' in res && res.record) {
                const record = res.record
                setEditingId(record.id)
                setEditingStatus(record.status === 'POSTED' ? 'POSTED' : 'DRAFT')
                if (record.memo_no) setMemoNo(record.memo_no)
                const extDocNo = record.memo_data?.letterMeta?.external_doc_no
                if (extDocNo) {
                    setLetterMeta(prev => ({
                        ...prev,
                        external_doc_no: extDocNo
                    }))
                }
                await loadSetup(true)
                alert(
                    record.status === 'POSTED'
                        ? 'อัปเดตเอกสารและซิงก์รายการบัญชี + รายงานประจำวันเรียบร้อยแล้ว'
                        : 'บันทึกร่างชุดเอกสารนำส่งคืนเงินอุดหนุนเรียบร้อยแล้ว'
                )
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsSaving(false)
        }
    }

    const handlePostToLedger = async () => {
        if (!school?.id) return
        if (grandTotal <= 0) return alert('กรุณาเพิ่มรายการนำส่งคืนเงินอุดหนุนอย่างน้อย 1 รายการ')
        if (!confirm(`ยืนยันนำส่งคืนเงินอุดหนุนเกินจำนวนนักเรียนรวม ${fmtAmt(grandTotal)} บาท และลงบัญชีจ่ายแยกตามหมวดเงิน + อัปเดตรายงานประจำวันอัตโนมัติใช่หรือไม่?`)) return

        setIsPosting(true)
        try {
            const saveRes = await saveSubsidyReturnMemo({
                id: editingId || undefined,
                schoolId: school.id,
                origin_subdepartment_id: originSubdepartmentId || undefined,
                memo_no: memoNo,
                memo_date: memoDate,
                remit_date: remitDate,
                remit_channel: remitChannel,
                bank_account_id: remitChannel !== 'CASH' ? bankAccountId : undefined,
                items,
                letterMeta,
                signatories
            })
            if (!saveRes.success || !('record' in saveRes) || !saveRes.record) {
                const errMsg = 'error' in saveRes ? saveRes.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
                return
            }

            const record = saveRes.record
            const targetId = record.id
            setEditingId(targetId)
            if (record.memo_no) setMemoNo(record.memo_no)
            const extDocNo = record.memo_data?.letterMeta?.external_doc_no
            if (extDocNo) {
                setLetterMeta(prev => ({
                    ...prev,
                    external_doc_no: extDocNo
                }))
            }

            const postRes = await postSubsidyReturnToLedger(targetId)
            if (postRes.success) {
                const totalAmt = 'totalAmount' in postRes && typeof postRes.totalAmount === 'number'
                    ? postRes.totalAmount
                    : grandTotal
                const linkedCount = 'linkedCount' in postRes && typeof postRes.linkedCount === 'number'
                    ? postRes.linkedCount
                    : items.length
                setEditingStatus('POSTED')
                await loadSetup(true)
                alert(`ยืนยันนำส่งคืนเงินอุดหนุน (${fmtAmt(totalAmt)} บาท • ${linkedCount} หมวดเงิน) ลงบัญชีจ่ายและอัปเดตรายงานประจำวันเรียบร้อยแล้ว`)
            } else {
                const errMsg = 'error' in postRes ? postRes.error : 'ไม่สามารถลงบัญชีได้'
                alert('ลงบัญชีไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsPosting(false)
        }
    }

    const handleDeleteMemo = async (rec: any) => {
        const msg =
            rec.status === 'POSTED'
                ? 'ชุดเอกสารนี้ลงบัญชีนำส่งคืนแล้ว การลบจะลบรายการจ่ายที่ผูกไว้และคำนวณรายงานประจำวันใหม่ทั้งหมด ยืนยันลบหรือไม่?'
                : 'ยืนยันลบชุดเอกสารนำส่งคืนเงินอุดหนุนฉบับนี้ใช่หรือไม่?'
        if (!confirm(msg)) return

        const res = await deleteSubsidyReturnMemo(rec.id)
        if (res.success) {
            if (editingId === rec.id) await handleResetNew()
            else await loadSetup(true)
        } else {
            const errMsg = 'error' in res ? res.error : 'ไม่สามารถลบข้อมูลได้'
            alert('ลบไม่สำเร็จ: ' + errMsg)
        }
    }

    const isDeputySameAsActing =
        signatories.approver_mode === 'ACTING' &&
        signatories.deputy_name.trim() !== '' &&
        signatories.deputy_name.trim() === signatories.approver_name.trim()

    const visibleShowBudgetHead = signatories.show_budget_head
    const visibleShowDeputy = signatories.show_deputy && !isDeputySameAsActing

    const rawSchoolName = String(school?.name || 'โรงเรียน').trim()
    const schoolDisplayName = rawSchoolName.startsWith('โรงเรียน') ? rawSchoolName : `โรงเรียน${rawSchoolName}`
    const directorSchoolTitle = `ผู้อำนวยการ${schoolDisplayName}`
    const affiliation = String(school?.educational_service_area || '').trim()

    const memoYearBE = (() => {
        const m = memoDate.match(/^(\d{4})/)
        return m ? Number(m[1]) + 543 : new Date().getFullYear() + 543
    })()

    const docFont = useThaiNumFont
        ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
        : "'TH SarabunPSK', 'TH Sarabun New', serif"

    const pageStyle = {
        fontFamily: docFont,
        paddingTop: '22mm',
        paddingBottom: '18mm',
        paddingLeft: '28mm',
        paddingRight: '20mm',
        fontSize: '15pt',
        lineHeight: 1.24
    }

    const channelSummaryText = useMemo(() => {
        const base = getChannelLabel(remitChannel)
        if (remitChannel !== 'CASH' && selectedBank) {
            const b = getBankDisplay(selectedBank)
            return `${base} (${b.bankTitle} บัญชี ${b.name} เลขที่ ${b.no}${letterMeta.remit_ref_no ? ` อ้างอิง ${letterMeta.remit_ref_no}` : ''})`
        }
        return `${base}${letterMeta.remit_ref_no ? ` (อ้างอิง ${letterMeta.remit_ref_no})` : ''}`
    }, [remitChannel, selectedBank, letterMeta.remit_ref_no, showRealBankInfo, localBankMap])

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบนำส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน (2 เอกสารคู่กัน)...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แผงควบคุม (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[1460px] mx-auto space-y-4 mb-6 print:hidden">
                {/* HEADER */}
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>

                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <GraduationCap className="w-5 h-5" /> นำส่งคืนเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียน (2 เอกสารคู่กัน)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ปัจจัยพื้นฐานฯ • ค่าอาหารนักเรียนพักนอน • อุปกรณ์การเรียน • เครื่องแบบนักเรียน • หนังสือเรียน พร้อมบันทึกภายใน + หนังสือถึง สพท. และลงบัญชีแยกตามหมวดเงิน
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                            type="button"
                            onClick={handleResetNew}
                            className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <Plus className="w-4 h-4" /> สร้างชุดใหม่
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowRealBankInfo(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border flex items-center gap-1 ${showRealBankInfo ? 'bg-teal-700 border-teal-300' : 'bg-[#0B1528] border-amber-500/60 text-amber-300'}`}
                        >
                            {showRealBankInfo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            {showRealBankInfo ? 'สวมเลขบัญชีจริง' : 'แสดงรหัสแทน'}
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
                            disabled={grandTotal <= 0 || (!selectedDocs.internalMemo && !selectedDocs.externalLetter)}
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์ชุดเอกสาร (A4)
                        </button>
                    </div>
                </div>

                {/* Error / Warning */}
                {(setupError || (setup?.warnings && setup.warnings.length > 0)) && (
                    <div className="bg-red-950/70 border border-red-500 rounded-xl px-4 py-3 text-xs text-red-200 space-y-1">
                        {setupError && <div className="font-bold">โหลดข้อมูลไม่สำเร็จ: {setupError}</div>}
                        {(setup?.warnings || []).map((w: string, i: number) => (
                            <div key={i}>• แจ้งเตือนตาราง: {w}</div>
                        ))}
                    </div>
                )}

                {/* แถบเลือกเอกสารที่จะแสดง/พิมพ์ + ตั้งค่าวันที่ลงนาม */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl px-4 py-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-[#98FB98] font-bold">เลือกเอกสารที่จะพิมพ์:</span>
                    <button
                        type="button"
                        onClick={() => setSelectedDocs(p => ({ ...p, internalMemo: !p.internalMemo }))}
                        className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 ${selectedDocs.internalMemo ? 'bg-[#008080] border-[#98FB98] text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                    >
                        {selectedDocs.internalMemo ? <CheckSquare className="w-3.5 h-3.5 text-[#98FB98]" /> : <Square className="w-3.5 h-3.5" />}
                        1. บันทึกข้อความภายใน (ขออนุมัตินำส่งคืน)
                    </button>
                    <button
                        type="button"
                        onClick={() => setSelectedDocs(p => ({ ...p, externalLetter: !p.externalLetter }))}
                        className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1.5 ${selectedDocs.externalLetter ? 'bg-sky-700 border-sky-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                    >
                        {selectedDocs.externalLetter ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                        2. หนังสือราชการภายนอก (ถึง สพท.)
                    </button>

                    <span className="mx-2 text-gray-600">|</span>
                    <span className="text-teal-300 font-bold">วันที่ลงนาม:</span>
                    <button type="button" onClick={() => applyDateMode('SEMI_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        กึ่งอัตโนมัติ
                    </button>
                    <button type="button" onClick={() => applyDateMode('FULL_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'FULL_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        เติมวันที่เต็ม
                    </button>
                    <button type="button" onClick={() => applyDateMode('BLANK')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'BLANK' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                        เว้นจุดประ
                    </button>
                    <span className="text-amber-300 text-[11px] ml-auto">* คลิกที่วันที่และเบอร์โทรบนหน้า A4 เพื่อแก้ไขอิสระ</span>
                </div>

                {/* โครงสร้าง 2 ฝั่ง */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                    {/* ฝั่งซ้าย (8 คอลัมน์) */}
                    <div className="lg:col-span-8 space-y-4">
                        {/* 1. เลือกประเภทเงินอุดหนุนที่รับเกินจำนวนนักเรียน */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-sm text-[#98FB98]">
                                    1. รายการเงินอุดหนุนที่นำส่งคืน (กดเลือกหมวดด้านล่างเพื่อเพิ่มแถวทันที)
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={defaultTerm}
                                        onChange={e => setDefaultTerm(e.target.value)}
                                        placeholder="ภาคเรียนเริ่มต้น"
                                        className="bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1 text-amber-200 w-36"
                                        title="ภาคเรียน/ปีการศึกษาเริ่มต้นสำหรับรายการใหม่"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => addPresetItem()}
                                        className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold text-white flex items-center gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> เพิ่มแถวเอง
                                    </button>
                                </div>
                            </div>

                            {/* ปุ่มด่วนทั้ง 5 ประเภทเงินอุดหนุน */}
                            <div className="flex flex-wrap gap-1.5">
                                {SUBSIDY_PRESETS.map(p => (
                                    <button
                                        key={p.subsidy_category}
                                        type="button"
                                        onClick={() => addPresetItem(p)}
                                        className="px-3 py-1.5 rounded-full bg-[#0B1528] hover:bg-teal-900 border border-teal-500/50 text-teal-200 font-bold text-[11px]"
                                    >
                                        + {p.subsidy_category}
                                    </button>
                                ))}
                            </div>

                            {items.length === 0 ? (
                                <div className="p-6 text-center text-gray-400 bg-[#0B1528] rounded-lg border border-dashed border-gray-700">
                                    กดปุ่มประเภทเงินอุดหนุนด้านบน (เช่น <strong>ปัจจัยพื้นฐานฯ</strong>, <strong>ค่าอาหารนักเรียนพักนอน</strong>, <strong>อุปกรณ์การเรียน</strong>, <strong>เครื่องแบบนักเรียน</strong> หรือ <strong>หนังสือเรียน</strong>) เพื่อเริ่มกรอกข้อมูลนำส่งคืน
                                </div>
                            ) : (
                                <div className="space-y-2.5 pt-1">
                                    {items.map((item, idx) => (
                                        <div key={item.uid} className="bg-[#0B1528] p-3 rounded-lg border border-gray-700 space-y-2">
                                            <div className="grid grid-cols-12 gap-2 items-center">
                                                <span className="col-span-1 text-center font-bold text-amber-300">{idx + 1}.</span>
                                                <div className="col-span-5">
                                                    <label className="text-[10px] text-gray-400 block">รายการเงินอุดหนุนที่จะนำส่งคืน</label>
                                                    <input
                                                        type="text"
                                                        value={item.subsidy_category}
                                                        onChange={e => updateLineItem(item.uid, { subsidy_category: e.target.value })}
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white font-bold"
                                                    />
                                                </div>
                                                <div className="col-span-3">
                                                    <label className="text-[10px] text-teal-300 block">ตัดยอดหมวดเงินในบัญชี</label>
                                                    <select
                                                        value={item.fund_type}
                                                        onChange={e => updateLineItem(item.uid, { fund_type: e.target.value })}
                                                        className="w-full bg-[#002B49] border border-teal-500/50 rounded px-2 py-1 text-teal-200"
                                                    >
                                                        {allFundTypes.map(ft => <option key={ft} value={ft}>{ft}</option>)}
                                                    </select>
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-gray-400 block">ภาคเรียน / ปีการศึกษา</label>
                                                    <input
                                                        type="text"
                                                        value={item.academic_term}
                                                        onChange={e => updateLineItem(item.uid, { academic_term: e.target.value })}
                                                        placeholder="1/2569"
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-amber-200"
                                                    />
                                                </div>
                                                <div className="col-span-1 flex justify-end pt-3">
                                                    <button
                                                        type="button"
                                                        onClick={() => setItems(p => p.filter(x => x.uid !== item.uid))}
                                                        className="text-red-400 hover:text-red-300 p-1"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-12 gap-2 items-end">
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-gray-400 block">ระดับชั้น/กลุ่ม</label>
                                                    <input
                                                        type="text"
                                                        value={item.education_level}
                                                        onChange={e => updateLineItem(item.uid, { education_level: e.target.value })}
                                                        placeholder="ม.ต้น"
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-gray-400 block">รับจัดสรร (คน)</label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={item.allocated_students}
                                                        onChange={e => updateLineItem(item.uid, { allocated_students: Number(e.target.value) || 0 })}
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-center text-white"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-gray-400 block">พึงได้รับจริง (คน)</label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={item.eligible_students}
                                                        onChange={e => updateLineItem(item.uid, { eligible_students: Number(e.target.value) || 0 })}
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-center text-white"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-amber-300 block">รับเกิน (คน)</label>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        value={item.excess_students}
                                                        onChange={e => updateLineItem(item.uid, { excess_students: Number(e.target.value) || 0 })}
                                                        className="w-full bg-[#002B49] border border-amber-500/50 rounded px-2 py-1 text-center text-amber-300 font-bold"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-gray-400 block">อัตรา/คน (฿)</label>
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min={0}
                                                        value={item.rate_per_student}
                                                        onChange={e => updateLineItem(item.uid, { rate_per_student: Number(e.target.value) || 0 })}
                                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-right font-mono text-gray-200"
                                                    />
                                                </div>
                                                <div className="col-span-2">
                                                    <label className="text-[10px] text-[#98FB98] font-bold block">ยอดเงินคืน (฿) *</label>
                                                    <input
                                                        type="number"
                                                        step="0.01"
                                                        min={0}
                                                        value={item.amount}
                                                        onChange={e => updateLineItem(item.uid, { amount: Number(e.target.value) || 0 }, true)}
                                                        className="w-full bg-[#002B49] border border-[#98FB98]/70 rounded px-2 py-1 text-right font-mono text-[#98FB98] font-bold"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <input
                                                    type="text"
                                                    value={item.reason_note}
                                                    onChange={e => updateLineItem(item.uid, { reason_note: e.target.value })}
                                                    placeholder="หมายเหตุ/สาเหตุ (เช่น นักเรียนย้ายออก/ไม่มารายงานตัว)"
                                                    className="w-full bg-[#002B49]/60 border border-gray-700 rounded px-2 py-1 text-[11px] text-gray-300"
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 2. ข้อมูลบันทึกภายใน, หนังสือภายนอก และช่องทางนำส่ง */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-4">
                            <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                <Mail className="w-4 h-4" /> 2. ข้อมูลบันทึกภายใน, หนังสือภายนอกถึง สพท. และช่องทางการนำส่งคืน
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-[#0B1528] p-3 rounded-lg border border-gray-700">
                                <div className="md:col-span-4 text-teal-300 font-bold flex items-center gap-1">
                                    <FileText className="w-3.5 h-3.5" /> ฉบับที่ 1: บันทึกข้อความภายใน &amp; การลงบัญชี
                                </div>
                                <div>
                                    <label className="text-amber-300 block mb-1">งานย่อยต้นเรื่อง</label>
                                    <select value={originSubdepartmentId} onChange={e => handleSubDeptChange(e.target.value)} className="w-full bg-[#002B49] border border-amber-500/60 rounded px-2 py-1.5 text-amber-200 font-bold">
                                        <option value="">-- เลือกงานย่อย --</option>
                                        {departments.map((d: any) => (
                                            <option key={d.subdepartment_id} value={String(d.subdepartment_id)}>
                                                {d.subdepartment_name} ({d.doc_prefix || d.department_id})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-teal-300 block mb-1">ที่บันทึกข้อความ</label>
                                    <div className="flex gap-1">
                                        <input type="text" value={memoNo} onChange={e => setMemoNo(e.target.value)} className="w-full bg-[#002B49] border border-teal-500/50 rounded px-2 py-1.5 text-white font-bold" />
                                        {originSubdepartmentId && (
                                            <button type="button" onClick={() => refreshAutoDocNo(originSubdepartmentId, memoDate)} className="px-2 bg-[#002B49] hover:bg-teal-800 border border-teal-500/50 rounded text-teal-300" title="ดึงเลขถัดไป">
                                                <RefreshCw className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-teal-300 block mb-1">วันที่บันทึกข้อความ</label>
                                    <input type="date" value={memoDate} onChange={e => handleMemoDateChange(e.target.value)} className="w-full bg-[#002B49] border border-teal-500/50 rounded px-2 py-1.5 text-white font-bold" />
                                </div>
                                <div>
                                    <label className="text-emerald-300 block mb-1">วันที่นำส่งคืน/ลงบัญชี</label>
                                    <input type="date" value={remitDate} onChange={e => setRemitDate(e.target.value)} className="w-full bg-[#002B49] border border-emerald-500/60 rounded px-2 py-1.5 text-emerald-200 font-bold" />
                                </div>

                                <div>
                                    <label className="text-gray-300 block mb-1">ช่องทางส่งคืนเงิน</label>
                                    <select value={remitChannel} onChange={e => setRemitChannel(e.target.value as ReturnRemitChannel)} className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white">
                                        <option value="BANK_TRANSFER">โอนเงินผ่านบัญชีธนาคาร</option>
                                        <option value="CASH">นำส่งคืนเป็นเงินสด</option>
                                        <option value="CHEQUE">เช็คธนาคาร</option>
                                        <option value="EPAYMENT">KTB Corporate / e-Payment</option>
                                    </select>
                                </div>
                                {remitChannel !== 'CASH' && (
                                    <div className="md:col-span-2">
                                        <label className="text-gray-300 block mb-1">บัญชีธนาคารที่ตัดโอนคืน</label>
                                        <select value={bankAccountId} onChange={e => setBankAccountId(e.target.value)} className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white">
                                            {bankAccounts.map((b: any) => (
                                                <option key={b.id} value={b.id}>{b.alias_name} ({b.account_code})</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                <div className={remitChannel === 'CASH' ? 'md:col-span-3' : 'md:col-span-1'}>
                                    <label className="text-gray-300 block mb-1">เลขที่อ้างอิงโอน/เช็ค/ใบเสร็จ สพท.</label>
                                    <input type="text" value={letterMeta.remit_ref_no} onChange={e => updateLetterMeta({ remit_ref_no: e.target.value })} placeholder="ถ้ามี" className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#0B1528] p-3 rounded-lg border border-sky-500/40">
                                <div className="md:col-span-3 flex flex-wrap justify-between items-center gap-2">
                                    <span className="text-sky-300 font-bold flex items-center gap-1">
                                        <Mail className="w-3.5 h-3.5" /> ฉบับที่ 2: หนังสือราชการภายนอก (ถึง สพท.)
                                    </span>
                                    {school?.official_doc_prefix && (
                                        <span className="text-[11px] text-teal-300">
                                            รหัสหนังสือสำนักงาน (official_doc_prefix): <strong className="text-white">{school.official_doc_prefix}</strong>
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="text-sky-200 block mb-1">ที่หนังสือราชการออก (อัตโนมัติ)</label>
                                    <div className="flex gap-1">
                                        <input
                                            type="text"
                                            value={letterMeta.external_doc_no}
                                            onChange={e => updateLetterMeta({ external_doc_no: e.target.value })}
                                            placeholder="เช่น ศธ 04291.05/001"
                                            className="w-full bg-[#002B49] border border-sky-500/60 rounded px-2 py-1.5 text-white font-bold"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => refreshAutoExternalDocNo(letterMeta.external_doc_date)}
                                            className="px-2 bg-[#002B49] hover:bg-teal-800 border border-sky-500/50 rounded text-sky-300 shrink-0"
                                            title="ดึงเลขที่หนังสือส่งถัดไปอัตโนมัติ"
                                        >
                                            <RefreshCw className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sky-200 block mb-1">วันที่หนังสือภายนอก</label>
                                    <input
                                        type="date"
                                        value={letterMeta.external_doc_date}
                                        onChange={e => handleExternalDateChange(e.target.value)}
                                        className="w-full bg-[#002B49] border border-sky-500/60 rounded px-2 py-1.5 text-white font-bold"
                                    />
                                </div>
                                <div>
                                    <label className="text-sky-200 block mb-1">เรียน (ผู้รับหนังสือ)</label>
                                    <input type="text" value={letterMeta.recipient_title} onChange={e => updateLetterMeta({ recipient_title: e.target.value })} className="w-full bg-[#002B49] border border-sky-500/60 rounded px-2 py-1.5 text-white" />
                                </div>

                                <div className="md:col-span-3">
                                    <label className="text-gray-300 block mb-1">อ้างถึง (ถ้ามี — เว้นว่างได้ถ้าไม่มีหนังสืออ้างอิง)</label>
                                    <input type="text" value={letterMeta.reference_text} onChange={e => updateLetterMeta({ reference_text: e.target.value })} placeholder="เช่น หนังสือ สพม.... ที่ ศธ 04.../ว... ลงวันที่..." className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>

                                <div className="md:col-span-3">
                                    <label className="text-gray-300 block mb-1">ที่ตั้งส่วนราชการเจ้าของหนังสือ และรหัสไปรษณีย์ (มุมขวาบน)</label>
                                    <input type="text" value={letterMeta.school_address} onChange={e => updateLetterMeta({ school_address: e.target.value })} placeholder="เช่น ถนน... ตำบล... อำเภอ... จังหวัด... รหัสไปรษณีย์" className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>

                                <div className="md:col-span-3 space-y-1.5">
                                    <div className="flex justify-between items-center">
                                        <label className="text-gray-300">สิ่งที่ส่งมาด้วย (แก้ไข/เพิ่ม-ลบได้)</label>
                                        <button
                                            type="button"
                                            onClick={() => updateLetterMeta({ enclosures: [...letterMeta.enclosures, ''] })}
                                            className="text-[11px] text-sky-300 hover:underline flex items-center gap-0.5"
                                        >
                                            <Plus className="w-3 h-3" /> เพิ่มรายการสิ่งที่ส่งมาด้วย
                                        </button>
                                    </div>
                                    {letterMeta.enclosures.map((enc, idx) => (
                                        <div key={idx} className="flex gap-1.5 items-center">
                                            <span className="text-gray-400 w-5 text-center">{idx + 1}.</span>
                                            <input
                                                type="text"
                                                value={enc}
                                                onChange={e => {
                                                    const next = letterMeta.enclosures.map((v, i) => (i === idx ? e.target.value : v))
                                                    updateLetterMeta({ enclosures: next })
                                                }}
                                                className="flex-1 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => updateLetterMeta({ enclosures: letterMeta.enclosures.filter((_, i) => i !== idx) })}
                                                className="text-red-400 hover:text-red-300 p-1"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>

                                <div>
                                    <label className="text-gray-300 block mb-1">ส่วนราชการเจ้าของเรื่อง (ท้ายซ้าย)</label>
                                    <input type="text" value={letterMeta.contact_unit} onChange={e => updateLetterMeta({ contact_unit: e.target.value })} className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">โทร. (เจ้าหน้าที่การเงิน)</label>
                                    <div className="flex gap-1">
                                        <input
                                            type="text"
                                            value={letterMeta.contact_phone}
                                            onChange={e => updateLetterMeta({ contact_phone: e.target.value })}
                                            placeholder="เช่น 08x-xxx-xxxx"
                                            className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white"
                                        />
                                        {setup?.financeOfficerPhone && (
                                            <button
                                                type="button"
                                                onClick={() => updateLetterMeta({ contact_phone: setup.financeOfficerPhone })}
                                                className="px-2 bg-[#002B49] hover:bg-teal-800 border border-teal-500/50 rounded text-teal-300 shrink-0"
                                                title={`ดึงเบอร์เจ้าหน้าที่การเงิน (${setup.financeOfficerPhone})`}
                                            >
                                                <RefreshCw className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">ไปรษณีย์อิเล็กทรอนิกส์ (ถ้ามี)</label>
                                    <input type="text" value={letterMeta.contact_email} onChange={e => updateLetterMeta({ contact_email: e.target.value })} placeholder="finance@school.ac.th" className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>
                            </div>
                        </div>

                        {/* 3. ตั้งค่าสายผู้ลงนาม */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                    <Users className="w-4 h-4" /> 3. ผู้ลงนาม (ใช้ร่วมกันทั้ง 2 เอกสาร)
                                </div>
                                <div className="flex gap-2">
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1 cursor-pointer">
                                        <input type="checkbox" checked={signatories.show_budget_head} onChange={e => updateSignatories({ show_budget_head: e.target.checked })} className="accent-teal-400" />
                                        <span>แสดงหัวหน้ากลุ่มฯ</span>
                                    </label>
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1 cursor-pointer">
                                        <input type="checkbox" checked={signatories.show_deputy} onChange={e => updateSignatories({ show_deputy: e.target.checked })} className="accent-teal-400" />
                                        <span>แสดงรอง ผอ.</span>
                                    </label>
                                </div>
                            </div>

                            <datalist id="subsidy-emp-list">
                                {candidates.map(c => (
                                    <option key={c.id} value={c.fullName}>{c.position ? `${c.fullName} (${c.position})` : c.fullName}</option>
                                ))}
                            </datalist>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="text-gray-300 block mb-0.5">เจ้าหน้าที่การเงิน</label>
                                    <input type="text" list="subsidy-emp-list" value={signatories.finance_officer_name} onChange={e => updateSignatories({ finance_officer_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-0.5">ตำแหน่งเจ้าหน้าที่การเงิน</label>
                                    <input type="text" value={signatories.finance_officer_position} onChange={e => updateSignatories({ finance_officer_position: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                </div>

                                {signatories.show_budget_head && (
                                    <div>
                                        <label className="text-gray-300 block mb-0.5">หัวหน้ากลุ่มบริหารงบประมาณ</label>
                                        <input type="text" list="subsidy-emp-list" value={signatories.budget_head_name} onChange={e => updateSignatories({ budget_head_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>
                                )}
                                {signatories.show_deputy && (
                                    <div>
                                        <label className="text-gray-300 block mb-0.5">รองผู้อำนวยการกลุ่มบริหารงบประมาณ</label>
                                        <input type="text" list="subsidy-emp-list" value={signatories.deputy_name} onChange={e => updateSignatories({ deputy_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>
                                )}

                                <div>
                                    <label className="text-amber-300 font-bold block mb-0.5">รูปแบบผู้ลงนามอนุมัติ / ลงนามหนังสือออก</label>
                                    <select value={signatories.approver_mode} onChange={e => updateSignatories({ approver_mode: e.target.value as 'DIRECTOR' | 'ACTING' })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-amber-200 font-bold">
                                        <option value="DIRECTOR">ผู้อำนวยการโรงเรียน</option>
                                        <option value="ACTING">รองผู้อำนวยการ รักษาราชการแทน</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-amber-300 font-bold block mb-0.5">ชื่อ-สกุล ผู้อำนวยการ / รักษาราชการแทน</label>
                                    <input type="text" list="subsidy-emp-list" value={signatories.approver_name} onChange={e => updateSignatories({ approver_name: e.target.value })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
                                </div>
                            </div>

                            {isDeputySameAsActing && (
                                <div className="text-[11px] text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded px-3 py-1.5">
                                    * ซ่อนช่องความเห็นรองผู้อำนวยการในบันทึกภายในอัตโนมัติ เนื่องจากเป็นบุคคลเดียวกับผู้ลงนามรักษาราชการแทน
                                </div>
                            )}

                            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-gray-700">
                                <div>
                                    สถานะชุดเอกสาร:{' '}
                                    <span className={`px-2 py-0.5 rounded font-bold ${editingStatus === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>
                                        {editingStatus === 'POSTED' ? 'ส่งคืนและลงบัญชีแล้ว' : 'ฉบับร่าง / รออนุมัติ'}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={isSaving || grandTotal <= 0}
                                        onClick={handleSave}
                                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50"
                                    >
                                        <Save className="w-4 h-4" /> {editingStatus === 'POSTED' ? 'บันทึกแก้ไข + ซิงก์บัญชี' : 'บันทึกร่าง'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isPosting || grandTotal <= 0}
                                        onClick={handlePostToLedger}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                                    >
                                        <Send className="w-4 h-4" /> ยืนยันนำส่งคืน + ลงบัญชีจ่ายอัตโนมัติ
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ฝั่งขวา (4 คอลัมน์): สรุปยอด + ประวัติชุดเอกสาร */}
                    <div className="lg:col-span-4 space-y-4">
                        <div className="bg-[#002B49] border border-[#98FB98]/60 rounded-xl p-4 space-y-2">
                            <div className="text-xs text-gray-300">ยอดรวมนำส่งคืนเงินอุดหนุนครั้งนี้</div>
                            <div className="text-2xl font-mono font-bold text-[#98FB98]">{fmtAmt(grandTotal)} ฿</div>
                            <div className="text-xs text-teal-200">({toThaiBahtText(grandTotal)})</div>
                            <div className="text-[11px] text-gray-400 pt-1 border-t border-gray-700">
                                {items.length} หมวดเงิน {totalExcessStudents > 0 ? `• ส่วนเกินรวม ${totalExcessStudents} คน` : ''} • {getChannelLabel(remitChannel)}
                            </div>
                        </div>

                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                            <div className="font-bold text-sm text-teal-300 flex items-center gap-1.5">
                                <History className="w-4 h-4" /> ประวัตินำส่งคืนเงินอุดหนุน ({history.length})
                            </div>
                            {history.length === 0 ? (
                                <div className="text-center text-gray-400 py-8">ยังไม่มีประวัตินำส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน</div>
                            ) : (
                                <div className="space-y-2 max-h-[580px] overflow-y-auto pr-1">
                                    {history.map(rec => (
                                        <div key={rec.id} className={`p-3 rounded-lg border bg-[#0B1528] space-y-1.5 ${editingId === rec.id ? 'border-teal-400' : 'border-gray-700'}`}>
                                            <div className="flex justify-between items-start gap-2">
                                                <div>
                                                    <div className="font-bold text-white">
                                                        {toThaiShortDate(rec.memo_date)}
                                                        {rec.memo_no ? ` • ${rec.memo_no}` : ''}
                                                    </div>
                                                    {rec.memo_data?.letterMeta?.external_doc_no && (
                                                        <div className="text-[11px] text-sky-300">
                                                            หนังสือออก: {rec.memo_data.letterMeta.external_doc_no}
                                                        </div>
                                                    )}
                                                    <div className="text-[11px] font-mono text-[#98FB98]">
                                                        รวม {fmtAmt(rec.total_amount)} บาท ({rec.memo_data?.items?.length || 0} รายการ)
                                                    </div>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${rec.status === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-amber-900/70 text-amber-200'}`}>
                                                    {rec.status === 'POSTED' ? 'ลงบัญชีแล้ว' : 'ร่าง'}
                                                </span>
                                            </div>
                                            <div className="flex justify-end gap-1.5">
                                                <button type="button" onClick={() => handleLoadHistory(rec)} className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold text-white text-[11px] flex items-center gap-1">
                                                    <FileCheck2 className="w-3 h-3" /> เปิดดู / พิมพ์
                                                </button>
                                                <button type="button" onClick={() => handleDeleteMemo(rec)} className="p-1 text-red-400 hover:text-red-300" title="ลบชุดเอกสารนี้">
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ===================================================================== */}
            {/* === ฉบับที่ 1: บันทึกข้อความขออนุมัตินำส่งคืนเงินอุดหนุน (ภายใน) === */}
            {/* ===================================================================== */}
            {selectedDocs.internalMemo && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${selectedDocs.externalLetter ? 'print:break-after-page' : ''}`}
                    style={pageStyle}
                >
                    <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    <div className="mb-3" style={{ display: 'flex', flexDirection: 'column', gap: '5px', lineHeight: 1.3 }}>
                        <div>
                            <span className="font-bold text-[18pt] mr-3">ส่วนราชการ</span>
                            {schoolDisplayName}{affiliation ? `  ${affiliation}` : ''}
                        </div>
                        <div className="flex justify-between">
                            <div>
                                <span className="font-bold text-[18pt] mr-3">ที่</span>
                                {memoNo.trim() || `งปม. ................/${memoYearBE}`}
                            </div>
                            <div className="w-[50%]">
                                <span className="font-bold text-[18pt] mr-3">วันที่</span>
                                {toThaiMemoDate(memoDate)}
                            </div>
                        </div>
                        <div>
                            <span className="font-bold text-[18pt] mr-3">เรื่อง</span>
                            ขออนุมัตินำส่งคืนเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน
                        </div>
                        <div>
                            <span className="font-bold text-[18pt] mr-3">เรียน</span>
                            {directorSchoolTitle}
                        </div>
                    </div>

                    <div className="text-justify mb-3" style={{ textIndent: '2.5cm' }}>
                        ด้วยงานการเงิน กลุ่มบริหารงบประมาณ ได้ตรวจสอบข้อมูลจำนวนนักเรียนที่มีตัวตนอยู่จริงเปรียบเทียบกับยอดเงินอุดหนุนที่สถานศึกษาได้รับจัดสรร
                        ปรากฏว่ามีเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน ซึ่งจะต้องนำส่งคืน{affiliation || 'สำนักงานเขตพื้นที่การศึกษา'}
                        โดยวิธี{channelSummaryText} จำนวน {items.length} รายการ ดังรายละเอียดต่อไปนี้
                    </div>

                    {items.length === 0 ? (
                        <div className="border border-dashed border-gray-400 py-8 text-center text-gray-500 text-[13pt] my-4">
                            (ยังไม่ได้เพิ่มรายการนำส่งคืนเงินอุดหนุน)
                        </div>
                    ) : (
                        <table className="w-full border-collapse border border-black text-[13pt] leading-snug mb-4">
                            <thead>
                                <tr className="bg-gray-100 text-center font-bold">
                                    <th className="border border-black py-1 px-1 w-[38px]">ลำดับ</th>
                                    <th className="border border-black py-1 px-2">ประเภทเงินอุดหนุน</th>
                                    <th className="border border-black py-1 px-1.5 w-[105px]">ภาคเรียน/ระดับ</th>
                                    <th className="border border-black py-1 px-1.5 w-[90px]">เกิน (คน)</th>
                                    <th className="border border-black py-1 px-1.5 w-[105px]">จำนวนเงินคืน (บาท)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item, idx) => (
                                    <tr key={item.uid}>
                                        <td className="border border-black py-1 px-1 text-center">{idx + 1}</td>
                                        <td className="border border-black py-1 px-2">
                                            <div>{item.subsidy_category}</div>
                                            {item.reason_note && <div className="text-[11.5pt] text-gray-700">({item.reason_note})</div>}
                                        </td>
                                        <td className="border border-black py-1 px-1.5 text-center">
                                            {[item.academic_term, item.education_level].filter(Boolean).join(' ') || '-'}
                                        </td>
                                        <td className="border border-black py-1 px-1.5 text-center whitespace-nowrap">
                                            {item.excess_students > 0
                                                ? `${item.excess_students}${item.allocated_students > 0 ? ` (${item.allocated_students}-${item.eligible_students})` : ''}`
                                                : '-'}
                                        </td>
                                        <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">{fmtAmt(item.amount)}</td>
                                    </tr>
                                ))}
                                <tr className="font-bold bg-gray-50">
                                    <td colSpan={4} className="border border-black py-1 px-2 text-right">
                                        รวมเป็นเงินทั้งสิ้น ({toThaiBahtText(grandTotal)})
                                    </td>
                                    <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">{fmtAmt(grandTotal)}</td>
                                </tr>
                            </tbody>
                        </table>
                    )}

                    <div className="mb-5" style={{ textIndent: '2.5cm' }}>
                        จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติให้นำส่งคืนเงินอุดหนุนดังกล่าว และโปรดลงนามในหนังสือราชการนำส่งคืนที่แนบมาพร้อมนี้
                    </div>

                    <div className="flex justify-end pr-4 mb-5 break-inside-avoid">
                        <div className="text-center space-y-0.5 min-w-[240px]">
                            <div>........................................................</div>
                            <div>({signatories.finance_officer_name.trim() || '........................................................'})</div>
                            <div>{signatories.finance_officer_position.trim() || 'ครู/เจ้าหน้าที่การเงิน'}</div>
                            <div>{renderEditableDate('finance')}</div>
                        </div>
                    </div>

                    {(visibleShowBudgetHead || visibleShowDeputy) && (
                        <div className={`grid gap-6 mb-6 break-inside-avoid ${visibleShowBudgetHead && visibleShowDeputy ? 'grid-cols-2' : 'grid-cols-1 max-w-[300px]'}`}>
                            {visibleShowBudgetHead && (
                                <div className="text-center space-y-0.5">
                                    <div className="font-bold">{signatories.budget_head_comment}</div>
                                    <div className="pt-3">........................................................</div>
                                    <div>({signatories.budget_head_name.trim() || '........................................................'})</div>
                                    <div>{signatories.budget_head_position}</div>
                                    <div>{renderEditableDate('budget_head')}</div>
                                </div>
                            )}
                            {visibleShowDeputy && (
                                <div className="text-center space-y-0.5">
                                    <div className="font-bold">{signatories.deputy_comment}</div>
                                    <div className="pt-3">........................................................</div>
                                    <div>({signatories.deputy_name.trim() || '........................................................'})</div>
                                    <div>{signatories.deputy_position}</div>
                                    <div>{renderEditableDate('deputy')}</div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex justify-end pr-4 break-inside-avoid">
                        <div className="text-center space-y-0.5 min-w-[270px]">
                            <div className="font-bold text-[15.5pt]">อนุมัติ</div>
                            <div className="pt-3">........................................................</div>
                            <div>({signatories.approver_name.trim() || '........................................................'})</div>
                            {signatories.approver_mode === 'ACTING' ? (
                                <>
                                    <div>{signatories.approver_acting_position || 'รองผู้อำนวยการโรงเรียน'} รักษาราชการแทน</div>
                                    <div>{directorSchoolTitle}</div>
                                </>
                            ) : (
                                <div>{directorSchoolTitle}</div>
                            )}
                            <div>{renderEditableDate('approver')}</div>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 2: หนังสือราชการภายนอก (มาตรฐานขอบบน 2.5 ซม. รูปที่ 11) === */}
            {/* ===================================================================== */}
            {selectedDocs.externalLetter && (
                <div
                    className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0"
                    style={{
                        fontFamily: docFont,
                        paddingTop: '25mm',
                        paddingBottom: '20mm',
                        paddingLeft: '30mm',
                        paddingRight: '20mm',
                        fontSize: '15.5pt',
                        lineHeight: 1.2
                    }}
                >
                    {/* 1) ตราครุฑสูง 3 ซม. ห่างจากขอบบน 2.5 ซม. + แถว "ที่ ..." (ซ้าย) และส่วนราชการเจ้าของหนังสือ (ขวา) */}
                    <div style={{ position: 'relative' }}>
                        <div style={{ display: 'flex', justifyContent: 'center' }}>
                            <img
                                src="/krut.png"
                                alt="ตราครุฑ"
                                style={{ height: '3cm', width: 'auto', objectFit: 'contain', display: 'block' }}
                            />
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                marginTop: '-0.68cm'
                            }}
                        >
                            <div style={{ width: '40%', paddingRight: '0.3cm' }}>
                                ที่ {letterMeta.external_doc_no || `${school?.official_doc_prefix || 'ศธ 04......./'}........`}
                            </div>
                            <div style={{ width: '40%', marginLeft: 'auto', lineHeight: 1.25 }}>
                                <div>{schoolDisplayName}</div>
                                {letterMeta.school_address ? (
                                    <div style={{ whiteSpace: 'pre-line' }}>{letterMeta.school_address}</div>
                                ) : (
                                    affiliation && <div>{affiliation}</div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* 2) วัน เดือน ปี: เริ่มตรงแนวเส้นกึ่งกลางตัวครุฑ */}
                    <div style={{ marginLeft: '50%', marginTop: '0.45cm', marginBottom: '0.45cm' }}>
                        {toThaiExternalDate(letterMeta.external_doc_date)}
                    </div>

                    {/* 3) เรื่อง / เรียน / อ้างถึง (ถ้ามี) / สิ่งที่ส่งมาด้วย */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25cm', marginBottom: '0.45cm' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                            <span style={{ width: '1.35cm', flexShrink: 0 }}>เรื่อง</span>
                            <span style={{ flex: 1 }}>นำส่งคืนเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                            <span style={{ width: '1.35cm', flexShrink: 0 }}>เรียน</span>
                            <span style={{ flex: 1 }}>
                                {letterMeta.recipient_title || `ผู้อำนวยการ${affiliation || 'สำนักงานเขตพื้นที่การศึกษา'}`}
                            </span>
                        </div>
                        {letterMeta.reference_text.trim() && (
                            <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                                <span style={{ width: '1.7cm', flexShrink: 0 }}>อ้างถึง</span>
                                <span style={{ flex: 1 }}>{letterMeta.reference_text}</span>
                            </div>
                        )}
                        {letterMeta.enclosures.filter(Boolean).length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'flex-start' }}>
                                <span style={{ width: '2.75cm', flexShrink: 0 }}>สิ่งที่ส่งมาด้วย</span>
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.1cm' }}>
                                    {letterMeta.enclosures.filter(Boolean).map((enc, idx) => (
                                        <div key={idx} style={{ display: 'flex', alignItems: 'flex-start' }}>
                                            {letterMeta.enclosures.filter(Boolean).length > 1 && (
                                                <span style={{ width: '0.55cm', flexShrink: 0 }}>{idx + 1}.</span>
                                            )}
                                            <span style={{ flex: 1 }}>{enc}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 4) เนื้อหาหนังสือ (ย่อหน้า 2.5 ซม.) */}
                    <div className="text-justify" style={{ textIndent: '2.5cm', marginBottom: '0.32cm' }}>
                        ด้วย {schoolDisplayName} ได้รับจัดสรรโอนเงินอุดหนุนตามโครงการสนับสนุนค่าใช้จ่ายในการจัดการศึกษา
                        ตั้งแต่ระดับอนุบาลจนจบการศึกษาขั้นพื้นฐาน และได้ตรวจสอบจำนวนนักเรียนที่มีตัวตนอยู่จริงเปรียบเทียบกับยอดที่ได้รับจัดสรรแล้ว
                        พบว่ามีเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนที่พึงได้รับเงิน จำนวน {items.length} รายการ
                        รวมเป็นเงินทั้งสิ้น <span className="font-bold">{fmtAmt(grandTotal)}</span> บาท ({toThaiBahtText(grandTotal)}) ดังรายละเอียดต่อไปนี้
                    </div>

                    {items.length > 0 && (
                        <div style={{ marginLeft: '2.5cm', marginBottom: '0.35cm', display: 'flex', flexDirection: 'column', gap: '0.12cm' }}>
                            {items.map((item, idx) => (
                                <div key={item.uid}>
                                    {idx + 1}. {item.subsidy_category}
                                    {item.academic_term ? ` (${item.academic_term}` : ''}
                                    {item.education_level ? `${item.academic_term ? ' ' : ' ('}${item.education_level}` : ''}
                                    {item.academic_term || item.education_level ? ')' : ''}
                                    {item.excess_students > 0
                                        ? ` เกิน ${item.excess_students} คน${item.rate_per_student > 0 ? ` อัตราคนละ ${fmtAmt(item.rate_per_student)} บาท` : ''}`
                                        : ''}
                                    {' '}จำนวนเงิน <span className="font-bold">{fmtAmt(item.amount)}</span> บาท
                                </div>
                            ))}
                            <div className="font-bold" style={{ paddingTop: '0.12cm' }}>
                                รวมเป็นเงินทั้งสิ้น {fmtAmt(grandTotal)} บาท ({toThaiBahtText(grandTotal)})
                            </div>
                        </div>
                    )}

                    <div className="text-justify" style={{ textIndent: '2.5cm', marginBottom: '0.35cm' }}>
                        ในการนี้ {schoolDisplayName} จึงขอนำส่งคืนเงินอุดหนุนที่รับมาเกินกว่าจำนวนนักเรียนดังกล่าว
                        โดยวิธี{channelSummaryText} พร้อมเอกสารหลักฐานที่เกี่ยวข้อง เพื่อโปรดดำเนินการรับเงินคืนและนำส่งคลังตามระเบียบต่อไป
                        ทั้งนี้ ขอความอนุเคราะห์ออกใบเสร็จรับเงินให้แก่สถานศึกษาเพื่อเก็บไว้เป็นหลักฐานทางบัญชี
                    </div>

                    <div style={{ textIndent: '2.5cm', marginBottom: '0.55cm' }}>
                        จึงเรียนมาเพื่อโปรดพิจารณาดำเนินการ
                    </div>

                    {/* 5) คำลงท้ายและผู้ลงนาม */}
                    <div style={{ breakInside: 'avoid', marginTop: '0.5cm' }}>
                        <div style={{ marginLeft: '50%', marginBottom: '1.8cm' }}>
                            ขอแสดงความนับถือ
                        </div>
                        <div
                            style={{
                                marginLeft: 'calc(50% + 1.55cm - 4.2cm)',
                                width: '8.4cm',
                                textAlign: 'center',
                                lineHeight: 1.3
                            }}
                        >
                            <div>({signatories.approver_name.trim() || '........................................................'})</div>
                            {signatories.approver_mode === 'ACTING' ? (
                                <>
                                    <div>{signatories.approver_acting_position || 'รองผู้อำนวยการโรงเรียน'} รักษาราชการแทน</div>
                                    <div>{directorSchoolTitle}</div>
                                </>
                            ) : (
                                <div>{directorSchoolTitle}</div>
                            )}
                        </div>
                    </div>

                    {/* 6) ส่วนราชการเจ้าของเรื่อง + โทร. เจ้าหน้าที่การเงิน */}
                    <div style={{ marginTop: '1.8cm', fontSize: '14pt', lineHeight: 1.3, breakInside: 'avoid' }}>
                        <div>{letterMeta.contact_unit || 'กลุ่มบริหารงบประมาณ (งานการเงิน)'}</div>
                        <div style={{ display: 'flex', alignItems: 'baseline' }}>
                            <span style={{ marginRight: '0.2cm', whiteSpace: 'nowrap' }}>โทร.</span>
                            <input
                                type="text"
                                value={letterMeta.contact_phone}
                                onChange={e => updateLetterMeta({ contact_phone: e.target.value })}
                                placeholder="..........................."
                                style={{ width: '5.5cm' }}
                                className="bg-amber-50/80 hover:bg-amber-100 focus:bg-amber-100 border-b border-dashed border-amber-400 focus:outline-none print:hidden"
                                title="คลิกเพื่อแก้ไขหมายเลขโทรศัพท์เจ้าหน้าที่การเงินได้อย่างอิสระ"
                            />
                            <span className="hidden print:inline">
                                {letterMeta.contact_phone.trim() || '...........................'}
                            </span>
                        </div>
                        {letterMeta.contact_email && (
                            <div>ไปรษณีย์อิเล็กทรอนิกส์ {letterMeta.contact_email}</div>
                        )}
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