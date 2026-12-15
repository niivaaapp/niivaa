'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
    ArrowLeft, BookOpen, Plus, Search, QrCode, PlayCircle,
    ClipboardCheck, BarChart3, Star, Calendar, ExternalLink, X, MessageSquareQuote
} from 'lucide-react'
import {
    DESIRABLE_CHARACTERISTICS_8,
    DomainType,
    GRADE_LEVEL_OPTIONS,
    LEARNER_DEV_ACTIVITIES,
    LEARNING_AREAS_8,
    MEDIA_FORMATS,
    MediaFormatCode
} from './mediaConfig'
import { createAcademicMedia, getAcademicMediaHubData, logMediaUsage } from './actions'
import MediaShareEvalModal, { type MediaShareTarget } from './MediaShareEvalModal'

export default function AcademicTeachingMediaPage() {
    const [isLoading, setIsLoading] = useState(true)
    const [ctx, setCtx] = useState<any>(null)
    const [mediaList, setMediaList] = useState<any[]>([])
    const [usageLogs, setUsageLogs] = useState<any[]>([])
    const [evaluations, setEvaluations] = useState<any[]>([])
    const [employees, setEmployees] = useState<any[]>([])

    // ตัวกรอง
    const [viewScope, setViewScope] = useState<'MY' | 'ALL'>('ALL')
    const [domainFilter, setDomainFilter] = useState<string>('ALL')
    const [searchText, setSearchText] = useState('')

    // Modals
    const [showAddModal, setShowAddModal] = useState(false)
    const [usageModalMedia, setUsageModalMedia] = useState<any>(null)
    const [previewMedia, setPreviewMedia] = useState<any>(null)
    const [shareEvalMedia, setShareEvalMedia] = useState<MediaShareTarget | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)

    // ฟอร์มเพิ่มสื่อใหม่
    const [newMedia, setNewMedia] = useState({
        owner_emp_code: '',
        domain_type: 'SUBJECT' as DomainType,
        learning_area: LEARNING_AREAS_8[0],
        grade_level: 'ม.1',
        subject_code: '',
        subject_name: '',
        topic_title: '',
        description: '',
        media_format: 'SLIDE' as MediaFormatCode,
        media_url: ''
    })

    // ฟอร์มบันทึกการใช้สื่อ (ชั้นใด วิชาใด วันใด)
    const [usageForm, setUsageForm] = useState({
        used_date: new Date().toISOString().split('T')[0],
        period_label: 'คาบที่ 1',
        class_room: '',
        subject_name: '',
        student_count: 35,
        teaching_note: ''
    })

    const loadAll = async () => {
        setIsLoading(true)
        const res = await getAcademicMediaHubData()
        if (res.success && res.data) {
            setCtx(res.data.context)
            setMediaList(res.data.mediaList || [])
            setUsageLogs(res.data.recentUsageLogs || [])
            setEvaluations(res.data.recentEvaluations || [])
            setEmployees(res.data.employees || [])

            const defaultEmpCode = res.data.context?.empCode
            if (defaultEmpCode) {
                setNewMedia(p => ({ ...p, owner_emp_code: p.owner_emp_code || defaultEmpCode }))
            }
        }
        setIsLoading(false)
    }

    useEffect(() => {
        loadAll()
    }, [])

    const learningAreaOptions = useMemo(() => {
        if (newMedia.domain_type === 'LEARNER_DEV') return LEARNER_DEV_ACTIVITIES
        if (newMedia.domain_type === 'CHARACTER') return DESIRABLE_CHARACTERISTICS_8
        return LEARNING_AREAS_8
    }, [newMedia.domain_type])

    const filteredMedia = useMemo(() => {
        const q = searchText.trim().toLowerCase()
        return mediaList.filter(m => {
            if (viewScope === 'MY' && ctx?.empCode && m.owner_emp_code !== ctx.empCode) return false
            if (domainFilter !== 'ALL' && m.domain_type !== domainFilter) return false
            if (!q) return true
            return [m.topic_title, m.learning_area, m.subject_name, m.subject_code, m.owner_name, m.grade_level]
                .some(v => String(v || '').toLowerCase().includes(q))
        })
    }, [mediaList, viewScope, ctx, domainFilter, searchText])

    // สถิติสรุปสำหรับผู้บริหาร
    const execStats = useMemo(() => {
        const totalMedia = mediaList.length
        const totalUsages = mediaList.reduce((s, m) => s + (Number(m.usage_count) || 0), 0)
        const ratedItems = mediaList.filter(m => Number(m.eval_count) > 0)
        const avgSatisfaction =
            ratedItems.length > 0
                ? ratedItems.reduce((s, m) => s + Number(m.avg_rating || m.avg_score || 0), 0) / ratedItems.length
                : 0
        const uniqueTeachers = new Set(mediaList.map(m => m.owner_name).filter(Boolean)).size
        const totalEvalsFromMedia = mediaList.reduce((s, m) => s + (Number(m.eval_count) || 0), 0)

        return {
            totalMedia,
            totalUsages,
            avgSatisfaction,
            uniqueTeachers,
            totalEvals: Math.max(evaluations.length, totalEvalsFromMedia)
        }
    }, [mediaList, evaluations])

    const buildShareTarget = (item: any): MediaShareTarget => {
        const formatObj = MEDIA_FORMATS.find(f => f.code === item.media_format)
        const subjectLabel = item.subject_name
            ? `${item.subject_code ? `[${item.subject_code}] ` : ''}${item.subject_name}`
            : item.learning_area || ''

        return {
            id: item.id,
            title: item.topic_title,
            subject_name: subjectLabel,
            grade_level: item.grade_level || '',
            media_type: formatObj?.shortLabel || item.media_format || '',
            media_url: item.embed_url || item.media_url || '',
            creator_name: item.owner_name || '',
            creator_emp_code: item.owner_emp_code || ''
        }
    }

    const handleCreateMedia = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!newMedia.topic_title.trim() || !newMedia.media_url.trim()) return
        setIsSubmitting(true)
        try {
            const matchedEmp = employees.find(emp => emp.emp_code === newMedia.owner_emp_code)
            const ownerName = matchedEmp
                ? `${matchedEmp.prefix || ''}${matchedEmp.first_name || ''} ${matchedEmp.last_name || ''}`.trim()
                : ctx?.fullName

            const res = await createAcademicMedia({
                ...newMedia,
                owner_name: ownerName
            })
            if (res.success) {
                setShowAddModal(false)
                setNewMedia(p => ({ ...p, topic_title: '', description: '', media_url: '' }))
                await loadAll()
            } else {
                alert('บันทึกไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleLogUsageSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!usageModalMedia || !usageForm.class_room.trim()) return
        setIsSubmitting(true)
        try {
            const res = await logMediaUsage({
                media_id: usageModalMedia.id,
                ...usageForm,
                subject_name: usageForm.subject_name || usageModalMedia.subject_name || usageModalMedia.learning_area
            })
            if (res.success) {
                setUsageModalMedia(null)
                await loadAll()
            } else {
                alert('บันทึกการใช้สื่อไม่สำเร็จ: ' + res.error)
            }
        } finally {
            setIsSubmitting(false)
        }
    }

    if (isLoading) {
        return (
            <div className="min-h-screen bg-[#0B1325] text-teal-300 flex items-center justify-center font-bold">
                กำลังโหลดระบบทะเบียนสื่อการเรียนการสอน...
            </div>
        )
    }

    return (
        <div className="p-5 md:p-8 max-w-[1480px] mx-auto text-white space-y-6">
            {/* HEADER */}
            <header className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-500/30 pb-5">
                <div>
                    <Link
                        href="/smartschool/academic"
                        className="inline-flex items-center gap-1.5 text-xs text-teal-300 hover:underline mb-1"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" /> กลับส่วนงานบริหารวิชาการ
                    </Link>
                    <h1 className="text-2xl font-black text-[#98FB98] flex items-center gap-2.5">
                        <BookOpen className="w-6 h-6" /> ระบบทะเบียนสื่อการเรียนการสอน & การประเมินคุณภาพสื่อ
                    </h1>
                    <p className="text-xs text-gray-300 mt-1">
                        {ctx?.schoolName} — จำแนกตามกลุ่มสาระฯ ระดับชั้น รายวิชา กิจกรรมพัฒนาผู้เรียน และคุณลักษณะอันพึงประสงค์ พร้อมแชร์ QR Code ให้นักเรียนและเพื่อนครูประเมิน
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:brightness-110 text-xs font-bold text-white flex items-center gap-2 shadow-lg"
                >
                    <Plus className="w-4 h-4" /> ลงทะเบียนสื่อการสอนใหม่
                </button>
            </header>

            {/* KPI สรุปสำหรับผู้บริหารและงานวิชาการ */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#111A2E] border border-teal-500/40 rounded-2xl p-4 shadow">
                    <div className="text-xs text-teal-300 font-bold">สื่อการสอนในทะเบียนทั้งหมด</div>
                    <div className="text-3xl font-black text-white font-mono mt-1">
                        {execStats.totalMedia} <span className="text-xs font-normal text-gray-400">รายการ</span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-1">จากครูผู้สอน {execStats.uniqueTeachers} คน</div>
                </div>

                <div className="bg-[#111A2E] border border-sky-500/40 rounded-2xl p-4 shadow">
                    <div className="text-xs text-sky-300 font-bold">สถิติการนำสื่อไปใช้สอนจริง</div>
                    <div className="text-3xl font-black text-cyan-300 font-mono mt-1">
                        {execStats.totalUsages} <span className="text-xs font-normal text-gray-400">ครั้ง/คาบ</span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-1">บันทึกแยกตามชั้นเรียน รายวิชา และวันที่</div>
                </div>

                <div className="bg-[#111A2E] border border-amber-500/40 rounded-2xl p-4 shadow">
                    <div className="text-xs text-amber-300 font-bold flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> คะแนนคุณภาพสื่อเฉลี่ย (นักเรียน/ครู)
                    </div>
                    <div className="text-3xl font-black text-amber-300 font-mono mt-1">
                        {execStats.avgSatisfaction > 0 ? execStats.avgSatisfaction.toFixed(2) : '0.00'}{' '}
                        <span className="text-xs font-normal text-gray-400">/ 5.00</span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-1">จากแบบประเมินผ่าน QR / ลิงก์ {execStats.totalEvals} ครั้ง</div>
                </div>

                <div className="bg-[#111A2E] border border-emerald-500/40 rounded-2xl p-4 shadow">
                    <div className="text-xs text-[#98FB98] font-bold flex items-center gap-1">
                        <BarChart3 className="w-3.5 h-3.5" /> แหล่งจัดเก็บสื่อ (ประหยัดงบ 100%)
                    </div>
                    <div className="text-sm font-bold text-white mt-2">
                        Hybrid Cloud (Google Drive / YouTube / Canva / Direct)
                    </div>
                    <div className="text-[11px] text-gray-400 mt-1">เปิดพรีวิวในแอปและแชร์ QR ประเมินได้ทันที</div>
                </div>
            </section>

            {/* แถบสลับมุมมอง & ตัวกรอง */}
            <div className="bg-[#111A2E] border border-gray-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setViewScope('ALL')}
                        className={`px-3.5 py-1.5 rounded-lg font-bold border ${
                            viewScope === 'ALL'
                                ? 'bg-teal-700 border-teal-400 text-white'
                                : 'bg-[#0B1325] border-gray-700 text-gray-300'
                        }`}
                    >
                        ทะเบียนสื่อทั้งโรงเรียน ({mediaList.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewScope('MY')}
                        className={`px-3.5 py-1.5 rounded-lg font-bold border ${
                            viewScope === 'MY'
                                ? 'bg-teal-700 border-teal-400 text-white'
                                : 'bg-[#0B1325] border-gray-700 text-gray-300'
                        }`}
                    >
                        สื่อของฉันรายบุคคล
                    </button>

                    <select
                        value={domainFilter}
                        onChange={e => setDomainFilter(e.target.value)}
                        className="bg-[#0B1325] border border-gray-700 rounded-lg px-3 py-1.5 text-teal-200 font-bold"
                    >
                        <option value="ALL">ทุกขอบข่ายการเรียนรู้</option>
                        <option value="SUBJECT">8 กลุ่มสาระการเรียนรู้</option>
                        <option value="LEARNER_DEV">กิจกรรมพัฒนาผู้เรียน</option>
                        <option value="CHARACTER">คุณลักษณะอันพึงประสงค์ 8 ประการ</option>
                    </select>
                </div>

                <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchText}
                        onChange={e => setSearchText(e.target.value)}
                        placeholder="ค้นหาชื่อสื่อ, วิชา, ระดับชั้น, ชื่อครู..."
                        className="w-full bg-[#0B1325] border border-gray-700 rounded-lg pl-9 pr-3 py-1.5 text-white"
                    />
                </div>
            </div>

            {/* รายการทะเบียนสื่อการสอน */}
            {filteredMedia.length === 0 ? (
                <div className="bg-[#111A2E] border border-gray-800 rounded-2xl p-12 text-center space-y-3">
                    <BookOpen className="w-10 h-10 text-teal-400/60 mx-auto" />
                    <div className="font-bold text-white">ยังไม่มีรายการสื่อการเรียนการสอนในหมวดที่เลือก</div>
                    <p className="text-xs text-gray-400">
                        กดปุ่ม &quot;ลงทะเบียนสื่อการสอนใหม่&quot; เพื่อเพิ่มสื่อจาก Google Drive, YouTube, Canva หรือไฟล์เอกสารของครู
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {filteredMedia.map(item => {
                        const formatObj = MEDIA_FORMATS.find(f => f.code === item.media_format)
                        const ratingVal = Number(item.avg_rating || item.avg_score || 0)
                        return (
                            <div
                                key={item.id}
                                className="bg-[#111A2E] border border-gray-800 hover:border-teal-500/50 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-lg transition"
                            >
                                <div className="space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                                        <span className="px-2.5 py-0.5 rounded-full bg-teal-950 border border-teal-500/40 text-[#98FB98] font-bold">
                                            {formatObj?.shortLabel || item.media_format}
                                        </span>
                                        <span className="px-2 py-0.5 rounded bg-[#0B1325] border border-gray-700 text-cyan-300 font-bold">
                                            ชั้น {item.grade_level}
                                        </span>
                                    </div>

                                    <h3 className="text-base font-bold text-white leading-snug">{item.topic_title}</h3>

                                    <div className="text-xs text-teal-300 font-medium">
                                        {item.learning_area}
                                        {item.subject_name
                                            ? ` • วิชา ${item.subject_code ? `[${item.subject_code}] ` : ''}${item.subject_name}`
                                            : ''}
                                    </div>

                                    {item.description && (
                                        <p className="text-xs text-gray-400 line-clamp-2">{item.description}</p>
                                    )}

                                    <div className="pt-2 border-t border-gray-800 flex items-center justify-between text-[11px] text-gray-300">
                                        <span>
                                            ผู้จัดทำ: <strong className="text-white">{item.owner_name}</strong>
                                        </span>
                                        <span className="font-mono text-gray-400">{item.storage_provider}</span>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    {/* แถบสถิติการใช้และคะแนนประเมิน */}
                                    <div className="grid grid-cols-2 gap-2 bg-[#0B1325] border border-gray-800 rounded-xl p-2.5 text-xs">
                                        <div>
                                            <span className="text-[10px] text-gray-400 block">นำไปใช้สอนแล้ว</span>
                                            <span className="font-mono font-bold text-cyan-300">{item.usage_count} ครั้ง</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setShareEvalMedia(buildShareTarget(item))}
                                            className="text-right hover:opacity-80 transition"
                                            title="คลิกเพื่อดูสรุปผลประเมินและแชร์ QR Code"
                                        >
                                            <span className="text-[10px] text-gray-400 block">
                                                ผลประเมิน ({item.eval_count || 0} คน)
                                            </span>
                                            <span className="font-mono font-bold text-amber-300 inline-flex items-center gap-1">
                                                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                                {ratingVal.toFixed(2)} / 5.00
                                            </span>
                                        </button>
                                    </div>

                                    {/* ปุ่มดำเนินการ 3 ปุ่ม */}
                                    <div className="grid grid-cols-3 gap-2 text-[11px] font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setPreviewMedia(item)}
                                            className="py-2 px-2 rounded-lg bg-[#002B49] hover:bg-teal-900 border border-teal-500/40 text-[#98FB98] flex items-center justify-center gap-1"
                                        >
                                            <PlayCircle className="w-3.5 h-3.5" /> เปิดดูสื่อ
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                setUsageModalMedia(item)
                                                setUsageForm(p => ({
                                                    ...p,
                                                    subject_name: item.subject_name || item.learning_area
                                                }))
                                            }}
                                            className="py-2 px-2 rounded-lg bg-[#002B49] hover:bg-sky-900 border border-sky-500/40 text-sky-300 flex items-center justify-center gap-1"
                                        >
                                            <ClipboardCheck className="w-3.5 h-3.5" /> บันทึกการใช้
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setShareEvalMedia(buildShareTarget(item))}
                                            className="py-2 px-2 rounded-lg bg-[#002B49] hover:bg-amber-900/60 border border-amber-500/40 text-amber-300 flex items-center justify-center gap-1"
                                        >
                                            <QrCode className="w-3.5 h-3.5" /> QR / แชร์
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}

            {/* ตารางประวัติการใช้สื่อล่าสุด (ชั้นใด วิชาใด วันใด) */}
            <section className="bg-[#111A2E] border border-gray-800 rounded-2xl p-5 shadow-xl space-y-3">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-cyan-300" /> รายงานสถิติการใช้สื่อการสอนล่าสุด (จำแนกตามวันที่ ชั้นเรียน และรายวิชา)
                </h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-[#0B1325] text-teal-300 border-b border-gray-800">
                            <tr>
                                <th className="p-2.5">วันที่ใช้สอน</th>
                                <th className="p-2.5">คาบ/เวลา</th>
                                <th className="p-2.5">ชั้น/ห้องเรียน</th>
                                <th className="p-2.5">รายวิชา / กิจกรรม</th>
                                <th className="p-2.5">สื่อที่ใช้</th>
                                <th className="p-2.5">ครูผู้สอน</th>
                                <th className="p-2.5 text-center">ผู้เรียน (คน)</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800">
                            {usageLogs.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="p-6 text-center text-gray-400">
                                        ยังไม่มีบันทึกประวัติการใช้สื่อ — กดปุ่ม &quot;บันทึกการใช้&quot; บนการ์ดสื่อหลังสอนเสร็จได้ทันที
                                    </td>
                                </tr>
                            ) : (
                                usageLogs.map(log => {
                                    const mObj = mediaList.find(m => m.id === log.media_id)
                                    return (
                                        <tr key={log.id} className="hover:bg-[#0B1325]/60">
                                            <td className="p-2.5 font-mono text-gray-200">{log.used_date}</td>
                                            <td className="p-2.5 text-gray-300">{log.period_label || '-'}</td>
                                            <td className="p-2.5 font-bold text-cyan-300">{log.class_room}</td>
                                            <td className="p-2.5 text-white">{log.subject_name || '-'}</td>
                                            <td className="p-2.5 font-bold text-[#98FB98]">{mObj?.topic_title || '-'}</td>
                                            <td className="p-2.5 text-gray-300">{log.teacher_name}</td>
                                            <td className="p-2.5 text-center font-mono">{log.student_count || 0}</td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* ตารางผลประเมินและข้อเสนอแนะล่าสุด (นักเรียน & เพื่อนครู) */}
            <section className="bg-[#111A2E] border border-gray-800 rounded-2xl p-5 shadow-xl space-y-3">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <MessageSquareQuote className="w-4 h-4 text-amber-300" /> ผลการประเมินคุณภาพสื่อและข้อเสนอแนะล่าสุด (นักเรียน & เพื่อนครู)
                </h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                        <thead className="bg-[#0B1325] text-amber-300 border-b border-gray-800">
                            <tr>
                                <th className="p-2.5">สื่อการสอน</th>
                                <th className="p-2.5">สถานะผู้ประเมิน</th>
                                <th className="p-2.5">ผู้ประเมิน / ชั้นเรียน</th>
                                <th className="p-2.5 text-center">คะแนนเฉลี่ย</th>
                                <th className="p-2.5">ข้อเสนอแนะ</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-800">
                            {evaluations.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="p-6 text-center text-gray-400">
                                        ยังไม่มีรายการประเมินสื่อ — กดปุ่ม &quot;QR / แชร์&quot; บนการ์ดสื่อเพื่อสร้างลิงก์ให้นักเรียนหรือเพื่อนครูประเมิน
                                    </td>
                                </tr>
                            ) : (
                                evaluations.map((ev: any) => {
                                    const mObj = mediaList.find(m => m.id === ev.media_id)
                                    const isTeacher = ev.evaluator_role === 'TEACHER'
                                    const scoreVal = Number(ev.avg_score || ev.rating || 0)
                                    return (
                                        <tr key={ev.id} className="hover:bg-[#0B1325]/60">
                                            <td className="p-2.5 font-bold text-[#98FB98]">
                                                {mObj?.topic_title || ev.media_title || '-'}
                                            </td>
                                            <td className="p-2.5">
                                                <span
                                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                        isTeacher
                                                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                                    }`}
                                                >
                                                    {isTeacher ? 'เพื่อนครู' : 'นักเรียน'}
                                                </span>
                                            </td>
                                            <td className="p-2.5 text-gray-200">
                                                {ev.evaluator_name || ev.student_name || 'ไม่ระบุชื่อ'}
                                                {ev.evaluator_detail ? ` (${ev.evaluator_detail})` : ''}
                                            </td>
                                            <td className="p-2.5 text-center font-mono font-bold text-amber-300">
                                                {scoreVal.toFixed(2)} / 5.00
                                            </td>
                                            <td className="p-2.5 text-gray-300">{ev.comment || '-'}</td>
                                        </tr>
                                    )
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* MODAL 1: ลงทะเบียนสื่อการสอนใหม่ */}
            {showAddModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setShowAddModal(false)}
                >
                    <form
                        onSubmit={handleCreateMedia}
                        onClick={e => e.stopPropagation()}
                        className="bg-[#002B49] border border-teal-500/60 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4 text-xs shadow-2xl"
                    >
                        <div className="flex justify-between items-center border-b border-teal-500/30 pb-3">
                            <h2 className="text-base font-bold text-[#98FB98]">ลงทะเบียนสื่อการเรียนการสอนใหม่</h2>
                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="text-gray-300 hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">ครูเจ้าของสื่อ</label>
                                <select
                                    value={newMedia.owner_emp_code}
                                    onChange={e => setNewMedia(p => ({ ...p, owner_emp_code: e.target.value }))}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                >
                                    {employees.map(emp => (
                                        <option key={emp.emp_code} value={emp.emp_code}>
                                            {emp.prefix}
                                            {emp.first_name} {emp.last_name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ขอบข่ายการจัดการเรียนรู้</label>
                                <select
                                    value={newMedia.domain_type}
                                    onChange={e => {
                                        const dt = e.target.value as DomainType
                                        const firstArea =
                                            dt === 'LEARNER_DEV'
                                                ? LEARNER_DEV_ACTIVITIES[0]
                                                : dt === 'CHARACTER'
                                                  ? DESIRABLE_CHARACTERISTICS_8[0]
                                                  : LEARNING_AREAS_8[0]
                                        setNewMedia(p => ({ ...p, domain_type: dt, learning_area: firstArea }))
                                    }}
                                    className="w-full bg-[#0B1528] border border-teal-500/50 rounded-lg px-3 py-2 text-teal-200 font-bold"
                                >
                                    <option value="SUBJECT">8 กลุ่มสาระการเรียนรู้</option>
                                    <option value="LEARNER_DEV">กิจกรรมพัฒนาผู้เรียน</option>
                                    <option value="CHARACTER">พัฒนาคุณลักษณะอันพึงประสงค์</option>
                                </select>
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-gray-300 block mb-1">
                                    กลุ่มสาระฯ / กิจกรรม / คุณลักษณะอันพึงประสงค์
                                </label>
                                <select
                                    value={newMedia.learning_area}
                                    onChange={e => setNewMedia(p => ({ ...p, learning_area: e.target.value }))}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                >
                                    {learningAreaOptions.map(opt => (
                                        <option key={opt} value={opt}>
                                            {opt}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ระดับชั้น</label>
                                <select
                                    value={newMedia.grade_level}
                                    onChange={e => setNewMedia(p => ({ ...p, grade_level: e.target.value }))}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                >
                                    {GRADE_LEVEL_OPTIONS.map(g => (
                                        <option key={g} value={g}>
                                            {g}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ลักษณะรูปแบบสื่อ (ตามหลัก EdTech)</label>
                                <select
                                    value={newMedia.media_format}
                                    onChange={e =>
                                        setNewMedia(p => ({ ...p, media_format: e.target.value as MediaFormatCode }))
                                    }
                                    className="w-full bg-[#0B1528] border border-amber-500/50 rounded-lg px-3 py-2 text-amber-200 font-bold"
                                >
                                    {MEDIA_FORMATS.map(f => (
                                        <option key={f.code} value={f.code}>
                                            {f.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">รหัสวิชา (ถ้ามี)</label>
                                <input
                                    type="text"
                                    value={newMedia.subject_code}
                                    onChange={e => setNewMedia(p => ({ ...p, subject_code: e.target.value }))}
                                    placeholder="เช่น ว21101"
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>

                            <div>
                                <label className="text-gray-300 block mb-1">ชื่อรายวิชา / ชื่อกิจกรรม</label>
                                <input
                                    type="text"
                                    value={newMedia.subject_name}
                                    onChange={e => setNewMedia(p => ({ ...p, subject_name: e.target.value }))}
                                    placeholder="เช่น วิทยาศาสตร์พื้นฐาน 1"
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-gray-300 block mb-1">ชื่อสื่อการสอน / เรื่อง *</label>
                                <input
                                    type="text"
                                    required
                                    value={newMedia.topic_title}
                                    onChange={e => setNewMedia(p => ({ ...p, topic_title: e.target.value }))}
                                    placeholder="เช่น อินโฟกราฟิกและแฟลชการ์ด เรื่อง โครงสร้างเซลล์พืชและเซลล์สัตว์"
                                    className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-white font-bold"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-gray-300 block mb-1">คำอธิบายสื่อ / จุดประสงค์การเรียนรู้ (ถ้ามี)</label>
                                <input
                                    type="text"
                                    value={newMedia.description}
                                    onChange={e => setNewMedia(p => ({ ...p, description: e.target.value }))}
                                    placeholder="อธิบายวิธีใช้สื่อหรือสาระสำคัญโดยย่อ"
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>

                            <div className="md:col-span-2">
                                <label className="text-teal-300 font-bold block mb-1">
                                    ลิงก์สื่อ (วางลิงก์ Google Drive / YouTube / Canva / Google Slides / เว็บเพจ) *
                                </label>
                                <input
                                    type="url"
                                    required
                                    value={newMedia.media_url}
                                    onChange={e => setNewMedia(p => ({ ...p, media_url: e.target.value }))}
                                    placeholder="https://drive.google.com/file/d/... หรือ https://youtu.be/..."
                                    className="w-full bg-[#0B1528] border border-teal-500/60 rounded-lg px-3 py-2 text-[#98FB98]"
                                />
                                <p className="text-[11px] text-gray-400 mt-1">
                                    หากใช้ Google Drive กรุณาตั้งค่าแชร์เป็น &quot;ทุกคนที่มีลิงก์สามารถดูได้&quot; ระบบจะแปลงเป็นหน้าพรีวิวให้อัตโนมัติ
                                </p>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-teal-500/25">
                            <button
                                type="button"
                                onClick={() => setShowAddModal(false)}
                                className="px-4 py-2 rounded-lg bg-gray-700 hover:bg-gray-600 font-bold"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 font-bold text-white"
                            >
                                {isSubmitting ? 'กำลังบันทึก...' : 'บันทึกขึ้นทะเบียนสื่อ'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODAL 2: บันทึกการใช้สื่อ (ชั้นใด วิชาใด วันใด) */}
            {usageModalMedia && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setUsageModalMedia(null)}
                >
                    <form
                        onSubmit={handleLogUsageSubmit}
                        onClick={e => e.stopPropagation()}
                        className="bg-[#002B49] border border-sky-500/60 rounded-2xl w-full max-w-lg p-6 space-y-4 text-xs shadow-2xl"
                    >
                        <div className="flex justify-between items-center border-b border-sky-500/30 pb-3">
                            <div>
                                <h2 className="text-base font-bold text-sky-300">บันทึกสถิติการใช้สื่อการสอน</h2>
                                <p className="text-[11px] text-gray-300 mt-0.5">{usageModalMedia.topic_title}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setUsageModalMedia(null)}
                                className="text-gray-300 hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-gray-300 block mb-1">วันที่ใช้สื่อ *</label>
                                <input
                                    type="date"
                                    required
                                    value={usageForm.used_date}
                                    onChange={e => setUsageForm(p => ({ ...p, used_date: e.target.value }))}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">คาบเรียน / ช่วงเวลา</label>
                                <input
                                    type="text"
                                    value={usageForm.period_label}
                                    onChange={e => setUsageForm(p => ({ ...p, period_label: e.target.value }))}
                                    placeholder="เช่น คาบที่ 3"
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">ชั้น / ห้องเรียนที่สอน *</label>
                                <input
                                    type="text"
                                    required
                                    value={usageForm.class_room}
                                    onChange={e => setUsageForm(p => ({ ...p, class_room: e.target.value }))}
                                    placeholder="เช่น ม.1/2 หรือ ป.4/1"
                                    className="w-full bg-[#0B1528] border border-sky-500/60 rounded-lg px-3 py-2 text-white font-bold"
                                />
                            </div>
                            <div>
                                <label className="text-gray-300 block mb-1">จำนวนนักเรียนที่เรียน (คน)</label>
                                <input
                                    type="number"
                                    min={0}
                                    value={usageForm.student_count}
                                    onChange={e =>
                                        setUsageForm(p => ({ ...p, student_count: Number(e.target.value) || 0 }))
                                    }
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>
                            <div className="col-span-2">
                                <label className="text-gray-300 block mb-1">รายวิชา / กิจกรรมที่ใช้</label>
                                <input
                                    type="text"
                                    value={usageForm.subject_name}
                                    onChange={e => setUsageForm(p => ({ ...p, subject_name: e.target.value }))}
                                    className="w-full bg-[#0B1528] border border-gray-600 rounded-lg px-3 py-2 text-white"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-sky-500/25">
                            <button
                                type="button"
                                onClick={() => setUsageModalMedia(null)}
                                className="px-4 py-2 rounded-lg bg-gray-700 font-bold"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 font-bold text-white"
                            >
                                {isSubmitting ? 'กำลังบันทึก...' : 'บันทึกสถิติการใช้สื่อ'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODAL 3: พรีวิวสื่อในแอป (Google Drive / YouTube / Canva Embed) */}
            {previewMedia && (
                <div
                    className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
                    onClick={() => setPreviewMedia(null)}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        className="bg-[#0B1325] border border-teal-500/60 rounded-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden shadow-2xl"
                    >
                        <div className="px-5 py-3.5 bg-[#002B49] border-b border-teal-500/40 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <h3 className="text-sm font-bold text-[#98FB98] truncate">{previewMedia.topic_title}</h3>
                                <p className="text-[11px] text-gray-300">
                                    โดย {previewMedia.owner_name} • {previewMedia.learning_area} ({previewMedia.grade_level})
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const target = buildShareTarget(previewMedia)
                                        setPreviewMedia(null)
                                        setShareEvalMedia(target)
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white inline-flex items-center gap-1"
                                >
                                    <QrCode className="w-3.5 h-3.5" /> QR ประเมินสื่อนี้
                                </button>
                                <a
                                    href={previewMedia.media_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-xs font-bold text-white inline-flex items-center gap-1"
                                >
                                    เปิดแท็บใหม่ <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setPreviewMedia(null)}
                                    className="p-1.5 text-gray-300 hover:text-white"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 bg-black">
                            <iframe
                                src={previewMedia.embed_url || previewMedia.media_url}
                                className="w-full h-full border-0"
                                allow="autoplay; fullscreen"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 4: ระบบแชร์ QR Code, Shared Link และสรุปผลประเมินแยกนักเรียน/เพื่อนครู */}
            <MediaShareEvalModal
                media={shareEvalMedia}
                onClose={() => {
                    setShareEvalMedia(null)
                    loadAll()
                }}
            />
        </div>
    )
}