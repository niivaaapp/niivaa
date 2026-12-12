'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    FileSpreadsheet, ArrowLeft, Plus, Trash2, Save, Printer, FileCheck2,
    Send, Users, History, RefreshCw, CheckSquare, Square, Eye, EyeOff,
    Zap, Mic, ReceiptText, Banknote, Landmark
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import { type DirectorCandidate } from '../signatoryActions'
import {
    getGeneralPaymentMemoSetup,
    getNextPaymentMemoDocNo,
    saveGeneralPaymentMemo,
    postGeneralPaymentToLedger,
    deleteGeneralPaymentMemo,
    type PaymentMemoCategory,
    type TaxFormType,
    type PaymentMemoLineItem,
    type PaymentMemoSignatories
} from './actions'

const LOCAL_PAYMENT_SIG_KEY = 'niivaa_general_payment_signatories_v1'

const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const toTodayYMD = () => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const getCurrentThaiMonthYear = () => {
    const now = new Date()
    return `${THAI_MONTHS[now.getMonth()]} ${now.getFullYear() + 543}`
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

const QUICK_PRESETS: Array<{
    key: string
    label: string
    mode: PaymentMemoCategory
    expense_category: string
    subject: string
    intro_detail: string
    payee_name: string
    item_desc: string
    unit: string
    unit_price: number
    has_wht: boolean
    wht_form_type: TaxFormType
    include_payment_receipt: boolean
    include_receipt_attach: boolean
}> = [
        {
            key: 'ELEC',
            label: 'ค่าไฟฟ้า',
            mode: 'UTILITY',
            expense_category: 'ค่าสาธารณูปโภค',
            subject: 'ขออนุมัติเบิกจ่ายเงินค่ากระแสไฟฟ้า',
            intro_detail: 'ได้รับใบแจ้งค่าไฟฟ้าจากการไฟฟ้าส่วนภูมิภาค เพื่อดำเนินการชำระค่าสาธารณูปโภคให้ทันตามกำหนด',
            payee_name: 'การไฟฟ้าส่วนภูมิภาค',
            item_desc: 'ค่ากระแสไฟฟ้าประจำเดือน',
            unit: 'เดือน',
            unit_price: 0,
            has_wht: false,
            wht_form_type: 'ภ.ง.ด.53',
            include_payment_receipt: false,
            include_receipt_attach: true
        },
        {
            key: 'WATER',
            label: 'ค่าน้ำประปา',
            mode: 'UTILITY',
            expense_category: 'ค่าสาธารณูปโภค',
            subject: 'ขออนุมัติเบิกจ่ายเงินค่าน้ำประปา',
            intro_detail: 'ได้รับใบแจ้งค่าน้ำประปา เพื่อดำเนินการชำระค่าสาธารณูปโภคให้เป็นไปด้วยความเรียบร้อย',
            payee_name: 'การประปาส่วนภูมิภาค',
            item_desc: 'ค่าน้ำประปาประจำเดือน',
            unit: 'เดือน',
            unit_price: 0,
            has_wht: false,
            wht_form_type: 'ภ.ง.ด.53',
            include_payment_receipt: false,
            include_receipt_attach: true
        },
        {
            key: 'INTERNET',
            label: 'ค่าอินเทอร์เน็ต/โทรศัพท์',
            mode: 'UTILITY',
            expense_category: 'ค่าสาธารณูปโภค',
            subject: 'ขออนุมัติเบิกจ่ายเงินค่าบริการอินเทอร์เน็ตและโทรศัพท์',
            intro_detail: 'ได้รับใบแจ้งค่าบริการสื่อสารและอินเทอร์เน็ตสำหรับใช้ในราชการของสถานศึกษา',
            payee_name: 'บริษัท โทรคมนาคมแห่งชาติ จำกัด (มหาชน)',
            item_desc: 'ค่าบริการอินเทอร์เน็ตประจำเดือน',
            unit: 'เดือน',
            unit_price: 0,
            has_wht: false,
            wht_form_type: 'ภ.ง.ด.53',
            include_payment_receipt: false,
            include_receipt_attach: true
        },
        {
            key: 'SPEAKER',
            label: 'ค่าตอบแทนวิทยากร',
            mode: 'SPEAKER',
            expense_category: 'ค่าตอบแทน',
            subject: 'ขออนุมัติเบิกจ่ายเงินค่าตอบแทนวิทยากร',
            intro_detail: 'โรงเรียนได้จัดโครงการอบรม/สัมมนา และเชิญวิทยากรมาบรรยายให้ความรู้เรียบร้อยแล้ว จึงขออนุมัติเบิกจ่ายค่าสมนาคุณวิทยากรตามระเบียบกระทรวงการคลังฯ',
            payee_name: '',
            item_desc: 'ค่าตอบแทนวิทยากรบรรยายให้ความรู้',
            unit: 'ชั่วโมง',
            unit_price: 600,
            has_wht: false,
            wht_form_type: 'ภ.ง.ด.1',
            include_payment_receipt: true,
            include_receipt_attach: true
        },
        {
            key: 'COMMITTEE',
            label: 'ค่าตอบแทนกรรมการ/ผู้ตัดสิน',
            mode: 'SPEAKER',
            expense_category: 'ค่าตอบแทน',
            subject: 'ขออนุมัติเบิกจ่ายเงินค่าตอบแทนคณะกรรมการ',
            intro_detail: 'ตามที่โรงเรียนได้แต่งตั้งคณะกรรมการปฏิบัติหน้าที่และดำเนินการเสร็จสิ้นเรียบร้อยแล้ว จึงขออนุมัติเบิกจ่ายค่าตอบแทน',
            payee_name: '',
            item_desc: 'ค่าตอบแทนกรรมการปฏิบัติหน้าที่',
            unit: 'วัน',
            unit_price: 500,
            has_wht: false,
            wht_form_type: 'ภ.ง.ด.1',
            include_payment_receipt: true,
            include_receipt_attach: true
        },
        {
            key: 'GENERAL',
            label: 'รายจ่ายครั้งคราวทั่วไป',
            mode: 'GENERAL',
            expense_category: 'ค่าใช้สอย',
            subject: 'ขออนุมัติเบิกจ่ายเงินค่าใช้จ่ายในการดำเนินงาน',
            intro_detail: 'เพื่อให้การดำเนินงานและการเบิกจ่ายค่าใช้จ่ายของสถานศึกษาเป็นไปด้วยความเรียบร้อย ถูกต้องตามระเบียบของทางราชการ',
            payee_name: '',
            item_desc: '',
            unit: 'รายการ',
            unit_price: 0,
            has_wht: false,
            wht_form_type: 'ภ.ง.ด.3',
            include_payment_receipt: false,
            include_receipt_attach: true
        }
    ]

const EXPENSE_CATEGORIES = ['ค่าสาธารณูปโภค', 'ค่าตอบแทน', 'ค่าใช้สอย', 'ค่าวัสดุ', 'รายจ่ายอื่น']

export default function GeneralPaymentMemosPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [isPosting, setIsPosting] = useState(false)
    const [setupError, setSetupError] = useState<string | null>(null)
    const [setup, setSetup] = useState<any>(null)

    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)
    const [historyFilter, setHistoryFilter] = useState<'ALL' | PaymentMemoCategory>('ALL')

    // ข้อมูลบันทึกฉบับปัจจุบัน + เลขฎีกา/ใบสำคัญที่ออกแล้ว
    const [editingId, setEditingId] = useState<string | null>(null)
    const [editingStatus, setEditingStatus] = useState<'DRAFT' | 'POSTED'>('DRAFT')
    const [issuedVoucherNo, setIssuedVoucherNo] = useState<string | null>(null)
    const [issuedPaymentDocNo, setIssuedPaymentDocNo] = useState<string | null>(null)
    const [issuedTaxDocNo, setIssuedTaxDocNo] = useState<string | null>(null)

    const [originSubdepartmentId, setOriginSubdepartmentId] = useState('')
    const [memoNo, setMemoNo] = useState('')
    const [memoDate, setMemoDate] = useState(() => toTodayYMD())
    const [payDate, setPayDate] = useState(() => toTodayYMD())

    const [categoryMode, setCategoryMode] = useState<PaymentMemoCategory>('UTILITY')
    const [expenseCategory, setExpenseCategory] = useState('ค่าสาธารณูปโภค')
    const [subject, setSubject] = useState('ขออนุมัติเบิกจ่ายเงินค่ากระแสไฟฟ้า')
    const [introDetail, setIntroDetail] = useState(QUICK_PRESETS[0].intro_detail)
    const [billingPeriod, setBillingPeriod] = useState(() => getCurrentThaiMonthYear())
    const [activityId, setActivityId] = useState('')
    const [fundType, setFundType] = useState('เงินอุดหนุนรายหัว')
    const [payChannel, setPayChannel] = useState<'CASH' | 'BANK'>('BANK')
    const [bankAccountId, setBankAccountId] = useState('')

    const [payeeName, setPayeeName] = useState('การไฟฟ้าส่วนภูมิภาค')
    const [payeeTaxId, setPayeeTaxId] = useState('')
    const [payeeAddress, setPayeeAddress] = useState('')

    const [items, setItems] = useState<PaymentMemoLineItem[]>([
        {
            uid: 'INIT_1',
            description: `ค่ากระแสไฟฟ้าประจำเดือน ${getCurrentThaiMonthYear()}`,
            ref_no: '',
            qty: 1,
            unit: 'เดือน',
            unit_price: 0,
            amount: 0
        }
    ])

    const [hasWht, setHasWht] = useState(false)
    const [whtFormType, setWhtFormType] = useState<TaxFormType>('ภ.ง.ด.3')
    const [whtAmount, setWhtAmount] = useState<number>(0)

    const [printDocs, setPrintDocs] = useState({
        memo: true,
        paymentReceipt: false,
        receiptAttach: true
    })

    const [signatories, setSignatories] = useState<PaymentMemoSignatories>({
        finance_officer_name: '',
        finance_officer_position: 'ครู/เจ้าหน้าที่การเงิน',
        show_budget_head: true,
        budget_head_name: '',
        budget_head_position: 'หัวหน้ากลุ่มบริหารงบประมาณ',
        budget_head_comment: 'ได้ตรวจสอบหลักฐานแล้ว ถูกต้อง เห็นควรอนุมัติ',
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
        setSigDates({ finance: val, budget_head: val, deputy: val, approver: val, payer: val })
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
        const res = await getGeneralPaymentMemoSetup()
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

            const rawSig = localStorage.getItem(LOCAL_PAYMENT_SIG_KEY)
            if (rawSig) setSignatories(prev => ({ ...prev, ...JSON.parse(rawSig) }))
        } catch {
            // ignore
        }
        loadSetup()
    }, [])

    const updateSignatories = (patch: Partial<PaymentMemoSignatories>) => {
        setSignatories(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(LOCAL_PAYMENT_SIG_KEY, JSON.stringify(next))
            } catch {
                // ignore
            }
            return next
        })
    }

    const refreshAutoDocNo = async (subId: string, targetDate: string) => {
        if (!setup?.school?.id || !subId) return
        const res = await getNextPaymentMemoDocNo(setup.school.id, subId, targetDate)
        if (res.success && 'data' in res && res.data) {
            setMemoNo(res.data.full_doc_no)
        }
    }

    const handleSubDeptChange = async (subId: string) => {
        setOriginSubdepartmentId(subId)
        if (subId && !editingId) await refreshAutoDocNo(subId, memoDate)
    }

    const handleMemoDateChange = async (nextDate: string) => {
        setMemoDate(nextDate)
        if (!editingId) setPayDate(nextDate)
        if (!editingId && originSubdepartmentId) await refreshAutoDocNo(originSubdepartmentId, nextDate)
    }

    const school = setup?.school || null
    const departments: any[] = setup?.departments || []
    const bankAccounts: any[] = setup?.bankAccounts || []
    const allFundTypes: string[] = setup?.allFundTypes || ['เงินอุดหนุนรายหัว', 'เงินรายได้สถานศึกษา']
    const activities: any[] = setup?.activities || []
    const candidates: DirectorCandidate[] = setup?.signatoryContext?.candidates || []
    const history: any[] = setup?.history || []

    const selectedActivity = activities.find(a => a.id === activityId) || null
    const activityLabel = selectedActivity ? `[${selectedActivity.activity_code}] ${selectedActivity.activity_name}` : ''

    const handleActivityChange = (actId: string) => {
        setActivityId(actId)
        const act = activities.find(a => a.id === actId)
        if (act?.fund_type) setFundType(act.fund_type)
    }

    const applyPreset = (preset: typeof QUICK_PRESETS[number]) => {
        const period = billingPeriod || getCurrentThaiMonthYear()
        setCategoryMode(preset.mode)
        setExpenseCategory(preset.expense_category)
        setSubject(preset.mode === 'UTILITY' ? `${preset.subject} ประจำเดือน${period}` : preset.subject)
        setIntroDetail(preset.intro_detail)
        setPayeeName(preset.payee_name)
        setHasWht(preset.has_wht)
        setWhtFormType(preset.wht_form_type)
        setWhtAmount(0)
        setPrintDocs({
            memo: true,
            paymentReceipt: preset.include_payment_receipt,
            receiptAttach: preset.include_receipt_attach
        })
        setItems([
            {
                uid: `ROW_${Date.now()}`,
                description: preset.mode === 'UTILITY' && preset.item_desc ? `${preset.item_desc} ${period}` : preset.item_desc,
                ref_no: '',
                qty: 1,
                unit: preset.unit,
                unit_price: preset.unit_price,
                amount: preset.unit_price
            }
        ])
    }

    const addLineItem = () => {
        setItems(prev => [
            ...prev,
            {
                uid: `ROW_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                description: '',
                ref_no: '',
                qty: 1,
                unit: categoryMode === 'SPEAKER' ? 'ชั่วโมง' : categoryMode === 'UTILITY' ? 'เดือน' : 'รายการ',
                unit_price: categoryMode === 'SPEAKER' ? 600 : 0,
                amount: categoryMode === 'SPEAKER' ? 600 : 0
            }
        ])
    }

    const updateLineItem = (uid: string, patch: Partial<PaymentMemoLineItem>, manualAmount = false) => {
        setItems(prev =>
            prev.map(item => {
                if (item.uid !== uid) return item
                const merged = { ...item, ...patch }
                if (!manualAmount && (patch.qty !== undefined || patch.unit_price !== undefined)) {
                    merged.amount = Number(((Number(merged.qty) || 0) * (Number(merged.unit_price) || 0)).toFixed(2))
                }
                return merged
            })
        )
    }

    const grossTotal = useMemo(
        () => Number(items.reduce((s, i) => s + Number(i.amount || 0), 0).toFixed(2)),
        [items]
    )

    const effectiveWht = hasWht ? Math.min(grossTotal, Math.max(0, Number(whtAmount || 0))) : 0
    const netPayAmount = Number((grossTotal - effectiveWht).toFixed(2))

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
        setIssuedVoucherNo(null)
        setIssuedPaymentDocNo(null)
        setIssuedTaxDocNo(null)
        setMemoDate(todayStr)
        setPayDate(todayStr)
        setActivityId('')
        setPayeeTaxId('')
        setPayeeAddress('')
        applyPreset(QUICK_PRESETS[0])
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
        setIssuedVoucherNo(md.voucher_no || null)
        setIssuedPaymentDocNo(md.payment_doc_no || null)
        setIssuedTaxDocNo(md.tax_doc_no || null)
        setOriginSubdepartmentId(md.origin_subdepartment_id || setup?.defaultSubdepartmentId || '')
        setMemoNo(rec.memo_no || '')
        setMemoDate(rec.memo_date || toTodayYMD())
        setPayDate(md.pay_date || rec.memo_date || toTodayYMD())
        setCategoryMode(md.category_mode || 'GENERAL')
        setExpenseCategory(md.expense_category || 'ค่าใช้สอย')
        setSubject(rec.subject || 'ขออนุมัติเบิกจ่ายเงิน')
        setIntroDetail(md.intro_detail || '')
        setBillingPeriod(md.billing_period || '')
        setActivityId(md.activity_id || '')
        setFundType(md.fund_type || 'เงินอุดหนุนรายหัว')
        setPayChannel(md.pay_channel === 'CASH' ? 'CASH' : 'BANK')
        if (md.bank_account_id) setBankAccountId(md.bank_account_id)
        setPayeeName(md.payee_name || '')
        setPayeeTaxId(md.payee_tax_id || '')
        setPayeeAddress(md.payee_address || '')
        setItems(Array.isArray(md.items) ? md.items : [])
        setHasWht(Boolean(md.has_wht))
        setWhtFormType(md.wht_form_type || 'ภ.ง.ด.3')
        setWhtAmount(Number(md.wht_amount || 0))
        setPrintDocs({
            memo: true,
            paymentReceipt: Boolean(md.include_payment_receipt),
            receiptAttach: md.include_receipt_attach !== false
        })
        if (md.signatories) setSignatories(prev => ({ ...prev, ...md.signatories }))
    }

    const buildPayload = () => ({
        id: editingId || undefined,
        schoolId: school.id,
        origin_subdepartment_id: originSubdepartmentId || undefined,
        memo_no: memoNo,
        memo_date: memoDate,
        pay_date: payDate,
        category_mode: categoryMode,
        expense_category: expenseCategory,
        subject,
        intro_detail: introDetail,
        activity_id: activityId || undefined,
        activity_label: activityLabel || undefined,
        fund_type: fundType,
        pay_channel: payChannel,
        bank_account_id: payChannel === 'BANK' ? bankAccountId : undefined,
        payee_name: payeeName,
        payee_tax_id: payeeTaxId,
        payee_address: payeeAddress,
        billing_period: billingPeriod,
        items,
        has_wht: hasWht,
        wht_form_type: whtFormType,
        wht_amount: effectiveWht,
        signatories,
        include_payment_receipt: printDocs.paymentReceipt,
        include_receipt_attach: printDocs.receiptAttach
    })

    const handleSave = async () => {
        if (!school?.id) return
        setIsSaving(true)
        try {
            const res = await saveGeneralPaymentMemo(buildPayload())
            if (res.success && 'record' in res && res.record) {
                const record = res.record
                setEditingId(record.id)
                setEditingStatus(record.status === 'POSTED' ? 'POSTED' : 'DRAFT')
                if (record.memo_no) setMemoNo(record.memo_no)
                if ('voucherNo' in res && res.voucherNo !== undefined) {
                    setIssuedVoucherNo(typeof res.voucherNo === 'string' ? res.voucherNo : null)
                }
                if ('paymentDocNo' in res && res.paymentDocNo !== undefined) {
                    setIssuedPaymentDocNo(typeof res.paymentDocNo === 'string' ? res.paymentDocNo : null)
                }
                if ('taxDocNo' in res && res.taxDocNo !== undefined) {
                    setIssuedTaxDocNo(typeof res.taxDocNo === 'string' ? res.taxDocNo : null)
                }
                await loadSetup(true)
                alert(
                    record.status === 'POSTED'
                        ? 'อัปเดตบันทึก + ฎีกา/ใบสำคัญ + รายงานประจำวันเรียบร้อยแล้ว'
                        : 'บันทึกร่างขออนุมัติจ่ายเงินเรียบร้อยแล้ว'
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
        if (grossTotal <= 0) return alert('กรุณาระบุจำนวนเงินอย่างน้อย 1 รายการ')
        if (!payeeName.trim()) return alert('กรุณาระบุชื่อผู้รับเงิน / หน่วยงานผู้ให้บริการ')

        const docTypePreview = printDocs.paymentReceipt ? 'บค' : 'บจ'
        const channelPreview = payChannel === 'CASH' ? 'จ่ายด้วยเงินสด' : 'โอนจ่ายผ่านบัญชีธนาคาร'
        const taxMsg = effectiveWht > 0
            ? `\n• หักภาษี ณ ที่จ่าย (${whtFormType}): ${fmtAmt(effectiveWht)} บาท (ส่งเข้าทะเบียนภาษีอัตโนมัติ)\n• คงเหลือจ่ายจริง: ${fmtAmt(netPayAmount)} บาท`
            : ''

        if (!confirm(`ยืนยันอนุมัติจ่ายเงิน ${fmtAmt(grossTotal)} บาท (${channelPreview})\n• ออกเลขที่ฎีกา + ใบสำคัญ (${docTypePreview}) ลงสมุดเงินสดและบัญชีอัตโนมัติ${taxMsg}`)) {
            return
        }

        setIsPosting(true)
        try {
            const saveRes = await saveGeneralPaymentMemo(buildPayload())
            if (!saveRes.success || !('record' in saveRes) || !saveRes.record) {
                const errMsg = 'error' in saveRes ? saveRes.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
                return
            }
            const targetId = saveRes.record.id
            setEditingId(targetId)
            if (saveRes.record.memo_no) setMemoNo(saveRes.record.memo_no)

            const postRes = await postGeneralPaymentToLedger(targetId)
            if (postRes.success) {
                const voucherNo = 'voucherNo' in postRes && typeof postRes.voucherNo === 'string' ? postRes.voucherNo : null
                const paymentDocNo = 'paymentDocNo' in postRes && typeof postRes.paymentDocNo === 'string' ? postRes.paymentDocNo : null
                const taxDocNo = 'taxDocNo' in postRes && typeof postRes.taxDocNo === 'string' ? postRes.taxDocNo : null

                setEditingStatus('POSTED')
                setIssuedVoucherNo(voucherNo)
                setIssuedPaymentDocNo(paymentDocNo)
                setIssuedTaxDocNo(taxDocNo)
                await loadSetup(true)
                alert(
                    `อนุมัติจ่ายเงินและออกเลขสำเร็จ!\n` +
                    `• ฎีกาที่: ${voucherNo || '-'}\n` +
                    `• ใบสำคัญที่: ${paymentDocNo || '-'}\n` +
                    (taxDocNo ? `• ทะเบียนภาษี ณ ที่จ่าย: ${taxDocNo}\n` : '') +
                    `• อัปเดตสมุดเงินสด สมุดบัญชี และรายงานประจำวันเรียบร้อยแล้ว`
                )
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
                ? 'บันทึกนี้ลงบัญชีจ่ายแล้ว การลบจะลบเลขฎีกา/ใบสำคัญ รายการจ่าย (และใบภาษีที่ยังไม่นำส่ง) พร้อมคำนวณรายงานประจำวันใหม่ ยืนยันลบหรือไม่?'
                : 'ยืนยันลบบันทึกขออนุมัติจ่ายฉบับนี้ใช่หรือไม่?'
        if (!confirm(msg)) return

        const res = await deleteGeneralPaymentMemo(rec.id)
        if (res.success) {
            if (editingId === rec.id) await handleResetNew()
            else await loadSetup(true)
        } else {
            const errMsg = 'error' in res ? res.error : 'ไม่สามารถลบข้อมูลได้'
            alert('ลบไม่สำเร็จ: ' + errMsg)
        }
    }

    const filteredHistory = useMemo(() => {
        if (historyFilter === 'ALL') return history
        return history.filter(h => (h.memo_data?.category_mode || 'GENERAL') === historyFilter)
    }, [history, historyFilter])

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

    const payChannelLabel = useMemo(() => {
        if (payChannel === 'CASH') return 'เงินสด'
        if (selectedBank) {
            const b = getBankDisplay(selectedBank)
            return `โอนจ่ายจากบัญชี ${b.name} (${b.bankTitle} เลขที่ ${b.no})`
        }
        return 'โอนจ่ายจากบัญชีธนาคาร'
    }, [payChannel, selectedBank, showRealBankInfo, localBankMap])

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบบันทึกขออนุมัติจ่ายทั่วไป...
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
                            <FileSpreadsheet className="w-5 h-5" /> บันทึกขออนุมัติจ่ายทั่วไป (สาธารณูปโภค / วิทยากร / จ่ายครั้งคราว)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            รองรับจ่ายด้วยเงินสดหรือโอนจ่าย ออกเลขที่ฎีกา + เลขที่ใบสำคัญ (บจ/บค) อัตโนมัติบนใบติดใบเสร็จ พร้อมลงบัญชีและคำนวณรายงานประจำวัน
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
                            disabled={grossTotal <= 0 || (!printDocs.memo && !printDocs.paymentReceipt && !printDocs.receiptAttach)}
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

                {/* แถบปุ่มแม่แบบด่วน + เลือกเอกสารที่จะพิมพ์ + วันที่ลงนาม */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-amber-300 font-bold">แม่แบบด่วน:</span>
                        {QUICK_PRESETS.map(p => (
                            <button
                                key={p.key}
                                type="button"
                                onClick={() => applyPreset(p)}
                                className={`px-3 py-1.5 rounded-lg border font-bold flex items-center gap-1 transition ${p.mode === 'UTILITY'
                                        ? 'bg-[#0B1528] hover:bg-sky-900 border-sky-500/50 text-sky-200'
                                        : p.mode === 'SPEAKER'
                                            ? 'bg-[#0B1528] hover:bg-amber-900 border-amber-500/50 text-amber-200'
                                            : 'bg-[#0B1528] hover:bg-teal-900 border-teal-500/50 text-teal-200'
                                    }`}
                            >
                                {p.mode === 'UTILITY' ? <Zap className="w-3.5 h-3.5" /> : p.mode === 'SPEAKER' ? <Mic className="w-3.5 h-3.5" /> : <ReceiptText className="w-3.5 h-3.5" />}
                                {p.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700/80">
                        <span className="text-[#98FB98] font-bold">เอกสารชุด A4:</span>
                        <button
                            type="button"
                            onClick={() => setPrintDocs(p => ({ ...p, memo: !p.memo }))}
                            className={`px-2.5 py-1 rounded border font-bold flex items-center gap-1 ${printDocs.memo ? 'bg-[#008080] border-[#98FB98]' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                        >
                            {printDocs.memo ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            1. บันทึกขออนุมัติจ่าย
                        </button>
                        <button
                            type="button"
                            onClick={() => setPrintDocs(p => ({ ...p, paymentReceipt: !p.paymentReceipt }))}
                            className={`px-2.5 py-1 rounded border font-bold flex items-center gap-1 ${printDocs.paymentReceipt ? 'bg-amber-700 border-amber-300' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                        >
                            {printDocs.paymentReceipt ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            2. ใบสำคัญรับเงิน (ออกเลข บค)
                        </button>
                        <button
                            type="button"
                            onClick={() => setPrintDocs(p => ({ ...p, receiptAttach: !p.receiptAttach }))}
                            className={`px-2.5 py-1 rounded border font-bold flex items-center gap-1 ${printDocs.receiptAttach ? 'bg-teal-700 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                        >
                            {printDocs.receiptAttach ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                            3. แบบติดใบแจ้งหนี้/ใบเสร็จ (แสดงฎีกา+ใบสำคัญ)
                        </button>

                        <span className="mx-1 text-gray-600">|</span>
                        <span className="text-teal-300 font-bold">วันที่ลงนาม:</span>
                        <button type="button" onClick={() => applyDateMode('SEMI_AUTO')} className={`px-2 py-1 rounded border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                            กึ่งอัตโนมัติ
                        </button>
                        <button type="button" onClick={() => applyDateMode('FULL_AUTO')} className={`px-2 py-1 rounded border font-bold ${dateMode === 'FULL_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                            วันที่เต็ม
                        </button>
                        <button type="button" onClick={() => applyDateMode('BLANK')} className={`px-2 py-1 rounded border font-bold ${dateMode === 'BLANK' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                            จุดประ
                        </button>
                    </div>
                </div>

                {/* โครงสร้าง 2 ฝั่ง */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                    {/* ฝั่งซ้าย (8 คอลัมน์) */}
                    <div className="lg:col-span-8 space-y-4">
                        {/* 1. ข้อมูลบันทึกข้อความ & วิธีจ่าย & ผู้รับเงิน */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98]">
                                1. รายละเอียดบันทึกข้อความ วิธีชำระเงิน แหล่งเงิน และผู้รับเงิน
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                <div>
                                    <label className="text-amber-300 font-bold block mb-1">งานย่อยต้นเรื่อง</label>
                                    <select value={originSubdepartmentId} onChange={e => handleSubDeptChange(e.target.value)} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2 py-1.5 text-amber-200 font-bold">
                                        <option value="">-- เลือกงานย่อย --</option>
                                        {departments.map((d: any) => (
                                            <option key={d.subdepartment_id} value={String(d.subdepartment_id)}>
                                                {d.subdepartment_name} ({d.doc_prefix || d.department_id})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-teal-300 font-bold block mb-1">ที่บันทึกข้อความ</label>
                                    <div className="flex gap-1">
                                        <input type="text" value={memoNo} onChange={e => setMemoNo(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-white font-bold" />
                                        {originSubdepartmentId && (
                                            <button type="button" onClick={() => refreshAutoDocNo(originSubdepartmentId, memoDate)} className="px-2 bg-[#0B1528] hover:bg-teal-800 border border-teal-500/50 rounded text-teal-300" title="ดึงเลขรันถัดไป">
                                                <RefreshCw className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <label className="text-teal-300 font-bold block mb-1">วันที่บันทึกข้อความ</label>
                                    <input type="date" value={memoDate} onChange={e => handleMemoDateChange(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-white font-bold" />
                                </div>
                                <div>
                                    <label className="text-emerald-300 font-bold block mb-1">วันที่จ่ายเงิน (ลงบัญชี)</label>
                                    <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} className="w-full bg-[#0B1528] border border-emerald-500/60 rounded px-2 py-1.5 text-emerald-200 font-bold" />
                                </div>

                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">เรื่อง (แสดงในหัวบันทึกข้อความ) *</label>
                                    <input type="text" value={subject} onChange={e => setSubject(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white font-bold" />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">หมวดรายจ่าย</label>
                                    <select value={expenseCategory} onChange={e => setExpenseCategory(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                        {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">ประจำเดือน / งวด (ถ้ามี)</label>
                                    <input type="text" value={billingPeriod} onChange={e => setBillingPeriod(e.target.value)} placeholder="เช่น ธันวาคม 2569" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>

                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">เชื่อมโยงกิจกรรมจากแผนปฏิบัติการ (ไม่บังคับ)</label>
                                    <select value={activityId} onChange={e => handleActivityChange(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                        <option value="">-- ไม่ผูกกิจกรรมเฉพาะ --</option>
                                        {activities.map((a: any) => (
                                            <option key={a.id} value={a.id}>[{a.activity_code}] {a.activity_name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-teal-300 block mb-1">เบิกจ่ายจากประเภทเงิน</label>
                                    <select value={fundType} onChange={e => setFundType(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-teal-200 font-bold">
                                        {allFundTypes.map(ft => <option key={ft} value={ft}>{ft}</option>)}
                                    </select>
                                </div>

                                {/* ปุ่มเลือกวิธีจ่าย: จ่ายด้วยเงินสด vs โอนจ่าย */}
                                <div className="md:col-span-2">
                                    <label className="text-[#98FB98] font-bold block mb-1">วิธีชำระเงิน *</label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setPayChannel('CASH')}
                                            className={`px-3 py-2 rounded-lg border font-bold flex items-center justify-center gap-1.5 transition ${payChannel === 'CASH'
                                                    ? 'bg-amber-600 border-amber-300 text-white shadow'
                                                    : 'bg-[#0B1528] border-gray-600 text-gray-300 hover:border-amber-400/60'
                                                }`}
                                        >
                                            <Banknote className="w-4 h-4" /> จ่ายด้วยเงินสด
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPayChannel('BANK')}
                                            className={`px-3 py-2 rounded-lg border font-bold flex items-center justify-center gap-1.5 transition ${payChannel === 'BANK'
                                                    ? 'bg-teal-600 border-[#98FB98] text-white shadow'
                                                    : 'bg-[#0B1528] border-gray-600 text-gray-300 hover:border-teal-400/60'
                                                }`}
                                        >
                                            <Landmark className="w-4 h-4" /> โอนจ่าย (ธนาคาร)
                                        </button>
                                    </div>
                                </div>

                                {payChannel === 'BANK' ? (
                                    <div className="md:col-span-2">
                                        <label className="text-teal-300 block mb-1">บัญชีธนาคารที่ตัดโอนจ่าย</label>
                                        <select value={bankAccountId} onChange={e => setBankAccountId(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2 py-2 text-white font-bold">
                                            {bankAccounts.map((b: any) => (
                                                <option key={b.id} value={b.id}>{b.alias_name} ({b.account_code})</option>
                                            ))}
                                        </select>
                                    </div>
                                ) : (
                                    <div className="md:col-span-2 flex items-end">
                                        <div className="w-full bg-amber-950/50 border border-amber-500/50 rounded-lg px-3 py-2 text-amber-200">
                                            ตัดยอด <strong>เงินสดในมือ</strong> ในสมุดเงินสดและรายงานประจำวันอัตโนมัติ
                                        </div>
                                    </div>
                                )}

                                <div className="md:col-span-2">
                                    <label className="text-amber-300 font-bold block mb-1">จ่ายให้ (ชื่อหน่วยงาน / ชื่อวิทยากร / ผู้รับเงิน) *</label>
                                    <input type="text" value={payeeName} onChange={e => setPayeeName(e.target.value)} placeholder="เช่น การไฟฟ้าส่วนภูมิภาค / นายสมชาย ใจดี" className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">เลขประจำตัวผู้เสียภาษี/บัตร ปชช.</label>
                                    <input type="text" value={payeeTaxId} onChange={e => setPayeeTaxId(e.target.value)} placeholder="ใช้สำหรับหักภาษี/ทวิ 50" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono" />
                                </div>

                                <div className="md:col-span-4">
                                    <label className="text-gray-300 block mb-1">ที่อยู่ผู้รับเงิน (แสดงในใบสำคัญรับเงิน และทะเบียนภาษี)</label>
                                    <input type="text" value={payeeAddress} onChange={e => setPayeeAddress(e.target.value)} placeholder="(ไม่บังคับ)" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                </div>

                                <div className="md:col-span-4">
                                    <label className="text-gray-300 block mb-1">ข้อความเกริ่นนำ (ปรับแก้ได้ตามข้อเท็จจริง)</label>
                                    <textarea rows={2} value={introDetail} onChange={e => setIntroDetail(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white resize-none" />
                                </div>
                            </div>
                        </div>

                        {/* 2. รายการค่าใช้จ่าย & ภาษีหัก ณ ที่จ่าย */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex justify-between items-center">
                                <div className="font-bold text-sm text-[#98FB98]">2. รายละเอียดรายการขอเบิกจ่าย</div>
                                <button type="button" onClick={addLineItem} className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold text-white flex items-center gap-1">
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มแถวรายการ
                                </button>
                            </div>

                            <div className="space-y-2">
                                {items.map((item, idx) => (
                                    <div key={item.uid} className="grid grid-cols-12 gap-1.5 items-center bg-[#0B1528] p-2 rounded-lg border border-gray-700">
                                        <span className="col-span-1 text-center text-gray-400">{idx + 1}.</span>
                                        <input
                                            type="text"
                                            value={item.description}
                                            onChange={e => updateLineItem(item.uid, { description: e.target.value })}
                                            placeholder="รายละเอียดรายการจ่าย..."
                                            className="col-span-4 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white"
                                        />
                                        <input
                                            type="text"
                                            value={item.ref_no}
                                            onChange={e => updateLineItem(item.uid, { ref_no: e.target.value })}
                                            placeholder="เลขที่บิล/อ้างอิง"
                                            className="col-span-2 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-amber-200 font-mono"
                                        />
                                        <input
                                            type="number"
                                            step="0.5"
                                            value={item.qty}
                                            onChange={e => updateLineItem(item.uid, { qty: Number(e.target.value) || 0 })}
                                            placeholder="จำนวน"
                                            className="col-span-1 bg-[#002B49] border border-gray-600 rounded px-1 py-1 text-center text-white"
                                        />
                                        <input
                                            type="text"
                                            value={item.unit}
                                            onChange={e => updateLineItem(item.uid, { unit: e.target.value })}
                                            placeholder="หน่วย"
                                            className="col-span-1 bg-[#002B49] border border-gray-600 rounded px-1 py-1 text-center text-gray-300"
                                        />
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={item.unit_price}
                                            onChange={e => updateLineItem(item.uid, { unit_price: Number(e.target.value) || 0 })}
                                            placeholder="อัตรา"
                                            className="col-span-1 bg-[#002B49] border border-gray-600 rounded px-1.5 py-1 text-right font-mono text-gray-200"
                                        />
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={item.amount}
                                            onChange={e => updateLineItem(item.uid, { amount: Number(e.target.value) || 0 }, true)}
                                            placeholder="จำนวนเงิน"
                                            className="col-span-1 bg-[#002B49] border border-teal-500/60 rounded px-1.5 py-1 text-right font-mono text-[#98FB98] font-bold"
                                        />
                                        <button
                                            type="button"
                                            disabled={items.length <= 1}
                                            onClick={() => setItems(p => p.filter(x => x.uid !== item.uid))}
                                            className="col-span-1 flex justify-center text-red-400 hover:text-red-300 disabled:opacity-30"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>

                            <div className="bg-[#0B1528] p-3 rounded-lg border border-amber-500/40 flex flex-wrap items-center gap-3">
                                <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-300">
                                    <input
                                        type="checkbox"
                                        checked={hasWht}
                                        onChange={e => {
                                            const checked = e.target.checked
                                            setHasWht(checked)
                                            if (checked && whtAmount === 0 && grossTotal > 0) {
                                                setWhtAmount(Number((grossTotal * 0.01).toFixed(2)))
                                            }
                                        }}
                                        className="accent-amber-400 w-4 h-4"
                                    />
                                    <span>มีการหักภาษี ณ ที่จ่าย (ส่งเข้าทะเบียนภาษีอัตโนมัติ)</span>
                                </label>

                                {hasWht && (
                                    <>
                                        <select value={whtFormType} onChange={e => setWhtFormType(e.target.value as TaxFormType)} className="bg-[#002B49] border border-amber-500/60 rounded px-2 py-1 text-amber-200 font-bold">
                                            <option value="ภ.ง.ด.1">ภ.ง.ด.1 (วิทยากร/ค่าจ้าง)</option>
                                            <option value="ภ.ง.ด.3">ภ.ง.ด.3 (บุคคลธรรมดา)</option>
                                            <option value="ภ.ง.ด.53">ภ.ง.ด.53 (นิติบุคคล)</option>
                                        </select>
                                        <div className="flex items-center gap-1">
                                            <span className="text-gray-400">ยอดภาษี:</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={whtAmount}
                                                onChange={e => setWhtAmount(Math.max(0, Number(e.target.value) || 0))}
                                                className="w-28 bg-[#002B49] border border-amber-400 rounded px-2 py-1 text-right font-mono text-amber-200 font-bold"
                                            />
                                            <button type="button" onClick={() => setWhtAmount(Number((grossTotal * 0.01).toFixed(2)))} className="px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded border border-gray-600 text-[11px]">1%</button>
                                            <button type="button" onClick={() => setWhtAmount(Number((grossTotal * 0.03).toFixed(2)))} className="px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded border border-gray-600 text-[11px]">3%</button>
                                            <button type="button" onClick={() => setWhtAmount(Number((grossTotal * 0.05).toFixed(2)))} className="px-2 py-1 bg-gray-800 hover:bg-gray-700 rounded border border-gray-600 text-[11px]">5%</button>
                                        </div>
                                        <span className="ml-auto text-teal-300 font-bold">
                                            คงเหลือจ่ายจริง: <span className="font-mono text-[#98FB98]">{fmtAmt(netPayAmount)} ฿</span>
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* 3. สายผู้ลงนาม */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                    <Users className="w-4 h-4" /> 3. ผู้เสนอความเห็นและผู้อนุมัติ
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

                            <datalist id="payment-memo-emp-list">
                                {candidates.map(c => (
                                    <option key={c.id} value={c.fullName}>{c.position ? `${c.fullName} (${c.position})` : c.fullName}</option>
                                ))}
                            </datalist>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="text-gray-300 block mb-0.5">เจ้าหน้าที่การเงิน / ผู้เสนอ</label>
                                    <input type="text" list="payment-memo-emp-list" value={signatories.finance_officer_name} onChange={e => updateSignatories({ finance_officer_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-0.5">ตำแหน่งผู้เสนอ</label>
                                    <input type="text" value={signatories.finance_officer_position} onChange={e => updateSignatories({ finance_officer_position: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                </div>

                                {signatories.show_budget_head && (
                                    <div>
                                        <label className="text-gray-300 block mb-0.5">หัวหน้ากลุ่มบริหารงบประมาณ</label>
                                        <input type="text" list="payment-memo-emp-list" value={signatories.budget_head_name} onChange={e => updateSignatories({ budget_head_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>
                                )}
                                {signatories.show_deputy && (
                                    <div>
                                        <label className="text-gray-300 block mb-0.5">รองผู้อำนวยการกลุ่มบริหารงบประมาณ</label>
                                        <input type="text" list="payment-memo-emp-list" value={signatories.deputy_name} onChange={e => updateSignatories({ deputy_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>
                                )}

                                <div>
                                    <label className="text-amber-300 font-bold block mb-0.5">รูปแบบผู้ลงนามอนุมัติ</label>
                                    <select value={signatories.approver_mode} onChange={e => updateSignatories({ approver_mode: e.target.value as 'DIRECTOR' | 'ACTING' })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-amber-200 font-bold">
                                        <option value="DIRECTOR">ผู้อำนวยการโรงเรียน</option>
                                        <option value="ACTING">รองผู้อำนวยการ รักษาราชการแทน</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-amber-300 font-bold block mb-0.5">ชื่อ-สกุล ผู้อนุมัติ</label>
                                    <input type="text" list="payment-memo-emp-list" value={signatories.approver_name} onChange={e => updateSignatories({ approver_name: e.target.value })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
                                </div>
                            </div>

                            {isDeputySameAsActing && (
                                <div className="text-[11px] text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded px-3 py-1.5">
                                    * ซ่อนช่องความเห็นรองผู้อำนวยการโดยอัตโนมัติ เนื่องจากเป็นบุคคลเดียวกับผู้ลงนามรักษาราชการแทน
                                </div>
                            )}

                            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-gray-700">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span>
                                        สถานะ:{' '}
                                        <span className={`px-2 py-0.5 rounded font-bold ${editingStatus === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>
                                            {editingStatus === 'POSTED' ? 'ลงบัญชีจ่ายแล้ว' : 'ฉบับร่าง / รออนุมัติ'}
                                        </span>
                                    </span>
                                    {issuedVoucherNo && (
                                        <span className="px-2 py-0.5 rounded bg-sky-900/80 border border-sky-400/50 text-sky-200 font-bold">
                                            ฎีกาที่ {issuedVoucherNo}
                                        </span>
                                    )}
                                    {issuedPaymentDocNo && (
                                        <span className="px-2 py-0.5 rounded bg-teal-900/80 border border-teal-400/50 text-teal-200 font-bold">
                                            ใบสำคัญที่ {issuedPaymentDocNo}
                                        </span>
                                    )}
                                    {issuedTaxDocNo && (
                                        <Link href="/smartschool/finance/withholding-tax" className="px-2 py-0.5 rounded bg-amber-900/80 border border-amber-400/50 text-amber-200 font-bold hover:underline">
                                            ทะเบียนภาษี: {issuedTaxDocNo} →
                                        </Link>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={isSaving || grossTotal <= 0}
                                        onClick={handleSave}
                                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50"
                                    >
                                        <Save className="w-4 h-4" /> {editingStatus === 'POSTED' ? 'บันทึกแก้ไข + ซิงก์บัญชี' : 'บันทึกร่าง'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isPosting || grossTotal <= 0}
                                        onClick={handlePostToLedger}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                                    >
                                        <Send className="w-4 h-4" /> ยืนยันอนุมัติ + ออกเลขฎีกา/ใบสำคัญ + ลงบัญชี
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ฝั่งขวา (4 คอลัมน์): สรุปยอด + ประวัติบันทึก */}
                    <div className="lg:col-span-4 space-y-4">
                        <div className="bg-[#002B49] border border-[#98FB98]/60 rounded-xl p-4 space-y-1.5">
                            <div className="flex justify-between items-center text-xs text-gray-300">
                                <span>ยอดขออนุมัติเบิกจ่ายรวม</span>
                                <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${payChannel === 'CASH' ? 'bg-amber-900/80 text-amber-200' : 'bg-teal-900/80 text-teal-200'}`}>
                                    {payChannel === 'CASH' ? 'จ่ายด้วยเงินสด' : 'โอนจ่ายธนาคาร'}
                                </span>
                            </div>
                            <div className="text-2xl font-mono font-bold text-[#98FB98]">{fmtAmt(grossTotal)} ฿</div>
                            <div className="text-xs text-teal-200">({toThaiBahtText(grossTotal)})</div>
                            {effectiveWht > 0 && (
                                <div className="pt-2 mt-1 border-t border-gray-700 space-y-0.5 text-xs">
                                    <div className="flex justify-between text-amber-300">
                                        <span>หักภาษี ณ ที่จ่าย ({whtFormType})</span>
                                        <span className="font-mono">-{fmtAmt(effectiveWht)} ฿</span>
                                    </div>
                                    <div className="flex justify-between font-bold text-white">
                                        <span>คงเหลือจ่ายจริง</span>
                                        <span className="font-mono text-[#98FB98]">{fmtAmt(netPayAmount)} ฿</span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="font-bold text-sm text-teal-300 flex items-center gap-1.5">
                                    <History className="w-4 h-4" /> ประวัติบันทึกจ่าย ({filteredHistory.length})
                                </div>
                                <select
                                    value={historyFilter}
                                    onChange={e => setHistoryFilter(e.target.value as any)}
                                    className="bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-[11px] text-white"
                                >
                                    <option value="ALL">ทุกหมวด</option>
                                    <option value="UTILITY">สาธารณูปโภค</option>
                                    <option value="SPEAKER">วิทยากร/กรรมการ</option>
                                    <option value="GENERAL">จ่ายทั่วไป</option>
                                </select>
                            </div>

                            {filteredHistory.length === 0 ? (
                                <div className="text-center text-gray-400 py-8">ยังไม่มีประวัติบันทึกขออนุมัติจ่าย</div>
                            ) : (
                                <div className="space-y-2 max-h-[580px] overflow-y-auto pr-1">
                                    {filteredHistory.map(rec => (
                                        <div key={rec.id} className={`p-3 rounded-lg border bg-[#0B1528] space-y-1.5 ${editingId === rec.id ? 'border-teal-400' : 'border-gray-700'}`}>
                                            <div className="flex justify-between items-start gap-2">
                                                <div className="min-w-0">
                                                    <div className="font-bold text-white truncate">{rec.subject}</div>
                                                    <div className="text-[11px] text-gray-400">
                                                        {toThaiShortDate(rec.memo_date)}
                                                        {rec.memo_no ? ` • ${rec.memo_no}` : ''}
                                                        {rec.memo_data?.pay_channel === 'CASH' ? ' • เงินสด' : ' • โอนจ่าย'}
                                                    </div>
                                                    {rec.memo_data?.payee_name && (
                                                        <div className="text-[11px] text-teal-300 truncate">จ่ายให้: {rec.memo_data.payee_name}</div>
                                                    )}
                                                    <div className="text-[11px] font-mono text-[#98FB98]">
                                                        {fmtAmt(rec.total_amount)} บาท
                                                        {rec.memo_data?.voucher_no ? ` • ฎีกา ${rec.memo_data.voucher_no}` : ''}
                                                        {rec.memo_data?.payment_doc_no ? ` • ${rec.memo_data.payment_doc_no}` : ''}
                                                    </div>
                                                </div>
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${rec.status === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-amber-900/70 text-amber-200'}`}>
                                                    {rec.status === 'POSTED' ? 'ลงบัญชีแล้ว' : 'ร่าง'}
                                                </span>
                                            </div>
                                            <div className="flex justify-end gap-1.5">
                                                <button type="button" onClick={() => handleLoadHistory(rec)} className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold text-white text-[11px] flex items-center gap-1">
                                                    <FileCheck2 className="w-3 h-3" /> เปิดดู / พิมพ์
                                                </button>
                                                <button type="button" onClick={() => handleDeleteMemo(rec)} className="p-1 text-red-400 hover:text-red-300" title="ลบบันทึกนี้">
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
            {/* === ฉบับที่ 1: บันทึกข้อความขออนุมัติจ่ายเงิน (A4 แนวตั้ง) === */}
            {/* ===================================================================== */}
            {printDocs.memo && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${printDocs.paymentReceipt || printDocs.receiptAttach ? 'print:break-after-page' : ''
                        }`}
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
                            {subject.trim() || 'ขออนุมัติเบิกจ่ายเงิน'}
                        </div>
                        <div>
                            <span className="font-bold text-[18pt] mr-3">เรียน</span>
                            {directorSchoolTitle}
                        </div>
                    </div>

                    <div className="text-justify mb-3" style={{ textIndent: '2.5cm' }}>
                        ด้วยงานการเงิน กลุ่มบริหารงบประมาณ {introDetail.trim() || 'มีความประสงค์ขออนุมัติเบิกจ่ายเงิน'}
                        {selectedActivity ? ` สำหรับกิจกรรม${selectedActivity.activity_name} (รหัสกิจกรรม ${selectedActivity.activity_code})` : ''}
                        {' '}เพื่อจ่ายให้แก่ <span className="font-bold">{payeeName.trim() || '........................................'}</span>
                        {' '}โดยเบิกจ่ายจาก <span className="font-bold">{fundType}</span> (หมวด{expenseCategory}) ชำระโดย{payChannelLabel} ดังรายละเอียดต่อไปนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[13.5pt] leading-snug mb-3">
                        <thead>
                            <tr className="bg-gray-100 text-center font-bold">
                                <th className="border border-black py-1 px-1 w-[42px]">ลำดับ</th>
                                <th className="border border-black py-1 px-2">รายการ</th>
                                <th className="border border-black py-1 px-1.5 w-[95px]">อ้างอิง/ใบแจ้งหนี้</th>
                                <th className="border border-black py-1 px-1 w-[70px]">จำนวน</th>
                                <th className="border border-black py-1 px-1.5 w-[85px]">อัตรา (บาท)</th>
                                <th className="border border-black py-1 px-1.5 w-[100px]">จำนวนเงิน (บาท)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item, idx) => (
                                <tr key={item.uid}>
                                    <td className="border border-black py-1 px-1 text-center">{idx + 1}</td>
                                    <td className="border border-black py-1 px-2">{item.description || '-'}</td>
                                    <td className="border border-black py-1 px-1.5 text-center whitespace-nowrap">{item.ref_no || '-'}</td>
                                    <td className="border border-black py-1 px-1 text-center whitespace-nowrap">
                                        {item.qty > 0 ? `${item.qty} ${item.unit}` : '-'}
                                    </td>
                                    <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">
                                        {item.unit_price > 0 ? fmtAmt(item.unit_price) : '-'}
                                    </td>
                                    <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">{fmtAmt(item.amount)}</td>
                                </tr>
                            ))}
                            <tr className="font-bold bg-gray-50">
                                <td colSpan={5} className="border border-black py-1 px-2 text-right">
                                    รวมจำนวนเงินที่ขออนุมัติจ่าย ({toThaiBahtText(grossTotal)})
                                </td>
                                <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">{fmtAmt(grossTotal)}</td>
                            </tr>
                            {effectiveWht > 0 && (
                                <>
                                    <tr>
                                        <td colSpan={5} className="border border-black py-1 px-2 text-right">
                                            หัก ภาษีเงินได้หัก ณ ที่จ่าย ({whtFormType})
                                        </td>
                                        <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">{fmtAmt(effectiveWht)}</td>
                                    </tr>
                                    <tr className="font-bold bg-gray-50">
                                        <td colSpan={5} className="border border-black py-1 px-2 text-right">
                                            คงเหลือจ่ายจริงสุทธิ ({toThaiBahtText(netPayAmount)})
                                        </td>
                                        <td className="border border-black py-1 px-1.5 text-right whitespace-nowrap">{fmtAmt(netPayAmount)}</td>
                                    </tr>
                                </>
                            )}
                        </tbody>
                    </table>

                    <div className="mb-5" style={{ textIndent: '2.5cm' }}>
                        จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติจ่ายเงินจำนวนดังกล่าว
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
            {/* === ฉบับที่ 2: ใบสำคัญรับเงิน (สำหรับวิทยากร / กรณีไม่มีใบเสร็จรับเงิน) === */}
            {/* ===================================================================== */}
            {printDocs.paymentReceipt && (
                <div
                    className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${printDocs.receiptAttach ? 'print:break-after-page' : ''
                        }`}
                    style={pageStyle}
                >
                    <div className="text-center font-bold text-[20pt] mb-4">ใบสำคัญรับเงิน</div>

                    <div className="flex justify-end mb-4">
                        <div className="w-[48%] space-y-0.5">
                            <div>เขียนที่ {schoolDisplayName}</div>
                            <div>วันที่ {toThaiMemoDate(payDate)}</div>
                        </div>
                    </div>

                    <div className="text-justify mb-4" style={{ textIndent: '2.5cm' }}>
                        ข้าพเจ้า <span className="font-bold">{payeeName.trim() || '........................................................'}</span>
                        {' '}อยู่บ้านเลขที่/ที่อยู่ {payeeAddress.trim() || '..................................................................................'}
                        {payeeTaxId.trim() ? ` เลขประจำตัวประชาชน/ผู้เสียภาษี ${payeeTaxId.trim()}` : ''}
                        {' '}ได้รับเงินจาก <span className="font-bold">{schoolDisplayName}</span> ดังรายการต่อไปนี้
                    </div>

                    <table className="w-full border-collapse border border-black text-[14pt] mb-4">
                        <thead>
                            <tr className="bg-gray-100 text-center font-bold">
                                <th className="border border-black py-1.5 w-[50px]">ที่</th>
                                <th className="border border-black py-1.5">รายการ</th>
                                <th className="border border-black py-1.5 w-[135px]">จำนวนเงิน (บาท)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map((item, idx) => (
                                <tr key={item.uid}>
                                    <td className="border border-black py-1.5 text-center">{idx + 1}</td>
                                    <td className="border border-black py-1.5 px-2.5">
                                        {item.description || '-'}
                                        {item.qty > 0 && item.unit_price > 0 ? ` (${item.qty} ${item.unit} × ${fmtAmt(item.unit_price)} บาท)` : ''}
                                    </td>
                                    <td className="border border-black py-1.5 px-2.5 text-right whitespace-nowrap">{fmtAmt(item.amount)}</td>
                                </tr>
                            ))}
                            <tr className="font-bold bg-gray-50">
                                <td colSpan={2} className="border border-black py-1.5 px-2.5 text-right">
                                    รวมเงินทั้งสิ้น ({toThaiBahtText(grossTotal)})
                                </td>
                                <td className="border border-black py-1.5 px-2.5 text-right whitespace-nowrap">{fmtAmt(grossTotal)}</td>
                            </tr>
                            {effectiveWht > 0 && (
                                <>
                                    <tr>
                                        <td colSpan={2} className="border border-black py-1 px-2.5 text-right">
                                            หัก ภาษีเงินได้หัก ณ ที่จ่าย ({whtFormType})
                                        </td>
                                        <td className="border border-black py-1 px-2.5 text-right whitespace-nowrap">{fmtAmt(effectiveWht)}</td>
                                    </tr>
                                    <tr className="font-bold">
                                        <td colSpan={2} className="border border-black py-1.5 px-2.5 text-right">
                                            รับเงินสุทธิ ({toThaiBahtText(netPayAmount)})
                                        </td>
                                        <td className="border border-black py-1.5 px-2.5 text-right whitespace-nowrap">{fmtAmt(netPayAmount)}</td>
                                    </tr>
                                </>
                            )}
                        </tbody>
                    </table>

                    <div className="grid grid-cols-2 gap-8 mt-14 text-center break-inside-avoid">
                        <div className="space-y-1">
                            <p className="mb-5">(ลงชื่อ).............................................. ผู้รับเงิน</p>
                            <p>({payeeName.trim() || '........................................................'})</p>
                        </div>
                        <div className="space-y-1">
                            <p className="mb-5">(ลงชื่อ).............................................. ผู้จ่ายเงิน</p>
                            <p>({signatories.finance_officer_name.trim() || '........................................................'})</p>
                            <p>{signatories.finance_officer_position.trim() || 'ครู/เจ้าหน้าที่การเงิน'}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ===================================================================== */}
            {/* === ฉบับที่ 3: แบบติดใบแจ้งหนี้ / ใบเสร็จรับเงิน (ออกเลขใบสำคัญ+ฎีกาอัตโนมัติ) === */}
            {/* ===================================================================== */}
            {printDocs.receiptAttach && (
                <div
                    className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 flex flex-col justify-between"
                    style={pageStyle}
                >
                    <div>
                        <div className="flex justify-end">
                            <div className="w-64 space-y-1 text-right">
                                <div>
                                    ใบสำคัญที่{' '}
                                    <span className="font-bold">{issuedPaymentDocNo || '........................'}</span>
                                </div>
                                <div>
                                    ฎีกาที่{' '}
                                    <span className="font-bold">{issuedVoucherNo || '........................'}</span>
                                </div>
                                <div className="text-[12.5pt] text-gray-600">
                                    บันทึกที่ {memoNo.trim() || '........................'}
                                </div>
                            </div>
                        </div>
                        <div className="flex justify-between items-center mt-2 mb-6">
                            <div className="font-bold">หมวดรายจ่าย &nbsp;&nbsp; {expenseCategory}</div>
                            <div>{schoolDisplayName}</div>
                        </div>
                        <div className="text-center text-gray-500 mt-14">
                            ..........ติดใบแจ้งหนี้ / ใบเสร็จรับเงิน / หลักฐานการโอนเงิน..........
                        </div>
                    </div>

                    <div className="pt-6 border-t border-dashed border-gray-400">
                        <div className="font-bold text-center mb-2">
                            ขอรับรองว่าได้จ่ายเงิน {fundType} ({payChannel === 'CASH' ? 'เงินสด' : 'โอนจ่ายผ่านธนาคาร'}) ตามใบสำคัญนี้
                        </div>
                        <div className="space-y-1 mb-6">
                            <div>
                                เพื่อเป็น{subject.replace(/^ขออนุมัติเบิกจ่ายเงิน/, '').trim() || expenseCategory}
                                {selectedActivity ? ` กิจกรรม${selectedActivity.activity_name}` : ''}
                                {' '}จ่ายให้แก่ {payeeName.trim() || '........................................'}
                            </div>
                            <div>
                                เป็นจำนวนเงินทั้งสิ้น <span className="font-bold">{fmtAmt(grossTotal)}</span> บาท ({toThaiBahtText(grossTotal)})
                                {effectiveWht > 0 ? ` (หักภาษี ณ ที่จ่าย ${fmtAmt(effectiveWht)} บาท คงเหลือจ่ายจริง ${fmtAmt(netPayAmount)} บาท)` : ''}
                            </div>
                        </div>

                        <div style={{ paddingLeft: '45%' }} className="text-center space-y-0.5 break-inside-avoid">
                            <p className="mb-4">ลงชื่อ ........................................... ผู้จ่ายเงิน</p>
                            <p className="font-bold">({signatories.finance_officer_name.trim() || '........................................'})</p>
                            <p className="font-bold">{signatories.finance_officer_position.trim() || 'ครู/เจ้าหน้าที่การเงิน'}</p>
                            <div>{renderEditableDate('payer')}</div>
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