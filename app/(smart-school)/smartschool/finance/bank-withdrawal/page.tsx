'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Landmark, ArrowLeft, Plus, Trash2, Save, Printer, CheckCircle2,
    AlertTriangle, Eye, EyeOff, FileCheck2, Send, Wallet, Users, History, Filter, RefreshCw
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import { type DirectorCandidate } from '../signatoryActions'
import {
    getBankWithdrawalSetup,
    getNextWithdrawalDocNo,
    saveBankWithdrawalMemo,
    postBankWithdrawalToLedger,
    deleteBankWithdrawalMemo,
    type BankWithdrawalSetupData,
    type WithdrawalLineItem,
    type BankReserveConfig,
    type WithdrawalSignatories,
    type CashLimitSettings,
    type CandidateWithdrawalItem,
    type WithdrawnRefInfo
} from './actions'

const LOCAL_CASH_LIMIT_KEY = 'niivaa_bank_withdrawal_cash_limit_v1'
const LOCAL_SIGNATORY_PREF_KEY = 'niivaa_bank_withdrawal_signatories_v1'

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

function evaluateBankCashLimit(bank: any, settings: CashLimitSettings) {
    const text = `${bank?.fund_type || ''} ${bank?.alias_name || ''}`
    const lunchExtra = settings.has_non_budget_lunch ? 20000 : 0

    if (text.includes('รายได้') || text.includes('บำรุงการศึกษา') || text.includes('บริจาค')) {
        const base = settings.student_count_over_120 ? 30000 : 20000
        return {
            ruleCategory: 'REVENUE' as const,
            limit: base + lunchExtra,
            ruleNote: `อำนาจเก็บเงินสำรองจ่าย ณ ที่ทำการ ไม่เกิน ${fmtAmt(base + lunchExtra)} บาท (${settings.student_count_over_120 ? 'นักเรียนเกิน 120 คน 30,000 บาท' : 'นักเรียนไม่เกิน 120 คน 20,000 บาท'}${settings.has_non_budget_lunch ? ' + อาหารกลางวันฯ 20,000 บาท' : ''} ตามประกาศ สพฐ. 16 ก.พ. 2549)`
        }
    }

    if (
        text.includes('อุดหนุน') ||
        text.includes('หนังสือ') ||
        text.includes('อุปกรณ์') ||
        text.includes('เครื่องแบบ') ||
        text.includes('ปัจจัยพื้นฐาน')
    ) {
        const base = 10000
        return {
            ruleCategory: 'SUBSIDY' as const,
            limit: base + lunchExtra,
            ruleNote: `อำนาจเก็บรักษาเงินสด ณ ที่ทำการ ไม่เกิน ${fmtAmt(base + lunchExtra)} บาท (เงินอุดหนุนทั่วไป 10,000 บาท${settings.has_non_budget_lunch ? ' + อาหารกลางวันฯ 20,000 บาท' : ''})`
        }
    }

    return {
        ruleCategory: 'OTHER' as const,
        limit: 10000 + lunchExtra,
        ruleNote: `เก็บรักษาเงินสด ณ ที่ทำการตามระเบียบฯ ไม่เกิน ${fmtAmt(10000 + lunchExtra)} บาท`
    }
}

export default function BankWithdrawalMemoPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [isPosting, setIsPosting] = useState(false)
    const [setupError, setSetupError] = useState<string | null>(null)

    const [setup, setSetup] = useState<BankWithdrawalSetupData | null>(null)
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [showCashLimitNoteOnPrint, setShowCashLimitNoteOnPrint] = useState(true)

    const [pickerTab, setPickerTab] = useState<'LOAN' | 'ACTIVITY_REQUEST' | 'VOUCHER'>('LOAN')
    const [hideAlreadyWithdrawn, setHideAlreadyWithdrawn] = useState(true)

    // ข้อมูลบันทึกฉบับที่กำลังจัดทำ
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editingStatus, setEditingStatus] = useState<'DRAFT' | 'POSTED'>('DRAFT')
    const [originSubdepartmentId, setOriginSubdepartmentId] = useState('')
    const [memoNo, setMemoNo] = useState('')
    const [memoDate, setMemoDate] = useState(() => toTodayYMD())
    const [items, setItems] = useState<WithdrawalLineItem[]>([])
    const [reserves, setReserves] = useState<Record<string, BankReserveConfig>>({})

    const [cashLimitSettings, setCashLimitSettings] = useState<CashLimitSettings>({
        student_count_over_120: true,
        has_non_budget_lunch: false
    })

    const [signatories, setSignatories] = useState<WithdrawalSignatories>({
        finance_officer_name: '',
        finance_officer_position: 'ครู/เจ้าหน้าที่การเงิน',
        show_budget_head: true,
        budget_head_name: '',
        budget_head_position: 'หัวหน้ากลุ่มบริหารงบประมาณ',
        budget_head_comment: 'ได้ตรวจสอบแล้ว ถูกต้อง เห็นควรอนุมัติ',
        show_deputy: true,
        deputy_name: '',
        deputy_position: 'รองผู้อำนวยการกลุ่มบริหารงบประมาณ',
        deputy_comment: 'เห็นควรอนุมัติ',
        approver_mode: 'DIRECTOR',
        approver_name: '',
        approver_acting_position: 'รองผู้อำนวยการโรงเรียน',
        approver_date: ''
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

        setSigDates({
            finance: val,
            budget_head: val,
            deputy: val,
            approver: val
        })
    }

    useEffect(() => {
        applyDateMode(dateMode, memoDate)
    }, [memoDate])

    const renderEditableDate = (key: string, width = '4.2cm', prefix = '') => (
        <span className="inline-flex items-center justify-center">
            {prefix && <span className="mr-1 whitespace-nowrap">{prefix}</span>}
            <input
                type="text"
                value={sigDates[key] ?? '........../........../..........'}
                onChange={e => setSigDates(prev => ({ ...prev, [key]: e.target.value }))}
                style={{ width }}
                className="text-center bg-amber-50/80 hover:bg-amber-100 focus:bg-amber-100 border-b border-dashed border-amber-400 focus:outline-none print:bg-transparent print:border-none"
                title="คลิกเพื่อแก้ไขวันที่ได้อย่างอิสระ"
            />
        </span>
    )

    const loadSetup = async (preserveCurrentDocNo = false) => {
        const res = await getBankWithdrawalSetup()
        if (res.success) {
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

            if (!preserveCurrentDocNo) {
                const defaultSubdeptId = data.defaultSubdepartmentId || ''
                setOriginSubdepartmentId(prev => prev || defaultSubdeptId)

                const fullDocNo = data.autoDocInfo?.full_doc_no
                if (fullDocNo) {
                    setMemoNo(prev => prev || fullDocNo)
                }
            }
        } else {
            setSetupError(res.error || 'ไม่สามารถโหลดข้อมูลตั้งต้นได้')
        }
        setIsLoading(false)
    }

    useEffect(() => {
        try {
            const rawBank = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (rawBank) setLocalBankMap(JSON.parse(rawBank))

            const rawLimit = localStorage.getItem(LOCAL_CASH_LIMIT_KEY)
            if (rawLimit) setCashLimitSettings(JSON.parse(rawLimit))

            const rawSig = localStorage.getItem(LOCAL_SIGNATORY_PREF_KEY)
            if (rawSig) setSignatories(prev => ({ ...prev, ...JSON.parse(rawSig) }))
        } catch {
            // ignore
        }
        loadSetup()
    }, [])

    const refreshAutoDocNo = async (subId: string, targetDate: string) => {
        if (!setup?.school?.id || !subId) return
        const res = await getNextWithdrawalDocNo(setup.school.id, subId, targetDate)
        if (res.success) {
            setMemoNo(res.data.full_doc_no)
        }
    }

    const handleSubDeptChange = async (subId: string) => {
        setOriginSubdepartmentId(subId)
        if (subId && !editingId) {
            await refreshAutoDocNo(subId, memoDate)
        }
    }

    const handleMemoDateChange = async (nextDate: string) => {
        setMemoDate(nextDate)
        if (!editingId && originSubdepartmentId) {
            await refreshAutoDocNo(originSubdepartmentId, nextDate)
        }
    }

    const updateCashLimitSettings = (patch: Partial<CashLimitSettings>) => {
        setCashLimitSettings(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(LOCAL_CASH_LIMIT_KEY, JSON.stringify(next))
            } catch {
                // ignore
            }
            return next
        })
    }

    const updateSignatories = (patch: Partial<WithdrawalSignatories>) => {
        setSignatories(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(LOCAL_SIGNATORY_PREF_KEY, JSON.stringify(next))
            } catch {
                // ignore
            }
            return next
        })
    }

    const bankAccounts: any[] = setup?.bankAccounts || []
    const departments: any[] = setup?.departments || []
    const allFundTypes: string[] = setup?.allFundTypes || []
    const cashByBankId: Record<string, number> = setup?.cashByBankId || {}
    const candidates: DirectorCandidate[] = setup?.signatoryContext?.candidates || []
    const history: any[] = setup?.history || []
    const school = setup?.school || null
    const withdrawnByMemoMap: Record<string, WithdrawnRefInfo> = setup?.withdrawnByMemoMap || {}

    const isWithdrawnElsewhere = (uid: string): WithdrawnRefInfo | null => {
        const ref = withdrawnByMemoMap[uid]
        if (!ref) return null
        if (editingId && ref.memo_id === editingId) return null
        return ref
    }

    const filterCandidatesByWithdrawn = (list: CandidateWithdrawalItem[]) => {
        if (!hideAlreadyWithdrawn) return list
        return list.filter(c => !isWithdrawnElsewhere(c.uid))
    }

    const visibleLoanCandidates = useMemo(
        () => filterCandidatesByWithdrawn(setup?.loanCandidates || []),
        [setup?.loanCandidates, withdrawnByMemoMap, editingId, hideAlreadyWithdrawn]
    )

    const visibleActivityRequestCandidates = useMemo(
        () => filterCandidatesByWithdrawn(setup?.activityRequestCandidates || []),
        [setup?.activityRequestCandidates, withdrawnByMemoMap, editingId, hideAlreadyWithdrawn]
    )

    const visibleVoucherCandidates = useMemo(
        () => filterCandidatesByWithdrawn(setup?.voucherCandidates || []),
        [setup?.voucherCandidates, withdrawnByMemoMap, editingId, hideAlreadyWithdrawn]
    )

    const activeCandidates: CandidateWithdrawalItem[] =
        pickerTab === 'LOAN'
            ? visibleLoanCandidates
            : pickerTab === 'ACTIVITY_REQUEST'
                ? visibleActivityRequestCandidates
                : visibleVoucherCandidates

    const hiddenCountInActiveTab = useMemo(() => {
        const rawList: CandidateWithdrawalItem[] =
            pickerTab === 'LOAN'
                ? (setup?.loanCandidates || [])
                : pickerTab === 'ACTIVITY_REQUEST'
                    ? (setup?.activityRequestCandidates || [])
                    : (setup?.voucherCandidates || [])
        return rawList.filter(c => Boolean(isWithdrawnElsewhere(c.uid))).length
    }, [pickerTab, setup, withdrawnByMemoMap, editingId])

    const getBankDisplay = (bank: any) => {
        const secret = localBankMap[bank.account_code]
        const name = showRealBankInfo && secret?.real_account_name ? secret.real_account_name : bank.alias_name
        const no = showRealBankInfo && secret?.real_account_no ? secret.real_account_no : `[${bank.account_code}]`
        const bName = String(bank.bank_name || 'กรุงไทย').trim()
        const bankTitle = bName.startsWith('ธนาคาร') ? bName : `ธนาคาร${bName}`
        return { name, no, bankTitle }
    }

    const toggleCandidateItem = (cand: CandidateWithdrawalItem) => {
        const exists = items.some(i => i.uid === cand.uid)
        if (exists) {
            setItems(prev => prev.filter(i => i.uid !== cand.uid))
        } else {
            setItems(prev => [
                ...prev,
                {
                    uid: cand.uid,
                    source_type: cand.source_type,
                    source_id: cand.source_id,
                    doc_no: cand.doc_no,
                    description: cand.description,
                    fund_type: cand.fund_type,
                    bank_account_id: cand.suggested_bank_account_id,
                    amount: cand.amount
                }
            ])
        }
    }

    const handleAddManualRow = (bankId?: string) => {
        const targetBankId = bankId || bankAccounts[0]?.id || ''
        const bank = bankAccounts.find(b => b.id === targetBankId)
        setItems(prev => [
            ...prev,
            {
                uid: `MANUAL_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                source_type: 'MANUAL',
                doc_no: '',
                description: '',
                fund_type: bank?.fund_type || allFundTypes[0] || 'เงินอุดหนุนรายหัว',
                bank_account_id: targetBankId,
                amount: 0
            }
        ])
    }

    const toggleReserveForBank = (bank: any, enabled: boolean) => {
        setReserves(prev => ({
            ...prev,
            [bank.id]: {
                bank_account_id: bank.id,
                enabled,
                fund_type: prev[bank.id]?.fund_type || bank.fund_type || 'เงินอุดหนุนรายหัว',
                amount: prev[bank.id]?.amount || 0
            }
        }))
    }

    const updateReserveForBank = (bankId: string, patch: Partial<BankReserveConfig>) => {
        setReserves(prev => ({
            ...prev,
            [bankId]: {
                bank_account_id: bankId,
                enabled: true,
                fund_type: prev[bankId]?.fund_type || 'เงินอุดหนุนรายหัว',
                amount: prev[bankId]?.amount || 0,
                ...patch
            }
        }))
    }

    const activeBankGroups = useMemo(() => {
        return bankAccounts
            .map(bank => {
                const bankItems = items.filter(i => i.bank_account_id === bank.id)
                const reserve = reserves[bank.id]
                const hasReserve = Boolean(reserve?.enabled && Number(reserve?.amount || 0) > 0)
                if (bankItems.length === 0 && !reserve?.enabled) return null

                const itemsSum = bankItems.reduce((s, i) => s + Number(i.amount || 0), 0)
                const reserveAmt = hasReserve ? Number(reserve?.amount || 0) : 0
                const totalWithdraw = Number((itemsSum + reserveAmt).toFixed(2))
                const currentCash = Number(cashByBankId[bank.id] || 0)
                const projectedCash = Number((currentCash + reserveAmt).toFixed(2))
                const limitMeta = evaluateBankCashLimit(bank, cashLimitSettings)
                const isOverLimit = projectedCash > limitMeta.limit + 0.005

                return {
                    bank,
                    items: bankItems,
                    reserve: reserve || {
                        bank_account_id: bank.id,
                        enabled: false,
                        fund_type: bank.fund_type || '',
                        amount: 0
                    },
                    hasReserve,
                    reserveAmt,
                    totalWithdraw,
                    currentCash,
                    projectedCash,
                    limitMeta,
                    isOverLimit
                }
            })
            .filter((g): g is NonNullable<typeof g> => g !== null)
    }, [bankAccounts, items, reserves, cashByBankId, cashLimitSettings])

    const grandTotalWithdraw = useMemo(
        () => Number(activeBankGroups.reduce((s, g) => s + g.totalWithdraw, 0).toFixed(2)),
        [activeBankGroups]
    )

    const hasAnyOverLimit = activeBankGroups.some(g => g.isOverLimit)
    const totalLineItemCount = items.filter(i => Number(i.amount) > 0).length
    const hasLoanItems = items.some(i => i.source_type === 'LOAN' && Number(i.amount) > 0)
    const hasNonLoanItems = items.some(i => i.source_type !== 'LOAN' && Number(i.amount) > 0)

    const introParagraph = useMemo(() => {
        if (hasLoanItems && hasNonLoanItems) {
            return `ตามที่โรงเรียนได้อนุมัติจ่ายเงินยืม และอนุมัติจ่ายเงินตามฎีกาจ่ายเงิน/คำขอใช้งบประมาณ จำนวน ${totalLineItemCount} รายการ เพื่อดำเนินการจ่ายเงินให้เป็นไปด้วยความเรียบร้อย งานการเงิน กลุ่มบริหารงบประมาณ จึงขออนุมัติถอนเงินจากธนาคาร ดังรายละเอียดต่อไปนี้`
        }
        if (hasLoanItems) {
            return `ตามที่โรงเรียนได้อนุมัติจ่ายเงินยืม จำนวน ${totalLineItemCount} รายการ เพื่อดำเนินการจ่ายเงินให้เป็นไปด้วยความเรียบร้อย งานการเงิน กลุ่มบริหารงบประมาณ จึงขออนุมัติถอนเงินจากธนาคาร ดังรายละเอียดต่อไปนี้`
        }
        if (hasNonLoanItems) {
            return `ตามที่โรงเรียนได้อนุมัติจ่ายเงินตามฎีกาจ่ายเงิน/คำขอใช้งบประมาณ จำนวน ${totalLineItemCount} รายการ เพื่อดำเนินการจ่ายเงินให้เป็นไปด้วยความเรียบร้อย งานการเงิน กลุ่มบริหารงบประมาณ จึงขออนุมัติถอนเงินจากธนาคาร ดังรายละเอียดต่อไปนี้`
        }
        return `เพื่อให้การสำรองจ่าย ณ ที่ทำการและการบริหารจัดการเงินสดของสถานศึกษาเป็นไปด้วยความเรียบร้อย งานการเงิน กลุ่มบริหารงบประมาณ จึงขออนุมัติถอนเงินจากธนาคาร ดังรายละเอียดต่อไปนี้`
    }, [hasLoanItems, hasNonLoanItems, totalLineItemCount])

    const handleResetNew = async () => {
        const todayStr = toTodayYMD()
        setEditingId(null)
        setEditingStatus('DRAFT')
        setMemoDate(todayStr)
        setItems([])
        setReserves({})
        const subId = originSubdepartmentId || setup?.defaultSubdepartmentId || ''
        if (subId) {
            setOriginSubdepartmentId(subId)
            await refreshAutoDocNo(subId, todayStr)
        } else {
            setMemoNo('')
        }
    }

    const handleLoadHistory = (rec: any) => {
        const md = rec.memo_data || {}
        setEditingId(rec.id)
        setEditingStatus(rec.status === 'POSTED' ? 'POSTED' : 'DRAFT')
        setOriginSubdepartmentId(md.origin_subdepartment_id || setup?.defaultSubdepartmentId || '')
        setMemoNo(rec.memo_no || '')
        setMemoDate(rec.memo_date || toTodayYMD())
        setItems(Array.isArray(md.items) ? md.items : [])
        setReserves(md.reserves || {})
        if (md.cashLimitSettings) setCashLimitSettings(md.cashLimitSettings)
        if (md.signatories) setSignatories(prev => ({ ...prev, ...md.signatories }))
        if (md.show_cash_limit_note_on_print !== undefined) {
            setShowCashLimitNoteOnPrint(Boolean(md.show_cash_limit_note_on_print))
        }
    }

    const handleSave = async () => {
        if (!school?.id) return null
        setIsSaving(true)
        try {
            const res = await saveBankWithdrawalMemo({
                id: editingId || undefined,
                schoolId: school.id,
                origin_subdepartment_id: originSubdepartmentId || undefined,
                memo_no: memoNo,
                memo_date: memoDate,
                items,
                reserves,
                cashLimitSettings,
                signatories,
                show_cash_limit_note_on_print: showCashLimitNoteOnPrint
            })
            if (res.success) {
                const record = res.record
                setEditingId(record.id)
                setEditingStatus(record.status === 'POSTED' ? 'POSTED' : 'DRAFT')
                if (record.memo_no) setMemoNo(record.memo_no)
                await loadSetup(true)
                alert(
                    record.status === 'POSTED'
                        ? 'อัปเดตบันทึกและซิงก์รายการบัญชี + รายงานที่เกี่ยวข้องเรียบร้อยแล้ว'
                        : 'บันทึกร่างขออนุมัติถอนเงินจากธนาคารเรียบร้อยแล้ว'
                )
                return record.id as string
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
                return null
            }
        } finally {
            setIsSaving(false)
        }
    }

    const handlePostToLedger = async () => {
        if (!school?.id) return
        if (hasAnyOverLimit) {
            const ok = confirm('พบยอดเงินสดสำรองจ่ายรวมเกินเพดานตามระเบียบฯ ยืนยันที่จะอนุมัติและลงบัญชีถอนเงินต่อหรือไม่?')
            if (!ok) return
        }
        setIsPosting(true)
        try {
            const saveRes = await saveBankWithdrawalMemo({
                id: editingId || undefined,
                schoolId: school.id,
                origin_subdepartment_id: originSubdepartmentId || undefined,
                memo_no: memoNo,
                memo_date: memoDate,
                items,
                reserves,
                cashLimitSettings,
                signatories,
                show_cash_limit_note_on_print: showCashLimitNoteOnPrint
            })
            if (!saveRes.success) {
                alert('บันทึกไม่สำเร็จ: ' + saveRes.error)
                return
            }

            const record = saveRes.record
            const targetId = record.id
            setEditingId(targetId)
            if (record.memo_no) setMemoNo(record.memo_no)

            const postRes = await postBankWithdrawalToLedger(targetId)
            if (postRes.success) {
                setEditingStatus('POSTED')
                await loadSetup(true)
                alert(`ลงบัญชี "เปลี่ยนสภาพถอนจากธนาคาร" จำนวน ${postRes.linkedCount} รายการ และอัปเดตรายงานที่เกี่ยวข้องเรียบร้อยแล้ว`)
            } else {
                alert('ลงบัญชีไม่สำเร็จ: ' + postRes.error)
            }
        } finally {
            setIsPosting(false)
        }
    }

    const handleDeleteMemo = async (rec: any) => {
        const msg =
            rec.status === 'POSTED'
                ? `บันทึกนี้ลงบัญชีถอนเงินไปแล้ว การลบจะลบรายการถอนที่ผูกไว้และคำนวณรายงานประจำวันใหม่ทั้งหมด ยืนยันลบหรือไม่?`
                : `ยืนยันลบบันทึกขออนุมัติถอนเงินวันที่ ${toThaiShortDate(rec.memo_date)} ใช่หรือไม่?`
        if (!confirm(msg)) return

        const res = await deleteBankWithdrawalMemo(rec.id)
        if (res.success) {
            if (editingId === rec.id) await handleResetNew()
            else await loadSetup(true)
        } else {
            alert('ลบไม่สำเร็จ: ' + res.error)
        }
    }

    const isDeputySameAsActing =
        signatories.approver_mode === 'ACTING' &&
        signatories.deputy_name.trim() !== '' &&
        signatories.deputy_name.trim() === signatories.approver_name.trim()

    const visibleShowBudgetHead = signatories.show_budget_head
    const visibleShowDeputy = signatories.show_deputy && !isDeputySameAsActing

    const rawSchoolName = String(school?.name || 'โรงเรียน').trim()
    const schoolDisplayName = rawSchoolName
        ? (rawSchoolName.startsWith('โรงเรียน') ? rawSchoolName : `โรงเรียน${rawSchoolName}`)
        : 'โรงเรียน'
    const directorSchoolTitle = `ผู้อำนวยการ${schoolDisplayName}`
    const affiliation = String(school?.educational_service_area || '').trim()

    const memoYearBE = (() => {
        const m = memoDate.match(/^(\d{4})/)
        return m ? Number(m[1]) + 543 : new Date().getFullYear() + 543
    })()

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        paddingTop: '22mm',
        paddingBottom: '18mm',
        paddingLeft: '28mm',
        paddingRight: '20mm',
        fontSize: '14.5pt',
        lineHeight: 1.2
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบบันทึกขออนุมัติถอนเงินจากธนาคาร...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แผงควบคุมและจัดทำบันทึก (ซ่อนตอนพิมพ์) ================= */}
            <div className="max-w-[1440px] mx-auto space-y-4 mb-6 print:hidden">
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
                            <Landmark className="w-5 h-5" /> บันทึกข้อความขออนุมัติถอนเงินจากธนาคาร
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ดึงสัญญายืมเงินรอจ่าย คำขออนุมัติใช้งบ และฎีกาจ่ายเงินแยกตามบัญชีอัตโนมัติ ออกเลขหนังสืออัตโนมัติ และลงบัญชีอัตโนมัติ
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                            type="button"
                            onClick={handleResetNew}
                            className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <Plus className="w-4 h-4" /> สร้างฉบับใหม่
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowRealBankInfo(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border flex items-center gap-1 ${showRealBankInfo ? 'bg-teal-700 border-teal-300' : 'bg-[#0B1528] border-amber-500/60 text-amber-300'
                                }`}
                        >
                            {showRealBankInfo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            {showRealBankInfo ? 'สวมชื่อ/เลขบัญชีจริง' : 'แสดงรหัสแทน'}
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
                            disabled={grandTotalWithdraw <= 0}
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์บันทึกข้อความ (A4)
                        </button>
                    </div>
                </div>
                {(setupError || (setup?.warnings && setup.warnings.length > 0)) && (
                    <div className="bg-red-950/70 border border-red-500 rounded-xl px-4 py-3 text-xs text-red-200 space-y-1">
                        {setupError && <div className="font-bold">เกิดข้อผิดพลาดในการโหลดข้อมูลหลัก: {setupError}</div>}
                        {(setup?.warnings || []).map((w: string, idx: number) => (
                            <div key={idx}>• แจ้งเตือนตาราง: {w}</div>
                        ))}
                    </div>
                )}

                {/* ตั้งค่างานย่อยต้นเรื่อง + เลขที่/วันที่บันทึก + เกณฑ์วงเงินสด */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="w-60">
                            <label className="text-amber-300 font-bold block mb-1">
                                งานย่อยต้นเรื่อง (ออกเลขที่อัตโนมัติ)
                            </label>
                            <select
                                value={originSubdepartmentId}
                                onChange={e => handleSubDeptChange(e.target.value)}
                                className="w-full bg-[#0B1528] border border-amber-500/60 rounded-lg px-2.5 py-2 text-amber-200 font-bold"
                            >
                                <option value="">-- เลือกงานย่อยต้นเรื่อง --</option>
                                {departments.map((d: any) => (
                                    <option key={d.subdepartment_id} value={String(d.subdepartment_id)}>
                                        {d.subdepartment_name} ({d.doc_prefix || d.department_id})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="w-52">
                            <label className="text-teal-300 font-bold block mb-1">ที่บันทึกข้อความ</label>
                            <div className="flex gap-1">
                                <input
                                    type="text"
                                    value={memoNo}
                                    onChange={e => setMemoNo(e.target.value)}
                                    placeholder={`เช่น งปม.05 001/${memoYearBE}`}
                                    className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-3 py-2 text-white font-bold"
                                />
                                {originSubdepartmentId && (
                                    <button
                                        type="button"
                                        onClick={() => refreshAutoDocNo(originSubdepartmentId, memoDate)}
                                        className="px-2 bg-[#0B1528] hover:bg-teal-800 border border-teal-500/50 rounded-lg text-teal-300 shrink-0"
                                        title="ดึงเลขที่รันถัดไปล่าสุด"
                                    >
                                        <RefreshCw className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="w-40">
                            <label className="text-teal-300 font-bold block mb-1">วันที่บันทึก / วันที่ถอน</label>
                            <input
                                type="date"
                                value={memoDate}
                                onChange={e => handleMemoDateChange(e.target.value)}
                                className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-2.5 py-2 text-white font-bold"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                            <label className="flex items-center gap-1.5 bg-[#0B1528] border border-amber-500/50 rounded-lg px-3 py-2 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={cashLimitSettings.student_count_over_120}
                                    onChange={e => updateCashLimitSettings({ student_count_over_120: e.target.checked })}
                                    className="accent-amber-400"
                                />
                                <span className="text-amber-200">นักเรียนเกิน 120 คน (รายได้ฯ 30,000 ฿)</span>
                            </label>
                            <label className="flex items-center gap-1.5 bg-[#0B1528] border border-amber-500/50 rounded-lg px-3 py-2 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={cashLimitSettings.has_non_budget_lunch}
                                    onChange={e => updateCashLimitSettings({ has_non_budget_lunch: e.target.checked })}
                                    className="accent-amber-400"
                                />
                                <span className="text-amber-200">จัดอาหารกลางวันที่มิใช่เงินงบฯ (+20,000 ฿)</span>
                            </label>
                            <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={showCashLimitNoteOnPrint}
                                    onChange={e => setShowCashLimitNoteOnPrint(e.target.checked)}
                                    className="accent-teal-400"
                                />
                                <span>พิมพ์อ้างอิงวงเงินสำรองจ่าย</span>
                            </label>
                        </div>
                    </div>

                    {/* แถบจัดการวันที่ลงนาม */}
                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-gray-700/80">
                        <span className="text-teal-300 font-bold">จัดการวันที่ลงนาม:</span>
                        <button
                            type="button"
                            onClick={() => applyDateMode('SEMI_AUTO')}
                            className={`px-3 py-1 rounded-lg border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'
                                }`}
                        >
                            กึ่งอัตโนมัติ (........ / เดือน / ปี)
                        </button>
                        <button
                            type="button"
                            onClick={() => applyDateMode('FULL_AUTO')}
                            className={`px-3 py-1 rounded-lg border font-bold ${dateMode === 'FULL_AUTO' ? 'bg-teal-600 border-teal-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'
                                }`}
                        >
                            เติมวันที่เต็มอัตโนมัติ
                        </button>
                        <button
                            type="button"
                            onClick={() => applyDateMode('BLANK')}
                            className={`px-3 py-1 rounded-lg border font-bold ${dateMode === 'BLANK' ? 'bg-teal-600 border-teal-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'
                                }`}
                        >
                            เว้นจุดประทั้งหมด
                        </button>
                        <span className="text-amber-300 text-[11px] ml-auto">
                            - คลิกที่วันที่บนหน้า A4 ด้านล่างเพื่อพิมพ์แก้ไขอิสระได้ทุกจุด
                        </span>
                    </div>
                </div>

                {/* โครงสร้าง 2 ฝั่ง */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                    {/* ฝั่งซ้าย (8 คอลัมน์) */}
                    <div className="lg:col-span-8 space-y-4">
                        {/* 1. แผงเลือกดึงรายการจากระบบ */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                    <Wallet className="w-4 h-4" /> 1. เลือกรายการที่รอจ่าย (สัญญายืม / คำขออนุมัติ / ฎีกาจ่ายเงินสด)
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={hideAlreadyWithdrawn}
                                            onChange={e => setHideAlreadyWithdrawn(e.target.checked)}
                                            className="accent-teal-400"
                                        />
                                        <Filter className="w-3 h-3 text-teal-300" />
                                        <span>ซ่อนที่เคยขอถอนแล้ว{hiddenCountInActiveTab > 0 ? ` (${hiddenCountInActiveTab})` : ''}</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => handleAddManualRow()}
                                        className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold text-white flex items-center gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> เพิ่มแถวเอง
                                    </button>
                                </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setPickerTab('LOAN')}
                                    className={`px-3 py-1.5 rounded-lg font-bold ${pickerTab === 'LOAN'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-[#0B1528] text-gray-300 border border-gray-600 hover:border-amber-400'
                                        }`}
                                >
                                    สัญญายืมเงินรอจ่าย ({visibleLoanCandidates.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPickerTab('ACTIVITY_REQUEST')}
                                    className={`px-3 py-1.5 rounded-lg font-bold ${pickerTab === 'ACTIVITY_REQUEST'
                                        ? 'bg-sky-600 text-white'
                                        : 'bg-[#0B1528] text-gray-300 border border-gray-600 hover:border-sky-400'
                                        }`}
                                >
                                    คำขออนุมัติใช้งบ ({visibleActivityRequestCandidates.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPickerTab('VOUCHER')}
                                    className={`px-3 py-1.5 rounded-lg font-bold ${pickerTab === 'VOUCHER'
                                        ? 'bg-teal-600 text-white'
                                        : 'bg-[#0B1528] text-gray-300 border border-gray-600 hover:border-teal-400'
                                        }`}
                                >
                                    ฎีกาจ่ายเงินสด ({visibleVoucherCandidates.length})
                                </button>
                            </div>

                            <div className="max-h-56 overflow-y-auto bg-[#0B1528] border border-gray-700 rounded-lg divide-y divide-gray-800">
                                {activeCandidates.length === 0 ? (
                                    <div className="p-4 text-center text-gray-400">
                                        {setupError ? (
                                            <span className="text-red-300">โหลดข้อมูลไม่สำเร็จ: {setupError}</span>
                                        ) : (
                                            'ไม่พบรายการรอจ่ายในหมวดนี้ — สามารถสลับแท็บ, ปลดติ๊กซ่อนรายการเก่า หรือกด "เพิ่มแถวเอง" ได้'
                                        )}
                                    </div>
                                ) : (
                                    activeCandidates.map((cand: CandidateWithdrawalItem) => {
                                        const checked = items.some(i => i.uid === cand.uid)
                                        const suggestedBank = bankAccounts.find(b => b.id === cand.suggested_bank_account_id)
                                        const prevRef = isWithdrawnElsewhere(cand.uid)

                                        return (
                                            <label
                                                key={cand.uid}
                                                className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-[#002B49]/70 ${checked ? 'bg-teal-950/60' : prevRef ? 'opacity-65' : ''
                                                    }`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => toggleCandidateItem(cand)}
                                                    className="accent-teal-400 shrink-0"
                                                />
                                                <span className="w-20 text-gray-400 shrink-0">{toThaiShortDate(cand.date)}</span>
                                                <span className="w-24 font-mono text-amber-300 shrink-0 truncate">{cand.doc_no}</span>
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-white truncate flex items-center gap-1.5">
                                                        <span className="truncate">{cand.description}</span>
                                                        {prevRef && (
                                                            <span className="px-1.5 py-0.5 rounded bg-amber-900/80 border border-amber-500/50 text-amber-200 text-[10px] shrink-0">
                                                                เคยขอถอนแล้ว ({toThaiShortDate(prevRef.memo_date)})
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-teal-300 truncate">
                                                        {cand.fund_type}
                                                        {suggestedBank ? ` → ${getBankDisplay(suggestedBank).name}` : ''}
                                                        {cand.status_label ? ` • ${cand.status_label}` : ''}
                                                    </div>
                                                </div>
                                                <span className="font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                    {fmtAmt(cand.amount)}
                                                </span>
                                            </label>
                                        )
                                    })
                                )}
                            </div>
                        </div>

                        {/* 2. รายการขอถอนแยกตามบัญชีธนาคาร */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-sm text-[#98FB98]">
                                    2. รายละเอียดการขอถอนแยกตามบัญชีเงินฝากธนาคาร
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {bankAccounts.map(bank => {
                                        const enabled = Boolean(reserves[bank.id]?.enabled)
                                        return (
                                            <button
                                                key={bank.id}
                                                type="button"
                                                onClick={() => toggleReserveForBank(bank, !enabled)}
                                                className={`px-2.5 py-1 rounded-lg font-bold border text-[11px] ${enabled
                                                    ? 'bg-amber-700 border-amber-300 text-white'
                                                    : 'bg-[#0B1528] border-gray-600 text-gray-300 hover:border-amber-400'
                                                    }`}
                                            >
                                                {enabled ? '✓ ' : '+ '}สำรองจ่าย ({bank.account_code})
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>

                            {activeBankGroups.length === 0 ? (
                                <div className="p-6 text-center text-gray-400 bg-[#0B1528] rounded-lg border border-dashed border-gray-700">
                                    ติ๊กเลือกรายการใบยืม/คำขออนุมัติ/ฎีกาด้านบน หรือกดปุ่ม <strong>+ สำรองจ่าย</strong> เพื่อเริ่มจัดทำบันทึกขออนุมัติถอนเงิน
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {activeBankGroups.map(group => {
                                        const bInfo = getBankDisplay(group.bank)
                                        return (
                                            <div key={group.bank.id} className="bg-[#0B1528] border border-teal-500/40 rounded-xl p-3.5 space-y-2.5">
                                                <div className="flex flex-wrap justify-between items-start gap-2 pb-2 border-b border-gray-800">
                                                    <div>
                                                        <div className="font-bold text-white text-sm">
                                                            {bInfo.name} ({bInfo.bankTitle} เลขที่ {bInfo.no})
                                                        </div>
                                                        <div className="text-[11px] text-teal-300 mt-0.5">
                                                            เงินสดในมือประเภทนี้ ปัจจุบัน: <strong className="text-white font-mono">{fmtAmt(group.currentCash)} ฿</strong>
                                                            {' • '}เพดานตามระเบียบฯ: <strong className="text-amber-300 font-mono">{fmtAmt(group.limitMeta.limit)} ฿</strong>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        {group.isOverLimit ? (
                                                            <span className="px-2 py-0.5 rounded bg-red-900/80 border border-red-500 text-red-200 text-[11px] font-bold flex items-center gap-1">
                                                                <AlertTriangle className="w-3.5 h-3.5" /> เงินสดหลังสำรองจ่าย ({fmtAmt(group.projectedCash)}) เกินเพดาน!
                                                            </span>
                                                        ) : (
                                                            <span className="px-2 py-0.5 rounded bg-emerald-900/70 border border-emerald-500/50 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                                                                <CheckCircle2 className="w-3.5 h-3.5" /> อยู่ในอำนาจเก็บรักษา
                                                            </span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => handleAddManualRow(group.bank.id)}
                                                            className="px-2 py-1 bg-teal-800 hover:bg-teal-700 rounded text-[11px] font-bold"
                                                        >
                                                            + แถว
                                                        </button>
                                                    </div>
                                                </div>

                                                {group.items.map((item, idx) => (
                                                    <div key={item.uid} className="flex flex-wrap md:flex-nowrap gap-1.5 items-center">
                                                        <span className="w-5 text-center text-gray-400 shrink-0">{idx + 1}.</span>
                                                        <input
                                                            type="text"
                                                            value={item.doc_no}
                                                            onChange={e => setItems(p => p.map(x => (x.uid === item.uid ? { ...x, doc_no: e.target.value } : x)))}
                                                            placeholder="ฎีกา/ใบยืม"
                                                            className="w-24 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-amber-200 font-mono"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={item.description}
                                                            onChange={e => setItems(p => p.map(x => (x.uid === item.uid ? { ...x, description: e.target.value } : x)))}
                                                            placeholder="รายการจ่าย (ค่าอะไร จ่ายให้ใคร)"
                                                            className="flex-1 min-w-[160px] bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                                        />
                                                        <select
                                                            value={item.fund_type}
                                                            onChange={e => setItems(p => p.map(x => (x.uid === item.uid ? { ...x, fund_type: e.target.value } : x)))}
                                                            className="w-40 bg-[#002B49] border border-gray-600 rounded px-1.5 py-1 text-teal-200"
                                                        >
                                                            {allFundTypes.map(ft => (
                                                                <option key={ft} value={ft}>{ft}</option>
                                                            ))}
                                                        </select>
                                                        <select
                                                            value={item.bank_account_id}
                                                            onChange={e => setItems(p => p.map(x => (x.uid === item.uid ? { ...x, bank_account_id: e.target.value } : x)))}
                                                            className="w-24 bg-[#002B49] border border-gray-600 rounded px-1.5 py-1 text-gray-200"
                                                            title="ย้ายบัญชีธนาคาร"
                                                        >
                                                            {bankAccounts.map(b => (
                                                                <option key={b.id} value={b.id}>{b.account_code}</option>
                                                            ))}
                                                        </select>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={item.amount}
                                                            onChange={e => setItems(p => p.map(x => (x.uid === item.uid ? { ...x, amount: Number(e.target.value) || 0 } : x)))}
                                                            className="w-24 bg-[#002B49] border border-teal-500/50 rounded px-2 py-1 text-right font-mono text-[#98FB98]"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setItems(p => p.filter(x => x.uid !== item.uid))}
                                                            className="text-red-400 hover:text-red-300 p-1"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ))}

                                                {group.reserve.enabled && (
                                                    <div className="flex flex-wrap md:flex-nowrap gap-1.5 items-center bg-amber-950/40 border border-amber-500/40 rounded-lg px-2 py-1.5">
                                                        <span className="w-5 text-center text-amber-300 font-bold shrink-0">★</span>
                                                        <div className="flex-1 text-amber-200 font-bold">
                                                            สำรองจ่าย ณ ที่ทำการ (เบิกเพิ่มได้สูงสุดอีก {fmtAmt(Math.max(0, group.limitMeta.limit - group.currentCash))} ฿)
                                                        </div>
                                                        <select
                                                            value={group.reserve.fund_type}
                                                            onChange={e => updateReserveForBank(group.bank.id, { fund_type: e.target.value })}
                                                            className="w-40 bg-[#002B49] border border-amber-500/50 rounded px-1.5 py-1 text-amber-100"
                                                        >
                                                            {allFundTypes.map(ft => (
                                                                <option key={ft} value={ft}>{ft}</option>
                                                            ))}
                                                        </select>
                                                        <input
                                                            type="number"
                                                            step="0.01"
                                                            value={group.reserve.amount}
                                                            onChange={e => updateReserveForBank(group.bank.id, { amount: Number(e.target.value) || 0 })}
                                                            placeholder="จำนวนเงิน"
                                                            className="w-28 bg-[#002B49] border border-amber-400 rounded px-2 py-1 text-right font-mono text-amber-200 font-bold"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleReserveForBank(group.bank, false)}
                                                            className="text-red-400 hover:text-red-300 p-1"
                                                            title="ไม่ขอถอนสำรองจ่ายในบัญชีนี้"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                )}

                                                <div className="flex justify-between items-center pt-1.5 border-t border-gray-800 text-xs">
                                                    <span className="text-gray-400">({toThaiBahtText(group.totalWithdraw)})</span>
                                                    <span className="font-bold text-[#98FB98] font-mono">
                                                        รวมขอถอนบัญชีนี้: {fmtAmt(group.totalWithdraw)} ฿
                                                    </span>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>

                        {/* 3. ตั้งค่าสายผู้ลงนาม */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                    <Users className="w-4 h-4" /> 3. ผู้เสนอความเห็นและผู้อนุมัติ
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={signatories.show_budget_head}
                                            onChange={e => updateSignatories({ show_budget_head: e.target.checked })}
                                            className="accent-teal-400"
                                        />
                                        <span>แสดงความเห็นหัวหน้ากลุ่มฯ</span>
                                    </label>
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={signatories.show_deputy}
                                            onChange={e => updateSignatories({ show_deputy: e.target.checked })}
                                            className="accent-teal-400"
                                        />
                                        <span>แสดงความเห็นรอง ผอ.</span>
                                    </label>
                                </div>
                            </div>

                            <datalist id="withdrawal-employee-list">
                                {candidates.map(c => (
                                    <option key={c.id} value={c.fullName}>
                                        {c.position ? `${c.fullName} (${c.position})` : c.fullName}
                                    </option>
                                ))}
                            </datalist>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="text-gray-300 block mb-1">เจ้าหน้าที่การเงิน (ผู้เสนอ)</label>
                                    <input
                                        type="text"
                                        list="withdrawal-employee-list"
                                        value={signatories.finance_officer_name}
                                        onChange={e => updateSignatories({ finance_officer_name: e.target.value })}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">ตำแหน่งเจ้าหน้าที่การเงิน</label>
                                    <input
                                        type="text"
                                        value={signatories.finance_officer_position}
                                        onChange={e => updateSignatories({ finance_officer_position: e.target.value })}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    />
                                </div>

                                {signatories.show_budget_head && (
                                    <>
                                        <div>
                                            <label className="text-gray-300 block mb-1">หัวหน้ากลุ่มบริหารงบประมาณ</label>
                                            <input
                                                type="text"
                                                list="withdrawal-employee-list"
                                                value={signatories.budget_head_name}
                                                onChange={e => updateSignatories({ budget_head_name: e.target.value })}
                                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">ความเห็นหัวหน้ากลุ่มฯ</label>
                                            <input
                                                type="text"
                                                value={signatories.budget_head_comment}
                                                onChange={e => updateSignatories({ budget_head_comment: e.target.value })}
                                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                            />
                                        </div>
                                    </>
                                )}

                                {signatories.show_deputy && (
                                    <>
                                        <div>
                                            <label className="text-gray-300 block mb-1">รองผู้อำนวยการกลุ่มบริหารงบประมาณ</label>
                                            <input
                                                type="text"
                                                list="withdrawal-employee-list"
                                                value={signatories.deputy_name}
                                                onChange={e => updateSignatories({ deputy_name: e.target.value })}
                                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">ความเห็นรอง ผอ.</label>
                                            <input
                                                type="text"
                                                value={signatories.deputy_comment}
                                                onChange={e => updateSignatories({ deputy_comment: e.target.value })}
                                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                            />
                                        </div>
                                    </>
                                )}

                                <div>
                                    <label className="text-amber-300 font-bold block mb-1">รูปแบบผู้ลงนามอนุมัติ</label>
                                    <select
                                        value={signatories.approver_mode}
                                        onChange={e => updateSignatories({ approver_mode: e.target.value as 'DIRECTOR' | 'ACTING' })}
                                        className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-amber-200 font-bold"
                                    >
                                        <option value="DIRECTOR">ผู้อำนวยการโรงเรียน</option>
                                        <option value="ACTING">รองผู้อำนวยการ รักษาราชการแทน</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-amber-300 font-bold block mb-1">ชื่อ-สกุล ผู้อนุมัติ</label>
                                    <input
                                        type="text"
                                        list="withdrawal-employee-list"
                                        value={signatories.approver_name}
                                        onChange={e => updateSignatories({ approver_name: e.target.value })}
                                        className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold"
                                    />
                                </div>
                            </div>

                            {isDeputySameAsActing && (
                                <div className="text-[11px] text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded px-3 py-1.5">
                                    - ระบบซ่อนช่องความเห็นรองผู้อำนวยการโดยอัตโนมัติ เนื่องจากเป็นบุคคลเดียวกับผู้ลงนามรักษาราชการแทน
                                </div>
                            )}

                            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-gray-700">
                                <div className="text-xs">
                                    สถานะฉบับนี้:{' '}
                                    <span
                                        className={`px-2 py-0.5 rounded font-bold ${editingStatus === 'POSTED'
                                            ? 'bg-emerald-900/80 text-emerald-300 border border-emerald-500/50'
                                            : 'bg-gray-700 text-gray-200'
                                            }`}
                                    >
                                        {editingStatus === 'POSTED' ? 'ลงบัญชีถอนเงินแล้ว (อัปเดตอัตโนมัติ)' : 'ฉบับร่าง / รออนุมัติ'}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={isSaving || grandTotalWithdraw <= 0}
                                        onClick={handleSave}
                                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50"
                                    >
                                        <Save className="w-4 h-4" /> {editingStatus === 'POSTED' ? 'บันทึกแก้ไข + ซิงก์บัญชี' : 'บันทึกร่าง'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isPosting || grandTotalWithdraw <= 0}
                                        onClick={handlePostToLedger}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                                    >
                                        <Send className="w-4 h-4" /> ยืนยันอนุมัติ + ลงบัญชีถอนเงินอัตโนมัติ
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ฝั่งขวา (4 คอลัมน์): สรุปยอด + ประวัติบันทึก */}
                    <div className="lg:col-span-4 space-y-4">
                        <div className="bg-[#002B49] border border-[#98FB98]/60 rounded-xl p-4 space-y-2">
                            <div className="text-xs text-gray-300">ยอดรวมขออนุมัติถอนเงินทุกบัญชี</div>
                            <div className="text-2xl font-mono font-bold text-[#98FB98]">
                                {fmtAmt(grandTotalWithdraw)} ฿
                            </div>
                            <div className="text-xs text-teal-200">({toThaiBahtText(grandTotalWithdraw)})</div>
                            <div className="text-[11px] text-gray-400 pt-1 border-t border-gray-700">
                                จำนวน {activeBankGroups.length} บัญชี • {totalLineItemCount} รายการจ่าย
                            </div>
                        </div>

                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                            <div className="font-bold text-sm text-teal-300 flex items-center gap-1.5">
                                <History className="w-4 h-4" /> ประวัติบันทึกขออนุมัติถอนเงิน ({history.length})
                            </div>
                            {history.length === 0 ? (
                                <div className="text-center text-gray-400 py-6">ยังไม่มีประวัติบันทึกขออนุมัติถอนเงิน</div>
                            ) : (
                                <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                                    {history.map(rec => (
                                        <div
                                            key={rec.id}
                                            className={`p-3 rounded-lg border bg-[#0B1528] space-y-1.5 ${editingId === rec.id ? 'border-teal-400' : 'border-gray-700'
                                                }`}
                                        >
                                            <div className="flex justify-between items-start gap-2">
                                                <div>
                                                    <div className="font-bold text-white">
                                                        {toThaiShortDate(rec.memo_date)}
                                                        {rec.memo_no ? ` • ${rec.memo_no}` : ''}
                                                    </div>
                                                    <div className="text-[11px] font-mono text-[#98FB98]">
                                                        รวม {fmtAmt(rec.total_amount)} บาท
                                                    </div>
                                                </div>
                                                <span
                                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${rec.status === 'POSTED'
                                                        ? 'bg-emerald-900/80 text-emerald-300'
                                                        : 'bg-amber-900/70 text-amber-200'
                                                        }`}
                                                >
                                                    {rec.status === 'POSTED' ? 'ลงบัญชีแล้ว' : 'ร่าง'}
                                                </span>
                                            </div>
                                            <div className="flex justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleLoadHistory(rec)}
                                                    className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold text-white text-[11px] flex items-center gap-1"
                                                >
                                                    <FileCheck2 className="w-3 h-3" /> เปิดดู / พิมพ์
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteMemo(rec)}
                                                    className="p-1 text-red-400 hover:text-red-300"
                                                    title="ลบบันทึกนี้"
                                                >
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

            {/* ================= หน้ากระดาษบันทึกข้อความ (A4 แนวตั้ง — มาตรฐานเดียวกับ TravelPreviewPage) ================= */}
            <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={pageStyle}>
                {/* ตราครุฑ 1.5 ซม. + บันทึกข้อความ 29pt */}
                <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                    <div className="absolute left-0 bottom-0">
                        <img
                            src="/krut.png"
                            alt="ตราครุฑ"
                            style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }}
                        />
                    </div>
                    <div className="w-full text-center">
                        <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>
                            บันทึกข้อความ
                        </h1>
                    </div>
                </div>

                {/* ส่วนหัวสารบรรณ (แบบเดียวกับ TravelPreviewPage) */}
                <div className="space-y-0.5 mb-3">
                    <div>
                        <span className="font-bold text-[18pt] mr-3">ส่วนราชการ</span>
                        {schoolDisplayName}
                        {affiliation ? `  ${affiliation}` : ''}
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
                        ขออนุมัติถอนเงินจากธนาคาร
                    </div>
                    <div>
                        <span className="font-bold text-[18pt] mr-3">เรียน</span>
                        {directorSchoolTitle}
                    </div>
                </div>

                {/* เกริ่นนำ */}
                <div className="text-justify mb-3" style={{ textIndent: '2.5cm' }}>
                    {introParagraph}
                </div>

                {/* ตารางแยกรายละเอียดตามแต่ละบัญชีธนาคาร */}
                {activeBankGroups.length === 0 ? (
                    <div className="border border-dashed border-gray-400 py-8 text-center text-gray-500 text-[13pt] my-4">
                        (ยังไม่ได้เลือกรายการขอถอนเงินจากธนาคาร)
                    </div>
                ) : (
                    <div className="space-y-4 mb-4">
                        {activeBankGroups.map((group, gIdx) => {
                            const bInfo = getBankDisplay(group.bank)
                            return (
                                <div key={group.bank.id} className="space-y-1 break-inside-avoid">
                                    <div className="text-[14pt] leading-snug">
                                        <span className="font-bold">
                                            {activeBankGroups.length > 1 ? `${gIdx + 1}. ` : ''}บัญชี {bInfo.name}
                                        </span>
                                        {' '}({bInfo.bankTitle} เลขที่บัญชี <span className="font-bold">{bInfo.no}</span>)
                                        {' '}(เงินสดในมือประเภทนี้ ปัจจุบัน <span className="font-bold">{fmtAmt(group.currentCash)}</span> บาท)
                                    </div>
                                    {showCashLimitNoteOnPrint && group.hasReserve && (
                                        <div className="text-[11.5pt] text-gray-800 pl-3">
                                            - {group.limitMeta.ruleNote}
                                        </div>
                                    )}

                                    <table className="w-full border-collapse border border-black text-[13pt] leading-tight">
                                        <thead>
                                            <tr className="bg-gray-100 text-center font-bold">
                                                <th className="border border-black py-1 px-1 w-[40px]">ลำดับ</th>
                                                <th className="border border-black py-1 px-1.5 w-[84px]">ฎีกา/ใบยืม</th>
                                                <th className="border border-black py-1 px-2">รายการจ่าย (ค่าอะไร จ่ายให้)</th>
                                                <th className="border border-black py-1 px-1.5 w-[125px]">ประเภท</th>
                                                <th className="border border-black py-1 px-1.5 w-[90px]">จำนวนเงิน</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {group.items.map((item, idx) => (
                                                <tr key={item.uid}>
                                                    <td className="border border-black py-1 px-1 text-center">{idx + 1}</td>
                                                    <td className="border border-black py-1 px-1.5 text-center whitespace-nowrap">
                                                        {item.doc_no || '-'}
                                                    </td>
                                                    <td className="border border-black py-1 px-2">{item.description || '-'}</td>
                                                    <td className="border border-black py-1 px-1.5 text-[12pt]">{item.fund_type}</td>
                                                    <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">
                                                        {fmtAmt(item.amount)}
                                                    </td>
                                                </tr>
                                            ))}

                                            {group.hasReserve && (
                                                <tr>
                                                    <td className="border border-black py-1 px-1 text-center">
                                                        {group.items.length + 1}
                                                    </td>
                                                    <td className="border border-black py-1 px-1.5 text-center">-</td>
                                                    <td className="border border-black py-1 px-2 font-bold">สำรองจ่าย ณ ที่ทำการ</td>
                                                    <td className="border border-black py-1 px-1.5 text-[12pt]">
                                                        {group.reserve.fund_type}
                                                    </td>
                                                    <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">
                                                        {fmtAmt(group.reserveAmt)}
                                                    </td>
                                                </tr>
                                            )}

                                            <tr className="font-bold bg-gray-50">
                                                <td colSpan={4} className="border border-black py-1 px-2 text-right">
                                                    รวมจำนวนที่ขอถอนจากธนาคาร ({toThaiBahtText(group.totalWithdraw)})
                                                </td>
                                                <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">
                                                    {fmtAmt(group.totalWithdraw)}
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            )
                        })}

                        {activeBankGroups.length > 1 && (
                            <div className="text-right font-bold text-[14.5pt] pt-1">
                                รวมขออนุมัติถอนเงินจากธนาคารทั้งสิ้น {fmtAmt(grandTotalWithdraw)} บาท ({toThaiBahtText(grandTotalWithdraw)})
                            </div>
                        )}
                    </div>
                )}

                {/* ปิดท้ายและสายผู้ลงนาม */}
                <div className="mb-5" style={{ textIndent: '2.5cm' }}>
                    จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ
                </div>

                {/* เจ้าหน้าที่การเงิน */}
                <div className="flex justify-end pr-4 mb-5 break-inside-avoid">
                    <div className="text-center space-y-0.5 min-w-[240px]">
                        <div>........................................................</div>
                        <div>({signatories.finance_officer_name.trim() || '........................................................'})</div>
                        <div>{signatories.finance_officer_position.trim() || 'เจ้าหน้าที่การเงิน'}</div>
                        <div>{renderEditableDate('finance')}</div>
                    </div>
                </div>

                {/* ความเห็นหัวหน้ากลุ่มฯ และ รอง ผอ. */}
                {(visibleShowBudgetHead || visibleShowDeputy) && (
                    <div
                        className={`grid gap-6 mb-6 break-inside-avoid ${visibleShowBudgetHead && visibleShowDeputy ? 'grid-cols-2' : 'grid-cols-1 max-w-[300px]'
                            }`}
                    >
                        {visibleShowBudgetHead && (
                            <div className="text-center space-y-0.5">
                                <div className="font-bold">{signatories.budget_head_comment || 'ความเห็นหัวหน้ากลุ่มบริหารงบประมาณ'}</div>
                                <div className="pt-3">........................................................</div>
                                <div>({signatories.budget_head_name.trim() || '........................................................'})</div>
                                <div>{signatories.budget_head_position}</div>
                                <div>{renderEditableDate('budget_head')}</div>
                            </div>
                        )}

                        {visibleShowDeputy && (
                            <div className="text-center space-y-0.5">
                                <div className="font-bold">{signatories.deputy_comment || 'ความเห็นรองผู้อำนวยการ'}</div>
                                <div className="pt-3">........................................................</div>
                                <div>({signatories.deputy_name.trim() || '........................................................'})</div>
                                <div>{signatories.deputy_position}</div>
                                <div>{renderEditableDate('deputy')}</div>
                            </div>
                        )}
                    </div>
                )}

                {/* คำอนุมัติ ผู้อำนวยการ / รักษาราชการแทน */}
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

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 portrait; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}