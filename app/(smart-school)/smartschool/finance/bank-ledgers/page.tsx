'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    Landmark, Printer, ArrowLeft, Eye, EyeOff, Filter,
    ArrowDownCircle, ArrowUpCircle, BookOpen, AlertTriangle, UserCheck
} from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../accounts/page'
import { getBankLedgerSetup, getBankLedgerStatement, BankAccountItem, BankLedgerRow } from './actions'

const LOCAL_BANK_BRANCH_KEY = 'niivaa_bank_branch_map_v1'

const THAI_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const FISCAL_MONTH_OPTIONS = [
    { value: 0, label: 'ทั้งปีงบประมาณ (ต.ค. – ก.ย.)' },
    { value: 10, label: 'ตุลาคม' },
    { value: 11, label: 'พฤศจิกายน' },
    { value: 12, label: 'ธันวาคม' },
    { value: 1, label: 'มกราคม' },
    { value: 2, label: 'กุมภาพันธ์' },
    { value: 3, label: 'มีนาคม' },
    { value: 4, label: 'เมษายน' },
    { value: 5, label: 'พฤษภาคม' },
    { value: 6, label: 'มิถุนายน' },
    { value: 7, label: 'กรกฎาคม' },
    { value: 8, label: 'สิงหาคม' },
    { value: 9, label: 'กันยายน' }
]

const getCurrentThaiFiscalYear = () => {
    const now = new Date()
    const m = now.getMonth() + 1
    return m >= 10 ? now.getFullYear() + 544 : now.getFullYear() + 543
}

const toThaiShortDate = (dateStr?: string | null) => {
    if (!dateStr) return '-'
    const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    const d = match
        ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
        : new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    const dd = String(d.getDate()).padStart(2, '0')
    const yy = String(d.getFullYear() + 543).slice(-2)
    return `${dd} ${THAI_SHORT_MONTHS[d.getMonth()]} ${yy}`
}

const fmtAmt = (val?: number | null, showZero = false) => {
    if (val === null || val === undefined) return ''
    const n = Number(val)
    if (Math.abs(n) < 0.005 && !showZero) return ''
    return n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export default function BankDepositLedgersPage() {
    const defaultFY = useMemo(() => getCurrentThaiFiscalYear(), [])
    const fyOptions = useMemo(() => [defaultFY - 2, defaultFY - 1, defaultFY, defaultFY + 1], [defaultFY])

    const [fiscalYear, setFiscalYear] = useState(defaultFY)
    const [monthFilter, setMonthFilter] = useState<number>(0)
    const [onlyClosedReports, setOnlyClosedReports] = useState(false)
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [showPersonName, setShowPersonName] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    const [bankAccounts, setBankAccounts] = useState<BankAccountItem[]>([])
    const [selectedBankId, setSelectedBankId] = useState<string>('')
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [branchMap, setBranchMap] = useState<Record<string, string>>({})

    const [statement, setStatement] = useState<any>(null)
    const [isLoadingSetup, setIsLoadingSetup] = useState(true)
    const [isLoadingStmt, setIsLoadingStmt] = useState(false)

    useEffect(() => {
        try {
            const rawBank = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (rawBank) setLocalBankMap(JSON.parse(rawBank))
            const rawBranch = localStorage.getItem(LOCAL_BANK_BRANCH_KEY)
            if (rawBranch) setBranchMap(JSON.parse(rawBranch))
        } catch {
            // ignore
        }

        const init = async () => {
            setIsLoadingSetup(true)
            const res = await getBankLedgerSetup()
            if (res.success && res.data) {
                const list = res.data.bankAccounts || []
                setBankAccounts(list)
                if (list.length > 0) setSelectedBankId(prev => prev || list[0].id)
            }
            setIsLoadingSetup(false)
        }
        init()
    }, [])

    useEffect(() => {
        if (!selectedBankId) return
        const loadStmt = async () => {
            setIsLoadingStmt(true)
            const res = await getBankLedgerStatement({
                bankAccountId: selectedBankId,
                fiscalYear,
                monthFilter: monthFilter > 0 ? monthFilter : null,
                onlyClosedReports
            })
            if (res.success && res.data) setStatement(res.data)
            setIsLoadingStmt(false)
        }
        loadStmt()
    }, [selectedBankId, fiscalYear, monthFilter, onlyClosedReports])

    const handleBranchChange = (accountCode: string, val: string) => {
        const next = { ...branchMap, [accountCode]: val }
        setBranchMap(next)
        try {
            localStorage.setItem(LOCAL_BANK_BRANCH_KEY, JSON.stringify(next))
        } catch {
            // ignore
        }
    }

    const getBankDisplay = (bank: { account_code: string; alias_name: string; bank_name?: string | null }) => {
        const secret = localBankMap[bank.account_code]
        const displayName = showRealBankInfo && secret?.real_account_name ? secret.real_account_name : bank.alias_name
        const displayNo = showRealBankInfo && secret?.real_account_no ? secret.real_account_no : `[${bank.account_code}]`
        const rawBankName = bank.bank_name?.trim() || 'กรุงไทย'
        const displayBankName = rawBankName.startsWith('ธนาคาร') ? rawBankName : `ธนาคาร${rawBankName}`
        const displayBranch = branchMap[bank.account_code] || ''
        return { displayName, displayNo, displayBankName, displayBranch }
    }

    const activeBankInfo = statement?.bank ? getBankDisplay(statement.bank) : null
    const rows: BankLedgerRow[] = statement?.rows || []

    const fontStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif"
    }

    return (
        <div className="min-h-screen bg-[#0B1528] text-white p-4 md:p-6 print:bg-white print:text-black print:p-0">
            {/* ================= TOOLBAR & KPI (ซ่อนตอนพิมพ์) ================= */}
            <Link href="/smartschool" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้าหลัก SmartSchool
            </Link>

            <div className="max-w-[1440px] mx-auto space-y-4 mb-5 print:hidden">
                <div className="bg-[#002B49] border border-teal-500/60 rounded-xl p-5 flex flex-wrap justify-between items-center gap-3 shadow-xl">
                    <div>
                        <Link href="/smartschool/finance/daily-report" className="text-xs text-teal-300 hover:underline flex items-center gap-1 mb-1">
                            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายงานเงินคงเหลือประจำวัน
                        </Link>
                        <h1 className="text-xl font-bold text-[#98FB98] flex items-center gap-2">
                            <Landmark className="w-5 h-5" /> ทะเบียนคุมเงินฝากธนาคารอัตโนมัติ
                        </h1>
                        <p className="text-xs text-gray-300 mt-0.5">
                            อัปเดตยอดฝาก–ถอน–คงเหลืออัตโนมัติแยกตามสมุดคู่ฝากทุกเล่ม (รองรับนำฝาก ถอน รับโอน จ่ายเช็ค ดอกเบี้ย และค่าธรรมเนียม)
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Link href="/smartschool/finance/accounts" className="px-3 py-2 bg-amber-700 hover:bg-amber-600 rounded-lg font-bold flex items-center gap-1.5">
                            <Landmark className="w-4 h-4" /> ตั้งค่าบัญชีธนาคาร
                        </Link>
                        <Link href="/smartschool/finance/ledgers" className="px-3 py-2 bg-teal-800 hover:bg-teal-700 rounded-lg font-bold flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" /> ทะเบียนคุมเงินนอกฯ
                        </Link>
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
                            onClick={() => setShowPersonName(p => !p)}
                            className={`px-3 py-2 rounded-lg font-bold border flex items-center gap-1 ${showPersonName ? 'bg-emerald-800 border-emerald-400' : 'bg-[#0B1528] border-gray-600 text-gray-300'}`}
                            title="สลับระหว่างแสดงชื่อผู้รับเงิน/ผู้นำฝากจากระบบ กับเว้นว่างไว้เซ็นชื่อ"
                        >
                            <UserCheck className="w-3.5 h-3.5" />
                            {showPersonName ? 'แสดงชื่อผู้รับ/นำฝาก' : 'เว้นช่องเซ็นชื่อ'}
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
                            <Printer className="w-4 h-4" /> พิมพ์ A4 แนวนอน
                        </button>
                    </div>
                </div>

                {/* แถบเลือกบัญชีธนาคาร + ปีงบฯ + เดือน + สาขา */}
                <div className="bg-[#002B49] border border-teal-500/40 rounded-xl p-4 flex flex-wrap items-end gap-3 text-xs">
                    <div className="flex-1 min-w-[260px]">
                        <label className="text-teal-300 font-bold block mb-1">เลือกบัญชีเงินฝากธนาคาร:</label>
                        <select
                            value={selectedBankId}
                            onChange={e => setSelectedBankId(e.target.value)}
                            disabled={isLoadingSetup}
                            className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold text-sm"
                        >
                            {bankAccounts.map(b => {
                                const info = getBankDisplay(b)
                                return (
                                    <option key={b.id} value={b.id} className="bg-[#0B1528] text-white">
                                        [{b.account_code}] {info.displayName} ({info.displayNo})
                                    </option>
                                )
                            })}
                        </select>
                    </div>

                    {statement?.bank && (
                        <div className="w-44">
                            <label className="text-amber-300 block mb-1">สาขาธนาคาร (เก็บในเครื่อง)</label>
                            <input
                                type="text"
                                value={branchMap[statement.bank.account_code] || ''}
                                onChange={e => handleBranchChange(statement.bank.account_code, e.target.value)}
                                placeholder="เช่น รัตนบุรี"
                                className="w-full bg-[#0B1528] border border-amber-500/50 rounded-lg px-3 py-2 text-amber-200"
                            />
                        </div>
                    )}

                    <div className="w-40">
                        <label className="text-gray-300 block mb-1">ปีงบประมาณ</label>
                        <select
                            value={fiscalYear}
                            onChange={e => setFiscalYear(Number(e.target.value))}
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white font-bold"
                        >
                            {fyOptions.map(fy => (
                                <option key={fy} value={fy}>ปีงบประมาณ {fy}</option>
                            ))}
                        </select>
                    </div>

                    <div className="w-52">
                        <label className="text-gray-300 block mb-1">ช่วงเดือน (กระทบยอด)</label>
                        <select
                            value={monthFilter}
                            onChange={e => setMonthFilter(Number(e.target.value))}
                            className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white font-bold"
                        >
                            {FISCAL_MONTH_OPTIONS.map(m => (
                                <option key={m.value} value={m.value}>{m.label}</option>
                            ))}
                        </select>
                    </div>

                    <label className="flex items-center gap-1.5 bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={onlyClosedReports}
                            onChange={e => setOnlyClosedReports(e.target.checked)}
                            className="accent-teal-400"
                        />
                        <Filter className="w-3.5 h-3.5 text-amber-300" />
                        <span>เฉพาะวันที่ปิดรายงานแล้ว</span>
                    </label>
                </div>

                {/* แจ้งเตือนหากมียอดคงเหลือติดลบระหว่างงวด */}
                {statement?.hasNegativeBalance && (
                    <div className="bg-red-950/60 border border-red-500/70 rounded-xl px-4 py-3 text-xs text-red-200 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                        <span>
                            <strong>ตรวจพบยอดคงเหลือติดลบระหว่างงวด</strong> — กรุณาตรวจสอบยอดยกมาเริ่มต้นหรือวันที่บันทึกรายการฝาก/ถอนของบัญชีนี้ในหน้า Data Entry
                        </span>
                    </div>
                )}

                {/* KPI CARDS */}
                {statement && (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div className="bg-[#002B49] border border-gray-700 rounded-xl p-3">
                            <div className="text-gray-400">ยอดยกมา</div>
                            <div className="text-base font-mono font-bold text-white mt-0.5">
                                {fmtAmt(statement.openingBalance, true)} ฿
                            </div>
                        </div>
                        <div className="bg-[#002B49] border border-emerald-500/50 rounded-xl p-3">
                            <div className="text-emerald-300 flex items-center gap-1">
                                <ArrowDownCircle className="w-3.5 h-3.5" /> ยอดฝากรวม (นำฝาก/รับโอน/ดอกเบี้ย)
                            </div>
                            <div className="text-base font-mono font-bold text-emerald-300 mt-0.5">
                                +{fmtAmt(statement.totalDeposit, true)} ฿
                            </div>
                        </div>
                        <div className="bg-[#002B49] border border-amber-500/50 rounded-xl p-3">
                            <div className="text-amber-300 flex items-center gap-1">
                                <ArrowUpCircle className="w-3.5 h-3.5" /> ยอดถอนรวม (ถอน/โอนจ่าย/เช็ค)
                            </div>
                            <div className="text-base font-mono font-bold text-amber-300 mt-0.5">
                                -{fmtAmt(statement.totalWithdraw, true)} ฿
                            </div>
                        </div>
                        <div className={`bg-[#002B49] border rounded-xl p-3 ${statement.closingBalance < 0 ? 'border-red-500' : 'border-[#98FB98]/70'}`}>
                            <div className={statement.closingBalance < 0 ? 'text-red-300' : 'text-[#98FB98]'}>คงเหลือในบัญชี ณ สิ้นงวด</div>
                            <div className={`text-base font-mono font-bold mt-0.5 ${statement.closingBalance < 0 ? 'text-red-400' : 'text-[#98FB98]'}`}>
                                {fmtAmt(statement.closingBalance, true)} ฿
                            </div>
                        </div>
                    </div>
                )}

                {/* สรุปความเคลื่อนไหวแยกตามประเภทเงินภายในบัญชีนี้ */}
                {statement?.fundSummary?.length > 0 && (
                    <div className="bg-[#002B49]/80 border border-gray-700 rounded-xl p-3 text-xs">
                        <div className="text-[11px] font-bold text-teal-300 mb-2">สรุปการฝาก–ถอนในงวดนี้แยกตามประเภทเงิน</div>
                        <div className="flex flex-wrap gap-2">
                            {statement.fundSummary.map((f: any) => (
                                <div key={f.fund_type} className="px-3 py-1 bg-[#0B1528] border border-teal-500/40 rounded-lg flex items-center gap-2">
                                    <span className="font-bold text-white">{f.fund_type}</span>
                                    {f.deposit > 0 && <span className="font-mono text-emerald-300">ฝาก +{fmtAmt(f.deposit, true)}</span>}
                                    {f.withdraw > 0 && <span className="font-mono text-amber-300">ถอน -{fmtAmt(f.withdraw, true)}</span>}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* ================= กระดาษทะเบียนคุมเงินฝากธนาคาร (A4 แนวนอน) ================= */}
            <div className="max-w-[1440px] mx-auto bg-white text-black rounded-xl shadow-2xl overflow-x-auto print:max-w-none print:rounded-none print:shadow-none print:overflow-visible">
                {isLoadingSetup || isLoadingStmt ? (
                    <div className="p-12 text-center text-teal-700 font-bold">กำลังประมวลผลทะเบียนคุมเงินฝากธนาคาร...</div>
                ) : !statement || !activeBankInfo ? (
                    <div className="p-12 text-center text-gray-500">ไม่พบข้อมูลบัญชีเงินฝากธนาคาร</div>
                ) : (
                    <div className="min-w-[1050px] print:min-w-0 p-5 print:p-[8mm_10mm]" style={fontStyle}>
                        {/* หัวทะเบียนคุม 3 บรรทัดตามแบบฟอร์ม */}
                        <div className="text-center border border-b-0 border-black py-1.5 space-y-0.5 leading-snug">
                            <div className="text-[16pt] font-bold">
                                ทะเบียนคุมเงินฝากธนาคาร ({activeBankInfo.displayName})
                            </div>
                            <div className="text-[14pt] font-bold">
                                {statement.school?.name}
                                {statement.school?.educational_service_area ? ` ${statement.school.educational_service_area}` : ''}
                            </div>
                            <div className="text-[13.5pt]">
                                {activeBankInfo.displayBankName}
                                {' '}สาขา {activeBankInfo.displayBranch || '.....................'}
                                {' '}เลขที่บัญชี <span className="font-bold">{activeBankInfo.displayNo}</span>
                            </div>
                        </div>

                        {/* ตาราง 9 คอลัมน์ตามแบบฟอร์มราชการ */}
                        <table className="w-full border-collapse border border-black text-[12pt] leading-tight">
                            <thead>
                                <tr className="bg-gray-100 text-center font-bold">
                                    <th rowSpan={2} className="border border-black py-1 px-1.5 w-[92px]">วัน เดือน ปี</th>
                                    <th rowSpan={2} className="border border-black py-1 px-1.5 w-[120px]">ที่เอกสาร</th>
                                    <th rowSpan={2} className="border border-black py-1 px-2">รายการ</th>
                                    <th colSpan={3} className="border border-black py-1 px-1">จำนวนเงิน</th>
                                    <th rowSpan={2} className="border border-black py-1 px-1.5 w-[135px]">
                                        ลายมือชื่อหัวหน้า<br />หน่วยงานย่อย
                                    </th>
                                    <th className="border border-black py-1 px-1.5 w-[135px]">ลายมือชื่อ</th>
                                    <th rowSpan={2} className="border border-black py-1 px-2 w-[160px]">หมายเหตุ</th>
                                </tr>
                                <tr className="bg-gray-100 text-center font-bold text-[11.5pt]">
                                    <th className="border border-black py-1 px-1.5 w-[96px]">ฝาก</th>
                                    <th className="border border-black py-1 px-1.5 w-[96px]">ถอน</th>
                                    <th className="border border-black py-1 px-1.5 w-[104px]">คงเหลือ</th>
                                    <th className="border border-black py-1 px-1.5">ผู้รับเงินหรือผู้นำฝาก</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows.map(row => {
                                    const isNeg = row.balance < -0.005
                                    return (
                                        <tr key={row.id} className={row.is_opening ? 'bg-gray-50 font-bold' : 'hover:bg-gray-50'}>
                                            <td className="border border-gray-500 px-1.5 py-1 text-center whitespace-nowrap">
                                                {toThaiShortDate(row.date)}
                                            </td>
                                            <td className="border border-gray-500 px-1.5 py-1 whitespace-nowrap">
                                                {row.doc_no}
                                            </td>
                                            <td className="border border-gray-500 px-2 py-1">
                                                {row.description}
                                            </td>
                                            <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap">
                                                {fmtAmt(row.deposit_amt)}
                                            </td>
                                            <td className="border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap">
                                                {fmtAmt(row.withdraw_amt)}
                                            </td>
                                            <td className={`border border-gray-500 px-1.5 py-1 text-right whitespace-nowrap font-bold ${isNeg ? 'text-red-600' : ''}`}>
                                                {fmtAmt(row.balance, true)}
                                            </td>
                                            <td className="border border-gray-500 px-1.5 py-1 text-center">
                                                {/* ช่องลงลายมือชื่อหัวหน้าหน่วยงานย่อย */}
                                            </td>
                                            <td className="border border-gray-500 px-1.5 py-1 text-center text-[11pt]">
                                                {showPersonName ? row.related_person : ''}
                                            </td>
                                            <td className="border border-gray-500 px-1.5 py-1 text-[11pt]">
                                                {row.note}
                                            </td>
                                        </tr>
                                    )
                                })}

                                {/* แถวสรุปรวมท้ายตาราง */}
                                <tr className="bg-gray-100 font-bold border-t-2 border-black">
                                    <td colSpan={3} className="border border-black px-2 py-1 text-right">
                                        รวมฝาก – ถอน / ยอดคงเหลือยกไป
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.totalDeposit, true)}
                                    </td>
                                    <td className="border border-black px-1.5 py-1 text-right whitespace-nowrap">
                                        {fmtAmt(statement.totalWithdraw, true)}
                                    </td>
                                    <td className={`border border-black px-1.5 py-1 text-right whitespace-nowrap ${statement.closingBalance < -0.005 ? 'text-red-600' : ''}`}>
                                        {fmtAmt(statement.closingBalance, true)}
                                    </td>
                                    <td colSpan={3} className="border border-black px-2 py-1 text-[11pt] font-normal text-gray-700">
                                        ปีงบประมาณ พ.ศ. {statement.fiscalYear}
                                        {monthFilter > 0 ? ` (${FISCAL_MONTH_OPTIONS.find(m => m.value === monthFilter)?.label})` : ''}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* ส่วนลงนามตรวจสอบท้ายเล่ม */}
                        <div className="grid grid-cols-3 gap-4 text-center text-[12pt] mt-6 break-inside-avoid">
                            <div>
                                <div>ลงชื่อ ............................................. ผู้จัดทำ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>เจ้าหน้าที่การเงินและบัญชี</div>
                            </div>
                            <div>
                                <div>ลงชื่อ ............................................. ผู้ตรวจสอบ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>หัวหน้างานการเงิน/ผู้ตรวจสอบ</div>
                            </div>
                            <div>
                                <div>ลงชื่อ ............................................. ผู้อนุมัติ</div>
                                <div className="mt-0.5">(.............................................)</div>
                                <div>ผู้อำนวยการโรงเรียน</div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <style jsx global>{`
                @media print {
                    @page { margin: 0; size: A4 landscape; }
                    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                }
            `}</style>
        </div>
    )
}