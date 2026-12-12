'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Receipt, ArrowLeft, Plus, Trash2, Save, Printer, CheckCircle2,
    AlertTriangle, FileCheck2, Send, Users, History, RefreshCw,
    Edit3, Download, X, Search, FileText, Table2
} from 'lucide-react'
import { type DirectorCandidate } from '../signatoryActions'
import {
    getWithholdingTaxSetup,
    syncTaxFromLedger,
    saveTaxRecord,
    deleteTaxRecord,
    getNextTaxDocNo,
    saveTaxRemitMemo,
    postTaxRemittanceToLedger,
    deleteTaxRemitMemo,
    type TaxFormType,
    type TaxRemitSignatories
} from './actions'

const LOCAL_TAX_SIG_KEY = 'niivaa_withholding_tax_signatories_v1'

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

// ตรวจสอบว่ารายการค้างนำส่งมาจากเดือนก่อนหน้าหรือไม่ (ใกล้/เลยกำหนดนำส่งสรรพากร)
function isPriorMonthPending(taxDate?: string | null, status?: string): boolean {
    if (status === 'REMITTED' || !taxDate) return false
    const m = String(taxDate).match(/^(\d{4})-(\d{2})/)
    if (!m) return false
    const now = new Date()
    const txYM = Number(m[1]) * 12 + (Number(m[2]) - 1)
    const curYM = now.getFullYear() * 12 + now.getMonth()
    return txYM < curYM
}

export default function WithholdingTaxPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [isSyncing, setIsSyncing] = useState(false)
    const [isSavingMemo, setIsSavingMemo] = useState(false)
    const [isPosting, setIsPosting] = useState(false)
    const [setupError, setSetupError] = useState<string | null>(null)
    const [setup, setSetup] = useState<any>(null)

    // ตัวกรองทะเบียน 11 คอลัมน์
    const [filterFY, setFilterFY] = useState<string>('ALL')
    const [filterFormType, setFilterFormType] = useState<string>('ALL')
    const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'REMITTED'>('ALL')
    const [searchText, setSearchText] = useState('')

    // โหมดพิมพ์: บันทึกนำส่ง (แนวตั้ง) หรือ ทะเบียน 11 คอลัมน์ (แนวนอน)
    const [printMode, setPrintMode] = useState<'MEMO' | 'REGISTRY'>('MEMO')
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    // รายการที่ติ๊กเลือกเพื่อออกบันทึกขออนุมัตินำส่ง
    const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([])

    // ข้อมูลบันทึกข้อความนำส่งฉบับปัจจุบัน
    const [editingMemoId, setEditingMemoId] = useState<string | null>(null)
    const [editingMemoStatus, setEditingMemoStatus] = useState<'DRAFT' | 'POSTED'>('DRAFT')
    const [originSubdepartmentId, setOriginSubdepartmentId] = useState('')
    const [memoNo, setMemoNo] = useState('')
    const [memoDate, setMemoDate] = useState(() => toTodayYMD())
    const [remitDate, setRemitDate] = useState(() => toTodayYMD())
    const [rdReceiptNo, setRdReceiptNo] = useState('')
    const [payChannel, setPayChannel] = useState<'CASH' | 'BANK'>('CASH')
    const [bankAccountId, setBankAccountId] = useState('')
    const [ledgerFundType, setLedgerFundType] = useState('เงินภาษีหัก ณ ที่จ่าย')
    const [showDetailInMemo, setShowDetailInMemo] = useState(true)

    // สายผู้ลงนาม
    const [signatories, setSignatories] = useState<TaxRemitSignatories>({
        finance_officer_name: '',
        finance_officer_position: 'ครู/เจ้าหน้าที่การเงิน',
        show_budget_head: false,
        budget_head_name: '',
        budget_head_position: 'หัวหน้ากลุ่มบริหารงบประมาณ',
        budget_head_comment: 'ได้ตรวจสอบแล้ว ถูกต้อง เห็นควรอนุมัติ',
        show_deputy: true,
        deputy_name: '',
        deputy_position: 'รองผู้อำนวยการโรงเรียน',
        deputy_comment: 'เห็นควรอนุมัติ',
        approver_mode: 'DIRECTOR',
        approver_name: '',
        approver_acting_position: 'รองผู้อำนวยการโรงเรียน'
    })

    // วันที่ลงนามคลิกแก้ไขอิสระ
    const [dateMode, setDateMode] = useState<'BLANK' | 'SEMI_AUTO' | 'FULL_AUTO'>('SEMI_AUTO')
    const [sigDates, setSigDates] = useState<Record<string, string>>({})

    // Modal เพิ่ม/แก้ไขรายการในทะเบียนหักภาษี
    const [isRecordModalOpen, setIsRecordModalOpen] = useState(false)
    const [isSavingRecord, setIsSavingRecord] = useState(false)
    const [recordForm, setRecordForm] = useState({
        id: '',
        tax_date: toTodayYMD(),
        cert_no: '',
        form_type: 'ภ.ง.ด.3' as TaxFormType,
        voucher_no: '',
        payee_name: '',
        payee_tax_id: '',
        payee_address: '',
        purchase_description: '',
        fund_type: 'เงินอุดหนุนรายหัว',
        base_amount: '',
        tax_amount: '',
        rd_receipt_no: ''
    })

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
        const res = await getWithholdingTaxSetup()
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
            const defaultTaxFund = data.defaultTaxFundType
            if (defaultTaxFund) {
                setLedgerFundType(prev => prev || defaultTaxFund)
            }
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
                : 'ไม่สามารถโหลดข้อมูลทะเบียนหักภาษีได้'
            setSetupError(errMsg)
        }
        setIsLoading(false)
    }

    useEffect(() => {
        try {
            const rawSig = localStorage.getItem(LOCAL_TAX_SIG_KEY)
            if (rawSig) setSignatories(prev => ({ ...prev, ...JSON.parse(rawSig) }))
        } catch {
            // ignore
        }
        loadSetup()
    }, [])

    const updateSignatories = (patch: Partial<TaxRemitSignatories>) => {
        setSignatories(prev => {
            const next = { ...prev, ...patch }
            try {
                localStorage.setItem(LOCAL_TAX_SIG_KEY, JSON.stringify(next))
            } catch {
                // ignore
            }
            return next
        })
    }

    const refreshAutoDocNo = async (subId: string, targetDate: string) => {
        if (!setup?.school?.id || !subId) return
        const res = await getNextTaxDocNo(setup.school.id, subId, targetDate)
        if (res.success && 'data' in res && res.data?.full_doc_no) {
            setMemoNo(res.data.full_doc_no)
        }
    }

    const handleSubDeptChange = async (subId: string) => {
        setOriginSubdepartmentId(subId)
        if (subId && !editingMemoId) await refreshAutoDocNo(subId, memoDate)
    }

    const handleMemoDateChange = async (nextDate: string) => {
        setMemoDate(nextDate)
        if (!editingMemoId) setRemitDate(nextDate)
        if (!editingMemoId && originSubdepartmentId) await refreshAutoDocNo(originSubdepartmentId, nextDate)
    }

    const school = setup?.school || null
    const records: any[] = setup?.records || []
    const departments: any[] = setup?.departments || []
    const bankAccounts: any[] = setup?.bankAccounts || []
    const allFundTypes: string[] = setup?.allFundTypes || []
    const history: any[] = setup?.history || []
    const candidates: DirectorCandidate[] = setup?.signatoryContext?.candidates || []
    const fiscalYears: number[] = setup?.fiscalYears || []

    // กรองรายการทะเบียน 11 คอลัมน์
    const filteredRecords = useMemo(() => {
        const q = searchText.trim().toLowerCase()
        return records.filter(r => {
            if (filterFY !== 'ALL' && String(r.fiscal_year) !== filterFY) return false
            if (filterFormType !== 'ALL' && r.form_type !== filterFormType) return false
            if (filterStatus !== 'ALL' && r.status !== filterStatus) return false
            if (q) {
                const hay = `${r.cert_no || ''} ${r.voucher_no || ''} ${r.payee_name || ''} ${r.purchase_description || ''} ${r.fund_type || ''} ${r.rd_receipt_no || ''}`.toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [records, filterFY, filterFormType, filterStatus, searchText])

    // รายการที่ติ๊กเลือกเพื่อนำส่ง (เรียงตาม running_no น้อย -> มาก)
    const selectedRecords = useMemo(() => {
        const set = new Set(selectedRecordIds)
        return records
            .filter(r => set.has(r.id))
            .sort((a, b) => Number(a.running_no || 0) - Number(b.running_no || 0))
    }, [records, selectedRecordIds])

    const selectedTaxTotal = useMemo(
        () => Number(selectedRecords.reduce((s, r) => s + Number(r.tax_amount || 0), 0).toFixed(2)),
        [selectedRecords]
    )

    const summaryStats = useMemo(() => {
        const pending = filteredRecords.filter(r => r.status !== 'REMITTED')
        const remitted = filteredRecords.filter(r => r.status === 'REMITTED')
        return {
            pendingCount: pending.length,
            pendingAmount: Number(pending.reduce((s, r) => s + Number(r.tax_amount || 0), 0).toFixed(2)),
            remittedCount: remitted.length,
            remittedAmount: Number(remitted.reduce((s, r) => s + Number(r.tax_amount || 0), 0).toFixed(2)),
            overdueCount: pending.filter(r => isPriorMonthPending(r.tax_date, r.status)).length
        }
    }, [filteredRecords])

    const toggleRecordSelect = (rec: any) => {
        // ป้องกันติ๊กรายการที่นำส่งไปแล้วในบันทึกอื่น (ยกเว้นบันทึกที่กำลังเปิดแก้ไข)
        if (rec.status === 'REMITTED' && rec.remit_memo_id && rec.remit_memo_id !== editingMemoId) {
            return
        }
        setSelectedRecordIds(prev => (prev.includes(rec.id) ? prev.filter(id => id !== rec.id) : [...prev, rec.id]))
    }

    const selectAllPendingVisible = () => {
        const eligibleIds = filteredRecords
            .filter(r => r.status !== 'REMITTED' || (editingMemoId && r.remit_memo_id === editingMemoId))
            .map(r => r.id)
        const allSelected = eligibleIds.length > 0 && eligibleIds.every(id => selectedRecordIds.includes(id))
        if (allSelected) {
            setSelectedRecordIds(prev => prev.filter(id => !eligibleIds.includes(id)))
        } else {
            setSelectedRecordIds(prev => Array.from(new Set([...prev, ...eligibleIds])))
        }
    }

    const handleSyncFromLedger = async () => {
        if (!school?.id) return
        setIsSyncing(true)
        try {
            const res = await syncTaxFromLedger(school.id)
            if (res.success) {
                await loadSetup(true)
                const msg = 'message' in res && typeof res.message === 'string'
                    ? res.message
                    : 'ดึงข้อมูลจากสมุดบัญชีเรียบร้อยแล้ว'
                alert(msg)
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถดึงข้อมูลได้'
                alert('ดึงข้อมูลไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsSyncing(false)
        }
    }

    const openAddRecordModal = () => {
        setRecordForm({
            id: '',
            tax_date: toTodayYMD(),
            cert_no: setup?.nextCertNo || '',
            form_type: 'ภ.ง.ด.3',
            voucher_no: '',
            payee_name: '',
            payee_tax_id: '',
            payee_address: '',
            purchase_description: '',
            fund_type: allFundTypes.find(f => f.includes('อุดหนุน')) || allFundTypes[0] || 'เงินอุดหนุนรายหัว',
            base_amount: '',
            tax_amount: '',
            rd_receipt_no: ''
        })
        setIsRecordModalOpen(true)
    }

    const openEditRecordModal = (rec: any) => {
        setRecordForm({
            id: rec.id,
            tax_date: rec.tax_date || toTodayYMD(),
            cert_no: rec.cert_no || '',
            form_type: (rec.form_type || 'ภ.ง.ด.3') as TaxFormType,
            voucher_no: rec.voucher_no || '',
            payee_name: rec.payee_name || '',
            payee_tax_id: rec.payee_tax_id || '',
            payee_address: rec.payee_address || '',
            purchase_description: rec.purchase_description || '',
            fund_type: rec.fund_type || 'เงินอุดหนุนรายหัว',
            base_amount: String(rec.base_amount ?? ''),
            tax_amount: String(rec.tax_amount ?? ''),
            rd_receipt_no: rec.rd_receipt_no || ''
        })
        setIsRecordModalOpen(true)
    }

    const handleSaveTaxRecord = async () => {
        if (!school?.id) return
        setIsSavingRecord(true)
        try {
            const res = await saveTaxRecord({
                id: recordForm.id || undefined,
                schoolId: school.id,
                tax_date: recordForm.tax_date,
                cert_no: recordForm.cert_no,
                form_type: recordForm.form_type,
                voucher_no: recordForm.voucher_no,
                payee_name: recordForm.payee_name,
                payee_tax_id: recordForm.payee_tax_id,
                payee_address: recordForm.payee_address,
                purchase_description: recordForm.purchase_description,
                fund_type: recordForm.fund_type,
                base_amount: Number(recordForm.base_amount) || 0,
                tax_amount: Number(recordForm.tax_amount) || 0,
                rd_receipt_no: recordForm.rd_receipt_no
            })
            if (res.success) {
                setIsRecordModalOpen(false)
                await loadSetup(true)
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกรายการได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsSavingRecord(false)
        }
    }

    const handleDeleteTaxRecord = async (rec: any) => {
        if (!confirm(`ยืนยันลบรายการ ${rec.cert_no} (${rec.payee_name}) ใช่หรือไม่?`)) return
        const res = await deleteTaxRecord(rec.id)
        if (res.success) {
            setSelectedRecordIds(prev => prev.filter(id => id !== rec.id))
            await loadSetup(true)
        } else {
            const errMsg = 'error' in res ? res.error : 'ไม่สามารถลบรายการได้'
            alert(errMsg)
        }
    }

    const handleResetNewMemo = async () => {
        const todayStr = toTodayYMD()
        setEditingMemoId(null)
        setEditingMemoStatus('DRAFT')
        setMemoDate(todayStr)
        setRemitDate(todayStr)
        setRdReceiptNo('')
        setSelectedRecordIds([])
        const subId = originSubdepartmentId || setup?.defaultSubdepartmentId || ''
        if (subId) {
            setOriginSubdepartmentId(subId)
            await refreshAutoDocNo(subId, todayStr)
        } else {
            setMemoNo('')
        }
    }

    const handleLoadHistoryMemo = (rec: any) => {
        const md = rec.memo_data || {}
        setEditingMemoId(rec.id)
        setEditingMemoStatus(rec.status === 'POSTED' ? 'POSTED' : 'DRAFT')
        setOriginSubdepartmentId(md.origin_subdepartment_id || setup?.defaultSubdepartmentId || '')
        setMemoNo(rec.memo_no || '')
        setMemoDate(rec.memo_date || toTodayYMD())
        setRemitDate(md.remit_date || rec.memo_date || toTodayYMD())
        setRdReceiptNo(md.rd_receipt_no || '')
        setPayChannel(md.pay_channel === 'BANK' ? 'BANK' : 'CASH')
        if (md.bank_account_id) setBankAccountId(md.bank_account_id)
        if (md.ledger_fund_type) setLedgerFundType(md.ledger_fund_type)
        setSelectedRecordIds(Array.isArray(md.record_ids) ? md.record_ids : [])
        if (md.signatories) setSignatories(prev => ({ ...prev, ...md.signatories }))
        if (md.show_detail_in_memo !== undefined) setShowDetailInMemo(Boolean(md.show_detail_in_memo))
        setPrintMode('MEMO')
    }

    const handleSaveMemoDraft = async () => {
        if (!school?.id) return
        setIsSavingMemo(true)
        try {
            const res = await saveTaxRemitMemo({
                id: editingMemoId || undefined,
                schoolId: school.id,
                origin_subdepartment_id: originSubdepartmentId || undefined,
                memo_no: memoNo,
                memo_date: memoDate,
                remit_date: remitDate,
                rd_receipt_no: rdReceiptNo,
                pay_channel: payChannel,
                bank_account_id: payChannel === 'BANK' ? bankAccountId : undefined,
                ledger_fund_type: ledgerFundType,
                record_ids: selectedRecordIds,
                signatories,
                show_detail_in_memo: showDetailInMemo
            })
            if (res.success && 'record' in res && res.record) {
                const record = res.record
                setEditingMemoId(record.id)
                setEditingMemoStatus(record.status === 'POSTED' ? 'POSTED' : 'DRAFT')
                if (record.memo_no) setMemoNo(record.memo_no)
                await loadSetup(true)
                alert(
                    record.status === 'POSTED'
                        ? 'อัปเดตบันทึกนำส่งภาษีและซิงก์บัญชี + รายงานเรียบร้อยแล้ว'
                        : 'บันทึกร่างขออนุมัตินำส่งภาษีเรียบร้อยแล้ว'
                )
            } else {
                const errMsg = 'error' in res ? res.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
            }
        } finally {
            setIsSavingMemo(false)
        }
    }

    const handlePostTaxRemittance = async () => {
        if (!school?.id) return
        if (selectedRecordIds.length === 0) return alert('กรุณาติ๊กเลือกรายการภาษีที่ต้องการนำส่งอย่างน้อย 1 รายการ')
        if (!confirm(`ยืนยันนำส่งภาษีจำนวน ${selectedRecordIds.length} รายการ รวม ${fmtAmt(selectedTaxTotal)} บาท และลงบัญชีจ่าย + อัปเดตทะเบียนอัตโนมัติใช่หรือไม่?`)) return

        setIsPosting(true)
        try {
            const saveRes = await saveTaxRemitMemo({
                id: editingMemoId || undefined,
                schoolId: school.id,
                origin_subdepartment_id: originSubdepartmentId || undefined,
                memo_no: memoNo,
                memo_date: memoDate,
                remit_date: remitDate,
                rd_receipt_no: rdReceiptNo,
                pay_channel: payChannel,
                bank_account_id: payChannel === 'BANK' ? bankAccountId : undefined,
                ledger_fund_type: ledgerFundType,
                record_ids: selectedRecordIds,
                signatories,
                show_detail_in_memo: showDetailInMemo
            })
            if (!saveRes.success || !('record' in saveRes) || !saveRes.record) {
                const errMsg = 'error' in saveRes ? saveRes.error : 'ไม่สามารถบันทึกข้อมูลได้'
                alert('บันทึกไม่สำเร็จ: ' + errMsg)
                return
            }

            const record = saveRes.record
            const targetId = record.id
            setEditingMemoId(targetId)
            if (record.memo_no) setMemoNo(record.memo_no)

            const postRes = await postTaxRemittanceToLedger(targetId)
            if (postRes.success) {
                const remittedCount = 'remittedCount' in postRes && typeof postRes.remittedCount === 'number'
                    ? postRes.remittedCount
                    : selectedRecordIds.length
                const totalTax = 'totalTax' in postRes && typeof postRes.totalTax === 'number'
                    ? postRes.totalTax
                    : selectedTaxTotal
                setEditingMemoStatus('POSTED')
                await loadSetup(true)
                alert(`ยืนยันนำส่งภาษี ${remittedCount} รายการ (${fmtAmt(totalTax)} บาท) ลงบัญชีและอัปเดตรายงานประจำวันเรียบร้อยแล้ว`)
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
                ? 'บันทึกนี้ลงบัญชีนำส่งไปแล้ว การลบจะคืนสถานะรายการภาษีทั้งหมดเป็น "รอนำส่ง" ลบรายการจ่ายที่ผูกไว้ และคำนวณรายงานประจำวันใหม่ ยืนยันหรือไม่?'
                : 'ยืนยันลบบันทึกขออนุมัตินำส่งภาษีฉบับนี้ใช่หรือไม่?'
        if (!confirm(msg)) return

        const res = await deleteTaxRemitMemo(rec.id)
        if (res.success) {
            if (editingMemoId === rec.id) await handleResetNewMemo()
            else await loadSetup(true)
        } else {
            const errMsg = 'error' in res ? res.error : 'ไม่สามารถลบข้อมูลได้'
            alert('ลบไม่สำเร็จ: ' + errMsg)
        }
    }

    const handleExportCsv = () => {
        const headers = ['วันที่หักภาษี', 'เลขที่หนังสือรับรอง', 'แบบภาษี', 'เลขที่ฎีกา', 'ชื่อผู้ขาย/ผู้รับจ้าง', 'เลขผู้เสียภาษี', 'รายการซื้อ/จ้าง', 'ประเภทเงิน', 'ฐานเงิน', 'ภาษีที่หัก', 'สถานะ', 'วันที่นำส่ง', 'เลขที่บันทึกนำส่ง', 'เลขที่ใบเสร็จสรรพากร']
        const rows = filteredRecords.map(r => [
            r.tax_date || '',
            r.cert_no || '',
            r.form_type || '',
            r.voucher_no || '',
            r.payee_name || '',
            r.payee_tax_id || '',
            r.purchase_description || '',
            r.fund_type || '',
            Number(r.base_amount || 0).toFixed(2),
            Number(r.tax_amount || 0).toFixed(2),
            r.status === 'REMITTED' ? 'นำส่งแล้ว' : 'รอนำส่ง',
            r.remit_date || '',
            r.remit_memo_no || '',
            r.rd_receipt_no || ''
        ])
        const csv = '\uFEFF' + [headers, ...rows].map(line => line.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `ทะเบียนหักภาษี_${filterFY === 'ALL' ? 'ทั้งหมด' : filterFY}.csv`
        a.click()
        URL.revokeObjectURL(url)
    }

    const triggerPrint = (mode: 'MEMO' | 'REGISTRY') => {
        setPrintMode(mode)
        setTimeout(() => window.print(), 120)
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

    const memoPageStyle = {
        fontFamily: docFont,
        paddingTop: '22mm',
        paddingBottom: '18mm',
        paddingLeft: '28mm',
        paddingRight: '20mm',
        fontSize: '15pt',
        lineHeight: 1.24
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดทะเบียนหนังสือรับรองการหักภาษี ณ ที่จ่าย...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= แผงควบคุม (ซ่อนตอนพิมพ์) ================= */}
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>

            <div className="max-w-[1480px] mx-auto space-y-4 mb-6 print:hidden">
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Receipt className="w-5 h-5" /> ทะเบียนหนังสือรับรองการหักภาษี ณ ที่จ่าย &amp; บันทึกนำส่งสรรพากร
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            คุมทะเบียนหักภาษี 11 คอลัมน์ ติ๊กเลือกรวมรายการออกบันทึกข้อความขออนุมัตินำส่ง พร้อมอัปเดตวันนำส่งและลงบัญชีจ่ายอัตโนมัติ
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <button
                            type="button"
                            disabled={isSyncing}
                            onClick={handleSyncFromLedger}
                            className="px-3 py-2 bg-amber-600 hover:bg-amber-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                            ดึงจากสมุดบัญชี{setup?.unsyncedLedgerCount > 0 ? ` (${setup.unsyncedLedgerCount} ใหม่)` : ''}
                        </button>
                        <button
                            type="button"
                            onClick={openAddRecordModal}
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <Plus className="w-4 h-4" /> เพิ่มรายการหักภาษี
                        </button>
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <Download className="w-3.5 h-3.5" /> ส่งออก CSV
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
                            onClick={() => triggerPrint('REGISTRY')}
                            className="px-3 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg font-bold flex items-center gap-1"
                        >
                            <Table2 className="w-3.5 h-3.5" /> พิมพ์ทะเบียน (แนวนอน)
                        </button>
                        <button
                            type="button"
                            disabled={selectedRecords.length === 0}
                            onClick={() => triggerPrint('MEMO')}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                        >
                            <Printer className="w-4 h-4" /> พิมพ์บันทึกนำส่ง (A4)
                        </button>
                    </div>
                </div>

                {/* แจ้งเตือน Error / Warning ฐานข้อมูล */}
                {(setupError || (setup?.warnings && setup.warnings.length > 0)) && (
                    <div className="bg-red-950/70 border border-red-500 rounded-xl px-4 py-3 text-xs text-red-200 space-y-1">
                        {setupError && <div className="font-bold">โหลดข้อมูลไม่สำเร็จ: {setupError}</div>}
                        {(setup?.warnings || []).map((w: string, i: number) => (
                            <div key={i}>• แจ้งเตือนตาราง: {w}</div>
                        ))}
                    </div>
                )}

                {/* การ์ดสรุปสถานะภาษี */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-3.5">
                        <div className="text-gray-300">ภาษีค้างนำส่ง (ตามตัวกรอง)</div>
                        <div className="text-xl font-mono font-bold text-amber-300 mt-0.5">{fmtAmt(summaryStats.pendingAmount)} ฿</div>
                        <div className="text-[11px] text-gray-400">จำนวน {summaryStats.pendingCount} ใบ</div>
                    </div>
                    <div className="bg-[#002B49] border border-emerald-500/50 rounded-xl p-3.5">
                        <div className="text-gray-300">นำส่งสรรพากรแล้ว</div>
                        <div className="text-xl font-mono font-bold text-[#98FB98] mt-0.5">{fmtAmt(summaryStats.remittedAmount)} ฿</div>
                        <div className="text-[11px] text-gray-400">จำนวน {summaryStats.remittedCount} ใบ</div>
                    </div>
                    <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-3.5">
                        <div className="text-gray-300">ติ๊กเลือกเพื่อนำส่งครั้งนี้</div>
                        <div className="text-xl font-mono font-bold text-teal-300 mt-0.5">{fmtAmt(selectedTaxTotal)} ฿</div>
                        <div className="text-[11px] text-gray-400">เลือกแล้ว {selectedRecords.length} รายการ</div>
                    </div>
                    <div className={`bg-[#002B49] border rounded-xl p-3.5 ${summaryStats.overdueCount > 0 ? 'border-red-500 bg-red-950/30' : 'border-gray-700'}`}>
                        <div className="text-gray-300">ค้างนำส่งจากเดือนก่อนหน้า</div>
                        <div className={`text-xl font-mono font-bold mt-0.5 ${summaryStats.overdueCount > 0 ? 'text-red-300' : 'text-gray-400'}`}>
                            {summaryStats.overdueCount} รายการ
                        </div>
                        <div className="text-[11px] text-gray-400">ควรนำส่งภายในวันที่ 7/15 ของเดือนถัดไป</div>
                    </div>
                </div>

                {/* ================= ตารางทะเบียนหนังสือรับรองการหักภาษี 11 คอลัมน์ ================= */}
                <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                            <Table2 className="w-4 h-4" /> ทะเบียนหนังสือรับรองการหักภาษี ณ ที่จ่าย (11 คอลัมน์)
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2" />
                                <input
                                    type="text"
                                    value={searchText}
                                    onChange={e => setSearchText(e.target.value)}
                                    placeholder="ค้นหาเลข ภ / ร้าน / ฎีกา..."
                                    className="bg-[#0B1528] border border-gray-600 rounded-lg pl-8 pr-3 py-1.5 text-white w-48"
                                />
                            </div>
                            <select value={filterFY} onChange={e => setFilterFY(e.target.value)} className="bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white">
                                <option value="ALL">ทุกปีงบประมาณ</option>
                                {fiscalYears.map(fy => <option key={fy} value={String(fy)}>ปีงบฯ {fy}</option>)}
                            </select>
                            <select value={filterFormType} onChange={e => setFilterFormType(e.target.value)} className="bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white">
                                <option value="ALL">ทุกแบบภาษี</option>
                                <option value="ภ.ง.ด.1">ภ.ง.ด.1</option>
                                <option value="ภ.ง.ด.3">ภ.ง.ด.3</option>
                                <option value="ภ.ง.ด.53">ภ.ง.ด.53</option>
                            </select>
                            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value as any)} className="bg-[#0B1528] border border-gray-600 rounded-lg px-2.5 py-1.5 text-white">
                                <option value="ALL">ทุกสถานะ</option>
                                <option value="PENDING">รอนำส่ง</option>
                                <option value="REMITTED">นำส่งแล้ว</option>
                            </select>
                            <button
                                type="button"
                                onClick={selectAllPendingVisible}
                                className="px-3 py-1.5 bg-teal-800 hover:bg-teal-700 rounded-lg font-bold text-white"
                            >
                                ติ๊กเลือกรอนำส่งทั้งหมด
                            </button>
                        </div>
                    </div>

                    <div className="overflow-x-auto bg-[#0B1528] rounded-lg border border-gray-700">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-[#001f3f] text-teal-300 border-b border-gray-700 text-[11px] whitespace-nowrap">
                                    <th className="p-2 text-center w-9">เลือก</th>
                                    <th className="p-2">1. วันที่หักภาษี</th>
                                    <th className="p-2">2. เลขที่ฯ</th>
                                    <th className="p-2 text-center">3. แบบ</th>
                                    <th className="p-2 text-center">4. ฎีกา/บจ.</th>
                                    <th className="p-2 min-w-[150px]">5. ผู้ขาย/ผู้รับจ้าง</th>
                                    <th className="p-2 min-w-[160px]">6. รายการซื้อ/จ้าง</th>
                                    <th className="p-2 min-w-[120px]">7. ประเภทเงิน</th>
                                    <th className="p-2 text-right">8. ฐานเงิน</th>
                                    <th className="p-2 text-right">9. ภาษีที่หัก</th>
                                    <th className="p-2 text-center">10. สถานะ/วันนำส่ง</th>
                                    <th className="p-2">11. บันทึก/ใบเสร็จ</th>
                                    <th className="p-2 text-center w-16">จัดการ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-800 text-xs">
                                {filteredRecords.length === 0 ? (
                                    <tr>
                                        <td colSpan={13} className="p-6 text-center text-gray-400">
                                            ยังไม่มีรายการหักภาษี — กด <strong>&quot;ดึงจากสมุดบัญชี&quot;</strong> หรือ <strong>&quot;+ เพิ่มรายการหักภาษี&quot;</strong> ด้านบน
                                        </td>
                                    </tr>
                                ) : (
                                    filteredRecords.map(rec => {
                                        const isSelected = selectedRecordIds.includes(rec.id)
                                        const lockedByOtherMemo = rec.status === 'REMITTED' && rec.remit_memo_id && rec.remit_memo_id !== editingMemoId
                                        const overdue = isPriorMonthPending(rec.tax_date, rec.status)

                                        return (
                                            <tr key={rec.id} className={`hover:bg-[#002B49]/60 ${isSelected ? 'bg-teal-950/50' : ''}`}>
                                                <td className="p-2 text-center">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        disabled={Boolean(lockedByOtherMemo)}
                                                        onChange={() => toggleRecordSelect(rec)}
                                                        className="accent-teal-400 w-4 h-4 cursor-pointer disabled:opacity-30"
                                                    />
                                                </td>
                                                <td className="p-2 whitespace-nowrap text-gray-300">{toThaiShortDate(rec.tax_date)}</td>
                                                <td className="p-2 whitespace-nowrap font-mono font-bold text-amber-300">{rec.cert_no}</td>
                                                <td className="p-2 text-center whitespace-nowrap">
                                                    <span className="px-1.5 py-0.5 rounded bg-gray-800 border border-gray-600 text-[10px]">
                                                        {rec.form_type}
                                                    </span>
                                                </td>
                                                <td className="p-2 text-center whitespace-nowrap font-mono text-gray-300">{rec.voucher_no || '-'}</td>
                                                <td className="p-2 text-white font-medium">
                                                    <div>{rec.payee_name}</div>
                                                    {rec.payee_tax_id && <div className="text-[10px] text-gray-400 font-mono">TIN: {rec.payee_tax_id}</div>}
                                                </td>
                                                <td className="p-2 text-gray-300">{rec.purchase_description || '-'}</td>
                                                <td className="p-2 text-teal-200 text-[11px]">{rec.fund_type}</td>
                                                <td className="p-2 text-right font-mono text-gray-300">{fmtAmt(rec.base_amount)}</td>
                                                <td className="p-2 text-right font-mono font-bold text-[#98FB98]">{fmtAmt(rec.tax_amount)}</td>
                                                <td className="p-2 text-center whitespace-nowrap">
                                                    {rec.status === 'REMITTED' ? (
                                                        <span className="px-2 py-0.5 rounded bg-emerald-900/70 border border-emerald-500/50 text-emerald-300 text-[10px] font-bold">
                                                            นำส่ง {toThaiShortDate(rec.remit_date)}
                                                        </span>
                                                    ) : overdue ? (
                                                        <span className="px-2 py-0.5 rounded bg-red-900/80 border border-red-500 text-red-200 text-[10px] font-bold inline-flex items-center gap-0.5">
                                                            <AlertTriangle className="w-3 h-3" /> รอนำส่ง (ข้ามเดือน)
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-0.5 rounded bg-amber-900/60 border border-amber-500/50 text-amber-200 text-[10px] font-bold">
                                                            รอนำส่ง
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="p-2 text-[11px] text-gray-300">
                                                    {rec.remit_memo_no && <div>บันทึก: {rec.remit_memo_no}</div>}
                                                    {rec.rd_receipt_no && <div className="text-teal-300">ใบเสร็จ: {rec.rd_receipt_no}</div>}
                                                    {!rec.remit_memo_no && !rec.rd_receipt_no && '-'}
                                                </td>
                                                <td className="p-2 text-center whitespace-nowrap">
                                                    <button type="button" onClick={() => openEditRecordModal(rec)} className="text-teal-300 hover:text-white p-1" title="แก้ไขรายการ">
                                                        <Edit3 className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button type="button" onClick={() => handleDeleteTaxRecord(rec)} className="text-red-400 hover:text-red-300 p-1" title="ลบรายการ">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* ================= ตั้งค่าบันทึกข้อความขออนุมัตินำส่ง + ประวัติ ================= */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                    {/* ฝั่งซ้าย (8 คอลัมน์) */}
                    <div className="lg:col-span-8 bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-4">
                        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-gray-700 pb-2">
                            <div className="font-bold text-sm text-[#98FB98] flex items-center gap-1.5">
                                <FileText className="w-4 h-4" /> ตั้งค่าบันทึกข้อความขออนุมัตินำส่งภาษี &amp; ลงบัญชีจ่าย
                            </div>
                            <button
                                type="button"
                                onClick={handleResetNewMemo}
                                className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1"
                            >
                                <Plus className="w-3.5 h-3.5" /> สร้างบันทึกฉบับใหม่
                            </button>
                        </div>

                        {/* หัวหนังสือ + วันที่ + ช่องทางนำส่ง */}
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
                                    <input type="text" value={memoNo} onChange={e => setMemoNo(e.target.value)} placeholder={`งปม. ......./${memoYearBE}`} className="w-full bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-white font-bold" />
                                    {originSubdepartmentId && (
                                        <button type="button" onClick={() => refreshAutoDocNo(originSubdepartmentId, memoDate)} className="px-2 bg-[#0B1528] hover:bg-teal-800 border border-teal-500/50 rounded text-teal-300" title="ดึงเลขถัดไป">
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
                                <label className="text-emerald-300 font-bold block mb-1">วันที่นำส่งสรรพากรจริง</label>
                                <input type="date" value={remitDate} onChange={e => setRemitDate(e.target.value)} className="w-full bg-[#0B1528] border border-emerald-500/60 rounded px-2 py-1.5 text-emerald-200 font-bold" />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ช่องทางจ่ายนำส่ง (ลงบัญชี)</label>
                                <select value={payChannel} onChange={e => setPayChannel(e.target.value as 'CASH' | 'BANK')} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                    <option value="CASH">จ่ายเงินสด</option>
                                    <option value="BANK">โอน/จ่ายจากบัญชีธนาคาร</option>
                                </select>
                            </div>
                            {payChannel === 'BANK' && (
                                <div>
                                    <label className="text-gray-300 block mb-1">บัญชีธนาคารที่ตัดจ่าย</label>
                                    <select value={bankAccountId} onChange={e => setBankAccountId(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white">
                                        {bankAccounts.map((b: any) => (
                                            <option key={b.id} value={b.id}>{b.alias_name} ({b.account_code})</option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div>
                                <label className="text-gray-300 block mb-1">หมวดเงินในสมุดบัญชี</label>
                                <select value={ledgerFundType} onChange={e => setLedgerFundType(e.target.value)} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-teal-200">
                                    <option value="เงินภาษีหัก ณ ที่จ่าย">เงินภาษีหัก ณ ที่จ่าย</option>
                                    {allFundTypes.filter(f => f !== 'เงินภาษีหัก ณ ที่จ่าย').map(ft => (
                                        <option key={ft} value={ft}>{ft}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">เลขที่ใบเสร็จสรรพากร (ถ้ามี)</label>
                                <input type="text" value={rdReceiptNo} onChange={e => setRdReceiptNo(e.target.value)} placeholder="กรอกหลังชำระแล้วได้" className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white" />
                            </div>
                        </div>

                        {/* จัดการวันที่ลงนาม & ตัวเลือกแสดงรายละเอียด */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-700/80">
                            <span className="text-teal-300 font-bold">วันที่ลงนาม:</span>
                            <button type="button" onClick={() => applyDateMode('SEMI_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'SEMI_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                กึ่งอัตโนมัติ (........ / เดือน / ปี)
                            </button>
                            <button type="button" onClick={() => applyDateMode('FULL_AUTO')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'FULL_AUTO' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                เติมวันที่เต็ม
                            </button>
                            <button type="button" onClick={() => applyDateMode('BLANK')} className={`px-2.5 py-1 rounded border font-bold ${dateMode === 'BLANK' ? 'bg-teal-600 border-teal-300' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}>
                                เว้นจุดประ
                            </button>
                            <label className="flex items-center gap-1.5 ml-auto cursor-pointer select-none">
                                <input type="checkbox" checked={showDetailInMemo} onChange={e => setShowDetailInMemo(e.target.checked)} className="accent-teal-400" />
                                <span className="text-gray-200">แสดงแบบภาษีและรายการซื้อจ้างในบันทึก</span>
                            </label>
                        </div>

                        {/* สายผู้ลงนาม (รองรับ ผอ. และ รอง ผอ. รักษาราชการแทน) */}
                        <div className="pt-2 border-t border-gray-700/80 space-y-2.5">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-teal-300 flex items-center gap-1.5"><Users className="w-4 h-4" /> สายผู้ลงนามอนุมัติ</div>
                                <div className="flex gap-2">
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded px-2 py-1 cursor-pointer">
                                        <input type="checkbox" checked={signatories.show_budget_head} onChange={e => updateSignatories({ show_budget_head: e.target.checked })} className="accent-teal-400" />
                                        <span>แสดงหัวหน้ากลุ่มงบฯ</span>
                                    </label>
                                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded px-2 py-1 cursor-pointer">
                                        <input type="checkbox" checked={signatories.show_deputy} onChange={e => updateSignatories({ show_deputy: e.target.checked })} className="accent-teal-400" />
                                        <span>แสดงรอง ผอ.</span>
                                    </label>
                                </div>
                            </div>

                            <datalist id="tax-emp-list">
                                {candidates.map(c => (
                                    <option key={c.id} value={c.fullName}>{c.position ? `${c.fullName} (${c.position})` : c.fullName}</option>
                                ))}
                            </datalist>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="text-gray-300 block mb-0.5">เจ้าหน้าที่การเงิน</label>
                                    <input type="text" list="tax-emp-list" value={signatories.finance_officer_name} onChange={e => updateSignatories({ finance_officer_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-0.5">ตำแหน่งเจ้าหน้าที่การเงิน</label>
                                    <input type="text" value={signatories.finance_officer_position} onChange={e => updateSignatories({ finance_officer_position: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                </div>

                                {signatories.show_budget_head && (
                                    <div>
                                        <label className="text-gray-300 block mb-0.5">หัวหน้ากลุ่มบริหารงบประมาณ</label>
                                        <input type="text" list="tax-emp-list" value={signatories.budget_head_name} onChange={e => updateSignatories({ budget_head_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                                    </div>
                                )}
                                {signatories.show_deputy && (
                                    <div>
                                        <label className="text-gray-300 block mb-0.5">รองผู้อำนวยการโรงเรียน</label>
                                        <input type="text" list="tax-emp-list" value={signatories.deputy_name} onChange={e => updateSignatories({ deputy_name: e.target.value })} className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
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
                                    <input type="text" list="tax-emp-list" value={signatories.approver_name} onChange={e => updateSignatories({ approver_name: e.target.value })} className="w-full bg-[#0B1528] border border-amber-500/60 rounded px-2.5 py-1.5 text-white font-bold" />
                                </div>
                            </div>

                            {isDeputySameAsActing && (
                                <div className="text-[11px] text-amber-300 bg-amber-950/50 border border-amber-500/40 rounded px-3 py-1.5">
                                    * ซ่อนช่องรองผู้อำนวยการด้านซ้ายอัตโนมัติ เนื่องจากเป็นบุคคลเดียวกับผู้ลงนามรักษาราชการแทน
                                </div>
                            )}

                            <div className="flex flex-wrap justify-between items-center gap-2 pt-3 border-t border-gray-700">
                                <div>
                                    สถานะบันทึก:{' '}
                                    <span className={`px-2 py-0.5 rounded font-bold ${editingMemoStatus === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>
                                        {editingMemoStatus === 'POSTED' ? 'นำส่งและลงบัญชีแล้ว' : 'ฉบับร่าง / รออนุมัติ'}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        disabled={isSavingMemo || selectedRecords.length === 0}
                                        onClick={handleSaveMemoDraft}
                                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50"
                                    >
                                        <Save className="w-4 h-4" /> {editingMemoStatus === 'POSTED' ? 'บันทึกแก้ไข + ซิงก์บัญชี' : 'บันทึกร่าง'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={isPosting || selectedRecords.length === 0}
                                        onClick={handlePostTaxRemittance}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 shadow disabled:opacity-50"
                                    >
                                        <Send className="w-4 h-4" /> ยืนยันนำส่งภาษี + ลงบัญชีจ่ายอัตโนมัติ
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ฝั่งขวา (4 คอลัมน์): ประวัติบันทึกนำส่งภาษี */}
                    <div className="lg:col-span-4 bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                        <div className="font-bold text-sm text-teal-300 flex items-center gap-1.5">
                            <History className="w-4 h-4" /> ประวัติบันทึกขออนุมัตินำส่งภาษี ({history.length})
                        </div>
                        {history.length === 0 ? (
                            <div className="text-center text-gray-400 py-8">ยังไม่มีประวัติบันทึกขออนุมัตินำส่งภาษี</div>
                        ) : (
                            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                                {history.map(rec => (
                                    <div key={rec.id} className={`p-3 rounded-lg border bg-[#0B1528] space-y-1.5 ${editingMemoId === rec.id ? 'border-teal-400' : 'border-gray-700'}`}>
                                        <div className="flex justify-between items-start gap-2">
                                            <div>
                                                <div className="font-bold text-white">
                                                    {toThaiShortDate(rec.memo_date)}
                                                    {rec.memo_no ? ` • ${rec.memo_no}` : ''}
                                                </div>
                                                <div className="text-[11px] font-mono text-[#98FB98]">
                                                    {fmtAmt(rec.total_amount)} บาท ({rec.memo_data?.record_ids?.length || 0} รายการ)
                                                </div>
                                                {rec.memo_data?.rd_receipt_no && (
                                                    <div className="text-[10px] text-teal-300">ใบเสร็จ: {rec.memo_data.rd_receipt_no}</div>
                                                )}
                                            </div>
                                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${rec.status === 'POSTED' ? 'bg-emerald-900/80 text-emerald-300' : 'bg-amber-900/70 text-amber-200'}`}>
                                                {rec.status === 'POSTED' ? 'นำส่งแล้ว' : 'ร่าง'}
                                            </span>
                                        </div>
                                        <div className="flex justify-end gap-1.5">
                                            <button type="button" onClick={() => handleLoadHistoryMemo(rec)} className="px-2.5 py-1 bg-teal-800 hover:bg-teal-700 rounded font-bold text-white text-[11px] flex items-center gap-1">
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

            {/* ================= โหมดพิมพ์ที่ 1: บันทึกข้อความขออนุมัตินำส่งภาษี (A4 แนวตั้ง) ================= */}
            <div className={printMode === 'MEMO' ? 'block' : 'hidden print:hidden'}>
                <div className="bg-white text-black w-full max-w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={memoPageStyle}>
                    {/* ตราครุฑ 1.5 ซม. + บันทึกข้อความ 29pt */}
                    <div className="relative flex items-end mb-2" style={{ height: '1.5cm' }}>
                        <div className="absolute left-0 bottom-0">
                            <img src="/krut.png" alt="ตราครุฑ" style={{ height: '1.5cm', width: 'auto', objectFit: 'contain' }} />
                        </div>
                        <div className="w-full text-center">
                            <h1 className="font-bold leading-none" style={{ fontSize: '29pt', marginBottom: '-4px' }}>บันทึกข้อความ</h1>
                        </div>
                    </div>

                    {/* ส่วนหัวสารบรรณ */}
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
                            ขออนุมัตินำส่งเงินภาษีหัก ณ ที่จ่าย
                        </div>
                        <div>
                            <span className="font-bold text-[18pt] mr-3">เรียน</span>
                            {directorSchoolTitle}
                        </div>
                    </div>

                    {/* เนื้อหาบันทึกข้อความ */}
                    <div className="text-justify mb-3" style={{ textIndent: '2.5cm' }}>
                        ด้วยงานการเงิน กลุ่มบริหารงบประมาณ ได้ตรวจสอบเงินภาษีหัก ณ ที่จ่าย ที่หักไว้ตามประมวลรัษฎากร มาตรา 50 ทวิ
                        ที่พึงนำส่งสำนักงานสรรพากรพื้นที่ พบว่ามีจำนวน {selectedRecords.length} รายการ ดังต่อไปนี้
                    </div>

                    {selectedRecords.length === 0 ? (
                        <div className="border border-dashed border-gray-400 py-6 text-center text-gray-500 text-[13pt] my-4">
                            (กรุณาติ๊กเลือกรายการภาษีจากตารางทะเบียนด้านบน)
                        </div>
                    ) : (
                        <div className="space-y-1 mb-4" style={{ marginLeft: '2.5cm' }}>
                            {selectedRecords.map((r, idx) => (
                                <div key={r.id}>
                                    {idx + 1}. {r.cert_no} {r.payee_name}
                                    {showDetailInMemo && (
                                        <>
                                            {r.purchase_description ? ` (${r.purchase_description})` : ''}
                                            {r.form_type ? ` [${r.form_type}]` : ''}
                                        </>
                                    )}
                                    {' '}จำนวน {fmtAmt(r.tax_amount)} บาท
                                </div>
                            ))}
                            <div className="font-bold pt-2">
                                รวมเงินภาษีนำส่งครั้งนี้ทั้งสิ้นจำนวน {fmtAmt(selectedTaxTotal)} บาท ({toThaiBahtText(selectedTaxTotal)})
                            </div>
                        </div>
                    )}

                    <div className="mb-6" style={{ textIndent: '2.5cm' }}>
                        จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ
                    </div>

                    {/* เจ้าหน้าที่การเงิน (กึ่งกลางเยื้องขวาตามแบบราชการ) */}
                    <div className="flex justify-end pr-6 mb-8 break-inside-avoid">
                        <div className="text-center space-y-0.5 min-w-[250px]">
                            <div>........................................................</div>
                            <div>({signatories.finance_officer_name.trim() || '........................................................'})</div>
                            <div>{signatories.finance_officer_position.trim() || 'ครู/เจ้าหน้าที่การเงิน'}</div>
                            <div>{renderEditableDate('finance')}</div>
                        </div>
                    </div>

                    {/* กรณีแสดงหัวหน้ากลุ่มงบฯ เพิ่ม (แบบ 4 ตำแหน่ง) */}
                    {visibleShowBudgetHead && (
                        <div className="grid grid-cols-2 gap-6 mb-6 break-inside-avoid">
                            <div className="text-center space-y-0.5">
                                <div className="font-bold">{signatories.budget_head_comment}</div>
                                <div className="pt-3">........................................................</div>
                                <div>({signatories.budget_head_name.trim() || '........................................................'})</div>
                                <div>{signatories.budget_head_position}</div>
                                <div>{renderEditableDate('budget_head')}</div>
                            </div>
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

                    {/* แถวสุดท้าย: รอง ผอ. (ซ้าย กรณีแบบ 3 ตำแหน่ง) + อนุมัติ ผอ./รักษาราชการแทน (ขวา) */}
                    <div className={`grid gap-6 break-inside-avoid ${!visibleShowBudgetHead && visibleShowDeputy ? 'grid-cols-2 items-start' : 'grid-cols-1'}`}>
                        {!visibleShowBudgetHead && visibleShowDeputy && (
                            <div className="text-center space-y-0.5 pt-5">
                                <div>........................................................</div>
                                <div>({signatories.deputy_name.trim() || '........................................................'})</div>
                                <div>{signatories.deputy_position}</div>
                                <div>{renderEditableDate('deputy')}</div>
                            </div>
                        )}

                        <div className={`text-center space-y-0.5 ${!visibleShowBudgetHead && visibleShowDeputy ? '' : 'ml-auto min-w-[270px] pr-4'}`}>
                            <div className="font-bold text-[15.5pt] mb-3">อนุมัติ</div>
                            <div>........................................................</div>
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
            </div>

            {/* ================= โหมดพิมพ์ที่ 2: ทะเบียนหนังสือรับรองการหักภาษี 11 คอลัมน์ (A4 แนวนอน) ================= */}
            <div className={printMode === 'REGISTRY' ? 'block' : 'hidden print:hidden'}>
                <div
                    className="bg-white text-black w-full max-w-[297mm] min-h-[210mm] shadow-2xl mx-auto p-[12mm] print:shadow-none"
                    style={{ fontFamily: docFont, fontSize: '12.5pt', lineHeight: 1.2 }}
                >
                    <div className="text-center mb-3">
                        <div className="font-bold text-[17pt]">
                            ทะเบียนหนังสือรับรองการหักภาษี ณ ที่จ่าย {filterFY !== 'ALL' ? `ปีงบประมาณ ${filterFY}` : ''}
                        </div>
                        <div className="text-[14pt]">
                            {schoolDisplayName}{affiliation ? `  ${affiliation}` : ''}
                        </div>
                    </div>

                    <table className="w-full border-collapse border border-black text-[11.5pt]">
                        <thead>
                            <tr className="bg-gray-100 text-center font-bold">
                                <th className="border border-black p-1">วันที่</th>
                                <th className="border border-black p-1">เลขที่ฯ</th>
                                <th className="border border-black p-1">แบบ</th>
                                <th className="border border-black p-1">ฎีกา</th>
                                <th className="border border-black p-1">ผู้ขาย / ผู้รับจ้าง</th>
                                <th className="border border-black p-1">รายการซื้อ / จ้าง</th>
                                <th className="border border-black p-1">ประเภทเงิน</th>
                                <th className="border border-black p-1">ฐานเงิน</th>
                                <th className="border border-black p-1">ภาษีที่หัก</th>
                                <th className="border border-black p-1">วันที่นำส่ง</th>
                                <th className="border border-black p-1">บันทึก/ใบเสร็จ</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRecords.map(r => (
                                <tr key={r.id}>
                                    <td className="border border-black p-1 text-center whitespace-nowrap">{toThaiShortDate(r.tax_date)}</td>
                                    <td className="border border-black p-1 text-center whitespace-nowrap">{r.cert_no}</td>
                                    <td className="border border-black p-1 text-center whitespace-nowrap">{r.form_type}</td>
                                    <td className="border border-black p-1 text-center whitespace-nowrap">{r.voucher_no || '-'}</td>
                                    <td className="border border-black p-1">{r.payee_name}</td>
                                    <td className="border border-black p-1">{r.purchase_description || '-'}</td>
                                    <td className="border border-black p-1">{r.fund_type}</td>
                                    <td className="border border-black p-1 text-right whitespace-nowrap">{fmtAmt(r.base_amount)}</td>
                                    <td className="border border-black p-1 text-right font-bold whitespace-nowrap">{fmtAmt(r.tax_amount)}</td>
                                    <td className="border border-black p-1 text-center whitespace-nowrap">
                                        {r.status === 'REMITTED' ? toThaiShortDate(r.remit_date) : 'รอนำส่ง'}
                                    </td>
                                    <td className="border border-black p-1 text-[10.5pt]">
                                        {[r.remit_memo_no, r.rd_receipt_no].filter(Boolean).join(' / ') || '-'}
                                    </td>
                                </tr>
                            ))}
                            <tr className="font-bold bg-gray-50">
                                <td colSpan={7} className="border border-black p-1.5 text-right">รวมทั้งหมด ({filteredRecords.length} รายการ)</td>
                                <td className="border border-black p-1.5 text-right">
                                    {fmtAmt(filteredRecords.reduce((s, r) => s + Number(r.base_amount || 0), 0))}
                                </td>
                                <td className="border border-black p-1.5 text-right">
                                    {fmtAmt(filteredRecords.reduce((s, r) => s + Number(r.tax_amount || 0), 0))}
                                </td>
                                <td colSpan={2} className="border border-black p-1.5 text-center">
                                    ค้างนำส่ง {fmtAmt(summaryStats.pendingAmount)} บาท
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ================= MODAL เพิ่ม / แก้ไขรายการหักภาษี ================= */}
            {isRecordModalOpen && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 print:hidden">
                    <div className="bg-[#002B49] border border-teal-500 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden text-xs">
                        <div className="px-5 py-3.5 bg-teal-800 flex justify-between items-center font-bold text-sm">
                            <span>{recordForm.id ? 'แก้ไขรายการในทะเบียนหักภาษี' : 'เพิ่มรายการหักภาษี ณ ที่จ่าย'}</span>
                            <button type="button" onClick={() => setIsRecordModalOpen(false)}><X className="w-5 h-5" /></button>
                        </div>

                        <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#0B1528]">
                            <div>
                                <label className="text-teal-300 block mb-1">วันที่หักภาษี *</label>
                                <input type="date" value={recordForm.tax_date} onChange={e => setRecordForm(p => ({ ...p, tax_date: e.target.value }))} className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-amber-300 block mb-1">เลขที่หนังสือรับรองฯ</label>
                                <input type="text" value={recordForm.cert_no} onChange={e => setRecordForm(p => ({ ...p, cert_no: e.target.value }))} placeholder="เว้นว่าง = รันอัตโนมัติ" className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-amber-200 font-mono" />
                            </div>
                            <div>
                                <label className="text-teal-300 block mb-1">แบบภาษี *</label>
                                <select value={recordForm.form_type} onChange={e => setRecordForm(p => ({ ...p, form_type: e.target.value as TaxFormType }))} className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white">
                                    <option value="ภ.ง.ด.3">ภ.ง.ด.3 (บุคคลธรรมดา/ร้านค้า)</option>
                                    <option value="ภ.ง.ด.53">ภ.ง.ด.53 (บริษัท/หจก./นิติบุคคล)</option>
                                    <option value="ภ.ง.ด.1">ภ.ง.ด.1 (ค่าจ้าง/วิทยากร)</option>
                                </select>
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-teal-300 block mb-1">ชื่อผู้ขาย / ผู้รับจ้าง (ผู้ถูกหัก) *</label>
                                <input type="text" value={recordForm.payee_name} onChange={e => setRecordForm(p => ({ ...p, payee_name: e.target.value }))} placeholder="เช่น ร้าน ก / บจก. ... / นาย..." className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">เลขที่ฎีกา / บจ.</label>
                                <input type="text" value={recordForm.voucher_no} onChange={e => setRecordForm(p => ({ ...p, voucher_no: e.target.value }))} placeholder="เช่น 76" className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white font-mono" />
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-gray-300 block mb-1">รายการซื้อ / จ้าง</label>
                                <input type="text" value={recordForm.purchase_description} onChange={e => setRecordForm(p => ({ ...p, purchase_description: e.target.value }))} placeholder="เช่น ซื้อวัสดุสำนักงาน, จ้างซ่อมเครื่องปรับอากาศ" className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ประเภทเงินที่จัดซื้อจัดจ้าง</label>
                                <select value={recordForm.fund_type} onChange={e => setRecordForm(p => ({ ...p, fund_type: e.target.value }))} className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-teal-200">
                                    {allFundTypes.map(ft => <option key={ft} value={ft}>{ft}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ฐานเงินที่จ่ายก่อนหักภาษี (฿)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={recordForm.base_amount}
                                    onChange={e => {
                                        const val = e.target.value
                                        const autoTax = Number(val) > 0 && !recordForm.tax_amount ? (Number(val) * 0.01).toFixed(2) : recordForm.tax_amount
                                        setRecordForm(p => ({ ...p, base_amount: val, tax_amount: autoTax }))
                                    }}
                                    className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-right font-mono text-white"
                                />
                            </div>
                            <div>
                                <label className="text-[#98FB98] font-bold block mb-1">ภาษีที่หัก (฿) *</label>
                                <input type="number" step="0.01" value={recordForm.tax_amount} onChange={e => setRecordForm(p => ({ ...p, tax_amount: e.target.value }))} className="w-full bg-[#002B49] border border-[#98FB98]/60 rounded px-2.5 py-1.5 text-right font-mono text-[#98FB98] font-bold" />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">เลขประจำตัวผู้เสียภาษี (13 หลัก)</label>
                                <input type="text" value={recordForm.payee_tax_id} onChange={e => setRecordForm(p => ({ ...p, payee_tax_id: e.target.value }))} placeholder="(ไม่บังคับ)" className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white font-mono" />
                            </div>

                            <div className="md:col-span-3">
                                <label className="text-gray-300 block mb-1">ที่อยู่ผู้ขาย/ผู้รับจ้าง (เผื่อพิมพ์ใบ ทวิ 50)</label>
                                <input type="text" value={recordForm.payee_address} onChange={e => setRecordForm(p => ({ ...p, payee_address: e.target.value }))} placeholder="(ไม่บังคับ)" className="w-full bg-[#002B49] border border-gray-600 rounded px-2.5 py-1.5 text-white" />
                            </div>
                        </div>

                        <div className="px-5 py-3 bg-[#001f3f] border-t border-gray-700 flex justify-end gap-2">
                            <button type="button" onClick={() => setIsRecordModalOpen(false)} className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold">
                                ยกเลิก
                            </button>
                            <button type="button" disabled={isSavingRecord} onClick={handleSaveTaxRecord} className="px-5 py-1.5 bg-emerald-600 hover:bg-emerald-500 rounded-lg font-bold flex items-center gap-1.5 disabled:opacity-50">
                                <CheckCircle2 className="w-4 h-4" /> บันทึกรายการ
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <style jsx global>{`
                @media print {
                    @page {
                        margin: 0;
                        size: ${printMode === 'REGISTRY' ? 'A4 landscape' : 'A4 portrait'};
                    }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}