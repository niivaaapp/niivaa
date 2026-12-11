'use client'

import { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
    ArrowLeft, FileText, ShoppingBag, Plane, DollarSign, Users, Printer,
    Settings, Briefcase, BookOpen, Radio, ChevronRight, X, Sparkles,
    ShieldCheck, Lock, Eye, ArrowUpRight, Layers
} from 'lucide-react'
import {
    ROLE_PRESETS,
    getAccessibleGroupsWithPages,
    getQuickActions,
    type NavGroupMeta,
    type NavPageItem,
    type PermissionKey,
    type RolePresetCode
} from './nav-registry'
import type { SmartSchoolUserContext } from './access-actions'
import QuickNavSearch from './QuickNavSearch'

const ICON_MAP: Record<NavGroupMeta['iconName'], React.ComponentType<{ className?: string; size?: number }>> = {
    FileText,
    ShoppingBag,
    Plane,
    DollarSign,
    Users,
    Printer,
    Settings,
    Briefcase,
    BookOpen,
    Radio
}

// คุมโทนสีตามอัตลักษณ์ NiiVaa (น้ำเงินเข้ม / เขียวอมฟ้า / ไซอัน / เขียวมิ้นต์ / เหลืองอำพัน)
const ACCENT_STYLES: Record<
    NavGroupMeta['accentColor'],
    { icon: string; border: string; glow: string; bg: string; badge: string }
> = {
    emerald: {
        icon: 'text-[#98FB98]',
        border: 'border-emerald-500/40 hover:border-[#98FB98]/80',
        glow: 'shadow-[0_0_18px_rgba(16,185,129,0.14)]',
        bg: 'bg-[#002B49]/75',
        badge: 'bg-emerald-950/80 text-[#98FB98] border-emerald-500/40'
    },
    teal: {
        icon: 'text-teal-300',
        border: 'border-teal-500/45 hover:border-teal-300/80',
        glow: 'shadow-[0_0_18px_rgba(0,128,128,0.18)]',
        bg: 'bg-[#002B49]/75',
        badge: 'bg-teal-950/80 text-teal-200 border-teal-500/40'
    },
    cyan: {
        icon: 'text-cyan-300',
        border: 'border-cyan-500/40 hover:border-cyan-300/80',
        glow: 'shadow-[0_0_18px_rgba(34,211,238,0.15)]',
        bg: 'bg-[#002B49]/75',
        badge: 'bg-cyan-950/80 text-cyan-200 border-cyan-500/40'
    },
    sky: {
        icon: 'text-sky-300',
        border: 'border-sky-500/40 hover:border-sky-300/80',
        glow: 'shadow-[0_0_18px_rgba(56,189,248,0.15)]',
        bg: 'bg-[#002B49]/75',
        badge: 'bg-sky-950/80 text-sky-200 border-sky-500/40'
    },
    amber: {
        icon: 'text-amber-300',
        border: 'border-amber-500/40 hover:border-amber-300/80',
        glow: 'shadow-[0_0_18px_rgba(245,158,11,0.14)]',
        bg: 'bg-[#002B49]/75',
        badge: 'bg-amber-950/80 text-amber-200 border-amber-500/40'
    },
    blue: {
        icon: 'text-blue-300',
        border: 'border-blue-500/40 hover:border-cyan-300/80',
        glow: 'shadow-[0_0_18px_rgba(59,130,246,0.16)]',
        bg: 'bg-[#002B49]/75',
        badge: 'bg-blue-950/80 text-blue-200 border-blue-500/40'
    }
}

interface SmartSchoolHubClientProps {
    userContext: SmartSchoolUserContext
}

export default function SmartSchoolHubClient({ userContext }: SmartSchoolHubClientProps) {
    const router = useRouter()

    // โหมดจำลองมุมมองตามบทบาท (เปิดให้เฉพาะผู้ดูแลระบบโรงเรียนทดสอบตรวจสิทธิ์)
    const [simulatedRole, setSimulatedRole] = useState<'REAL' | RolePresetCode>('REAL')
    const [showComingSoon, setShowComingSoon] = useState(false)
    const [activeGroupId, setActiveGroupId] = useState<string | null>(null)
    const [drawerFilter, setDrawerFilter] = useState('')

    const effectivePermissions: PermissionKey[] = useMemo(() => {
        if (userContext.isAdminOrOwner && simulatedRole !== 'REAL') {
            return ROLE_PRESETS[simulatedRole].permissions
        }
        return userContext.permissions
    }, [userContext.isAdminOrOwner, userContext.permissions, simulatedRole])

    const accessibleGroups = useMemo(
        () => getAccessibleGroupsWithPages(effectivePermissions, { includeComingSoon: showComingSoon }),
        [effectivePermissions, showComingSoon]
    )

    const quickActions = useMemo(
        () => getQuickActions(effectivePermissions, 6),
        [effectivePermissions]
    )

    const activeGroup = useMemo(
        () => accessibleGroups.find(g => g.id === activeGroupId) || null,
        [accessibleGroups, activeGroupId]
    )

    // ปิด Drawer ด้วยปุ่ม Escape
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setActiveGroupId(null)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    const handleCardClick = (group: (typeof accessibleGroups)[number]) => {
        if (group.comingSoon) return
        if (group.pages.length === 1) {
            router.push(group.pages[0].href)
            return
        }
        setDrawerFilter('')
        setActiveGroupId(group.id)
    }

    const filteredDrawerSubGroups = useMemo(() => {
        if (!activeGroup) return []
        const q = drawerFilter.trim().toLowerCase()
        if (!q) return activeGroup.subGroups
        return activeGroup.subGroups
            .map(sg => ({
                name: sg.name,
                items: sg.items.filter(p =>
                    `${p.title} ${p.description} ${p.keywords.join(' ')}`.toLowerCase().includes(q)
                )
            }))
            .filter(sg => sg.items.length > 0)
    }, [activeGroup, drawerFilter])

    const schoolName = userContext.school?.name || 'ระบบบริหารสถานศึกษา SmartSchool'
    const academicBadge = userContext.school?.current_academic_year
        ? `ปีการศึกษา ${userContext.school.current_academic_year}${userContext.school.current_term ? ` / ภาคเรียนที่ ${userContext.school.current_term}` : ''}`
        : ''

    // กรณีบัญชีถูกระงับการใช้งาน
    if (userContext.isSuspended) {
        return (
            <div className="min-h-screen bg-[#0B1528] text-white flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-[#002B49] border border-red-500/60 rounded-2xl p-6 text-center space-y-4 shadow-xl">
                    <Lock className="w-10 h-10 text-red-400 mx-auto" />
                    <h1 className="text-xl font-bold text-white">บัญชีของคุณถูกระงับการใช้งาน</h1>
                    <p className="text-sm text-gray-300">
                        กรุณาติดต่อผู้ดูแลระบบของ {schoolName} เพื่อตรวจสอบและเปิดใช้งานบัญชีอีกครั้ง
                    </p>
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B1528] hover:bg-gray-800 border border-gray-600 rounded-lg text-sm font-bold"
                    >
                        <ArrowLeft className="w-4 h-4" /> กลับหน้าหลัก
                    </Link>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-gradient-to-b from-[#07101f] via-[#0B1528] to-[#07101f] text-white p-4 md:p-8 font-sans">
            <div className="max-w-7xl mx-auto space-y-6">
                {/* ================= HEADER ZONE ================= */}
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-teal-500/20 pb-5">
                    <div className="flex items-center gap-4">
                        <Link
                            href="/"
                            className="p-3 bg-[#002B49]/80 hover:bg-[#002B49] rounded-xl border border-teal-500/40 text-teal-300 hover:text-[#98FB98] transition-all shadow-lg group"
                            title="กลับหน้าหลัก NiiVaa"
                        >
                            <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
                        </Link>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-bold text-cyan-300 tracking-widest uppercase">
                                    NiiVaa SmartSchool Hub
                                </span>
                                {academicBadge && (
                                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-teal-950/90 border border-teal-500/40 text-[#98FB98] font-bold">
                                        {academicBadge}
                                    </span>
                                )}
                            </div>
                            <h1 className="text-xl md:text-3xl font-black text-white mt-0.5">
                                {schoolName}
                            </h1>
                            {userContext.school?.educational_service_area && (
                                <p className="text-xs text-teal-200/80 mt-0.5">
                                    {userContext.school.educational_service_area}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* ข้อมูลผู้ใช้และสิทธิ์ปัจจุบัน */}
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="bg-[#002B49]/90 border border-teal-500/40 rounded-xl px-3.5 py-2 text-xs flex items-center gap-2.5">
                            <ShieldCheck className="w-4 h-4 text-[#98FB98] shrink-0" />
                            <div>
                                <div className="font-bold text-white leading-tight">{userContext.displayName}</div>
                                <div className="text-[11px] text-teal-300">
                                    {simulatedRole !== 'REAL'
                                        ? `กำลังจำลองมุมมอง: ${ROLE_PRESETS[simulatedRole].label}`
                                        : userContext.roleLabel}
                                </div>
                            </div>
                        </div>

                        {userContext.isAdminOrOwner && (
                            <div className="bg-[#0B1528] border border-amber-500/50 rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 text-xs">
                                <Eye className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                <select
                                    value={simulatedRole}
                                    onChange={e => {
                                        setSimulatedRole(e.target.value as any)
                                        setActiveGroupId(null)
                                    }}
                                    className="bg-transparent text-amber-200 font-bold focus:outline-none cursor-pointer"
                                    title="สลับจำลองมุมมองเพื่อตรวจสอบสิทธิ์แต่ละบทบาท"
                                >
                                    <option value="REAL" className="bg-[#0B1528] text-white">มุมมองจริง (Admin)</option>
                                    <option value="DIRECTOR" className="bg-[#0B1528] text-white">จำลอง: ผู้อำนวยการ</option>
                                    <option value="TEACHER" className="bg-[#0B1528] text-white">จำลอง: ครูทั่วไป</option>
                                    <option value="PLAN_OFFICER" className="bg-[#0B1528] text-white">จำลอง: เจ้าหน้าที่แผนงาน</option>
                                    <option value="PROCUREMENT_OFFICER" className="bg-[#0B1528] text-white">จำลอง: เจ้าหน้าที่พัสดุ</option>
                                    <option value="FINANCE_OFFICER" className="bg-[#0B1528] text-white">จำลอง: เจ้าหน้าที่การเงิน</option>
                                    <option value="HR_OFFICER" className="bg-[#0B1528] text-white">จำลอง: เจ้าหน้าที่ HR</option>
                                </select>
                            </div>
                        )}
                    </div>
                </div>

                {/* ================= DIRECT SEARCH + QUICK ACTIONS ================= */}
                <div className="space-y-3">
                    <QuickNavSearch permissions={effectivePermissions} variant="inline" />

                    {quickActions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-teal-300 font-bold flex items-center gap-1 mr-1">
                                <Sparkles className="w-3.5 h-3.5 text-[#98FB98]" /> ทางลัดด่วน:
                            </span>
                            {quickActions.map(action => (
                                <Link
                                    key={action.id}
                                    href={action.href}
                                    className="px-3 py-1.5 rounded-lg bg-[#002B49] hover:bg-[#008080] border border-teal-500/40 hover:border-[#98FB98] text-white font-bold transition flex items-center gap-1"
                                >
                                    <span>{action.shortTitle || action.title}</span>
                                    <ArrowUpRight className="w-3.5 h-3.5 text-[#98FB98]" />
                                </Link>
                            ))}
                        </div>
                    )}
                </div>

                {/* ================= MODULE CARDS GRID ================= */}
                <div className="flex items-center justify-between pt-1">
                    <h2 className="text-sm font-bold text-teal-200 flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#98FB98]" />
                        กลุ่มงานตามสิทธิ์การเข้าถึง ({accessibleGroups.filter(g => !g.comingSoon).length} ระบบหลัก)
                    </h2>
                    <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer hover:text-gray-200">
                        <input
                            type="checkbox"
                            checked={showComingSoon}
                            onChange={e => setShowComingSoon(e.target.checked)}
                            className="accent-teal-400"
                        />
                        <span>แสดงระบบที่อยู่ในแผนพัฒนา</span>
                    </label>
                </div>

                {accessibleGroups.length === 0 ? (
                    <div className="bg-[#002B49]/70 border border-amber-500/50 rounded-2xl p-10 text-center space-y-2">
                        <Lock className="w-8 h-8 text-amber-300 mx-auto" />
                        <div className="font-bold text-white">ยังไม่มีระบบที่ได้รับสิทธิ์เข้าถึง</div>
                        <p className="text-xs text-gray-300">
                            {userContext.isAuthenticated
                                ? 'กรุณาแจ้งผู้ดูแลระบบโรงเรียนเพื่อกำหนดสิทธิ์การใช้งานในหน้าจัดการผู้ใช้งาน'
                                : 'กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียนก่อนใช้งาน'}
                        </p>
                        {!userContext.isAuthenticated && (
                            <Link
                                href="/login"
                                className="inline-block mt-2 px-5 py-2 bg-[#008080] hover:bg-teal-600 rounded-lg text-xs font-bold text-white"
                            >
                                เข้าสู่ระบบ
                            </Link>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {accessibleGroups.map(group => {
                            const IconComp = ICON_MAP[group.iconName] || FileText
                            const style = ACCENT_STYLES[group.accentColor] || ACCENT_STYLES.teal
                            const isSinglePage = !group.comingSoon && group.pages.length === 1

                            return (
                                <button
                                    key={group.id}
                                    type="button"
                                    disabled={Boolean(group.comingSoon)}
                                    onClick={() => handleCardClick(group)}
                                    className={`text-left flex flex-col h-full rounded-2xl border p-6 transition-all duration-200 relative overflow-hidden group ${style.bg} ${style.border} ${style.glow} ${
                                        group.comingSoon
                                            ? 'opacity-55 cursor-not-allowed'
                                            : 'hover:-translate-y-0.5 hover:bg-[#002B49]'
                                    }`}
                                >
                                    <div className="flex items-start justify-between mb-4 w-full">
                                        <div className="p-3 bg-[#0B1528]/90 rounded-xl border border-teal-500/30">
                                            <IconComp className={style.icon} size={26} />
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            {group.comingSoon ? (
                                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-800 border border-gray-600 text-gray-300 font-bold">
                                                    เร็ว ๆ นี้
                                                </span>
                                            ) : (
                                                <span className={`text-[11px] px-2.5 py-0.5 rounded-full border font-bold ${style.badge}`}>
                                                    {isSinglePage ? 'เข้าใช้งานทันที' : `${group.pages.length} งานย่อย`}
                                                </span>
                                            )}
                                            {!group.comingSoon && (
                                                <ChevronRight
                                                    size={18}
                                                    className="text-teal-400/70 group-hover:text-[#98FB98] group-hover:translate-x-1 transition-all"
                                                />
                                            )}
                                        </div>
                                    </div>

                                    <div className="mb-2">
                                        <h3 className="text-lg font-bold text-white leading-snug group-hover:text-[#98FB98] transition-colors">
                                            {group.title}
                                        </h3>
                                        <p className="text-[11px] font-mono text-teal-300/80 uppercase tracking-wide mt-0.5">
                                            {group.enTitle}
                                        </p>
                                    </div>

                                    <p className="text-xs text-gray-300 leading-relaxed flex-1">
                                        {group.description}
                                    </p>

                                    {/* แสดงตัวอย่างหมวดงานย่อยภายในการ์ด */}
                                    {!group.comingSoon && group.subGroups.length > 0 && (
                                        <div className="mt-4 pt-3.5 border-t border-teal-500/20 flex flex-wrap gap-1.5 w-full">
                                            {group.subGroups.slice(0, 4).map(sg => (
                                                <span
                                                    key={sg.name}
                                                    className="text-[11px] px-2 py-0.5 rounded-md bg-[#0B1528]/90 border border-teal-500/25 text-teal-100"
                                                >
                                                    {sg.name}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </button>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* ================= SLIDE-OVER DRAWER: แสดงงานย่อยของกลุ่มที่เลือก ================= */}
            {activeGroup && (
                <div
                    className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
                    onClick={() => setActiveGroupId(null)}
                >
                    <div
                        className="w-full max-w-xl bg-[#0B1528] border-l border-teal-400/60 h-full flex flex-col shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Drawer Header */}
                        <div className="p-5 bg-[#002B49] border-b border-teal-500/40 flex items-start justify-between gap-3">
                            <div>
                                <div className="text-[11px] font-mono text-cyan-300 uppercase tracking-wider">
                                    {activeGroup.enTitle}
                                </div>
                                <h2 className="text-lg font-bold text-[#98FB98] mt-0.5">
                                    {activeGroup.title}
                                </h2>
                                <p className="text-xs text-gray-300 mt-0.5">
                                    เลือกงานย่อยที่ต้องการเข้าใช้งาน ({activeGroup.pages.length} รายการตามสิทธิ์ของคุณ)
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveGroupId(null)}
                                className="p-2 rounded-lg bg-[#0B1528] hover:bg-teal-900 border border-gray-600 text-gray-300 hover:text-white"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* ช่องกรองเฉพาะงานย่อยในกลุ่ม (มีประโยชน์มากสำหรับกลุ่มการเงิน 18 หน้า) */}
                        {activeGroup.pages.length > 4 && (
                            <div className="px-5 py-3 bg-[#091224] border-b border-gray-800">
                                <input
                                    type="text"
                                    value={drawerFilter}
                                    onChange={e => setDrawerFilter(e.target.value)}
                                    placeholder={`กรองงานย่อยใน${activeGroup.title}...`}
                                    className="w-full bg-[#002B49] border border-teal-500/40 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-[#98FB98]"
                                />
                            </div>
                        )}

                        {/* รายการงานย่อยแยกตาม subGroup */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-5">
                            {filteredDrawerSubGroups.length === 0 ? (
                                <div className="text-center text-sm text-gray-400 py-10">
                                    ไม่พบงานย่อยที่ตรงกับคำค้น &quot;{drawerFilter}&quot;
                                </div>
                            ) : (
                                filteredDrawerSubGroups.map(sg => (
                                    <div key={sg.name} className="space-y-2">
                                        <div className="text-xs font-bold text-teal-300 uppercase tracking-wide border-b border-teal-500/20 pb-1">
                                            {sg.name}
                                        </div>
                                        <div className="space-y-2">
                                            {sg.items.map((page: NavPageItem) => (
                                                <Link
                                                    key={page.id}
                                                    href={page.href}
                                                    onClick={() => setActiveGroupId(null)}
                                                    className="block p-3.5 rounded-xl bg-[#002B49]/70 hover:bg-[#002B49] border border-teal-500/30 hover:border-[#98FB98]/70 transition group"
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="font-bold text-sm text-white group-hover:text-[#98FB98] transition-colors">
                                                            {page.title}
                                                        </div>
                                                        <ArrowUpRight className="w-4 h-4 text-teal-400 group-hover:text-[#98FB98] shrink-0 mt-0.5" />
                                                    </div>
                                                    <p className="text-xs text-gray-300 mt-1 leading-relaxed">
                                                        {page.description}
                                                    </p>
                                                    {page.requiresItemSelection && page.selectionHint && (
                                                        <div className="mt-2 text-[11px] text-amber-200 bg-amber-950/50 border border-amber-500/30 rounded-md px-2.5 py-1">
                                                            {page.selectionHint}
                                                        </div>
                                                    )}
                                                </Link>
                                            ))}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}