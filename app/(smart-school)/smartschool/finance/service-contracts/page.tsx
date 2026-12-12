'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Briefcase, ArrowLeft, Plus, Trash2, Save, Printer, FileCheck2,
    Send, Users, RefreshCw, CheckSquare, Square, Eye, EyeOff,
    CalendarRange, FileSignature, ClipboardCheck, Banknote, Landmark, Edit3
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import { type DirectorCandidate } from '../signatoryActions'
import {
    getServiceContractsSetup,
    getNextServiceContractDocNo,
    saveServiceContract,
    deleteServiceContract,
    saveServiceInstallment,
    postServiceInstallmentToLedger,
    deleteServiceInstallment,
    type TaxFormType,
    type InspectorItem,
    type ContractSignatories
} from './actions'

const LOCAL_CONTRACT_SIG_KEY = 'niivaa_service_contract_signatories_v1'

const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]
const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const ROLE_PRESETS = [
    {
        role: 'ครูอัตราจ้าง (ผู้สอน)',
        scope: '1. ปฏิบัติการสอนตามตารางสอนและแผนการจัดการเรียนรู้ที่สถานศึกษากำหนด\n2. วัดและประเมินผลการเรียนรู้ พร้อมจัดทำเอกสาร ปพ. ประจำวิชา\n3. ปฏิบัติงานอื่นที่ได้รับมอบหมายจากผู้บังคับบัญชา'
    },
    {
        role: 'เจ้าหน้าที่ธุรการโรงเรียน',
        scope: '1. ปฏิบัติงานสารบรรณ รับ-ส่งหนังสือราชการ และจัดเก็บเอกสารให้เป็นระบบ\n2. จัดทำทะเบียนข้อมูลนักเรียน บุคลากร และงานประสานงานทั่วไป\n3. ปฏิบัติงานอื่นที่ได้รับมอบหมายจากผู้บังคับบัญชา'
    },
    {
        role: 'นักการภารโรง / พนักงานบริการ',
        scope: '1. ดูแลรักษาความสะอาดอาคารสถานที่ ห้องเรียน ห้องน้ำ และบริเวณโรงเรียน\n2. ดูแลความปลอดภัยทรัพย์สินของทางราชการ เปิด-ปิดอาคารเรียนตามเวลาที่กำหนด\n3. ปฏิบัติงานซ่อมบำรุงเบื้องต้นและงานอื่นที่ได้รับมอบหมาย'
    },
    {
        role: 'พนักงานขับรถยนต์ / รถรับส่งนักเรียน',
        scope: '1. ขับรถยนต์ราชการหรือรถรับส่งนักเรียนด้วยความระมัดระวังและปลอดภัย\n2. ตรวจเช็กสภาพรถ ทำความสะอาด และบำรุงรักษารถให้อยู่ในสภาพพร้อมใช้งาน\n3. ปฏิบัติงานอื่นที่ได้รับมอบหมายจากผู้บังคับบัญชา'
    }
]

const toTodayYMD = () => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const toThaiFullDate = (dateStr?: string | null) => {
    if (!dateStr) return '........................'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (!m) return '........................'
    return `${Number(m[3])} ${THAI_MONTHS[Number(m[2]) - 1]} ${Number(m[1]) + 543}`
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

function getLastDayOfMonthYMD(yearAD: number, month1To12: number): string {
    const lastDay = new Date(yearAD, month1To12, 0).getDate()
    return `${yearAD}-${String(month1To12).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

function computeInstallmentPeriod(startDateStr: string, instNo: number) {
    const m = String(startDateStr || toTodayYMD()).match(/^(\d{4})-(\d{2})-(\d{2})/)
    const baseYear = m ? Number(m[1]) : new Date().getFullYear()
    const baseMonth = m ? Number(m[2]) : new Date().getMonth() + 1

    const d = new Date(baseYear, baseMonth - 1 + (instNo - 1), 1)
    const targetYearAD = d.getFullYear()
    const targetMonth = d.getMonth() + 1
    const targetYearBE = targetYearAD + 543
    const lastDay = new Date(targetYearAD, targetMonth, 0).getDate()
    const periodLabel = `${THAI_MONTHS[targetMonth - 1]} ${targetYearBE}`
    const endOfPeriodYMD = getLastDayOfMonthYMD(targetYearAD, targetMonth)

    return {
        periodMonth: targetMonth,
        periodYearBE: targetYearBE,
        periodLabel,
        workDaysNote: `ปฏิบัติงานครบถ้วนตามสัญญา ตั้งแต่วันที่ 1 - ${lastDay} ${periodLabel}`,
        endOfPeriodYMD
    }
}

export default function ServiceContractsPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isSavingContract, setIsSavingContract] = useState(false)
    const [isSavingInst, setIsSavingInst] = useState(false)
    const [isPostingInst, setIsPostingInst] = useState(false)
    const [setupError, setSetupError] = useState<string | null>(null)
    const [setup, setSetup] = useState<any>(null)

    const [activeSection, setActiveSection] = useState<'CONTRACTS' | 'MONTHLY'>('MONTHLY')
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    // สัญญาที่เลือกทำงานอยู่
    const [selectedContractId, setSelectedContractId] = useState<string>('')

    // ฟอร์มสัญญาจ้าง (ส่วนที่ 1)
    const [contractForm, setContractForm] = useState({
        id: '',
        contract_no: '01/2570',
        contract_date: '2026-10-01',
        start_date: '2026-10-01',
        end_date: '2027-09-30',
        total_months: 12,
        monthly_rate: 15000,
        contractor_name: '',
        contractor_id_card: '',
        contractor_address: '',
        contractor_phone: '',
        position_role: ROLE_PRESETS[0].role,
        job_scope: ROLE_PRESETS[0].scope,
        report_no: '',
        report_date: '2026-10-01',
        order_no: '',
        order_date: '2026-10-01',
        inspector_type: 'SINGLE' as 'SINGLE' | 'COMMITTEE',
        inspectors: [] as InspectorItem[],
        officer_emp_code: '',
        head_officer_emp_code: '',
        activity_id: '',
        fund_type: 'เงินอุดหนุนรายหัว',
        expense_category: 'ค่าตอบแทน',
        pay_channel: 'BANK' as 'CASH' | 'BANK',
        bank_account_id: '',
        has_wht: true,
        wht_form_type: 'ภ.ง.ด.1' as TaxFormType,
        default_wht_amount: 150,
        security_deposit: 0,
        status: 'ACTIVE' as 'ACTIVE' | 'COMPLETED' | 'CANCELLED'
    })

    // ฟอร์มเบิกจ่ายรายเดือน (ส่วนที่ 2)
    const [editingInstId, setEditingInstId] = useState<string>('')
    const [instStatus, setInstStatus] = useState<'DRAFT' | 'POSTED'>('DRAFT')
    const [issuedVoucherNo, setIssuedVoucherNo] = useState<string | null>(null)
    const [issuedPaymentDocNo, setIssuedPaymentDocNo] = useState<string | null>(null)
    const [issuedTaxDocNo, setIssuedTaxDocNo] = useState<string | null>(null)

    const [originSubdepartmentId, setOriginSubdepartmentId] = useState('')
    const [instNo, setInstNo] = useState<number>(1)
    const [periodMonth, setPeriodMonth] = useState<number>(10)
    const [periodYearBE, setPeriodYearBE] = useState<number>(2569)
    const [periodLabel, setPeriodLabel] = useState<string>('ตุลาคม 2569')
    const [workDaysNote, setWorkDaysNote] = useState<string>('ปฏิบัติงานครบถ้วนตามสัญญา')
    const [deliveryDate, setDeliveryDate] = useState<string>(() => toTodayYMD())
    const [inspectionDate, setInspectionDate] = useState<string>(() => toTodayYMD())
    const [inspectionNo, setInspectionNo] = useState<string>('')
    const [memoNo, setMemoNo] = useState<string>('')
    const [memoDate, setMemoDate] = useState<string>(() => toTodayYMD())
    const [payDate, setPayDate] = useState<string>(() => toTodayYMD())
    const [grossAmount, setGrossAmount] = useState<number>(15000)
    const [deductionAmount, setDeductionAmount] = useState<number>(0)
    const [instHasWht, setInstHasWht] = useState<boolean>(true)
    const [instWhtFormType, setInstWhtFormType] = useState<TaxFormType>('ภ.ง.ด.1')
    const [instWhtAmount, setInstWhtAmount] = useState<number>(150)
    const [instPayChannel, setInstPayChannel] = useState<'CASH' | 'BANK'>('BANK')
    const [instBankAccountId, setInstBankAccountId] = useState<string>('')

    // เอกสารที่จะพิมพ์ในแต่ละโหมด
    const [printContractDocs, setPrintContractDocs] = useState({
        contract: true,
        inspectorOrder: true
    })
    const [printMonthlyDocs, setPrintMonthlyDocs] = useState({
        deliveryNote: true,
        inspection: true,
        memo: true,
        paymentReceipt: true,
        receiptAttach: true
    })

    // สายผู้ลงนาม
    const [signatories, setSignatories] = useState<ContractSignatories>({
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
        const res = await getServiceContractsSetup()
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

            const firstBankId = data.bankAccounts?.[0]?.id
            if (firstBankId) {
                setContractForm(prev => (prev.bank_account_id ? prev : { ...prev, bank_account_id: firstBankId }))
                setInstBankAccountId(prev => prev || firstBankId)
            }

            if (!preserveDocNo) {
                const defaultSubdeptId = data.defaultSubdepartmentId || ''
                setOriginSubdepartmentId(prev => prev || defaultSubdeptId)

                const fullDocNo = data.autoDocInfo?.full_doc_no
                if (fullDocNo) {
                    setMemoNo(prev => prev || fullDocNo)
                }
            }

            const loadedContracts: any[] = data.contracts || []
            if (loadedContracts.length > 0 && !selectedContractId) {
                selectContractIntoState(loadedContracts[0], data.installments || [])
            } else if (loadedContracts.length === 0) {
                setActiveSection('CONTRACTS')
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

            const rawSig = localStorage.getItem(LOCAL_CONTRACT_SIG_KEY)
            if (rawSig) setSignatories(prev => ({ ...prev, ...JSON.parse(rawSig) }))
        } catch {
            // ignore
        }
        loadSetup()
    }, [])

    const updateSignatories = (patch: Partial<ContractSignatories>) => {
        setSignatories(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(LOCAL_CONTRACT_SIG_KEY, JSON.stringify(next))
            } catch {
                // ignore
            }
            return next
        })
    }

    const school = setup?.school || null
    const departments: any[] = setup?.departments || []
    const employees: any[] = setup?.employees || []
    const bankAccounts: any[] = setup?.bankAccounts || []
    const allFundTypes: string[] = setup?.allFundTypes || ['เงินอุดหนุนรายหัว']
    const activities: any[] = setup?.activities || []
    const candidates: DirectorCandidate[] = setup?.signatoryContext?.candidates || []
    const contracts: any[] = setup?.contracts || []
    const allInstallments: any[] = setup?.installments || []

    const activeContract = useMemo(
        () => contracts.find(c => c.id === selectedContractId) || null,
        [contracts, selectedContractId]
    )

    const contractInstallments = useMemo(
        () => allInstallments.filter(i => i.contract_id === selectedContractId),
        [allInstallments, selectedContractId]
    )

    const prepareNewInstallmentForContract = async (contract: any, instList: any[], targetInstNo?: number) => {
        const usedNums = new Set(instList.filter(i => i.contract_id === contract.id).map(i => Number(i.installment_no)))
        let nextNo = targetInstNo || 1
        if (!targetInstNo) {
            while (usedNums.has(nextNo) && nextNo <= Number(contract.total_months || 12)) {
                nextNo++
            }
        }
        const periodInfo = computeInstallmentPeriod(contract.start_date, nextNo)
        setEditingInstId('')
        setInstStatus('DRAFT')
        setIssuedVoucherNo(null)
        setIssuedPaymentDocNo(null)
        setIssuedTaxDocNo(null)
        setInstNo(nextNo)
        setPeriodMonth(periodInfo.periodMonth)
        setPeriodYearBE(periodInfo.periodYearBE)
        setPeriodLabel(periodInfo.periodLabel)
        setWorkDaysNote(periodInfo.workDaysNote)
        setDeliveryDate(periodInfo.endOfPeriodYMD)
        setInspectionDate(periodInfo.endOfPeriodYMD)
        setInspectionNo('')
        setMemoDate(periodInfo.endOfPeriodYMD)
        setPayDate(periodInfo.endOfPeriodYMD)
        setGrossAmount(Number(contract.monthly_rate || 0))
        setDeductionAmount(0)
        setInstHasWht(Boolean(contract.has_wht))
        setInstWhtFormType((contract.wht_form_type || 'ภ.ง.ด.1') as TaxFormType)
        setInstWhtAmount(Number(contract.default_wht_amount || 0))
        setInstPayChannel(contract.pay_channel === 'CASH' ? 'CASH' : 'BANK')
        if (contract.bank_account_id) setInstBankAccountId(contract.bank_account_id)

        if (setup?.school?.id && originSubdepartmentId) {
            const docRes = await getNextServiceContractDocNo(setup.school.id, originSubdepartmentId, periodInfo.endOfPeriodYMD)
            if (docRes.success && 'data' in docRes && docRes.data?.full_doc_no) {
                setMemoNo(docRes.data.full_doc_no)
            }
        }
    }

    const selectContractIntoState = (contract: any, instList: any[]) => {
        setSelectedContractId(contract.id)
        setContractForm({
            id: contract.id,
            contract_no: contract.contract_no || '',
            contract_date: contract.contract_date || toTodayYMD(),
            start_date: contract.start_date || toTodayYMD(),
            end_date: contract.end_date || toTodayYMD(),
            total_months: Number(contract.total_months || 12),
            monthly_rate: Number(contract.monthly_rate || 0),
            contractor_name: contract.contractor_name || '',
            contractor_id_card: contract.contractor_id_card || '',
            contractor_address: contract.contractor_address || '',
            contractor_phone: contract.contractor_phone || '',
            position_role: contract.position_role || 'ครูอัตราจ้าง',
            job_scope: contract.job_scope || '',
            report_no: contract.report_no || '',
            report_date: contract.report_date || contract.contract_date || toTodayYMD(),
            order_no: contract.order_no || '',
            order_date: contract.order_date || contract.contract_date || toTodayYMD(),
            inspector_type: contract.inspector_type === 'COMMITTEE' ? 'COMMITTEE' : 'SINGLE',
            inspectors: Array.isArray(contract.inspectors) ? contract.inspectors : [],
            officer_emp_code: contract.officer_emp_code || '',
            head_officer_emp_code: contract.head_officer_emp_code || '',
            activity_id: contract.activity_id || '',
            fund_type: contract.fund_type || 'เงินอุดหนุนรายหัว',
            expense_category: contract.expense_category || 'ค่าตอบแทน',
            pay_channel: contract.pay_channel === 'CASH' ? 'CASH' : 'BANK',
            bank_account_id: contract.bank_account_id || '',
            has_wht: Boolean(contract.has_wht),
            wht_form_type: (contract.wht_form_type || 'ภ.ง.ด.1') as TaxFormType,
            default_wht_amount: Number(contract.default_wht_amount || 0),
            security_deposit: Number(contract.security_deposit || 0),
            status: contract.status || 'ACTIVE'
        })

        const related = instList.filter(i => i.contract_id === contract.id)
        if (related.length > 0) {
            loadInstallmentIntoState(related[related.length - 1])
        } else {
            prepareNewInstallmentForContract(contract, instList, 1)
        }
    }

    const loadInstallmentIntoState = (inst: any) => {
        const meta = inst.installment_meta || {}
        setEditingInstId(inst.id)
        setInstStatus(inst.status === 'POSTED' ? 'POSTED' : 'DRAFT')
        setIssuedVoucherNo(inst.voucher_no || null)
        setIssuedPaymentDocNo(inst.payment_doc_no || null)
        setIssuedTaxDocNo(inst.tax_doc_no || null)
        if (meta.origin_subdepartment_id) setOriginSubdepartmentId(meta.origin_subdepartment_id)
        setInstNo(Number(inst.installment_no || 1))
        setPeriodMonth(Number(inst.period_month || 10))
        setPeriodYearBE(Number(inst.period_year_be || 2569))
        setPeriodLabel(inst.period_label || '')
        setWorkDaysNote(inst.work_days_note || '')
        setDeliveryDate(inst.delivery_date || toTodayYMD())
        setInspectionDate(inst.inspection_date || toTodayYMD())
        setInspectionNo(inst.inspection_no || '')
        setMemoNo(inst.memo_no || '')
        setMemoDate(inst.memo_date || toTodayYMD())
        setPayDate(inst.pay_date || toTodayYMD())
        setGrossAmount(Number(inst.gross_amount || 0))
        setDeductionAmount(Number(inst.deduction_amount || 0))
        setInstHasWht(Boolean(inst.has_wht))
        setInstWhtFormType((inst.wht_form_type || 'ภ.ง.ด.1') as TaxFormType)
        setInstWhtAmount(Number(inst.wht_amount || 0))
        setInstPayChannel(meta.pay_channel === 'CASH' ? 'CASH' : 'BANK')
        if (meta.bank_account_id) setInstBankAccountId(meta.bank_account_id)
        setPrintMonthlyDocs(prev => ({
            ...prev,
            paymentReceipt: meta.include_payment_receipt !== false
        }))
        if (meta.signatories) setSignatories(prev => ({ ...prev, ...meta.signatories }))
    }

    const handleResetNewContract = () => {
        const nextIdx = contracts.length + 1
        setSelectedContractId('')
        setContractForm({
            id: '',
            contract_no: `${String(nextIdx).padStart(2, '0')}/2570`,
            contract_date: toTodayYMD(),
            start_date: '2026-10-01',
            end_date: '2027-09-30',
            total_months: 12,
            monthly_rate: 15000,
            contractor_name: '',
            contractor_id_card: '',
            contractor_address: '',
            contractor_phone: '',
            position_role: ROLE_PRESETS[0].role,
            job_scope: ROLE_PRESETS[0].scope,
            report_no: '',
            report_date: toTodayYMD(),
            order_no: '',
            order_date: toTodayYMD(),
            inspector_type: 'SINGLE',
            inspectors: [],
            officer_emp_code: '',
            head_officer_emp_code: '',
            activity_id: '',
            fund_type: allFundTypes[0] || 'เงินอุดหนุนรายหัว',
            expense_category: 'ค่าตอบแทน',
            pay_channel: 'BANK',
            bank_account_id: bankAccounts[0]?.id || '',
            has_wht: true,
            wht_form_type: 'ภ.ง.ด.1',
            default_wht_amount: 150,
            security_deposit: 0,
            status: 'ACTIVE'
        })
        setActiveSection('CONTRACTS')
    }

    const handleAddInspector = (empCode: string) => {
        if (!empCode) return
        if (contractForm.inspectors.some(i => i.emp_code === empCode)) return
        const emp = employees.find(e => e.emp_code === empCode)
        if (!emp) return
        const fullName = `${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim()
        const position = emp.position_title || emp.academic_standing || 'ครู'
        const isFirst = contractForm.inspectors.length === 0
        const roleLabel =
            contractForm.inspector_type === 'SINGLE'
                ? 'ผู้ตรวจรับพัสดุ'
                : isFirst
                    ? 'ประธานกรรมการตรวจรับพัสดุ'
                    : 'กรรมการตรวจรับพัสดุ'

        setContractForm(prev => {
            const base = prev.inspector_type === 'SINGLE' ? [] : prev.inspectors
            return { ...prev, inspectors: [...base, { emp_code: empCode, fullName, position, roleLabel }] }
        })
    }

    const handleSaveContract = async () => {
        if (!school?.id) return
        setIsSavingContract(true)
        try {
            const res = await saveServiceContract({
                ...contractForm,
                id: contractForm.id || undefined,
                schoolId: school.id
            })
            if (res.success && 'contract' in res && res.contract) {
                const contractId = res.contract.id
                setSelectedContractId(contractId)
                setContractForm(prev => ({ ...prev, id: contractId }))
                await loadSetup(true)
                alert('บันทึกข้อมูลสัญญาจ้างเหมาบริการเรียบร้อยแล้ว')
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsSavingContract(false)
        }
    }

    const handleDeleteContract = async () => {
        if (!contractForm.id) return
        if (!confirm(`ยืนยันลบสัญญาเลขที่ ${contractForm.contract_no} (${contractForm.contractor_name})?`)) return
        const res = await deleteServiceContract(contractForm.id)
        if (res.success) {
            setSelectedContractId('')
            await loadSetup(true)
        } else {
            const errMsg = 'error' in res ? res.error : 'ไม่สามารถลบสัญญาได้'
            alert(errMsg)
        }
    }

    const refreshAutoDocNo = async (subId: string, targetDate: string) => {
        if (!school?.id || !subId) return
        const res = await getNextServiceContractDocNo(school.id, subId, targetDate)
        if (res.success && 'data' in res && res.data?.full_doc_no) {
            setMemoNo(res.data.full_doc_no)
        }
    }

    const buildInstallmentPayload = () => ({
        id: editingInstId || undefined,
        contract_id: selectedContractId,
        schoolId: school.id,
        origin_subdepartment_id: originSubdepartmentId || undefined,
        installment_no: instNo,
        period_month: periodMonth,
        period_year_be: periodYearBE,
        period_label: periodLabel,
        work_days_note: workDaysNote,
        delivery_date: deliveryDate,
        inspection_date: inspectionDate,
        inspection_no: inspectionNo,
        memo_no: memoNo,
        memo_date: memoDate,
        pay_date: payDate,
        gross_amount: grossAmount,
        deduction_amount: deductionAmount,
        has_wht: instHasWht,
        wht_form_type: instWhtFormType,
        wht_amount: instWhtAmount,
        pay_channel: instPayChannel,
        bank_account_id: instPayChannel === 'BANK' ? instBankAccountId : undefined,
        include_payment_receipt: printMonthlyDocs.paymentReceipt,
        signatories
    })

    const handleSaveInstallment = async () => {
        if (!school?.id || !selectedContractId) return
        setIsSavingInst(true)
        try {
            const res = await saveServiceInstallment(buildInstallmentPayload())
            if (res.success && 'installment' in res && res.installment) {
                const installment = res.installment
                setEditingInstId(installment.id)
                setInstStatus(installment.status === 'POSTED' ? 'POSTED' : 'DRAFT')
                if (installment.memo_no) setMemoNo(installment.memo_no)
                if (installment.inspection_no) setInspectionNo(installment.inspection_no)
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
                    installment.status === 'POSTED'
                        ? 'อัปเดตงวดเบิกจ่ายและซิงก์บัญชี + รายงานประจำวันเรียบร้อยแล้ว'
                        : `บันทึกร่างงวดที่ ${instNo} (${periodLabel}) เรียบร้อยแล้ว`
                )
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsSavingInst(false)
        }
    }

    const handlePostInstallment = async () => {
        if (!school?.id || !selectedContractId) return
        const docTypePreview = printMonthlyDocs.paymentReceipt ? 'บค' : 'บจ'
        const chLabel = instPayChannel === 'CASH' ? 'จ่ายด้วยเงินสด' : 'โอนจ่ายผ่านบัญชีธนาคาร'
        const taxNote = instHasWht && effectiveWht > 0
            ? `\n• หักภาษี ณ ที่จ่าย (${instWhtFormType}): ${fmtAmt(effectiveWht)} บาท (เข้าทะเบียนภาษีอัตโนมัติ)\n• คงเหลือจ่ายจริง: ${fmtAmt(netPayAmount)} บาท`
            : ''

        if (!confirm(`ยืนยันอนุมัติจ่ายค่าจ้างงวดที่ ${instNo} (${periodLabel}) จำนวน ${fmtAmt(netBeforeTax)} บาท (${chLabel})\n• ออกเลขฎีกา + ใบสำคัญ (${docTypePreview}) และลงบัญชีอัตโนมัติ${taxNote}`)) {
            return
        }

        setIsPostingInst(true)
        try {
            const saveRes = await saveServiceInstallment(buildInstallmentPayload())
            if (!saveRes.success || !('installment' in saveRes) || !saveRes.installment) {
                const errMsg = 'error' in saveRes ? saveRes.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
                return
            }

            const installment = saveRes.installment
            const targetId = installment.id
            setEditingInstId(targetId)
            if (installment.memo_no) setMemoNo(installment.memo_no)
            if (installment.inspection_no) setInspectionNo(installment.inspection_no)

            const postRes = await postServiceInstallmentToLedger(targetId)
            if (postRes.success) {
                const voucherNo = 'voucherNo' in postRes && typeof postRes.voucherNo === 'string' ? postRes.voucherNo : null
                const paymentDocNo = 'paymentDocNo' in postRes && typeof postRes.paymentDocNo === 'string' ? postRes.paymentDocNo : null
                const taxDocNo = 'taxDocNo' in postRes && typeof postRes.taxDocNo === 'string' ? postRes.taxDocNo : null

                setInstStatus('POSTED')
                setIssuedVoucherNo(voucherNo)
                setIssuedPaymentDocNo(paymentDocNo)
                setIssuedTaxDocNo(taxDocNo)
                await loadSetup(true)
                alert(
                    `อนุมัติจ่ายงวดที่ ${instNo} สำเร็จ!\n` +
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
            setIsPostingInst(false)
        }
    }

    const handleDeleteInstallment = async (inst: any) => {
        const msg =
            inst.status === 'POSTED'
                ? `งวดที่ ${inst.installment_no} (${inst.period_label}) ลงบัญชีจ่ายไปแล้ว การลบจะคืนเลขฎีกา/ใบสำคัญ ลบรายการบัญชีและคำนวณรายงานประจำวันใหม่ ยืนยันลบหรือไม่?`
                : `ยืนยันลบข้อมูลงวดที่ ${inst.installment_no} (${inst.period_label})?`
        if (!confirm(msg)) return

        const res = await deleteServiceInstallment(inst.id)
        if (res.success) {
            await loadSetup(true)
            if (activeContract) prepareNewInstallmentForContract(activeContract, allInstallments.filter(i => i.id !== inst.id))
        } else {
            const errMsg = 'error' in res ? res.error : 'ไม่สามารถลบงวดได้'
            alert(errMsg)
        }
    }

    const netBeforeTax = Math.max(0, Number((Number(grossAmount || 0) - Number(deductionAmount || 0)).toFixed(2)))
    const effectiveWht = instHasWht ? Math.min(netBeforeTax, Math.max(0, Number(instWhtAmount || 0))) : 0
    const netPayAmount = Number((netBeforeTax - effectiveWht).toFixed(2))

    const getEmpObj = (empCode?: string | null) => {
        const emp = employees.find(e => e.emp_code === empCode)
        if (!emp) return { fullName: '........................................', position: 'ครู' }
        return {
            fullName: `${emp.prefix || ''}${emp.first_name || ''} ${emp.last_name || ''}`.trim(),
            position: emp.position_title || emp.academic_standing || 'ครู'
        }
    }

    const officer = getEmpObj(contractForm.officer_emp_code)
    const headOfficer = getEmpObj(contractForm.head_officer_emp_code)

    const selectedBank = bankAccounts.find(b => b.id === instBankAccountId) || null
    const getBankDisplay = (bank: any) => {
        if (!bank) return { name: '-', no: '-', bankTitle: 'ธนาคารกรุงไทย' }
        const secret = localBankMap[bank.account_code]
        const name = showRealBankInfo && secret?.real_account_name ? secret.real_account_name : bank.alias_name
        const no = showRealBankInfo && secret?.real_account_no ? secret.real_account_no : `[${bank.account_code}]`
        const bName = String(bank.bank_name || 'กรุงไทย').trim()
        const bankTitle = bName.startsWith('ธนาคาร') ? bName : `ธนาคาร${bName}`
        return { name, no, bankTitle }
    }

    const payChannelLabel = useMemo(() => {
        if (instPayChannel === 'CASH') return 'เงินสด'
        if (selectedBank) {
            const b = getBankDisplay(selectedBank)
            return `โอนจ่ายจากบัญชี ${b.name} (${b.bankTitle} เลขที่ ${b.no})`
        }
        return 'โอนจ่ายผ่านบัญชีธนาคาร'
    }, [instPayChannel, selectedBank, showRealBankInfo, localBankMap])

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
        lineHeight: 1.22
    }

    const jobScopeLines = String(contractForm.job_scope || '')
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean)

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบจ้างเหมาบริการรายปี...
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
                            <Briefcase className="w-5 h-5" /> ระบบจ้างเหมาบริการรายปี (ครูอัตราจ้าง / ลูกจ้าง / พนักงานบริการ)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ทำสัญญาจ้างครั้งเดียว → ส่งมอบงาน + ตรวจรับพัสดุรายเดือน → ขออนุมัติจ่ายรายเดือน + ออกเลขฎีกา/ใบสำคัญ + ลงบัญชีและหักภาษีอัตโนมัติ
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                            type="button"
                            onClick={handleResetNewContract}
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <Plus className="w-4 h-4" /> เพิ่มสัญญาจ้างใหม่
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
                            onClick={() => window.print()}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow"
                        >
                            <Printer className="w-4 h-4" />
                            {activeSection === 'CONTRACTS' ? 'พิมพ์สัญญา & คำสั่งแต่งตั้ง' : 'พิมพ์ชุดเอกสารรายเดือน (A4)'}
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

                {/* แถบเลือกผู้รับจ้าง/สัญญา + สลับโหมด สัญญา vs เบิกจ่ายรายเดือน */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-teal-300 font-bold">สัญญาจ้างที่เลือก:</span>
                        <select
                            value={selectedContractId}
                            onChange={e => {
                                const found = contracts.find(c => c.id === e.target.value)
                                if (found) selectContractIntoState(found, allInstallments)
                            }}
                            className="bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-1.5 text-white font-bold min-w-[260px]"
                        >
                            {contracts.length === 0 && <option value="">-- ยังไม่มีสัญญาจ้าง (กรุณาเพิ่มสัญญาใหม่) --</option>}
                            {contracts.map(c => (
                                <option key={c.id} value={c.id}>
                                    [{c.contract_no}] {c.contractor_name} — {c.position_role} ({fmtAmt(c.monthly_rate)} บ./ด.)
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setActiveSection('CONTRACTS')}
                            className={`px-3.5 py-2 rounded-lg font-bold border flex items-center gap-1.5 ${activeSection === 'CONTRACTS' ? 'bg-amber-600 border-amber-300 text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'
                                }`}
                        >
                            <FileSignature className="w-4 h-4" /> 1. ข้อมูลสัญญา &amp; คำสั่งผู้ตรวจรับ (ทำครั้งเดียว)
                        </button>
                        <button
                            type="button"
                            disabled={!selectedContractId}
                            onClick={() => setActiveSection('MONTHLY')}
                            className={`px-3.5 py-2 rounded-lg font-bold border flex items-center gap-1.5 disabled:opacity-40 ${activeSection === 'MONTHLY' ? 'bg-[#008080] border-[#98FB98] text-white' : 'bg-[#0B1528] border-gray-600 text-gray-300'
                                }`}
                        >
                            <CalendarRange className="w-4 h-4" /> 2. ส่งมอบงาน + ตรวจรับ + เบิกจ่ายรายเดือน
                        </button>
                    </div>
                </div>

                {/* ========================================================= */}
                {/* === โหมด A: จัดการสัญญาจ้างเหมาบริการรายปี + ผู้ตรวจรับ === */}
                {/* ========================================================= */}
                {activeSection === 'CONTRACTS' && (
                    <div className="space-y-4 text-xs">
                        {/* เลือกเอกสารสัญญาที่จะพิมพ์ */}
                        <div className="bg-[#002B49] border border-amber-500/40 rounded-xl px-4 py-2.5 flex flex-wrap items-center gap-2">
                            <span className="text-amber-300 font-bold">เลือกเอกสารชุดสัญญาที่จะพิมพ์:</span>
                            <button
                                type="button"
                                onClick={() => setPrintContractDocs(p => ({ ...p, contract: !p.contract }))}
                                className={`px-3 py-1 rounded border font-bold flex items-center gap-1 ${printContractDocs.contract ? 'bg-amber-700 border-amber-300' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                            >
                                {printContractDocs.contract ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                1. สัญญาจ้างเหมาบริการ
                            </button>
                            <button
                                type="button"
                                onClick={() => setPrintContractDocs(p => ({ ...p, inspectorOrder: !p.inspectorOrder }))}
                                className={`px-3 py-1 rounded border font-bold flex items-center gap-1 ${printContractDocs.inspectorOrder ? 'bg-teal-700 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-400'}`}
                            >
                                {printContractDocs.inspectorOrder ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                2. คำสั่งแต่งตั้งผู้ตรวจรับพัสดุ
                            </button>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            <div className="lg:col-span-8 bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                                <div className="font-bold text-sm text-[#98FB98]">ข้อมูลสัญญาจ้างเหมาบริการและผู้รับจ้าง</div>
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                    <div>
                                        <label className="text-amber-300 font-bold block mb-1">เลขที่สัญญาจ้าง *</label>
                                        <input type="text" value={contractForm.contract_no} onChange={e => setContractForm(p => ({ ...p, contract_no: e.target.value }))} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">วันทำสัญญา</label>
                                        <input type="date" value={contractForm.contract_date} onChange={e => setContractForm(p => ({ ...p, contract_date: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div>
                                        <label className="text-teal-300 block mb-1">วันเริ่มจ้าง</label>
                                        <input type="date" value={contractForm.start_date} onChange={e => setContractForm(p => ({ ...p, start_date: e.target.value }))} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div>
                                        <label className="text-teal-300 block mb-1">วันสิ้นสุดจ้าง</label>
                                        <input type="date" value={contractForm.end_date} onChange={e => setContractForm(p => ({ ...p, end_date: e.target.value }))} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-white" />
                                    </div>

                                    <div className="md:col-span-2">
                                        <label className="text-amber-300 font-bold block mb-1">ชื่อ-สกุล ผู้รับจ้าง *</label>
                                        <input type="text" value={contractForm.contractor_name} onChange={e => setContractForm(p => ({ ...p, contractor_name: e.target.value }))} placeholder="เช่น นาย/นางสาว..." className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">เลขบัตรประชาชน (13 หลัก)</label>
                                        <input type="text" value={contractForm.contractor_id_card} onChange={e => setContractForm(p => ({ ...p, contractor_id_card: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono" />
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">เบอร์โทรผู้รับจ้าง</label>
                                        <input type="text" value={contractForm.contractor_phone} onChange={e => setContractForm(p => ({ ...p, contractor_phone: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    </div>

                                    <div className="md:col-span-4">
                                        <label className="text-gray-300 block mb-1">ที่อยู่ผู้รับจ้าง (ตามบัตรประชาชน)</label>
                                        <input type="text" value={contractForm.contractor_address} onChange={e => setContractForm(p => ({ ...p, contractor_address: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>

                                    <div className="md:col-span-2">
                                        <label className="text-teal-300 block mb-1">ตำแหน่ง / ลักษณะงานที่จ้าง</label>
                                        <input type="text" value={contractForm.position_role} onChange={e => setContractForm(p => ({ ...p, position_role: e.target.value }))} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2.5 py-1.5 text-white font-bold" />
                                        <div className="flex flex-wrap gap-1 mt-1.5">
                                            {ROLE_PRESETS.map(rp => (
                                                <button
                                                    key={rp.role}
                                                    type="button"
                                                    onClick={() => setContractForm(p => ({ ...p, position_role: rp.role, job_scope: rp.scope }))}
                                                    className="px-2 py-0.5 bg-[#0B1528] hover:bg-teal-900 border border-gray-600 rounded text-[10px] text-teal-200"
                                                >
                                                    {rp.role}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">จำนวนงวด (เดือน)</label>
                                        <input type="number" min={1} max={24} value={contractForm.total_months} onChange={e => setContractForm(p => ({ ...p, total_months: Number(e.target.value) || 1 }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-center text-white font-bold" />
                                    </div>
                                    <div>
                                        <label className="text-[#98FB98] font-bold block mb-1">ค่าจ้างต่อเดือน (บาท) *</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={contractForm.monthly_rate}
                                            onChange={e => {
                                                const rate = Number(e.target.value) || 0
                                                setContractForm(p => ({
                                                    ...p,
                                                    monthly_rate: rate,
                                                    default_wht_amount: p.has_wht ? Number((rate * 0.01).toFixed(2)) : 0
                                                }))
                                            }}
                                            className="w-full bg-[#0B1528] border border-[#98FB98]/60 rounded px-2 py-1.5 text-right font-mono text-[#98FB98] font-bold"
                                        />
                                    </div>

                                    <div className="md:col-span-4">
                                        <label className="text-gray-300 block mb-1">ขอบเขตหน้าที่ / งานที่ต้องส่งมอบแต่ละเดือน (ขึ้นบรรทัดใหม่เพื่อแยกข้อ)</label>
                                        <textarea rows={3} value={contractForm.job_scope} onChange={e => setContractForm(p => ({ ...p, job_scope: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>

                                    {/* เชื่อมแหล่งเงินและบัญชี */}
                                    <div className="md:col-span-2">
                                        <label className="text-gray-300 block mb-1">กิจกรรมอ้างอิง (แผนปฏิบัติการ)</label>
                                        <select
                                            value={contractForm.activity_id}
                                            onChange={e => {
                                                const act = activities.find(a => a.id === e.target.value)
                                                setContractForm(p => ({
                                                    ...p,
                                                    activity_id: e.target.value,
                                                    fund_type: act?.fund_type || p.fund_type
                                                }))
                                            }}
                                            className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                                        >
                                            <option value="">-- ไม่ระบุกิจกรรมเฉพาะ --</option>
                                            {activities.map(a => <option key={a.id} value={a.id}>[{a.activity_code}] {a.activity_name}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-teal-300 block mb-1">เบิกจากประเภทเงิน</label>
                                        <select value={contractForm.fund_type} onChange={e => setContractForm(p => ({ ...p, fund_type: e.target.value }))} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-teal-200 font-bold">
                                            {allFundTypes.map(ft => <option key={ft} value={ft}>{ft}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">หมวดรายจ่าย</label>
                                        <select value={contractForm.expense_category} onChange={e => setContractForm(p => ({ ...p, expense_category: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                            <option value="ค่าตอบแทน">ค่าตอบแทน</option>
                                            <option value="ค่าใช้สอย">ค่าใช้สอย</option>
                                            <option value="รายจ่ายอื่น">รายจ่ายอื่น</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="text-gray-300 block mb-1">วิธีจ่ายเริ่มต้น</label>
                                        <select value={contractForm.pay_channel} onChange={e => setContractForm(p => ({ ...p, pay_channel: e.target.value as 'CASH' | 'BANK' }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                            <option value="BANK">โอนจ่ายจากบัญชีธนาคาร</option>
                                            <option value="CASH">จ่ายด้วยเงินสด</option>
                                        </select>
                                    </div>
                                    {contractForm.pay_channel === 'BANK' && (
                                        <div>
                                            <label className="text-gray-300 block mb-1">บัญชีธนาคาร</label>
                                            <select value={contractForm.bank_account_id} onChange={e => setContractForm(p => ({ ...p, bank_account_id: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                                {bankAccounts.map(b => <option key={b.id} value={b.id}>{b.alias_name} ({b.account_code})</option>)}
                                            </select>
                                        </div>
                                    )}
                                    <div className="md:col-span-2 flex items-end gap-2">
                                        <label className="flex items-center gap-2 bg-[#0B1528] border border-amber-500/40 rounded px-2.5 py-1.5 cursor-pointer">
                                            <input type="checkbox" checked={contractForm.has_wht} onChange={e => setContractForm(p => ({ ...p, has_wht: e.target.checked }))} className="accent-amber-400" />
                                            <span className="text-amber-300 font-bold">หักภาษีฯ</span>
                                        </label>
                                        {contractForm.has_wht && (
                                            <>
                                                <select value={contractForm.wht_form_type} onChange={e => setContractForm(p => ({ ...p, wht_form_type: e.target.value as TaxFormType }))} className="bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                                    <option value="ภ.ง.ด.1">ภ.ง.ด.1</option>
                                                    <option value="ภ.ง.ด.3">ภ.ง.ด.3</option>
                                                    <option value="ภ.ง.ด.53">ภ.ง.ด.53</option>
                                                </select>
                                                <input type="number" step="0.01" value={contractForm.default_wht_amount} onChange={e => setContractForm(p => ({ ...p, default_wht_amount: Number(e.target.value) || 0 }))} className="w-24 bg-[#0B1528] border border-amber-400 rounded px-2 py-1.5 text-right font-mono text-amber-200 font-bold" />
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* ฝั่งขวา: เชื่อมงานพัสดุ (คำสั่งแต่งตั้งผู้ตรวจรับพัสดุ) */}
                            <div className="lg:col-span-4 bg-[#002B49] border border-amber-500/50 rounded-xl p-4 space-y-3">
                                <div className="font-bold text-sm text-amber-300">เชื่อมงานพัสดุ &amp; คำสั่งแต่งตั้งผู้ตรวจรับ</div>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div>
                                        <label className="text-gray-300 block mb-1">ที่คำสั่งแต่งตั้งผู้ตรวจรับ</label>
                                        <input type="text" value={contractForm.order_no} onChange={e => setContractForm(p => ({ ...p, order_no: e.target.value }))} placeholder="เช่น 105/2569" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">ลงวันที่คำสั่ง</label>
                                        <input type="date" value={contractForm.order_date} onChange={e => setContractForm(p => ({ ...p, order_date: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">เจ้าหน้าที่พัสดุ</label>
                                        <select value={contractForm.officer_emp_code} onChange={e => setContractForm(p => ({ ...p, officer_emp_code: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                            <option value="">-- เลือกเจ้าหน้าที่ --</option>
                                            {employees.map(e => <option key={e.emp_code} value={e.emp_code}>{e.prefix}{e.first_name} {e.last_name}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-gray-300 block mb-1">หัวหน้าเจ้าหน้าที่</label>
                                        <select value={contractForm.head_officer_emp_code} onChange={e => setContractForm(p => ({ ...p, head_officer_emp_code: e.target.value }))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                            <option value="">-- เลือกหัวหน้าเจ้าหน้าที่ --</option>
                                            {employees.map(e => <option key={e.emp_code} value={e.emp_code}>{e.prefix}{e.first_name} {e.last_name}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="pt-2 border-t border-gray-700 space-y-2">
                                    <div className="flex justify-between items-center">
                                        <span className="text-teal-300 font-bold">รูปแบบผู้ตรวจรับ (ข้อ 175)</span>
                                        <select
                                            value={contractForm.inspector_type}
                                            onChange={e => setContractForm(p => ({ ...p, inspector_type: e.target.value as 'SINGLE' | 'COMMITTEE', inspectors: [] }))}
                                            className="bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-white"
                                        >
                                            <option value="SINGLE">ผู้ตรวจรับพัสดุ (1 คน)</option>
                                            <option value="COMMITTEE">คณะกรรมการตรวจรับ (3 คน)</option>
                                        </select>
                                    </div>
                                    <select onChange={e => { handleAddInspector(e.target.value); e.target.value = '' }} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-teal-200">
                                        <option value="">+ เพิ่มรายชื่อผู้ตรวจรับ / กรรมการ</option>
                                        {employees.map(e => <option key={e.emp_code} value={e.emp_code}>{e.prefix}{e.first_name} {e.last_name} ({e.position_title || 'ครู'})</option>)}
                                    </select>
                                    <div className="space-y-1">
                                        {contractForm.inspectors.map((ins, idx) => (
                                            <div key={ins.emp_code} className="flex items-center justify-between bg-[#0B1528] px-2.5 py-1.5 rounded border border-gray-700">
                                                <div>
                                                    <div className="font-bold text-white">{idx + 1}. {ins.fullName}</div>
                                                    <div className="text-[10px] text-amber-300">{ins.roleLabel}</div>
                                                </div>
                                                <button type="button" onClick={() => setContractForm(p => ({ ...p, inspectors: p.inspectors.filter(x => x.emp_code !== ins.emp_code) }))} className="text-red-400 hover:text-red-300">
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="pt-3 border-t border-gray-700 flex justify-between items-center">
                                    <div>
                                        <div className="text-[11px] text-gray-400">มูลค่าสัญญาทั้งปี</div>
                                        <div className="text-lg font-mono font-bold text-[#98FB98]">
                                            {fmtAmt(Number(contractForm.total_months || 0) * Number(contractForm.monthly_rate || 0))} ฿
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        {contractForm.id && (
                                            <button type="button" onClick={handleDeleteContract} className="px-3 py-2 bg-red-900/70 hover:bg-red-800 rounded-lg font-bold text-red-200">
                                                ลบสัญญา
                                            </button>
                                        )}
                                        <button type="button" disabled={isSavingContract} onClick={handleSaveContract} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50">
                                            <Save className="w-4 h-4" /> บันทึกสัญญาจ้าง
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* ========================================================= */}
                {/* === โหมด B: เบิกจ่ายรายเดือน (ส่งมอบงาน + ตรวจรับ + จ่ายเงิน) === */}
                {/* ========================================================= */}
                {activeSection === 'MONTHLY' && activeContract && (
                    <div className="space-y-4 text-xs">
                        {/* แถบเลือกเอกสารรายเดือนที่จะพิมพ์ + วันที่ลงนาม */}
                        <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[#98FB98] font-bold">เลือกเอกสารรายเดือนที่จะพิมพ์:</span>
                                {[
                                    { key: 'deliveryNote', label: '1. ใบส่งมอบงานจ้าง' },
                                    { key: 'inspection', label: '2. ใบตรวจรับพัสดุ (2 หน้า)' },
                                    { key: 'memo', label: '3. บันทึกขออนุมัติจ่าย' },
                                    { key: 'paymentReceipt', label: '4. ใบสำคัญรับเงิน (บค)' },
                                    { key: 'receiptAttach', label: '5. แบบติดใบสำคัญ (ฎีกา+ใบสำคัญ)' }
                                ].map(d => (
                                    <button
                                        key={d.key}
                                        type="button"
                                        onClick={() => setPrintMonthlyDocs(p => ({ ...p, [d.key]: !p[d.key as keyof typeof p] }))}
                                        className={`px-2.5 py-1 rounded border font-bold flex items-center gap-1 ${printMonthlyDocs[d.key as keyof typeof printMonthlyDocs]
                                                ? 'bg-[#008080] border-[#98FB98] text-white'
                                                : 'bg-[#0B1528] border-gray-600 text-gray-400'
                                            }`}
                                    >
                                        {printMonthlyDocs[d.key as keyof typeof printMonthlyDocs] ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                                        {d.label}
                                    </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700/70">
                                <span className="text-teal-300 font-bold">วันที่ลงนาม:</span>
                                <button type="button" onClick={() => applyDateMode('SEMI_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                    กึ่งอัตโนมัติ
                                </button>
                                <button type="button" onClick={() => applyDateMode('FULL_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'FULL_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                    วันที่เต็ม
                                </button>
                                <button type="button" onClick={() => applyDateMode('BLANK')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'BLANK' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                    จุดประ
                                </button>
                                <span className="text-amber-300 text-[11px] ml-auto">* คลิกที่วันที่บนหน้า A4 เพื่อแก้ไขอิสระ</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                            {/* ฝั่งซ้าย (8 คอลัมน์): ฟอร์มงวดรายเดือน + สายผู้ลงนาม */}
                            <div className="lg:col-span-8 space-y-4">
                                <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                                    <div className="flex flex-wrap justify-between items-center gap-2">
                                        <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                            <ClipboardCheck className="w-4 h-4" />
                                            รายละเอียดงวดที่ {instNo}/{activeContract.total_months} ({periodLabel}) — {activeContract.contractor_name}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => prepareNewInstallmentForContract(activeContract, allInstallments)}
                                            className="px-3 py-1 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold text-white flex items-center gap-1"
                                        >
                                            <Plus className="w-3.5 h-3.5" /> เตรียมงวดถัดไปอัตโนมัติ
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                        <div>
                                            <label className="text-amber-300 font-bold block mb-1">งานย่อยต้นเรื่อง</label>
                                            <select
                                                value={originSubdepartmentId}
                                                onChange={e => {
                                                    setOriginSubdepartmentId(e.target.value)
                                                    if (e.target.value && !editingInstId) refreshAutoDocNo(e.target.value, memoDate)
                                                }}
                                                className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2 py-1.5 text-amber-200 font-bold"
                                            >
                                                <option value="">-- เลือกงานย่อย --</option>
                                                {departments.map(d => (
                                                    <option key={d.subdepartment_id} value={String(d.subdepartment_id)}>
                                                        {d.subdepartment_name} ({d.doc_prefix || d.department_id})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-teal-300 font-bold block mb-1">ที่บันทึกขอจ่าย</label>
                                            <div className="flex gap-1">
                                                <input type="text" value={memoNo} onChange={e => setMemoNo(e.target.value)} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-white font-bold" />
                                                {originSubdepartmentId && (
                                                    <button type="button" onClick={() => refreshAutoDocNo(originSubdepartmentId, memoDate)} className="px-2 bg-[#0B1528] hover:bg-teal-800 border border-teal-500/50 rounded text-teal-300">
                                                        <RefreshCw className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">งวดที่</label>
                                            <input
                                                type="number"
                                                min={1}
                                                value={instNo}
                                                onChange={e => {
                                                    const n = Number(e.target.value) || 1
                                                    setInstNo(n)
                                                    if (!editingInstId) {
                                                        const p = computeInstallmentPeriod(activeContract.start_date, n)
                                                        setPeriodMonth(p.periodMonth)
                                                        setPeriodYearBE(p.periodYearBE)
                                                        setPeriodLabel(p.periodLabel)
                                                        setWorkDaysNote(p.workDaysNote)
                                                    }
                                                }}
                                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-center text-white font-bold"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">ประจำเดือน</label>
                                            <input type="text" value={periodLabel} onChange={e => setPeriodLabel(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white font-bold" />
                                        </div>

                                        <div>
                                            <label className="text-gray-300 block mb-1">วันที่ส่งมอบงาน</label>
                                            <input type="date" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">วันที่ตรวจรับพัสดุ</label>
                                            <input type="date" value={inspectionDate} onChange={e => setInspectionDate(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">วันที่บันทึกขออนุมัติ</label>
                                            <input type="date" value={memoDate} onChange={e => setMemoDate(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                                        </div>
                                        <div>
                                            <label className="text-emerald-300 font-bold block mb-1">วันที่จ่ายเงิน (ลงบัญชี)</label>
                                            <input type="date" value={payDate} onChange={e => setPayDate(e.target.value)} className="w-full bg-[#0B1528] border border-emerald-500/60 rounded px-2 py-1.5 text-emerald-200 font-bold" />
                                        </div>

                                        <div className="md:col-span-2">
                                            <label className="text-gray-300 block mb-1">รายละเอียดการปฏิบัติงานตามงวด</label>
                                            <input type="text" value={workDaysNote} onChange={e => setWorkDaysNote(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">เลขที่ใบตรวจรับ</label>
                                            <input type="text" value={inspectionNo} onChange={e => setInspectionNo(e.target.value)} placeholder="ออกอัตโนมัติเมื่อบันทึก" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono" />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-1">วิธีจ่ายเงินงวดนี้</label>
                                            <div className="grid grid-cols-2 gap-1.5">
                                                <button type="button" onClick={() => setInstPayChannel('CASH')} className={`px-2 py-1.5 rounded border font-bold flex items-center justify-center gap-1 ${instPayChannel === 'CASH' ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                                    <Banknote className="w-3.5 h-3.5" /> เงินสด
                                                </button>
                                                <button type="button" onClick={() => setInstPayChannel('BANK')} className={`px-2 py-1.5 rounded border font-bold flex items-center justify-center gap-1 ${instPayChannel === 'BANK' ? 'bg-teal-600 border-[#98FB98]' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                                    <Landmark className="w-3.5 h-3.5" /> โอน
                                                </button>
                                            </div>
                                        </div>

                                        <div>
                                            <label className="text-teal-300 block mb-1">ค่าจ้างเต็มตามงวด (฿)</label>
                                            <input type="number" step="0.01" value={grossAmount} onChange={e => setGrossAmount(Number(e.target.value) || 0)} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-right font-mono text-white font-bold" />
                                        </div>
                                        <div>
                                            <label className="text-red-300 block mb-1">หักขาดงาน/ค่าปรับ (฿)</label>
                                            <input type="number" step="0.01" min={0} value={deductionAmount} onChange={e => setDeductionAmount(Math.max(0, Number(e.target.value) || 0))} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-right font-mono text-red-300" />
                                        </div>
                                        <div className="md:col-span-2 flex items-end gap-2">
                                            <label className="flex items-center gap-1.5 bg-[#0B1528] border border-amber-500/40 rounded px-2.5 py-1.5 cursor-pointer">
                                                <input type="checkbox" checked={instHasWht} onChange={e => setInstHasWht(e.target.checked)} className="accent-amber-400" />
                                                <span className="text-amber-300 font-bold">หักภาษีฯ</span>
                                            </label>
                                            {instHasWht && (
                                                <>
                                                    <select value={instWhtFormType} onChange={e => setInstWhtFormType(e.target.value as TaxFormType)} className="bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                                        <option value="ภ.ง.ด.1">ภ.ง.ด.1</option>
                                                        <option value="ภ.ง.ด.3">ภ.ง.ด.3</option>
                                                    </select>
                                                    <input type="number" step="0.01" value={instWhtAmount} onChange={e => setInstWhtAmount(Math.max(0, Number(e.target.value) || 0))} className="w-24 bg-[#0B1528] border border-amber-400 rounded px-2 py-1.5 text-right font-mono text-amber-200 font-bold" />
                                                </>
                                            )}
                                            <div className="ml-auto text-right">
                                                <div className="text-[10px] text-gray-400">จ่ายจริงสุทธิ</div>
                                                <div className="font-mono font-bold text-[#98FB98] text-sm">{fmtAmt(netPayAmount)} ฿</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* สายผู้ลงนาม */}
                                <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                                    <div className="flex flex-wrap justify-between items-center gap-2">
                                        <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                            <Users className="w-4 h-4" /> ผู้เสนอความเห็นและผู้อนุมัติ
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

                                    <datalist id="contract-emp-list">
                                        {candidates.map(c => (
                                            <option key={c.id} value={c.fullName}>{c.position ? `${c.fullName} (${c.position})` : c.fullName}</option>
                                        ))}
                                    </datalist>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                        <div>
                                            <label className="text-gray-300 block mb-0.5">เจ้าหน้าที่การเงิน</label>
                                            <input type="text" list="contract-emp-list" value={signatories.finance_officer_name} onChange={e => updateSignatories({ finance_officer_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                        </div>
                                        <div>
                                            <label className="text-gray-300 block mb-0.5">ตำแหน่งเจ้าหน้าที่การเงิน</label>
                                            <input type="text" value={signatories.finance_officer_position} onChange={e => updateSignatories({ finance_officer_position: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                        </div>
                                        {signatories.show_budget_head && (
                                            <div>
                                                <label className="text-gray-300 block mb-0.5">หัวหน้ากลุ่มบริหารงบประมาณ</label>
                                                <input type="text" list="contract-emp-list" value={signatories.budget_head_name} onChange={e => updateSignatories({ budget_head_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                            </div>
                                        )}
                                        {signatories.show_deputy && (
                                            <div>
                                                <label className="text-gray-300 block mb-0.5">รองผู้อำนวยการกลุ่มบริหารงบประมาณ</label>
                                                <input type="text" list="contract-emp-list" value={signatories.deputy_name} onChange={e => updateSignatories({ deputy_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                            </div>
                                        )}
                                        <div>
                                            <label className="text-amber-300 font-bold block mb-0.5">รูปแบบผู้อนุมัติ</label>
                                            <select value={signatories.approver_mode} onChange={e => updateSignatories({ approver_mode: e.target.value as 'DIRECTOR' | 'ACTING' })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-amber-200 font-bold">
                                                <option value="DIRECTOR">ผู้อำนวยการโรงเรียน</option>
                                                <option value="ACTING">รองผู้อำนวยการ รักษาราชการแทน</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-amber-300 font-bold block mb-0.5">ชื่อ-สกุล ผู้อนุมัติ</label>
                                            <input type="text" list="contract-emp-list" value={signatories.approver_name} onChange={e => updateSignatories({ approver_name: e.target.value })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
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
                                                สถานะงวด:{' '}
                                                <span className={`px-2 py-0.5 rounded font-bold ${instStatus === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>
                                                    {instStatus === 'POSTED' ? 'จ่ายเงินและลงบัญชีแล้ว' : 'ฉบับร่าง / รอตรวจรับอนุมัติ'}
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
                                            <button type="button" disabled={isSavingInst} onClick={handleSaveInstallment} className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50">
                                                <Save className="w-4 h-4" /> {instStatus === 'POSTED' ? 'บันทึกแก้ไข + ซิงก์บัญชี' : 'บันทึกร่างงวดนี้'}
                                            </button>
                                            <button type="button" disabled={isPostingInst} onClick={handlePostInstallment} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50">
                                                <Send className="w-4 h-4" /> ยืนยันอนุมัติ + ออกเลขฎีกา/ใบสำคัญ + ลงบัญชี
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ฝั่งขวา (4 คอลัมน์): ตารางติดตามงวดทั้งหมดของสัญญานี้ */}
                            <div className="lg:col-span-4 bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-3">
                                <div className="flex justify-between items-center">
                                    <div className="font-bold text-sm text-teal-300">งวดเบิกจ่าย ({contractInstallments.length}/{activeContract.total_months} งวด)</div>
                                    <button type="button" onClick={() => setActiveSection('CONTRACTS')} className="text-[11px] text-amber-300 hover:underline flex items-center gap-1">
                                        <Edit3 className="w-3 h-3" /> แก้ไขสัญญา
                                    </button>
                                </div>

                                <div className="bg-[#0B1528] rounded-lg p-3 border border-gray-700 space-y-1">
                                    <div className="text-gray-400">ยอดจ่ายแล้วตามสัญญา</div>
                                    <div className="text-lg font-mono font-bold text-[#98FB98]">
                                        {fmtAmt(contractInstallments.filter(i => i.status === 'POSTED').reduce((s, i) => s + Number(i.net_before_tax || 0), 0))}
                                        <span className="text-xs text-gray-400"> / {fmtAmt(activeContract.total_contract_value)} ฿</span>
                                    </div>
                                </div>

                                {contractInstallments.length === 0 ? (
                                    <div className="text-center text-gray-400 py-8">
                                        ยังไม่มีการบันทึกงวดเบิกจ่าย — กรอกงวดที่ 1 ทางซ้ายแล้วกดบันทึกได้เลย
                                    </div>
                                ) : (
                                    <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                                        {contractInstallments.map(inst => (
                                            <div key={inst.id} className={`p-3 rounded-lg border bg-[#0B1528] space-y-1.5 ${editingInstId === inst.id ? 'border-teal-400' : 'border-gray-700'}`}>
                                                <div className="flex justify-between items-start gap-2">
                                                    <div>
                                                        <div className="font-bold text-white">งวดที่ {inst.installment_no}: {inst.period_label}</div>
                                                        <div className="text-[11px] text-gray-400">
                                                            {toThaiShortDate(inst.pay_date)}
                                                            {inst.memo_no ? ` • ${inst.memo_no}` : ''}
                                                        </div>
                                                        <div className="text-[11px] font-mono text-[#98FB98]">
                                                            {fmtAmt(inst.net_before_tax)} บาท
                                                            {inst.voucher_no ? ` • ฎีกา ${inst.voucher_no}` : ''}
                                                            {inst.payment_doc_no ? ` • ${inst.payment_doc_no}` : ''}
                                                        </div>
                                                    </div>
                                                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${inst.status === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-amber-900/70 text-amber-200'}`}>
                                                        {inst.status === 'POSTED' ? 'จ่ายแล้ว' : 'ร่าง'}
                                                    </span>
                                                </div>
                                                <div className="flex justify-end gap-1.5">
                                                    <button type="button" onClick={() => loadInstallmentIntoState(inst)} className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold text-white text-[11px] flex items-center gap-1">
                                                        <FileCheck2 className="w-3 h-3" /> เปิดดู / พิมพ์
                                                    </button>
                                                    <button type="button" onClick={() => handleDeleteInstallment(inst)} className="p-1 text-red-400 hover:text-red-300" title="ลบงวดนี้">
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
                )}
            </div>

            {/* ===================================================================== */}
            {/* === พิมพ์ชุดที่ 1: สัญญาจ้างเหมาบริการ + คำสั่งแต่งตั้งผู้ตรวจรับพัสดุ === */}
            {/* ===================================================================== */}
            {activeSection === 'CONTRACTS' && (
                <>
                    {printContractDocs.contract && (
                        <div className={`bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 ${printContractDocs.inspectorOrder ? 'print:break-after-page' : ''}`} style={pageStyle}>
                            <div className="text-center font-bold text-[19pt] mb-1">สัญญาจ้างเหมาบริการ</div>
                            <div className="text-right mb-3">สัญญาเลขที่ {contractForm.contract_no || '............/............'}</div>

                            <div className="text-justify space-y-2 mb-3">
                                <div style={{ textIndent: '2.5cm' }}>
                                    สัญญาฉบับนี้ทำขึ้น ณ {schoolDisplayName} {school?.address || ''} เมื่อวันที่ {toThaiFullDate(contractForm.contract_date)} ระหว่าง{' '}
                                    <span className="font-bold">{schoolDisplayName}</span> โดย {signatories.approver_name.trim() || '........................................'}{' '}
                                    {signatories.approver_mode === 'ACTING' ? `${signatories.approver_acting_position} รักษาราชการแทน${directorSchoolTitle}` : directorSchoolTitle}{' '}
                                    ซึ่งต่อไปในสัญญานี้เรียกว่า <span className="font-bold">&ldquo;ผู้ว่าจ้าง&rdquo;</span> ฝ่ายหนึ่ง กับ{' '}
                                    <span className="font-bold">{contractForm.contractor_name.trim() || '........................................'}</span>{' '}
                                    {contractForm.contractor_id_card ? `เลขประจำตัวประชาชน ${contractForm.contractor_id_card} ` : ''}
                                    อยู่บ้านเลขที่ {contractForm.contractor_address.trim() || '................................................................'}{' '}
                                    {contractForm.contractor_phone ? `โทรศัพท์ ${contractForm.contractor_phone} ` : ''}
                                    ซึ่งต่อไปในสัญญานี้เรียกว่า <span className="font-bold">&ldquo;ผู้รับจ้าง&rdquo;</span> อีกฝ่ายหนึ่ง ทั้งสองฝ่ายได้ตกลงทำสัญญากันดังมีข้อความต่อไปนี้
                                </div>

                                <div style={{ textIndent: '2.5cm' }}>
                                    <span className="font-bold">ข้อ 1. ข้อตกลงว่าจ้าง</span> ผู้ว่าจ้างตกลงจ้างและผู้รับจ้างตกลงรับจ้างปฏิบัติงานตำแหน่ง{' '}
                                    <span className="font-bold">{contractForm.position_role}</span> ตั้งแต่วันที่ {toThaiFullDate(contractForm.start_date)} ถึงวันที่ {toThaiFullDate(contractForm.end_date)}{' '}
                                    รวมระยะเวลา {contractForm.total_months} เดือน โดยมีขอบเขตหน้าที่ความรับผิดชอบ ดังนี้
                                </div>
                                <div style={{ marginLeft: '2.5cm' }} className="space-y-0.5">
                                    {jobScopeLines.length > 0 ? jobScopeLines.map((line, i) => <div key={i}>{line}</div>) : <div>ปฏิบัติงานตามที่สถานศึกษามอบหมายให้สำเร็จเรียบร้อยตามกำหนด</div>}
                                </div>

                                <div style={{ textIndent: '2.5cm' }}>
                                    <span className="font-bold">ข้อ 2. ค่าจ้างและการจ่ายเงิน</span> ผู้ว่าจ้างตกลงจ่ายค่าจ้างให้แก่ผู้รับจ้างเป็นรายเดือน ในอัตราเดือนละ{' '}
                                    <span className="font-bold">{fmtAmt(contractForm.monthly_rate)}</span> บาท ({toThaiBahtText(contractForm.monthly_rate)}) รวมตลอดสัญญาเป็นเงินทั้งสิ้น{' '}
                                    <span className="font-bold">{fmtAmt(Number(contractForm.total_months) * Number(contractForm.monthly_rate))}</span> บาท{' '}
                                    ({toThaiBahtText(Number(contractForm.total_months) * Number(contractForm.monthly_rate))}) โดยจ่ายจากเงิน {contractForm.fund_type}{' '}
                                    เมื่อผู้รับจ้างได้ส่งมอบงานในแต่ละเดือนและผู้ตรวจรับพัสดุ/คณะกรรมการตรวจรับพัสดุได้ตรวจรับเรียบร้อยแล้ว
                                </div>

                                <div style={{ textIndent: '2.5cm' }}>
                                    <span className="font-bold">ข้อ 3. การขาดงานและการบอกเลิกสัญญา</span> หากผู้รับจ้างไม่มาปฏิบัติงานหรือปฏิบัติงานบกพร่อง ผู้ว่าจ้างมีสิทธิหักค่าจ้างตามส่วนหรือคิดค่าปรับตามระเบียบ และหากผู้รับจ้างไม่ปฏิบัติตามสัญญา ผู้ว่าจ้างมีสิทธิบอกเลิกสัญญาได้ทันที โดยสัญญานี้ไม่ก่อให้เกิดนิติสัมพันธ์ในฐานะลูกจ้างตามกฎหมายแรงงานแต่อย่างใด
                                </div>

                                <div style={{ textIndent: '2.5cm' }}>
                                    สัญญานี้ทำขึ้นเป็นสองฉบับ มีข้อความถูกต้องตรงกัน คู่สัญญาได้อ่านและเข้าใจข้อความโดยละเอียดตลอดแล้ว จึงได้ลงลายมือชื่อไว้เป็นสำคัญต่อหน้าพยาน
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-8 text-center mt-8 break-inside-avoid">
                                <div className="space-y-0.5">
                                    <p className="mb-4">(ลงชื่อ)........................................ ผู้ว่าจ้าง</p>
                                    <p>({signatories.approver_name.trim() || '........................................'})</p>
                                    <p>{directorSchoolTitle}</p>
                                </div>
                                <div className="space-y-0.5">
                                    <p className="mb-4">(ลงชื่อ)........................................ ผู้รับจ้าง</p>
                                    <p>({contractForm.contractor_name.trim() || '........................................'})</p>
                                    <p>{contractForm.position_role}</p>
                                </div>
                                <div className="space-y-0.5 pt-4">
                                    <p className="mb-4">(ลงชื่อ)........................................ พยาน</p>
                                    <p>({headOfficer.fullName})</p>
                                </div>
                                <div className="space-y-0.5 pt-4">
                                    <p className="mb-4">(ลงชื่อ)........................................ พยาน</p>
                                    <p>({officer.fullName})</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {printContractDocs.inspectorOrder && (
                        <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0" style={pageStyle}>
                            <div className="flex flex-col items-center mb-4">
                                <img src="/krut.png" alt="ตราครุฑ" style={{ height: '3cm', width: 'auto', display: 'block', margin: '0 auto 8px auto', objectFit: 'contain' }} />
                                <div className="font-bold">คำสั่ง{schoolDisplayName}</div>
                                <div className="font-bold">ที่ {contractForm.order_no || '......../........'}</div>
                                <div className="font-bold text-center">
                                    เรื่อง แต่งตั้ง{contractForm.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ'} (จ้างเหมาบริการ {contractForm.position_role})
                                </div>
                                <div style={{ width: '6cm', borderBottom: '1px solid black', marginTop: '8px' }}></div>
                            </div>

                            <div className="text-justify mb-4" style={{ textIndent: '2.5cm' }}>
                                ด้วย {schoolDisplayName} ได้ดำเนินการจ้างเหมาบริการ ตำแหน่ง {contractForm.position_role} ตามสัญญาจ้างเลขที่ {contractForm.contract_no} ลงวันที่ {toThaiFullDate(contractForm.contract_date)}{' '}
                                เพื่อให้เป็นไปตามระเบียบกระทรวงการคลัง ว่าด้วยการจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 จึงแต่งตั้ง{' '}
                                {contractForm.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ'} ดังนี้
                            </div>

                            <table className="w-full mb-4 ml-6">
                                <tbody>
                                    {contractForm.inspectors.map((ins, idx) => (
                                        <tr key={ins.emp_code}>
                                            <td className="w-[45%] py-0.5">{contractForm.inspector_type === 'SINGLE' ? '' : `${idx + 1}. `}{ins.fullName}</td>
                                            <td className="w-[25%] py-0.5">{ins.position}</td>
                                            <td className="w-[30%] py-0.5">{ins.roleLabel}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="mb-6">
                                <div className="font-bold">หน้าที่</div>
                                <div style={{ textIndent: '2cm' }} className="text-justify">
                                    ตรวจรับงานจ้างเหมาบริการเป็นรายเดือนตามเงื่อนไขของสัญญาจ้าง ให้ถูกต้องครบถ้วนตามระเบียบกระทรวงการคลังฯ ข้อ 175 แล้วรายงานผลต่อผู้อำนวยการโรงเรียนเพื่อประกอบการเบิกจ่ายค่าจ้างต่อไป
                                </div>
                            </div>

                            <div className="mb-4" style={{ textIndent: '2.5cm' }}>ทั้งนี้ ตั้งแต่บัดนี้เป็นต้นไป</div>
                            <div className="mb-10" style={{ paddingLeft: '4.5cm' }}>สั่ง ณ วันที่ {toThaiFullDate(contractForm.order_date)}</div>

                            <div style={{ paddingLeft: '50%' }} className="text-center">
                                <p className="mb-5">ลงชื่อ .............................................</p>
                                <p>({signatories.approver_name.trim() || '........................................'})</p>
                                <p>{directorSchoolTitle}</p>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* ===================================================================== */}
            {/* === พิมพ์ชุดที่ 2: ชุดเอกสารเบิกจ่ายรายเดือน 5 ฉบับ === */}
            {/* ===================================================================== */}
            {activeSection === 'MONTHLY' && activeContract && (
                <>
                    {/* 1. ใบส่งมอบงานจ้างเหมาบริการ */}
                    {printMonthlyDocs.deliveryNote && (
                        <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                            <div className="text-center font-bold text-[19pt] mb-4">ใบส่งมอบงานจ้างเหมาบริการ</div>

                            <div className="flex justify-end mb-4">
                                <div className="w-[48%] space-y-0.5">
                                    <div>เขียนที่ {schoolDisplayName}</div>
                                    <div>วันที่ {toThaiFullDate(deliveryDate)}</div>
                                </div>
                            </div>

                            <div className="space-y-1.5 mb-5">
                                <div><span className="font-bold mr-4">เรื่อง</span>ส่งมอบงานจ้างเหมาบริการ งวดที่ {instNo}/{activeContract.total_months} (ประจำเดือน{periodLabel}) และขอเบิกเงิน</div>
                                <div><span className="font-bold mr-4">เรียน</span>{activeContract.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'ประธานกรรมการตรวจรับพัสดุ'}</div>
                            </div>

                            <div className="text-justify space-y-3 mb-6">
                                <div style={{ textIndent: '2.5cm' }}>
                                    ตามที่ {schoolDisplayName} ได้ว่าจ้างให้ข้าพเจ้า <span className="font-bold">{activeContract.contractor_name}</span>{' '}
                                    ปฏิบัติงานตำแหน่ง {activeContract.position_role} ตามสัญญาจ้างเลขที่ {activeContract.contract_no} ลงวันที่ {toThaiFullDate(activeContract.contract_date)}{' '}
                                    ในอัตราเดือนละ {fmtAmt(grossAmount)} บาท นั้น
                                </div>
                                <div style={{ textIndent: '2.5cm' }}>
                                    บัดนี้ ข้าพเจ้าได้ปฏิบัติงานงวดที่ {instNo}/{activeContract.total_months} ประจำเดือน{periodLabel} ({workDaysNote}) เสร็จสิ้นเรียบร้อยครบถ้วนตามเงื่อนไขแห่งสัญญาแล้ว{' '}
                                    จึงขอส่งมอบงานจ้างและขอเบิกค่าจ้างประจำงวด เป็นจำนวนเงินทั้งสิ้น <span className="font-bold">{fmtAmt(netBeforeTax)}</span> บาท ({toThaiBahtText(netBeforeTax)})
                                </div>
                                <div style={{ textIndent: '2.5cm' }}>จึงเรียนมาเพื่อโปรดตรวจรับและดำเนินการเบิกจ่ายต่อไป</div>
                            </div>

                            <div style={{ paddingLeft: '48%' }} className="text-center mt-10 space-y-0.5 break-inside-avoid">
                                <p className="mb-4">(ลงชื่อ)........................................ ผู้รับจ้าง</p>
                                <p>({activeContract.contractor_name})</p>
                                <p>{activeContract.position_role}</p>
                            </div>
                        </div>
                    )}

                    {/* 2. ใบตรวจรับพัสดุ (2 หน้า) */}
                    {printMonthlyDocs.inspection && (
                        <>
                            {/* หน้า 1: รายงานผลตรวจรับ */}
                            <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                                <div className="text-center font-bold text-[19pt] mb-1">ใบตรวจรับงานจ้างเหมาบริการ</div>
                                <div className="text-right font-bold">{inspectionNo || `ร ......../${memoYearBE}`}</div>
                                <div className="text-right">ที่ {schoolDisplayName}</div>
                                <div className="text-center mb-4">วันที่ {toThaiFullDate(inspectionDate)}</div>

                                <div className="text-justify space-y-2 mb-3">
                                    <div style={{ textIndent: '2cm' }}>
                                        ตามที่ {schoolDisplayName} ได้จ้าง <span className="font-bold">{activeContract.contractor_name}</span> ปฏิบัติงานตำแหน่ง {activeContract.position_role}{' '}
                                        ตามสัญญาจ้างเลขที่ {activeContract.contract_no} ลงวันที่ {toThaiFullDate(activeContract.contract_date)}{' '}
                                        และได้แต่งตั้ง{activeContract.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ'} ตามคำสั่ง ที่ {activeContract.order_no || '......../........'}{' '}
                                        ลงวันที่ {toThaiFullDate(activeContract.order_date)} นั้น
                                    </div>
                                    <div style={{ textIndent: '2cm' }}>
                                        บัดนี้ ผู้รับจ้างได้ส่งมอบงานจ้าง งวดที่ {instNo}/{activeContract.total_months} (ประจำเดือน{periodLabel}) ตามใบส่งมอบงานลงวันที่ {toThaiFullDate(deliveryDate)} ดังนี้
                                    </div>
                                </div>

                                <table className="w-full border-collapse border border-black text-[13.5pt] mb-4">
                                    <thead>
                                        <tr className="bg-gray-100 text-center font-bold">
                                            <th className="border border-black p-1.5 w-[45px]">ลำดับ</th>
                                            <th className="border border-black p-1.5">รายการงานจ้างที่ส่งมอบ</th>
                                            <th className="border border-black p-1.5 w-[90px]">งวดที่</th>
                                            <th className="border border-black p-1.5 w-[125px]">จำนวนเงิน (บาท)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td className="border border-black p-1.5 text-center">1</td>
                                            <td className="border border-black p-1.5">
                                                ค่าจ้างเหมาบริการ ตำแหน่ง {activeContract.position_role} ประจำเดือน{periodLabel}<br />
                                                <span className="text-[12.5pt]">({workDaysNote})</span>
                                            </td>
                                            <td className="border border-black p-1.5 text-center">{instNo}/{activeContract.total_months}</td>
                                            <td className="border border-black p-1.5 text-right">{fmtAmt(grossAmount)}</td>
                                        </tr>
                                        {deductionAmount > 0 && (
                                            <tr>
                                                <td colSpan={3} className="border border-black p-1.5 text-right">หัก ค่าปรับ / ขาดงาน</td>
                                                <td className="border border-black p-1.5 text-right">-{fmtAmt(deductionAmount)}</td>
                                            </tr>
                                        )}
                                        <tr className="font-bold bg-gray-50">
                                            <td colSpan={3} className="border border-black p-1.5 text-right">รวมเงินขอเบิก ({toThaiBahtText(netBeforeTax)})</td>
                                            <td className="border border-black p-1.5 text-right">{fmtAmt(netBeforeTax)}</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <div className="pl-6 space-y-1 mb-6">
                                    <div>1. ได้ทำการตรวจรับผลการปฏิบัติงาน ณ {schoolDisplayName} เมื่อวันที่ {toThaiFullDate(inspectionDate)}</div>
                                    <div>2. ปรากฏว่าผู้รับจ้างได้ปฏิบัติงานถูกต้องครบถ้วนตามสัญญาจ้างและขอบเขตงานที่กำหนด</div>
                                    <div>3. เห็นควรรับมอบงานจ้างงวดที่ {instNo}/{activeContract.total_months} และเบิกจ่ายค่าจ้างจำนวน {fmtAmt(netBeforeTax)} บาท</div>
                                </div>

                                <div className="space-y-4 mt-6" style={{ paddingLeft: '42%' }}>
                                    {(contractForm.inspectors.length > 0 ? contractForm.inspectors : [{ emp_code: '0', fullName: '........................................', roleLabel: 'ผู้ตรวจรับพัสดุ' }]).map((ins, idx) => (
                                        <div key={ins.emp_code || idx} className="text-center break-inside-avoid">
                                            <p>ลงชื่อ ...................................................</p>
                                            <p>({ins.fullName})</p>
                                            <p>{ins.roleLabel}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* หน้า 2: เจ้าหน้าที่พัสดุ + หัวหน้าเจ้าหน้าที่ + เจ้าหน้าที่การเงิน + ผู้อำนวยการอนุมัติจ่าย */}
                            <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                                <div className="text-center font-bold border-b border-black pb-2 mb-4">
                                    ใบตรวจรับงานจ้างเหมาบริการ งวดที่ {instNo}/{activeContract.total_months} ({periodLabel}) (หน้า 2)
                                </div>

                                <div className="grid grid-cols-2 gap-6 border-b border-black pb-5 mb-5 text-center">
                                    <div className="flex flex-col justify-between">
                                        <div className="mb-5">ได้รับทราบผลการตรวจรับงานจ้างไว้แล้ว</div>
                                        <div>
                                            <p>ลงชื่อ ...................................................</p>
                                            <p>({officer.fullName})</p>
                                            <p>ครู/เจ้าหน้าที่พัสดุ</p>
                                            <p>{toThaiShortDate(inspectionDate)}</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-col justify-between">
                                        <div className="mb-5">เรียน {directorSchoolTitle} ผ่านเจ้าหน้าที่การเงิน<br />เพื่อโปรดทราบผลการตรวจรับ</div>
                                        <div>
                                            <p>ลงชื่อ ...................................................</p>
                                            <p>({headOfficer.fullName})</p>
                                            <p>หัวหน้าเจ้าหน้าที่</p>
                                            <p>{toThaiShortDate(inspectionDate)}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex justify-between items-baseline">
                                        <span className="font-bold">เรียน {directorSchoolTitle}</span>
                                        <span className="font-bold text-[13.5pt]">สัญญาเลขที่ {activeContract.contract_no} &nbsp; {inspectionNo || ''}</span>
                                    </div>
                                    <div style={{ paddingLeft: '1.8cm' }} className="space-y-1.5">
                                        <div>ได้ตรวจสอบหลักฐานถูกต้องแล้ว เห็นสมควรอนุมัติจ่ายเงินจำนวน <span className="font-bold">{fmtAmt(netBeforeTax)}</span> บาท ({activeContract.fund_type})</div>
                                        <table className="w-[82%] ml-2">
                                            <tbody>
                                                <tr>
                                                    <td>ค่าจ้างเหมาบริการตามงวด</td>
                                                    <td className="text-right pr-2">{fmtAmt(grossAmount)}</td>
                                                    <td className="w-[12%]">บาท</td>
                                                </tr>
                                                <tr>
                                                    <td>หัก ขาดงาน / ค่าปรับ</td>
                                                    <td className="text-right pr-2">{deductionAmount > 0 ? fmtAmt(deductionAmount) : '-'}</td>
                                                    <td>บาท</td>
                                                </tr>
                                                <tr>
                                                    <td>หัก ภาษีเงินได้หัก ณ ที่จ่าย ({instWhtFormType})</td>
                                                    <td className="text-right pr-2">{effectiveWht > 0 ? fmtAmt(effectiveWht) : '-'}</td>
                                                    <td>บาท</td>
                                                </tr>
                                                <tr className="border-t border-b-2 border-black font-bold">
                                                    <td>คงเหลือจ่ายจริงสุทธิ</td>
                                                    <td className="text-right pr-2">{fmtAmt(netPayAmount)}</td>
                                                    <td>บาท</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                        <div className="text-center w-[82%] font-bold">({toThaiBahtText(netPayAmount)})</div>
                                    </div>

                                    <div className="pt-4" style={{ paddingLeft: '40%' }}>
                                        <div className="text-center">
                                            <p>ลงชื่อ ...........................................</p>
                                            <p>({signatories.finance_officer_name.trim() || '........................................'})</p>
                                            <p>{signatories.finance_officer_position}</p>
                                            <div>{renderEditableDate('finance')}</div>
                                        </div>
                                    </div>

                                    <div className="pt-4 flex flex-col items-center">
                                        <div className="font-bold mb-2">
                                            <div>( &nbsp; ) 1. ทราบ</div>
                                            <div>( &nbsp; ) 2. อนุมัติจ่ายเงิน</div>
                                        </div>
                                        <div className="text-center mt-2">
                                            <p>ลงชื่อ ..................................................</p>
                                            <p>({signatories.approver_name.trim() || '........................................'})</p>
                                            {signatories.approver_mode === 'ACTING' ? (
                                                <>
                                                    <p>{signatories.approver_acting_position} รักษาราชการแทน</p>
                                                    <p>{directorSchoolTitle}</p>
                                                </>
                                            ) : (
                                                <p>{directorSchoolTitle}</p>
                                            )}
                                            <div>{renderEditableDate('approver')}</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}

                    {/* 3. บันทึกข้อความขออนุมัติจ่ายเงินรายเดือน */}
                    {printMonthlyDocs.memo && (
                        <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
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
                                    <div><span className="font-bold text-[18pt] mr-3">ที่</span>{memoNo.trim() || `งปม. ................/${memoYearBE}`}</div>
                                    <div className="w-[50%]"><span className="font-bold text-[18pt] mr-3">วันที่</span>{toThaiMemoDate(memoDate)}</div>
                                </div>
                                <div>
                                    <span className="font-bold text-[18pt] mr-3">เรื่อง</span>
                                    ขออนุมัติเบิกจ่ายเงินค่าจ้างเหมาบริการ ประจำเดือน{periodLabel} (งวดที่ {instNo}/{activeContract.total_months})
                                </div>
                                <div><span className="font-bold text-[18pt] mr-3">เรียน</span>{directorSchoolTitle}</div>
                            </div>

                            <div className="text-justify space-y-2.5 mb-5">
                                <div style={{ textIndent: '2.5cm' }}>
                                    ตามที่ {schoolDisplayName} ได้ทำสัญญาจ้างเหมาบริการ ตำแหน่ง {activeContract.position_role} กับ{' '}
                                    <span className="font-bold">{activeContract.contractor_name}</span> ตามสัญญาเลขที่ {activeContract.contract_no} ลงวันที่ {toThaiFullDate(activeContract.contract_date)}{' '}
                                    นั้น บัดนี้ผู้รับจ้างได้ส่งมอบงานงวดที่ {instNo}/{activeContract.total_months} ประจำเดือน{periodLabel} และ{' '}
                                    {activeContract.inspector_type === 'SINGLE' ? 'ผู้ตรวจรับพัสดุ' : 'คณะกรรมการตรวจรับพัสดุ'}ได้ตรวจรับงานถูกต้องครบถ้วนเรียบร้อยแล้ว เมื่อวันที่ {toThaiFullDate(inspectionDate)}
                                </div>
                                <div style={{ textIndent: '2.5cm' }}>
                                    ในการนี้ งานการเงิน กลุ่มบริหารงบประมาณ จึงขออนุมัติเบิกจ่ายเงินจาก <span className="font-bold">{activeContract.fund_type}</span>{' '}
                                    ({payChannelLabel}) เพื่อจ่ายค่าจ้างงวดที่ {instNo}/{activeContract.total_months} ให้แก่ <span className="font-bold">{activeContract.contractor_name}</span>{' '}
                                    เป็นเงินจำนวน <span className="font-bold">{fmtAmt(netBeforeTax)}</span> บาท ({toThaiBahtText(netBeforeTax)})
                                    {effectiveWht > 0 ? ` หักภาษี ณ ที่จ่าย (${instWhtFormType}) ${fmtAmt(effectiveWht)} บาท คงเหลือจ่ายจริงสุทธิ ${fmtAmt(netPayAmount)} บาท (${toThaiBahtText(netPayAmount)})` : ''}
                                </div>
                                <div style={{ textIndent: '2.5cm' }}>จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ</div>
                            </div>

                            <div className="flex justify-end pr-4 mb-5 break-inside-avoid">
                                <div className="text-center space-y-0.5 min-w-[240px]">
                                    <div>........................................................</div>
                                    <div>({signatories.finance_officer_name.trim() || '........................................................'})</div>
                                    <div>{signatories.finance_officer_position}</div>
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
                                            <div>{signatories.approver_acting_position} รักษาราชการแทน</div>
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

                    {/* 4. ใบสำคัญรับเงิน */}
                    {printMonthlyDocs.paymentReceipt && (
                        <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 print:break-after-page" style={pageStyle}>
                            <div className="text-center font-bold text-[20pt] mb-4">ใบสำคัญรับเงิน</div>
                            <div className="flex justify-end mb-4">
                                <div className="w-[48%] space-y-0.5">
                                    <div>เขียนที่ {schoolDisplayName}</div>
                                    <div>วันที่ {toThaiMemoDate(payDate)}</div>
                                </div>
                            </div>

                            <div className="text-justify mb-4" style={{ textIndent: '2.5cm' }}>
                                ข้าพเจ้า <span className="font-bold">{activeContract.contractor_name}</span>{' '}
                                {activeContract.contractor_address ? `อยู่บ้านเลขที่ ${activeContract.contractor_address} ` : ''}
                                {activeContract.contractor_id_card ? `เลขประจำตัวประชาชน ${activeContract.contractor_id_card} ` : ''}
                                ได้รับเงินจาก <span className="font-bold">{schoolDisplayName}</span> ดังรายการต่อไปนี้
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
                                    <tr>
                                        <td className="border border-black py-1.5 text-center">1</td>
                                        <td className="border border-black py-1.5 px-2.5">
                                            ค่าจ้างเหมาบริการ ตำแหน่ง {activeContract.position_role} งวดที่ {instNo}/{activeContract.total_months} ประจำเดือน{periodLabel} (ตามสัญญาจ้างเลขที่ {activeContract.contract_no})
                                        </td>
                                        <td className="border border-black py-1.5 px-2.5 text-right">{fmtAmt(netBeforeTax)}</td>
                                    </tr>
                                    {effectiveWht > 0 && (
                                        <tr>
                                            <td colSpan={2} className="border border-black py-1 px-2.5 text-right">
                                                หัก ภาษีเงินได้หัก ณ ที่จ่าย ({instWhtFormType})
                                            </td>
                                            <td className="border border-black py-1 px-2.5 text-right">{fmtAmt(effectiveWht)}</td>
                                        </tr>
                                    )}
                                    <tr className="font-bold bg-gray-50">
                                        <td colSpan={2} className="border border-black py-1.5 px-2.5 text-right">
                                            รวมรับเงินทั้งสิ้น ({toThaiBahtText(netPayAmount)})
                                        </td>
                                        <td className="border border-black py-1.5 px-2.5 text-right">{fmtAmt(netPayAmount)}</td>
                                    </tr>
                                </tbody>
                            </table>

                            <div className="grid grid-cols-2 gap-8 mt-14 text-center break-inside-avoid">
                                <div className="space-y-1">
                                    <p className="mb-5">(ลงชื่อ).............................................. ผู้รับเงิน</p>
                                    <p>({activeContract.contractor_name})</p>
                                </div>
                                <div className="space-y-1">
                                    <p className="mb-5">(ลงชื่อ).............................................. ผู้จ่ายเงิน</p>
                                    <p>({signatories.finance_officer_name.trim() || '........................................................'})</p>
                                    <p>{signatories.finance_officer_position}</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 5. แบบติดใบสำคัญรับเงิน / หลักฐานการโอน (แสดงเลขฎีกาและใบสำคัญเมื่อกดปุ่มเขียวลงบัญชีแล้วเท่านั้น) */}
                    {printMonthlyDocs.receiptAttach && (
                        <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto mb-8 print:shadow-none print:mb-0 flex flex-col justify-between" style={pageStyle}>
                            <div>
                                <div className="flex justify-end">
                                    <div className="w-64 space-y-1 text-right">
                                        <div>ใบสำคัญที่ <span className="font-bold">{issuedPaymentDocNo || '........................'}</span></div>
                                        <div>ฎีกาที่ <span className="font-bold">{issuedVoucherNo || '........................'}</span></div>
                                        <div className="text-[12.5pt] text-gray-600">บันทึกที่ {memoNo.trim() || '........................'}</div>
                                    </div>
                                </div>
                                <div className="flex justify-between items-center mt-2 mb-6">
                                    <div className="font-bold">หมวดรายจ่าย &nbsp;&nbsp; {activeContract.expense_category}</div>
                                    <div>{schoolDisplayName}</div>
                                </div>
                                <div className="text-center text-gray-500 mt-14">
                                    ..........ติดใบสำคัญรับเงิน / หลักฐานการโอนเงินค่าจ้างรายเดือน..........
                                </div>
                            </div>

                            <div className="pt-6 border-t border-dashed border-gray-400">
                                <div className="font-bold text-center mb-2">
                                    ขอรับรองว่าได้จ่ายเงิน {activeContract.fund_type} ({instPayChannel === 'CASH' ? 'เงินสด' : 'โอนจ่ายผ่านธนาคาร'}) ตามใบสำคัญนี้
                                </div>
                                <div className="space-y-1 mb-6">
                                    <div>
                                        เพื่อเป็นค่าจ้างเหมาบริการ ตำแหน่ง {activeContract.position_role} งวดที่ {instNo}/{activeContract.total_months} ประจำเดือน{periodLabel} จ่ายให้แก่ {activeContract.contractor_name}
                                    </div>
                                    <div>
                                        เป็นจำนวนเงินทั้งสิ้น <span className="font-bold">{fmtAmt(netBeforeTax)}</span> บาท ({toThaiBahtText(netBeforeTax)})
                                        {effectiveWht > 0 ? ` (หักภาษี ณ ที่จ่าย ${fmtAmt(effectiveWht)} บาท คงเหลือจ่ายจริง ${fmtAmt(netPayAmount)} บาท)` : ''}
                                    </div>
                                </div>

                                <div style={{ paddingLeft: '45%' }} className="text-center space-y-0.5 break-inside-avoid">
                                    <p className="mb-4">ลงชื่อ ........................................... ผู้จ่ายเงิน</p>
                                    <p className="font-bold">({signatories.finance_officer_name.trim() || '........................................'})</p>
                                    <p className="font-bold">{signatories.finance_officer_position}</p>
                                    <div>{renderEditableDate('payer')}</div>
                                </div>
                            </div>
                        </div>
                    )}
                </>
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