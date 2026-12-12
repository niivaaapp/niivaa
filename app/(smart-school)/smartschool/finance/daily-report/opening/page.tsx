'use client'

import { FUND_CATALOG, REPORT_GROUP_META, ReportGroupCode } from '../../fund-types/fundCatalog'
import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
    ArrowLeft, Save, Plus, Trash2, CheckCircle2,
    AlertTriangle, Landmark, Wallet, Scale
} from 'lucide-react'
import { getOpeningBalanceSetup, saveOpeningBalanceReport } from '../actions'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../../accounts/page'

interface LoanRow {
    loan_no: string
    borrower_name: string
    fund_type: string
    amount: number
}

interface FundRow {
    fund_type: string
    bank_balance: number
    cash_balance: number
}

export default function OpeningBalanceSetupPage() {
    const router = useRouter()
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [school, setSchool] = useState<any>(null)
    const [allFundTypes, setAllFundTypes] = useState<string[]>([])
    const [schoolFundTypes, setSchoolFundTypes] = useState<any[]>([])
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})

    const [reportDate, setReportDate] = useState('2026-09-30')
    const [bankRows, setBankRows] = useState<any[]>([])
    const [loanRows, setLoanRows] = useState<LoanRow[]>([])
    const [fundRows, setFundRows] = useState<FundRow[]>([])

    useEffect(() => {
        try {
            const raw = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (raw) setLocalBankMap(JSON.parse(raw))
        } catch {
            // ignore
        }

        const load = async () => {
            const res = await getOpeningBalanceSetup()
            if (res.success && res.data) {
                const { school, bankAccounts, allFundTypes, schoolFundTypes, existingOpening, activeLoans } = res.data
                setSchool(school)
                setAllFundTypes(allFundTypes || [])
                setSchoolFundTypes(schoolFundTypes || [])

                if (existingOpening) {
                    setReportDate(existingOpening.report_date)
                    const prevBankMap = new Map<string, number>()
                        ; (existingOpening.bank_balances || []).forEach((b: any) => prevBankMap.set(b.account_code, Number(b.closing || 0)))
                    setBankRows(bankAccounts.map((b: any) => ({
                        ...b,
                        closing: prevBankMap.has(b.account_code) ? prevBankMap.get(b.account_code) : Number(b.opening_balance || 0)
                    })))
                    setLoanRows((existingOpening.outstanding_loans || []).map((l: any) => ({
                        loan_no: l.loan_no || '',
                        borrower_name: l.borrower_name || '',
                        fund_type: l.fund_type || allFundTypes?.[0] || 'เงินอุดหนุนรายหัว',
                        amount: Number(l.amount || 0)
                    })))
                    setFundRows((existingOpening.fund_balances || []).map((f: any) => ({
                        fund_type: f.fund_type,
                        bank_balance: Number(f.bank_balance ?? f.balance ?? 0),
                        cash_balance: Number(f.cash_balance ?? 0)
                    })))
                } else {
                    setBankRows(bankAccounts.map((b: any) => ({ ...b, closing: Number(b.opening_balance || 0) })))
                    setLoanRows(activeLoans.map((l: any) => ({
                        loan_no: l.loan_no,
                        borrower_name: l.borrower_name,
                        fund_type: l.fund_type || 'เงินอุดหนุนรายหัว',
                        amount: Number(l.loan_amount || 0)
                    })))
                    setFundRows([
                        { fund_type: 'เงินอุดหนุนรายหัว', bank_balance: 0, cash_balance: 0 },
                        { fund_type: 'เงินรายได้สถานศึกษา', bank_balance: 0, cash_balance: 0 }
                    ])
                }
            }
            setIsLoading(false)
        }
        load()
    }, [])

    // รวมประเภทเงินที่โรงเรียนตั้งค่าไว้ + ชุดมาตรฐาน ศธ. 2554 แยกตามกลุ่มรายงาน (ต้องอยู่เหนือ if (isLoading) return)
    const groupedFundOptions = useMemo(() => {
        const groups = new Map<ReportGroupCode, string[]>()
        REPORT_GROUP_META.forEach(m => groups.set(m.code, []))
        const seen = new Set<string>()

        const addOption = (group: ReportGroupCode, name?: string) => {
            const clean = (name || '').trim()
            if (!clean || seen.has(clean)) return
            seen.add(clean)
            const target = groups.get(group) || groups.get('OTHER_DEPOSIT')!
            target.push(clean)
        }

            // 1. ดึงจากที่โรงเรียนตั้งค่าไว้ใน core.school_fund_types ก่อน (ได้ชื่อย่อที่โรงเรียนตั้งเอง)
            ; (schoolFundTypes || []).forEach((sf: any) => {
                addOption((sf.report_group as ReportGroupCode) || 'OTHER_DEPOSIT', sf.fund_name)
            })

        // 2. เติมรายการมาตรฐานทั้งหมด (รวมเงินบำรุงการศึกษา ศธ. 2554)
        FUND_CATALOG.forEach(cat => {
            addOption(cat.report_group, cat.default_name)
        })

        // 3. เผื่อมีประเภทเงินจากฐานเดิม หรือที่ผูกอยู่ในแถวยอดยกมา/สัญญาเงินยืม
        allFundTypes.forEach(name => addOption('OTHER_DEPOSIT', name))
        fundRows.forEach((row: any) => addOption('OTHER_DEPOSIT', row.fund_type))
        loanRows.forEach((row: any) => addOption('OTHER_DEPOSIT', row.fund_type))

        return REPORT_GROUP_META.map(meta => ({
            code: meta.code,
            label: meta.label,
            items: groups.get(meta.code) || []
        })).filter(g => g.items.length > 0)
    }, [schoolFundTypes, allFundTypes, fundRows, loanRows])

    // รวมยอดลูกหนี้เงินยืมแยกตามประเภทเงิน
    const loanByFundMap = useMemo(() => {
        const map = new Map<string, number>()
        loanRows.forEach(l => {
            if (l.fund_type) map.set(l.fund_type, (map.get(l.fund_type) || 0) + Number(l.amount || 0))
        })
        return map
    }, [loanRows])

    // คำนวณยอดแต่ละแถวของฝั่งขวา (ฝากธนาคาร + เงินสด + ลูกหนี้เงินยืม)
    const computedFundRows = useMemo(() => {
        return fundRows.map(f => {
            const loanAmt = loanByFundMap.get(f.fund_type) || 0
            const total = Number(f.bank_balance || 0) + Number(f.cash_balance || 0) + loanAmt
            return { ...f, loan_balance: loanAmt, balance: total }
        })
    }, [fundRows, loanByFundMap])

    // ผลรวมฝั่งขวา
    const totalFundBank = useMemo(() => computedFundRows.reduce((s, f) => s + Number(f.bank_balance || 0), 0), [computedFundRows])
    const totalFundCash = useMemo(() => computedFundRows.reduce((s, f) => s + Number(f.cash_balance || 0), 0), [computedFundRows])
    const totalFundLoan = useMemo(() => computedFundRows.reduce((s, f) => s + Number(f.loan_balance || 0), 0), [computedFundRows])
    const fundTotal = useMemo(() => computedFundRows.reduce((s, f) => s + Number(f.balance || 0), 0), [computedFundRows])

    // ผลรวมฝั่งซ้าย (เงินสดคำนวณจาก totalFundCash อัตโนมัติ)
    const bankTotal = useMemo(() => bankRows.reduce((s, b) => s + Number(b.closing || 0), 0), [bankRows])
    const loanTotal = useMemo(() => loanRows.reduce((s, l) => s + Number(l.amount || 0), 0), [loanRows])
    const assetTotal = totalFundCash + bankTotal + loanTotal

    // ตรวจสอบความสัมพันธ์ 2 จุด: ยอดธนาคารตรงกัน และประเภทเงินในสัญญายืมครบในฝั่งขวา
    const bankDiff = Number((bankTotal - totalFundBank).toFixed(2))
    const loanDiff = Number((loanTotal - totalFundLoan).toFixed(2))
    const isBalanced = bankDiff === 0 && loanDiff === 0

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!school?.id) return
        if (!isBalanced) {
            alert('ยอดบัญชี 2 ฝั่งยังไม่สัมพันธ์กัน กรุณาตรวจสอบยอดฝากธนาคารและประเภทเงินของสัญญาเงินยืมให้ตรงกันก่อนบันทึก')
            return
        }
        setIsSaving(true)
        try {
            const res = await saveOpeningBalanceReport({
                schoolId: school.id,
                reportDate,
                cashClosing: totalFundCash,
                bankBalances: bankRows,
                outstandingLoans: loanRows.filter(l => l.loan_no.trim() && Number(l.amount) > 0),
                fundBalances: computedFundRows
            })
            if (res.success) {
                alert('บันทึกยอดยกมาเริ่มต้นเรียบร้อยแล้ว ระบบพร้อมสร้างรายงานประจำวันถัดไปทันที')
                router.push('/smartschool/finance/daily-report')
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSaving(false)
        }
    }

    if (isLoading) return <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">กำลังโหลดหน้าตั้งยอดยกมาเริ่มต้น...</div>

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6">
            <form onSubmit={handleSave} className="max-w-7xl mx-auto space-y-5">
                {/* HEADER */}
                <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                    <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
                </Link>
                <div className="bg-[#002B49] border border-amber-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-amber-300 flex items-center gap-2">
                            <Scale className="w-5 h-5" /> ตั้งยอดยกมาเริ่มต้น (นำเข้ารายงานเงินคงเหลือล่าสุดก่อนใช้ระบบ)
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            แยกยอดฝากธนาคารและเงินสดในแต่ละประเภทเงิน ระบบจะรวมเงินสดและตรวจดุลกับบัญชีธนาคารฝั่งซ้ายให้อัตโนมัติ
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="text-xs">
                            <label className="text-amber-200 block mb-1">วันที่ของรายงานฉบับตั้งต้น *</label>
                            <input
                                type="date"
                                value={reportDate}
                                onChange={e => setReportDate(e.target.value)}
                                className="bg-[#E8F8F5] text-[#002B49] font-bold rounded-lg px-3 py-1.5"
                                required
                            />
                        </div>
                        <button
                            type="submit"
                            disabled={isSaving || !isBalanced}
                            className={`px-5 py-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow transition mt-4 ${isBalanced
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-gray-700 text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            <Save className="w-4 h-4" /> บันทึกฐานยอดยกมา
                        </button>
                    </div>
                </div>

                {/* แถบตรวจสอบดุลบัญชี 2 ฝั่ง (Real-Time) */}
                <div className={`rounded-xl p-4 border flex flex-wrap justify-between items-center gap-4 text-xs ${isBalanced ? 'bg-emerald-950/50 border-emerald-500/70' : 'bg-red-950/50 border-red-500/70'
                    }`}>
                    <div className="space-y-1">
                        <div className="flex items-center gap-2 font-bold">
                            {isBalanced ? (
                                <><CheckCircle2 className="w-5 h-5 text-emerald-400" /><span className="text-emerald-300">ยอดเงินฝาก เงินสด และลูกหนี้เงินยืม 2 ฝั่งสัมพันธ์กันสมบูรณ์ พร้อมบันทึก</span></>
                            ) : (
                                <><AlertTriangle className="w-5 h-5 text-red-400" /><span className="text-red-300">ข้อมูล 2 ฝั่งยังไม่สัมพันธ์กัน กรุณาตรวจสอบรายการด้านล่าง:</span></>
                            )}
                        </div>
                        {bankDiff !== 0 && (
                            <div className="text-red-200 pl-7">
                                • ยอดฝากธนาคารฝั่งซ้าย ({bankTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}) ≠ ยอดฝากรวมทุกประเภทเงินฝั่งขวา ({totalFundBank.toLocaleString('th-TH', { minimumFractionDigits: 2 })}) [ผลต่าง {bankDiff.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿]
                            </div>
                        )}
                        {loanDiff !== 0 && (
                            <div className="text-amber-200 pl-7">
                                • มีสัญญาเงินยืมที่ระบุ &quot;ประเภทเงิน&quot; ยังไม่ได้เพิ่มแถวในตารางฝั่งขวา (ส่วนต่าง {loanDiff.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿) กรุณากดเพิ่มประเภทเงินนั้นในฝั่งขวา
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-5 font-mono">
                        <div>รวมฝั่งสภาพเงิน: <strong className="text-teal-300">{assetTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</strong></div>
                        <div>รวมฝั่งประเภทเงิน: <strong className="text-amber-300">{fundTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</strong></div>
                    </div>
                </div>

                {/* 2 คอลัมน์หลัก */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                    {/* ฝั่งซ้าย (5 คอลัมน์): สภาพเงิน */}
                    <div className="lg:col-span-5 space-y-4">
                        {/* 1.1 เงินสดในมือ (คำนวณอัตโนมัติ) */}
                        <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-1.5">
                            <div className="flex justify-between items-center">
                                <span className="font-bold text-teal-300 flex items-center gap-1.5"><Wallet className="w-4 h-4" /> 1.1 เงินสดในมือ (คำนวณรวมอัตโนมัติ)</span>
                                <span className="text-[10px] text-gray-400">ผลรวมช่องเงินสดฝั่งขวา</span>
                            </div>
                            <div className="w-full bg-[#0B1528] border border-teal-500/40 rounded-lg px-3 py-2 text-right font-mono font-bold text-[#98FB98] text-base">
                                {totalFundCash.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿
                            </div>
                        </div>

                        {/* 1.2 เงินฝากธนาคาร */}
                        <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-2.5">
                            <div className="flex justify-between items-center">
                                <span className="font-bold text-teal-300 flex items-center gap-1.5"><Landmark className="w-4 h-4" /> 1.2 เงินฝากธนาคาร ({bankRows.length} บัญชี)</span>
                                <span className="font-mono text-[#98FB98] font-bold">รวม {bankTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</span>
                            </div>
                            {bankRows.length === 0 ? (
                                <div className="text-gray-400">ยังไม่มีบัญชีเงินฝาก กรุณาตั้งค่าที่หน้า <Link href="/smartschool/finance/accounts" className="text-amber-300 underline">ตั้งค่าบัญชีเงินฝาก</Link> ก่อน</div>
                            ) : (
                                <div className="space-y-2">
                                    {bankRows.map((b, idx) => {
                                        const secret = localBankMap[b.account_code]
                                        return (
                                            <div key={b.id} className="flex items-center justify-between gap-2 bg-[#0B1528] p-2.5 rounded-lg border border-gray-700">
                                                <div className="min-w-0">
                                                    <div className="font-bold text-white truncate">
                                                        [{b.account_code}] {secret?.real_account_name || b.alias_name}
                                                    </div>
                                                    <div className="text-[11px] text-gray-400">
                                                        {b.fund_type} {secret?.real_account_no ? `• เลขที่ ${secret.real_account_no}` : ''}
                                                    </div>
                                                </div>
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    value={b.closing}
                                                    onChange={e => {
                                                        const val = Number(e.target.value) || 0
                                                        setBankRows(prev => prev.map((row, i) => i === idx ? { ...row, closing: val } : row))
                                                    }}
                                                    className="w-32 bg-[#002B49] border border-teal-500/50 rounded px-2 py-1.5 text-right font-mono font-bold text-[#98FB98]"
                                                />
                                            </div>
                                        )
                                    })}
                                </div>
                            )}
                        </div>

                        {/* 1.3 สัญญาการยืมเงินคงค้าง (ระบุประเภทเงินด้วย) */}
                        <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 space-y-2.5">
                            <div className="flex justify-between items-center">
                                <span className="font-bold text-teal-300">1.3 สัญญาการยืมเงินคงค้าง ({loanRows.length} สัญญา)</span>
                                <button
                                    type="button"
                                    onClick={() => setLoanRows(p => [...p, { loan_no: '', borrower_name: '', fund_type: allFundTypes[0] || 'เงินอุดหนุนรายหัว', amount: 0 }])}
                                    className="px-2.5 py-1 bg-teal-700 hover:bg-teal-600 rounded text-[11px] font-bold flex items-center gap-1"
                                >
                                    <Plus className="w-3 h-3" /> เพิ่มสัญญาค้าง
                                </button>
                            </div>
                            {loanRows.length === 0 ? (
                                <div className="text-gray-400 text-[11px]">- ไม่มีลูกหนี้เงินยืมคงค้าง ณ วันตั้งต้น -</div>
                            ) : (
                                <div className="space-y-2">
                                    {loanRows.map((l, idx) => (
                                        <div key={idx} className="bg-[#0B1528] p-2.5 rounded-lg border border-gray-700 space-y-1.5">
                                            <div className="grid grid-cols-12 gap-1.5 items-center">
                                                <input type="text" placeholder="เลข บย." value={l.loan_no} onChange={e => setLoanRows(p => p.map((r, i) => i === idx ? { ...r, loan_no: e.target.value } : r))} className="col-span-3 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-amber-300 font-bold" />
                                                <input type="text" placeholder="ชื่อผู้ยืม" value={l.borrower_name} onChange={e => setLoanRows(p => p.map((r, i) => i === idx ? { ...r, borrower_name: e.target.value } : r))} className="col-span-5 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-white" />
                                                <input type="number" step="0.01" placeholder="บาท" value={l.amount || ''} onChange={e => setLoanRows(p => p.map((r, i) => i === idx ? { ...r, amount: Number(e.target.value) || 0 } : r))} className="col-span-3 bg-[#002B49] border border-gray-600 rounded px-2 py-1 text-right font-mono text-[#98FB98]" />
                                                <button type="button" onClick={() => setLoanRows(p => p.filter((_, i) => i !== idx))} className="col-span-1 text-red-400 hover:text-red-300 flex justify-center">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-[10px] text-amber-300 shrink-0">ประเภทเงิน:</span>
                                                <select
                                                    value={l.fund_type}
                                                    onChange={e => setLoanRows(p => p.map((r, i) => i === idx ? { ...r, fund_type: e.target.value } : r))}
                                                    className="flex-1 bg-[#002B49] border border-amber-500/40 rounded px-2 py-1 text-[11px] text-amber-200"
                                                >
                                                    {groupedFundOptions.map((group) => (
                                                        <optgroup key={group.code} label={group.label} className="bg-[#0B1528] text-teal-300 font-bold">
                                                            {group.items.map((name) => (
                                                                <option key={name} value={name} className="bg-[#0B1528] text-white font-normal">
                                                                    {name}
                                                                </option>
                                                            ))}
                                                        </optgroup>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div className="pt-1 border-t border-gray-700 flex justify-between text-[11px] font-bold">
                                <span className="text-gray-300">รวมลูกหนี้เงินยืมคงค้าง</span>
                                <span className="font-mono text-amber-300">{loanTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })} ฿</span>
                            </div>
                        </div>
                    </div>

                    {/* ฝั่งขวา (7 คอลัมน์): ทะเบียนคุมเงินแยกประเภท (แยก ฝากธนาคาร / เงินสด / ยืม) */}
                    <div className="lg:col-span-7 bg-[#002B49] border border-amber-500/40 rounded-xl p-4 space-y-3 h-fit">
                        <div className="flex justify-between items-center border-b border-gray-700 pb-2">
                            <span className="font-bold text-amber-300">2. ยอดคงเหลือแยกตามประเภทเงิน (แยกเงินฝากธนาคาร / เงินสด)</span>
                            <button
                                type="button"
                                onClick={() => setFundRows(p => [...p, { fund_type: allFundTypes[0] || '', bank_balance: 0, cash_balance: 0 }])}
                                className="px-2.5 py-1 bg-amber-600 hover:bg-amber-500 rounded text-[11px] font-bold flex items-center gap-1 text-white"
                            >
                                <Plus className="w-3 h-3" /> เพิ่มประเภทเงิน
                            </button>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead className="text-gray-300 border-b border-gray-700 text-xs">
                                    <tr>
                                        <th className="py-2 pr-2 text-left w-full">ประเภทเงิน</th>
                                        <th className="py-2 px-1 text-right w-px whitespace-nowrap text-teal-300">ฝากธนาคาร (฿)</th>
                                        <th className="py-2 px-1 text-right w-px whitespace-nowrap text-[#98FB98]">เงินสด (฿)</th>
                                        <th className="py-2 px-1.5 text-right w-px whitespace-nowrap text-amber-200">ลูกหนี้ยืม (฿)</th>
                                        <th className="py-2 px-1.5 text-right w-px whitespace-nowrap text-amber-300">รวมคงเหลือ</th>
                                        <th className="py-2 pl-1 w-px"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-700/70">
                                    {computedFundRows.map((f, idx) => (
                                        <tr key={idx}>
                                            <td className="py-2 pr-2 w-full">
                                                <select
                                                    value={f.fund_type}
                                                    onChange={e => setFundRows(p => p.map((r, i) => i === idx ? { ...r, fund_type: e.target.value } : r))}
                                                    style={{ minWidth: '230px' }}
                                                    className="w-full bg-[#0B1528] border border-gray-600 rounded px-2 py-1.5 text-white text-xs"
                                                >
                                                    {groupedFundOptions.map((group) => (
                                                        <optgroup key={group.code} label={group.label} className="bg-[#0B1528] text-teal-300 font-bold">
                                                            {group.items.map((name) => (
                                                                <option key={name} value={name} className="bg-[#0B1528] text-white font-normal">
                                                                    {name}
                                                                </option>
                                                            ))}
                                                        </optgroup>
                                                    ))}
                                                </select>
                                            </td>
                                            <td className="py-2 px-1 w-px whitespace-nowrap text-right">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    value={f.bank_balance}
                                                    onChange={e => setFundRows(p => p.map((r, i) => i === idx ? { ...r, bank_balance: Number(e.target.value) || 0 } : r))}
                                                    className="w-24 bg-[#0B1528] border border-teal-500/50 rounded px-2 py-1.5 text-right font-mono text-teal-200"
                                                />
                                            </td>
                                            <td className="py-2 px-1 w-px whitespace-nowrap text-right">
                                                <input
                                                    type="number"
                                                    step="0.01"
                                                    value={f.cash_balance}
                                                    onChange={e => setFundRows(p => p.map((r, i) => i === idx ? { ...r, cash_balance: Number(e.target.value) || 0 } : r))}
                                                    className="w-24 bg-[#0B1528] border border-emerald-500/50 rounded px-2 py-1.5 text-right font-mono text-[#98FB98]"
                                                />
                                            </td>
                                            <td className="py-2 px-1.5 w-px whitespace-nowrap text-right font-mono text-amber-200">
                                                {f.loan_balance.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                            </td>
                                            <td className="py-2 px-1.5 w-px whitespace-nowrap text-right font-mono font-bold text-amber-300">
                                                {f.balance.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                                            </td>
                                            <td className="py-2 pl-1 w-px text-center">
                                                <button type="button" onClick={() => setFundRows(p => p.filter((_, i) => i !== idx))} className="text-red-400 hover:text-red-300">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t-2 border-gray-600 font-bold bg-[#0B1528]/60">
                                        <td className="py-2.5 px-2 text-right text-gray-300">รวมทั้งสิ้น</td>
                                        <td className="py-2.5 px-1 text-right font-mono text-teal-300">{totalFundBank.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="py-2.5 px-1 text-right font-mono text-[#98FB98]">{totalFundCash.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="py-2.5 px-1 text-right font-mono text-amber-200">{totalFundLoan.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td className="py-2.5 px-1 text-right font-mono text-amber-300">{fundTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</td>
                                        <td></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    )
}