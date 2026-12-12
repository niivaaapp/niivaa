'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
    Scale, ArrowLeft, Landmark, BookOpen, Plus, Trash2, Save,
    Printer, CheckCircle2, AlertTriangle, RefreshCw, FileCheck2, Calendar
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import {
    getReconciliationDashboard,
    getBankBookSnapshot,
    saveBankReconciliation,
    deleteBankReconciliation,
    BankAccountOption,
    BankReconciliationRecord,
    CheckReconcileItem,
    UnrecordedDepositItem
} from './actions'

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

const ACCOUNT_TYPE_BADGE: Record<string, { label: string; cls: string }> = {
    SAVINGS: { label: 'ออมทรัพย์', cls: 'bg-sky-900/70 text-sky-200 border-sky-500/50' },
    SAVINGS_WITH_CURRENT: { label: 'ออมทรัพย์ + กระแสรายวันคู่ขนาน', cls: 'bg-amber-900/70 text-amber-200 border-amber-500/60' },
    CURRENT: { label: 'กระแสรายวันเดี่ยว', cls: 'bg-purple-900/70 text-purple-200 border-purple-500/50' }
}

const getLastDayOfMonthYMD = (baseDate = new Date()) => {
    const last = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0)
    const y = last.getFullYear()
    const m = String(last.getMonth() + 1).padStart(2, '0')
    const d = String(last.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    return `${d.getDate()} ${THAI_SHORT_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
}

const fmtAmt = (val: number) =>
    Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function BankReconciliationPage() {
    const router = useRouter()

    const [isLoading, setIsLoading] = useState(true)
    const [isSyncing, setIsSyncing] = useState(false)
    const [isSaving, setIsSaving] = useState(false)

    const [school, setSchool] = useState<any>(null)
    const [bankAccounts, setBankAccounts] = useState<BankAccountOption[]>([])
    const [history, setHistory] = useState<BankReconciliationRecord[]>([])
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})

    // ฟอร์มงบเทียบยอด
    const [selectedBankId, setSelectedBankId] = useState('')
    const [asOfDate, setAsOfDate] = useState(() => getLastDayOfMonthYMD())
    const [editingRecordId, setEditingRecordId] = useState<string | null>(null)

    const [currentBal, setCurrentBal] = useState<number>(0)
    const [savingsBal, setSavingsBal] = useState<number>(0)
    const [ledgerBalance, setLedgerBalance] = useState<number>(0)

    const [outstandingChecks, setOutstandingChecks] = useState<CheckReconcileItem[]>([])
    const [unrecordedDeposits, setUnrecordedDeposits] = useState<UnrecordedDepositItem[]>([])
    const [depositsInTransit, setDepositsInTransit] = useState<CheckReconcileItem[]>([])

    const [issuedChecksRef, setIssuedChecksRef] = useState<CheckReconcileItem[]>([])
    const [receivedChecksRef, setReceivedChecksRef] = useState<CheckReconcileItem[]>([])
    const [showIssuedPicker, setShowIssuedPicker] = useState(false)
    const [showReceivedPicker, setShowReceivedPicker] = useState(false)

    const [preparerName, setPreparerName] = useState('')
    const [preparerPosition, setPreparerPosition] = useState('เจ้าหน้าที่การเงินและบัญชี')
    const [directorName, setDirectorName] = useState('')
    const [note, setNote] = useState('')

    const loadDashboard = async () => {
        const res = await getReconciliationDashboard()
        if (res.success && res.data) {
            setSchool(res.data.school)
            setBankAccounts(res.data.bankAccounts || [])
            setHistory(res.data.history || [])

            const sig = res.data.school?.finance_signatories
            if (sig) {
                setPreparerName(prev => prev || sig.finance_officer_name || '')
                setDirectorName(prev => prev || sig.director_name || '')
            }

            if (!selectedBankId && res.data.bankAccounts.length > 0) {
                const preferred =
                    res.data.bankAccounts.find(b => b.account_type === 'SAVINGS_WITH_CURRENT') ||
                    res.data.bankAccounts[0]
                setSelectedBankId(preferred.id)
            }
        }
        setIsLoading(false)
    }

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (raw) setLocalBankMap(JSON.parse(raw))
        } catch {
            // ignore
        }
        loadDashboard()
    }, [])

    const selectedBank = useMemo(
        () => bankAccounts.find(b => b.id === selectedBankId) || null,
        [bankAccounts, selectedBankId]
    )

    const syncSnapshot = async (bankId: string, dateVal: string) => {
        if (!bankId || !dateVal) return
        setIsSyncing(true)
        try {
            const res = await getBankBookSnapshot({ bankAccountId: bankId, asOfDate: dateVal })
            if (res.success && res.data) {
                setLedgerBalance(res.data.ledgerBalance)
                setIssuedChecksRef(res.data.issuedChecks || [])
                setReceivedChecksRef(res.data.receivedChecks || [])

                const existing = res.data.existingRecord
                if (existing) {
                    setEditingRecordId(existing.id)
                    setCurrentBal(Number(existing.current_statement_balance || 0))
                    setSavingsBal(Number(existing.savings_passbook_balance || 0))
                    setOutstandingChecks(existing.outstanding_checks || [])
                    setUnrecordedDeposits(existing.unrecorded_deposits || [])
                    setDepositsInTransit(existing.deposits_in_transit || [])
                    if (existing.preparer_name) setPreparerName(existing.preparer_name)
                    if (existing.preparer_position) setPreparerPosition(existing.preparer_position)
                    if (existing.director_name) setDirectorName(existing.director_name)
                    setNote(existing.note || '')
                } else {
                    setEditingRecordId(null)
                    setCurrentBal(0)
                    setSavingsBal(0)
                    setOutstandingChecks([])
                    setUnrecordedDeposits([])
                    setDepositsInTransit([])
                    setNote('')
                }
            }
        } finally {
            setIsSyncing(false)
        }
    }

    useEffect(() => {
        if (selectedBankId && asOfDate) {
            syncSnapshot(selectedBankId, asOfDate)
        }
    }, [selectedBankId, asOfDate])

    const getBankLabel = (bank: BankAccountOption) => {
        const secret = localBankMap[bank.account_code]
        const name = secret?.real_account_name || bank.alias_name
        return `[${bank.account_code}] ${name}`
    }

    // คำนวณยอดปรับปรุงแบบเรียลไทม์
    const showCurrentInput = !selectedBank || selectedBank.account_type !== 'SAVINGS'
    const showSavingsInput = !selectedBank || selectedBank.account_type !== 'CURRENT'

    const effectiveCurrent = showCurrentInput ? Number(currentBal || 0) : 0
    const effectiveSavings = showSavingsInput ? Number(savingsBal || 0) : 0
    const bankSubtotal = Number((effectiveCurrent + effectiveSavings).toFixed(2))

    const totalOutChecks = useMemo(
        () => Number(outstandingChecks.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)),
        [outstandingChecks]
    )
    const totalUnrecorded = useMemo(
        () => Number(unrecordedDeposits.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)),
        [unrecordedDeposits]
    )
    const afterDeduct = Number((bankSubtotal - totalOutChecks - totalUnrecorded).toFixed(2))

    const totalInTransit = useMemo(
        () => Number(depositsInTransit.reduce((s, r) => s + Number(r.amount || 0), 0).toFixed(2)),
        [depositsInTransit]
    )
    const adjustedBankBalance = Number((afterDeduct + totalInTransit).toFixed(2))
    const diffAmount = Number((adjustedBankBalance - ledgerBalance).toFixed(2))
    const isBalanced = Math.abs(diffAmount) < 0.005

    const handleSave = async (openPreviewAfter = false) => {
        if (!school?.id || !selectedBankId) return
        setIsSaving(true)
        try {
            const res = await saveBankReconciliation({
                schoolId: school.id,
                bankAccountId: selectedBankId,
                asOfDate,
                currentStatementBalance: effectiveCurrent,
                savingsPassbookBalance: effectiveSavings,
                outstandingChecks,
                unrecordedDeposits,
                depositsInTransit,
                ledgerBalance,
                preparerName,
                preparerPosition,
                directorName,
                note
            })
            if (res.success && res.id) {
                setEditingRecordId(res.id)
                await loadDashboard()
                if (openPreviewAfter) {
                    router.push(`/smartschool/finance/bank-reconciliation/${res.id}/preview`)
                } else {
                    alert('บันทึกงบเทียบยอดเงินฝากธนาคารเรียบร้อยแล้ว')
                }
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    const handleDeleteHistory = async (rec: BankReconciliationRecord) => {
        if (!confirm(`ยืนยันลบงบเทียบยอด ณ วันที่ ${toThaiShortDate(rec.as_of_date)} ใช่หรือไม่?`)) return
        const res = await deleteBankReconciliation(rec.id)
        if (res.success) {
            if (editingRecordId === rec.id) setEditingRecordId(null)
            await loadDashboard()
        } else {
            alert('ลบไม่สำเร็จ: ' + res.error)
        }
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบงบเทียบยอดเงินฝากธนาคาร...
            </div>
        )
    }

    const activeSecret = selectedBank ? localBankMap[selectedBank.account_code] : null
    const typeMeta = ACCOUNT_TYPE_BADGE[selectedBank?.account_type || 'SAVINGS'] || ACCOUNT_TYPE_BADGE.SAVINGS

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-[1400px] mx-auto space-y-5">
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
                            <Scale className="w-5 h-5" /> จัดทำงบเทียบยอดเงินฝากธนาคาร (Bank Reconciliation)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            เทียบยอดใบแจ้งยอดธนาคาร (กระแสรายวัน + ออมทรัพย์คู่ขนาน) กับทะเบียนคุมเงินฝากธนาคารอัตโนมัติ พร้อมพิมพ์ A4
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <Link href="/smartschool/finance/accounts" className="px-3 py-2 bg-amber-700 hover:bg-amber-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Landmark className="w-4 h-4" /> ตั้งค่าบัญชีคู่ขนาน
                        </Link>
                        <Link href="/smartschool/finance/bank-ledgers" className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" /> ทะเบียนคุมเงินฝากธนาคาร
                        </Link>
                    </div>
                </div>

                {/* เลือกบัญชีธนาคาร + วันที่ ณ สิ้นงวด */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs">
                    <div className="flex-1 min-w-[260px]">
                        <label className="text-teal-300 font-bold block mb-1">เลือกบัญชีเงินฝากธนาคารที่ต้องการเทียบยอด:</label>
                        <select
                            value={selectedBankId}
                            onChange={e => setSelectedBankId(e.target.value)}
                            className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold text-sm"
                        >
                            {bankAccounts.map(b => (
                                <option key={b.id} value={b.id} className="bg-[#0B1528] text-white">
                                    {getBankLabel(b)} — {ACCOUNT_TYPE_BADGE[b.account_type]?.label || 'ออมทรัพย์'}
                                </option>
                            ))}
                        </select>
                        {selectedBank && (
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                <span className={`px-2 py-0.5 rounded border text-[11px] font-bold ${typeMeta.cls}`}>
                                    {typeMeta.label}
                                </span>
                                {selectedBank.account_type === 'SAVINGS_WITH_CURRENT' && !activeSecret?.real_current_account_no && (
                                    <Link href="/smartschool/finance/accounts" className="text-[11px] text-amber-300 hover:underline">
                                        * ยังไม่ได้ใส่เลขบัญชีกระแสรายวันคู่ขนาน (คลิกตั้งค่าในหน้าบัญชีธนาคาร)
                                    </Link>
                                )}
                                {editingRecordId && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-900/70 text-emerald-300 border border-emerald-500/40 text-[11px]">
                                        กำลังแก้ไขฉบับที่บันทึกไว้แล้ว
                                    </span>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="w-48">
                        <label className="text-gray-300 block mb-1 flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-teal-300" /> ณ วันที่ (สิ้นเดือน)
                        </label>
                        <input
                            type="date"
                            value={asOfDate}
                            onChange={e => setAsOfDate(e.target.value)}
                            className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                        />
                    </div>

                    <button
                        type="button"
                        disabled={isSyncing}
                        onClick={() => syncSnapshot(selectedBankId, asOfDate)}
                        className="px-3 py-2 bg-teal-700 hover:bg-teal-600 rounded-lg font-bold flex items-center gap-1.5"
                    >
                        <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                        ดึงยอดทะเบียนคุมใหม่
                    </button>
                </div>

                {/* แถบเปรียบเทียบยอดดุล (Bank Adjusted vs Ledger) */}
                <div
                    className={`rounded-xl p-4 border flex flex-wrap justify-between items-center gap-3 text-xs ${isBalanced
                            ? 'bg-emerald-950/60 border-emerald-500/70 text-emerald-200'
                            : 'bg-amber-950/50 border-amber-500/70 text-amber-200'
                        }`}
                >
                    <div className="flex items-center gap-2 font-bold text-sm">
                        {isBalanced ? (
                            <>
                                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                ยอดธนาคารหลังปรับปรุง ตรงกับยอดในทะเบียนคุมเงินฝากธนาคารสมบูรณ์ (ผลต่าง 0.00 บาท)
                            </>
                        ) : (
                            <>
                                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                                ยังมีผลต่าง {diffAmount > 0 ? '+' : ''}{fmtAmt(diffAmount)} บาท — ตรวจสอบเช็คค้างจ่ายหรือเงินโอนเข้าที่ยังไม่ได้บันทึกรับ
                            </>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-4 font-mono">
                        <div>
                            <span className="text-gray-300">ธนาคารหลังปรับปรุง: </span>
                            <strong className="text-white text-sm">{fmtAmt(adjustedBankBalance)} ฿</strong>
                        </div>
                        <div>
                            <span className="text-gray-300">ทะเบียนคุม ณ {toThaiShortDate(asOfDate)}: </span>
                            <strong className="text-[#98FB98] text-sm">{fmtAmt(ledgerBalance)} ฿</strong>
                        </div>
                    </div>
                </div>

                {/* ส่วนกรอกข้อมูล 2 ฝั่ง */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                    {/* ฝั่งซ้าย (7 คอลัมน์): ฟอร์มงบเทียบยอด */}
                    <div className="lg:col-span-7 space-y-4">
                        {/* 1. ยอดตามเอกสารธนาคาร */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-[#98FB98]">1. ยอดคงเหลือตามเอกสารธนาคาร ณ วันที่ {toThaiShortDate(asOfDate)}</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {showCurrentInput && (
                                    <div>
                                        <label className="text-amber-300 block mb-1">ยอดตามใบแจ้งยอด (Bank Statement) — กระแสรายวัน (฿)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={currentBal}
                                            onChange={e => setCurrentBal(Number(e.target.value) || 0)}
                                            className="w-full bg-[#0B1528] border border-amber-500/60 rounded-lg px-3 py-2 text-right font-mono text-base text-amber-200 font-bold"
                                        />
                                    </div>
                                )}
                                {showSavingsInput && (
                                    <div>
                                        <label className="text-teal-300 block mb-1">ยอดตามสมุดคู่ฝากธนาคาร — ออมทรัพย์ (฿)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={savingsBal}
                                            onChange={e => setSavingsBal(Number(e.target.value) || 0)}
                                            className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-right font-mono text-base text-teal-200 font-bold"
                                        />
                                    </div>
                                )}
                            </div>
                            <div className="flex justify-between items-center pt-2 border-t border-gray-700">
                                <span className="text-gray-300">รวมยอดคงเหลือตามธนาคารก่อนปรับปรุง</span>
                                <span className="font-mono font-bold text-base text-white">{fmtAmt(bankSubtotal)} ฿</span>
                            </div>
                        </div>

                        {/* 2. หัก 1: เช็คสั่งจ่ายที่ผู้รับยังไม่นำไปขึ้นเงิน */}
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-red-300">
                                    หัก 1. รายการเช็คสั่งจ่ายที่ผู้รับยังไม่นำไปขึ้นเงิน ({fmtAmt(totalOutChecks)} ฿)
                                </div>
                                <div className="flex gap-1.5">
                                    {issuedChecksRef.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowIssuedPicker(p => !p)}
                                            className="px-2.5 py-1 bg-amber-700 hover:bg-amber-600 rounded font-bold text-white"
                                        >
                                            ดึงจากรายการจ่ายเช็ค ({issuedChecksRef.length})
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setOutstandingChecks(p => [...p, { check_no: '', description: '', amount: 0 }])}
                                        className="px-2.5 py-1 bg-teal-700 hover:bg-teal-600 rounded font-bold text-white flex items-center gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> เพิ่มเช็ค
                                    </button>
                                </div>
                            </div>

                            {/* กล่องเลือกดึงรายการจ่ายเช็คจากระบบ */}
                            {showIssuedPicker && (
                                <div className="bg-[#0B1528] border border-amber-500/50 rounded-lg p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
                                    <div className="text-[11px] text-amber-300 font-bold">คลิกรายการจ่ายเช็คที่ยังไม่ขึ้นเงินเพื่อเพิ่มเข้าตาราง:</div>
                                    {issuedChecksRef.map((chk, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => {
                                                setOutstandingChecks(p => [...p, { ...chk }])
                                                setShowIssuedPicker(false)
                                            }}
                                            className="w-full text-left px-2 py-1.5 rounded bg-[#002B49] hover:bg-amber-900/50 flex justify-between items-center gap-2"
                                        >
                                            <span className="truncate">
                                                <strong className="text-amber-200">{chk.check_no || 'ไม่ระบุเลขเช็ค'}</strong> ({toThaiShortDate(chk.date)}) — {chk.description}
                                            </span>
                                            <span className="font-mono font-bold text-white whitespace-nowrap">{fmtAmt(chk.amount)}</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {outstandingChecks.length === 0 ? (
                                <div className="text-gray-400 italic py-1">ไม่มีเช็คสั่งจ่ายค้างขึ้นเงิน</div>
                            ) : (
                                <div className="space-y-2">
                                    {outstandingChecks.map((row, idx) => (
                                        <div key={idx} className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                                            <span className="text-gray-400 w-7 text-right shrink-0">1.{idx + 1}</span>
                                            <input
                                                type="text"
                                                value={row.check_no}
                                                onChange={e => setOutstandingChecks(p => p.map((r, i) => i === idx ? { ...r, check_no: e.target.value } : r))}
                                                placeholder="เลขที่เช็ค"
                                                className="w-36 bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono"
                                            />
                                            <input
                                                type="text"
                                                value={row.description || ''}
                                                onChange={e => setOutstandingChecks(p => p.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))}
                                                placeholder="ผู้รับ/รายการ (ไม่บังคับ)"
                                                className="flex-1 min-w-[120px] bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-gray-200"
                                            />
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={row.amount}
                                                onChange={e => setOutstandingChecks(p => p.map((r, i) => i === idx ? { ...r, amount: Number(e.target.value) || 0 } : r))}
                                                className="w-28 bg-[#0B1528] border border-red-500/50 rounded px-2 py-1.5 text-right font-mono text-red-200"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setOutstandingChecks(p => p.filter((_, i) => i !== idx))}
                                                className="text-red-400 hover:text-red-300 p-1"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 3. หัก 2: เงินโอนเข้าแต่โรงเรียนยังไม่ได้บันทึกรับ */}
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-red-300">
                                    หัก 2. เงินที่ สพฐ./สพท. โอนเข้าบัญชีแต่ยังไม่ได้บันทึกรับ ({fmtAmt(totalUnrecorded)} ฿)
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setUnrecordedDeposits(p => [...p, { description: '', amount: 0 }])}
                                    className="px-2.5 py-1 bg-teal-700 hover:bg-teal-600 rounded font-bold text-white flex items-center gap-1"
                                >
                                    <Plus className="w-3.5 h-3.5" /> เพิ่มรายการ
                                </button>
                            </div>

                            {unrecordedDeposits.length === 0 ? (
                                <div className="text-gray-400 italic py-1">ไม่มีเงินโอนเข้าที่ยังไม่ได้บันทึกรับ</div>
                            ) : (
                                <div className="space-y-2">
                                    {unrecordedDeposits.map((row, idx) => (
                                        <div key={idx} className="flex gap-2 items-center">
                                            <span className="text-gray-400 w-7 text-right shrink-0">2.{idx + 1}</span>
                                            <input
                                                type="text"
                                                value={row.description}
                                                onChange={e => setUnrecordedDeposits(p => p.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))}
                                                placeholder="เช่น เงินอุดหนุนรายหัว ภาคเรียนที่ 2 / ดอกเบี้ยธนาคาร"
                                                className="flex-1 bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white"
                                            />
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={row.amount}
                                                onChange={e => setUnrecordedDeposits(p => p.map((r, i) => i === idx ? { ...r, amount: Number(e.target.value) || 0 } : r))}
                                                className="w-28 bg-[#0B1528] border border-red-500/50 rounded px-2 py-1.5 text-right font-mono text-red-200"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setUnrecordedDeposits(p => p.filter((_, i) => i !== idx))}
                                                className="text-red-400 hover:text-red-300 p-1"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 4. บวก: เช็คที่ได้รับยังไม่นำไปขึ้นเงิน */}
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-2.5">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                                <div className="font-bold text-emerald-300">
                                    บวก รายการเช็คที่ได้รับยังไม่นำไปขึ้นเงิน ({fmtAmt(totalInTransit)} ฿)
                                </div>
                                <div className="flex gap-1.5">
                                    {receivedChecksRef.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowReceivedPicker(p => !p)}
                                            className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 rounded font-bold text-white"
                                        >
                                            ดึงจากรายการรับเช็ค ({receivedChecksRef.length})
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setDepositsInTransit(p => [...p, { check_no: '', description: '', amount: 0 }])}
                                        className="px-2.5 py-1 bg-teal-700 hover:bg-teal-600 rounded font-bold text-white flex items-center gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" /> เพิ่มเช็ค
                                    </button>
                                </div>
                            </div>

                            {showReceivedPicker && (
                                <div className="bg-[#0B1528] border border-emerald-500/50 rounded-lg p-2.5 space-y-1.5 max-h-44 overflow-y-auto">
                                    <div className="text-[11px] text-emerald-300 font-bold">คลิกรายการรับเช็คที่ยังไม่นำฝากเพื่อเพิ่มเข้าตาราง:</div>
                                    {receivedChecksRef.map((chk, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            onClick={() => {
                                                setDepositsInTransit(p => [...p, { ...chk }])
                                                setShowReceivedPicker(false)
                                            }}
                                            className="w-full text-left px-2 py-1.5 rounded bg-[#002B49] hover:bg-emerald-900/50 flex justify-between items-center gap-2"
                                        >
                                            <span className="truncate">
                                                <strong className="text-emerald-200">{chk.check_no || 'ไม่ระบุเลขเช็ค'}</strong> ({toThaiShortDate(chk.date)}) — {chk.description}
                                            </span>
                                            <span className="font-mono font-bold text-white whitespace-nowrap">{fmtAmt(chk.amount)}</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            {depositsInTransit.length === 0 ? (
                                <div className="text-gray-400 italic py-1">ไม่มีเช็ครับที่ยังไม่นำขึ้นเงิน</div>
                            ) : (
                                <div className="space-y-2">
                                    {depositsInTransit.map((row, idx) => (
                                        <div key={idx} className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                                            <input
                                                type="text"
                                                value={row.check_no}
                                                onChange={e => setDepositsInTransit(p => p.map((r, i) => i === idx ? { ...r, check_no: e.target.value } : r))}
                                                placeholder="เลขที่เช็ค"
                                                className="w-36 bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white font-mono"
                                            />
                                            <input
                                                type="text"
                                                value={row.description || ''}
                                                onChange={e => setDepositsInTransit(p => p.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))}
                                                placeholder="ผู้สั่งจ่าย/รายการ (ไม่บังคับ)"
                                                className="flex-1 min-w-[120px] bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-gray-200"
                                            />
                                            <input
                                                type="number"
                                                step="0.01"
                                                value={row.amount}
                                                onChange={e => setDepositsInTransit(p => p.map((r, i) => i === idx ? { ...r, amount: Number(e.target.value) || 0 } : r))}
                                                className="w-28 bg-[#0B1528] border border-emerald-500/50 rounded px-2 py-1.5 text-right font-mono text-emerald-200"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setDepositsInTransit(p => p.filter((_, i) => i !== idx))}
                                                className="text-red-400 hover:text-red-300 p-1"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* 5. ผู้ลงนามท้ายงบ & ปุ่มบันทึก */}
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-teal-300">ผู้จัดทำและผู้อนุมัติท้ายงบเทียบยอด</div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                    <label className="text-gray-300 block mb-1">ชื่อผู้จัดทำ</label>
                                    <input
                                        type="text"
                                        value={preparerName}
                                        onChange={e => setPreparerName(e.target.value)}
                                        placeholder="ชื่อ-สกุล ผู้จัดทำ"
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">ตำแหน่งผู้จัดทำ</label>
                                    <input
                                        type="text"
                                        value={preparerPosition}
                                        onChange={e => setPreparerPosition(e.target.value)}
                                        placeholder="เจ้าหน้าที่การเงินและบัญชี"
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    />
                                </div>
                                <div>
                                    <label className="text-gray-300 block mb-1">ผู้อำนวยการโรงเรียน</label>
                                    <input
                                        type="text"
                                        value={directorName}
                                        onChange={e => setDirectorName(e.target.value)}
                                        placeholder="ชื่อ-สกุล ผู้อำนวยการ"
                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-1.5 text-white"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-gray-700">
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSave(false)}
                                    className="px-4 py-2 bg-teal-600 hover:bg-teal-500 rounded-lg font-bold text-white flex items-center gap-1.5 disabled:opacity-60"
                                >
                                    <Save className="w-4 h-4" /> บันทึกงบเทียบยอด
                                </button>
                                <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => handleSave(true)}
                                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold text-white flex items-center gap-1.5 shadow disabled:opacity-60"
                                >
                                    <Printer className="w-4 h-4" /> บันทึกและเปิดหน้าพิมพ์ A4
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* ฝั่งขวา (5 คอลัมน์): สรุปการคำนวณแบบย่อ + ประวัติงบเทียบยอด */}
                    <div className="lg:col-span-5 space-y-4">
                        {/* กล่องสรุปสมการเทียบยอด */}
                        <div className="bg-[#002B49] border border-teal-500/50 rounded-xl p-4 space-y-2">
                            <div className="font-bold text-sm text-[#98FB98] mb-1">สรุปการคำนวณงบเทียบยอด</div>
                            {showCurrentInput && (
                                <div className="flex justify-between">
                                    <span className="text-gray-300">Bank Statement (กระแสรายวัน)</span>
                                    <span className="font-mono">{fmtAmt(effectiveCurrent)}</span>
                                </div>
                            )}
                            {showSavingsInput && (
                                <div className="flex justify-between">
                                    <span className="text-gray-300">สมุดคู่ฝาก (ออมทรัพย์)</span>
                                    <span className="font-mono">{fmtAmt(effectiveSavings)}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-red-300">
                                <span>หัก 1. เช็คสั่งจ่ายยังไม่ขึ้นเงิน ({outstandingChecks.length})</span>
                                <span className="font-mono">-{fmtAmt(totalOutChecks)}</span>
                            </div>
                            <div className="flex justify-between text-red-300">
                                <span>หัก 2. เงินโอนเข้ายังไม่บันทึกรับ ({unrecordedDeposits.length})</span>
                                <span className="font-mono">-{fmtAmt(totalUnrecorded)}</span>
                            </div>
                            <div className="flex justify-between border-t border-gray-700 pt-1 text-gray-200">
                                <span>ยอดคงเหลือหลังหักรายการ</span>
                                <span className="font-mono">{fmtAmt(afterDeduct)}</span>
                            </div>
                            <div className="flex justify-between text-emerald-300">
                                <span>บวก เช็คที่ได้รับยังไม่ขึ้นเงิน ({depositsInTransit.length})</span>
                                <span className="font-mono">+{fmtAmt(totalInTransit)}</span>
                            </div>
                            <div className="flex justify-between border-t-2 border-teal-500/60 pt-2 font-bold text-sm text-white">
                                <span>ยอดตามธนาคารหลังปรับปรุงแล้ว</span>
                                <span className="font-mono underline decoration-double">{fmtAmt(adjustedBankBalance)} ฿</span>
                            </div>
                            <div className="flex justify-between font-bold text-sm text-[#98FB98]">
                                <span>ยอดคงเหลือในทะเบียนคุมเงินฝากธนาคาร</span>
                                <span className="font-mono">{fmtAmt(ledgerBalance)} ฿</span>
                            </div>
                        </div>

                        {/* ประวัติงบเทียบยอดที่บันทึกไว้ */}
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-4 space-y-3">
                            <div className="font-bold text-sm text-teal-300 flex items-center gap-1.5">
                                <FileCheck2 className="w-4 h-4" /> ประวัติงบเทียบยอดที่บันทึกไว้ ({history.length} ฉบับ)
                            </div>

                            {history.length === 0 ? (
                                <div className="text-center text-gray-400 py-8">ยังไม่มีประวัติงบเทียบยอดเงินฝากธนาคาร</div>
                            ) : (
                                <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                                    {history.map(rec => {
                                        const b = bankAccounts.find(x => x.id === rec.bank_account_id)
                                        const balanced = Math.abs(Number(rec.difference_amount || 0)) < 0.005
                                        return (
                                            <div
                                                key={rec.id}
                                                className={`p-3 rounded-lg border bg-[#0B1528] space-y-1.5 ${editingRecordId === rec.id ? 'border-teal-400' : 'border-gray-700'
                                                    }`}
                                            >
                                                <div className="flex justify-between items-start gap-2">
                                                    <div>
                                                        <div className="font-bold text-white">
                                                            ณ วันที่ {toThaiShortDate(rec.as_of_date)}
                                                        </div>
                                                        <div className="text-[11px] text-teal-300">
                                                            {b ? getBankLabel(b) : 'บัญชีธนาคาร'}
                                                        </div>
                                                    </div>
                                                    <span
                                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${balanced
                                                                ? 'bg-emerald-900/70 text-emerald-300'
                                                                : 'bg-amber-900/70 text-amber-200'
                                                            }`}
                                                    >
                                                        {balanced ? 'ลงตัว 0.00' : `ต่าง ${fmtAmt(rec.difference_amount)}`}
                                                    </span>
                                                </div>

                                                <div className="flex justify-between text-[11px] font-mono text-gray-300">
                                                    <span>หลังปรับปรุง: {fmtAmt(rec.adjusted_bank_balance)}</span>
                                                    <span>ทะเบียนคุม: {fmtAmt(rec.ledger_balance)}</span>
                                                </div>

                                                <div className="flex justify-end gap-1.5 pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedBankId(rec.bank_account_id)
                                                            setAsOfDate(rec.as_of_date)
                                                        }}
                                                        className="px-2.5 py-1 bg-gray-700 hover:bg-gray-600 rounded font-bold text-white text-[11px]"
                                                    >
                                                        โหลดแก้ไข
                                                    </button>
                                                    <Link
                                                        href={`/smartschool/finance/bank-reconciliation/${rec.id}/preview`}
                                                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 rounded font-bold text-white text-[11px] flex items-center gap-1"
                                                    >
                                                        <Printer className="w-3 h-3" /> พิมพ์ A4
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteHistory(rec)}
                                                        className="p-1 text-red-400 hover:text-red-300"
                                                        title="ลบฉบับนี้"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}