'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Printer, ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { LOCAL_BANK_MAP_KEY, LocalBankSecret } from '../../../accounts/page'
import { getBankReconciliationPrintData } from '../../actions'

const LOCAL_BANK_BRANCH_KEY = 'niivaa_bank_branch_map_v1'
const THAI_MONTHS = [
    'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
    'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
]

const toThaiFullDate = (dateStr?: string | null) => {
    if (!dateStr) return '..................................'
    const m = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})/)
    const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(dateStr)
    if (isNaN(d.getTime())) return '..................................'
    return `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
}

const fmtAmt = (val?: number | null) =>
    Number(val || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function BankReconciliationPreviewPage() {
    const params = useParams()
    const id = params.id as string

    const [isLoading, setIsLoading] = useState(true)
    const [data, setData] = useState<any>(null)
    const [localBankMap, setLocalBankMap] = useState<Record<string, LocalBankSecret>>({})
    const [branchMap, setBranchMap] = useState<Record<string, string>>({})
    const [showRealBankInfo, setShowRealBankInfo] = useState(true)
    const [useThaiNumFont, setUseThaiNumFont] = useState(false)

    useEffect(() => {
        try {
            const rawBank = localStorage.getItem(LOCAL_BANK_MAP_KEY)
            if (rawBank) setLocalBankMap(JSON.parse(rawBank))
            const rawBranch = localStorage.getItem(LOCAL_BANK_BRANCH_KEY)
            if (rawBranch) setBranchMap(JSON.parse(rawBranch))
        } catch {
            // ignore
        }

        const load = async () => {
            if (!id) return
            const res = await getBankReconciliationPrintData(id)
            if (res.success && res.data) setData(res.data)
            setIsLoading(false)
        }
        load()
    }, [id])

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดงบเทียบยอดเงินฝากธนาคาร...
            </div>
        )
    }

    if (!data?.record) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white flex items-center justify-center">
                ไม่พบข้อมูลงบเทียบยอดเงินฝากธนาคาร
            </div>
        )
    }

    const { record, school, bank } = data
    const secret = bank?.account_code ? localBankMap[bank.account_code] : null
    const branchName = secret?.branch_name || (bank?.account_code ? branchMap[bank.account_code] : '') || ''

    const rawBankName = String(bank?.bank_name || 'กรุงไทย').trim()
    const bankDisplayName = rawBankName.startsWith('ธนาคาร') ? rawBankName : `ธนาคาร${rawBankName}`

    const savingsAccNo = showRealBankInfo && secret?.real_account_no
        ? secret.real_account_no
        : `[${bank?.account_code || '........'}]`
    const currentAccNo = showRealBankInfo && secret?.real_current_account_no
        ? secret.real_current_account_no
        : (bank?.account_type === 'CURRENT' ? savingsAccNo : '................................')

    const accountType: string = bank?.account_type || 'SAVINGS'
    const showCurrentRow = accountType === 'SAVINGS_WITH_CURRENT' || accountType === 'CURRENT' || Number(record.current_statement_balance) > 0
    const showSavingsRow = accountType === 'SAVINGS_WITH_CURRENT' || accountType === 'SAVINGS' || Number(record.savings_passbook_balance) > 0

    const outChecks: any[] = record.outstanding_checks || []
    const unrecorded: any[] = record.unrecorded_deposits || []
    const inTransit: any[] = record.deposits_in_transit || []

    const sumOutChecks = outChecks.reduce((s, r) => s + Number(r.amount || 0), 0)
    const sumUnrecorded = unrecorded.reduce((s, r) => s + Number(r.amount || 0), 0)
    const sumInTransit = inTransit.reduce((s, r) => s + Number(r.amount || 0), 0)

    const bankTotalBefore = Number(record.current_statement_balance || 0) + Number(record.savings_passbook_balance || 0)
    const afterDeduct = Number((bankTotalBefore - sumOutChecks - sumUnrecorded).toFixed(2))
    const adjustedBalance = Number(record.adjusted_bank_balance || 0)
    const ledgerBalance = Number(record.ledger_balance || 0)

    const pageStyle = {
        fontFamily: useThaiNumFont
            ? "'TH Sarabun IT๙', 'TH SarabunIT๙', 'THSarabunIT9', 'TH SarabunPSK', serif"
            : "'TH SarabunPSK', 'TH Sarabun New', serif",
        padding: '15mm 18mm',
        fontSize: '15pt',
        lineHeight: 1.35
    }

    return (
        <div className="min-h-screen bg-[#0B1528] py-6 px-4 print:bg-white print:p-0">
            {/* TOOLBAR */}
            <div className="max-w-[210mm] mx-auto mb-5 bg-[#002B49] border border-teal-500/60 rounded-xl p-4 text-white shadow-xl print:hidden flex flex-wrap justify-between items-center gap-2">
                <div>
                    <Link href="/smartschool/finance/bank-reconciliation" className="text-[11px] text-teal-300 hover:underline flex items-center gap-1">
                        <ArrowLeft className="w-3 h-3" /> กลับหน้าจัดทำงบเทียบยอดเงินฝากธนาคาร
                    </Link>
                    <h1 className="font-bold text-sm text-[#98FB98]">
                        งบเทียบยอดเงินฝากธนาคาร — ณ วันที่ {toThaiFullDate(record.as_of_date)}
                    </h1>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                    <button
                        type="button"
                        onClick={() => setShowRealBankInfo(p => !p)}
                        className={`px-3 py-1.5 rounded-lg font-bold border flex items-center gap-1 ${
                            showRealBankInfo ? 'bg-teal-700 border-teal-300' : 'bg-[#0B1528] border-amber-500/60 text-amber-300'
                        }`}
                    >
                        {showRealBankInfo ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {showRealBankInfo ? 'สวมเลขบัญชีจริง' : 'แสดงรหัสแทน'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setUseThaiNumFont(p => !p)}
                        className={`px-3 py-1.5 rounded-lg font-bold border ${
                            useThaiNumFont ? 'bg-amber-600 border-amber-300' : 'bg-[#0B1528] border-teal-500/50 text-teal-300'
                        }`}
                    >
                        {useThaiNumFont ? 'เลขไทย' : 'เลขอารบิก'}
                    </button>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold flex items-center gap-1 shadow"
                    >
                        <Printer className="w-4 h-4" /> พิมพ์ A4
                    </button>
                </div>
            </div>

            {/* ================= หน้ากระดาษ A4 แนวตั้ง ================= */}
            <div className="bg-white text-black w-[210mm] min-h-[297mm] shadow-2xl mx-auto print:shadow-none" style={pageStyle}>
                {/* หัวรายงานตรงกลาง */}
                <div className="text-center space-y-0.5 mb-5">
                    <div className="font-bold text-[18pt]">งบเทียบยอดเงินฝากธนาคาร</div>
                    <div>
                        <span className="font-bold">{school?.name}</span>
                        {school?.educational_service_area ? ` ${school.educational_service_area}` : ''}
                    </div>
                    <div>
                        {bankDisplayName}{branchName ? ` สาขา ${branchName}` : ''}
                    </div>

                    {accountType === 'SAVINGS_WITH_CURRENT' ? (
                        <>
                            <div>ประเภทกระแสรายวัน เลขที่บัญชี <span className="font-bold">{currentAccNo}</span></div>
                            <div>คู่ขนานกับบัญชีออมทรัพย์ เลขที่ <span className="font-bold">{savingsAccNo}</span></div>
                        </>
                    ) : accountType === 'CURRENT' ? (
                        <div>ประเภทกระแสรายวัน เลขที่บัญชี <span className="font-bold">{currentAccNo}</span></div>
                    ) : (
                        <div>ประเภทออมทรัพย์ เลขที่บัญชี <span className="font-bold">{savingsAccNo}</span></div>
                    )}

                    <div>ณ วันที่ <span className="font-bold">{toThaiFullDate(record.as_of_date)}</span></div>
                </div>

                {/* ตารางรายการเทียบยอด */}
                <table className="w-full border-collapse text-[14.5pt]">
                    <colgroup>
                        <col style={{ width: '58%' }} />
                        <col style={{ width: '18%' }} />
                        <col style={{ width: '18%' }} />
                        <col style={{ width: '6%' }} />
                    </colgroup>

                    <tbody>
                        {/* ยอดตามเอกสารธนาคาร */}
                        {showCurrentRow && (
                            <tr>
                                <td className="py-1 pr-2 align-top">
                                    <div>ยอดคงเหลือตามใบแจ้งยอดจากธนาคาร (Bank Statement)</div>
                                    <div className="pl-2">– บัญชีกระแสรายวัน</div>
                                </td>
                                <td className="py-1 px-2 text-right align-bottom"></td>
                                <td className="py-1 px-2 text-right align-bottom whitespace-nowrap">
                                    {fmtAmt(record.current_statement_balance)}
                                </td>
                                <td className="py-1 pl-1 align-bottom">บาท</td>
                            </tr>
                        )}

                        {showSavingsRow && (
                            <tr>
                                <td className="py-1 pr-2">
                                    ยอดคงเหลือตามสมุดคู่ฝากธนาคาร – บัญชีออมทรัพย์
                                </td>
                                <td className="py-1 px-2 text-right"></td>
                                <td className="py-1 px-2 text-right whitespace-nowrap">
                                    {fmtAmt(record.savings_passbook_balance)}
                                </td>
                                <td className="py-1 pl-1">บาท</td>
                            </tr>
                        )}

                        {/* เว้นบรรทัด */}
                        <tr><td colSpan={4} className="h-3"></td></tr>

                        {/* หัก 1. เช็คสั่งจ่ายที่ผู้รับยังไม่นำไปขึ้นเงิน */}
                        <tr>
                            <td className="py-0.5 pr-2">
                                <span className="font-bold">หัก</span>&nbsp;&nbsp;1. รายการเช็คสั่งจ่ายที่ผู้รับยังไม่นำไปขึ้นเงินที่ธนาคาร
                            </td>
                            <td></td>
                            <td className="py-0.5 px-2 text-right whitespace-nowrap">
                                {outChecks.length === 0 ? '0.00' : ''}
                            </td>
                            <td className="py-0.5 pl-1">บาท</td>
                        </tr>

                        {outChecks.map((chk, idx) => {
                            const isLast = idx === outChecks.length - 1
                            return (
                                <tr key={`oc-${idx}`}>
                                    <td className="py-0.5 pl-7 pr-2">
                                        1.{idx + 1} เช็คเลขที่ {chk.check_no || '................'}
                                        {chk.description ? ` (${chk.description})` : ''}
                                    </td>
                                    <td className={`py-0.5 px-2 text-right whitespace-nowrap ${isLast ? 'border-b border-black' : ''}`}>
                                        {fmtAmt(chk.amount)}
                                    </td>
                                    <td className="py-0.5 px-2 text-right whitespace-nowrap">
                                        {isLast ? fmtAmt(sumOutChecks) : ''}
                                    </td>
                                    <td className="py-0.5 pl-1">บาท</td>
                                </tr>
                            )
                        })}

                        {/* หัก 2. เงินโอนเข้าแต่โรงเรียนยังไม่ได้บันทึกรับ */}
                        <tr>
                            <td className="py-0.5 pl-6 pr-2 pt-2">
                                2. เงินที่ สพฐ./สพท. โอนเข้าบัญชีธนาคารแต่โรงเรียนยังไม่ได้บันทึกรับเงิน
                            </td>
                            <td></td>
                            <td className="py-0.5 px-2 text-right pt-2 whitespace-nowrap">
                                {unrecorded.length === 0 ? '0.00' : ''}
                            </td>
                            <td className="py-0.5 pl-1 pt-2">บาท</td>
                        </tr>

                        {unrecorded.map((item, idx) => {
                            const isLast = idx === unrecorded.length - 1
                            return (
                                <tr key={`ur-${idx}`}>
                                    <td className="py-0.5 pl-7 pr-2">
                                        2.{idx + 1} {item.description || '................................'}
                                    </td>
                                    <td className={`py-0.5 px-2 text-right whitespace-nowrap ${isLast ? 'border-b border-black' : ''}`}>
                                        {fmtAmt(item.amount)}
                                    </td>
                                    <td className="py-0.5 px-2 text-right whitespace-nowrap">
                                        {isLast ? fmtAmt(sumUnrecorded) : ''}
                                    </td>
                                    <td className="py-0.5 pl-1">บาท</td>
                                </tr>
                            )
                        })}

                        {/* ยอดคงเหลือหลังหักรายการ */}
                        <tr>
                            <td className="py-1"></td>
                            <td className="py-1"></td>
                            <td className="py-1 px-2 text-right border-t border-black whitespace-nowrap">
                                {fmtAmt(afterDeduct)}
                            </td>
                            <td className="py-1 pl-1">บาท</td>
                        </tr>

                        {/* บวก รายการเช็คที่ได้รับยังไม่นำไปขึ้นเงิน */}
                        <tr>
                            <td className="py-0.5 pr-2 pt-2">
                                <span className="font-bold">บวก</span> รายการเช็คที่ได้รับยังไม่นำไปขึ้นเงิน
                            </td>
                            <td></td>
                            <td className="py-0.5 px-2 text-right pt-2 whitespace-nowrap">
                                {inTransit.length === 0 ? '0.00' : ''}
                            </td>
                            <td className="py-0.5 pl-1 pt-2">บาท</td>
                        </tr>

                        {inTransit.map((chk, idx) => {
                            const isLast = idx === inTransit.length - 1
                            return (
                                <tr key={`it-${idx}`}>
                                    <td className="py-0.5 pl-7 pr-2">
                                        เช็คเลขที่ {chk.check_no || '................'}
                                        {chk.description ? ` (${chk.description})` : ''}
                                    </td>
                                    <td className={`py-0.5 px-2 text-right whitespace-nowrap ${isLast ? 'border-b border-black' : ''}`}>
                                        {fmtAmt(chk.amount)}
                                    </td>
                                    <td className="py-0.5 px-2 text-right whitespace-nowrap">
                                        {isLast ? fmtAmt(sumInTransit) : ''}
                                    </td>
                                    <td className="py-0.5 pl-1">บาท</td>
                                </tr>
                            )
                        })}

                        {/* เว้นบรรทัด */}
                        <tr><td colSpan={4} className="h-3"></td></tr>

                        {/* ยอดคงเหลือตามบัญชีเงินฝากธนาคารหลังปรับปรุงแล้ว (ขีดเส้นใต้คู่) */}
                        <tr className="font-bold">
                            <td className="py-1 pr-2">ยอดคงเหลือตามบัญชีเงินฝากธนาคารหลังปรับปรุงแล้ว</td>
                            <td></td>
                            <td className="py-1 px-2 text-right border-t border-black border-b-4 border-double whitespace-nowrap">
                                {fmtAmt(adjustedBalance)}
                            </td>
                            <td className="py-1 pl-1">บาท</td>
                        </tr>

                        {/* ยอดคงเหลือในทะเบียนเงินฝากธนาคาร */}
                        <tr className="font-bold">
                            <td className="py-2 pr-2">ยอดคงเหลือในทะเบียนเงินฝากธนาคาร</td>
                            <td></td>
                            <td className="py-2 px-2 text-right whitespace-nowrap">
                                {fmtAmt(ledgerBalance)}
                            </td>
                            <td className="py-2 pl-1">บาท</td>
                        </tr>
                    </tbody>
                </table>

                {/* ส่วนลงนามท้ายงบ */}
                <div className="mt-10 grid grid-cols-2 gap-8 text-[14.5pt] break-inside-avoid">
                    <div className="space-y-1.5 text-center">
                        <div>(ลงชื่อ).............................................. ผู้จัดทำ</div>
                        <div>({record.preparer_name?.trim() || '..............................................'})</div>
                        <div>ตำแหน่ง {record.preparer_position?.trim() || '..............................................'}</div>
                    </div>
                    <div className="space-y-1.5 text-center">
                        <div>(ลงชื่อ).............................................. ผู้อนุมัติ</div>
                        <div>({record.director_name?.trim() || '..............................................'})</div>
                        <div>ผู้อำนวยการ{school?.name || 'โรงเรียน'}</div>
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