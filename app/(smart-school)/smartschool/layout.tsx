'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useState, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import {
    LayoutDashboard, Users, Briefcase, Settings, LogOut, Menu, X,
    ChevronDown, ShoppingBag, Landmark, GraduationCap, Building2
} from 'lucide-react'
import SubscriptionBanner from '@/components/smartschool/SubscriptionBanner'

interface SubMenuItem {
    name: string
    href: string
}

interface SidebarGroupItem {
    id: string
    name: string
    href: string
    icon: React.ComponentType<{ className?: string }>
    badge?: string
    children?: SubMenuItem[]
}

const SIDEBAR_GROUPS: SidebarGroupItem[] = [
    {
        id: 'settings',
        name: 'ตั้งค่าสถานศึกษา',
        href: '/smartschool/settings',
        icon: Settings
    },
    {
        id: 'hr',
        name: 'บุคลากร (HR)',
        href: '/smartschool/hr',
        icon: Users
    },
    {
        id: 'planning',
        name: 'งานแผนงานและงบประมาณ',
        href: '/smartschool/planning',
        icon: Briefcase,
        children: [
            { name: 'ภาพรวมงานแผนงาน', href: '/smartschool/planning' },
            { name: 'จำนวนนักเรียนรายชั้น', href: '/smartschool/planning/students' },
            { name: 'ประมาณการรายรับประจำปี', href: '/smartschool/planning/revenue' },
            { name: 'ติดตามแผนปฏิบัติการ', href: '/smartschool/planning/tracking' },
            { name: 'เสนอโครงการใหม่', href: '/smartschool/planning/projects/new' },
            { name: 'ขออนุญาตดำเนินโครงการ', href: '/smartschool/planning/requests/new' }
        ]
    },
    {
        id: 'procurement',
        name: 'ส่วนงานพัสดุ',
        href: '/smartschool/procurement',
        icon: ShoppingBag,
        children: [
            { name: 'จัดซื้อจัดจ้างตาม ว 119', href: '/smartschool/procurement' },
            { name: 'จัดซื้อไม่เกิน 50,000 บ. (ว 804)', href: '/smartschool/procurement/wor804' },
            { name: 'ศูนย์รวมพิมพ์เอกสาร', href: '/smartschool/print-center' }
        ]
    },
    {
        id: 'finance',
        name: 'ส่วนงานการเงินการบัญชี',
        href: '/smartschool/finance/daily-report',
        icon: Landmark,
        children: [
            { name: 'รายงานเงินคงเหลือประจำวัน', href: '/smartschool/finance/daily-report' },
            { name: 'ตั้งค่าผังประเภทเงิน', href: '/smartschool/finance/fund-types' },
            { name: 'บัญชีเงินฝากธนาคาร', href: '/smartschool/finance/accounts' },
            { name: 'ทะเบียนคุมเงินนอกฯ', href: '/smartschool/finance/ledgers' }
        ]
    },
    {
        id: 'academic',
        name: 'งานบริหารวิชาการ',
        href: '/smartschool/academic',
        icon: GraduationCap,
        children: [
            { name: 'ภาพรวมงานบริหารวิชาการ', href: '/smartschool/academic' },
            { name: 'ทะเบียนนักเรียน & ใบรายชื่อ A4', href: '/smartschool/academic/students' },
            { name: 'ทะเบียนสื่อการเรียนการสอน', href: '/smartschool/academic/media' },
            { name: 'งานวัดและประเมินผล (SmartExam)', href: '/smartexam?from=smartschool' }
        ]
    },
    {
        id: 'general',
        name: 'ส่วนงานบริหารทั่วไป',
        href: '/smartschool/general',
        icon: Building2,
        badge: 'เร็วๆ นี้'
    }
]

export default function SmartSchoolLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname()
    const router = useRouter()
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
    const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({
        planning: true,
        academic: true
    })

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    // เปิด Accordion อัตโนมัติเมื่อเข้าหน้าในกลุ่มงานนั้น
    useEffect(() => {
        if (!pathname) return
        if (pathname.startsWith('/smartschool/planning')) {
            setOpenAccordions(prev => ({ ...prev, planning: true }))
        } else if (pathname.startsWith('/smartschool/procurement') || pathname.startsWith('/smartschool/print-center')) {
            setOpenAccordions(prev => ({ ...prev, procurement: true }))
        } else if (pathname.startsWith('/smartschool/finance')) {
            setOpenAccordions(prev => ({ ...prev, finance: true }))
        } else if (pathname.startsWith('/smartschool/academic')) {
            setOpenAccordions(prev => ({ ...prev, academic: true }))
        }
    }, [pathname])

    const toggleAccordion = (id: string) => {
        setOpenAccordions(prev => ({ ...prev, [id]: !prev[id] }))
    }

    const handleLogout = async () => {
        await supabase.auth.signOut()
        router.push('/')
        router.refresh()
    }

    const isRouteMatch = (href: string) => {
        if (
            href === '/smartschool' ||
            href === '/smartschool/planning' ||
            href === '/smartschool/academic'
        ) {
            return pathname === href
        }
        return pathname === href || pathname?.startsWith(`${href}/`)
    }

    const renderNavContent = (closeMobile?: () => void) => (
        <div className="space-y-1.5">
            {/* แดชบอร์ดรวมระบบ */}
            <Link
                href="/smartschool"
                onClick={closeMobile}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl transition-all duration-200 ${
                    pathname === '/smartschool'
                        ? 'bg-gradient-to-r from-teal-500/25 to-emerald-500/15 text-[#98FB98] border border-teal-500/40 font-bold'
                        : 'text-gray-300 hover:text-white hover:bg-gray-800/80'
                }`}
            >
                <LayoutDashboard className="w-4 h-4 text-teal-400 shrink-0" />
                <span className="text-sm">แดชบอร์ดรวมระบบ</span>
            </Link>

            <div className="pt-2 pb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-teal-400/80">
                กลุ่มงานหลักสถานศึกษา
            </div>

            {SIDEBAR_GROUPS.map(item => {
                const Icon = item.icon
                const hasChildren = Array.isArray(item.children) && item.children.length > 0
                const isOpen = !!openAccordions[item.id]
                const isGroupActive =
                    isRouteMatch(item.href) ||
                    (item.children?.some(child => isRouteMatch(child.href)) ?? false)

                if (!hasChildren) {
                    return (
                        <Link
                            key={item.id}
                            href={item.href}
                            onClick={closeMobile}
                            className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl transition-all duration-200 ${
                                isGroupActive
                                    ? 'bg-gradient-to-r from-teal-500/25 to-emerald-500/15 text-[#98FB98] border border-teal-500/40 font-bold'
                                    : 'text-gray-300 hover:text-white hover:bg-gray-800/80'
                            }`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <Icon className={`w-4 h-4 shrink-0 ${isGroupActive ? 'text-[#98FB98]' : 'text-teal-400'}`} />
                                <span className="text-sm truncate">{item.name}</span>
                            </div>
                            {item.badge && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 shrink-0">
                                    {item.badge}
                                </span>
                            )}
                        </Link>
                    )
                }

                return (
                    <div key={item.id} className="space-y-1">
                        <div
                            className={`flex items-center justify-between rounded-xl transition-all duration-200 ${
                                isGroupActive
                                    ? 'bg-gradient-to-r from-teal-500/20 to-emerald-500/10 text-[#98FB98] border border-teal-500/35 font-bold'
                                    : 'text-gray-300 hover:text-white hover:bg-gray-800/80'
                            }`}
                        >
                            <Link
                                href={item.href}
                                onClick={() => {
                                    setOpenAccordions(prev => ({ ...prev, [item.id]: true }))
                                    closeMobile?.()
                                }}
                                className="flex-1 flex items-center gap-3 px-3.5 py-2.5 min-w-0"
                            >
                                <Icon className={`w-4 h-4 shrink-0 ${isGroupActive ? 'text-[#98FB98]' : 'text-teal-400'}`} />
                                <span className="text-sm truncate">{item.name}</span>
                            </Link>
                            <button
                                type="button"
                                onClick={() => toggleAccordion(item.id)}
                                aria-label={`เปิดปิดเมนูย่อย ${item.name}`}
                                className="p-2.5 text-gray-400 hover:text-[#98FB98] transition-colors"
                            >
                                <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                        isOpen ? 'rotate-180 text-[#98FB98]' : ''
                                    }`}
                                />
                            </button>
                        </div>

                        {isOpen && (
                            <div className="ml-4 pl-3 border-l border-teal-500/30 space-y-1 py-0.5">
                                {item.children!.map(child => {
                                    const childActive = isRouteMatch(child.href)
                                    return (
                                        <Link
                                            key={child.href}
                                            href={child.href}
                                            onClick={closeMobile}
                                            className={`block px-3 py-2 rounded-lg text-xs transition-all ${
                                                childActive
                                                    ? 'bg-teal-500/20 text-[#98FB98] font-bold border border-teal-500/30'
                                                    : 'text-gray-400 hover:text-white hover:bg-gray-800/60'
                                            }`}
                                        >
                                            {child.name}
                                        </Link>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                )
            })}
        </div>
    )

    return (
        <div className="flex h-screen bg-[#0B1325] text-white font-sans overflow-hidden">
            {/* Sidebar (Desktop) */}
            <aside className="hidden md:flex flex-col w-72 bg-[#111A2E] border-r border-gray-800 shrink-0">
                {/* โลโก้แนวนอนขนาดพอเหมาะ + คำบรรยายระบบ */}
                <div className="px-5 py-4 border-b border-gray-800 flex flex-col items-center">
                    <Link href="/smartschool" className="relative w-52 h-12 block">
                        <Image
                            src="/niivaa_SmartSchool.png"
                            alt="NiiVaa SmartSchool"
                            fill
                            className="object-contain drop-shadow-[0_0_10px_rgba(20,184,166,0.35)]"
                            unoptimized
                        />
                    </Link>
                    <p className="text-[11px] text-teal-300 font-medium tracking-wide mt-1">
                        ระบบบริหารสถานศึกษาอัจฉริยะ
                    </p>
                </div>

                <nav className="flex-1 p-3.5 overflow-y-auto">
                    {renderNavContent()}
                </nav>

                <div className="p-3.5 border-t border-gray-800">
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-3 px-4 py-2.5 rounded-xl w-full text-left text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                        <LogOut className="w-4 h-4" />
                        <span className="text-sm">ออกจากระบบ</span>
                    </button>
                </div>
            </aside>

            {/* Mobile Header & Menu Toggle */}
            <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-[#111A2E] border-b border-gray-800 z-50 flex items-center justify-between px-4">
                <Link href="/smartschool" className="flex items-center gap-2.5">
                    <div className="w-36 h-9 relative">
                        <Image src="/niivaa_SmartSchool.png" alt="NiiVaa SmartSchool" fill className="object-contain" unoptimized />
                    </div>
                </Link>
                <button
                    onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    className="p-2 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800"
                >
                    {isMobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
                </button>
            </div>

            {/* Mobile Dropdown Menu */}
            {isMobileMenuOpen && (
                <div className="md:hidden fixed inset-0 top-16 bg-[#111A2E] z-40 p-4 border-b border-gray-800 shadow-2xl flex flex-col justify-between overflow-y-auto">
                    <div>
                        <p className="text-[11px] text-teal-300 font-medium mb-3 px-2">
                            ระบบบริหารสถานศึกษาอัจฉริยะ
                        </p>
                        {renderNavContent(() => setIsMobileMenuOpen(false))}
                    </div>

                    <button
                        onClick={handleLogout}
                        className="mt-4 flex items-center gap-3 px-4 py-3 rounded-xl w-full text-left text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors border-t border-gray-800"
                    >
                        <LogOut className="w-5 h-5" />
                        <span className="text-sm">ออกจากระบบ</span>
                    </button>
                </div>
            )}

            {/* Right Column: Subscription Banner + Main Content */}
            <div className="flex-1 flex flex-col h-full min-w-0 md:pt-0 pt-16 overflow-hidden">
                <SubscriptionBanner />
                <main className="flex-1 relative overflow-y-auto overflow-x-hidden">
                    {children}
                </main>
            </div>
        </div>
    )
}