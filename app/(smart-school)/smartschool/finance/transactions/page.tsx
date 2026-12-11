'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Save, Trash2, Landmark, FileText, Sparkles, RefreshCw, Plus, Building2, Briefcase,ArrowLeft,
    Layers, BookOpen, ClipboardCheck, Search, X, Lock, AlertCircle, FileSpreadsheet, GraduationCap
} from 'lucide-react'
import LoanSettlementQueueCard from './LoanSettlementQueueCard'
import {
    TRANS_TYPE_CONFIGS, SCHOOL_FUND_TYPES, EVIDENCE_OPTIONS,
    EXPENSE_CATEGORIES, PURPOSE_SUGGESTIONS, inferExpenseCategory, inferEvidence
} from './masterData'
import {
    getFinanceEntrySetup, getNextDocNo,
    saveFinancialTransaction, deleteFinancialTransaction, addSchoolCustomFundType
} from './actions'

const getLocalTodayYMD = () => {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    const d = match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
        : new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    const m = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    return `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear() + 543}`
}

export default function FinanceDataEntryPage() {
    const today = useMemo(() => getLocalTodayYMD(), [])
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [master, setMaster] = useState<any>(null)
    const [searchText, setSearchText] = useState('')
    const [linkedLoanLabel, setLinkedLoanLabel] = useState<string | null>(null)

    const [form, setForm] = useState({
        trans_date: today,
        trans_type: 'จ่ายเงินสด',
        sub_item: '',
        purpose: '',
        related_person: '',
        fund_type: 'เงินอุดหนุนรายหัว',
        amount: '',
        bank_account_id: '',
        evidence_type: 'ใบเสร็จรับเงิน',
        doc_no: '',
        expense_category: '',
        ref_request_no: '',
        voucher_no: '',
        wht_detail: '',
        wht_source_fund_type: 'เงินอุดหนุนรายหัว',
        wht_remit_date: '',
        ref_loan_id: null as string | null,
        ref_travel_id: null as string | null
    })

    const [showAddFund, setShowAddFund] = useState(false)
    const [newFundGroup, setNewFundGroup] = useState<'LOCAL_GOV' | 'SPECIAL_PROJECT'>('LOCAL_GOV')
    const [newFundName, setNewFundName] = useState('')

    const currentConfig = useMemo(
        () => TRANS_TYPE_CONFIGS.find(c => c.label === form.trans_type) || TRANS_TYPE_CONFIGS[0],
        [form.trans_type]
    )

    // ใช้ประเภทเงินที่โรงเรียนตั้งค่าไว้เป็นหลัก (fallback รวมกับมาตรฐานหากยังไม่ได้ตั้งค่าเต็มชุด)
    const allFundTypes = useMemo(() => {
        const customNames: string[] = (master?.customFundTypes || [])
            .map((c: any) => c.fund_name?.trim())
            .filter(Boolean)
        if (customNames.length >= 5 || customNames.includes('เงินอุดหนุนรายหัว')) {
            return Array.from(new Set(customNames))
        }
        return Array.from(new Set([...SCHOOL_FUND_TYPES, ...customNames]))
    }, [master?.customFundTypes])

    const bankAccountMap = useMemo(() => {
        const map = new Map<string, any>()
            ; (master?.bankAccounts || []).forEach((b: any) => map.set(b.id, b))
        return map
    }, [master?.bankAccounts])

    const filteredTransactions = useMemo(() => {
        const list: any[] = master?.transactions || []
        const q = searchText.trim().toLowerCase()
        if (!q) return list
        return list.filter(t =>
            [t.doc_no, t.trans_type, t.sub_item, t.purpose, t.related_person, t.fund_type, t.evidence_type]
                .filter(Boolean)
                .some(v => String(v).toLowerCase().includes(q))
        )
    }, [master?.transactions, searchText])

    const loadData = async () => {
        setIsLoading(true)
        try {
            const res = await getFinanceEntrySetup()
            if (res.success && res.data) {
                setMaster(res.data)
                if (!form.doc_no) {
                    const nextRes = await getNextDocNo(
                        res.data.school.id,
                        currentConfig.docPrefix,
                        form.trans_date,
                        form.evidence_type
                    )
                    if (nextRes.success && nextRes.docNo) {
                        setForm(p => ({ ...p, doc_no: p.doc_no || nextRes.docNo }))
                    }
                }
            }
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        loadData()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // เลือกบัญชีเงินฝากอัตโนมัติตามประเภทเงิน (เฉพาะรายการที่เกี่ยวกับธนาคาร)
    const autoMatchBank = (fundType: string, needsBank: boolean) => {
        if (!needsBank || !master?.bankAccounts) return ''
        const fundMeta = (master.customFundTypes || []).find((f: any) => f.fund_name === fundType)
        if (fundMeta?.default_bank_account_id) return fundMeta.default_bank_account_id
        const found = master.bankAccounts.find((b: any) => b.fund_type === fundType)
        return found ? found.id : ''
    }

    const refreshDocNo = async (prefix: string, dateStr: string, evidenceType: string) => {
        if (!master?.school?.id) return null
        const res = await getNextDocNo(master.school.id, prefix, dateStr, evidenceType)
        return res.success && res.docNo ? res.docNo : null
    }

    const handleDateChange = async (newDate: string) => {
        const prevYear = form.trans_date.slice(0, 7)
        const nextYear = newDate.slice(0, 7)
        let nextDoc = form.doc_no
        if (prevYear !== nextYear && !form.ref_loan_id) {
            const generated = await refreshDocNo(currentConfig.docPrefix, newDate, form.evidence_type)
            if (generated) nextDoc = generated
        }
        setForm(p => ({ ...p, trans_date: newDate, doc_no: nextDoc }))
    }

    const handleTransTypeChange = async (newType: string) => {
        const cfg = TRANS_TYPE_CONFIGS.find(c => c.label === newType) || TRANS_TYPE_CONFIGS[0]
        const bankId = autoMatchBank(form.fund_type, cfg.needsBank)
        const nextDoc = await refreshDocNo(cfg.docPrefix, form.trans_date, cfg.defaultEvidence)

        if (newType !== 'เปลี่ยนสภาพจ่ายเงินยืม') {
            setLinkedLoanLabel(null)
        }

        setForm(p => ({
            ...p,
            trans_type: newType,
            sub_item: '',
            evidence_type: cfg.defaultEvidence,
            doc_no: nextDoc || p.doc_no,
            bank_account_id: bankId,
            expense_category: cfg.category === 'PAYMENT' ? p.expense_category : '',
            ref_loan_id: newType === 'เปลี่ยนสภาพจ่ายเงินยืม' ? p.ref_loan_id : null,
            ref_travel_id: newType === 'เปลี่ยนสภาพจ่ายเงินยืม' ? p.ref_travel_id : null
        }))
    }

    const handleSubItemChange = async (val: string) => {
        const nextEv = inferEvidence(form.trans_type, val, currentConfig.defaultEvidence)
        const nextExpCat = currentConfig.category === 'PAYMENT' ? inferExpenseCategory(form.trans_type, val) : ''
        let nextDoc = form.doc_no

        if (nextEv !== form.evidence_type && !form.ref_loan_id) {
            const generated = await refreshDocNo(currentConfig.docPrefix, form.trans_date, nextEv)
            if (generated) nextDoc = generated
        }

        setForm(p => ({
            ...p,
            sub_item: val,
            evidence_type: nextEv,
            doc_no: nextDoc,
            expense_category: nextExpCat || p.expense_category
        }))
    }

    const handleFundTypeChange = (val: string) => {
        setForm(p => ({
            ...p,
            fund_type: val,
            bank_account_id: currentConfig.needsBank
                ? (autoMatchBank(val, true) || p.bank_account_id)
                : ''
        }))
    }

    const handleEvidenceChange = async (newEv: string) => {
        const generated = !form.ref_loan_id
            ? await refreshDocNo(currentConfig.docPrefix, form.trans_date, newEv)
            : null
        setForm(p => ({ ...p, evidence_type: newEv, doc_no: generated || p.doc_no }))
    }

    const handleAddCustomFund = async () => {
        if (!master?.school?.id || !newFundName.trim()) return
        const res = await addSchoolCustomFundType(master.school.id, newFundName.trim(), newFundGroup)
        if (res.success && res.data) {
            setForm(p => ({ ...p, fund_type: res.data.fund_name }))
            setNewFundName('')
            setShowAddFund(false)
            await loadData()
        } else {
            alert('เพิ่มประเภทเงินไม่สำเร็จ: ' + res.error)
        }
    }

    // ดึงข้อมูลจากคิวสัญญาเงินยืมรอจ่าย (1 คลิก)
    const fillFromLoan = (loan: any) => {
        const defaultSubItem =
            loan.loan_type === 'TRAVEL'
                ? 'คชจ.ไปราชการ'
                : 'คชจ.ดำเนินโครงการ/กิจกรรม'
        setLinkedLoanLabel(`${loan.loan_no} — ${loan.borrower_name}`)
        setForm(p => ({
            ...p,
            trans_type: 'เปลี่ยนสภาพจ่ายเงินยืม',
            sub_item: defaultSubItem,
            purpose: loan.purpose || '',
            related_person: loan.borrower_name || '',
            fund_type: loan.fund_type || 'เงินอุดหนุนรายหัว',
            amount: String(loan.loan_amount || ''),
            evidence_type: 'ใบสัญญาการยืม',
            doc_no: loan.loan_no || '',
            bank_account_id: '',
            expense_category: '',
            ref_loan_id: loan.id,
            ref_travel_id: loan.ref_travel_request_id || null
        }))
    }

    const clearLinkedLoan = async () => {
        setLinkedLoanLabel(null)
        const nextDoc = await refreshDocNo(currentConfig.docPrefix, form.trans_date, form.evidence_type)
        setForm(p => ({
            ...p,
            ref_loan_id: null,
            ref_travel_id: null,
            sub_item: '',
            purpose: '',
            related_person: '',
            amount: '',
            doc_no: nextDoc || ''
        }))
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!master?.school?.id) return

        if (!form.sub_item.trim() || Number(form.amount) <= 0) {
            alert('กรุณาระบุรายการย่อยและจำนวนเงินให้ครบถ้วน')
            return
        }

        if (currentConfig.needsBank && !form.bank_account_id) {
            alert('รายการนี้เกี่ยวข้องกับบัญชีเงินฝากธนาคาร กรุณาเลือกบัญชีเงินฝากในข้อ 7 ก่อนบันทึก')
            return
        }

        setIsSaving(true)
        try {
            const res = await saveFinancialTransaction({
                schoolId: master.school.id,
                ...form,
                bank_account_id: form.bank_account_id || null,
                trans_category: currentConfig.category,
                affects_cashbook: currentConfig.affectsCashbook
            })

            if (res.success) {
                const nextDoc = await refreshDocNo(currentConfig.docPrefix, form.trans_date, form.evidence_type)
                setLinkedLoanLabel(null)
                setForm(p => ({
                    ...p,
                    sub_item: '',
                    purpose: '',
                    related_person: '',
                    amount: '',
                    ref_request_no: '',
                    voucher_no: '',
                    wht_detail: '',
                    wht_remit_date: '',
                    ref_loan_id: null,
                    ref_travel_id: null,
                    doc_no: nextDoc || ''
                }))
                await loadData()
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    const handleDelete = async (tx: any) => {
        const warnMsg = tx.daily_report_id
            ? `รายการ "${tx.sub_item}" ถูกนำไปปิดรายงานเงินคงเหลือประจำวันแล้ว\nหากลบรายการนี้ กรุณาไปกดปุ่ม "คำนวณใหม่" ในหน้ารายงานประจำวันของวันที่ ${toThaiShortDate(tx.trans_date)} ด้วย\n\nยืนยันลบรายการนี้ใช่หรือไม่?`
            : `ยืนยันลบรายการ "${tx.sub_item}" (${Number(tx.amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿) ใช่หรือไม่?`

        if (!confirm(warnMsg)) return
        const res = await deleteFinancialTransaction(tx.id)
        if (res.success) await loadData()
        else alert('ลบไม่สำเร็จ: ' + res.error)
    }

    const purposeList = currentConfig.category === 'RECEIPT' ? PURPOSE_SUGGESTIONS.RECEIPT : PURPOSE_SUGGESTIONS.PAYMENT

    if (isLoading && !master) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดหน้าบันทึกรายการทางการเงิน...
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                <Link
                    href="/smartschool"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-300 hover:text-[#98FB98] hover:underline transition-colors mb-1 print:hidden"
                >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>กลับหน้าหลัก SmartSchool</span>
                </Link>
                {/* HEADER */}
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <h1 className="text-xl font-bold text-[#98FB98]">บันทึกรายการทางการเงิน (Data Entry Form)</h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            จุดรวมรายการรับ จ่าย และเปลี่ยนสภาพเงิน เพื่อส่งต่อไปยังรายงานเงินคงเหลือประจำวันและสมุดเงินสด
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <Link href="/smartschool/finance/fund-types" className="px-3 py-2 bg-teal-800/80 hover:bg-teal-700 rounded-lg font-bold flex items-center gap-1.5">
                            <Layers className="w-4 h-4" /> ประเภทเงิน
                        </Link>
                        <Link href="/smartschool/finance/accounts" className="px-3 py-2 bg-amber-700/80 hover:bg-amber-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Landmark className="w-4 h-4" /> บัญชีเงินฝาก
                        </Link>
                        <Link href="/smartschool/finance/daily-report" className="px-3 py-2 bg-blue-700/80 hover:bg-blue-600 rounded-lg font-bold flex items-center gap-1.5">
                            <ClipboardCheck className="w-4 h-4" /> รายงานประจำวัน
                        </Link>
                        <Link href="/smartschool/finance/cashbook" className="px-3 py-2 bg-emerald-700/80 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" /> สมุดเงินสด
                        </Link>
                        <Link href="/smartschool/finance/ledgers"></Link>
                        <Link href="/smartschool/loans" className="px-3 py-2 bg-gray-700 hover:bg-gray-600 rounded-lg font-bold flex items-center gap-1.5">
                            <FileText className="w-4 h-4" /> ทะเบียนคุมเงินยืม
                        </Link>
                        <Link href="/smartschool/finance/bank-ledgers" className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Landmark className="w-4 h-4" /> ทะเบียนคุมเงินฝากธนาคาร
                        </Link>
                        <Link
                            href="/smartschool/finance/treasury-remittance"
                            className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Building2 className="w-4 h-4" /> นำส่งเงินรายได้แผ่นดิน
                        </Link>
                        <Link
                            href="/smartschool/finance/payment-memos"
                            className="px-3 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <FileSpreadsheet className="w-4 h-4" /> บันทึกขออนุมัติจ่ายทั่วไป
                        </Link>
                        <Link
                            href="/smartschool/finance/service-contracts"
                            className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <Briefcase className="w-4 h-4" /> จ้างเหมาบริการรายปี
                        </Link>
                        <Link
                            href="/smartschool/finance/subsidy-return"
                            className="px-3 py-2 bg-indigo-700 hover:bg-indigo-600 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <GraduationCap className="w-4 h-4" /> ส่งคืนเงินอุดหนุนเกินจำนวนนักเรียน
                        </Link>
                    </div>
                </div>

                {/* คิวที่ 1: คิวสัญญาเงินยืมรอจ่ายเงิน (คลิกดึงลงฟอร์ม 1 คลิก) */}
                {master?.pendingLoans?.length > 0 && (
                    <div className="bg-amber-950/40 border border-amber-500/50 rounded-xl p-4 space-y-2">
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4" /> คิวสัญญาเงินยืมรอจ่ายเงิน ({master.pendingLoans.length} สัญญา) — คลิกเพื่อดึงข้อมูลลงฟอร์มอัตโนมัติ ไม่ต้องคีย์ซ้ำ
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {master.pendingLoans.map((l: any) => (
                                <button
                                    key={l.id}
                                    type="button"
                                    onClick={() => fillFromLoan(l)}
                                    className={`px-3 py-1.5 bg-[#0B1528] hover:bg-amber-900/60 border rounded-lg text-xs text-left transition ${form.ref_loan_id === l.id
                                        ? 'border-[#98FB98] ring-1 ring-[#98FB98]'
                                        : 'border-amber-500/60'
                                        }`}
                                >
                                    <span className="font-bold text-amber-300">{l.loan_no}</span> — {l.borrower_name}{' '}
                                    <span className="font-mono text-[#98FB98]">({Number(l.loan_amount).toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿)</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* คิวที่ 2: คิวส่งใช้คืนเงินยืมรอลงบัญชี (1-Click Post ไม่ต้องกรอกฟอร์มใหม่) */}
                <LoanSettlementQueueCard onPosted={loadData} />

                {/* DATA ENTRY FORM */}
                <form onSubmit={handleSubmit} className="bg-[#002B49] border border-teal-500/40 rounded-xl p-5 space-y-4 text-xs shadow-xl">
                    <div className="flex flex-wrap justify-between items-center gap-2 border-b border-gray-700 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-teal-300">กรอกรายการทางการเงิน</span>
                            {linkedLoanLabel && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-900/70 border border-amber-400 text-amber-200 font-bold text-[11px]">
                                    กำลังจ่ายเงินยืม: {linkedLoanLabel}
                                    <button type="button" onClick={clearLinkedLoan} className="hover:text-white" title="ยกเลิกการเชื่อมสัญญา">
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </span>
                            )}
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-full font-bold text-[11px] ${currentConfig.affectsCashbook ? 'bg-emerald-900/70 text-emerald-300 border border-emerald-500' : 'bg-amber-900/70 text-amber-300 border border-amber-500'}`}>
                            {currentConfig.affectsCashbook
                                ? '✓ ลงสมุดเงินสด + รายงานคงเหลือประจำวัน'
                                : '⇄ เปลี่ยนสภาพเงิน (ไม่ลงสมุดเงินสด — แสดงเฉพาะรายงานคงเหลือประจำวัน)'}
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">วันที่ *</label>
                            <input
                                type="date"
                                value={form.trans_date}
                                onChange={e => handleDateChange(e.target.value)}
                                className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2.5 py-1.5"
                                required
                            />
                        </div>

                        <div className="md:col-span-4">
                            <label className="text-teal-300 block mb-1">1. ลักษณะรายการ *</label>
                            <select
                                value={form.trans_type}
                                onChange={e => handleTransTypeChange(e.target.value)}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white font-bold"
                            >
                                {TRANS_TYPE_CONFIGS.map(c => (
                                    <option key={c.label} value={c.label}>{c.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-6">
                            <label className="text-teal-300 block mb-1">2. รายการย่อย (เลือกจากรายการที่กรอง หรือพิมพ์เพิ่มเอง) *</label>
                            <input
                                type="text"
                                list="sub-item-list"
                                value={form.sub_item}
                                onChange={e => handleSubItemChange(e.target.value)}
                                placeholder="เลือกหรือพิมพ์รายการย่อย (จะแสดงในสมุดเงินสด)..."
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-white"
                                required
                            />
                            <datalist id="sub-item-list">
                                {currentConfig.subItems.map((s, idx) => <option key={idx} value={s} />)}
                            </datalist>
                        </div>

                        <div className="md:col-span-4">
                            <label className="text-gray-300 block mb-1">3. วัตถุประสงค์ (เลือกหรือพิมพ์เพิ่ม)</label>
                            <input
                                type="text"
                                list="purpose-list"
                                value={form.purpose}
                                onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))}
                                placeholder="ระบุวัตถุประสงค์โดยย่อ..."
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            />
                            <datalist id="purpose-list">
                                {purposeList.map((p, idx) => <option key={idx} value={p} />)}
                            </datalist>
                        </div>

                        <div className="md:col-span-3">
                            <label className="text-gray-300 block mb-1">4. ผู้เกี่ยวข้อง (เลือกบุคลากร หรือพิมพ์ร้านค้า/ผู้บริจาค)</label>
                            <input
                                type="text"
                                list="employee-list"
                                value={form.related_person}
                                onChange={e => setForm(p => ({ ...p, related_person: e.target.value }))}
                                placeholder="เลือกบุคลากร หรือพิมพ์ชื่อ..."
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            />
                            <datalist id="employee-list">
                                {(master?.employees || []).map((e: any) => (
                                    <option key={e.emp_code} value={`${e.prefix || ''}${e.first_name} ${e.last_name}`.trim()} />
                                ))}
                            </datalist>
                        </div>

                        <div className="md:col-span-3">
                            <div className="flex justify-between items-center mb-1">
                                <label className="text-amber-300">5. ประเภทเงิน *</label>
                                <button
                                    type="button"
                                    onClick={() => setShowAddFund(p => !p)}
                                    className="text-[10px] text-teal-300 hover:underline flex items-center gap-0.5"
                                >
                                    <Plus className="w-3 h-3" /> เพิ่มเงินเฉพาะโรงเรียน
                                </button>
                            </div>
                            <input
                                type="text"
                                list="fund-type-list"
                                value={form.fund_type}
                                onChange={e => handleFundTypeChange(e.target.value)}
                                className="w-full bg-[#0B1528] border border-amber-500/50 rounded px-2.5 py-2 text-amber-200 font-bold"
                                required
                            />
                            <datalist id="fund-type-list">
                                {allFundTypes.map((f, idx) => <option key={idx} value={f} />)}
                            </datalist>

                            {showAddFund && (
                                <div className="mt-2 p-2 bg-[#0B1528] border border-teal-500/60 rounded space-y-1.5">
                                    <select
                                        value={newFundGroup}
                                        onChange={e => setNewFundGroup(e.target.value as any)}
                                        className="w-full bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-[11px] text-white"
                                    >
                                        <option value="LOCAL_GOV">เงินอุดหนุนจากหน่วยงาน (อบจ./เทศบาล/อบต.)</option>
                                        <option value="SPECIAL_PROJECT">เงินโครงการเฉพาะของโรงเรียน</option>
                                    </select>
                                    <div className="flex gap-1">
                                        <input
                                            type="text"
                                            value={newFundName}
                                            onChange={e => setNewFundName(e.target.value)}
                                            placeholder="เช่น เงินอุดหนุนจาก อบต.หนองเทพ"
                                            className="flex-1 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-[11px] text-white"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleAddCustomFund}
                                            className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 rounded text-[11px] font-bold"
                                        >
                                            บันทึก
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-[#98FB98] block mb-1">6. จำนวนเงิน (บาท) *</label>
                            <input
                                type="number"
                                min={0.01}
                                step="0.01"
                                value={form.amount}
                                onChange={e => setForm(p => ({ ...p, amount: e.target.value }))}
                                placeholder="0.00"
                                className="w-full bg-[#0B1528] border border-[#98FB98] rounded px-2.5 py-2 text-right font-mono font-bold text-[#98FB98] text-sm"
                                required
                            />
                        </div>

                        <div className="md:col-span-3">
                            <label className={`block mb-1 ${currentConfig.needsBank ? 'text-amber-300 font-bold' : 'text-gray-300'}`}>
                                7. บช.เงินฝากที่เกี่ยวข้อง {currentConfig.needsBank ? '*' : '(รหัสแทน)'}
                            </label>
                            <select
                                value={form.bank_account_id}
                                onChange={e => setForm(p => ({ ...p, bank_account_id: e.target.value }))}
                                required={currentConfig.needsBank}
                                className={`w-full bg-[#0B1528] border rounded px-2.5 py-2 text-white ${currentConfig.needsBank && !form.bank_account_id
                                    ? 'border-amber-400'
                                    : 'border-gray-600'
                                    }`}
                            >
                                <option value="">
                                    {currentConfig.needsBank ? '-- กรุณาเลือกบัญชีเงินฝาก --' : '-- ไม่เกี่ยวกับบัญชีธนาคาร --'}
                                </option>
                                {(master?.bankAccounts || []).map((b: any) => (
                                    <option key={b.id} value={b.id}>[{b.account_code}] {b.alias_name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-3">
                            <label className="text-gray-300 block mb-1">8. หลักฐาน</label>
                            <select
                                value={form.evidence_type}
                                onChange={e => handleEvidenceChange(e.target.value)}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            >
                                {EVIDENCE_OPTIONS.map(ev => <option key={ev} value={ev}>{ev}</option>)}
                            </select>
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">9. เลขที่เอกสาร (รันอัตโนมัติ)</label>
                            <div className="flex gap-1">
                                <input
                                    type="text"
                                    value={form.doc_no}
                                    onChange={e => setForm(p => ({ ...p, doc_no: e.target.value }))}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white font-bold"
                                />
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const generated = await refreshDocNo(currentConfig.docPrefix, form.trans_date, form.evidence_type)
                                        if (generated) setForm(p => ({ ...p, doc_no: generated }))
                                    }}
                                    className="px-2 bg-gray-700 hover:bg-gray-600 rounded"
                                    title="รันเลขที่เอกสารใหม่"
                                >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>

                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">10. หมวดรายจ่าย</label>
                            <select
                                value={form.expense_category}
                                onChange={e => setForm(p => ({ ...p, expense_category: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            >
                                <option value="">-- ไม่ระบุ --</option>
                                {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>

                        <div className="md:col-span-2 flex items-end">
                            <button
                                type="submit"
                                disabled={isSaving}
                                className="w-full py-2 bg-[#008080] hover:bg-[#006666] rounded-lg font-bold text-white flex items-center justify-center gap-1.5 shadow disabled:opacity-60"
                            >
                                <Save className="w-4 h-4" /> {isSaving ? 'กำลังบันทึก...' : 'บันทึกรายการ'}
                            </button>
                        </div>

                        {/* กล่องเสริมกรณีหลักฐานเป็นหนังสือรับรองการหักภาษี ณ ที่จ่าย */}
                        {form.evidence_type === 'หนังสือรับรองการหักภาษี ณ ที่จ่าย' && (
                            <div className="md:col-span-12 bg-blue-950/50 border border-blue-400/60 rounded-lg p-3 grid grid-cols-1 md:grid-cols-12 gap-3">
                                <div className="md:col-span-12 text-xs font-bold text-blue-300 flex items-center gap-1.5">
                                    <AlertCircle className="w-4 h-4" /> รายละเอียดทะเบียนหนังสือรับรองการหักภาษี ณ ที่จ่าย (เลขที่ {form.doc_no || '-'})
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">เลขที่ฎีกาจ่ายเงิน</label>
                                    <input
                                        type="text"
                                        value={form.voucher_no}
                                        onChange={e => setForm(p => ({ ...p, voucher_no: e.target.value }))}
                                        placeholder="เช่น 12/2570"
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                                    />
                                </div>
                                <div className="md:col-span-5">
                                    <label className="text-blue-200 block mb-1">รายการ (เลขประจำตัวผู้เสียภาษี ร้านค้า/ผู้ขาย/ผู้รับจ้าง หรือ จาก ร้าน...) *</label>
                                    <input
                                        type="text"
                                        value={form.wht_detail}
                                        onChange={e => setForm(p => ({ ...p, wht_detail: e.target.value }))}
                                        placeholder="เช่น เลขผู้เสียภาษี 01055... จาก ร้าน..."
                                        className="w-full bg-[#0B1528] border border-blue-400/60 rounded px-2 py-1.5 text-white"
                                        required
                                    />
                                </div>
                                <div className="md:col-span-3">
                                    <label className="text-gray-300 block mb-1">ประเภทเงินที่จัดซื้อจัดจ้าง</label>
                                    <select
                                        value={form.wht_source_fund_type}
                                        onChange={e => setForm(p => ({ ...p, wht_source_fund_type: e.target.value }))}
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                                    >
                                        {allFundTypes.map(f => <option key={f} value={f}>{f}</option>)}
                                    </select>
                                </div>
                                <div className="md:col-span-2">
                                    <label className="text-gray-300 block mb-1">วันที่นำส่ง (ถ้ามี)</label>
                                    <input
                                        type="date"
                                        value={form.wht_remit_date}
                                        onChange={e => setForm(p => ({ ...p, wht_remit_date: e.target.value }))}
                                        className="w-full bg-[#E8F8F5] text-[#002B49] font-bold rounded px-2 py-1"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </form>

                {/* ตารางรายการที่บันทึกล่าสุด */}
                <div className="bg-[#002B49] border border-gray-700 rounded-xl overflow-hidden shadow-xl">
                    <div className="px-5 py-3 bg-[#0B1528] border-b border-gray-700 flex flex-wrap justify-between items-center gap-2 text-xs">
                        <div className="font-bold text-teal-300">
                            รายการทางการเงินล่าสุด ({filteredTransactions.length} / {master?.transactions?.length || 0} รายการ)
                        </div>
                        <div className="relative w-full sm:w-72">
                            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchText}
                                onChange={e => setSearchText(e.target.value)}
                                placeholder="ค้นหาเลขเอกสาร, รายการ, ผู้เกี่ยวข้อง, ประเภทเงิน..."
                                className="w-full bg-[#002B49] border border-gray-600 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white"
                            />
                            {searchText && (
                                <button
                                    type="button"
                                    onClick={() => setSearchText('')}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-[#0B1528]/70 text-gray-300 border-b border-gray-700">
                                <tr>
                                    <th className="py-2.5 px-3 w-24">วันที่</th>
                                    <th className="py-2.5 px-3 w-28">เลขที่เอกสาร</th>
                                    <th className="py-2.5 px-3 w-44">ลักษณะรายการ</th>
                                    <th className="py-2.5 px-3">รายการย่อย / วัตถุประสงค์ / ผู้เกี่ยวข้อง</th>
                                    <th className="py-2.5 px-3 w-44">ประเภทเงิน / บัญชี</th>
                                    <th className="py-2.5 px-3 w-28 text-right">จำนวนเงิน (฿)</th>
                                    <th className="py-2.5 px-3 w-14 text-center">ลบ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-700/70">
                                {filteredTransactions.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-8 text-center text-gray-400">
                                            {searchText ? 'ไม่พบรายการที่ตรงกับคำค้นหา' : 'ยังไม่มีรายการทางการเงินในระบบ'}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredTransactions.map((t: any) => {
                                        const bank = t.bank_account_id ? bankAccountMap.get(t.bank_account_id) : null
                                        return (
                                            <tr key={t.id} className="hover:bg-[#0B1528]/40">
                                                <td className="py-2 px-3 whitespace-nowrap text-gray-300">
                                                    <div>{toThaiShortDate(t.trans_date)}</div>
                                                    {t.daily_report_id && (
                                                        <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-400" title="ปิดรายงานประจำวันแล้ว">
                                                            <Lock className="w-2.5 h-2.5" /> ปิดยอดแล้ว
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="py-2 px-3 font-bold text-amber-300 whitespace-nowrap">{t.doc_no || '-'}</td>
                                                <td className="py-2 px-3">
                                                    <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${t.affects_cashbook
                                                        ? 'bg-teal-900/70 text-teal-200'
                                                        : 'bg-amber-900/60 text-amber-200'
                                                        }`}>
                                                        {t.trans_type}
                                                    </span>
                                                </td>
                                                <td className="py-2 px-3">
                                                    <div className="font-bold text-white">{t.sub_item}</div>
                                                    <div className="text-[11px] text-gray-400">
                                                        {[t.purpose, t.related_person, t.evidence_type].filter(Boolean).join(' • ')}
                                                    </div>
                                                </td>
                                                <td className="py-2 px-3">
                                                    <div className="text-teal-300 font-bold">{t.fund_type}</div>
                                                    {bank && (
                                                        <div className="text-[10px] text-gray-400">
                                                            [{bank.account_code}] {bank.alias_name}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-2 px-3 text-right font-mono font-bold text-[#98FB98] whitespace-nowrap">
                                                    {Number(t.amount || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2 px-3 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(t)}
                                                        className="text-red-400 hover:text-red-300 p-1"
                                                        title="ลบรายการ"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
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
            </div>
        </div>
    )
}