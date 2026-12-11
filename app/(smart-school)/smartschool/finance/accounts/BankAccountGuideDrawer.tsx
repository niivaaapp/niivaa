'use client'

import { useState, useEffect } from 'react'
import {
    X, BookOpen, ShieldCheck, Landmark, KeyRound,
    Download, Eraser, AlertTriangle, ChevronDown
} from 'lucide-react'

interface BankAccountGuideDrawerProps {
    isOpen: boolean
    onClose: () => void
}

const GUIDE_SECTIONS = [
    {
        id: 'security',
        icon: ShieldCheck,
        iconColor: 'text-emerald-400',
        badge: 'สำคัญมาก',
        badgeColor: 'bg-emerald-900/70 text-emerald-300 border-emerald-500/50',
        title: '1. หลักการทำงานและความปลอดภัย (Client-Side Masking)',
        content: (
            <div className="space-y-2.5 text-gray-300 leading-relaxed">
                <p>
                    ระบบนี้ออกแบบให้ <strong className="text-white">แยกข้อมูลอ่อนไหวออกจากฐานข้อมูล Cloud 100%</strong> เพื่อความสบายใจของเจ้าหน้าที่การเงินและผู้บริหารสถานศึกษา:
                </p>
                <div className="grid grid-cols-1 gap-2">
                    <div className="bg-[#0B1528] border border-teal-500/40 rounded-lg p-3">
                        <div className="font-bold text-teal-300 mb-1">ฝั่งฐานข้อมูล Cloud (Supabase)</div>
                        <p className="text-[11px]">
                            เก็บเฉพาะ <strong>รหัสแทน</strong> (เช่น <code className="text-amber-300">BNK-01</code>), ชื่อเรียกแทน, ชื่อธนาคาร, ประเภทเงิน และยอดยกมา <strong>ไม่มีชื่อบัญชีจริงและเลขที่บัญชีจริงอยู่บน Cloud</strong>
                        </p>
                    </div>
                    <div className="bg-[#0B1528] border border-amber-500/40 rounded-lg p-3">
                        <div className="font-bold text-amber-300 mb-1">ฝั่งเครื่องคอมพิวเตอร์ผู้ใช้ (Local Browser)</div>
                        <p className="text-[11px]">
                            เก็บเฉพาะ <strong>ชื่อบัญชีจริง</strong> และ <strong>เลขที่บัญชีจริง</strong> ไว้ในหน่วยความจำของเบราว์เซอร์เครื่องนี้เท่านั้น ข้อมูลจะไม่ถูกส่งผ่านอินเทอร์เน็ต
                        </p>
                    </div>
                </div>
                <p className="text-[11px] text-emerald-300">
                    * เมื่อเปิดหน้ารายงานเงินคงเหลือประจำวัน เบราว์เซอร์จะนำรหัสแทนจาก Cloud มาสวมทับด้วยเลขบัญชีจริงบนเครื่องคุณเฉพาะตอนแสดงผลและสั่งพิมพ์ PDF
                </p>
            </div>
        )
    },
    {
        id: 'add-account',
        icon: Landmark,
        iconColor: 'text-teal-400',
        badge: 'ขั้นที่ 1',
        badgeColor: 'bg-teal-900/70 text-teal-300 border-teal-500/50',
        title: '2. วิธีเพิ่มบัญชีเงินฝากใหม่ (ฝั่ง Cloud)',
        content: (
            <div className="space-y-2 text-gray-300 leading-relaxed">
                <ul className="list-disc pl-4 space-y-1.5">
                    <li>
                        <strong className="text-amber-300">รหัสแทน (Account Code):</strong> ระบบจะรันให้อัตโนมัติ เช่น <code className="text-amber-200">BNK-01</code>, <code className="text-amber-200">BNK-02</code> ใช้เป็นตัวเชื่อมระหว่าง Cloud กับเลขบัญชีจริงบนเครื่อง
                    </li>
                    <li>
                        <strong className="text-white">ชื่อเรียกแทน:</strong> ตั้งชื่อให้เข้าใจง่ายเวลาเลือกใช้งานในหน้าบันทึกรายการ เช่น <em>&quot;บช.เงินอุดหนุน (เล่ม 1)&quot;</em> <strong className="text-red-300">(ห้ามใส่เลขที่บัญชีจริงในช่องนี้)</strong>
                    </li>
                    <li>
                        <strong className="text-white">ประเภทเงิน:</strong> เลือกประเภทเงินหลักที่ผูกกับบัญชีนี้ เพื่อให้หน้า Data Entry Form เลือกบัญชีให้อัตโนมัติเมื่อทำรายการรับโอน/ฝาก/ถอน
                    </li>
                    <li>
                        <strong className="text-white">ยอดยกมาต้นปี (฿):</strong> ระบุยอดเงินคงเหลือยกมาจากปีงบประมาณก่อนหน้า เพื่อใช้เป็นฐานคำนวณในรายงานเงินคงเหลือประจำวัน
                    </li>
                </ul>
            </div>
        )
    },
    {
        id: 'local-key',
        icon: KeyRound,
        iconColor: 'text-amber-400',
        badge: 'ขั้นที่ 2',
        badgeColor: 'bg-amber-900/70 text-amber-300 border-amber-500/50',
        title: '3. การกรอกชื่อบัญชีจริง & เลขที่บัญชีจริง (ฝั่งเครื่องนี้)',
        content: (
            <div className="space-y-2 text-gray-300 leading-relaxed">
                <ul className="list-disc pl-4 space-y-1.5">
                    <li>
                        พิมพ์ลงใน 2 ช่องสีเหลืองอำพันฝั่งขวาของตารางได้เลย <strong className="text-white">ระบบบันทึกให้อัตโนมัติทันทีที่พิมพ์</strong> โดยไม่ต้องกดปุ่มบันทึกซ้ำ
                    </li>
                    <li>
                        ข้อมูลถูกเก็บไว้ใน <code className="text-teal-300">localStorage</code> ของเบราว์เซอร์เครื่องนี้ภายใต้คีย์ <code className="text-amber-200">niivaa_bank_local_map_v1</code>
                    </li>
                    <li>
                        สามารถกดปุ่ม <strong className="text-teal-300">ซ่อน/แสดงเลขบัญชีจริง</strong> ที่มุมขวาบนของตารางเพื่อป้องกันผู้อื่นมองเห็นหน้าจอขณะทำงาน
                    </li>
                </ul>
            </div>
        )
    },
    {
        id: 'backup-restore',
        icon: Download,
        iconColor: 'text-blue-400',
        badge: 'แนะนำ',
        badgeColor: 'bg-blue-900/70 text-blue-300 border-blue-500/50',
        title: '4. การสำรองและนำเข้าไฟล์กุญแจ (.json)',
        content: (
            <div className="space-y-2.5 text-gray-300 leading-relaxed">
                <p>
                    เนื่องจากเลขบัญชีจริงไม่ได้เก็บบน Cloud <strong className="text-white">ควรสำรองไฟล์กุญแจเก็บไว้ทุกครั้งหลังตั้งค่าเสร็จ</strong> เพื่อป้องกันข้อมูลหายกรณีล้างเครื่องหรือย้ายคอมพิวเตอร์:
                </p>
                <ul className="list-disc pl-4 space-y-1.5">
                    <li>
                        <strong className="text-emerald-300">สำรองไฟล์กุญแจ (.json):</strong> ดาวน์โหลดไฟล์ชื่อ <code className="text-amber-200">bank-key-ชื่อโรงเรียน.json</code> ลงโฟลเดอร์ <strong>Downloads</strong> ให้นำไปเก็บในแฟลชไดรฟ์หรือโฟลเดอร์ส่วนตัว
                    </li>
                    <li>
                        <strong className="text-blue-300">นำเข้าไฟล์กุญแจ (.json):</strong> ใช้เมื่อเปิดใช้งานบนคอมพิวเตอร์เครื่องใหม่, เปลี่ยนเบราว์เซอร์ (เช่น จาก Chrome ไป Edge) หรือหลังจากล้างข้อมูลเครื่อง
                    </li>
                </ul>
                <div className="bg-[#0B1528] border border-gray-700 rounded-lg p-2.5 font-mono text-[10px] text-amber-200 overflow-x-auto">
                    {`{\n  "BNK-01": {\n    "real_account_name": "เงินอุดหนุนโรงเรียน...",\n    "real_account_no": "310-0-12345-6"\n  }\n}`}
                </div>
            </div>
        )
    },
    {
        id: 'clear-key',
        icon: Eraser,
        iconColor: 'text-red-400',
        badge: 'เครื่องส่วนกลาง',
        badgeColor: 'bg-red-900/70 text-red-300 border-red-500/50',
        title: '5. ปุ่ม "ล้างกุญแจจากเครื่องนี้" ใช้เมื่อไร?',
        content: (
            <div className="space-y-2 text-gray-300 leading-relaxed">
                <p>
                    ใช้เมื่อคุณทำงานบน <strong className="text-white">คอมพิวเตอร์ส่วนกลาง หรือเครื่องที่ใช้ร่วมกับผู้อื่น</strong> หลังพิมพ์รายงาน PDF เสร็จแล้วให้กดปุ่มนี้:
                </p>
                <ul className="list-disc pl-4 space-y-1">
                    <li><strong className="text-red-300">สิ่งที่จะถูกลบ:</strong> ชื่อบัญชีจริงและเลขที่บัญชีจริงในเบราว์เซอร์เครื่องนี้ทั้งหมด</li>
                    <li><strong className="text-emerald-300">สิ่งที่ยังอยู่ครบ 100%:</strong> รหัสแทน (BNK-01), ยอดยกมา, และรายการรับ-จ่ายทั้งหมดบน Cloud จะไม่ได้รับผลกระทบใดๆ</li>
                </ul>
            </div>
        )
    },
    {
        id: 'faq',
        icon: AlertTriangle,
        iconColor: 'text-amber-300',
        badge: 'ข้อควรระวัง',
        badgeColor: 'bg-slate-800 text-slate-300 border-slate-600',
        title: '6. ข้อควรระวังและคำถามที่พบบ่อย',
        content: (
            <div className="space-y-2.5 text-gray-300 leading-relaxed">
                <div>
                    <div className="font-bold text-white">Q: ถ้าเผลอล้างประวัติเบราว์เซอร์ (Clear Site Data) เลขบัญชีจะหายไหม?</div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                        A: หายเฉพาะชื่อ/เลขบัญชีจริงในเครื่องครับ เพียงกดปุ่ม <strong>นำเข้าไฟล์กุญแจ (.json)</strong> ที่สำรองไว้ ข้อมูลทั้งหมดจะกลับมาทันทีภายใน 1 วินาที
                    </p>
                </div>
                <div>
                    <div className="font-bold text-white">Q: เปิดใน Chrome แล้วเห็นเลขบัญชี แต่เปิดใน Edge ไม่เห็น?</div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                        A: เบราว์เซอร์แต่ละตัวแยกพื้นที่เก็บข้อมูลอิสระจากกัน ให้นำเข้าไฟล์กุญแจ `.json` ในเบราว์เซอร์ที่ต้องการใช้งานเพิ่มเติมครับ
                    </p>
                </div>
                <div>
                    <div className="font-bold text-white">Q: ห้ามแก้ไขรหัสแทน (BNK-01) หลังมีรายการทางการเงินแล้ว</div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                        A: หากลบบัญชีที่มีรายการรับ-จ่ายผูกอยู่แล้ว รายการเดิมจะขาดการเชื่อมโยงกับบัญชีธนาคาร ควรเพิ่มบัญชีใหม่เป็นรหัสถัดไปแทน
                    </p>
                </div>
            </div>
        )
    }
]

export default function BankAccountGuideDrawer({ isOpen, onClose }: BankAccountGuideDrawerProps) {
    const [openIds, setOpenIds] = useState<string[]>(['security'])

    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
        }
        if (isOpen) window.addEventListener('keydown', handleEsc)
        return () => window.removeEventListener('keydown', handleEsc)
    }, [isOpen, onClose])

    const toggleSection = (id: string) => {
        setOpenIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]))
    }

    const expandAll = () => setOpenIds(GUIDE_SECTIONS.map(s => s.id))
    const collapseAll = () => setOpenIds([])

    return (
        <>
            {/* Backdrop */}
            <div
                onClick={onClose}
                className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
                    isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                }`}
            />

            {/* Slide-Over Drawer */}
            <aside
                className={`fixed top-0 right-0 z-50 h-full w-full max-w-lg bg-[#0B1528] border-l border-teal-500/50 shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${
                    isOpen ? 'translate-x-0' : 'translate-x-full'
                }`}
            >
                {/* Header */}
                <div className="px-5 py-4 bg-[#002B49] border-b border-teal-500/40 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-teal-500/20 border border-teal-400/40 text-[#98FB98]">
                            <BookOpen className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-[#98FB98]">คู่มือการใช้งานการตั้งค่าบัญชีเงินฝาก</h2>
                            <p className="text-[11px] text-gray-300">ระบบรหัสแทน (Cloud) &amp; กุญแจเลขบัญชีประจำเครื่อง</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition"
                        title="ปิดคู่มือ (Esc)"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Quick Controls */}
                <div className="px-5 py-2.5 bg-[#0B1528] border-b border-gray-800 flex items-center justify-between text-[11px]">
                    <span className="text-gray-400">คลิกหัวข้อเพื่อเปิด-ปิดรายละเอียด ({GUIDE_SECTIONS.length} หัวข้อ)</span>
                    <div className="flex gap-2">
                        <button type="button" onClick={expandAll} className="text-teal-300 hover:underline font-medium">
                            เปิดทั้งหมด
                        </button>
                        <span className="text-gray-600">|</span>
                        <button type="button" onClick={collapseAll} className="text-gray-400 hover:text-white hover:underline">
                            พับทั้งหมด
                        </button>
                    </div>
                </div>

                {/* Accordion List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                    {GUIDE_SECTIONS.map(section => {
                        const Icon = section.icon
                        const isExpanded = openIds.includes(section.id)
                        return (
                            <div
                                key={section.id}
                                className={`rounded-xl border transition-colors ${
                                    isExpanded
                                        ? 'bg-[#002B49]/90 border-teal-400/60 shadow-lg'
                                        : 'bg-[#002B49]/40 border-gray-700/80 hover:border-teal-500/40'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => toggleSection(section.id)}
                                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <Icon className={`w-4 h-4 shrink-0 ${section.iconColor}`} />
                                        <span className="text-xs font-bold text-white truncate">{section.title}</span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${section.badgeColor}`}>
                                            {section.badge}
                                        </span>
                                        <ChevronDown
                                            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
                                                isExpanded ? 'rotate-180 text-teal-300' : ''
                                            }`}
                                        />
                                    </div>
                                </button>

                                {isExpanded && (
                                    <div className="px-4 pb-4 pt-1 text-xs border-t border-white/10">
                                        {section.content}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>

                {/* Footer */}
                <div className="px-5 py-3 bg-[#002B49] border-t border-gray-700 flex items-center justify-between text-[11px] text-gray-400">
                    <span>กดปุ่ม <kbd className="px-1.5 py-0.5 bg-[#0B1528] border border-gray-600 rounded text-gray-200">Esc</kbd> เพื่อปิดหน้าต่าง</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold rounded-lg transition"
                    >
                        เข้าใจแล้ว
                    </button>
                </div>
            </aside>
        </>
    )
}