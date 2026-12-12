'use client'

import { useState, useEffect } from 'react'
import {
    BookOpen, X, ChevronDown, CheckCircle2, AlertTriangle,
    Scale, FileCheck2, Landmark, ListOrdered, ArrowRight
} from 'lucide-react'

interface ProcurementGuideDrawerProps {
    triggerLabel?: string
    defaultOpenSection?: string
}

interface AccordionItem {
    id: string
    badge: string
    title: string
    icon: React.ComponentType<{ className?: string }>
    content: React.ReactNode
}

export default function ProcurementGuideDrawer({
    triggerLabel = 'คู่มือขั้นตอนการทำงาน & เลือกวิธีจัดซื้อ',
    defaultOpenSection = 'workflow'
}: ProcurementGuideDrawerProps) {
    const [isOpen, setIsOpen] = useState(false)
    const [openIds, setOpenIds] = useState<string[]>([defaultOpenSection])

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    const toggleSection = (id: string) => {
        setOpenIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]))
    }

    const sections: AccordionItem[] = [
        {
            id: 'workflow',
            badge: 'คู่มือปฏิบัติหน้านี้',
            title: '1. ขั้นตอนการทำงานในหน้านี้ (ตั้งแต่กรอกจนถึงพิมพ์เอกสาร)',
            icon: ListOrdered,
            content: (
                <div className="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div className="space-y-2.5">
                        <div className="p-3 rounded-lg bg-[#0B1528] border border-teal-500/30">
                            <div className="font-bold text-[#98FB98]">ขั้นที่ 1 : เลือกรูปแบบการขออนุมัติ (ส่วนที่ 1)</div>
                            <p className="mt-1 text-gray-300">
                                เลือกว่าคำขอนี้เป็น <strong>แบบ 1 ขอใช้เงินในแผน</strong> (งบปกติของกิจกรรม),{' '}
                                <strong>แบบ 2 ขอเพิ่มวงเงิน</strong> (ตัดโอนงบจากกิจกรรมอื่นมาสมทบ) หรือ{' '}
                                <strong>แบบ 3 โครงการใหม่</strong> (ตั้งนอกแผนประจำปี)
                            </p>
                        </div>

                        <div className="p-3 rounded-lg bg-[#0B1528] border border-teal-500/30">
                            <div className="font-bold text-[#98FB98]">ขั้นที่ 2 : เลือกกิจกรรมอ้างอิงและวันที่ขออนุมัติ (ส่วนที่ 2)</div>
                            <p className="mt-1 text-gray-300">
                                เลือกกิจกรรมจากรายการแผนปฏิบัติการ ระบบจะดึงชื่อโครงการ ผู้รับผิดชอบ แหล่งเงิน และงบคงเหลือมาแสดงให้อัตโนมัติ
                            </p>
                        </div>

                        <div className="p-3 rounded-lg bg-[#0B1528] border border-teal-500/30">
                            <div className="font-bold text-[#98FB98]">ขั้นที่ 3 : กรอกกำหนดการ สถานที่ และกลุ่มเป้าหมาย (ส่วนที่ 3)</div>
                            <p className="mt-1 text-gray-300">
                                ระบุวันที่จัดกิจกรรม สถานที่ และจำนวนผู้เข้าร่วม (ผู้บริหาร ครู นักเรียน และบุคคลภายนอก) เพื่อนำไปแสดงในบันทึกข้อความขออนุญาต
                            </p>
                        </div>

                        <div className="p-3 rounded-lg bg-[#0B1528] border border-teal-500/30 space-y-1.5">
                            <div className="font-bold text-[#98FB98]">ขั้นที่ 4 : กรอกรายการค่าใช้จ่ายแยกตามประเภท (ส่วนที่ 4 และ ส่วนที่ 5)</div>
                            <ul className="list-disc pl-5 space-y-1 text-gray-300">
                                <li>
                                    <strong className="text-teal-300">ส่วนที่ 4 (ตารางสีเขียว — รายการพัสดุ):</strong>{' '}
                                    กรอกรายการวัสดุ/ครุภัณฑ์ที่ต้องจัดซื้อ (เลือกจากคลังพัสดุ พิมพ์เอง หรือกดปุ่มสุ่มอัตโนมัติ)
                                </li>
                                <li>
                                    <strong className="text-amber-300">ส่วนที่ 5 (ตารางสีเหลือง — ค่าใช้จ่ายอื่นๆ):</strong>{' '}
                                    เลือกจากแม่แบบ เช่น ค่าเบี้ยเลี้ยง ที่พัก พาหนะ อาหาร วิทยากร <em>(ตามระเบียบการเงิน)</em> หรือ{' '}
                                    <strong>ค่าจ้างเหมาบริการ</strong> <em>(ตามระเบียบพัสดุ)</em>
                                </li>
                            </ul>
                        </div>

                        <div className="p-3 rounded-lg bg-[#0B1528] border border-teal-500/30 space-y-1.5">
                            <div className="font-bold text-[#98FB98]">ขั้นที่ 5 : ตรวจสอบแท็กจำแนกพัสดุ & การเงิน (ส่วนที่ 6)</div>
                            <ul className="list-disc pl-5 space-y-1 text-gray-300">
                                <li>
                                    <strong className="text-white">ข้อ ก. รูปแบบจัดหาพัสดุ:</strong> ระบบจะคัดกรองให้อัตโนมัติตามวงเงินและประเภทรายการ (เช่น หากซื้อไม่เกิน 10,000 บ. ใช้ <strong>ว 119</strong> ได้, หากซื้ออย่างเดียวไม่เกิน 50,000 บ. ใช้ <strong>ว 804</strong> ได้, หากไม่มีรายการพัสดุจะติดแท็ก <strong>ไม่เข้ากระบวนการพัสดุ</strong>)
                                </li>
                                <li>
                                    <strong className="text-white">ข้อ ข. แท็กเบิกจ่ายการเงิน:</strong> ตรวจสอบแท็กเดินทางไปราชการ / ฝึกอบรม / ค่าตอบแทน / ยืมเงินทดรองราชการ ที่ระบบติ๊กให้อัตโนมัติ
                                </li>
                            </ul>
                        </div>

                        <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-400/50 space-y-1.5">
                            <div className="font-bold text-[#98FB98]">ขั้นที่ 6 : กดบันทึกและส่งอนุมัติ & การทำงานขั้นตอนถัดไป</div>
                            <p className="text-gray-200">
                                เมื่อกดปุ่ม <strong>&quot;สร้างบันทึกและส่งอนุมัติ&quot;</strong> ระบบจะเปิดหน้าพรีวิวบันทึกข้อความขออนุญาต พร้อมแยกงานส่งต่ออัตโนมัติ:
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1 text-teal-200 font-bold">
                                <span className="px-2 py-0.5 rounded bg-[#0B1528] border border-teal-500/40">บันทึกขออนุญาต</span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#98FB98]" />
                                <span className="px-2 py-0.5 rounded bg-[#0B1528] border border-teal-500/40">
                                    หน้าจัดซื้อ ว 119 / ว 804 / การเงิน
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#98FB98]" />
                                <span className="px-2 py-0.5 rounded bg-[#0B1528] border border-teal-500/40">
                                    ศูนย์รวมพิมพ์ (Print Center)
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )
        },
        {
            id: 'compare',
            badge: 'เปรียบเทียบ 3 รูปแบบ',
            title: '2. เกณฑ์เลือกวิธีจัดซื้อจัดจ้าง: ปกติ vs ว 119 (≤ 10,000) vs ว 804 (≤ 50,000)',
            icon: Scale,
            content: (
                <div className="space-y-3 text-xs text-gray-200 leading-relaxed">
                    <div className="overflow-x-auto rounded-lg border border-teal-500/30">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-[#0B1528] text-[#98FB98] border-b border-teal-500/30">
                                    <th className="p-2.5">ประเด็น</th>
                                    <th className="p-2.5">พัสดุปกติ</th>
                                    <th className="p-2.5">ว 119 (≤ 10,000 บ.)</th>
                                    <th className="p-2.5">ว 804 (≤ 50,000 บ.)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-800 bg-[#002B49]/50">
                                <tr>
                                    <td className="p-2.5 font-bold text-teal-200">ประเภทงาน</td>
                                    <td className="p-2.5">ซื้อ / จ้าง / ก่อสร้าง</td>
                                    <td className="p-2.5">ซื้อ / จ้าง (บริหารงาน/ฝึกอบรม/ประชุม)</td>
                                    <td className="p-2.5 text-[#98FB98] font-bold">จัดซื้อเท่านั้น (ห้ามงานจ้าง)</td>
                                </tr>
                                <tr>
                                    <td className="p-2.5 font-bold text-teal-200">วงเงินครั้งหนึ่ง</td>
                                    <td className="p-2.5">ไม่เกิน 500,000 บ. (เฉพาะเจาะจง)</td>
                                    <td className="p-2.5 text-amber-300 font-bold">ไม่เกิน 10,000 บาท</td>
                                    <td className="p-2.5 text-[#98FB98] font-bold">ไม่เกิน 50,000 บาท</td>
                                </tr>
                                <tr>
                                    <td className="p-2.5 font-bold text-teal-200">จังหวะดำเนินการ</td>
                                    <td className="p-2.5">ขอความเห็นชอบก่อนซื้อ/จ้าง</td>
                                    <td className="p-2.5">ซื้อ/จ้างไปก่อน แล้วรายงานขอความเห็นชอบภายใน 5 วันทำการถัดไป</td>
                                    <td className="p-2.5">รายงานขอซื้อก่อน → ยืมเงิน/ซื้อ → สรุปผลภายใน 5 วันทำการ</td>
                                </tr>
                                <tr>
                                    <td className="p-2.5 font-bold text-teal-200">การตรวจรับ</td>
                                    <td className="p-2.5">คณะกรรมการ / ผู้ตรวจรับ</td>
                                    <td className="p-2.5">รายงานขอความเห็นชอบที่อนุมัติแล้วเป็นหลักฐานตรวจรับโดยอนุโลม</td>
                                    <td className="p-2.5">ผู้รับผิดชอบจัดซื้อลงชื่อตรวจรับบนใบเสร็จ (ไม่ต้องทำ PO / e-GP)</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            )
        },
        {
            id: 'non-procurement',
            badge: 'มิใช่ระเบียบพัสดุ',
            title: '3. ค่าใช้จ่ายที่มิใช่ตามระเบียบพัสดุ (เบิกจ่ายตามระเบียบการเงิน)',
            icon: Landmark,
            content: (
                <div className="space-y-2.5 text-xs text-gray-200 leading-relaxed">
                    <p className="text-teal-200">
                        รายการต่อไปนี้ <strong>ไม่ต้องจัดทำรายงานขอซื้อ/ขอจ้างพัสดุ</strong> แต่ให้ส่งเรื่องไปยัง <strong>ฝ่ายการเงิน</strong> เพื่อทำสัญญายืมเงินหรือเบิกจ่ายตามระเบียบที่เกี่ยวข้อง:
                    </p>
                    <ul className="list-disc pl-5 space-y-1.5">
                        <li>
                            <strong className="text-[#98FB98]">ค่าใช้จ่ายเดินทางไปราชการ:</strong> ค่าเบี้ยเลี้ยง, ค่าเช่าที่พัก (จ่ายจริง/เหมาจ่าย), เงินชดเชยพาหนะส่วนตัว, ค่าโดยสารรถประจำทาง/รถรับจ้าง
                        </li>
                        <li>
                            <strong className="text-[#98FB98]">ค่าใช้จ่ายในการฝึกอบรม / จัดประชุม:</strong> ค่าอาหาร, ค่าอาหารว่างและเครื่องดื่ม, ค่าตอบแทนวิทยากร (เบิกจ่ายตามหลักเกณฑ์กระทรวงการคลัง/ว 395)
                        </li>
                        <li>
                            <strong className="text-[#98FB98]">ค่าตอบแทน / ค่าสมนาคุณ:</strong> ค่าสมนาคุณกรรมการตัดสินหรือกรรมการดำเนินการ (ใช้ใบสำคัญรับเงินเป็นหลักฐาน)
                        </li>
                        <li>
                            <strong className="text-amber-300">กรณีโครงการแบบผสม:</strong> หากในกิจกรรมเดียวกันมีทั้ง <em>ซื้อวัสดุ</em> และ <em>ค่าเบี้ยเลี้ยง/ค่าวิทยากร</em> ให้เลือกแท็กพัสดุสำหรับส่วนวัสดุ และติดแท็กการเงินสำหรับส่วนค่าใช้จ่ายอื่นควบคู่กัน
                        </li>
                    </ul>
                </div>
            )
        },
        {
            id: 'wor804-rules',
            badge: 'กค (กวจ) 0405.2/ว 804',
            title: '4. เงื่อนไขสำคัญและข้อห้ามของ ว 804 (ซื้อไม่เกิน 50,000 บาท)',
            icon: AlertTriangle,
            content: (
                <div className="space-y-2.5 text-xs text-gray-200 leading-relaxed">
                    <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-500/40 space-y-1.5">
                        <div className="font-bold text-[#98FB98] flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 shrink-0" /> กรณีที่ใช้ ว 804 ได้
                        </div>
                        <ul className="list-disc pl-5 space-y-1 text-gray-200">
                            <li>เป็น <strong>การจัดซื้อพัสดุ/วัสดุ/ครุภัณฑ์เท่านั้น</strong> วงเงินครั้งหนึ่ง <strong>ไม่เกิน 50,000 บาท</strong></li>
                            <li>ซื้อจากผู้ประกอบการที่มีอาชีพขายโดยตรง ซึ่งประกาศราคาไว้ให้สาธารณะทราบทั่วไป</li>
                            <li>ออกหลักฐานตามประมวลรัษฎากรได้: <strong>ใบรับ/ใบเสร็จรับเงิน</strong> (ไม่จด VAT) หรือ <strong>ใบกำกับภาษีแบบเต็มรูป</strong> (จด VAT)</li>
                        </ul>
                    </div>

                    <div className="p-3 rounded-lg bg-amber-950/50 border border-amber-500/40 space-y-1.5">
                        <div className="font-bold text-amber-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" /> ห้ามใช้ ว 804 กับรายการต่อไปนี้
                        </div>
                        <ul className="list-disc pl-5 space-y-1 text-amber-100">
                            <li>ค่าจ้างเหมาบริการ, งานจ้างทำของ, งานจ้างก่อสร้าง หรือจัดซื้อเกิน 50,000 บาท</li>
                        </ul>
                    </div>
                </div>
            )
        },
        {
            id: 'wor804-steps',
            badge: '4 ขั้นตอนปฏิบัติ + ว 257',
            title: '5. ขั้นตอนจัดซื้อ ว 804 และหลักเกณฑ์การยืมเงิน ว 257',
            icon: FileCheck2,
            content: (
                <ol className="list-decimal pl-5 space-y-2 text-xs text-gray-200 leading-relaxed">
                    <li>
                        <strong className="text-[#98FB98]">รายงานขอซื้อ ว 804:</strong> ระบุคุณลักษณะเฉพาะ วงเงินงบประมาณ (ถือเป็นราคากลาง) และผู้รับผิดชอบจัดซื้อ เสนอผู้อำนวยการอนุมัติ
                    </li>
                    <li>
                        <strong className="text-[#98FB98]">ยืมเงิน (ว 257) หรือสำรองเงินสด:</strong> แนบรายงานขอซื้อที่ได้รับอนุมัติประกอบสัญญายืมเงิน (ส่งใช้คืนภายใน <strong className="text-amber-300">15 วันนับแต่วันได้รับเงิน</strong>)
                    </li>
                    <li>
                        <strong className="text-[#98FB98]">ซื้อและตรวจรับบนใบเสร็จ:</strong> ผู้รับผิดชอบเขียนข้อความ <span className="text-amber-200 font-bold">&quot;ได้รับมอบพัสดุไว้ครบถ้วนถูกต้องแล้ว&quot;</span> พร้อมลงลายมือชื่อกำกับทุกฉบับ
                    </li>
                    <li>
                        <strong className="text-[#98FB98]">รายงานสรุปผลภายใน 5 วันทำการ:</strong> เสนอผู้อำนวยการผ่านหัวหน้าเจ้าหน้าที่พัสดุ แล้วส่งหลักฐานล้างเงินยืม/เบิกจ่ายต่อฝ่ายการเงิน
                    </li>
                </ol>
            )
        }
    ]

    return (
        <>
            <button
                type="button"
                onClick={() => setIsOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#002B49] hover:bg-[#008080] border border-teal-400/60 text-xs font-bold text-[#98FB98] hover:text-white transition shadow"
            >
                <BookOpen className="w-4 h-4" />
                <span>{triggerLabel}</span>
            </button>

            {isOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
                    onClick={() => setIsOpen(false)}
                >
                    <div
                        className="w-full max-w-xl bg-[#0B1528] border-l border-teal-400/60 h-full flex flex-col shadow-2xl text-white"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="p-5 bg-[#002B49] border-b border-teal-500/40 flex items-start justify-between gap-3">
                            <div>
                                <div className="text-[11px] font-mono text-cyan-300 uppercase tracking-wider">
                                    SmartSchool Workflow & Procurement Guide
                                </div>
                                <h2 className="text-lg font-bold text-[#98FB98] mt-0.5">
                                    คู่มือขั้นตอนการทำงาน & เลือกวิธีจัดซื้อ/เบิกจ่าย
                                </h2>
                                <p className="text-xs text-gray-300 mt-0.5">
                                    คลิกแต่ละหัวข้อเพื่อดูวิธีกรอกเอกสาร เกณฑ์ ว 119 / ว 804 และระเบียบการเงิน
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                className="p-2 rounded-lg bg-[#0B1528] hover:bg-teal-900 border border-gray-600 text-gray-300 hover:text-white"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-3">
                            {sections.map(sec => {
                                const isExpanded = openIds.includes(sec.id)
                                const IconComp = sec.icon
                                return (
                                    <div
                                        key={sec.id}
                                        className={`rounded-xl border transition overflow-hidden ${
                                            isExpanded
                                                ? 'bg-[#002B49]/80 border-[#98FB98]/60'
                                                : 'bg-[#002B49]/45 border-teal-500/30 hover:border-teal-400/60'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => toggleSection(sec.id)}
                                            className="w-full p-4 text-left flex items-center justify-between gap-3"
                                        >
                                            <div className="flex items-start gap-3 min-w-0">
                                                <div className="p-2 rounded-lg bg-[#0B1528] border border-teal-500/30 text-[#98FB98] shrink-0 mt-0.5">
                                                    <IconComp className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-950 border border-teal-500/40 text-teal-200 font-bold">
                                                        {sec.badge}
                                                    </span>
                                                    <div className="text-sm font-bold text-white mt-1 leading-snug">
                                                        {sec.title}
                                                    </div>
                                                </div>
                                            </div>
                                            <ChevronDown
                                                className={`w-4 h-4 text-teal-300 shrink-0 transition-transform duration-200 ${
                                                    isExpanded ? 'rotate-180 text-[#98FB98]' : ''
                                                }`}
                                            />
                                        </button>

                                        {isExpanded && (
                                            <div className="px-4 pb-4 pt-1 border-t border-teal-500/20">
                                                {sec.content}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}