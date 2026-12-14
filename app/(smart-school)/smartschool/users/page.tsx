'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
    ArrowLeft, Search, UserPlus, ShieldAlert, KeyRound, Unlock,
    Power, Users, Copy, Check, Info, Filter
} from 'lucide-react'
import {
    getUsersList,
    generateUserAccounts,
    updateUserAccess,
    resetUserPassword,
    unlockUserPin
} from './actions'

export default function UserManagementPage() {
    const [users, setUsers] = useState<any[]>([])
    const [currentUserId, setCurrentUserId] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState('')
    const [roleFilter, setRoleFilter] = useState('ALL')
    const [isLoading, setIsLoading] = useState(true)
    const [isGenerating, setIsGenerating] = useState(false)
    const [busyUserId, setBusyUserId] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    useEffect(() => {
        loadUsers()
    }, [searchQuery])

    const loadUsers = async () => {
        setIsLoading(true)
        const res = await getUsersList(searchQuery)
        setUsers(res.users || [])
        setCurrentUserId(res.currentUserId || null)
        setIsLoading(false)
    }

    const stats = useMemo(() => {
        const total = users.length
        const withAccount = users.filter(u => !!u.user_id).length
        const noAccount = total - withAccount
        const pending = users.filter(u => u.user_id && u.account_status === 'PENDING_ONBOARDING').length
        return { total, withAccount, noAccount, pending }
    }, [users])

    const filteredUsers = useMemo(() => {
        if (roleFilter === 'ALL') return users
        if (roleFilter === 'NO_ACCOUNT') return users.filter(u => !u.user_id)
        return users.filter(u => (u.system_role || 'User') === roleFilter)
    }, [users, roleFilter])

    const handleGenerateAccounts = async () => {
        if (!window.confirm('ระบบจะสร้างบัญชีและรหัสผ่านตั้งต้นให้กับบุคลากรที่ยังไม่มีบัญชี คุณต้องการดำเนินการต่อหรือไม่?')) return

        setIsGenerating(true)
        const result = await generateUserAccounts()
        alert(result.message)
        if (result.success) await loadUsers()
        setIsGenerating(false)
    }

    const handleRoleChange = async (id: string, newRole: string) => {
        setBusyUserId(id)
        const result = await updateUserAccess(id, 'system_role', newRole)
        if (!result.success) alert(result.message)
        else await loadUsers()
        setBusyUserId(null)
    }

    const handleStatusChange = async (id: string, currentStatus: string) => {
        const newStatus = currentStatus === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE'
        const confirmMsg = newStatus === 'INACTIVE' ? 'ต้องการระงับบัญชีนี้ใช่หรือไม่?' : 'ต้องการเปิดใช้งานบัญชีนี้ใช่หรือไม่?'

        if (window.confirm(confirmMsg)) {
            setBusyUserId(id)
            const result = await updateUserAccess(id, 'account_status', newStatus)
            if (!result.success) alert(result.message)
            else await loadUsers()
            setBusyUserId(null)
        }
    }

    const handleResetPassword = async (user: any) => {
        const fullName = `${user.prefix || ''}${user.first_name} ${user.last_name}`
        if (!window.confirm(`ยืนยันรีเซ็ตรหัสผ่านของ "${fullName}" กลับไปเป็นรหัสตั้งต้นใช่หรือไม่?`)) return

        setBusyUserId(user.id)
        const result = await resetUserPassword(user.id)
        alert(result.message)
        if (result.success) await loadUsers()
        setBusyUserId(null)
    }

    const handleUnlockPin = async (user: any) => {
        const fullName = `${user.prefix || ''}${user.first_name} ${user.last_name}`
        if (!window.confirm(`ยืนยันปลดล็อครหัส PIN ของ "${fullName}" ใช่หรือไม่?`)) return

        setBusyUserId(user.id)
        const result = await unlockUserPin(user.id)
        alert(result.message)
        if (result.success) await loadUsers()
        setBusyUserId(null)
    }

    const handleCopyCredentials = (user: any) => {
        const defaultPwdHint = user.national_id
            ? 'เลขบัตรประชาชน 13 หลัก'
            : user.phone
              ? 'เบอร์โทรศัพท์ที่ลงทะเบียนไว้'
              : `NiiVaa@${user.emp_code}`
        const text = `ข้อมูลเข้าสู่ระบบ NiiVaa SmartSchool\nชื่อ: ${user.prefix || ''}${user.first_name} ${user.last_name}\nอีเมลเข้าใช้งาน: ${user.email}\nรหัสผ่านตั้งต้น: ${defaultPwdHint}\nเข้าใช้งานได้ที่: https://niivaa.com/login`
        navigator.clipboard.writeText(text)
        setCopiedId(user.id)
        setTimeout(() => setCopiedId(null), 2000)
    }

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'ACTIVE':
                return <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-lg text-xs font-medium">เปิดใช้งาน</span>
            case 'PENDING_ONBOARDING':
                return <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-lg text-xs font-medium">รอเข้าสู่ระบบครั้งแรก</span>
            case 'INACTIVE':
                return <span className="px-2.5 py-1 bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg text-xs font-medium">ถูกระงับ</span>
            default:
                return <span className="px-2.5 py-1 bg-gray-500/10 text-gray-400 border border-gray-500/20 rounded-lg text-xs font-medium">ไม่มีบัญชี</span>
        }
    }

    return (
        <div className="p-6 md:p-8 max-w-[90rem] mx-auto w-full font-sans text-white h-full flex flex-col">
            {/* Header */}
            <header className="mb-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-gray-800 pb-5 shrink-0">
                <div className="flex items-center gap-4">
                    <div className="relative w-12 h-12">
                        <Image src="/niivaa_SmartSchool.png" alt="NiiVaa Logo" fill className="object-contain" unoptimized />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-white tracking-wide">จัดการสิทธิ์ผู้ใช้งาน</h1>
                        <p className="text-xs text-[#0D9488] tracking-widest font-medium mt-0.5">
                            Access Control &amp; Security • เชื่อมต่อสิทธิ์ข้ามระบบ (SmartSchool / SmartExam)
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        href="/smartschool/hr"
                        className="flex items-center gap-2 text-teal-300 hover:text-white bg-teal-950/60 hover:bg-teal-900 px-4 py-2.5 rounded-lg border border-teal-500/40 text-sm transition-colors"
                    >
                        <Users className="w-4 h-4" /> ทะเบียนบุคลากร (HR)
                    </Link>
                    <Link
                        href="/smartschool"
                        className="flex items-center gap-2 text-gray-400 hover:text-white bg-gray-800/50 hover:bg-gray-800 px-4 py-2.5 rounded-lg border border-gray-700 text-sm transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" /> กลับหน้าหลัก
                    </Link>
                </div>
            </header>

            {/* คู่มือสั้น & สรุปสถานะบัญชี */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-5 shrink-0">
                <div className="lg:col-span-7 bg-[#002B49]/70 border border-teal-500/30 rounded-2xl p-4 flex items-start gap-3 text-xs text-gray-200">
                    <Info className="w-5 h-5 text-[#98FB98] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <div className="font-bold text-[#98FB98]">เกณฑ์รหัสผ่านตั้งต้นสำหรับแจกให้บุคลากรเข้าสู่ระบบครั้งแรก:</div>
                        <p className="text-gray-300 leading-relaxed">
                            1) หากมี <strong>เลขบัตรประชาชน</strong> ใช้เลขบัตร 13 หลัก • 2) หากไม่มี ใช้ <strong>เบอร์โทรศัพท์</strong> • 3) หากไม่มีทั้งคู่ ใช้ <code className="text-amber-300">NiiVaa@[รหัสพนักงาน]</code> (สามารถกดปุ่มคัดลอกท้ายแถวเพื่อส่งให้ครูได้ทันที)
                        </p>
                    </div>
                </div>

                <div className="lg:col-span-5 grid grid-cols-3 gap-2.5 text-center">
                    <div className="bg-[#111A2E] border border-gray-800 rounded-xl p-3">
                        <div className="text-[11px] text-gray-400">บุคลากรทั้งหมด</div>
                        <div className="text-xl font-black text-white font-mono mt-0.5">{stats.total}</div>
                    </div>
                    <div className="bg-[#111A2E] border border-emerald-500/30 rounded-xl p-3">
                        <div className="text-[11px] text-emerald-300">มีบัญชีแล้ว</div>
                        <div className="text-xl font-black text-[#98FB98] font-mono mt-0.5">{stats.withAccount}</div>
                    </div>
                    <div className="bg-[#111A2E] border border-amber-500/30 rounded-xl p-3">
                        <div className="text-[11px] text-amber-300">ยังไม่สร้างบัญชี</div>
                        <div className="text-xl font-black text-amber-300 font-mono mt-0.5">{stats.noAccount}</div>
                    </div>
                </div>
            </div>

            {/* Toolbar */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-3 mb-5 shrink-0 bg-[#111A2E] p-4 rounded-2xl border border-gray-800 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-gradient-to-b from-teal-500 to-blue-600"></div>

                <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto ml-2">
                    <div className="relative w-full sm:w-72">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                        <input
                            type="text"
                            placeholder="ค้นหาชื่อ, นามสกุล, รหัส, อีเมล..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl pl-9 pr-4 py-2 text-sm text-white focus:border-teal-500 focus:outline-none"
                        />
                    </div>

                    <div className="relative w-full sm:w-52">
                        <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-400" />
                        <select
                            value={roleFilter}
                            onChange={e => setRoleFilter(e.target.value)}
                            className="w-full bg-[#0B1325] border border-gray-700 rounded-xl pl-9 pr-3 py-2 text-sm text-gray-200 focus:border-teal-500 focus:outline-none"
                        >
                            <option value="ALL">ทุกกลุ่มสิทธิ์ ({users.length})</option>
                            <option value="NO_ACCOUNT">ยังไม่มีบัญชี ({stats.noAccount})</option>
                            <option value="Admin">Admin (ผู้ดูแลระบบ)</option>
                            <option value="Director">Director (ผู้บริหาร)</option>
                            <option value="Academic">Academic (งานวิชาการ)</option>
                            <option value="Planning">Planning (งานแผนงาน)</option>
                            <option value="Finance">Finance (การเงิน/พัสดุ)</option>
                            <option value="HR">HR (งานบุคลากร)</option>
                            <option value="User">User (ครูทั่วไป)</option>
                        </select>
                    </div>
                </div>

                <button
                    onClick={handleGenerateAccounts}
                    disabled={isGenerating || stats.noAccount === 0}
                    className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2.5 rounded-xl text-sm font-medium shadow-lg w-full md:w-auto justify-center transition-all"
                >
                    <UserPlus className="w-4 h-4" />
                    {isGenerating
                        ? 'กำลังสร้างบัญชี...'
                        : stats.noAccount > 0
                          ? `สร้างบัญชีอัตโนมัติ (${stats.noAccount} คน)`
                          : 'สร้างบัญชีครบทุกคนแล้ว'}
                </button>
            </div>

            {/* Users Table */}
            <div className="bg-[#111A2E] border border-gray-800 rounded-2xl overflow-hidden shadow-lg flex-1 min-h-0 flex flex-col">
                <div className="overflow-x-auto flex-1">
                    <table className="w-full text-left text-sm text-gray-400 whitespace-nowrap">
                        <thead className="bg-[#1A233A] text-gray-300 sticky top-0 z-10 shadow-sm">
                            <tr>
                                <th className="px-5 py-3.5 font-semibold">รหัสพนักงาน</th>
                                <th className="px-5 py-3.5 font-semibold">ชื่อ - นามสกุล</th>
                                <th className="px-5 py-3.5 font-semibold">บัญชีเข้าใช้งาน (Email)</th>
                                <th className="px-5 py-3.5 font-semibold">ระดับสิทธิ์ (Role)</th>
                                <th className="px-5 py-3.5 font-semibold text-center">สถานะบัญชี</th>
                                <th className="px-5 py-3.5 font-semibold text-center">จัดการความปลอดภัย</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={6} className="text-center py-10">
                                        กำลังโหลดข้อมูล...
                                    </td>
                                </tr>
                            ) : filteredUsers.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="text-center py-10 text-gray-500">
                                        <div className="flex flex-col items-center gap-2">
                                            <Users className="w-8 h-8 text-gray-600" />
                                            <span>ไม่พบรายชื่อบุคลากรตามเงื่อนไขที่เลือก</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredUsers.map(user => {
                                    const isSelf = !!currentUserId && user.user_id === currentUserId
                                    const isBusy = busyUserId === user.id

                                    return (
                                        <tr key={user.id} className="hover:bg-gray-800/40 transition-colors">
                                            <td className="px-5 py-3.5 font-medium text-blue-400 font-mono">{user.emp_code}</td>
                                            <td className="px-5 py-3.5 text-white">
                                                <div className="flex items-center gap-2.5">
                                                    <div className="w-8 h-8 rounded-full bg-teal-950 border border-teal-500/40 flex items-center justify-center text-xs font-bold text-[#98FB98]">
                                                        {user.first_name?.charAt(0)}
                                                    </div>
                                                    <div>
                                                        <div className="font-medium flex items-center gap-1.5">
                                                            <span>
                                                                {user.prefix || ''}{user.first_name} {user.last_name}
                                                            </span>
                                                            {isSelf && (
                                                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/20 text-[#98FB98] border border-teal-500/40">
                                                                    คุณ
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-gray-300 font-mono text-xs">
                                                {user.user_id ? (
                                                    user.email
                                                ) : (
                                                    <span className="text-gray-600 italic font-sans">ยังไม่ได้สร้างบัญชี</span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <select
                                                    value={user.system_role || 'User'}
                                                    onChange={e => handleRoleChange(user.id, e.target.value)}
                                                    disabled={!user.user_id || isBusy || isSelf}
                                                    className="bg-[#0B1325] border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-200 focus:border-blue-500 focus:outline-none disabled:opacity-50"
                                                >
                                                    <option value="Admin">Admin (ผู้ดูแลระบบสูงสุด)</option>
                                                    <option value="Director">Director (ผู้บริหาร / ผอ. / รองฯ)</option>
                                                    <option value="Academic">Academic (งานบริหารวิชาการ)</option>
                                                    <option value="Planning">Planning (งานแผนงานและงบประมาณ)</option>
                                                    <option value="Finance">Finance (งานการเงิน / พัสดุ)</option>
                                                    <option value="HR">HR (งานบุคลากร)</option>
                                                    <option value="User">User (ครูผู้สอน / บุคลากรทั่วไป)</option>
                                                </select>
                                            </td>
                                            <td className="px-5 py-3.5 text-center">
                                                {getStatusBadge(user.user_id ? user.account_status || 'PENDING_ONBOARDING' : 'NO_ACCOUNT')}
                                                {user.failed_pin_attempts > 0 && (
                                                    <div className="text-[10px] text-red-400 mt-1 flex items-center justify-center gap-1">
                                                        <ShieldAlert className="w-3 h-3" /> PIN ผิด {user.failed_pin_attempts} ครั้ง
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center justify-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={!user.user_id}
                                                        onClick={() => handleCopyCredentials(user)}
                                                        title="คัดลอกข้อมูลเข้าสู่ระบบส่งให้ครู"
                                                        className="p-2 rounded-lg bg-gray-800 text-gray-300 hover:text-[#98FB98] hover:bg-gray-700 disabled:opacity-30 transition-colors"
                                                    >
                                                        {copiedId === user.id ? (
                                                            <Check className="w-4 h-4 text-[#98FB98]" />
                                                        ) : (
                                                            <Copy className="w-4 h-4" />
                                                        )}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!user.user_id || isBusy}
                                                        onClick={() => handleResetPassword(user)}
                                                        title="รีเซ็ตรหัสผ่าน (กลับไปเป็นรหัสตั้งต้น)"
                                                        className="p-2 rounded-lg bg-gray-800 text-gray-400 hover:text-blue-400 hover:bg-gray-700 disabled:opacity-30 transition-colors"
                                                    >
                                                        <KeyRound className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!user.user_id || (user.failed_pin_attempts || 0) === 0 || isBusy}
                                                        onClick={() => handleUnlockPin(user)}
                                                        title="ปลดล็อครหัส PIN"
                                                        className="p-2 rounded-lg bg-gray-800 text-gray-400 hover:text-amber-400 hover:bg-gray-700 disabled:opacity-30 transition-colors"
                                                    >
                                                        <Unlock className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={!user.user_id || isBusy || isSelf}
                                                        onClick={() => handleStatusChange(user.id, user.account_status)}
                                                        title={user.account_status === 'INACTIVE' ? 'เปิดใช้งาน' : 'ระงับการใช้งาน'}
                                                        className={`p-2 rounded-lg bg-gray-800 transition-colors disabled:opacity-30 ${
                                                            user.account_status === 'INACTIVE'
                                                                ? 'text-emerald-400 hover:bg-emerald-500/20'
                                                                : 'text-gray-400 hover:text-red-400 hover:bg-red-500/20'
                                                        }`}
                                                    >
                                                        <Power className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}