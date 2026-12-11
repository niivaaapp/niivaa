'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { Search, ArrowUpRight, CornerDownLeft, X, Compass } from 'lucide-react'
import {
    NAV_GROUPS,
    searchNavPages,
    type PermissionKey,
    type NavPageItem
} from './nav-registry'

interface QuickNavSearchProps {
    permissions: PermissionKey[]
    placeholder?: string
    /** โหมดแถบค้นหาบนหน้าหลัก (inline) หรือปุ่มเปิด Modal อย่างเดียว (compact สำหรับวางใน Header/Layout) */
    variant?: 'inline' | 'compact'
}

export default function QuickNavSearch({
    permissions,
    placeholder = 'ค้นหาหน้างานหรือแบบฟอร์มโดยตรง เช่น 8708, ว 119, สมุดเงินสด, งบเทียบยอด, ครุภัณฑ์...',
    variant = 'inline'
}: QuickNavSearchProps) {
    const router = useRouter()
    const [isOpen, setIsOpen] = useState(false)
    const [query, setQuery] = useState('')
    const [activeIdx, setActiveIdx] = useState(0)
    const modalInputRef = useRef<HTMLInputElement | null>(null)

    const groupTitleMap = useMemo(() => {
        const m = new Map<string, string>()
        NAV_GROUPS.forEach(g => m.set(g.id, g.title))
        return m
    }, [])

    const results = useMemo(
        () => searchNavPages(query, permissions, 14),
        [query, permissions]
    )

    useEffect(() => {
        setActiveIdx(0)
    }, [query, isOpen])

    // คีย์ลัด Ctrl + K / Cmd + K เปิดหน้าต่างค้นหาได้จากทุกจุด
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault()
                setIsOpen(prev => !prev)
            } else if (e.key === 'Escape') {
                setIsOpen(false)
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [])

    useEffect(() => {
        if (isOpen) {
            setTimeout(() => modalInputRef.current?.focus(), 40)
        }
    }, [isOpen])

    const handleSelectPage = (page: NavPageItem) => {
        setIsOpen(false)
        setQuery('')
        router.push(page.href)
    }

    const handleModalKeyDown = (e: React.KeyboardEvent) => {
        if (results.length === 0) return
        if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActiveIdx(prev => (prev + 1) % results.length)
        } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActiveIdx(prev => (prev - 1 + results.length) % results.length)
        } else if (e.key === 'Enter') {
            e.preventDefault()
            const target = results[activeIdx] || results[0]
            if (target) handleSelectPage(target)
        }
    }

    return (
        <>
            {variant === 'inline' ? (
                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    className="w-full flex items-center justify-between gap-3 bg-[#002B49]/80 hover:bg-[#002B49] border border-teal-500/50 hover:border-[#98FB98]/70 rounded-xl px-4 py-3 text-left transition-all shadow-[0_0_20px_rgba(0,128,128,0.18)] group"
                >
                    <div className="flex items-center gap-3 min-w-0">
                        <Search className="w-4 h-4 text-teal-300 group-hover:text-[#98FB98] shrink-0" />
                        <span className="text-sm text-gray-300 truncate">{placeholder}</span>
                    </div>
                    <kbd className="hidden sm:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono font-bold text-[#98FB98] bg-[#0B1528] border border-teal-500/40 rounded-md shrink-0">
                        Ctrl + K
                    </kbd>
                </button>
            ) : (
                <button
                    type="button"
                    onClick={() => setIsOpen(true)}
                    className="inline-flex items-center gap-2 bg-[#002B49] hover:bg-teal-900/70 border border-teal-500/50 rounded-lg px-3 py-1.5 text-xs text-teal-200 font-bold transition"
                >
                    <Search className="w-3.5 h-3.5 text-[#98FB98]" />
                    <span>ค้นหาหน้างาน</span>
                    <kbd className="hidden md:inline px-1.5 py-0.5 text-[10px] font-mono bg-[#0B1528] border border-teal-500/40 rounded text-[#98FB98]">
                        Ctrl+K
                    </kbd>
                </button>
            )}

            {/* Command Search Modal */}
            {isOpen && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-[10vh] px-4"
                    onClick={() => setIsOpen(false)}
                >
                    <div
                        className="w-full max-w-2xl bg-[#0B1528] border border-teal-400/70 rounded-2xl shadow-[0_0_40px_rgba(0,206,209,0.2)] overflow-hidden text-white"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* ช่องพิมพ์ค้นหา */}
                        <div className="flex items-center gap-3 px-4 py-3.5 bg-[#002B49] border-b border-teal-500/40">
                            <Search className="w-5 h-5 text-[#98FB98] shrink-0" />
                            <input
                                ref={modalInputRef}
                                type="text"
                                value={query}
                                onChange={e => setQuery(e.target.value)}
                                onKeyDown={handleModalKeyDown}
                                placeholder="พิมพ์ชื่อหน้างาน, รหัสแบบฟอร์ม (8708, บก.111, ว 119, ภ.ง.ด.3, PO)..."
                                className="flex-1 bg-transparent text-sm md:text-base text-white placeholder-gray-400 focus:outline-none"
                            />
                            {query && (
                                <button
                                    type="button"
                                    onClick={() => setQuery('')}
                                    className="text-gray-400 hover:text-white p-1"
                                    title="ล้างคำค้น"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                className="px-2 py-1 text-[11px] bg-[#0B1528] border border-gray-600 rounded text-gray-300 hover:text-white"
                            >
                                ESC
                            </button>
                        </div>

                        {/* คำค้นแนะนำด่วน */}
                        {!query && (
                            <div className="px-4 py-2 bg-[#091224] border-b border-gray-800 flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span className="text-gray-400 mr-1">ลองค้นหา:</span>
                                {['ขออนุญาต', 'ว 119', '8708', 'สมุดเงินสด', 'งบเทียบยอด', 'ภาษี', 'ครุภัณฑ์', 'ศูนย์การพิมพ์'].map(kw => (
                                    <button
                                        key={kw}
                                        type="button"
                                        onClick={() => setQuery(kw)}
                                        className="px-2 py-0.5 rounded bg-[#002B49] hover:bg-teal-800 border border-teal-500/30 text-teal-200 transition"
                                    >
                                        {kw}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* รายการผลลัพธ์ (กรองตามสิทธิ์ผู้ใช้แล้ว) */}
                        <div className="max-h-[58vh] overflow-y-auto divide-y divide-gray-800/80">
                            {results.length === 0 ? (
                                <div className="py-12 px-6 text-center text-sm text-gray-400 space-y-1">
                                    <Compass className="w-7 h-7 mx-auto text-teal-500/60 mb-2" />
                                    <div>ไม่พบหน้างานที่ตรงกับ &quot;{query}&quot; ในสิทธิ์ที่คุณเข้าถึงได้</div>
                                    <div className="text-xs text-gray-500">ลองใช้คำสั้นลง หรือติดต่อผู้ดูแลระบบโรงเรียนหากต้องการสิทธิ์เพิ่ม</div>
                                </div>
                            ) : (
                                results.map((page, idx) => {
                                    const isActive = idx === activeIdx
                                    return (
                                        <button
                                            key={page.id}
                                            type="button"
                                            onMouseEnter={() => setActiveIdx(idx)}
                                            onClick={() => handleSelectPage(page)}
                                            className={`w-full text-left px-4 py-3 flex items-start justify-between gap-3 transition ${
                                                isActive ? 'bg-[#002B49] border-l-2 border-[#98FB98]' : 'hover:bg-[#002B49]/50'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="text-[10px] px-2 py-0.5 rounded bg-teal-900/70 border border-teal-500/40 text-teal-200 font-bold">
                                                        {groupTitleMap.get(page.groupId)?.replace(/^ระบบบริหาร/, '') || page.subGroup}
                                                    </span>
                                                    <span className="text-[10px] text-gray-400">{page.subGroup}</span>
                                                </div>
                                                <div className={`text-sm font-bold ${isActive ? 'text-[#98FB98]' : 'text-white'}`}>
                                                    {page.title}
                                                </div>
                                                <div className="text-xs text-gray-400 line-clamp-1">
                                                    {page.requiresItemSelection && page.selectionHint
                                                        ? `ขั้นตอน: ${page.selectionHint}`
                                                        : page.description}
                                                </div>
                                            </div>
                                            <div className="shrink-0 mt-1 text-teal-400">
                                                {isActive ? <CornerDownLeft className="w-4 h-4 text-[#98FB98]" /> : <ArrowUpRight className="w-4 h-4 opacity-60" />}
                                            </div>
                                        </button>
                                    )
                                })
                            )}
                        </div>

                        {/* Footer Hint */}
                        <div className="px-4 py-2 bg-[#07101f] border-t border-gray-800 flex items-center justify-between text-[11px] text-gray-400">
                            <span>↑↓ เลื่อนรายการ • Enter เปิดหน้างานทันที</span>
                            <span>แสดงเฉพาะหน้างานตามสิทธิ์ ({results.length} รายการ)</span>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}