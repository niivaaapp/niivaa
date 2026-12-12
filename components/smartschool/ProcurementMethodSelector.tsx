'use client'

import { ShoppingBag, Zap, FileText, AlertTriangle, Wallet, UserCheck } from 'lucide-react'
import ProcurementGuideDrawer from './ProcurementGuideDrawer'

export type ProcurementMethodType = 'NORMAL' | 'WOR119' | 'WOR804'
export type PaymentMethodType = 'DIRECT' | 'BORROW' | 'ADVANCE'

interface EmployeeOption {
    emp_code: string
    full_name: string
    position_title: string
}

interface ProcurementMethodSelectorProps {
    method: ProcurementMethodType
    onChangeMethod: (val: ProcurementMethodType) => void
    paymentMethod: PaymentMethodType
    onChangePaymentMethod: (val: PaymentMethodType) => void
    buyerEmpCode: string
    onChangeBuyerEmpCode: (code: string) => void
    employees: EmployeeOption[]
    totalRequestedBudget: number
    hasServiceOrHireItem?: boolean
}

export default function ProcurementMethodSelector({
    method,
    onChangeMethod,
    paymentMethod,
    onChangePaymentMethod,
    buyerEmpCode,
    onChangeBuyerEmpCode,
    employees,
    totalRequestedBudget,
    hasServiceOrHireItem = false
}: ProcurementMethodSelectorProps) {
    const isOver50k = totalRequestedBudget > 50000
    const canUseWor804 = !isOver50k && !hasServiceOrHireItem

    const options: {
        value: ProcurementMethodType
        title: string
        tag: string
        desc: string
        icon: React.ComponentType<{ className?: string }>
    }[] = [
        {
            value: 'NORMAL',
            title: 'จัดซื้อจัดจ้างตามระเบียบปกติ',
            tag: 'ซื้อ / จ้าง / ก่อสร้าง',
            desc: 'ใช้กับงานจัดซื้อจัดจ้างทั่วไป งานจ้างเหมาบริการ หรือวงเงินเกินเกณฑ์พิเศษ',
            icon: FileText
        },
        {
            value: 'WOR119',
            title: 'จัดซื้อจัดจ้างตาม ว 119',
            tag: 'ซื้อ / จ้าง สถานศึกษา',
            desc: 'แนวปฏิบัติจัดซื้อจัดจ้างสำหรับสถานศึกษา ลดขั้นตอนเอกสารตาม ว 119',
            icon: ShoppingBag
        },
        {
            value: 'WOR804',
            title: 'จัดซื้อเร่งด่วนตาม ว 804',
            tag: 'ซื้ออย่างเดียว ≤ 50,000 บ.',
            desc: 'ซื้อพัสดุครั้งหนึ่งไม่เกิน 50,000 บ. ยกเว้น PO/e-GP/ใบตรวจรับแยก รองรับยืมเงิน ว 257',
            icon: Zap
        }
    ]

    return (
        <div className="bg-[#002B49]/75 border border-teal-500/40 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="text-sm font-bold text-[#98FB98]">
                        รูปแบบการจัดหาพัสดุของคำขอนี้ (ใช้คัดกรองเข้าสู่ระบบพัสดุอัตโนมัติ)
                    </h3>
                    <p className="text-xs text-gray-300 mt-0.5">
                        เลือกรูปแบบให้ตรงกับลักษณะรายการและวงเงิน เพื่อให้ระบบส่งต่อไปยังเมนูจัดซื้อที่ถูกต้อง
                    </p>
                </div>
                <ProcurementGuideDrawer />
            </div>

            {/* การ์ดเลือก 3 รูปแบบ */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {options.map(opt => {
                    const selected = method === opt.value
                    const disabled = opt.value === 'WOR804' && !canUseWor804
                    const IconComp = opt.icon

                    return (
                        <button
                            key={opt.value}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                                onChangeMethod(opt.value)
                                if (opt.value === 'WOR804' && paymentMethod === 'DIRECT') {
                                    onChangePaymentMethod('BORROW')
                                }
                            }}
                            className={`text-left p-4 rounded-xl border transition space-y-2 ${
                                disabled
                                    ? 'opacity-45 cursor-not-allowed bg-[#0B1528]/60 border-gray-800'
                                    : selected
                                      ? 'bg-teal-950/80 border-[#98FB98] shadow-[0_0_16px_rgba(152,251,152,0.16)]'
                                      : 'bg-[#0B1528] border-gray-700 hover:border-teal-500/60'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] px-2 py-0.5 rounded bg-[#002B49] border border-teal-500/40 text-teal-200 font-bold">
                                    {opt.tag}
                                </span>
                                <IconComp className={`w-4 h-4 ${selected ? 'text-[#98FB98]' : 'text-teal-400'}`} />
                            </div>
                            <div className={`text-sm font-bold ${selected ? 'text-[#98FB98]' : 'text-white'}`}>
                                {opt.title}
                            </div>
                            <p className="text-[11px] text-gray-300 leading-relaxed">{opt.desc}</p>
                        </button>
                    )
                })}
            </div>

            {/* แจ้งเตือนอัตโนมัติหากเกินเงื่อนไข ว 804 */}
            {!canUseWor804 && (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/40 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                        <strong>ปิดตัวเลือก ว 804 อัตโนมัติ:</strong>{' '}
                        {isOver50k
                            ? `วงเงินขออนุมัติ (${totalRequestedBudget.toLocaleString('th-TH')} บาท) เกิน 50,000 บาท`
                            : 'รายการนี้มีหมวดงานจ้างเหมาบริการ/จ้างทำของ ซึ่ง ว 804 ใช้ได้เฉพาะการจัดซื้อเท่านั้น'}
                    </div>
                </div>
            )}

            {/* ตัวเลือกเพิ่มเติมเมื่อเลือก ว 804 */}
            {method === 'WOR804' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-teal-500/25">
                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-teal-200 mb-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-[#98FB98]" />
                            ผู้รับผิดชอบดำเนินการจัดซื้อและตรวจรับ (ตาม ว 804)
                        </label>
                        <select
                            value={buyerEmpCode}
                            onChange={e => onChangeBuyerEmpCode(e.target.value)}
                            className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#98FB98]"
                        >
                            <option value="">-- เจ้าหน้าที่พัสดุ หรือ เจ้าของกิจกรรม (ระบุภายหลังได้) --</option>
                            {employees.map(emp => (
                                <option key={emp.emp_code} value={emp.emp_code}>
                                    {emp.full_name} {emp.position_title ? `(${emp.position_title})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-bold text-teal-200 mb-1.5">
                            <Wallet className="w-3.5 h-3.5 text-[#98FB98]" />
                            วิธีการชำระเงินค่าสินค้า
                        </label>
                        <select
                            value={paymentMethod}
                            onChange={e => onChangePaymentMethod(e.target.value as PaymentMethodType)}
                            className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#98FB98]"
                        >
                            <option value="BORROW">ยืมเงินทดรองราชการ (ตามหนังสือ ว 257 — ส่งใช้คืนใน 15 วัน)</option>
                            <option value="ADVANCE">ใช้เงินสดสำรองจ่ายไปก่อน (เบิกคืนหลังตรวจรับ)</option>
                        </select>
                    </div>
                </div>
            )}
        </div>
    )
}