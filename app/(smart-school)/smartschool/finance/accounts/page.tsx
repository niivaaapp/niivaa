'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import {
    Landmark, Plus, Trash2, ShieldCheck, Download, Upload,
    KeyRound, Eye, EyeOff, Save, ArrowLeft, Eraser, BookOpen, Scale
} from 'lucide-react'
import BankAccountGuideDrawer from './BankAccountGuideDrawer'
import {
    getBankAccounts,
    saveBankAccount,
    updateBankAccountType,
    deleteBankAccount,
    type BankAccountType
} from './actions'

export const LOCAL_BANK_MAP_KEY = 'niivaa_bank_local_map_v1'

export interface LocalBankSecret {
    real_account_name: string
    real_account_no: string
    real_current_account_no?: string
    branch_name?: string
}

export const BANK_ACCOUNT_TYPE_OPTIONS: Array<{ value: BankAccountType; label: string }> = [
    { value: 'SAVINGS', label: 'บัญชีออมทรัพย์' },
    { value: 'SAVINGS_WITH_CURRENT', label: 'ออมทรัพย์คู่ขนานกระแสรายวัน' },
    { value: 'CURRENT', label: 'บัญชีกระแสรายวันเดี่ยว' }
]

export default function BankAccountsSetupPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [updatingTypeId, setUpdatingTypeId] = useState<string | null>(null)
    const [school, setSchool] = useState<any>(null)
    const [accounts, setAccounts] = useState<any[]>([])
    const [fundTypes, setFundTypes] = useState<string[]>([])

    const [isGuideOpen, setIsGuideOpen] = useState(false)
    // ข้อมูลจับคู่เลขบัญชีจริง (เก็บเฉพาะบนเครื่องนี้ ไม่ส่งขึ้น Cloud)
    const [localMap, setLocalMap] = useState<Record<string, LocalBankSecret>>({})
    const [showRealNumbers, setShowRealNumbers] = useState(true)
    const fileInputRef = useRef<HTMLInputElement>(null)

    const [form, setForm] = useState({
        account_code: 'BNK-01',
        alias_name: '',
        bank_name: 'กรุงไทย',
        fund_type: 'เงินอุดหนุนรายหัว',
        account_type: 'SAVINGS' as BankAccountType,
        opening_balance: 0
    })

    const loadData = async () => {
        setIsLoading(true)
        const res = await getBankAccounts()
        if (res.success && res.data) {
            setSchool(res.data.school)
            setAccounts(res.data.accounts)
            setFundTypes(res.data.fundTypes)
            const nextNum = String(res.data.accounts.length + 1).padStart(2, '0')
            setForm(p => ({ ...p, account_code: `BNK-${nextNum}` }))
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadData()
        try {
            const raw = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (raw) setLocalMap(JSON.parse(raw))
        } catch {
            // ignore parse error
        }
    }, [])

    const persistLocalMap = (next: Record<string, LocalBankSecret>) => {
        setLocalMap(next)
        try {
            localStorage.setItem(LOCAL_BANK_MAP_KEY, JSON.stringify(next))
        } catch {
            // ignore storage error
        }
    }

    const handleLocalChange = (code: string, field: keyof LocalBankSecret, val: string) => {
        const current: LocalBankSecret = localMap[code] || {
            real_account_name: '',
            real_account_no: '',
            real_current_account_no: '',
            branch_name: ''
        }
        persistLocalMap({ ...localMap, [code]: { ...current, [field]: val } })
    }

    const handleAddAccount = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!school?.id || !form.account_code.trim() || !form.alias_name.trim()) return
        const res = await saveBankAccount({ schoolId: school.id, ...form })
        if (res.success) {
            setForm(p => ({ ...p, alias_name: '', account_type: 'SAVINGS', opening_balance: 0 }))
            await loadData()
        } else {
            alert('บันทึกไม่สำเร็จ: ' + res.error)
        }
    }

    const handleChangeAccountType = async (id: string, nextType: BankAccountType) => {
        setUpdatingTypeId(id)
        try {
            const res = await updateBankAccountType(id, nextType)
            if (res.success) {
                setAccounts(prev => prev.map(a => (a.id === id ? { ...a, account_type: nextType } : a)))
            } else {
                alert('เปลี่ยนประเภทบัญชีไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setUpdatingTypeId(null)
        }
    }

    const handleDelete = async (id: string, code: string) => {
        if (!confirm(`ยืนยันลบบัญชีรหัส ${code} ใช่หรือไม่?`)) return
        const res = await deleteBankAccount(id)
        if (res.success) await loadData()
        else alert('ลบไม่สำเร็จ: ' + res.error)
    }

    // ส่งออกไฟล์กุญแจ (.json) เก็บไว้บนเครื่องหรือแฟลชไดรฟ์
    const handleExportKeyFile = () => {
        const blob = new Blob([JSON.stringify(localMap, null, 2)], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `bank-key-${school?.name || 'school'}.json`
        a.click()
        URL.revokeObjectURL(url)
    }

    // นำเข้าไฟล์กุญแจ (.json) จากเครื่องผู้ใช้
    const handleImportKeyFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = ev => {
            try {
                const parsed = JSON.parse(String(ev.target?.result || '{}'))
                persistLocalMap(parsed)
                alert('นำเข้าไฟล์กุญแจเลขที่บัญชีเรียบร้อยแล้ว (เก็บเฉพาะในเครื่องนี้)')
            } catch {
                alert('ไฟล์ไม่ถูกต้อง กรุณาเลือกไฟล์ .json ที่ส่งออกจากระบบ')
            }
        }
        reader.readAsText(file)
        e.target.value = ''
    }

    const handleClearLocalKeys = () => {
        if (!confirm('ล้างเลขที่บัญชีจริงออกจากเบราว์เซอร์เครื่องนี้ทั้งหมดใช่หรือไม่? (ข้อมูลรหัสแทนบน Cloud ยังอยู่ครบ)')) return
        localStorage.removeItem(LOCAL_BANK_MAP_KEY)
        setLocalMap({})
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <div className="max-w-7xl mx-auto space-y-5">
                {/* HEADER */}
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/loans" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับระบบการเงิน / ทะเบียนเงินยืม
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Landmark className="w-5 h-5" /> ตั้งค่าบัญชีเงินฝากธนาคาร &amp; กุญแจจับคู่เลขบัญชีประจำเครื่อง
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            ระบบ Cloud เก็บเฉพาะรหัสแทน (เช่น BNK-01) และรูปแบบบัญชี ส่วนชื่อ สาขา และเลขที่บัญชีจริงเก็บไว้เฉพาะบนเครื่องนี้เพื่อสวมตอนพิมพ์ PDF เท่านั้น
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                        <input ref={fileInputRef} type="file" accept=".json" onChange={handleImportKeyFile} className="hidden" />
                        <Link href="/smartschool/finance/bank-ledgers" className="px-3 py-2 bg-sky-700 hover:bg-sky-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Landmark className="w-4 h-4" /> ทะเบียนคุมเงินฝากธนาคาร
                        </Link>
                        <Link href="/smartschool/finance/bank-reconciliation" className="px-3 py-2 bg-purple-700 hover:bg-purple-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Scale className="w-4 h-4" /> งบเทียบยอดธนาคาร
                        </Link>
                        <button
                            type="button"
                            onClick={() => setIsGuideOpen(true)}
                            className="px-3 py-2 bg-teal-700/80 hover:bg-teal-600 border border-teal-400/50 rounded-lg font-bold flex items-center gap-1.5"
                        >
                            <BookOpen className="w-4 h-4 text-[#98FB98]" /> คู่มือการใช้งาน
                        </button>
                        <button type="button" onClick={() => fileInputRef.current?.click()} className="px-3 py-2 bg-blue-700 hover:bg-blue-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Upload className="w-4 h-4" /> นำเข้าไฟล์กุญแจ (.json)
                        </button>
                        <button type="button" onClick={handleExportKeyFile} className="px-3 py-2 bg-emerald-700 hover:bg-emerald-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Download className="w-4 h-4" /> สำรองไฟล์กุญแจ (.json)
                        </button>
                        <button type="button" onClick={handleClearLocalKeys} className="px-3 py-2 bg-red-900/70 hover:bg-red-800 border border-red-500/50 rounded-lg font-bold flex items-center gap-1.5">
                            <Eraser className="w-4 h-4" /> ล้างกุญแจจากเครื่องนี้
                        </button>
                    </div>
                </div>

                {/* กล่องเพิ่มบัญชี (ขึ้น Cloud เฉพาะรหัสแทน) */}
                <form onSubmit={handleAddAccount} className="bg-[#002B49] border border-teal-500/40 rounded-xl p-5 space-y-3 text-xs">
                    <div className="font-bold text-teal-300 flex items-center gap-1.5">
                        <Plus className="w-4 h-4" /> เพิ่มบัญชีเงินฝาก (บันทึกเฉพาะรหัสแทนขึ้น Cloud — ห้ามกรอกเลขบัญชีจริงในแถวนี้)
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
                        <div>
                            <label className="text-gray-300 block mb-1">รหัสแทน *</label>
                            <input
                                type="text"
                                value={form.account_code}
                                onChange={e => setForm(p => ({ ...p, account_code: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-teal-500/60 rounded px-2.5 py-2 text-amber-300 font-bold"
                                required
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">ชื่อเรียกแทน *</label>
                            <input
                                type="text"
                                value={form.alias_name}
                                onChange={e => setForm(p => ({ ...p, alias_name: e.target.value }))}
                                placeholder="เช่น บช.อุดหนุนทั่วไป (เล่ม 1)"
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                                required
                            />
                        </div>
                        <div>
                            <label className="text-gray-300 block mb-1">ธนาคาร</label>
                            <input
                                type="text"
                                value={form.bank_name}
                                onChange={e => setForm(p => ({ ...p, bank_name: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            />
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-amber-300 block mb-1">รูปแบบบัญชีธนาคาร</label>
                            <select
                                value={form.account_type}
                                onChange={e => setForm(p => ({ ...p, account_type: e.target.value as BankAccountType }))}
                                className="w-full bg-[#0B1528] border border-amber-500/50 rounded px-2.5 py-2 text-amber-200"
                            >
                                {BANK_ACCOUNT_TYPE_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        </div>

                        <div className="md:col-span-3">
                            <label className="text-gray-300 block mb-1">ประเภทเงินหลักที่ผูกกับบัญชี</label>
                            <select
                                value={form.fund_type}
                                onChange={e => setForm(p => ({ ...p, fund_type: e.target.value }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-white"
                            >
                                {fundTypes.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </div>
                        <div className="md:col-span-2">
                            <label className="text-gray-300 block mb-1">ยอดยกมาต้นปี (฿)</label>
                            <input
                                type="number"
                                step="0.01"
                                value={form.opening_balance}
                                onChange={e => setForm(p => ({ ...p, opening_balance: Number(e.target.value) || 0 }))}
                                className="w-full bg-[#0B1528] border border-gray-600 rounded px-2.5 py-2 text-right font-mono text-[#98FB98]"
                            />
                        </div>
                        <div>
                            <button type="submit" className="w-full py-2 bg-[#008080] hover:bg-[#006666] rounded font-bold flex items-center justify-center gap-1">
                                <Save className="w-4 h-4" /> เพิ่มบัญชี
                            </button>
                        </div>
                    </div>
                </form>

                {/* ตารางจับคู่ Cloud <-> Local */}
                <div className="bg-[#002B49] border border-amber-500/50 rounded-xl overflow-hidden shadow-xl">
                    <div className="px-5 py-3 bg-[#0B1528] border-b border-gray-700 flex flex-wrap justify-between items-center gap-2">
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                            ตารางจับคู่รหัสแทน (Cloud) กับเลขที่บัญชีจริงและสาขา (เก็บเฉพาะในเบราว์เซอร์เครื่องนี้)
                        </div>
                        <button type="button" onClick={() => setShowRealNumbers(p => !p)} className="text-xs text-teal-300 hover:underline flex items-center gap-1">
                            {showRealNumbers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {showRealNumbers ? 'ซ่อนเลขบัญชีจริง' : 'แสดงเลขบัญชีจริง'}
                        </button>
                    </div>

                    {isLoading ? (
                        <div className="p-8 text-center text-teal-300 text-sm">กำลังโหลดข้อมูลบัญชี...</div>
                    ) : accounts.length === 0 ? (
                        <div className="p-8 text-center text-gray-400 text-sm">ยังไม่มีบัญชีเงินฝาก กรุณาเพิ่มบัญชีด้านบนก่อนครับ</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left border-collapse">
                                <thead className="bg-[#0B1528]/70 text-teal-300 border-b border-gray-700">
                                    <tr>
                                        <th className="py-2.5 px-3 w-24">รหัส (Cloud)</th>
                                        <th className="py-2.5 px-3 min-w-[230px]">ชื่อเรียกแทน / ประเภทเงิน / รูปแบบบัญชี</th>
                                        <th className="py-2.5 px-3 w-28 text-right">ยอดยกมา (฿)</th>
                                        <th className="py-2.5 px-3 min-w-[240px] text-amber-300">
                                            <span className="flex items-center gap-1">
                                                <KeyRound className="w-3.5 h-3.5" /> ชื่อบัญชีจริง &amp; สาขา (เฉพาะเครื่องนี้)
                                            </span>
                                        </th>
                                        <th className="py-2.5 px-3 min-w-[210px] text-amber-300">
                                            เลขที่บัญชีจริง / คู่ขนาน (เฉพาะเครื่องนี้)
                                        </th>
                                        <th className="py-2.5 px-3 w-14 text-center">ลบ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700">
                                    {accounts.map(acc => {
                                        const secret: LocalBankSecret = localMap[acc.account_code] || {
                                            real_account_name: '',
                                            real_account_no: '',
                                            real_current_account_no: '',
                                            branch_name: ''
                                        }
                                        const accType: BankAccountType = acc.account_type || 'SAVINGS'

                                        return (
                                            <tr key={acc.id} className="hover:bg-[#0B1528]/40 align-top">
                                                <td className="py-3 px-3 font-bold text-amber-300 whitespace-nowrap">
                                                    {acc.account_code}
                                                </td>
                                                <td className="py-2.5 px-3 space-y-1.5">
                                                    <div>
                                                        <div className="font-bold text-white">{acc.alias_name} ({acc.bank_name})</div>
                                                        <div className="text-[11px] text-teal-300">{acc.fund_type}</div>
                                                    </div>
                                                    <select
                                                        value={accType}
                                                        disabled={updatingTypeId === acc.id}
                                                        onChange={e => handleChangeAccountType(acc.id, e.target.value as BankAccountType)}
                                                        className="w-full bg-[#0B1528] border border-amber-500/40 rounded px-2 py-1 text-[11px] text-amber-200 disabled:opacity-60"
                                                    >
                                                        {BANK_ACCOUNT_TYPE_OPTIONS.map(opt => (
                                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                        ))}
                                                    </select>
                                                </td>
                                                <td className="py-3 px-3 text-right font-mono text-[#98FB98] whitespace-nowrap">
                                                    {Number(acc.opening_balance || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                                </td>
                                                <td className="py-2.5 px-2 space-y-1.5">
                                                    <input
                                                        type="text"
                                                        value={secret.real_account_name || ''}
                                                        onChange={e => handleLocalChange(acc.account_code, 'real_account_name', e.target.value)}
                                                        placeholder="กรอกชื่อบัญชีจริงสำหรับพิมพ์ PDF..."
                                                        className="w-full bg-[#0B1528] border border-amber-500/40 rounded px-2 py-1.5 text-amber-100 focus:border-amber-400 focus:outline-none"
                                                    />
                                                    <input
                                                        type="text"
                                                        value={secret.branch_name || ''}
                                                        onChange={e => handleLocalChange(acc.account_code, 'branch_name', e.target.value)}
                                                        placeholder="สาขาธนาคาร เช่น รัตนบุรี"
                                                        className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1 text-[11px] text-gray-200 focus:border-teal-400 focus:outline-none"
                                                    />
                                                </td>
                                                <td className="py-2.5 px-2 space-y-1.5">
                                                    <div>
                                                        <span className="text-[10px] text-gray-400 block mb-0.5">
                                                            {accType === 'CURRENT'
                                                                ? 'เลขบัญชีกระแสรายวัน'
                                                                : accType === 'SAVINGS_WITH_CURRENT'
                                                                    ? 'เลขบัญชีออมทรัพย์ (เล่มหลัก)'
                                                                    : 'เลขบัญชีออมทรัพย์'}
                                                        </span>
                                                        <input
                                                            type={showRealNumbers ? 'text' : 'password'}
                                                            value={secret.real_account_no || ''}
                                                            onChange={e => handleLocalChange(acc.account_code, 'real_account_no', e.target.value)}
                                                            placeholder="xxx-x-xxxxx-x"
                                                            className="w-full bg-[#0B1528] border border-amber-500/40 rounded px-2 py-1.5 font-mono text-amber-200 focus:border-amber-400 focus:outline-none"
                                                        />
                                                    </div>

                                                    {accType === 'SAVINGS_WITH_CURRENT' && (
                                                        <div>
                                                            <span className="text-[10px] text-amber-300 block mb-0.5">
                                                                เลขบัญชีกระแสรายวันคู่ขนาน
                                                            </span>
                                                            <input
                                                                type={showRealNumbers ? 'text' : 'password'}
                                                                value={secret.real_current_account_no || ''}
                                                                onChange={e => handleLocalChange(acc.account_code, 'real_current_account_no', e.target.value)}
                                                                placeholder="เลขบัญชีกระแสรายวัน..."
                                                                className="w-full bg-[#0B1528] border border-purple-400/60 rounded px-2 py-1.5 font-mono text-purple-200 focus:border-purple-300 focus:outline-none"
                                                            />
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 px-2 text-center">
                                                    <button type="button" onClick={() => handleDelete(acc.id, acc.account_code)} className="text-red-400 hover:text-red-300 p-1">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
            <BankAccountGuideDrawer isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
        </div>
    )
}